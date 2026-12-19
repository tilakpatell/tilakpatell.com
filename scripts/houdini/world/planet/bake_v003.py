"""Map v003, stage 3: the global bake of level 7 (6 x 128^2 = 98,304 tiles), resumable, with a ledger.

    python bake_v003.py plan   [--sample K] [--workers N] [--cap MB] [--batch B]
    python bake_v003.py run    --face F [--ti a:b] [--tj c:d] --workers N --cap MB [--batch B] [--heights-from DIR]
    python bake_v003.py run    --tiles 4/83_127,0/83_0 --workers N --cap MB
    python bake_v003.py coarsen                      (run starts it itself after its workers; lazy and resumable)
    python bake_v003.py verify [--face F --ti a:b --tj c:d] [--chunk C]
    python bake_v003.py snapshot [--commit REV]     (prints the bake_v003.py to run the bake from)
        every command takes --out DIR (default <M>/planet/map/v003-bake) and --work DIR (<M>/planet/work/v003-bake)

Ranges are half-open (--ti 74:78 is 74..77). Run `run` and `plan` bare (they are light: they import no landform and
hold no tile); every process that makes or reads tiles is launched by them under the lane's cap:
    python -I <M>/planet/work/tools/capped.py MB -- python -I bake_v003.py worker|prep-region|coarsen ...
with OPENBLAS_NUM_THREADS=1, OMP_NUM_THREADS=1, NUMBA_NUM_THREADS=4. Run `verify` under the cap yourself. `run` and
`plan --sample` refuse unless <M>/notes/orders/render-state.json says phase CPU_OPEN, and stop launching when it
stops saying so. One run at a time holds the bake (run.lock).

WHAT A TILE IS. Level-7 tile (face, ti, tj) is landform.face_tile(face, ti, tj) with a halo of 2, then exactly what
publish_v003 publishes for a sample tile (gen_record, as_tile, publish_tile: the set-in, derive, the core, the v003
codec): the same eight files, the same bytes. Tiles meeting region v002's set-in box take the set-in by position from
one patch made once (prep-region: the box's tiles generated, the region's box means, publish_v003.region_patch with
its 3 km blend), so tiles inside and outside it still join. --heights-from DIR takes the height of the haloed grid
from the P0b block covering it (DIR/*/block.json and block.npz, landform.write_block's: 'height', row 0 = j0)
instead of the generated one; everything else is generated.

ORDER AND WORKERS. The queue is the range's tiles in rows (tj, then ti), cut into batches of B tiles along a row; a
worker makes one batch in one process, so each next tile finds 6 of its 9 L1 tiles in landform's cache. At most N
workers at once, each under its own cap.

THE LEDGER (<out>/ledger.jsonl, one JSON object a line, appended under a lock, a torn last line repaired before the
next append). Events: worker (start and end: startup s, peak), start (a tile begun), tile (a level-7 tile written:
every file's SHA-256 and size, seconds, CPU seconds, the worker's peak commit so far in MB, the attempt, its place in
the batch, its source samples, the patch's SHA-256, the pin), fail (the error), gaveup (no retry left), coarse (a
coarser tile: its children's digest). The pin is landform.py's and the recipe's SHA-256 (with the git commit and a
digest of every planet module, recorded in bake.json). A tile is done when its last tile/coarse event has the
bake's pin and every file on disk has the recorded SHA-256; done tiles are skipped, so a killed run resumes where
it stopped. Files are written as temporaries and renamed into place; the ledger line comes after the renames.

THE CODE. landform.py changes while a bake runs (the lanes edit it): run the bake from a snapshot, `snapshot`
extracting a commit's scripts/houdini/world (git archive) to <work>/code/<commit>/ with its commit in planet/COMMIT,
so the pin is a commit and nobody's uncommitted edit enters a tile. Run from the worktree, a worker on edited code
refuses (below).

RETRIES. A tile that fails or whose worker dies under it is retried alone, at most twice in a run, always under the
same cap; a tile gone up on is skipped by later runs unless --retry-failed. A worker whose landform.py or recipe
differs from the bake's pin refuses (exit 4) and the run stops; --repin moves the bake to the code on disk (every
tile with the old pin is then made again).

COARSER LEVELS. coarsen makes each level-6 tile whose four level-7 children are done (publish_v003.coarsen: v003's
box mean of decoded values and 2 x 2 mode), then level 5 from level 6, and so on to level 0; a coarse tile is
remade when its children's files change.

VERIFY re-hashes every done tile, decodes it (v003's decoders), checks a coarse tile against its children, and
measures every join between neighbouring done level-7 tiles (all four sides, so the two cube edges that are no
face's +i or +j are measured too), chunk by chunk (C x C tiles and their neighbours in memory), with publish_v003's
join test (join_stats). A failure there is region v002's set-in edge, not a seam, when the joins it comes from carry
the region patch exactly (set_in_edge: the step is the patch's own, one array with no tile line). <out>/verify.json.

PLAN estimates the whole bake from the ledger's timed tiles (cold: a batch's first; warm: the rest), the workers'
startup, the coarse tiles' seconds and the files' sizes; --sample K first bakes K runs of 3 tiles spread over the
six faces (they are real tiles of the bake). <out>/plan.json.

Never writes planet/map/v003, current.json, map v002 or the samples.
"""
import argparse
import contextlib
import hashlib
import json
import math
import os
import re
import subprocess
import sys
import time
import traceback
from collections import deque
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import v003  # noqa: E402

MASTER = Path(os.environ.get("TAT_MASTER", "C:/Users/tilak/tatooine-master"))
OUT = MASTER / "planet" / "map" / "v003-bake"
WORK = MASTER / "planet" / "work" / "v003-bake"
CAPPED = MASTER / "planet" / "work" / "tools" / "capped.py"
RENDER_STATE = MASTER / "notes" / "orders" / "render-state.json"
RECIPE = HERE.parent / "recipes" / "tatooine" / "planet.json"
PROTECTED = [MASTER / "planet" / "map" / n for n in ("", "v001", "v002", "v003", "v003-sample", "v003-sample-r1", "v003-sample-r2", "dunes")]
TILE = v003.TILE
L7 = 7
NT = 2 ** L7                                   # level-7 tiles a face side
HALO = 2                                       # publish_v003.HALO
L1_CACHE = 9                                   # publish_v003.L1_CACHE
MAX_RETRIES = 2
EXIT_MEMORY, EXIT_PIN = 3, 4
WORKER_ENV = dict(OPENBLAS_NUM_THREADS="1", OMP_NUM_THREADS="1", NUMBA_NUM_THREADS="4")
CODE_FILES = ["landform.py", "publish_v003.py", "bake_v003.py", "v003.py", "dunes.py", "dunefield.py", "backdrop.py",
              "cube.py", "noise.py", "places.py", "causes.py", "geo.py", "../recipes/tatooine/planet.json",
              "../recipes/tatooine/dunes.json"]
FAKE = {"on": False}                           # tests: synthetic ground, no landform (see fake_record)
T0 = time.time()


def log(*a):
    print(f"[{time.time() - T0:7.1f}s]", *a, flush=True)


def utc():
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


