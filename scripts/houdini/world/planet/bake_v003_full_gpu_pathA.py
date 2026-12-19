"""Tatooine map v003, full planet, GPU Path A (Geomorphology v2): 98,304 level-7 tiles + 32,766 level-6..0 tiles =
131,070 tiles, written in the production v003 eight-file schema + geomorphology sidecars (`p.bin`, `g.png`:
bed_p, cover_t, fluvial_fl, exposure_age, drained_a), using `publish_v003.encode_tile` / `coarsen`.

    nedo python -B bake_v003_full_gpu_pathA.py smoke  [--workers N]
    nedo python -B bake_v003_full_gpu_pathA.py run    (--blocks f/tj0_ti0,... | --all) [--out DIR] [--workers N] [--vram-gb G]
    nedo python -B bake_v003_full_gpu_pathA.py coarsen [--out DIR]
    nedo python -B bake_v003_full_gpu_pathA.py coverage --out DIR
    nedo python -B bake_v003_full_gpu_pathA.py verify-full [--out DIR] [--workers N] [--joins]
    nedo python -B bake_v003_full_gpu_pathA.py plan [--out DIR]

Every GPU/heavy run goes through C:\\houdini-space\\tools\\take_place.py (--memory 48 --host-guard).
All outputs go on D:\\ (`D:\\tat-v003-pilot-v2`, `D:\\tat-v003-bake-v2`).
--all is the ONLY way to launch the full 6,144-block planet bake (empty/missing --blocks is always refused).
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import math
import os
import shutil
import sys
import time
import traceback
from concurrent.futures import FIRST_COMPLETED, ProcessPoolExecutor, wait
from pathlib import Path

import numpy as np

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
MASTER = Path(r"C:\Users\tilak\tatooine-master")
WORKER = MASTER / "work" / "_workers" / "w-claude-v003-full-planet-bake"
_WT_CODE = Path(r"D:\wt-tatooine-geomorph-v2\scripts\houdini\world\planet")
if (HERE / "v003.py").exists() and (HERE / "publish_v003.py").exists():
    CODE = HERE
elif (_WT_CODE / "v003.py").exists():
    CODE = _WT_CODE
else:
    CODE = WORKER / "code" / "e6c55ccd624a" / "scripts" / "houdini" / "world" / "planet"
SYS_SITE = Path(r"C:\Users\tilak\AppData\Local\Programs\Python\Python312\Lib\site-packages")
for _p in (str(CODE), str(HERE)):
    if _p not in sys.path:
        sys.path.insert(0, _p)
if str(SYS_SITE) not in sys.path:
    sys.path.append(str(SYS_SITE))

RECIPE = CODE.parent / "recipes" / "tatooine" / "planet.json"
DUNES_JSON = CODE.parent / "recipes" / "tatooine" / "dunes.json"
MAP = MASTER / "planet" / "map" / "v002" / "planet"
REGION = MASTER / "work" / "agy-accel-v001" / "region_ctx.npz"
_LOCAL_PLACES = HERE / "parity" / "ref_places.json"
PLACES = _LOCAL_PLACES if _LOCAL_PLACES.exists() else (MASTER / "work" / "agy-claude-v003-gpu-bake-v001" / "parity" / "ref_places.json")
R4096 = MASTER / "planet" / "work" / "r4096h"
RENDER_STATE = MASTER / "notes" / "orders" / "render-state.json"
OUT_FULL = Path(r"D:\tat-v003-bake-v2")
OUT_SMOKE = Path(r"D:\tat-v003-pilot-v2")
PROTECTED = [MASTER / "planet" / "map" / n for n in ("", "v001", "v002", "v003", "v003-bake", "v003-sample", "v003-sample-r1",
                                                     "v003-sample-r2", "dunes", "backdrop")]
MODE = "gpu-pathA-geomorph-v2"
MATERIALS_JSON = MASTER / "physics" / "materials.json"
DRAIN_ITERS = 24
EDGE_SYMM_PX = 48.0   # > edgecheck.py D=32: symmetric cross-face blend band for cube edges & 3-way corners
STEER_K, STEER_DEG, STEER_SIGMA = 0.7, (2.0, 12.0), 2.0
WASH_CELLS = (3.0, 40.0)
CANON_COMMIT = "agy/tatooine-geomorph-v2"


def sha256_file(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


PIN = dict(
    landform=sha256_file(CODE / "landform.py") if (CODE / "landform.py").exists() else "dev",
    recipe=sha256_file(RECIPE) if RECIPE.exists() else "dev",
)

TILE = 256
L7 = 7
NT = 128
BS = 4
NB = NT // BS
HALO = 40
E = 2
GROUND = ["rock", "talus", "gravel", "pavement", "varnish", "sand", "silt", "deposit", "fresh", "salt", "ledge"]
WIND = ["wind1_east", "wind1_north", "wind2_east", "wind2_north"]
DER = ["flow"] + WIND + ["wear_dust", "wear_streak", "wear_drift", "sand_depth", "stones", "boulders", "plants"]
GEOMORPH = ["bed_p", "cover_t", "fluvial_fl", "exposure_age", "drained_a"]
F32 = ["height"] + GROUND + DER + GEOMORPH                             # 29 float32 planes a block
U8 = ["area", "physics", "albedo_srgb_r", "albedo_srgb_g", "albedo_srgb_b"]
SMOKE_BLOCKS = [(1, 124, 124), (2, 0, 0), (4, 0, 124),                 # cube corner 7/1/127_127 | 7/2/0_0 | 7/4/127_0
                (0, 72, 108), (0, 72, 112),                            # Beggar's Canyon, Jundland, Northern Dune Sea, Mos Eisley
                (0, 0, 80), (4, 124, 80)]                              # face 0/4 edge pair
LEVEL_COUNTS = {L: 6 * 4 ** L for L in range(8)}
T0 = time.time()


def utc():
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


def log(*a):
    msg = f"[{utc()} {time.time() - T0:8.1f}s] " + " ".join(str(x) for x in a)
    print(msg, flush=True)
    if LOGF.get("f"):
        LOGF["f"].write(msg + "\n")
        LOGF["f"].flush()


LOGF: dict = {}


def tile_name(L, face, tj, ti, kind):
    return f"tiles/{L}/{face}/{tj}_{ti}.{kind}"


KINDS = ["h.bin", "m.png", "n.png", "v.png", "w.png", "a.png", "e.png", "x.png", "p.bin", "g.png"]


def free_phys_gib():
    import ctypes
    from ctypes import wintypes as W

    class MS(ctypes.Structure):
        _fields_ = [("dwLength", W.DWORD), ("dwMemoryLoad", W.DWORD)] + [(n, ctypes.c_ulonglong) for n in (
            "ullTotalPhys", "ullAvailPhys", "ullTotalPageFile", "ullAvailPageFile", "ullTotalVirtual", "ullAvailVirtual",
            "ullAvailExtendedVirtual")]
    m = MS()
    m.dwLength = ctypes.sizeof(MS)
    ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m))
    return m.ullAvailPhys / (1 << 30)


def peak_mb():
    try:
        import ctypes
        from ctypes import wintypes as W

        class PMC(ctypes.Structure):
            _fields_ = [("cb", W.DWORD), ("PageFaultCount", W.DWORD)] + [(n, ctypes.c_size_t) for n in (
                "PeakWorkingSetSize", "WorkingSetSize", "QuotaPeakPagedPoolUsage", "QuotaPagedPoolUsage",
                "QuotaPeakNonPagedPoolUsage", "QuotaNonPagedPoolUsage", "PagefileUsage", "PeakPagefileUsage")]
        c = PMC()
        c.cb = ctypes.sizeof(PMC)
        k = ctypes.WinDLL("kernel32")
        k.GetCurrentProcess.restype = W.HANDLE
        k.K32GetProcessMemoryInfo.argtypes = [W.HANDLE, ctypes.POINTER(PMC), W.DWORD]
        if k.K32GetProcessMemoryInfo(k.GetCurrentProcess(), ctypes.byref(c), c.cb):
            return round(c.PeakPagefileUsage / 2 ** 20), round(c.PeakWorkingSetSize / 2 ** 20)
    except Exception:  # noqa: BLE001
        pass
    return None, None


def guard_out(out):
    o = Path(out).resolve()
    for p in PROTECTED:
        pr = p.resolve()
        if o == pr or (p.name == "v003-bake" and (pr in o.parents)):
            raise SystemExit(f"refused: {o} is a protected map folder; this bake writes only its own clean folder")
    if o.name == "current.json":
        raise SystemExit("refused: current.json")
    return o


def render_phase():
    try:
        return json.loads(RENDER_STATE.read_text(encoding="utf-8")).get("phase")
    except (OSError, ValueError):
        return None


def all_blocks():
    return [(f, bi * BS, bj * BS) for f in range(6) for bj in range(NB) for bi in range(NB)]


def block_id(face, ti0, tj0):
    return f"{face}/{tj0}_{ti0}"


def block_tile_names(face, ti0, tj0):
    names = [f"7/{face}/{tj}_{ti}" for tj in range(tj0, tj0 + BS) for ti in range(ti0, ti0 + BS)]
    names += [f"6/{face}/{tj}_{ti}" for tj in range(tj0 // 2, tj0 // 2 + 2) for ti in range(ti0 // 2, ti0 // 2 + 2)]
    names += [f"5/{face}/{tj0 // 4}_{ti0 // 4}"]
    return names


def parse_blocks(s):
    out = []
    for item in s.split(","):
        item = item.strip()
        if not item:
            continue
        f, rest = item.split("/")
        tj0, ti0 = (int(x) for x in rest.split("_"))
        if ti0 % BS or tj0 % BS:
            raise SystemExit(f"block {item}: ti0 and tj0 must be multiples of {BS}")
        out.append((int(f), ti0, tj0))
    return out


def same_pin(a):
    return bool(a) and a.get("landform") == PIN["landform"] and a.get("recipe") == PIN["recipe"]


# ------------------------------------------------------------------------------------------- code digest
def code_shas():
    files = {"landform_cuda.py": CODE / "landform_cuda.py" if (CODE / "landform_cuda.py").exists() else HERE / "landform_cuda.py",
             "landform_cuda_v003.py": CODE / "landform_cuda_v003.py" if (CODE / "landform_cuda_v003.py").exists() else HERE / "landform_cuda_v003.py",
             "bake_v003_full_gpu_pathA.py": Path(__file__).resolve(), "region_ctx.npz": REGION,
             "ref_places.json": PLACES, "materials.json": MATERIALS_JSON}
    for f in ("v003.py", "publish_v003.py", "backdrop.py", "cube.py", "landform.py", "causes.py", "albedo.py", "dunes.py"):
        if (CODE / f).exists():
            files[f"planet/{f}"] = CODE / f
    files["recipes/tatooine/planet.json"] = RECIPE
    files["recipes/tatooine/dunes.json"] = DUNES_JSON
    return {k: sha256_file(p) for k, p in files.items() if p.exists()}


def code_digest(shas):
    return hashlib.sha256(json.dumps(shas, sort_keys=True).encode()).hexdigest()[:16]


# ------------------------------------------------------------------------------------------- ledger
def read_ledger(out):
    p = Path(out) / "ledger.jsonl"
    last, blocks, recs = {}, {}, 0
    if not p.exists():
        return last, blocks, recs
    with open(p, "rb") as f:
        data = f.read()
    end = data.rfind(b"\n")
    for ln in data[:end].split(b"\n") if end >= 0 else []:
        try:
            r = json.loads(ln)
        except ValueError:
            continue
        recs += 1
        ev = r.get("event")
        if ev in ("tile", "coarse"):
            last[r["tile"]] = r
        elif ev == "block":
            blocks[r["block"]] = r
    return last, blocks, recs


class LedgerWriter:
    def __init__(self, out):
        self.path = Path(out) / "ledger.jsonl"
        self.f = open(self.path, "ab")
        if self.f.tell() > 0:
            with open(self.path, "rb") as r:
                r.seek(-1, 2)
                if r.read(1) != b"\n":
                    self.f.write(b"\n")
        self.n = 0

    def write(self, recs, sync=False):
        self.f.write(b"".join((json.dumps(r, separators=(",", ":")) + "\n").encode() for r in recs))
        self.f.flush()
        self.n += 1
        if sync or self.n % 25 == 0:
            os.fsync(self.f.fileno())

    def close(self):
        self.f.flush()
        os.fsync(self.f.fileno())
        self.f.close()


def tile_on_disk(out, rec, check):
    L, f, tj, ti = rec["level"], rec["face"], rec["tj"], rec["ti"]
    if set(rec.get("files", {})) != set(KINDS):
        return False
    tot = 0
    for kind, s in rec["files"].items():
        p = Path(out) / tile_name(L, f, tj, ti, kind)
        try:
            st = p.stat()
        except OSError:
            return False
        tot += st.st_size
        if check == "sha" and sha256_file(p) != s:
            return False
    return tot == rec.get("bytes", tot)


def block_done(out, b, last, blocks, check):
    face, ti0, tj0 = b
    br = blocks.get(block_id(face, ti0, tj0))
    if br is None or not same_pin(br.get("pin")) or br.get("mode") != MODE:
        return False
    for n in block_tile_names(face, ti0, tj0):
        r = last.get(n)
        if r is None or not same_pin(r.get("pin")) or r.get("mode") != MODE:
            return False
        if check != "none" and not tile_on_disk(out, r, check):
            return False
    return True


# ------------------------------------------------------------------------------------------- bake.json / plan.json
def bake_meta(out, shas, run_args):
    p = Path(out) / "bake.json"
    meta = json.loads(p.read_text(encoding="utf-8")) if p.exists() else None
    dig = code_digest(shas)
    if meta is None:
        meta = dict(what="map v003 global bake, GPU Path A Geomorphology v2 (bake_v003_full_gpu_pathA.py)",
                    created=utc(), pin=PIN, commit=CANON_COMMIT, mode=MODE,
                    pins=[dict(pin=PIN, commit=CANON_COMMIT, dirtyAtPin=[], since=utc(), mode=MODE)], codes={},
                    producer=dict(gpu="landform_cuda_v003 + landform_cuda Geomorphology v2 (cross-face symmetric edge/corner blending)",
                                  codec="publish_v003.encode_tile / coarsen + v003.py (8 core files + p.bin, g.png geomorph sidecars)",
                                  blocks="6 x 32 x 32 macro-blocks of 4 x 4 level-7 tiles, halo 40"),
                    byteExact=False,
                    note="GPU Path A Geomorphology v2: stratigraphic caprock mesas, real Beggar's Canyon incision, "
                         "organic obstacle-aware Gao/Werner dunes, calibrated Roering ranges, Sentinel-2 albedo, "
                         "cross-face symmetric cube-edge blending, and published p.bin/g.png channels.",
                    protected="never planet/map/v003-bake, v003, v002, current.json",
                    runs=[])
    elif not same_pin(meta.get("pin")) or meta.get("mode") != MODE:
        raise SystemExit(f"refused: {p} has pin {meta.get('pin')} mode {meta.get('mode')}, not this bake's")
    meta["codes"][dig] = shas
    meta.setdefault("runs", []).append(dict(started=utc(), **run_args))
    Path(out).mkdir(parents=True, exist_ok=True)
    tmp = p.with_name(".bake.json.part")
    tmp.write_text(json.dumps(meta, indent=1), encoding="utf-8")
    os.replace(tmp, p)
    return meta, dig


def write_plan(out, extra):
    p = Path(out) / "plan.json"
    prev = json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}
    plan = dict(prev)
    plan.update(dict(when=utc(), pin=PIN, commit=CANON_COMMIT, mode=MODE,
                     levelSevenTiles=LEVEL_COUNTS[7], coarseTiles=sum(LEVEL_COUNTS[L] for L in range(7)),
                     tilesTotal=sum(LEVEL_COUNTS.values()), levels={str(L): LEVEL_COUNTS[L] for L in range(8)},
                     filesTotal=len(KINDS) * sum(LEVEL_COUNTS.values()), blocks=6 * NB * NB, blockTiles=f"{BS}x{BS}", haloPx=HALO,
                     out=str(Path(out)), byteExact=False))
    plan.update(extra)
    tmp = p.with_name(".plan.json.part")
    tmp.write_text(json.dumps(plan, indent=1), encoding="utf-8")
    os.replace(tmp, p)
    return plan


# ------------------------------------------------------------------------------------------- GPU side (nedo venv)
def _ss_t(e0, e1, x):
    t = ((x - e0) / (e1 - e0)).clamp(0, 1)
    return t * t * (3.0 - 2.0 * t)


def _bilinear_tensor(arr, fy, fx):
    """Bilinear sample (C, H, W) tensor at 1D fractional indices (fy, fx) -> (C, M)."""
    _, H, W = arr.shape
    x0 = fx.floor().long().clamp(0, W - 2)
    y0 = fy.floor().long().clamp(0, H - 2)
    ax = (fx - x0.to(fx.dtype)).clamp(0, 1).to(arr.dtype)
    ay = (fy - y0.to(fy.dtype)).clamp(0, 1).to(arr.dtype)
    v00 = arr[:, y0, x0]
    v01 = arr[:, y0, x0 + 1]
    v10 = arr[:, y0 + 1, x0]
    v11 = arr[:, y0 + 1, x0 + 1]
    return (v00 * (1 - ax) + v01 * ax) * (1 - ay) + (v10 * (1 - ax) + v11 * ax) * ay


class GPU:
    def __init__(self, vram_gb):
        import torch
        import landform_cuda as LC
        import landform_cuda_v003 as V
        import publish_v003 as P
        self.torch, self.LC, self.V, self.P = torch, LC, V, P
        self.dev = torch.device("cuda:0")
        total = torch.cuda.get_device_properties(self.dev).total_memory
        self.vram_cap = vram_gb * 2 ** 30
        self.frac = min(1.0, self.vram_cap / total)
        torch.cuda.set_per_process_memory_fraction(self.frac, self.dev)
        torch.backends.cudnn.deterministic = True
        torch.backends.cudnn.benchmark = False
        torch.set_num_threads(2)
        self.recipe = json.loads(RECIPE.read_text(encoding="utf-8"))
        self.R = self.recipe["body"]["radiusKm"] * 1000.0
        self.cell_m = self.R * (math.pi / 2) / V.N7
        self.places = json.loads(PLACES.read_text(encoding="utf-8"))["places"]
        self.maps = {"height": np.load(MAP / "height.npy", mmap_mode="r"), "province": np.load(MAP / "masks.npy", mmap_mode="r")[..., 7]}
        self.region = V.RegionCtx(REGION, self.dev, self.R)
        self.edge = V.edge_fields_for(self.maps, self.recipe)
        if self.edge is None:
            raise SystemExit("r4096h edge fields missing: cube-edge blending cannot run")
        self.wind = {k: np.load(R4096 / f"{k}.npy", mmap_mode="r") for k in WIND}
        self.sand = np.load(R4096 / "sand.npy", mmap_mode="r")
        self.smap = json.loads(MATERIALS_JSON.read_text(encoding="utf-8"))
        self.threshold = float(json.loads(DUNES_JSON.read_text(encoding="utf-8"))["weights"]["thresholdMS"])
        self.device_name = torch.cuda.get_device_name(0)

    def _run_grid(self, d64, base_h, aw):
        """Run Geomorphology v2 synthesis + metric-exact MFD drainage + contour smooth on one grid."""
        torch, LC = self.torch, self.LC
        h, g, aid, pid, aux = LC.synthesize_macro_cuda(
            d64.to(torch.float32), base_h.to(torch.float32), aw.to(torch.float32),
            self.cell_m, seed=self.recipe["map"]["seed"], R=self.R,
            use_jfa=True, thermal_iters=8, d64=d64, return_aux=True,
        )
        dists8, cell_area = LC._metric_8_dists_cuda(d64, self.R)
        A_m2, la = LC.mfd_drain_metric_cuda(h, dists8, cell_area, iters=DRAIN_ITERS)
        A_m2 = torch.maximum(A_m2, aux["bc_A"])
        la = torch.log10(A_m2.clamp(min=1.0))
        hs = self.smooth(h).float()
        return h, g, aid, pid, la, hs, aux

    def synth(self, face, ti0, tj0):
        V = self.V
        d64, base_h, aw = V.block_inputs(face, ti0, tj0, BS, BS, HALO, self.maps, self.recipe, self.places, self.region, self.dev)
        h, g, aid, pid, la, hs, aux = self._run_grid(d64, base_h, aw)
        ws = aux["ws"]
        n = BS * TILE
        c = slice(HALO, HALO + n)
        alb = V.desert_albedo(g[c, c].float(), ws[c, c].to(self.torch.float32), self.recipe["orbit"]["albedo"], bed_p=aux["bed_p"][c, c])
        return d64, ws, h, g, aid, pid, alb, la, hs, aux

    def fidelity(self, face, ti0, tj0):
        torch = self.torch
        with torch.no_grad():
            ref = self.V.synthesize_block(face, ti0, tj0, BS, BS, HALO, self.maps, self.recipe, self.places, self.region, self.dev)
            d64, aw, h, g, aid, pid, alb, la, hs, aux = self.synth(face, ti0, tj0)
            c = slice(HALO, HALO + BS * TILE)
            res = {k: bool(torch.equal(a, b)) for k, a, b in (("h", ref["h"], h[c, c]), ("ground", ref["ground"], g[c, c]),
                                                               ("area", ref["area"], aid[c, c]), ("phys", ref["phys"], pid[c, c]),
                                                               ("albedo", ref["albedo"], alb))}
        return res

    def face_bilinear(self, F_arr, d):
        torch, V = self.torch, self.V
        f, s, t = V.face_of_t(d)
        N = F_arr.shape[1]
        fx = (s + 1) * 0.5 * N - 0.5
        fy = (t + 1) * 0.5 * N - 0.5
        out = torch.zeros(f.shape, dtype=torch.float64, device=d.device)
        for face in torch.unique(f).tolist():
            m = f == face
            out[m] = V._bilinear_f64_t(F_arr[face], fy[m], fx[m])
        return out

    def face_blend(self, fields, d, band_cells=None):
        """publish_v003.face_blend with C1 border continuation and wide edge band (MAP_EDGE_CELLS_H=6.0)."""
        torch, V = self.torch, self.V
        B = V.MAP_EDGE_CELLS_H if band_cells is None else float(band_cells)
        M = d.shape[0]
        outs = [torch.zeros(M, dtype=torch.float64, device=d.device) for _ in fields]
        ws = torch.zeros(M, dtype=torch.float64, device=d.device)
        nf = torch.zeros(M, dtype=torch.int8, device=d.device)
        full = torch.zeros(M, dtype=torch.bool, device=d.device)
        for face, k, fx, fy, wt in V.face_reads_t(d, fields[0].shape[1], B):
            for o, F_arr in zip(outs, fields):
                o[k] += wt * V._bilinear_f64_t(F_arr[face], fy, fx, extrap=True)
            ws[k] += wt
            nf[k] += 1
            full[k] |= wt >= 1.0
        blend = (nf > 1) | ~full
        return [torch.where(blend, o / ws.clamp(min=1e-12), self.face_bilinear(F_arr, d)) for o, F_arr in zip(outs, fields)]

    def smooth(self, h):
        torch = self.torch
        F = torch.nn.functional
        r = int(3 * STEER_SIGMA)
        x = torch.arange(-r, r + 1, device=h.device, dtype=torch.float64)
        k = torch.exp(-0.5 * (x / STEER_SIGMA) ** 2)
        k /= k.sum()
        a = F.pad(h.double()[None, None], (r, r, r, r), mode="replicate")
        a = F.conv2d(F.conv2d(a, k[None, None, None, :]), k[None, None, :, None])
        return a[0, 0]

    def physics(self, G, erg, slope):
        torch, v003 = self.torch, self.P.v003
        mats, smap = v003.PHYSICS, self.smap["surfaceMap"]
        masks = dict(G, dunes=G["sand"] * erg)
        best = torch.full_like(slope, -1.0)
        idx = torch.full(slope.shape, mats.index(smap.get("default", "sand")), dtype=torch.uint8, device=slope.device)
        for name, spec in smap["masks"].items():
            m = masks.get(name)
            if m is None:
                continue
            score = torch.where(m > 0.05, m + spec["priority"] * 1e-3, -1.0)
            win = score > best
            best = torch.where(win, score, best)
            idx[win] = mats.index(spec["material"])
        rock = mats.index("rock")
        for k, name in enumerate(mats):
            if name != "rock":
                idx[(idx == k) & (slope > self.smap["materials"][name]["reposeDeg"] + 10)] = rock
        return idx

    def _edge_symmetric_blend(self, face, ti0, tj0, d_e, aw_e, pack_own):
        """Cross-face symmetric tent blend across cube edges and 3-way corners for all grid-dependent channels
        (height, 11 ground masks, log10 drained area la, smoothed hs, bed_p, cover_t, fluvial_fl, log10 age).
        Every direction within EDGE_SYMM_PX (40 px > edgecheck D=32) receives the identical face-weighted average
        regardless of which cube face tile requests it. Zero cost on interior blocks (~88% of planet)."""
        torch, V = self.torch, self.V
        Hh, Ww = d_e.shape[:2]
        flat_d = d_e.reshape(-1, 3)
        C = pack_own.shape[0]
        acc = torch.zeros((C, Hh * Ww), dtype=torch.float64, device=self.dev)
        wsum = torch.zeros(Hh * Ww, dtype=torch.float64, device=self.dev)
        aw_acc = torch.zeros((7, Hh * Ww), dtype=torch.float64, device=self.dev)
        own_flat = pack_own.double().reshape(C, -1)
        aw_flat = aw_e.double().permute(2, 0, 1).reshape(7, -1)
        for f2, k, fx, fy, wt in V.face_reads_t(flat_d, V.N7, EDGE_SYMM_PX):
            if f2 == face:
                acc[:, k] += wt[None, :] * own_flat[:, k]
                aw_acc[:, k] += wt[None, :] * aw_flat[:, k]
                wsum[k] += wt
            else:
                # Tight bounding box on neighbor face f2 + HALO padding
                i0 = int(math.floor(float(fx.min()))) - HALO
                i1 = int(math.ceil(float(fx.max()))) + HALO + 2
                j0 = int(math.floor(float(fy.min()))) - HALO
                j1 = int(math.ceil(float(fy.max()))) + HALO + 2
                wn, hn = i1 - i0, j1 - j0
                d2, bh2, aw2 = V.block_inputs_box(f2, i0, j0, wn, hn, self.maps, self.recipe, self.places, self.region, self.dev)
                h2, g2, _, _, la2, hs2, aux2 = self._run_grid(d2, bh2, aw2)
                pack2 = torch.cat([
                    h2[None], g2.permute(2, 0, 1), la2[None], hs2[None],
                    aux2["bed_p"][None], aux2["cover_t"][None], aux2["fluvial_fl"][None],
                    torch.log10(aux2["exposure_age"].clamp(min=10.0))[None],
                ], dim=0).double()
                smp = _bilinear_tensor(pack2, fy - j0, fx - i0)
                smp_aw = _bilinear_tensor(aux2["ws"].double().permute(2, 0, 1), fy - j0, fx - i0)
                acc[:, k] += wt[None, :] * smp
                aw_acc[:, k] += wt[None, :] * smp_aw
                wsum[k] += wt
                del d2, bh2, aw2, h2, g2, la2, hs2, aux2, pack2, smp, smp_aw
        inv = 1.0 / wsum.clamp(min=1e-12)
        blended = (acc * inv[None, :]).reshape(C, Hh, Ww).float()
        aw_b = (aw_acc * inv[None, :]).reshape(7, Hh, Ww).permute(1, 2, 0).float()
        aw_b = aw_b / aw_b.sum(-1, keepdim=True).clamp(min=1e-9)
        return blended, aw_b

    def derive(self, h_e, g_e, d_e, la, hs_e, erg):
        torch, P = self.torch, self.P
        R = self.R
        h = h_e.double()
        gr = g_e.double().clamp(0, 1)
        d = d_e.double()
        Hh, Ww = h.shape
        Pp = d * R
        ei = torch.gradient(Pp, dim=1)[0]
        ej = torch.gradient(Pp, dim=0)[0]
        hi = torch.gradient(h, dim=1)[0]
        hj = torch.gradient(h, dim=0)[0]
        a11 = (ei * ei).sum(-1)
        a12 = (ei * ej).sum(-1)
        a22 = (ej * ej).sum(-1)
        det = (a11 * a22 - a12 * a12).clamp(min=1e-6)
        ci = (a22 * hi - a12 * hj) / det
        cj = (a11 * hj - a12 * hi) / det
        grad = ci[..., None] * ei + cj[..., None] * ej
        cellm = 0.5 * (a11.sqrt() + a22.sqrt())
        slope = torch.rad2deg(torch.atan(torch.linalg.norm(grad, dim=-1)))
        flat = d.reshape(-1, 3)
        # Cross-face C1 blended wind & sand depth (eliminates cube-edge steps in wind1/2 & sand_depth!)
        ws_and_sand = self.face_blend([self.wind[k] for k in WIND] + [self.sand], flat)
        w = [x.reshape(Hh, Ww) for x in ws_and_sand[:4]]
        depth = ws_and_sand[4].reshape(Hh, Ww).clamp(min=0.0)
        sinc = math.sin(math.radians(25.0)) / math.radians(25.0)
        RE = RN = 0.0
        for we, wn in ((w[0], w[1]), (w[2], w[3])):
            Vv = torch.hypot(we, wn)
            dp = 0.5 * Vv ** 2 * (Vv - self.threshold).clamp(min=0)
            RE = RE + dp * sinc * we / Vv.clamp(min=1e-9)
            RN = RN + dp * sinc * wn / Vv.clamp(min=1e-9)
        rdp = torch.hypot(RE, RN)
        toward = torch.rad2deg(torch.where(rdp > 0, torch.atan2(RE, RN), torch.atan2(w[0] + w[2], w[1] + w[3]))) % 360.0
        yv = torch.zeros_like(d)
        yv[..., 1] = 1.0
        north = yv - (yv * d).sum(-1, keepdim=True) * d
        nl = torch.linalg.norm(north, dim=-1, keepdim=True)
        north = torch.where(nl > 1e-9, north / nl.clamp(min=1e-12), torch.tensor([-1.0, 0.0, 0.0], dtype=d.dtype, device=d.device))
        east = torch.cross(north, d, dim=-1)
        tw = torch.deg2rad(toward)[..., None]
        wv = torch.sin(tw) * east + torch.cos(tw) * north
        lee = torch.rad2deg(torch.atan((-(grad * wv).sum(-1)).clamp(min=0.0)))
        G = {g: gr[..., k] for k, g in enumerate(GROUND)}
        flood = _ss_t(6.32, 7.4, la) * (G["deposit"] + G["fresh"]).clamp(0, 1)
        flatm = (1 - G["rock"] - 0.5 * G["talus"]).clamp(0, 1) * _ss_t(0.82, 0.97, torch.cos(torch.deg2rad(slope)))
        shelter = _ss_t(0.5, 5.0, lee)
        dust = (P.WEAR_DUST_PATCH * flatm * (0.55 + 0.45 * shelter) * (1 - flood) * (1 - G["fresh"])).clamp(0, 1)
        cell2 = cellm ** 2
        wash = _ss_t(torch.log10(WASH_CELLS[0] * cell2), torch.log10(WASH_CELLS[1] * cell2), la)
        face_m = torch.maximum(torch.maximum(G["rock"], 0.8 * G["ledge"]), 0.5 * G["talus"])
        steep = _ss_t(4.0, 20.0, slope)
        streak = (wash * (0.25 + face_m) * (1 - G["salt"]) * (1 - 0.7 * G["sand"])
                  + 0.5 * face_m * steep * (1 - G["fresh"])).clamp(0, 1)
        supply = (G["sand"] + 0.15 * G["deposit"] + 0.3 * G["silt"]).clamp(0.08, 1)
        obstacle = (G["talus"] + G["ledge"] + 0.5 * G["rock"] + shelter).clamp(0, 1)
        drift = (P.WEAR_DRIFT_PATCH * supply * (1 - 0.8 * flood) * flatm * obstacle).clamp(0, 1)
        PL = P.PLACE
        kk = (PL["kFan"] + (PL["kRubble"] - PL["kFan"]) * G["talus"]) / PL["kRubble"]
        kk = kk * (torch.maximum(torch.maximum(G["deposit"], G["gravel"]), G["pavement"]) + G["talus"]).clamp(0, 1)
        stones = (kk * (1 - G["sand"]) * (1 - G["rock"]) * (1 - torch.maximum(G["salt"], G["silt"]))).clamp(0, 1)
        s = _ss_t(3.0, 15.0, slope)
        boulders = ((G["talus"] * (0.4 + 0.6 * s) + 0.3 * G["ledge"] + 0.15 * G["rock"] * s).clamp(0, 1)
                    * (1 - G["sand"]) * (1 - G["salt"])).clamp(0, 1)
        wet = _ss_t(6.0, 8.0, la)
        plants = ((1 + PL["wetGain"] * wet) / (1 + PL["wetGain"]) * (1 - PL["pavementCut"] * G["pavement"])
                  * (1 - G["rock"] * (1 - PL["ledgeShare"] * G["ledge"])) * (1 - G["salt"])
                  * (1 - (G["sand"] / PL["sandMoving"]).clamp(0, 1)) * ((PL["maxSlopeDeg"] - slope) / 10.0).clamp(0, 1)).clamp(0, 1)
        hs = hs_e.double()
        hi2 = torch.gradient(hs, dim=1)[0]
        hj2 = torch.gradient(hs, dim=0)[0]
        gs = (((a22 * hi2 - a12 * hj2) / det)[..., None] * ei + ((a11 * hj2 - a12 * hi2) / det)[..., None] * ej)
        gn = torch.linalg.norm(gs, dim=-1)
        ghat = gs / gn.clamp(min=1e-12)[..., None]
        k_st = STEER_K * _ss_t(STEER_DEG[0], STEER_DEG[1], torch.rad2deg(torch.atan(gn)))
        ws = []
        for we, wnn in ((w[0], w[1]), (w[2], w[3])):
            V3 = we[..., None] * east + wnn[..., None] * north
            T3 = V3 - (k_st * (V3 * ghat).sum(-1))[..., None] * ghat
            m0, m1 = torch.linalg.norm(V3, dim=-1), torch.linalg.norm(T3, dim=-1)
            T3 = T3 * torch.where(m1 > 0.25 * m0, m0 / m1.clamp(min=1e-9), 1.0)[..., None]
            ws += [(T3 * east).sum(-1), (T3 * north).sum(-1)]
        phys = self.physics(G, erg, slope)
        flow_a = 10.0 ** la
        return dict(physics=phys, flow=flow_a, wind1_east=ws[0], wind1_north=ws[1], wind2_east=ws[2], wind2_north=ws[3],
                    wear_dust=dust, wear_streak=streak, wear_drift=drift, sand_depth=depth, stones=stones, boulders=boulders,
                    plants=plants, drained_a=flow_a)

    def block(self, face, ti0, tj0):
        """(f32 (29, 1024, 1024), u8 (5, 1024, 1024)) of a block's core, planes in F32 / U8 order."""
        torch = self.torch
        with torch.no_grad():
            d64, aw, h, g, aid, pid, alb, la, hs, aux = self.synth(face, ti0, tj0)
            n = BS * TILE
            e = slice(HALO - E, HALO + n + E)
            h_e, g_e, d_e = h[e, e], g[e, e], d64[e, e]
            la_e, hs_e, aw_e = la[e, e], hs[e, e], aw[e, e]
            bed_p_e = aux["bed_p"][e, e]
            cov_t_e = aux["cover_t"][e, e]
            fl_e = aux["fluvial_fl"][e, e]
            age_e = aux["exposure_age"][e, e]
            # Symmetric cross-face blend ONLY on cube-edge / corner blocks (~12% of planet)
            is_edge = (ti0 == 0) or (ti0 + BS == NT) or (tj0 == 0) or (tj0 + BS == NT)
            if is_edge:
                pack_own = torch.cat([
                    h_e[None], g_e.permute(2, 0, 1), la_e[None], hs_e[None],
                    bed_p_e[None], cov_t_e[None], fl_e[None],
                    torch.log10(age_e.clamp(min=10.0))[None],
                ], dim=0)
                blended, aw_e = self._edge_symmetric_blend(face, ti0, tj0, d_e, aw_e, pack_own)
                h_e = blended[0]
                g_e = blended[1:12].permute(1, 2, 0).clamp(0.0, 1.0)
                la_e = blended[12]
                hs_e = blended[13]
                bed_p_e = blended[14]
                cov_t_e = blended[15].clamp(0.0, 12.75)
                fl_e = blended[16].clamp(0.0, 1.0)
                age_e = (10.0 ** blended[17]).clamp(100.0, 2.0e5)
            aid_e = torch.argmax(aw_e, dim=-1).to(torch.uint8)
            erg_e = aw_e[..., 0].double().clamp(0.0, 1.0)   # continuous erg weight matching publish_v003.py:491
            der = self.derive(h_e, g_e, d_e, la_e.double(), hs_e, erg_e)
            k = slice(E, E + n)
            # Recompute Sentinel-2 albedo on the (possibly edge-blended) core ground + aw + bed_p
            alb_core = self.V.desert_albedo(g_e[k, k].float(), aw_e[k, k].float(), self.recipe["orbit"]["albedo"], bed_p=bed_p_e[k, k])
            f32 = torch.stack(
                [h_e[k, k].float()]
                + [g_e[k, k, i].float() for i in range(11)]
                + [der[nm][k, k].float() for nm in DER]
                + [bed_p_e[k, k].float(), cov_t_e[k, k].float(), fl_e[k, k].float(), age_e[k, k].float(), der["drained_a"][k, k].float()],
                0,
            )
            u8 = torch.stack([aid_e[k, k], der["physics"][k, k], alb_core[..., 0], alb_core[..., 1], alb_core[..., 2]], 0)
            fin = bool(torch.isfinite(f32).all())
            f32n, u8n = f32.cpu().numpy(), u8.cpu().numpy()
            del d64, aw, h, g, aid, pid, alb, la, hs, aux, der, alb_core, f32, u8
        if not fin:
            raise RuntimeError(f"block {block_id(face, ti0, tj0)}: a non-finite value on the GPU")
        return f32n, u8n

    def vram(self):
        t = self.torch
        return dict(peakAllocMB=round(t.cuda.max_memory_allocated(self.dev) / 2 ** 20, 1),
                    peakReservedMB=round(t.cuda.max_memory_reserved(self.dev) / 2 ** 20, 1),
                    capMB=round(self.vram_cap / 2 ** 20, 1), fraction=round(self.frac, 4))


