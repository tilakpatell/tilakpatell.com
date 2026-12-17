"""Particle presets for contacts and hover passes: emitters and one motion model.

Pure numpy, deterministic for a seed. The same code is the reference for Houdini
(particles_houdini.py writes what simulate() returns) and for Astra's GPU particles.

Spec: particles_presets.json (copy of physics/particles/v001/presets.json) and
materials.json (physics/materials.json). SI units, +Y up, heading about +Y with 0 = facing +Z.

    parts = emit(footsteps=fs, hover=path, materials=mat, presets=pre, seed=1, material_fn=f)
    sim = simulate(parts, t_frames, ground_height_fn, wind)

Particle kinds: dust, scatter, pebble, splash, flake. Choices where the presets are silent
are marked "choice:" below.
"""
import json
import math
import os

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
KINDS = ["dust", "scatter", "pebble", "splash", "flake"]
EMIT_KEY = {"dust": "dust", "scatter": "scatter", "pebble": "scatter", "splash": "splash", "flake": "scatter"}
STRIKE_Z, TOE_Z, PUSHOFF_DT = -0.09, 0.11, 0.25      # heel / toe of the contact, seconds after strike
SUBSTEP = 1.0 / 240.0


def load_json(path):
    with open(path) as f:
        return json.load(f)


def default_wind():
    """2 m/s toward +X (the test default; a real shot passes land/wind.json)."""
    return np.array([2.0, 0.0, 0.0])


# ----------------------------------------------------------------------------- emission

def _family(presets, load):
    for fam, d in presets["events"].items():
        if isinstance(d, dict) and load in d.get("loads", []):
            return fam
    raise KeyError("load %r has no particle family in presets" % load)


def _crust_breaks(materials, load, mat):
    """Flake gate: the material has a crust and the load's contact pressure reaches breakKPa (sinkage.py)."""
    import sinkage
    m = materials["materials"][mat]
    if not m.get("crust"):
        return False
    cell = sinkage.cell(materials["loads"][load], m, materials["realtime"]["maxSinkM"])
    return not cell.get("crustHolds", False)


def _count(rng, x):
    """Stochastic rounding: floor(x) plus one with probability frac(x)."""
    n = int(math.floor(x))
    return n + (1 if rng.random() < x - n else 0)


class _Out:
    def __init__(self, mats):
        self.mats = mats
        self.rows = {k: [] for k in ("kind", "t0", "p", "v", "size", "life", "r0", "mat", "src")}

    def add(self, kind, t0, p, v, size, life, r0, mat, src):
        n = len(t0)
        self.rows["kind"].append(np.full(n, KINDS.index(kind), np.int8))
        self.rows["t0"].append(t0)
        self.rows["p"].append(p)
        self.rows["v"].append(v)
        self.rows["size"].append(size)
        self.rows["life"].append(life)
        self.rows["r0"].append(r0)
        self.rows["mat"].append(np.full(n, self.mats.index(mat), np.int16))
        self.rows["src"].append(np.full(n, src, np.int8))

    def finish(self):
        d = {}
        for k, lst in self.rows.items():
            if lst:
                d[k] = np.concatenate(lst)
            else:
                d[k] = np.zeros((0, 3) if k in ("p", "v") else 0)
        order = np.argsort(d["t0"], kind="stable")        # sorted by birth: the order is part of the contract
        d = {k: v[order] for k, v in d.items()}
        d["kinds"] = KINDS
        d["materials"] = self.mats
        return d


def _grain_size(kind, presets, rng, n):
    k = presets["kinds"][kind]
    if kind == "dust":
        lo, hi = np.array(k["grainUm"]) * 1e-6
    elif kind == "scatter":
        lo, hi = np.array(k["grainUm"]) * 1e-6
    elif kind == "splash":
        lo, hi = np.array(k["dropMm"]) * 1e-3
    else:
        lo, hi = np.array(k["sizeMm"]) * 1e-3
    return rng.uniform(lo, hi, n)


def _life(kind, presets, rng, n):
    lo, hi = presets["kinds"][kind]["lifeS"]
    return rng.uniform(lo, hi, n)