def sha256(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def name7(face, ti, tj, L=L7):
    return f"{L}/{face}/{tj}_{ti}"


def parse_name(s):
    """'7/0/112_75' or '0/112_75' -> (L, face, ti, tj)."""
    parts = s.strip().split("/")
    L = int(parts[0]) if len(parts) == 3 else L7
    face = int(parts[-2])
    tj, ti = (int(x) for x in parts[-1].split("_"))
    return L, face, ti, tj


def parse_range(s, n=NT):
    if s is None:
        return range(0, n)
    if ":" in s:
        a, b = s.split(":")
        return range(int(a or 0), int(b or n))
    return range(int(s), int(s) + 1)


def guard_out(out):
    o = Path(out).resolve()
    if any(o == p.resolve() for p in PROTECTED) or o.name == "current.json":
        raise SystemExit(f"refused: {o} is a published map or the pointer; the bake writes only its own folder")
    return o


def cpu_open():
    try:
        return json.loads(RENDER_STATE.read_text(encoding="utf-8")).get("phase") == "CPU_OPEN"
    except (OSError, ValueError):
        return False


# ------------------------------------------------------------------------------------------- pin
def current_pin():
    return dict(landform=sha256(HERE / "landform.py"), recipe=sha256(RECIPE))


def code_shas():
    return {f: sha256(HERE / f) for f in CODE_FILES if (HERE / f).exists()}


def code_digest(shas):
    return hashlib.sha256(json.dumps(shas, sort_keys=True).encode()).hexdigest()[:16]


def git_commit():
    if (HERE / "COMMIT").exists():                          # a snapshot (snapshot): the commit it was extracted from
        return (HERE / "COMMIT").read_text(encoding="utf-8").strip()
    try:
        return subprocess.run(["git", "rev-parse", "HEAD"], cwd=HERE, capture_output=True, text=True, timeout=30).stdout.strip()
    except Exception:  # noqa: BLE001
        return ""


def git_dirty():
    """Which of landform.py and the recipe differ from the commit (the pin names the files on disk)."""
    if (HERE / "COMMIT").exists():
        return []
    try:
        r = subprocess.run(["git", "status", "--porcelain", "--", "landform.py", "../recipes/tatooine/planet.json"], cwd=HERE,
                           capture_output=True, text=True, timeout=30).stdout
        return [ln.split(maxsplit=1)[1] for ln in r.splitlines() if ln.strip()]
    except Exception:  # noqa: BLE001
        return None


def same_pin(a, b):
    return bool(a) and bool(b) and a.get("landform") == b.get("landform") and a.get("recipe") == b.get("recipe")


# ------------------------------------------------------------------------------------------- the ledger
@contextlib.contextmanager
def locked(path, wait=True):
    """An exclusive lock on a file (msvcrt on Windows, flock elsewhere), released when the process dies."""
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    fd = os.open(str(path), os.O_RDWR | os.O_CREAT)
    got = False
    try:
        while True:
            try:
                if os.name == "nt":
                    import msvcrt
                    os.lseek(fd, 0, 0)
                    msvcrt.locking(fd, msvcrt.LK_NBLCK, 1)
                else:
                    import fcntl
                    fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
                got = True
                break
            except OSError:
                if not wait:
                    raise
                time.sleep(0.05)
        yield fd
    finally:
        if got:
            if os.name == "nt":
                import msvcrt
                os.lseek(fd, 0, 0)
                msvcrt.locking(fd, msvcrt.LK_UNLCK, 1)
            else:
                import fcntl
                fcntl.flock(fd, fcntl.LOCK_UN)
        os.close(fd)


class Ledger:
    def __init__(self, root):
        self.path = Path(root) / "ledger.jsonl"
        self.lock = Path(root) / "ledger.lock"

    def append(self, rec):
        line = (json.dumps(rec, separators=(",", ":")) + "\n").encode()
        with locked(self.lock):
            with open(self.path, "ab") as f:
                if f.tell() > 0:                       # a torn last line (a writer killed mid-line) is closed first
                    with open(self.path, "rb") as r:
                        r.seek(-1, 2)
                        if r.read(1) != b"\n":
                            f.write(b"\n")
                f.write(line)
                f.flush()
                os.fsync(f.fileno())

    def read(self, start=0):
        """(records, offset after the last complete line) from byte `start`; lines that do not parse are skipped."""
        if not self.path.exists():
            return [], start
        with open(self.path, "rb") as f:
            f.seek(start)
            data = f.read()
        end = data.rfind(b"\n")
        if end < 0:
            return [], start
        out = []
        for ln in data[:end].split(b"\n"):
            try:
                out.append(json.loads(ln))
            except ValueError:
                continue
        return out, start + end + 1


def ledger_state(records):
    """The last tile/coarse event of every tile, and the tiles given up on since it."""
    last, gaveup = {}, {}
    for r in records:
        ev = r.get("event")
        if ev in ("tile", "coarse"):
            last[r["tile"]] = r
            gaveup.pop(r["tile"], None)
        elif ev == "gaveup":
            gaveup[r["tile"]] = r
    return last, gaveup


def files_match(root, rec):
    L, face, tj, ti = rec["level"], rec["face"], rec["tj"], rec["ti"]
    if set(rec.get("files", {})) != set(v003.FILES):
        return False
    for kind, s in rec["files"].items():
        p = Path(root) / v003.tile_name(L, face, tj, ti, kind)
        if not p.exists() or sha256(p) != s:
            return False
    return True


def is_done(root, rec, pin, heights=None):
    if rec is None or not same_pin(rec.get("pin"), pin):
        return False
    if rec.get("level") == L7 and (rec.get("heightsFrom") or {}).get("dir") != heights:
        return False
    return files_match(root, rec)


# ------------------------------------------------------------------------------------------- bake.json
def bake_meta(out, pin, repin=False):
    """bake.json: the bake's pin (refuses a run on other code unless repin) and every code digest seen."""
    p = Path(out) / "bake.json"
    meta = json.loads(p.read_text(encoding="utf-8")) if p.exists() else None
    shas = code_shas()
    dig = code_digest(shas)
    if meta is None:
        meta = dict(what="map v003's global bake of level 7 (bake_v003.py): the pin every tile is made with, and the "
                         "code digests the ledger's tiles name", created=utc(), pin=pin, commit=git_commit(),
                    pins=[dict(pin=pin, commit=git_commit(), dirtyAtPin=git_dirty(), since=utc())], codes={})
    elif not same_pin(meta["pin"], pin):
        if not repin:
            raise SystemExit(f"refused: landform.py or the recipe differ from the bake's pin {meta['pin']} (now {pin}); "
                             "restore them, or --repin to make every tile again on the code on disk")
        meta["pin"] = pin
        meta["commit"] = git_commit()
        meta["pins"].append(dict(pin=pin, commit=meta["commit"], dirtyAtPin=git_dirty(), since=utc()))
    meta["codes"][dig] = shas
    Path(out).mkdir(parents=True, exist_ok=True)
    tmp = p.with_name(".bake.json.part")
    tmp.write_text(json.dumps(meta, indent=1), encoding="utf-8")
    os.replace(tmp, p)
    return meta


# ------------------------------------------------------------------------------------------- tiles on disk
def write_tile_atomic(root, L, face, tj, ti, coded):
    """The eight files written as temporaries beside their places and renamed in; returns ({kind: sha}, {kind: size})."""
    sha, size = {}, {}
    for kind, a in coded.items():
        p = Path(root) / v003.tile_name(L, face, tj, ti, kind)
        p.parent.mkdir(parents=True, exist_ok=True)
        stem, ext = p.name.rsplit(".", 1)
        tmp = p.with_name(f".{stem}.part.{ext}")             # the extension kept: PIL picks the format by it
        if kind == "h.bin":
            tmp.write_bytes(np.ascontiguousarray(a, "<u2").tobytes())
        else:
            v003.write_png(tmp, a)
        sha[kind] = sha256(tmp)
        size[kind] = tmp.stat().st_size
        os.replace(tmp, p)
    return sha, size


def peak_mb():
    """This process's peak commit (what a job's memory cap counts), MB."""
    try:
        if os.name == "nt":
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
                return round(c.PeakPagefileUsage / 2 ** 20)
            return None
        import resource
        return round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024)
    except Exception:  # noqa: BLE001
        return None


# ------------------------------------------------------------------------------------------- region v002's patch
def region_dir(work):
    return Path(work) / "region"


def load_box(work):
    p = region_dir(work) / "box.json"
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else None


def meets_box(face, ti, tj, box, halo=HALO):
    """Whether a tile's haloed grid meets the set-in box (face 0, [i_lo, i_hi) x [j_lo, j_hi))."""
    if box is None or face != box["face"]:
        return False
    i_lo, i_hi, j_lo, j_hi = box["box"]
    a0, a1 = ti * TILE - halo, (ti + 1) * TILE + halo
    b0, b1 = tj * TILE - halo, (tj + 1) * TILE + halo
    return a0 < i_hi and a1 > i_lo and b0 < j_hi and b1 > j_lo


