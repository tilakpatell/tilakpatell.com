"""Traces on the ground: make them for one shot's clean ground and publish them.

    python traces.py canyon --shot walk              # the wash floor up the canyon
    python traces.py town --shot street              # Mos Eisley's main street
    python traces.py canyon --shot walk --crop 5380,1566,4,3 --look out.png
                                                     # a 4 x 3 m look, west/south corner given
    options: --master C:/Users/tilak/tatooine-master  --version v001  --far-only
             --near-cell 0.002 --far-cell 0.005  --near-size 26,20

Run it with the PC's line (PLAN.md): OMP_NUM_THREADS=4 OPENBLAS_NUM_THREADS=4
... nice -n 10 python traces.py ... A whole shot is a heavy job (about 200
million samples): it goes through the PC's queue. A --crop look of a few
metres ends inside a minute on one thread and needs none.

What it reads: the recipe (recipes/tatooine/traces.json), the land
(land/mouth/), the surfaces' clean ground for the shot
(surfaces/ground/<shot>/ground.json and its usdc), the cameras
(stage/cameras.usda), and for the town plan.json and people.json.

What it writes, into weathering/traces/<shot>/<version>/:

    far_A.exr, far_C.exr   the whole patch, on the surfaces' own grid
    near_A.exr, near_C.exr the box in front of the camera, finer
    cover.exr              one texel: inside the near box or not
    masks.exr              path, prints, turned, mud, salt, rill, blast,
                           oil, soot, scorch, on the far grid
    traces.usda            the layer (layer.py)
    causes.json            every way and print, with why it is there
    meta.json              grids, frames, versions, numbers, timings
    preview.png            the far height, lit low, 1,600 px

and then points weathering/traces/<shot>/traces.usda and current.json at
it (PLAN.md, "To publish").
"""
import argparse
import json
import math
import os
import re
import sys
import time

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import exr  # noqa: E402
import ground as G  # noqa: E402
import layer as LY  # noqa: E402
import look  # noqa: E402
import ways as W  # noqa: E402

RECIPE = os.path.join(HERE, "..", "..", "recipes", "tatooine", "traces.json")
VERSION = 1


def log(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)


# ---------------------------------------------------------------- cameras

def camera(master, shot):
    """Position (east, north, up) and forward (east, north) of a stage camera."""
    text = open(os.path.join(master, "stage", "cameras.usda"), encoding="utf-8").read()
    m = re.search(r'def Camera "%s".*?xformOp:transform = \(\((.*?)\)\)' % re.escape(shot), text, re.S)
    rows = [[float(v) for v in r.split(",")] for r in m.group(1).split("), (")]
    z = rows[2]
    t = rows[3]
    fwd = np.array([-z[0], z[2]])  # USD -z is forward; USD z = -north
    fwd /= np.linalg.norm(fwd)
    return np.array([t[0], -t[2], t[1]]), fwd


def near_window(cam, fwd, size, patch):
    """An axis-aligned box covering the view out to `size` (across, ahead),
    clipped to the patch (x0, z0, x1, z1)."""
    across, ahead = size
    right = np.array([fwd[1], -fwd[0]])
    pts = [cam[:2] - 0.5 * fwd, cam[:2] + ahead * fwd + 0.5 * across * right,
           cam[:2] + ahead * fwd - 0.5 * across * right, cam[:2] + 0.5 * across * right - 0.5 * fwd,
           cam[:2] - 0.5 * across * right - 0.5 * fwd]
    pts = np.array(pts)
    x0, z0 = np.maximum(pts.min(0), patch[:2])
    x1, z1 = np.minimum(pts.max(0), patch[2:])
    return float(x0), float(z0), float(x1), float(z1)


# ---------------------------------------------------------------- the causes