def _direction(rng, n, spec, mirror):
    """Unit velocity directions in the contact frame (+Z forward, +X lateral, Y up) times speed.

    choice: speed and elevation angle uniform in their ranges. The horizontal azimuth is uniform inside
    +-dirSpreadDeg/2 about forward (dirBiasZ > 0) or backward (dirBiasZ < 0). For |dirBiasZ| < 1 the
    horizontal vector additionally gets dirBiasZ added along +Z before it is normalised (a spread of
    360 deg with bias 0.3 is then a puff drifting forward); dirBiasZ 0 is a uniform ring."""
    b = float(spec.get("dirBiasZ", 0.0))
    spread = math.radians(spec.get("dirSpreadDeg", 360.0))
    centre = 0.0 if b >= 0 else math.pi
    az = centre + rng.uniform(-0.5, 0.5, n) * spread
    h = np.stack([np.sin(az), np.cos(az)], 1)            # (x, z)
    if 0 < abs(b) < 1:
        h[:, 1] += b
        h /= np.maximum(np.linalg.norm(h, axis=1, keepdims=True), 1e-9)
    speed = rng.uniform(*spec["speed"], n)
    el = np.radians(rng.uniform(*spec["angleDeg"], n))
    v = np.stack([h[:, 0] * np.cos(el), np.sin(el), h[:, 1] * np.cos(el)], 1) * speed[:, None]
    if mirror:
        v[:, 0] *= -1
    return v


def _rot_y(v, heading):
    c, s = math.cos(heading), math.sin(heading)
    out = v.copy()
    out[:, 0] = v[:, 0] * c + v[:, 2] * s
    out[:, 2] = -v[:, 0] * s + v[:, 2] * c
    return out


def _emit_contact(out, rng, fs, materials, presets, src):
    load, mat = fs["load"], fs["material"]
    fam = _family(presets, load)
    spec_fam = presets["events"][fam]
    gates = presets["materialGates"].get(mat, [])
    emit = materials["materials"][mat]["emit"]
    scale = fs.get("scale", 1.0)
    if fam == "tread":
        scale *= fs.get("lengthM", 1.0)                  # choice: perMetre events carry lengthM of tread
    heading = fs.get("headingRad", 0.0)
    mirror = fs.get("side", "R") == "L"
    bscale = materials["loads"][load].get("bM", 0.09) / 0.09 if fam != "walker" else 1.0
    t = float(fs.get("t", 0.0))
    p0 = np.array(fs["p"], float)
    fwd = np.array([math.sin(heading), 0.0, math.cos(heading)])
    for kind in KINDS:
        sp = spec_fam.get(kind)
        if not sp or sp.get("base", 0) <= 0 or kind not in gates:
            continue
        if sp.get("onlyIfCrustBreaks") and not _crust_breaks(materials, load, mat):
            continue
        n = _count(rng, sp["base"] * emit[EMIT_KEY[kind]] * scale)
        if n == 0:
            continue
        phase = sp.get("phase", "strike")
        if fam == "tread":
            tt, zoff = t, 0.0
        elif phase == "pushoff":
            tt, zoff = t + PUSHOFF_DT, TOE_Z * bscale
        else:
            tt, zoff = t, STRIKE_Z * bscale
        v = _rot_y(_direction(rng, n, sp, mirror), heading)
        pos = np.tile(p0 + fwd * zoff, (n, 1))
        size = _grain_size(kind, presets, rng, n)
        life = _life(kind, presets, rng, n)
        r0 = np.full(n, sp.get("r0M", 0.0))
        out.add(kind, np.full(n, tt), pos, v, size, life, r0, mat, src)