def patch_state(work, pin):
    p = region_dir(work) / "patch.json"
    if not p.exists():
        return None
    m = json.loads(p.read_text(encoding="utf-8"))
    npz = region_dir(work) / "patch.npz"
    if not same_pin(m.get("pin"), pin) or not npz.exists():
        return None
    return m


def prep_region(work, pin, box_only=False):
    """box.json (the set-in box and its tiles) and, unless box_only, patch.npz/.json: the box's tiles generated, the
    region's box means, publish_v003.region_patch on them."""
    import publish_v003 as P
    rd = region_dir(work)
    rd.mkdir(parents=True, exist_ok=True)
    recipe = P.load_recipe()
    rb = P.RegionBox()
    box = P.region_bbox(rb, recipe)
    tiles = P.box_tiles(*box, face=P.BLOCK["face"])
    bj = dict(face=P.BLOCK["face"], box=[int(v) for v in box], tiles=[list(t) for t in tiles], recipe=pin["recipe"],
              what="region v002's set-in box on face 0 (publish_v003.region_bbox: the region, 3 km and two cells round "
                   "it), i and j half-open, and the level-7 tiles whose cores meet it")
    (rd / "box.json").write_text(json.dumps(bj, indent=1), encoding="utf-8")
    log(f"set-in box: face 0, i {box[0]}..{box[1]}, j {box[2]}..{box[3]}, tiles {tiles}")
    if box_only:
        return bj
    t = time.time()
    if FAKE["on"]:
        raise SystemExit("prep-region has no fake mode")
    check_pin(pin)
    P.stage_generate(rd, recipe, only=tiles)
    check_pin(pin)                                           # landform as imported was the pinned one
    r = P.stage_region(rd, recipe)
    patch = P.region_patch(rd, recipe, tiles=tiles)
    tmp = rd / ".patch.part.npz"
    np.savez(tmp, i0=patch["i0"], j0=patch["j0"], pub=patch["pub"], source=patch["source"], inside=patch["inside"], bed=patch["bed"])
    os.replace(tmp, rd / "patch.npz")
    m = dict(what="region v002 set in on the box (publish_v003.region_patch), taken by position by every tile meeting it",
             pin=pin, commit=git_commit(), code=code_digest(code_shas()), sha256=sha256(rd / "patch.npz"), box=bj["box"],
             tiles=bj["tiles"], region=r, report=patch["report"], seconds=round(time.time() - t, 1), peakMB=peak_mb(), written=utc())
    (rd / "patch.json").write_text(json.dumps(m, indent=1), encoding="utf-8")
    log(f"patch written: {m['seconds']} s, edge step after {patch['report']['heightStepM']['after']}")
    return m


# ------------------------------------------------------------------------------------------- one tile
def check_pin(pin):
    now = current_pin()
    if not same_pin(now, pin):
        log(f"landform.py or the recipe changed under the bake: pin {pin}, on disk {now}")
        sys.exit(EXIT_PIN)


def heights_index(d):
    """P0b blocks under d: (face, i0, j0, n, folder) from each */block.json."""
    out = []
    for bj in sorted(Path(d).glob("*/block.json")):
        m = json.loads(bj.read_text(encoding="utf-8"))
        ix, n = m["index"], m["shapes"]["height"][0]
        out.append((int(ix["face"]), int(ix["i0"]), int(ix["j0"]), int(n), bj.parent, m["sha256"]["height"]))
    return out


def heights_crop(index, face, ti, tj, halo=HALO):
    """The height of tile (face, ti, tj)'s haloed grid from the first block that covers it, by position."""
    i_lo, j_lo, n = ti * TILE - halo, tj * TILE - halo, TILE + 2 * halo
    for f, i0, j0, bn, folder, hsha in index:
        if f == face and i0 <= i_lo and j0 <= j_lo and i0 + bn >= i_lo + n and j0 + bn >= j_lo + n:
            h = np.load(folder / "block.npz")["height"]
            if hashlib.sha256(np.ascontiguousarray(h).tobytes()).hexdigest() != hsha:
                raise ValueError(f"{folder}: height differs from its block.json")
            return h[j_lo - j0:j_lo - j0 + n, i_lo - i0:i_lo - i0 + n].astype(np.float32), dict(block=folder.name, heightSha256=hsha)
    raise ValueError(f"no block in the heights folder covers {name7(face, ti, tj)} with its halo")