def canyon_scene(r, master, land, out_dir):
    """The canyon: the crew from the landed ship up the wash, an older
    Tusken bantha train in single file down it, a dewback patrol across,
    the Jawas' sandcrawler and the Jawas beside it, the ship's blast ring.
    Routes are least effort on the land; they are kept in causes.json."""
    sh = r["ship"]
    height = land.map("height")
    x0, z1 = land.x0, land.z0 + land.size

    def path(points, gentle=1.0, dear=None, margin=120.0):
        line = []
        for a, b in zip(points[:-1], points[1:]):
            # search only round this leg: its box and a margin, on whole samples
            c0 = max(0, int((min(a[0], b[0]) - margin - x0) / land.cell))
            c1 = min(height.shape[1], int((max(a[0], b[0]) + margin - x0) / land.cell) + 1)
            r0 = max(0, int((z1 - max(a[1], b[1]) - margin) / land.cell))
            r1 = min(height.shape[0], int((z1 - min(a[1], b[1]) + margin) / land.cell) + 1)
            h = np.asarray(height[r0:r1, c0:c1], np.float64)
            d = None if dear is None else dear[r0:r1, c0:c1]
            seg = W.route(h, x0 + c0 * land.cell, z1 - r0 * land.cell, land.cell, a, b, dear=d, gentle=gentle, step=2)
            line += seg if not line else seg[1:]
        smooth = W.chaikin(line, 3)
        return W.resample(smooth, 1.0)[0].tolist() + [smooth[-1].tolist()]  # 1 m segments

    # walkers pay more on scree and bare rock; the machine more still, and on slope
    win = (slice(0, None), slice(0, None))
    rough = np.asarray(land.map("talus")[win]) + np.asarray(land.map("rock")[win])
    dear_foot = 1.0 + 2.0 * np.clip(rough, 0, 1)
    dear_crawler = 1.0 + 8.0 * np.clip(rough, 0, 1)
    ship = tuple(sh["centre"])
    ramp = (ship[0] + 4.0, ship[1] + 18.0)  # the ramp's foot, ahead of the blast's core: ours
    up = (5468.0, 1847.0)  # 300 m up the canyon from the walk camera, along its view
    crew = path([ramp, (5336.0, 1490.0), (5384.0, 1572.0), up], dear=dear_foot)
    banthas = path([up, (5392.0, 1590.0), (5262.0, 1505.0)], dear=dear_foot)
    patrol = path([(5300.0, 1610.0), (5390.0, 1585.0), (5470.0, 1690.0)], dear=dear_foot)
    crawler = path([(5255.0, 1470.0), (5380.0, 1560.0), up], gentle=3.0, dear=dear_crawler)
    ways = [
        {"name": "the crew's way", "kind": "footpath", "line": crew, "width": 0.0, "age": 0.95,
         "why": "the ship's crew from its ramp up the wash; a footpath only in name: one walk out, so no worn tread (age 0.95 keeps it faint)"},
        {"name": "the Tuskens' track", "kind": "track", "line": banthas, "age": 0.6,
         "why": "Sand People ride single file to hide their numbers (A New Hope); their banthas use this line down the wash often enough to beat a track"},
    ]
    grooves = [
        {"kind": "crawler", "line": crawler, "age": 0.55, "why": "the Jawas' sandcrawler came up the wash (A New Hope's canyon); its gentlest line"},
        {"kind": "tail", "line": patrol, "age": 0.2, "why": "a sandtrooper's dewback, searching for the droids (A New Hope)"},
        {"kind": "wheels", "line": W.chaikin(np.asarray(crew) + np.array([0.7, -0.4]), 1).tolist(), "age": 0.02,
         "why": "R2-D2 rolling beside the crew"},
    ]
    uses = [
        (ways[0], {"kind": "human_boot", "count": 4, "age": [0.0, 0.06], "spread": 1.4, "one_way": True}),
        (ways[1], {"kind": "bantha", "count": 3, "age": [0.45, 0.62], "single_file": True, "one_way": True}),
        (ways[1], {"kind": "tusken", "count": 2, "age": [0.5, 0.6], "spread": 0.6, "one_way": True}),
        ({"line": patrol}, {"kind": "dewback", "count": 1, "age": [0.2, 0.2], "one_way": True}),
        ({"line": patrol}, {"kind": "human_boot", "count": 1, "age": [0.22, 0.22], "spread": 2.5, "one_way": True}),
        ({"line": crawler}, {"kind": "jawa", "count": 6, "age": [0.45, 0.6], "spread": 9.0}),
    ]
    prints = []
    for k, (way, use) in enumerate(uses):
        prints += W.feet(way, use, r["walkers"], r["seed"], key=k + 1)
    blasts = [{"centre": sh["centre"], "radius": sh["blast_radius"], "bank": sh["bank"],
               "pads": sh["pads"], "pad_size": sh["pad_size"], "pad_depth": sh["pad_depth"]}]
    return {"recipe": r, "seed": r["seed"], "land": land, "ways": ways, "grooves": grooves,
            "prints": prints, "blasts": blasts, "water": True}