def _emit_hover(out, rng, path, materials, presets, material_fn, ground_fn, load_default):
    spec = presets["events"]["hover"]
    falloff_ref = 0.3
    for i, s in enumerate(path):
        load = s.get("load", load_default)
        if load not in spec["loads"]:
            raise KeyError("load %r is not a hover load" % load)
        t = float(s["t"])
        dt = (path[i + 1]["t"] - t) if i + 1 < len(path) else ((t - path[i - 1]["t"]) if i > 0 else 1 / 24.0)
        p = np.array(s["p"], float)
        vc = np.array(s.get("v", (0, 0, 0)), float)
        vh = np.array([vc[0], 0.0, vc[2]])
        speed = float(np.linalg.norm(vh))
        height = p[1] - float(ground_fn(np.array([p[0]]), np.array([p[2]]))[0])
        if height > 4.0:
            continue
        fall = math.exp(-(height - falloff_ref) / 1.0)
        gain = 0.3 + 0.7 * min(1.0, speed / 20.0)
        fx, fz = materials["loads"][load]["footprintM"]
        ax = vh / speed if speed > 1e-6 else np.array([1.0, 0.0, 0.0])   # long axis along the motion
        side = np.array([-ax[2], 0.0, ax[0]])
        for kind in ("dust", "scatter"):
            sp = spec[kind]
            # choice: the material is the ground under the craft centre at that sample
            n_target = sp["base"] * fall * gain * dt
            if n_target <= 0:
                continue
            mat = material_fn(p[0], p[2])
            if kind not in presets["materialGates"].get(mat, []):
                continue
            n = _count(rng, n_target * materials["materials"][mat]["emit"][EMIT_KEY[kind]])
            if n == 0:
                continue
            r = np.sqrt(rng.random(n))
            a = rng.uniform(0, 2 * math.pi, n)
            ex, ez = r * np.cos(a) * fx / 2, r * np.sin(a) * fz / 2
            off = ax[None, :] * ex[:, None] + side[None, :] * ez[:, None]
            tb = t + rng.random(n) * dt
            pos = p[None, :] + off + vc[None, :] * (tb - t)[:, None]
            gx, gz = pos[:, 0], pos[:, 2]
            pos[:, 1] = ground_fn(gx, gz)
            nrm = np.linalg.norm(off, axis=1, keepdims=True)
            rad = np.where(nrm > 1e-6, off / np.maximum(nrm, 1e-9), ax[None, :])
            rs = rng.uniform(*spec["radialSpeedMs"], n)
            el = np.radians(rng.uniform(*sp["angleDeg"], n))
            v = rad * (rs * np.cos(el))[:, None] - sp["speedScale"] * vh[None, :]
            v[:, 1] = rs * np.sin(el)
            size = _grain_size(kind, presets, rng, n)
            life = _life(kind, presets, rng, n)
            out.add(kind, tb, pos, v, size, life, np.full(n, sp.get("r0M", 0.0)), mat, 1)


def emit(footsteps=None, hover=None, materials=None, presets=None, seed=0, material_fn=None,
         ground_height_fn=None, hover_load="landspeeder"):
    """Particles for a set of contacts and/or a hover path.

    footsteps: list of {"p","headingRad","load","material","t","side"} (bake.py format).
    hover: list of {"t","p":[x,height above ground at path (y),z],"v":[vx,vy,vz],"load"} at 24 fps.
    material_fn(x, z) -> material name for the hover (default 'sand').
    Returns a dict of per-particle arrays sorted by birth time: kind (index into KINDS), t0, p, v, size (m),
    life, r0 (dust blob radius), mat (index into 'materials'), src (0 contacts, 1 hover)."""
    rng = np.random.default_rng(seed)
    if ground_height_fn is None:
        ground_height_fn = lambda x, z: np.zeros_like(np.asarray(x, float))
    if material_fn is None:
        material_fn = lambda x, z: "sand"
    out = _Out(list(materials["materials"].keys()))
    for fs in sorted(footsteps or [], key=lambda f: (f.get("t", 0.0), f["p"][0], f["p"][2])):
        _emit_contact(out, rng, fs, materials, presets, 0)
    if hover:
        _emit_hover(out, rng, sorted(hover, key=lambda s: s["t"]), materials, presets, material_fn,
                    ground_height_fn, hover_load)
    return out.finish()


# ----------------------------------------------------------------------------- motion model

def _drag_k(kind, size, presets):
    """Quadratic drag k = 3 Cd rho_a / (4 rho_p d); scatter Cd 0.5, splash Cd 0.47; pebble and flake none."""
    rho_a = presets["air"]["density"]
    kd = presets["kinds"][kind]
    if kind == "scatter":
        return 3 * 0.5 * rho_a / (4 * kd["grainDensity"] * size)
    if kind == "splash":
        return 3 * 0.47 * rho_a / (4 * kd["density"] * size)
    return np.zeros_like(size)


def dust_radius(r0, age):
    """r(t) = r0 + 0.15 t^0.75 m."""
    return r0 + 0.15 * np.power(np.maximum(age, 0.0), 0.75)