# ------------------------------------------------------------------------------------------- CPU workers (production codec)
_W: dict = {}


def worker_init(out):
    import publish_v003 as P
    import v003
    from PIL import Image
    _W.update(P=P, v003=v003, Image=Image, out=Path(out), dirs=set())


def _write_tile(root, L, face, tj, ti, coded):
    """Writes all 10 files (8 core + p.bin, g.png); returns ({kind: sha}, {kind: size})."""
    v003, Image = _W["v003"], _W["Image"]
    sha, size = {}, {}
    for kind in KINDS:
        a = coded[kind]
        p = root / tile_name(L, face, tj, ti, kind)
        dd = p.parent
        if dd not in _W["dirs"]:
            dd.mkdir(parents=True, exist_ok=True)
            _W["dirs"].add(dd)
        if kind in ("h.bin", "p.bin"):
            b = np.ascontiguousarray(a, "<u2").tobytes()
        else:
            arr = np.ascontiguousarray(np.asarray(a, np.uint8))
            if arr.shape != (TILE, TILE, 4):
                raise v003.Invalid(f"tile must be {TILE}x{TILE}x4")
            buf = io.BytesIO()
            Image.fromarray(arr, "RGBA").save(buf, format="PNG", optimize=False)
            b = buf.getvalue()
        with open(p, "wb") as f:
            f.write(b)
        sha[kind] = hashlib.sha256(b).hexdigest()
        size[kind] = len(b)
    return sha, size