def town_scene(r, master, window):
    """Mos Eisley: every street worn wall to wall; people, Jawas and beasts
    up and down the streets near the camera; the crew's way from bay 94 to
    the cantina and back, freshest; the docking bays' floors."""
    plan = json.load(open(os.path.join(master, "town", "plan.json"), encoding="utf-8"))
    people = json.load(open(os.path.join(master, "town", "people.json"), encoding="utf-8"))
    x0, z0, x1, z1 = window
    margin = 30.0

    def runs(line):
        """The parts of a line inside the patch and its margin, 1 m apart."""
        pts = W.resample(line, 1.0)[0].tolist() + [list(line[-1])]
        out, cur = [], []
        for p in pts:
            if x0 - margin <= p[0] <= x1 + margin and z0 - margin <= p[1] <= z1 + margin:
                cur.append(p)
            elif cur:
                out.append(cur)
                cur = []
        if cur:
            out.append(cur)
        return [c for c in out if len(c) >= 2]

    ways, grooves, prints, sweeps = [], [], [], []
    k = 0
    reach = 3.0
    houses = []
    for hz in plan["houses"]:
        P = np.asarray(hz["footprint"], float)
        if P[:, 0].max() < x0 - reach or P[:, 0].min() > x1 + reach or P[:, 1].max() < z0 - reach or P[:, 1].min() > z1 + reach:
            continue
        houses.append({"id": hz.get("id"), "poly": P.tolist(),
                       "doors": [(dr["edge"], dr["at"], dr["width"]) for dr in hz.get("doors", [])]})
    for s in plan["streets"]:
        if len(s["line"]) < 2:
            continue
        busy = 1.0 if s.get("district") == "first" else 0.5
        ways.append({"name": s["id"], "kind": "street", "line": s["line"], "width": s["width"], "busy": busy,
                     "age": 0.0, "why": f"a street of plan.json, {s['width']} m wall to wall"})
        for part in runs(s["line"]):
            L = W.length(part)
            spread = 0.8 * s["width"]
            # today's prints: people both ways across most of the width, a few Jawas, now and then a beast
            for use in ({"kind": "human_boot", "count": max(1, int(busy * L / 3)), "age": [0.05, 1.0], "spread": spread},
                        {"kind": "jawa", "count": int(busy * L / 25), "age": [0.1, 0.9], "spread": spread},
                        {"kind": "dewback", "count": 1 if busy >= 1 else 0, "age": [0.3, 0.3], "spread": 0.4 * spread},
                        {"kind": "eopie", "count": 1, "age": [0.6, 0.6], "spread": 0.5 * spread},
                        {"kind": "ronto", "count": 1 if busy >= 1 else 0, "age": [0.75, 0.75], "spread": 0.3 * spread}):
                if use["count"] <= 0:
                    continue
                k += 1
                prints += W.feet({"line": part}, use, r["walkers"], r["seed"], key=k)
                if use["kind"] == "dewback":
                    grooves.append({"kind": "tail", "line": part, "age": 0.3, "why": "a patrol's dewback (A New Hope)"})
            if s["width"] >= 6:  # landspeeders up and down the wider streets, a little off the middle
                base = np.asarray(part, float)
                d = np.gradient(base, axis=0)
                nrm = np.stack([-d[:, 1], d[:, 0]], 1) / np.maximum(np.hypot(d[:, 0], d[:, 1]), 1e-9)[:, None]
                passes = ((-0.18, 0.12), (0.22, 0.45)) if busy >= 1 else ((0.1, 0.6),)
                for off, age in passes:
                    sweeps.append({"line": (base + nrm * off * s["width"]).tolist(), "age": age,
                                   "why": f"a landspeeder down {s['id']} (A New Hope: Luke's X-34 in Mos Eisley)"})
    crew = people[-1]
    line = [[p[0], p[2]] for p in crew["path"]]
    half = len(line) // 2 + 1
    out_line, back_line = line[:half], line[half - 1:]
    k += 1
    prints += W.feet({"line": out_line}, {"kind": "human_boot", "count": 3, "age": [0.0, 0.03], "spread": 0.9, "one_way": True},
                     r["walkers"], r["seed"], key=k)
    k += 1
    prints += W.feet({"line": back_line}, {"kind": "human_boot", "count": 2, "age": [0.0, 0.01], "spread": 0.9, "one_way": True},
                     r["walkers"], r["seed"], key=k)
    grooves.append({"kind": "wheels", "line": W.chaikin(np.asarray(out_line) + np.array([0.6, 0.0]), 1).tolist(),
                    "age": 0.02, "why": "R2-D2 on the way to the cantina (A New Hope)"})
    bays = [{"centre": b["centre"], "radius": b["radius"]} for b in plan["bays"]]
    return {"recipe": r, "seed": r["seed"], "land": None, "ways": ways, "grooves": grooves,
            "prints": prints, "bays": bays, "water": False, "houses": houses, "sweeps": sweeps,
            "notes": {"crew": crew["path_note"], "frame": plan["about"]}}