def simulate(parts, t_frames, ground_height_fn=None, wind=None, presets=None, materials=None, dt=SUBSTEP):
    """Evaluate every particle at the times in t_frames (seconds, ascending).

    dust: blob. pos = p0 + v0 * 0.4 (1 - exp(-t/0.4)) + wind t - settling t, r(t) = r0 + 0.15 t^0.75,
          alive for 'life' seconds from birth; stops on the ground.
    scatter, splash: ballistic with quadratic drag (still air, as written), stop on first ground contact,
          stay (alive, motionless) 'life' seconds after landing, then are gone (they join the disturbed / wet mask).
    pebble, flake: ballistic, no drag; bounce with the source material's rigid.restitution / friction
          (Coulomb impulse on the horizontal speed); below 0.2 m/s of bounce speed they roll with
          deceleration rolling * g and rest; alive for 'life' seconds after coming to rest.
    Returns dict: pos (F,N,3), vel (F,N,3), alive (F,N) bool, size (F,N) (dust: r(t)), age (F,N), landings."""
    presets = presets or PRESETS
    materials = materials or MATERIALS
    wind = default_wind() if wind is None else np.asarray(wind, float)
    if ground_height_fn is None:
        ground_height_fn = lambda x, z: np.zeros_like(np.asarray(x, float))
    tf = np.asarray(t_frames, float)
    F, N = len(tf), len(parts["t0"])
    kind, t0, size, life = parts["kind"], parts["t0"], parts["size"], parts["life"]
    pos = np.zeros((F, N, 3), np.float32)
    vel = np.zeros((F, N, 3), np.float32)
    alive = np.zeros((F, N), bool)
    outsize = np.zeros((F, N), np.float32)
    age = np.zeros((F, N), np.float32)
    g = presets["air"]["g"]

    # ---- dust: closed form
    di = np.where(kind == KINDS.index("dust"))[0]
    if len(di):
        settle = presets["kinds"]["dust"]["settlingMs"]
        p0, v0, r0 = parts["p"][di], parts["v"][di], parts["r0"][di]
        for f, T in enumerate(tf):
            a = T - t0[di]
            ok = (a >= 0) & (a < life[di])
            ac = np.maximum(a, 0.0)
            rise = 0.4 * (1.0 - np.exp(-ac / 0.4))
            p = p0 + v0 * rise[:, None] + wind[None, :] * ac[:, None]
            p[:, 1] -= settle * ac
            gy = ground_height_fn(p[:, 0], p[:, 2])
            on = p[:, 1] <= gy
            p[:, 1] = np.maximum(p[:, 1], gy)
            v = v0 * np.exp(-ac / 0.4)[:, None] + wind[None, :]
            v[:, 1] -= settle
            v[on] = 0.0
            pos[f, di] = p
            vel[f, di] = v
            alive[f, di] = ok
            outsize[f, di] = dust_radius(r0, ac)
            age[f, di] = ac

    # ---- the rest: fixed substeps on a time grid that contains every frame time
    bi = np.where(kind != KINDS.index("dust"))[0]
    landings = {"splash": [], "scatter": []}
    if len(bi):
        mats = materials["materials"]
        mnames = parts["materials"]
        e_m = np.array([mats[n]["rigid"]["restitution"] for n in mnames])
        mu_m = np.array([mats[n]["rigid"]["friction"] for n in mnames])
        ro_m = np.array([mats[n]["rigid"]["rolling"] for n in mnames])
        mi = parts["mat"][bi]
        e, mu, roll = e_m[mi], mu_m[mi], ro_m[mi]
        k = np.zeros(len(bi))
        for kn in ("scatter", "splash"):
            s = kind[bi] == KINDS.index(kn)
            k[s] = _drag_k(kn, size[bi][s], presets)
        mode_ball = np.isin(kind[bi], [KINDS.index("scatter"), KINDS.index("splash")])
        tb = t0[bi]
        x = parts["p"][bi].astype(float).copy()
        v = parts["v"][bi].astype(float).copy()
        sz, lf = size[bi], life[bi]
        ended = np.full(len(bi), np.inf)                 # time of landing (ballistic) or rest (rigid)
        grounded = np.zeros(len(bi), bool)               # rigid: rolling on the ground
        # time grid
        start = min(tf[0], tb.min())
        grid = [start]
        for T in tf:
            if T > grid[-1] + 1e-12:
                nstep = int(math.ceil((T - grid[-1]) / dt - 1e-9))
                grid.extend(list(np.linspace(grid[-1], T, nstep + 1)[1:]))
        fi = 0
        landed_list = {"splash": [], "scatter": []}

        def record(T, f):
            ok = (tb <= T + 1e-12) & ((T < ended + lf))
            pos[f, bi] = x
            vel[f, bi] = v
            alive[f, bi] = ok
            outsize[f, bi] = sz
            age[f, bi] = np.maximum(T - tb, 0.0)

        for gi, T0 in enumerate(grid):
            while fi < F and abs(tf[fi] - T0) < 1e-9:
                record(T0, fi)
                fi += 1
            if gi + 1 == len(grid):
                break
            T1 = grid[gi + 1]
            h = T1 - np.maximum(tb, T0)                  # time each particle moves in this step
            run = (h > 1e-12) & np.isinf(ended)
            if not run.any():
                continue
            idx = np.where(run)[0]
            hh = h[idx][:, None]
            vi = v[idx]
            ball_air = (k[idx] > 0)[:, None]
            sp = np.linalg.norm(vi, axis=1, keepdims=True)
            acc = np.zeros_like(vi)
            acc[:, 1] = -g
            acc = acc - np.where(ball_air, k[idx][:, None] * sp * vi, 0.0)
            gr = grounded[idx]
            vi = vi + acc * hh
            vi[gr, 1] = 0.0
            if gr.any():                                 # rolling deceleration of grounded rigid bodies
                s = np.linalg.norm(vi[gr][:, [0, 2]], axis=1)
                s2 = np.maximum(s - roll[idx][gr] * g * h[idx][gr], 0.0)
                f = s2 / np.maximum(s, 1e-12)
                vi[gr, 0] *= f
                vi[gr, 2] *= f
                stop = np.zeros(len(idx), bool)
                stop[gr] = s2 < 0.01
                ended[idx[stop]] = T1
                vi[stop] = 0.0
            xi = x[idx] + vi * hh
            gy = ground_height_fn(xi[:, 0], xi[:, 2])
            hit = (xi[:, 1] <= gy) & ~gr
            if hit.any():
                hl = np.where(hit)[0]                    # local rows into idx
                hi = idx[hl]
                xi[hl, 1] = gy[hl]
                bal = mode_ball[hi]
                lb = hi[bal]                             # ballistic: stop, record a landing
                ended[lb] = T1
                vi[hl[bal]] = 0.0
                for j in lb:
                    landed_list["splash" if kind[bi[j]] == KINDS.index("splash") else "scatter"].append(j)
                rl, rg = hl[~bal], hi[~bal]              # rigid: bounce with restitution and Coulomb friction
                if len(rg):
                    vr = vi[rl]
                    vin = -vr[:, 1]
                    vout = e[rg] * vin
                    hs = np.linalg.norm(vr[:, [0, 2]], axis=1)
                    dv = np.minimum(hs, mu[rg] * (1.0 + e[rg]) * vin)
                    fr = (hs - dv) / np.maximum(hs, 1e-12)
                    vr[:, 0] *= fr
                    vr[:, 2] *= fr
                    rest = vout < 0.2
                    vr[:, 1] = np.where(rest, 0.0, vout)
                    grounded[rg[rest]] = True
                    vi[rl] = vr
            on = grounded[idx]
            xi[on, 1] = gy[on]
            x[idx] = xi
            v[idx] = vi
        for kn in ("splash", "scatter"):
            for j in landed_list[kn]:
                landings[kn].append({"p": x[j].tolist(), "size": float(sz[j]), "t": float(ended[j]),
                                     "material": mnames[mi[j]],
                                     "decalRadiusM": 1.25 * float(sz[j]) if kn == "splash" else 0.0})
    return {"t": tf, "pos": pos, "vel": vel, "alive": alive, "size": outsize, "age": age,
            "landings": landings}


def _load_defaults():
    pre = os.path.join(HERE, "particles_presets.json")
    mat = os.path.join(HERE, "materials.json")
    return (load_json(pre) if os.path.exists(pre) else None,
            load_json(mat) if os.path.exists(mat) else None)


PRESETS, MATERIALS = _load_defaults()