def encode_block(args):
    out, face, ti0, tj0, f32, u8, meta = args
    P, v003 = _W["P"], _W["v003"]
    root = Path(out)
    t0, c0 = time.time(), time.process_time()
    recs, raws, files = [], {}, {}
    alb_bad = clipped = nbytes = 0
    base = dict(pin=meta["pin"], commit=CANON_COMMIT, code=meta["code"], mode=MODE, block=meta["block"], run=meta["run"],
                pid=os.getpid())
    for lj in range(BS):
        for li in range(BS):
            ti, tj = ti0 + li, tj0 + lj
            rs, cs = slice(lj * TILE, (lj + 1) * TILE), slice(li * TILE, (li + 1) * TILE)
            ts = time.time()
            ch = {nm: f32[k, rs, cs] for k, nm in enumerate(F32)}
            ch["area"] = u8[0, rs, cs]
            ch["physics"] = u8[1, rs, cs]
            srgb = u8[2:5, rs, cs]
            lin = v003.srgb_to_linear(srgb.astype(np.float64) / 255.0)
            ch["albedo_r"], ch["albedo_g"], ch["albedo_b"] = lin[0], lin[1], lin[2]
            clipped += int((ch["sand_depth"] > 255.5 * v003.SAND_STEP_M).sum())
            coded = P.encode_tile(ch)
            alb_bad += int((coded["a.png"][..., :3] != np.moveaxis(srgb, 0, -1)).sum())
            sha, size = _write_tile(root, 7, face, tj, ti, coded)
            raws[(7, tj, ti)], files[(7, tj, ti)] = coded, sha
            nb = int(sum(size.values()))
            nbytes += nb
            recs.append(dict(event="tile", t=utc(), tile=f"7/{face}/{tj}_{ti}", level=7, face=face, tj=tj, ti=ti, files=sha,
                             bytes=nb, seconds=round(time.time() - ts, 3), attempt=1, inBatch=lj * BS + li, **base))
    for L in (6, 5):
        sc = 2 ** (7 - L)
        for pj in range(BS // sc):
            for pi in range(BS // sc):
                tj, ti = tj0 // sc + pj, ti0 // sc + pi
                kids = [(L + 1, 2 * tj + a, 2 * ti + b) for a in (0, 1) for b in (0, 1)]
                ts = time.time()
                coded = P.coarsen([[raws[(L + 1, 2 * tj + a, 2 * ti + b)] for b in (0, 1)] for a in (0, 1)])
                sha, size = _write_tile(root, L, face, tj, ti, coded)
                dig = hashlib.sha256(json.dumps([files[k] for k in kids], sort_keys=True).encode()).hexdigest()
                raws[(L, tj, ti)], files[(L, tj, ti)] = coded, sha
                nb = int(sum(size.values()))
                nbytes += nb
                recs.append(dict(event="coarse", t=utc(), tile=f"{L}/{face}/{tj}_{ti}", level=L, face=face, tj=tj, ti=ti,
                                 files=sha, bytes=nb, children=dig, seconds=round(time.time() - ts, 3), **base))
    pk, pw = peak_mb()
    for r in recs:
        r["peakMB"] = pk
    return dict(records=recs, cpuS=round(time.process_time() - c0, 3), wallS=round(time.time() - t0, 3), albedoMismatch=alb_bad,
                sandClipped=clipped, bytes=nbytes, peakMB=pk, peakWsMB=pw, pid=os.getpid())


def coarsen_one(args):
    out, L, face, tj, ti, kid_files, meta = args
    P = _W["P"]
    root = Path(out)
    ts = time.time()
    raw = [[P.read_raw(root, L + 1, face, 2 * tj + a, 2 * ti + b) for b in (0, 1)] for a in (0, 1)]
    coded = P.coarsen(raw)
    sha, size = _write_tile(root, L, face, tj, ti, coded)
    dig = hashlib.sha256(json.dumps(kid_files, sort_keys=True).encode()).hexdigest()
    pk, _ = peak_mb()
    return dict(event="coarse", t=utc(), tile=f"{L}/{face}/{tj}_{ti}", level=L, face=face, tj=tj, ti=ti, files=sha,
                bytes=int(sum(size.values())), children=dig, seconds=round(time.time() - ts, 3), peakMB=pk, pin=meta["pin"],
                commit=CANON_COMMIT, code=meta["code"], mode=MODE, run=meta["run"], pid=os.getpid())


def verify_chunk(args):
    out, items = args
    P, v003 = _W["P"], _W["v003"]
    root = Path(out)
    fails, n_files, n_dec, n_coarse = [], 0, 0, 0
    for (L, f, tj, ti, files) in items:
        name = f"{L}/{f}/{tj}_{ti}"
        raw, bad = {}, False
        for kind in KINDS:
            p = root / tile_name(L, f, tj, ti, kind)
            try:
                b = p.read_bytes()
            except OSError:
                fails.append(f"{name}: {kind} missing")
                bad = True
                continue
            n_files += 1
            if hashlib.sha256(b).hexdigest() != files.get(kind):
                fails.append(f"{name}: {kind} SHA-256 differs from the ledger")
                bad = True
                continue
            try:
                if kind in ("h.bin", "p.bin"):
                    if len(b) != TILE * TILE * 2:
                        raise v003.Invalid(f"{len(b)} bytes")
                    raw[kind] = np.frombuffer(b, "<u2").reshape(TILE, TILE)
                else:
                    raw[kind] = v003.read_png(io.BytesIO(b))
                    if raw[kind].shape != (TILE, TILE, 4):
                        raise v003.Invalid(f"shape {raw[kind].shape}")
            except Exception as e:  # noqa: BLE001
                fails.append(f"{name}: {kind}: {e}")
                bad = True
        if bad:
            continue
        try:
            ch = P.decode_raw(raw)
            n_dec += 1
        except v003.Invalid as e:
            fails.append(f"{name}: {e}")
            continue
        h = raw["h.bin"]
        if np.any(h == 0) or np.any(h == 65535):
            fails.append(f"{name}: a height at the codec's end (unset?)")
        for c, v in ch.items():
            if not np.all(np.isfinite(v)):
                fails.append(f"{name}: {c} not finite")
        if L < L7:
            try:
                kids = [[P.read_raw(root, L + 1, f, 2 * tj + a, 2 * ti + b) for b in (0, 1)] for a in (0, 1)]
                again = P.coarsen(kids)
                n_coarse += 1
            except (OSError, v003.Invalid) as e:
                fails.append(f"{name}: its children: {e}")
                continue
            for kind, v in again.items():
                if not np.array_equal(np.asarray(v), np.asarray(raw[kind])):
                    fails.append(f"{name}: {kind} is not its children coarsened by the rules")
    return dict(fails=fails, files=n_files, decoded=n_dec, coarseChecked=n_coarse, tiles=len(items))


def joins_chunk(args):
    out, key, js = args
    P = _W["P"]
    root = Path(out)
    need = sorted({T for jn in js for T in (jn[0], jn[1])})
    dec = {T: P.decode_raw(P.read_raw(root, L7, T[0], T[1], T[2])) for T in need}
    jr = P.join_stats(dec, js, [])
    fails, worst = [], {}
    for name, g in jr.items():
        for label, v in g.items():
            if not v["pass"]:
                fails.append(f"chunk {list(key)}: join {label} {name}: {v}")
            ratio = (v["p95"] / max(v["insideP95"], 1e-12)) if "p95" in v else (v["changeShare"] / max(v["insideChangeShare"], 1e-12))
            worst.setdefault(name, {})[label] = dict(ratioToInside=round(ratio, 3), chunk=list(key), **v)
    return dict(key=list(key), pairs=len(js), within=sum(1 for j in js if j[0][0] == j[1][0]),
                faceEdge=sum(1 for j in js if j[0][0] != j[1][0]), fails=fails, worst=worst, height=jr["height"])


# ------------------------------------------------------------------------------------------- run
def child_env():
    for v in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS", "NUMEXPR_NUM_THREADS", "NUMBA_NUM_THREADS"):
        os.environ[v] = "1"
    os.environ["PYTHONDONTWRITEBYTECODE"] = "1"


def run_lock(out):
    import msvcrt
    p = Path(out) / "run.lock"
    fd = os.open(str(p), os.O_RDWR | os.O_CREAT)
    try:
        msvcrt.locking(fd, msvcrt.LK_NBLCK, 1)
    except OSError:
        os.close(fd)
        raise SystemExit(f"refused: another run holds {p}")
    return fd


def cmd_run(a, blocks, out, label):
    out = guard_out(out)
    out.mkdir(parents=True, exist_ok=True)
    lock = run_lock(out)
    log_dir = out / "logs"
    log_dir.mkdir(parents=True, exist_ok=True)
    run = time.strftime("%Y%m%dT%H%M%S", time.gmtime()) + f"-{os.getpid()}"
    LOGF["f"] = open(log_dir / f"bake-{label}-{run}.log", "a", encoding="utf-8")
    phase = render_phase()
    log(f"{label} {run}: out {out}, render-state phase {phase!r}, free RAM {free_phys_gib():.1f} GiB, "
        f"disk free {shutil.disk_usage(out).free / 1e9:.1f} GB")
    shas = code_shas()
    meta_b, code = bake_meta(out, shas, dict(run=run, label=label, workers=a.workers, vramGB=a.vram_gb, blocks=len(blocks)))
    last, bdone, nrec = read_ledger(out)
    t_scan = time.time()
    todo = [b for b in blocks if not block_done(out, b, last, bdone, a.resume_check)]
    log(f"ledger: {nrec} records; {len(blocks)} blocks asked, {len(blocks) - len(todo)} done already (skipped, check "
        f"{a.resume_check}, {time.time() - t_scan:.1f} s), {len(todo)} to make; code digest {code}")
    summary = dict(run=run, label=label, started=utc(), out=str(out), blocks=len(blocks), skipped=len(blocks) - len(todo),
                   toMake=len(todo), workers=a.workers, vramCapGB=a.vram_gb, renderPhase=phase, code=code, pin=PIN, mode=MODE)
    gpu = None
    stop = None
    made_blocks = made_tiles = 0
    gpu_ms, cpu_s, io_wall, alb_bad, clipped, nbytes = [], [], [], 0, 0, 0
    worker_peaks = {}
    min_free = 1e9
    fails = []
    led = LedgerWriter(out)
    t_run = time.time()
    if todo:
        child_env()
        gpu = GPU(a.vram_gb)
        log(f"GPU {gpu.device_name}: VRAM cap {a.vram_gb} GB (fraction {gpu.frac:.4f}), cell {gpu.cell_m:.2f} m, "
            f"cross-face edge blend {EDGE_SYMM_PX} px, dunes threshold {gpu.threshold} m/s")
        if a.fidelity:
            fb = todo[0]
            fid = gpu.fidelity(*fb)
            summary["fidelity"] = dict(block=block_id(*fb), **fid)
            log(f"fidelity vs landform_cuda_v003.synthesize_block on block {block_id(*fb)}: {fid}")
            if not all(fid.values()):
                raise SystemExit("Path A synth differs from synthesize_block: stop")
            gpu.torch.cuda.reset_peak_memory_stats(gpu.dev)
        meta = dict(pin=PIN, code=code, run=run)
        pool = ProcessPoolExecutor(a.workers, initializer=worker_init, initargs=(str(out),))
        inflight = {}
        last_log = time.time()

        def drain(block_until_below):
            nonlocal made_blocks, made_tiles, alb_bad, clipped, nbytes, stop
            while inflight and len(inflight) >= block_until_below:
                done, _ = wait(list(inflight), return_when=FIRST_COMPLETED)
                for fu in done:
                    bm = inflight.pop(fu)
                    try:
                        res = fu.result()
                    except Exception as e:  # noqa: BLE001
                        msg = f"block {bm['block']}: worker failed: {e!r}"
                        log(msg)
                        fails.append(msg)
                        led.write([dict(event="fail", t=utc(), block=bm["block"], error=repr(e)[:400],
                                        trace=traceback.format_exc()[-1500:], run=run, pin=PIN, mode=MODE)])
                        if "BrokenProcessPool" in type(e).__name__:
                            stop = "the worker pool broke"
                        continue
                    recs = res["records"]
                    dig = hashlib.sha256(json.dumps([r["files"] for r in recs], sort_keys=True).encode()).hexdigest()
                    blk = dict(event="block", t=utc(), block=bm["block"], face=bm["face"], ti0=bm["ti0"], tj0=bm["tj0"],
                               tiles=len(recs), files=dig, bytes=res["bytes"], gpuMs=bm["gpuMs"], cpuS=res["cpuS"],
                               wallS=res["wallS"], albedoMismatch=res["albedoMismatch"], sandClipped=res["sandClipped"],
                               pin=PIN, mode=MODE, code=code, run=run, commit=CANON_COMMIT)
                    led.write(recs + [blk])
                    made_blocks += 1
                    made_tiles += sum(1 for r in recs if r["level"] == L7)
                    cpu_s.append(res["cpuS"])
                    io_wall.append(res["wallS"])
                    alb_bad += res["albedoMismatch"]
                    clipped += res["sandClipped"]
                    nbytes += res["bytes"]
                    worker_peaks[res["pid"]] = max(worker_peaks.get(res["pid"], 0), res["peakMB"] or 0)

        try:
            for bi, b in enumerate(todo):
                if stop:
                    break
                fr = free_phys_gib()
                min_free = min(min_free, fr)
                waited = 0
                while fr < a.min_free_gib and waited < 1800:
                    if waited == 0:
                        log(f"free RAM {fr:.1f} GiB < {a.min_free_gib}: pausing new blocks")
                    drain(1)
                    time.sleep(10)
                    waited += 10
                    fr = free_phys_gib()
                    min_free = min(min_free, fr)
                if fr < a.min_free_gib:
                    stop = f"free RAM stayed under {a.min_free_gib} GiB for 30 min"
                    break
                if bi % 16 == 0:
                    df = shutil.disk_usage(out).free / 1e9
                    if df < a.min_disk_gb:
                        stop = f"disk free {df:.1f} GB < {a.min_disk_gb} GB: stopped (resumable)"
                        break
                    ph = render_phase()
                    if ph in ("FREEZE", "DRAW"):
                        stop = f"render-state phase {ph}: stopped (resumable)"
                        break
                face, ti0, tj0 = b
                t = time.perf_counter()
                f32, u8 = gpu.block(face, ti0, tj0)
                ms = (time.perf_counter() - t) * 1000.0
                gpu_ms.append(ms)
                vr = gpu.torch.cuda.max_memory_reserved(gpu.dev)
                if vr > gpu.vram_cap:
                    stop = f"VRAM reserved {vr / 2**20:.0f} MB over the cap"
                    break
                bm = dict(block=block_id(face, ti0, tj0), face=face, ti0=ti0, tj0=tj0, gpuMs=round(ms, 1))
                inflight[pool.submit(encode_block, (str(out), face, ti0, tj0, f32, u8, dict(meta, block=bm["block"])))] = bm
                del f32, u8
                drain(a.workers + 2)
                if time.time() - last_log > a.log_every or bi == len(todo) - 1:
                    last_log = time.time()
                    el = time.time() - t_run
                    rate = made_tiles / max(el, 1e-9)
                    vv = gpu.vram()
                    log(f"{made_blocks}/{len(todo)} blocks ({made_tiles} L7 tiles) {rate:.2f} L7/s, "
                        f"GPU {np.mean(gpu_ms[-200:]):.1f} ms/block, VRAM {vv['peakAllocMB']}/{vv['peakReservedMB']} MB, "
                        f"free RAM {fr:.1f} GiB")
            drain(1)
        except KeyboardInterrupt:
            stop = "interrupted"
        finally:
            try:
                drain(1)
            except Exception as e:  # noqa: BLE001
                log(f"drain after stop: {e!r}")
            led.close()
            led = None
            pool.shutdown(wait=True, cancel_futures=True)
    if led is not None:
        led.close()
    l7_wall = time.time() - t_run
    vv = gpu.vram() if gpu else None
    summary.update(madeBlocks=made_blocks, madeL7Tiles=made_tiles, madeTilesAllLevelsInBlocks=made_blocks * 21, stopped=stop,
                   fails=fails, blockPhaseWallS=round(l7_wall, 1), gpuMsPerBlock=dict(
                       n=len(gpu_ms), mean=round(float(np.mean(gpu_ms)), 1) if gpu_ms else None,
                       median=round(float(np.median(gpu_ms)), 1) if gpu_ms else None, max=round(float(np.max(gpu_ms)), 1) if gpu_ms else None),
                   workerCpuSPerBlock=round(float(np.mean(cpu_s)), 3) if cpu_s else None,
                   workerWallSPerBlock=round(float(np.mean(io_wall)), 3) if io_wall else None,
                   l7TilesPerS=round(made_tiles / max(l7_wall, 1e-9), 2) if made_tiles else None, vram=vv, minFreeRamGiB=round(min_free, 1),
                   workerPeakCommitMB=max(worker_peaks.values(), default=None), mainPeakCommitMB=peak_mb()[0], mainPeakWsMB=peak_mb()[1],
                   albedoMismatch=alb_bad, sandClipped=clipped, bytesWritten=nbytes,
                   bytesPerTileInBlocks=round(nbytes / max(made_blocks * 21, 1)))
    log(f"block phase ended: {made_blocks} blocks, {made_tiles} L7 tiles in {l7_wall:.1f} s, stop {stop!r}, fails {len(fails)}")
    if not stop and not fails and a.coarsen_upper:
        summary["coarsenUpper"] = coarsen_upper(out, a.workers, code, run)
    summary["ended"] = utc()
    summary["seconds"] = round(time.time() - t_run, 1)
    (log_dir / "runs").mkdir(parents=True, exist_ok=True)
    (log_dir / "runs" / f"{run}.json").write_text(json.dumps(summary, indent=1), encoding="utf-8")
    meta_b = json.loads((out / "bake.json").read_text(encoding="utf-8"))
    meta_b["runs"][-1].update(ended=utc(), made=made_blocks, stopped=stop)
    (out / "bake.json").write_text(json.dumps(meta_b, indent=1), encoding="utf-8")
    log(f"{label} {run} ended: {json.dumps({k: summary[k] for k in ('madeBlocks', 'madeL7Tiles', 'stopped', 'seconds')})}")
    os.close(lock)
    return summary


def coarsen_upper(out, workers, code, run):
    out = Path(out)
    last, _, _ = read_ledger(out)
    ok = {}
    for n, r in last.items():
        if same_pin(r.get("pin")) and r.get("mode") == MODE:
            ok[(r["level"], r["face"], r["tj"], r["ti"])] = r
    meta = dict(pin=PIN, code=code, run=run)
    made, kept = [], 0
    t0 = time.time()
    child_env()
    led = LedgerWriter(out)
    with ProcessPoolExecutor(workers, initializer=worker_init, initargs=(str(out),)) as pool:
        for L in range(4, -1, -1):
            parents = sorted({(f, tj // 2, ti // 2) for (l, f, tj, ti) in ok if l == L + 1})
            tasks = []
            for f, tj, ti in parents:
                kids = [(L + 1, f, 2 * tj + a, 2 * ti + b) for a in (0, 1) for b in (0, 1)]
                if not all(k in ok for k in kids):
                    continue
                kid_files = [ok[k]["files"] for k in kids]
                dig = hashlib.sha256(json.dumps(kid_files, sort_keys=True).encode()).hexdigest()
                prev = ok.get((L, f, tj, ti))
                if prev is not None and prev.get("children") == dig and tile_on_disk(out, prev, "stat"):
                    kept += 1
                    continue
                tasks.append((str(out), L, f, tj, ti, kid_files, meta))
            recs = list(pool.map(coarsen_one, tasks, chunksize=8)) if tasks else []
            if recs:
                led.write(recs, sync=True)
            for r in recs:
                ok[(r["level"], r["face"], r["tj"], r["ti"])] = r
                made.append(r["tile"])
            log(f"coarsen level {L}: made {len(recs)}, kept {kept}")
    led.close()
    return dict(made=len(made), kept=kept, seconds=round(time.time() - t0, 1),
                byLevel={str(L): sum(1 for n in made if n.startswith(f"{L}/")) for L in range(5)})


def cmd_coverage(out):
    out = guard_out(out)
    last, _, _ = read_ledger(out)
    tiles = {}
    levels = {}
    for n, r in sorted(last.items()):
        if not same_pin(r.get("pin")):
            continue
        L, f, tj, ti = r["level"], r["face"], r["tj"], r["ti"]
        v = dict(level=L, face=f, tj=tj, ti=ti, source=[f"generated (GPU Path A, {MODE})"], sha256=dict(r["files"]))
        if L < L7:
            v["children"] = [f"{L + 1}/{f}/{2 * tj + a}_{2 * ti + b}" for a in (0, 1) for b in (0, 1)]
        tiles[n] = v
        levels.setdefault(L, {}).setdefault(str(f), 0)
        levels[L][str(f)] += 1
    cov = dict(what="map v003, GPU Path A Geomorphology v2 bake", version="v003-bake-v2", mode=MODE, pin=PIN,
               commit=CANON_COMMIT, schema="planet/map/v003-schema.md", codec="scripts/houdini/world/planet/v003.py",
               complete=False,
               levels={str(L): dict(faceSamples=TILE * 2 ** L, tilesPerFace=levels[L], tiles=sum(levels[L].values())) for L in sorted(levels)},
               tiles=tiles)
    (out / "coverage.json").write_text(json.dumps(cov, indent=1), encoding="utf-8")
    log(f"coverage.json: {len(tiles)} tiles, levels {{{', '.join(f'{L}: {sum(v.values())}' for L, v in sorted(levels.items()))}}}")
    return cov


def cmd_verify_full(a, out):
    out = guard_out(out)
    log_dir = out / "logs"
    log_dir.mkdir(parents=True, exist_ok=True)
    LOGF["f"] = open(log_dir / f"verify-full-{time.strftime('%Y%m%dT%H%M%S', time.gmtime())}.log", "a", encoding="utf-8")
    t0 = time.time()
    bake = json.loads((out / "bake.json").read_text(encoding="utf-8"))
    last, blocks, nrec = read_ledger(out)
    expected = [(L, f, tj, ti) for L in range(8) for f in range(6) for tj in range(2 ** L) for ti in range(2 ** L)]
    fails, missing, wrongpin = [], [], []
    items = []
    for (L, f, tj, ti) in expected:
        r = last.get(f"{L}/{f}/{tj}_{ti}")
        if r is None:
            missing.append(f"{L}/{f}/{tj}_{ti}")
            continue
        if not same_pin(r.get("pin")) or r.get("mode") != MODE:
            wrongpin.append(r["tile"])
        items.append((L, f, tj, ti, r["files"]))
    child_env()
    CH = 96
    tasks = [(str(out), items[i:i + CH]) for i in range(0, len(items), CH)]
    tot = dict(files=0, decoded=0, coarseChecked=0, tiles=0)
    with ProcessPoolExecutor(a.workers, initializer=worker_init, initargs=(str(out),)) as pool:
        for res in pool.map(verify_chunk, tasks, chunksize=1):
            fails.extend(res["fails"])
            for kk in tot:
                tot[kk] += res[kk]
    rep = dict(when=utc(), out=str(out), pin=bake["pin"], mode=bake.get("mode"), tilesPresent=len(items),
               missing=len(missing), wrongPin=len(wrongpin), perTile=tot, fails=fails[:500],
               failCount=len(fails), passes=(not missing and not wrongpin and not fails), seconds=round(time.time() - t0, 1))
    (out / "verify-full.json").write_text(json.dumps(rep, indent=1), encoding="utf-8")
    return rep


# ------------------------------------------------------------------------------------------- main
def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    sp = ap.add_subparsers(dest="cmd", required=True)

    def runargs(p, out):
        p.add_argument("--out", default=str(out))
        p.add_argument("--workers", type=int, default=8)
        p.add_argument("--vram-gb", type=float, default=6.0)
        p.add_argument("--min-free-gib", type=float, default=44.0)
        p.add_argument("--min-disk-gb", type=float, default=20.0)
        p.add_argument("--resume-check", choices=("stat", "sha", "none"), default="stat")
        p.add_argument("--log-every", type=float, default=60.0)
        p.add_argument("--no-coarsen", dest="coarsen_upper", action="store_false")
        p.add_argument("--fidelity", action="store_true")
        return p

    r = runargs(sp.add_parser("run"), OUT_FULL)
    r.add_argument("--blocks", help="f/tj0_ti0,...")
    r.add_argument("--all", action="store_true", help="the full planet, all 6,144 blocks; never implied")
    s = runargs(sp.add_parser("smoke"), OUT_SMOKE)
    s.set_defaults(fidelity=True)
    c = sp.add_parser("coarsen")
    c.add_argument("--out", default=str(OUT_FULL))
    c.add_argument("--workers", type=int, default=8)
    v = sp.add_parser("coverage")
    v.add_argument("--out", default=str(OUT_SMOKE))
    f = sp.add_parser("verify-full")
    f.add_argument("--out", default=str(OUT_FULL))
    f.add_argument("--workers", type=int, default=8)
    f.add_argument("--joins", action="store_true")
    f.add_argument("--chunk", type=int, default=4)
    pl = sp.add_parser("plan")
    pl.add_argument("--out", default=str(OUT_FULL))
    pl.add_argument("--from-run", help="runs/<run>.json to take the measured rates from")
    a = ap.parse_args(argv)
    if a.cmd == "run":
        if a.all == (a.blocks is not None):
            ap.error("run needs exactly one of --blocks LIST or --all (the full planet)")
        blocks = all_blocks() if a.all else parse_blocks(a.blocks)
        if not blocks:
            ap.error("--blocks is empty: refused (an empty list once started the full bake)")
        s = cmd_run(a, blocks, a.out, "full" if a.all else "run")
        sys.exit(0 if not s["stopped"] and not s["fails"] else 1)
    elif a.cmd == "smoke":
        s = cmd_run(a, SMOKE_BLOCKS, a.out, "smoke")
        cmd_coverage(a.out)
        sys.exit(0 if not s["stopped"] and not s["fails"] else 1)
    elif a.cmd == "coarsen":
        out = guard_out(a.out)
        code = code_digest(code_shas())
        print(json.dumps(coarsen_upper(out, a.workers, code, "coarsen-" + time.strftime("%Y%m%dT%H%M%S", time.gmtime())), indent=1))
    elif a.cmd == "coverage":
        cmd_coverage(a.out)
    elif a.cmd == "verify-full":
        rep = cmd_verify_full(a, a.out)
        sys.exit(0 if rep["passes"] else 1)
    elif a.cmd == "plan":
        out = guard_out(a.out)
        extra = {}
        if a.from_run:
            extra["measured"] = json.loads(Path(a.from_run).read_text(encoding="utf-8"))
        print(json.dumps(write_plan(out, extra), indent=1))


if __name__ == "__main__":
    main()