# ---------------------------------------------------------------- rasters

_SCENE = None


def _init(scene):
    global _SCENE
    _SCENE = scene


def _band(job):
    """One band of rows, every tile across it (in a worker)."""
    x0, z1, cell, nx, nb, j, tile, masks = job
    A = np.zeros((nb, nx, 4), np.float32)
    C = np.zeros((nb, nx, 4), np.float32)
    Mk = np.zeros((nb, nx, len(G.MASKS)), np.float16) if masks else None
    for i in range(0, nx, tile):
        nt = min(tile, nx - i)
        o = G.evaluate(_SCENE, x0 + i * cell, z1 - j * cell, cell, nt, nb)
        A[:, i:i + nt] = np.stack([o["h"], o["flatten"], o["rmul"], o["mul"]], -1)
        C[:, i:i + nt] = np.stack([o["cr"], o["cg"], o["cb"], o["ca"]], -1)
        if masks:
            Mk[:, i:i + nt] = np.stack([o["masks"][m] for m in G.MASKS], -1)
    return j, A, C, Mk


def run_window(scene, x0, z1, cell, nx, nz, files, masks_file=None, band=128, tile=1024, workers=1):
    """Evaluates a window band by band and streams it into EXR files, in
    order, with `workers` processes (each sets its own 1 thread)."""
    wa = exr.Writer(files[0], nx, nz, ("R", "G", "B", "A"))
    wc = exr.Writer(files[1], nx, nz, ("R", "G", "B", "A"))
    wm = exr.Writer(masks_file, nx, nz, G.MASKS) if masks_file else None
    hmin, hmax = 0.0, 0.0
    jobs = [(x0, z1, cell, nx, min(band, nz - j), j, tile, bool(wm)) for j in range(0, nz, band)]
    if workers > 1:
        import multiprocessing as mp
        pool = mp.get_context("spawn").Pool(workers, initializer=_init, initargs=(scene,))
        results = pool.imap(_band, jobs)  # in order, a few ahead
    else:
        _init(scene)
        pool, results = None, map(_band, jobs)
    for n, (j, A, C, Mk) in enumerate(results):
        hmin, hmax = min(hmin, float(A[..., 0].min())), max(hmax, float(A[..., 0].max()))
        wa.write_rows(A)
        wc.write_rows(C)
        if wm:
            wm.write_rows(Mk)
        if n % 10 == 0:
            log(f"  rows {j + A.shape[0]} of {nz}")
    if pool:
        pool.close()
        pool.join()
    wa.close()
    wc.close()
    if wm:
        wm.close()
    return hmin, hmax