def fake_record(face, ti, tj):
    """Tests: a smooth synthetic gen_record of a tile, a function of the face's global index only."""
    n = TILE + 2 * HALO
    i = ti * TILE - HALO + np.arange(n)
    j = tj * TILE - HALO + np.arange(n)
    I, J = np.meshgrid(i.astype(np.float64), j.astype(np.float64))
    h = 400.0 + 300.0 * np.sin(I / 700.0) * np.cos(J / 900.0) + 25.0 * face
    g = np.stack([0.5 + 0.4 * np.sin(I / (300.0 + 40 * k) + k) * np.cos(J / (500.0 + 30 * k)) for k in range(11)], -1)
    a = np.stack([0.5 + 0.5 * np.sin(I / 2000.0 + k) for k in range(7)], -1)
    return dict(height=h.astype(np.float32), ground=g.astype(np.float32), areas=a.astype(np.float32),
                bed=((I // 64) % 5).astype(np.uint8), area=np.argmax(a, -1).astype(np.uint8),
                la=(5.0 + 2.0 * np.sin(I / 400.0) * np.sin(J / 450.0)).astype(np.float32),
                i0=int(i[0]), j0=int(j[0]), face=face)


def fake_coded(rec):
    """Tests: every channel from a fake record, encoded."""
    import publish_v003 as P
    c = (slice(HALO, -HALO), slice(HALO, -HALO))
    h = np.asarray(rec["height"], np.float64)[c]
    g = np.asarray(rec["ground"], np.float64)[c]
    ch = {}
    for k, n in enumerate(P.CHANNELS):
        if n == "height":
            ch[n] = h
        elif n == "flow":
            ch[n] = 10.0 ** np.asarray(rec["la"], np.float64)[c]
        elif n.startswith("wind"):
            ch[n] = (h - 400.0) / 40.0
        elif n == "sand_depth":
            ch[n] = np.clip(h - 300.0, 0, 250)
        elif n in v003.CATEGORICAL:
            ch[n] = np.asarray(rec["area"], np.int16)[c] % len(v003.CATEGORICAL[n])
        else:
            ch[n] = g[..., k % 11]
    return P.encode_tile(ch)


class Maker:
    """A worker's makings: landform, the map, the recipe, the planet-wide inputs, the patch (loaded when a tile
    first needs it), the heights folder."""

    def __init__(self, work, pin, heights=None):
        self.work, self.pin, self.heights = Path(work), pin, heights
        self.box = load_box(work)
        self.patch, self.patch_sha = None, None
        self.hindex = heights_index(heights) if heights else None
        if FAKE["on"]:
            return
        check_pin(pin)
        import landform
        import publish_v003 as P
        check_pin(pin)                                       # the file read at import is the pinned one
        landform.QUIET["on"] = True
        landform.TILE_CACHE["L1"] = L1_CACHE
        self.L, self.P = landform, P
        self.recipe = P.load_recipe()
        self.mp = landform.Map(P.MAPDIR)
        self.I = P.Inputs(self.recipe)

    def get_patch(self):
        if self.patch is None:
            m = patch_state(self.work, self.pin)
            if m is None:
                raise ValueError("the region patch is missing or made on other code (run prep-region)")
            npz = region_dir(self.work) / "patch.npz"
            if sha256(npz) != m["sha256"]:
                raise ValueError("patch.npz differs from patch.json")
            z = np.load(npz)
            self.patch = dict(i0=int(z["i0"]), j0=int(z["j0"]), pub=z["pub"], source=z["source"], inside=z["inside"], bed=z["bed"])
            self.patch_sha = m["sha256"]
        return self.patch

    def make(self, face, ti, tj):
        """(kind -> encoded array, record fields) of one level-7 tile."""
        extra = {}
        if FAKE["on"]:
            rec = fake_record(face, ti, tj)
            if self.hindex is not None:
                rec["height"], hf = heights_crop(self.hindex, face, ti, tj)
                extra["heightsFrom"] = dict(dir=self.heights, **hf)
            return fake_coded(rec), extra
        res = self.L.face_tile(face, ti, tj, self.mp, self.recipe, halo=HALO)
        rec = self.P.gen_record(res, face)
        del res
        if self.hindex is not None:
            rec["height"], hf = heights_crop(self.hindex, face, ti, tj)
            extra["heightsFrom"] = dict(dir=self.heights, **hf)
        t = self.P.as_tile(rec, face)
        patch = None
        if meets_box(face, ti, tj, self.box):
            patch = self.get_patch()
            extra["patch"] = self.patch_sha
        coded, src, clipped = self.P.publish_tile(t, patch, self.I)
        extra.update(src, sandClipped=clipped)
        return coded, extra


def fault(name, attempt):
    """Tests (fake mode only): BAKE_FAULT='0/112_75=fail,0/112_76=crash,0/113_74=memory' acts on attempt 1."""
    if not FAKE["on"] or attempt != 1:
        return
    for item in os.environ.get("BAKE_FAULT", "").split(","):
        if "=" in item:
            t, kind = item.split("=")
            if parse_name(t)[1:] == parse_name(name)[1:]:
                if kind == "fail":
                    raise RuntimeError("injected failure")
                if kind == "memory":
                    raise MemoryError("injected")
                if kind == "crash":
                    os._exit(9)


def worker(out, work, tiles, pin, attempt, wid, run, workers, heights=None):
    ledger = Ledger(out)
    t0 = time.time()
    base = dict(run=run, wid=wid, pid=os.getpid())
    mk = Maker(work, pin, heights)
    startup = round(time.time() - t0, 2)
    code = code_digest(code_shas())
    commit = git_commit()
    ledger.append(dict(event="worker", phase="start", t=utc(), tiles=[name7(*t) for t in tiles], attempt=attempt,
                       startupS=startup, peakMB=peak_mb(), workers=workers, **base))
    made = 0
    for k, (face, ti, tj) in enumerate(tiles):
        name = name7(face, ti, tj)
        ledger.append(dict(event="start", t=utc(), tile=name, attempt=attempt, **base))
        ts, cs = time.time(), time.process_time()
        try:
            fault(name, attempt)
            coded, extra = mk.make(face, ti, tj)
            sha, size = write_tile_atomic(out, L7, face, tj, ti, coded)
            del coded
            ledger.append(dict(event="tile", t=utc(), tile=name, level=L7, face=face, tj=tj, ti=ti, files=sha,
                               bytes=int(sum(size.values())), seconds=round(time.time() - ts, 2),
                               cpuS=round(time.process_time() - cs, 2), peakMB=peak_mb(), attempt=attempt, inBatch=k,
                               workers=workers, pin=pin, commit=commit, code=code, **extra, **base))
            made += 1
            log(f"{name}: {time.time() - ts:.1f} s, peak {peak_mb()} MB")
        except MemoryError as e:
            ledger.append(dict(event="fail", t=utc(), tile=name, attempt=attempt, error=f"MemoryError {e}"[:300],
                               peakMB=peak_mb(), **base))
            log(f"{name}: MemoryError, the worker stops")
            sys.exit(EXIT_MEMORY)
        except SystemExit:
            raise
        except Exception as e:  # noqa: BLE001
            ledger.append(dict(event="fail", t=utc(), tile=name, attempt=attempt, error=repr(e)[:300],
                               trace=traceback.format_exc()[-1200:], peakMB=peak_mb(), **base))
            log(f"{name}: failed: {e!r}")
    ledger.append(dict(event="worker", phase="end", t=utc(), made=made, seconds=round(time.time() - t0, 2),
                       peakMB=peak_mb(), **base))


# ------------------------------------------------------------------------------------------- the run
def batches_of(tiles, size):
    """Tiles in rows (face, tj, ti), cut into batches of at most `size` consecutive tiles of one row."""
    out, cur = [], []
    for t in sorted(set(tiles), key=lambda x: (x[0], x[2], x[1])):
        if cur and (len(cur) >= size or t[0] != cur[-1][0] or t[2] != cur[-1][2] or t[1] != cur[-1][1] + 1):
            out.append(cur)
            cur = []
        cur.append(t)
    if cur:
        out.append(cur)
    return out


def child_cmd(args, cap):
    me = [sys.executable, "-I", str(Path(__file__).resolve())]
    return [sys.executable, "-I", str(CAPPED), str(int(cap)), "--"] + me + args


def child_env():
    env = dict(os.environ)
    env.update(WORKER_ENV)
    env["PYTHONUNBUFFERED"] = "1"
    return env


CAPPED_RE = re.compile(r"\[capped\] cap (\d+) MB, tree peak (\d+) MB, exit (-?\d+)")


def capped_line(logp):
    try:
        m = CAPPED_RE.findall(Path(logp).read_text(encoding="utf-8", errors="replace"))
        return dict(capMB=int(m[-1][0]), treePeakMB=int(m[-1][1]), cappedExit=int(m[-1][2])) if m else None
    except OSError:
        return None


def run_child(args, cap, logp, fake=False):
    """A capped child to the end (prep-region, coarsen); returns (exit, capped line)."""
    Path(logp).parent.mkdir(parents=True, exist_ok=True)
    with open(logp, "ab") as lf:
        p = subprocess.Popen(child_cmd(args + (["--fake"] if fake else []), cap), stdout=lf, stderr=subprocess.STDOUT, env=child_env())
        rc = p.wait()
    return rc, capped_line(logp)


def dispatch(out, work, tiles, workers, cap, batch, pin, run, heights=None, fake=False):
    """The work queue: batches to at most `workers` capped workers, each tile's events read back from the ledger;
    a failed tile again alone (at most MAX_RETRIES), its untouched batch-mates again as a batch."""
    ledger = Ledger(out)
    _, pos = ledger.read(0)
    logs = Path(work) / "logs" / run
    logs.mkdir(parents=True, exist_ok=True)
    queue = deque((b, 1) for b in batches_of(tiles, batch))
    running, k = {}, 0
    done, gave, workers_seen = {}, [], []
    stop = None
    while (queue and stop is None) or running:
        while queue and len(running) < workers and stop is None:
            if not fake and not cpu_open():
                stop = "render-state.json no longer says CPU_OPEN: no new batch"
                log(stop)
                break
            b, att = queue.popleft()
            k += 1
            wid = f"{run}-{k}"
            args = ["worker", "--out", str(out), "--work", str(work), "--tiles", ",".join(f"{f}/{tj}_{ti}" for f, ti, tj in b),
                    "--pin", f"{pin['landform']}:{pin['recipe']}", "--attempt", str(att), "--wid", wid, "--run", run,
                    "--workers", str(workers)] + (["--heights-from", heights] if heights else []) + (["--fake"] if fake else [])
            lf = open(logs / f"{wid}.log", "wb")
            p = subprocess.Popen(child_cmd(args, cap), stdout=lf, stderr=subprocess.STDOUT, env=child_env())
            running[wid] = dict(p=p, lf=lf, tiles=b, attempt=att, started=set(), ok=set(), failed=set(), t=time.time())
            log(f"worker {wid}: {len(b)} tiles {name7(*b[0])}..{name7(*b[-1])}, attempt {att}")
        time.sleep(0.3)
        recs, pos = ledger.read(pos)
        for r in recs:
            w = running.get(r.get("wid"))
            if w is None:
                continue
            ev = r.get("event")
            if ev == "start":
                w["started"].add(r["tile"])
            elif ev == "tile":
                w["ok"].add(r["tile"])
                done[r["tile"]] = r
            elif ev == "fail":
                w["failed"].add(r["tile"])
        for wid, w in list(running.items()):
            rc = w["p"].poll()
            if rc is None:
                continue
            w["lf"].close()
            recs, pos = ledger.read(pos)                    # the worker's last lines
            for r in recs:
                ww = running.get(r.get("wid"))
                if ww is None:
                    continue
                if r.get("event") == "start":
                    ww["started"].add(r["tile"])
                elif r.get("event") == "tile":
                    ww["ok"].add(r["tile"])
                    done[r["tile"]] = r
                elif r.get("event") == "fail":
                    ww["failed"].add(r["tile"])
            cl = capped_line(logs / f"{wid}.log")
            workers_seen.append(dict(wid=wid, tiles=len(w["tiles"]), ok=len(w["ok"]), exit=rc, seconds=round(time.time() - w["t"], 1),
                                     **(cl or {})))
            log(f"worker {wid} exit {rc}: {len(w['ok'])}/{len(w['tiles'])} made, {cl}")
            del running[wid]
            if rc == EXIT_PIN:
                stop = "the code changed under the bake (exit 4): no new batch"
                log(stop)
            elif rc != 0 and not w["started"]:
                stop = f"worker {wid} died before its first tile (exit {rc}, see {logs / (wid + '.log')}): no new batch"
                log(stop)
            untouched = []
            for t in w["tiles"]:
                n = name7(*t)
                if n in w["ok"]:
                    continue
                if n in w["failed"] or n in w["started"]:
                    if w["attempt"] <= MAX_RETRIES:
                        queue.append(([t], w["attempt"] + 1))
                        log(f"{n}: retry {w['attempt']} of {MAX_RETRIES}, alone, cap {cap} MB")
                    else:
                        gave.append(n)
                        ledger.append(dict(event="gaveup", t=utc(), tile=n, attempts=w["attempt"], run=run, pin=pin))
                        log(f"{n}: given up after {w['attempt']} attempts")
                else:
                    untouched.append(t)
            if untouched:                                   # after a stop they stay in the queue, reported not made
                queue.appendleft((untouched, w["attempt"]))
    left = [name7(*t) for b, _ in queue for t in b]
    return dict(done=done, gaveup=gave, workers=workers_seen, stopped=stop, notMade=left)


def select_tiles(a):
    if a.tiles:
        return [parse_name(s)[1:] for s in a.tiles.split(",") if s.strip()]
    if a.face is None:
        raise SystemExit("run needs --face (with --ti, --tj) or --tiles")
    return [(a.face, ti, tj) for tj in parse_range(a.tj) for ti in parse_range(a.ti)]


def cmd_run(a, tiles=None, label="run"):
    out, work = guard_out(a.out), Path(a.work)
    if not a.fake and not cpu_open():
        raise SystemExit(f"refused: {RENDER_STATE} does not say phase CPU_OPEN")
    if a.workers < 1 or a.cap <= 0:
        raise SystemExit("--workers and --cap are required")
    out.mkdir(parents=True, exist_ok=True)
    work.mkdir(parents=True, exist_ok=True)
    try:
        lock = locked(out / "run.lock", wait=False)
        lock.__enter__()
    except OSError:
        raise SystemExit(f"refused: another run holds {out / 'run.lock'}")
    try:
        return _run(a, out, work, tiles if tiles is not None else select_tiles(a), label)
    finally:
        lock.__exit__(None, None, None)


def _run(a, out, work, tiles, label):
    t0 = time.time()
    pin = current_pin()
    bake_meta(out, pin, repin=a.repin)
    run = time.strftime("%Y%m%dT%H%M%S", time.gmtime()) + f"-{os.getpid()}"
    heights = str(Path(a.heights_from).resolve()) if a.heights_from else None
    ledger = Ledger(out)
    recs, _ = ledger.read(0)
    last, gaveup = ledger_state(recs)
    todo, skipped, held = [], 0, []
    for t in tiles:
        n = name7(*t)
        if is_done(out, last.get(n), pin, heights):
            skipped += 1
        elif n in gaveup and same_pin(gaveup[n].get("pin"), pin) and not a.retry_failed:
            held.append(n)
        else:
            todo.append(t)
    log(f"{label} {run}: {len(tiles)} tiles, {skipped} done already (skipped), {len(held)} given up before, {len(todo)} to make")
    for n in Path(out).glob("tiles/*/*/.*.part.*"):
        n.unlink()                                          # temporaries of a killed worker (one run holds the bake)
    summary = dict(run=run, label=label, started=utc(), tiles=len(tiles), skipped=skipped, heldGivenUp=held, toMake=len(todo),
                   workers=a.workers, capMB=a.cap, batch=a.batch, pin=pin, heightsFrom=heights)
    if todo and not a.fake:
        box = load_box(work)
        if box is None and any(f == 0 for f, _, _ in todo):
            rc, cl = run_child(["prep-region", "--work", str(work), "--box-only"], a.cap, work / "logs" / f"{run}-box.log")
            if rc != 0:
                raise SystemExit(f"prep-region --box-only failed (exit {rc}, {cl})")
            box = load_box(work)
        if any(meets_box(f, ti, tj, box) for f, ti, tj in todo) and patch_state(work, pin) is None:
            log("region v002's patch is missing or on other code: prep-region")
            rc, cl = run_child(["prep-region", "--work", str(work), "--pin", f"{pin['landform']}:{pin['recipe']}"], a.cap,
                               work / "logs" / f"{run}-region.log")
            summary["prepRegion"] = dict(exit=rc, **(cl or {}), log=str(work / "logs" / f"{run}-region.log"))
            log(f"prep-region exit {rc}, {cl}")
            if rc != 0:
                raise SystemExit("prep-region failed; no tile made")
    res = dispatch(out, work, todo, a.workers, a.cap, a.batch, pin, run, heights, fake=a.fake) if todo else dict(done={}, gaveup=[], workers=[], stopped=None, notMade=[])
    secs = [r["seconds"] for r in res["done"].values()]
    summary.update(made=len(res["done"]), gaveup=res["gaveup"], stopped=res["stopped"], notMade=res["notMade"], workerRuns=res["workers"],
                   secondsPerTile=dict(n=len(secs), median=round(float(np.median(secs)), 2) if secs else None,
                                       max=round(float(np.max(secs)), 2) if secs else None),
                   tilePeakMB=max([r.get("peakMB") or 0 for r in res["done"].values()], default=None),
                   treePeakMB=max([w.get("treePeakMB") or 0 for w in res["workers"]], default=None))
    if res["done"] and not a.no_coarsen:
        rc, cl = run_child(["coarsen", "--out", str(out), "--work", str(work)], min(a.cap, 800), work / "logs" / f"{run}-coarsen.log", fake=a.fake)
        summary["coarsen"] = dict(exit=rc, **(cl or {}))
        log(f"coarsen exit {rc}, {cl}")
    summary["seconds"] = round(time.time() - t0, 1)
    (work / "runs").mkdir(parents=True, exist_ok=True)
    (work / "runs" / f"{run}.json").write_text(json.dumps(summary, indent=1), encoding="utf-8")
    log(f"{label} {run} ended: made {summary['made']}, gave up {len(res['gaveup'])}, not made {len(res['notMade'])}, "
        f"{summary['seconds']} s; per tile {summary['secondsPerTile']}, tree peak {summary['treePeakMB']} MB")
    return summary


# ------------------------------------------------------------------------------------------- coarser levels
def coarsen_pass(out, pin):
    import publish_v003 as P
    ledger = Ledger(out)
    recs, _ = ledger.read(0)
    last, _ = ledger_state(recs)
    ok = {}                                                  # (L, face, tj, ti) -> files' shas, of done tiles
    for n, r in last.items():
        if same_pin(r.get("pin"), pin) and files_match(out, r):
            ok[(r["level"], r["face"], r["tj"], r["ti"])] = r["files"]
    made, kept = [], 0
    for L in range(L7 - 1, -1, -1):
        parents = sorted({(f, tj // 2, ti // 2) for (l, f, tj, ti) in ok if l == L + 1})
        for f, tj, ti in parents:
            kids = [(L + 1, f, 2 * tj + a, 2 * ti + b) for a in (0, 1) for b in (0, 1)]
            if not all(k in ok for k in kids):
                continue
            dig = hashlib.sha256(json.dumps([ok[k] for k in kids], sort_keys=True).encode()).hexdigest()
            n = name7(f, ti, tj, L)
            prev = last.get(n)
            if prev is not None and prev.get("children") == dig and (L, f, tj, ti) in ok:
                kept += 1
                continue
            t = time.time()
            raw = [[P.read_raw(out, L + 1, f, 2 * tj + a, 2 * ti + b) for b in (0, 1)] for a in (0, 1)]
            sha, size = write_tile_atomic(out, L, f, tj, ti, P.coarsen(raw))
            ledger.append(dict(event="coarse", t=utc(), tile=n, level=L, face=f, tj=tj, ti=ti, files=sha, bytes=int(sum(size.values())),
                               children=dig, seconds=round(time.time() - t, 2), peakMB=peak_mb(), pin=pin))
            ok[(L, f, tj, ti)] = sha
            made.append(n)
            log(f"{n}: from its four children in {time.time() - t:.2f} s")
    log(f"coarsen: made {len(made)}, up to date {kept}")
    return dict(made=made, kept=kept)


# ------------------------------------------------------------------------------------------- verify
BAND = 8                                       # samples each side of a join that are its local reference


def edge_band(t, edge_rows, edge_cols, k=BAND):
    """|steps| across the edge inside a tile, over the k + 1 samples nearest it (the edge given by its sample indices)."""
    rows, cols = np.asarray(edge_rows), np.asarray(edge_cols)
    if np.all(cols == cols[0]):                              # an i-edge: columns
        sl = t[:, :k + 1] if cols[0] == 0 else t[:, -(k + 1):]
        return np.abs(np.diff(sl, axis=1)).ravel()
    sl = t[:k + 1, :] if rows[0] == 0 else t[-(k + 1):, :]
    return np.abs(np.diff(sl, axis=0)).ravel()


def local_test(ea, eb, ref, cat, q):
    """One join's samples (ea against eb) against its band of inside steps: (stats, ok)."""
    if cat:
        x, ref = (ea != eb).astype(float), (ref != 0).astype(float)
        st = dict(changeShare=round(float(x.mean()), 4), bandChangeShare=round(float(ref.mean()), 4))
        return st, bool(x.mean() <= 2 * ref.mean() + 0.02)
    x = np.abs(ea - eb)
    st = dict(n=int(x.size), mean=round(float(x.mean()), 4), p95=round(float(np.percentile(x, 95)), 4),
              bandMean=round(float(ref.mean()), 4), bandP95=round(float(np.percentile(ref, 95)), 4))
    return st, bool(x.mean() <= 1.5 * ref.mean() + q and np.percentile(x, 95) <= 1.5 * np.percentile(ref, 95) + q)


def channel_edges(dec, jn, name, k=BAND):
    """A join's two edge rows of a channel (flow on its log scale) and the band of steps inside both tiles."""
    A, B, (r1, c1), (r2, c2), _ = jn
    a, b = np.asarray(dec[A][name], np.float64), np.asarray(dec[B][name], np.float64)
    if name == "flow":
        a, b = np.log10(a) / v003.FLOW_LOG10_MAX, np.log10(b) / v003.FLOW_LOG10_MAX
    return a[r1, c1], b[r2, c2], np.concatenate([edge_band(a, r1, c1, k), edge_band(b, r2, c2, k)])


def local_joins(dec, joins, k=BAND):
    """Each join against its own two tiles: the differences across it against the steps across the edge inside
    both tiles within k samples of it. Continuous: the mean and the P95 across at most 1.5 x the band's plus a
    quantum; categorical: the share that changes at most twice the band's + 0.02 (publish_v003's rule). Unlike the
    pooled test it does not depend on which tiles share a chunk. Returns {channel: [(join, stats, ok), ...]}."""
    import publish_v003 as P
    out = {}
    for name in P.CHANNELS:
        q = P.QUANTUM.get(name, 1 / 255.0)
        out[name] = [(jn, *local_test(*channel_edges(dec, jn, name, k), name in v003.CATEGORICAL, q)) for jn in joins]
    return out


def set_in_edge(dec, jn, name, patch, k=BAND):
    """For a join that fails its own test in a channel the region patch holds (height and the eleven ground
    fractions): whether the tiles carry the patch, one array with no tile line, on every edge sample it sets in
    (within one codec step) and the join's other samples pass. Then the step is the set-in's own (region v002's
    edge meeting the blend), not a seam. Returns stats or None."""
    import publish_v003 as P
    A, B, (r1, c1), (r2, c2), _ = jn
    if patch is None or A[0] != patch["face"] or B[0] != patch["face"] or (name != "height" and name not in P.GI):
        return None
    k_ = 0 if name == "height" else 1 + P.GI[name]
    H, W = patch["source"].shape
    ea, eb, ref = channel_edges(dec, jn, name, k)
    pv, m = [], np.ones(len(ea), bool)
    for T, r, c in ((A, r1, c1), (B, r2, c2)):
        pr, pc = T[1] * TILE + np.asarray(r) - patch["j0"], T[2] * TILE + np.asarray(c) - patch["i0"]
        inb = (pr >= 0) & (pr < H) & (pc >= 0) & (pc < W)
        pr, pc = np.clip(pr, 0, H - 1), np.clip(pc, 0, W - 1)
        v = patch["pub"][pr, pc, k_]
        pv.append(v if name == "height" else np.clip(v, 0, 1))
        m &= inb & (patch["source"][pr, pc] > 0)
    if not m.any():
        return None
    tol = v003.HEIGHT_STEP_M if name == "height" else 1 / 255.0
    dev = max(float(np.abs(ea - pv[0])[m].max()), float(np.abs(eb - pv[1])[m].max()))
    rest = local_test(ea[~m], eb[~m], ref, False, P.QUANTUM.get(name, 1 / 255.0)) if (~m).any() else (dict(n=0), True)
    if dev > tol or not rest[1]:
        return None
    return dict(setIn=int(m.sum()), tilesMinusPatchMax=round(dev, 4),
                stepThere=round(float(np.abs(ea - eb)[m].mean()), 4), patchStepThere=round(float(np.abs(pv[0] - pv[1])[m].mean()), 4),
                others=rest[0])


def verify(out, chunk=4, face=None, ti=None, tj=None, work=None):
    import publish_v003 as P
    out = Path(out)
    pin = json.loads((out / "bake.json").read_text(encoding="utf-8"))["pin"]
    recs, _ = Ledger(out).read(0)
    last, gaveup = ledger_state(recs)
    patch = None
    if work is not None and patch_state(work, pin) is not None:
        z = np.load(region_dir(work) / "patch.npz")
        patch = dict(face=int(load_box(work)["face"]), i0=int(z["i0"]), j0=int(z["j0"]), pub=z["pub"], source=z["source"])
    rng = None
    if face is not None:
        rng = (face, set(parse_range(ti)), set(parse_range(tj)))
    fails, hashed, decoded_n = [], 0, 0
    codes, pins = set(), set()
    l7 = {}
    for n, r in sorted(last.items()):
        L, f, tj_, ti_ = r["level"], r["face"], r["tj"], r["ti"]
        if rng and L == L7 and not (f == rng[0] and ti_ in rng[1] and tj_ in rng[2]):
            continue
        pins.add((r["pin"]["landform"][:12], r["pin"]["recipe"][:12]))
        if r.get("code"):
            codes.add(r["code"])
        if not same_pin(r["pin"], pin):
            fails.append(f"{n}: made on another pin")
        bad = False
        for kind, s in r["files"].items():
            p = out / v003.tile_name(L, f, tj_, ti_, kind)
            if not p.exists():
                fails.append(f"{n}: {kind} missing")
                bad = True
            elif sha256(p) != s:
                fails.append(f"{n}: {kind} SHA-256 differs from the ledger")
                bad = True
            hashed += 1
        if bad:
            continue
        try:
            raw = P.read_raw(out, L, f, tj_, ti_)
            ch = P.decode_raw(raw)
            decoded_n += 1
        except v003.Invalid as e:
            fails.append(f"{n}: {e}")
            continue
        h = raw["h.bin"]
        if np.any(h == 0) or np.any(h == 65535):
            fails.append(f"{n}: a height at the codec's end (unset?)")
        for c, v in ch.items():
            if not np.all(np.isfinite(v)):
                fails.append(f"{n}: {c} not finite")
        del ch
        if L == L7:
            l7[(f, tj_, ti_)] = r
        else:
            try:
                kids = [[P.read_raw(out, L + 1, f, 2 * tj_ + a, 2 * ti_ + b) for b in (0, 1)] for a in (0, 1)]
                again = P.coarsen(kids)
            except (OSError, v003.Invalid) as e:
                fails.append(f"{n}: its children: {e}")
                continue
            for kind, v in again.items():
                if not np.array_equal(np.asarray(v), np.asarray(raw[kind])):
                    fails.append(f"{n}: {kind} is not its children coarsened by the rules")
    # joins, chunk by chunk (each chunk's pairs: those whose first tile lies in it)
    joins = P.find_joins(l7, sides=("+i", "-i", "+j", "-j"))
    groups = {}
    for jn in joins:
        A = jn[0]
        groups.setdefault((A[0], A[1] // chunk, A[2] // chunk), []).append(jn)
    chunks, worst, local, set_edge = [], {}, [], []
    for key in sorted(groups):
        js = groups[key]
        need = sorted({T for jn in js for T in (jn[0], jn[1])})
        dec = {T: P.decode_raw(P.read_raw(out, L7, T[0], T[1], T[2])) for T in need}
        jr = P.join_stats(dec, js, [])
        lj = local_joins(dec, js)
        nf = 0
        for name, g in jr.items():
            for label, v in g.items():
                if v["pass"]:
                    continue
                # a pooled failure is region v002's set-in edge when every join of the group flagged by its own test
                # carries the patch there, and the group passes without those joins
                grp = [x for x in range(len(js)) if (js[x][0][0] == js[x][1][0]) == (label == "joins")]
                flagged = [x for x in grp if not lj[name][x][2]]
                se = {x: set_in_edge(dec, js[x], name, patch) for x in flagged}
                rest = [js[x] for x in grp if x not in se]
                ok_rest = not rest or P.join_stats(dec, rest, [])[name][label]["pass"]
                if flagged and all(s is not None for s in se.values()) and ok_rest:
                    set_edge.append(dict(chunk=list(key), group=label, channel=name, pooled=v,
                                         joins=[dict(join=f"{name7(*js[x][0])} | {name7(*js[x][1])}", own=lj[name][x][1], setInEdge=s)
                                                for x, s in se.items()]))
                else:
                    fails.append(f"chunk {key}: join {label} {name}: {v}")
                    nf += 1
        local.extend(f"{name7(*js[x][0])} | {name7(*js[x][1])} {name}: {st}" for name, res in lj.items()
                     for x, (_, st, ok) in enumerate(res) if not ok)
        del dec
        chunks.append(dict(chunk=list(key), pairs=len(js), within=sum(1 for j in js if j[0][0] == j[1][0]),
                           faceEdge=sum(1 for j in js if j[0][0] != j[1][0]), fails=nf,
                           height=jr["height"], heightLocal=[dict(a=name7(*jn[0]), b=name7(*jn[1]), **st) for jn, st, _ in lj["height"]]))
        for name, g in jr.items():
            for label, v in g.items():
                ratio = (v["p95"] / max(v["insideP95"], 1e-12)) if "p95" in v else (v["changeShare"] / max(v["insideChangeShare"], 1e-12))
                w = worst.setdefault(name, {}).get(label)
                if w is None or ratio > w["ratioToInside"]:
                    worst[name][label] = dict(ratioToInside=round(ratio, 3), chunk=list(key), **v)
    strays = [str(p.relative_to(out)) for p in out.glob("tiles/*/*/.*.part.*")]
    if strays:
        fails.append(f"{len(strays)} temporaries left in tiles/ (a killed worker; the next run removes them)")
    levels = {}
    for r in last.values():
        levels.setdefault(str(r["level"]), {}).setdefault(str(r["face"]), 0)
        levels[str(r["level"])][str(r["face"])] += 1
    rep = dict(when=utc(), pin=pin, tiles=len(last), levels=levels, filesHashed=hashed, decoded=decoded_n,
               pinsSeen=sorted(map(list, pins)), codesSeen=sorted(codes), givenUp=sorted(gaveup),
               joinPairs=dict(within=sum(1 for j in joins if j[0][0] == j[1][0]), faceEdge=sum(1 for j in joins if j[0][0] != j[1][0])),
               joinChunks=chunks, joinWorst=worst, setInEdge=set_edge, localFlags=local[:200], strays=strays[:20],
               fails=fails, passes=not fails,
               joinRule="publish_v003's join test (join_stats) per chunk of tiles, as its check: the differences across "
                        "the joins against every step inside the joined tiles. A failure is region v002's set-in edge, "
                        "listed in setInEdge and not a fail, when every join the per-join test flags (local_joins: against "
                        f"the steps inside its own two tiles within {BAND} samples) carries the region patch exactly on the "
                        "samples it sets in (one array with no tile line: the step is the patch's own) and the chunk's "
                        "other joins pass. localFlags lists the per-join test's flags, for reading: on sparse channels "
                        "(silt, deposit, ledge) a feature lying along a join trips it without any seam")
    if len(codes) > 1:
        rep["note"] = "tiles name more than one code digest (bake.json codes): the planet modules changed during the bake"
    (out / "verify.json").write_text(json.dumps(rep, indent=1), encoding="utf-8")
    return rep


# ------------------------------------------------------------------------------------------- plan
def sample_tiles_spread(k, seed=1977):
    """k runs of three tiles in a row, spread over the six faces (a fixed draw)."""
    rng = np.random.default_rng(seed)
    out = []
    for n in range(k):
        f = n % 6
        ti = int(rng.integers(0, NT - 3))
        tj = int(rng.integers(0, NT))
        out += [(f, ti + d, tj) for d in range(3)]
    return out


def estimate(out, workers, batch, cap=None):
    pin = json.loads((Path(out) / "bake.json").read_text(encoding="utf-8"))["pin"]
    recs, _ = Ledger(out).read(0)
    tiles = [r for r in recs if r.get("event") == "tile" and same_pin(r.get("pin"), pin)]
    coarse = [r for r in recs if r.get("event") == "coarse" and same_pin(r.get("pin"), pin)]
    starts = [r for r in recs if r.get("event") == "worker" and r.get("phase") == "start"]
    if not tiles:
        raise SystemExit("no timed tile in the ledger: plan --sample K first")
    cold = [r["seconds"] for r in tiles if r.get("inBatch", 0) == 0]
    warm = [r["seconds"] for r in tiles if r.get("inBatch", 0) > 0]
    cpu_w = [r["cpuS"] for r in tiles if r.get("inBatch", 0) > 0 and r.get("cpuS") is not None]
    cpu_c = [r["cpuS"] for r in tiles if r.get("inBatch", 0) == 0 and r.get("cpuS") is not None]
    st = [r["startupS"] for r in starts if r.get("startupS") is not None]
    m = lambda x, d=None: float(np.mean(x)) if x else d  # noqa: E731
    warm_s = m(warm, m(cold))
    cold_s = m(cold, warm_s)
    start_s = m(st, 0.0)
    n7 = 6 * NT * NT
    nco = sum(6 * 4 ** L for L in range(L7))
    nb = math.ceil(n7 / batch)
    worker_s = nb * (start_s + cold_s + (batch - 1) * warm_s)
    cpu_s = nb * (m(cpu_c, cold_s) + (batch - 1) * m(cpu_w, warm_s))
    co_s = m([r["seconds"] for r in coarse], 0.25) * nco
    b7 = m([r["bytes"] for r in tiles if r.get("bytes")], 0.0)
    bco = m([r["bytes"] for r in coarse if r.get("bytes")], b7)
    disk = n7 * b7 + nco * bco
    peaks = [r.get("peakMB") for r in tiles if r.get("peakMB")]
    ledger_mb = Ledger(out).path.stat().st_size / 1e6
    walls = {str(n): round((worker_s / n + co_s) / 3600.0, 1) for n in sorted({1, 2, 3, 4, 6, 8, workers})}
    plan = dict(when=utc(), pin=pin, levelSevenTiles=n7, coarseTiles=nco, batch=batch, batches=nb,
                timedTiles=dict(n=len(tiles), cold=len(cold), warm=len(warm), faces=sorted({r["face"] for r in tiles})),
                secondsPerTile=dict(cold=round(cold_s, 2), warm=round(warm_s, 2), warmMedian=round(float(np.median(warm)), 2) if warm else None,
                                    warmP95=round(float(np.percentile(warm, 95)), 2) if warm else None, max=round(float(max(cold + warm)), 2)),
                workerStartupS=round(start_s, 2), coarseSecondsPerTile=round(co_s / nco, 3),
                workerHours=round(worker_s / 3600.0, 1), cpuHours=round((cpu_s + co_s) / 3600.0, 1),
                coarseHours=round(co_s / 3600.0, 2), wallHoursByWorkers=walls, workers=workers,
                wallHours=walls[str(workers)], wallDays=round(walls[str(workers)] / 24.0, 2),
                bytesPerTile=dict(level7=round(b7), coarse=round(bco)), diskGB=round(disk / 1e9, 1),
                ledgerMB=round(ledger_mb * (n7 + nco) / max(len(tiles) + len(coarse), 1)),
                peakMB=dict(max=max(peaks) if peaks else None, median=float(np.median(peaks)) if peaks else None,
                            what="each worker's peak commit so far when it finished a tile"),
                memory=dict(workers=workers, capMBEach=cap, totalCapMB=workers * cap if cap else None),
                assumes="every worker as fast as the timed ones (no slowdown from running N at once beyond what the "
                        "timed tiles saw); coarsening in one process after the level-7 tiles; tiles as the sample's mix "
                        "of areas")
    return plan


def cmd_plan(a):
    out, work = guard_out(a.out), Path(a.work)
    if a.sample:
        tiles = sample_tiles_spread(a.sample)
        log(f"plan: baking a timed sample of {len(tiles)} tiles: {[name7(*t) for t in tiles]}")
        cmd_run(a, tiles=tiles, label="plan-sample")
    p = estimate(out, a.workers or 3, a.batch, a.cap or None)
    (out / "plan.json").write_text(json.dumps(p, indent=1), encoding="utf-8")
    print(json.dumps(p, indent=1))
    return p


# ------------------------------------------------------------------------------------------- snapshot
def snapshot(work, rev="HEAD"):
    """A commit's scripts/houdini/world extracted to <work>/code/<commit 12>/ (git archive), planet/COMMIT naming it."""
    import io
    import zipfile
    commit = subprocess.run(["git", "rev-parse", rev], cwd=HERE, capture_output=True, text=True, check=True).stdout.strip()
    top = subprocess.run(["git", "rev-parse", "--show-prefix"], cwd=HERE, capture_output=True, text=True, check=True).stdout.strip()
    world = top.rstrip("/").rsplit("/", 1)[0]                # scripts/houdini/world
    dest = Path(work) / "code" / commit[:12]
    if (dest / world / "planet" / "COMMIT").exists():
        log(f"snapshot exists: {dest / world / 'planet' / 'bake_v003.py'}")
        return dest / world / "planet" / "bake_v003.py"
    z = subprocess.run(["git", "archive", "--format=zip", commit, world], cwd=HERE.parents[len(Path(top).parts) - 1],
                       capture_output=True, check=True).stdout
    tmp = dest.with_name(dest.name + ".part")
    zipfile.ZipFile(io.BytesIO(z)).extractall(tmp)
    (tmp / world / "planet" / "COMMIT").write_text(commit + "\n", encoding="utf-8")
    os.replace(tmp, dest)
    log(f"snapshot of {commit}: {dest / world / 'planet' / 'bake_v003.py'}")
    return dest / world / "planet" / "bake_v003.py"


# ------------------------------------------------------------------------------------------- main
def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    sp = ap.add_subparsers(dest="cmd", required=True)

    def common(p):
        p.add_argument("--out", default=str(OUT))
        p.add_argument("--work", default=str(WORK))
        p.add_argument("--fake", action="store_true", help=argparse.SUPPRESS)
        return p

    def runargs(p):
        p.add_argument("--workers", type=int, default=0)
        p.add_argument("--cap", type=float, default=0)
        p.add_argument("--batch", type=int, default=32)
        p.add_argument("--heights-from")
        p.add_argument("--repin", action="store_true")
        p.add_argument("--retry-failed", action="store_true")
        p.add_argument("--no-coarsen", action="store_true")
        return p

    r = runargs(common(sp.add_parser("run")))
    r.add_argument("--face", type=int)
    r.add_argument("--ti")
    r.add_argument("--tj")
    r.add_argument("--tiles")
    p = runargs(common(sp.add_parser("plan")))
    p.add_argument("--sample", type=int, default=0)
    w = common(sp.add_parser("worker"))
    for k in ("--tiles", "--pin", "--wid", "--run"):
        w.add_argument(k, required=True)
    w.add_argument("--attempt", type=int, default=1)
    w.add_argument("--workers", type=int, default=1)
    w.add_argument("--heights-from")
    g = common(sp.add_parser("prep-region"))
    g.add_argument("--box-only", action="store_true")
    g.add_argument("--pin", help="landform:recipe SHA-256 the patch must be made on (the run's)")
    common(sp.add_parser("coarsen"))
    n = common(sp.add_parser("snapshot"))
    n.add_argument("--commit", default="HEAD")
    v = common(sp.add_parser("verify"))
    v.add_argument("--chunk", type=int, default=4)
    v.add_argument("--face", type=int)
    v.add_argument("--ti")
    v.add_argument("--tj")
    a = ap.parse_args(argv)
    FAKE["on"] = bool(a.fake)
    if a.cmd == "worker":
        lf, rf = a.pin.split(":")
        worker(guard_out(a.out), a.work, [parse_name(s)[1:] for s in a.tiles.split(",")], dict(landform=lf, recipe=rf),
               a.attempt, a.wid, a.run, a.workers, a.heights_from)
    elif a.cmd == "prep-region":
        pin = dict(zip(("landform", "recipe"), a.pin.split(":"))) if a.pin else current_pin()
        prep_region(a.work, pin, box_only=a.box_only)
    elif a.cmd == "coarsen":
        out = guard_out(a.out)
        coarsen_pass(out, json.loads((out / "bake.json").read_text(encoding="utf-8"))["pin"])
    elif a.cmd == "verify":
        rep = verify(guard_out(a.out), a.chunk, a.face, a.ti, a.tj, a.work)
        print(json.dumps(dict(passes=rep["passes"], fails=rep["fails"][:20], setInEdge=rep["setInEdge"][:10],
                              tiles=rep["tiles"], levels=rep["levels"],
                              joinPairs=rep["joinPairs"], height=rep["joinWorst"].get("height")), indent=1))
        sys.exit(0 if rep["passes"] else 1)
    elif a.cmd == "plan":
        cmd_plan(a)
    elif a.cmd == "snapshot":
        print(snapshot(a.work, a.commit))
    else:
        s = cmd_run(a)
        sys.exit(0 if not s["gaveup"] and not s["notMade"] and not s.get("stopped") else 1)


if __name__ == "__main__":
    main()