def preview(path, A_file, cell, out_px=1600, albedo=None):
    a = exr.read(A_file)
    h = a["R"]
    step = max(1, int(math.ceil(h.shape[1] / out_px)))
    hs = h[::step, ::step]
    mul = a["A"][::step, ::step]
    base = np.full(hs.shape + (3,), (0.55, 0.43, 0.32)) * mul[..., None]
    img = look.shade(hs, cell * step, albedo=base, sun_az=250, sun_el=12)
    look.scale_bar(img, cell * step, 1.0)
    from PIL import Image
    Image.fromarray(img).save(path)


def publish(folder, version):
    """Points <shot>/traces.usda and current.json at the new version, replaced
    whole (os.replace), retried while a render holds the old one open."""
    for name, text in (("traces.usda", f'#usda 1.0\n(\n    subLayers = [@./{version}/traces.usda@]\n)\n'),
                       ("current.json", json.dumps({"version": version}) + "\n")):
        tmp = os.path.join(folder, name + ".tmp")
        with open(tmp, "w", encoding="utf-8") as f:
            f.write(text)
        for _ in range(60):
            try:
                os.replace(tmp, os.path.join(folder, name))
                break
            except PermissionError:
                time.sleep(1)


# ---------------------------------------------------------------- main

def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("place", choices=("canyon", "town"))
    ap.add_argument("--shot", required=True)
    ap.add_argument("--master", default="C:/Users/tilak/tatooine-master")
    ap.add_argument("--version", default="v001")
    ap.add_argument("--land", default="mouth", help="land folder under land/: mouth, or mouth-v2 once the manager says")
    ap.add_argument("--near-cell", type=float, default=0.002)
    ap.add_argument("--far-cell", type=float, default=0.005)
    ap.add_argument("--near-size", default="26,20")
    ap.add_argument("--far-only", action="store_true")
    ap.add_argument("--workers", type=int, default=4, help="processes; the PC allows 4 threads a job")
    ap.add_argument("--crop", help="x0,z0,w,h in metres (west, south, width, depth): a look only")
    ap.add_argument("--look", help="where the crop's look goes (png)")
    a = ap.parse_args(argv)
    t0 = time.time()
    r = json.load(open(RECIPE, encoding="utf-8"))
    master = a.master
    out_root = os.path.join(master, "weathering", "traces", a.shot)

    if a.place == "canyon":
        meta_land = json.load(open(os.path.join(master, "land", a.land, "meta.json"), encoding="utf-8"))
        land = G.Land(os.path.join(master, "land", a.land), meta_land)
        gj = json.load(open(os.path.join(master, "surfaces", "ground", a.shot, "ground.json"), encoding="utf-8"))
        patch = (gj["eastM"], gj["northM"], gj["eastM"] + gj["sizeM"], gj["northM"] + gj["sizeM"])
        far_cell, far_nx, far_nz = gj["cellM"], gj["samples"], gj["samples"]
        cam, fwd = camera(master, a.shot)
        mesh = f"/World/Ground/{a.shot}"
        material = f"/World/Looks/ground_{a.shot}"
        clean_bound = gj.get("displacementBoundM", 0.06)  # the surfaces patch states it; 0.06 if not
        log("routes over the land")
        scene = canyon_scene(r, master, land, out_root)
    else:
        plan = json.load(open(os.path.join(master, "town", "plan.json"), encoding="utf-8"))
        c = next(c for c in plan["cameras"] if c["name"] == a.shot)
        cam = np.array([c["eye"][0], c["eye"][2], c["eye"][1]])
        fwd = np.array([c["look"][0] - c["eye"][0], c["look"][2] - c["eye"][2]])
        fwd /= np.linalg.norm(fwd)
        # 48 m across and from 5 m behind the camera to past the cantina's door: the whole
        # street the camera sees, its far part at 1 cm (a pixel there is 1.6 cm or more)
        x0 = round(float(cam[0]) - 24.0, 2)
        z0 = round(float(cam[1]) - 5.0, 2)
        patch = (x0, z0, x0 + 48.0, z0 + 95.0)
        far_cell = 0.01 if a.far_cell == 0.005 else a.far_cell
        far_nx, far_nz = int(round(48.0 / far_cell)) + 1, int(round(95.0 / far_cell)) + 1
        mesh, material, clean_bound = "/World/Ground/street", "/World/Looks/street_ground", 0.0458
        scene = town_scene(r, master, patch)
    log(f"{len(scene['prints'])} prints, {len(scene.get('ways', []))} ways, {len(scene.get('grooves', []))} grooves")

    if a.crop:
        x0, z0, w, d = [float(v) for v in a.crop.split(",")]
        cell = a.near_cell
        nx, nz = int(round(w / cell)) + 1, int(round(d / cell)) + 1
        o = G.evaluate(scene, x0, z0 + d, cell, nx, nz)
        base = np.full((nz, nx, 3), (0.55, 0.43, 0.32)) * o["mul"][..., None]
        img = look.shade(o["h"], cell, albedo=base, sun_az=250, sun_el=12)
        look.scale_bar(img, cell, 0.5)
        from PIL import Image
        Image.fromarray(img).save(a.look or "crop.png")
        log(f"crop {nx} x {nz}, h {o['h'].min() * 1000:.1f} to {o['h'].max() * 1000:.1f} mm, {time.time() - t0:.0f} s")
        return

    vdir = os.path.join(out_root, a.version)
    if os.path.exists(os.path.join(vdir, "meta.json")):
        sys.exit(f"{vdir} is published already: a version is never changed. Give --version.")
    os.makedirs(vdir, exist_ok=True)
    files = {"farA": os.path.join(vdir, "far_A.exr"), "farC": os.path.join(vdir, "far_C.exr")}
    log(f"far: {far_nx} x {far_nz} at {far_cell * 1000:.0f} mm")
    fmin, fmax = run_window(scene, patch[0], patch[3], far_cell, far_nx, far_nz,
                            (files["farA"], files["farC"]), os.path.join(vdir, "masks.exr"), workers=a.workers)
    near_box, nmin, nmax, nb = None, 0.0, 0.0, None
    if not a.far_only:
        across, ahead = [float(v) for v in a.near_size.split(",")]
        nb = near_window(cam, fwd, (across, ahead), patch)
        nx = int(round((nb[2] - nb[0]) / a.near_cell)) + 1
        nz = int(round((nb[3] - nb[1]) / a.near_cell)) + 1
        files.update(nearA=os.path.join(vdir, "near_A.exr"), nearC=os.path.join(vdir, "near_C.exr"),
                     cover=os.path.join(vdir, "cover.exr"))
        log(f"near: {nx} x {nz} at {a.near_cell * 1000:.0f} mm over {nb}")
        nmin, nmax = run_window(scene, nb[0], nb[3], a.near_cell, nx, nz, (files["nearA"], files["nearC"]),
                                workers=a.workers)
        exr.write(files["cover"], {"Y": np.ones((2, 2), np.float32)})
        # the near map's texel centres in the patch's st (texel i of n at (i + 0.5) / n)
        sx, sz = patch[2] - patch[0], patch[3] - patch[1]
        u0 = (nb[0] - patch[0] + 0.5 * far_cell) / (sx + far_cell)
        v0 = (nb[1] - patch[1] + 0.5 * far_cell) / (sz + far_cell)
        u1 = (nb[2] - patch[0] + 0.5 * far_cell) / (sx + far_cell)
        v1 = (nb[3] - patch[1] + 0.5 * far_cell) / (sz + far_cell)
        pu, pv = 0.5 * a.near_cell / (sx + far_cell), 0.5 * a.near_cell / (sz + far_cell)
        near_box = (u0 - pu, v0 - pv, u1 + pu, v1 + pv)
    deepest = max(-min(fmin, nmin), max(fmax, nmax))
    bound = clean_bound + deepest + 0.005
    rel = {k: "./" + os.path.basename(v) for k, v in files.items()}
    doc = f"traces on the ground for the {a.shot} shot, {a.version}: scripts/houdini/world/weathering/traces/traces.py"
    with open(os.path.join(vdir, "traces.usda"), "w", encoding="utf-8") as f:
        f.write(LY.usda(mesh, material, rel, near_box, bound, doc))
    causes = {"ways": [{k: v for k, v in w.items()} for w in scene.get("ways", [])],
              "grooves": scene.get("grooves", []), "prints": len(scene["prints"]),
              "blasts": scene.get("blasts", []), "sweeps": scene.get("sweeps", []), "houses": len(scene.get("houses", [])),
              "notes": scene.get("notes", {})}
    json.dump(causes, open(os.path.join(vdir, "causes.json"), "w", encoding="utf-8"), indent=1)
    preview(os.path.join(vdir, "preview.png"), files["farA"], far_cell)
    meta = {
        "what": "traces on the ground over the surfaces' clean ground", "shot": a.shot, "place": a.place,
        "version": a.version, "land": (a.land if a.place == "canyon" else None), "tool": "scripts/houdini/world/weathering/traces/traces.py", "toolVersion": VERSION,
        "recipe": "scripts/houdini/world/recipes/tatooine/traces.json", "seed": r["seed"],
        "frame": "x east, z north, metres, the region's frame (town: plan.json's frame); rows north first, corner-aligned",
        "far": {"x0": patch[0], "z0": patch[1], "sizeX": patch[2] - patch[0], "sizeZ": patch[3] - patch[1],
                "cell": far_cell, "samplesX": far_nx, "samplesZ": far_nz,
                "files": ["far_A.exr", "far_C.exr", "masks.exr"]},
        "near": None if not nb else {"box": nb, "cell": a.near_cell, "st": near_box,
                                     "files": ["near_A.exr", "near_C.exr", "cover.exr"]},
        "channels": {"A": "R height added (m), G flatten (0..1), B roughness multiplier, A colour multiplier",
                     "C": "premultiplied colour laid over (linear) and its alpha",
                     "masks": list(G.MASKS)},
        "heightRangeM": [min(fmin, nmin), max(fmax, nmax)], "displacementBoundM": bound,
        "mesh": mesh, "material": material, "prints": len(scene["prints"]),
        "seconds": round(time.time() - t0),
        "over": ("surfaces/ground/%s/ground_%s.usdc" % (a.shot, a.shot)) if a.place == "canyon" else "a stand-in street ground (frames.py)",
    }
    json.dump(meta, open(os.path.join(vdir, "meta.json"), "w", encoding="utf-8"), indent=1)
    publish(out_root, a.version)
    log(f"published {vdir} in {time.time() - t0:.0f} s")


if __name__ == "__main__":
    main()
