"""Map v003, stage 3: the global bake of level 7 (6 x 128^2 = 98,304 tiles). Admitted under one released epoch, run as
one capped process tree with a guard that kills the whole tree, never retried, pinned to its whole code and input
closure, and written tile by tile through a journal that rolls back a half-replaced tile.

    python -I bake_v003.py run      --epoch E --cap MB --face F [--ti a:b] [--tj c:d] --workers N [--batch B]
    python -I bake_v003.py run      --epoch E --cap MB --tiles 4/83_127,0/83_0 --workers N
    python -I bake_v003.py run      ... --resume                     (continue the root's generation; nothing else does)
    python -I bake_v003.py plan     --epoch E --cap MB [--sample K --workers N [--resume]]
    python -I bake_v003.py prep-region --epoch E --cap MB [--box-only]
    python -I bake_v003.py coarsen  --epoch E --cap MB
    python -I bake_v003.py verify   --epoch E --cap MB [--face F --ti a:b --tj c:d] [--chunk C<=4]
    python -I bake_v003.py snapshot --epoch E --cap MB [--commit REV]
        all take --out <M>/planet/map/v003-bake*, --work <M>/planet/work/v003-bake*, --deadline-min D (default 60)

Ranges are half-open (--ti 74:78 is 74..77). --cap is the whole tree, all in: this process's reserve
(WARDEN_RESERVE_MB) plus one Job memory limit over everything else.

ADMISSION (admit; every command, again before every child start, and in every child). <M>/notes/orders/
render-state.json must be present and valid (one JSON object, no duplicate key, finite numbers, version 1, owner
mgr-world, issued_utc the epoch's own time), phase CPU_OPEN, its epoch the required --epoch, its reason or scope not
restricted; <M>/NEWS.md must hold an astra-orch line that releases that exact epoch, and no line naming a newer
CPU_OPEN, FREEZE or DRAW epoch (the state would be stale) nor an astra-orch revocation after the release. A state that
says HOLD is refused without that release. --cap must be at most per_lane_GiB, and the machine must have physical >=
physical_floor_GiB + cap and commit >= commit_floor_GiB + cap available (GlobalMemoryStatusEx and GetPerformanceInfo,
the lower). The paths are fixed: no environment variable or flag moves the state, NEWS, the roots or the guard, and
children are started with every TAT_* and BAKE_* variable removed. Tests swap the module's attributes in-process.

THE TREE. The command's own process is the warden: it holds the out and work roots' locks, creates one Job object
(jobcap.py: JOB_MEMORY limit = cap - reserve, KILL_ON_JOB_CLOSE, no breakaway, read back), and starts the supervisor
in it (created suspended, assigned, membership proved, resumed). Everything the supervisor starts (the probe, the
workers, prep-region, coarsen, verify, git) is in the same job and cannot leave it. Children refuse to run unless the
ticket the warden wrote (<work>/runs/<run>/ticket.json) names their nonce and epoch and they are inside its job.

THE GUARD. The warden polls every POLL_S (0.5 s): the state, NEWS since the release, the host's headroom (floors plus
what the job may still grow to), its own commit, the deadline (--deadline-min). The supervisor has the same poll in a
thread and checks again before each child; workers check before each tile, coarsen before each coarse tile. On any
loss, on Ctrl+C, on the supervisor's exit for any reason, on any error: TerminateJobObject, then the job's own count of
active processes must reach zero (DRAIN_S), and only then are status.json and the ledger's run line written and the
locks released. If zero cannot be proved, UNDRAINED is written in both roots and every later command refuses them.
Exit status, the truth: 0 complete, 1 failed, 20 refused, 21 stopped-freeze (state or release lost), 22
stopped-headroom, 23 stopped-deadline, 24 interrupted, 25 undrained.

NO RETRY. A worker that fails, runs out of memory or is interrupted stops at that tile; the supervisor stops at the
first worker that does not finish its batch and the warden drains the tree: the run is failed (or interrupted). Nothing
is attempted twice in a run. Only an explicit `run --resume --epoch E` goes on, and it re-hashes every done tile.

THE GENERATION. Before anything is written the probe (a child) imports what a worker imports and pins the closure:
every module loaded that is not Python's or an installed package's (the repo's, the physics lane's) by SHA-256, the
installed packages' versions, Python's version, the inputs by SHA-256 (map v002's height, masks and meta, r4096h's
flow, winds and sand, the recipes, the physics lane's tile_physics.py, a --heights-from folder's blocks), region
v002's 38 GB as a manifest of every file's size and time (the patch made from it is pinned by content), and the bake's
settings. The generation key is the SHA-256 of all that. A root holds one generation: a new root takes the key, a
resume needs the same key, a different key needs a new root. Workers check what they have loaded against the closure
when they start and after each tile, and the inputs' sizes and times before each tile; the region patch is accepted
only with its generation and its SHA-256 as bake.json recorded it when it was made.

TILES ON DISK. A tile's eight files are staged under <out>/stage/<key>/<jid>/, a journal <out>/journal/<jid>.json
names them (atomically, fsynced), the files are moved into place one by one (an old file to the stage first), and the
ledger line comes after the last move; then the stage and the journal go. A run first recovers: a journal whose line
is in the ledger is finished, any other is rolled back (old files restored, new ones removed), so a restart between
two replacements leaves the last good tile, not a mixed one. The ledger (<out>/ledger.jsonl) is appended under a lock
with a torn last line closed first.

READS are streamed and bounded: the ledger line by line into an index of offsets, NEWS from the release on, logs by
their tail, the snapshot's archive through a file. Verify decodes at most a chunk of C x C tiles (C <= 4) and refuses a
root of more than VERIFY_MAX tiles without a range.

ROOTS. --out must resolve (links followed) to a folder named v003-bake or v003-bake-<name> directly in
<M>/planet/map, --work likewise in <M>/planet/work, and neither may be a link: no path into a published map, the
pointer, map v002 or the samples. Both roots are locked for the whole command; bake.json and work.json tie an out root
and a work root to each other and to the generation.

WHAT A TILE IS. Level-7 tile (face, ti, tj) is landform.face_tile(face, ti, tj) with a halo of 2, then what
publish_v003 publishes for a sample tile (gen_record, as_tile, publish_tile: the set-in, derive, the core, the codec).
Tiles meeting region v002's set-in box take the set-in by position from one patch made once (prep-region).
--heights-from DIR takes the haloed grid's height from the P0b block covering it (DIR/*/block.json and block.npz).

ORDER. The queue is the range's tiles in rows (tj, then ti), cut into batches of B along a row; a worker makes one
batch, so each next tile finds 6 of its 9 L1 tiles in landform's cache. At most N workers at once, all in the job.

COARSER LEVELS, VERIFY, PLAN and SNAPSHOT are as before (publish_v003.coarsen; publish_v003's pooled join test with
region v002's set-in edge told from a seam; the estimate from the ledger's timed tiles), now admitted and in the job.
snapshot extracts a commit's scripts/houdini/world (git archive, LF, through a file) to <work>/code/<commit 12>/ and
proves every file's git blob id against the commit's tree; an existing snapshot is reused only if it still matches.

Never writes planet/map/v003, current.json, map v002 or the samples.
"""
import argparse
import contextlib
import hashlib
import hmac
import importlib
import importlib.util
from importlib.machinery import PathFinder
import io
import json
import math
import os
import re
import secrets
import shutil
import subprocess
import sys
import tarfile
import threading
import time
import traceback
import types
from collections import deque
from pathlib import Path

WORKER_ENV = dict(OPENBLAS_NUM_THREADS="1", OMP_NUM_THREADS="1", NUMBA_NUM_THREADS="4")
os.environ.update(WORKER_ENV)                  # before numpy: OpenBLAS sizes its buffers by its threads at load

np = None
v003 = None
approved_inventory = None


class ApprovedImports:
    """Pin actual file-based science imports within the reviewed private checkout."""
    def find_spec(self, fullname, path=None, target=None):
        spec = PathFinder.find_spec(fullname, path, target)
        if spec is not None and spec.origin is not None:
            source = Path(spec.origin)
            system = Path(sys.base_prefix)
            stdlib = (_under(source, system / "Lib") and not _under(source, system / "Lib" / "site-packages"))
            if not stdlib and not _under(source, system / "DLLs"):
                approved_inventory.require_files([source])
        return spec


def load_science(t):
    """Load science only in an already admitted role inside the verified Job."""
    global np, v003
    if np is None:
        # Only this isolated interpreter receives the inventory's science paths.
        site = Path(sys.base_prefix) / "Lib" / "site-packages"
        for source in (HERE, site):
            bake_preflight.checked_path(source, directory=True)
        cache = Path(t["work"]) / "runs" / t["run"] / ".source-only"
        if os.path.lexists(cache):
            refuse("source-only bytecode prefix already exists")
        sys.pycache_prefix = str(cache)
        sys.path[:0] = [str(HERE), str(site)]
        sys.meta_path[sys.meta_path.index(PathFinder)] = ApprovedImports()
        for name in ("numpy", "scipy", "numba", "llvmlite", "v003", "cube", "landform",
                     "publish_v003", "backdrop", "causes", "noise", "places", "dunes", "PIL"):
            if name in sys.modules:
                refuse(f"science dependency loaded before admission: {name}")
            spec = importlib.util.find_spec(name)
            if spec is None or spec.origin is None:
                refuse(f"science dependency missing: {name}")
            approved_inventory.require_files([spec.origin])
        np = importlib.import_module("numpy")
        v003 = importlib.import_module("v003")
        if v003.TILE != TILE or tuple(v003.FILES) != FILE_ORDER:
            refuse("the installed v003 codec does not match the frozen tile layout")

HERE = Path(__file__).resolve().parent
CODE_ROOT = HERE.parent                                      # scripts/houdini/world, or a snapshot's


def pinned_sibling(name, expected):
    path = HERE / f"{name}.py"
    if name in sys.modules or path.is_symlink() or path.is_junction() or path.resolve() != path:
        raise RuntimeError(f"unsafe safety dependency {name}")
    with path.open("rb") as stream:
        raw = stream.read((32 << 10) + 1)
    if len(raw) > 32 << 10 or hashlib.sha256(raw).hexdigest() != expected:
        raise RuntimeError(f"safety dependency digest mismatch: {name}")
    module = types.ModuleType(name)
    module.__file__ = str(path)
    sys.modules[name] = module
    exec(compile(raw, str(path), "exec", dont_inherit=True), module.__dict__)
    return module


jobcap = pinned_sibling("jobcap", "41a4586e23091dbd66c6d2ba647db996e4717d6fd725fbf80194a23e86a97282")
lane_guard = pinned_sibling("bake_lane_guard", "54d4c42f297301b379aba3b5d17f8cfeb53089a6bed5ed781aca2bdc4d6db24f")
bake_containment = pinned_sibling("bake_containment", "1adbb867c98393c33014fc9cac926a48377a49934dc003035cb87113a478fa3a")
bake_preflight = pinned_sibling("bake_preflight", "a3e5e0fd59b1524a5ee7ab89dc4089a7d5767d1aa6000b447164112c3f54f70d")

MASTER = Path("C:/Users/tilak/tatooine-master")             # fixed: nothing in the environment moves it
MAP_PARENT = MASTER / "planet" / "map"
WORK_PARENT = MASTER / "planet" / "work"
RENDER_STATE = MASTER / "notes" / "orders" / "render-state.json"
NEWS = MASTER / "NEWS.md"
APPROVED_CLOSURE = MASTER / "notes" / "orders" / "v003-bake-closure.json"
OUT = MAP_PARENT / "v003-bake"
WORK = WORK_PARENT / "v003-bake"
ROOT_NAME = re.compile(r"^v003-bake(?:-[A-Za-z0-9][A-Za-z0-9._-]{0,63})?$")
STATE_OWNER = "mgr-world"
RELEASER = re.compile(r"^astra-orch(?:\s|\(|$)")
EPOCH = re.compile(r"^\d{8}T\d{9}Z$")
STATE_TOKEN = re.compile(r"\b(CPU_OPEN|FREEZE|DRAW)\s+(\d{8}T\d{9}Z)\b")

TILE = 256
L7 = 7
NT = 2 ** L7                                   # level-7 tiles a face side
HALO = 2                                       # publish_v003.HALO
L1_CACHE = 9                                   # publish_v003.L1_CACHE
FILE_ORDER = ("h.bin", "m.png", "n.png", "v.png", "w.png", "a.png", "e.png", "x.png")
GiB, MiB = 2 ** 30, 2 ** 20
WARDEN_RESERVE_MB = 128                        # the warden's own commit, outside the job, reserved out of --cap
MIN_JOB_MB = 256
POLL_S = 0.5
DRAIN_S = 30.0
DEADLINE_MAX_MIN = 24 * 60
STATE_MAX, TICKET_MAX, JOURNAL_MAX, META_MAX = 64 << 10, 1 << 20, 1 << 20, 8 << 20
CLOSURE_MAX = 8 << 20
NEWS_MAX, NEWS_LINE_MAX, NEWS_STEP = 64 << 20, 64 << 10, 1 << 20
LEDGER_LINE_MAX = 1 << 20
LOG_TAIL = 16 << 10
VERIFY_MAX = 4096
FAILS_KEPT = 200
COMMON_IMPORTS = ["publish_v003", "PIL.Image"]          # coarsen, the codec's PNGs: in every generation's closure

EXIT_OK, EXIT_FAILED, EXIT_MEMORY, EXIT_PIN = 0, 1, 3, 4
EXIT_REFUSED, EXIT_STOPPED, EXIT_HEADROOM, EXIT_DEADLINE, EXIT_INTERRUPTED, EXIT_UNDRAINED = 20, 21, 22, 23, 24, 25
STATUS = {EXIT_OK: "complete", EXIT_FAILED: "failed", EXIT_REFUSED: "refused", EXIT_STOPPED: "stopped-freeze",
          EXIT_HEADROOM: "stopped-headroom", EXIT_DEADLINE: "stopped-deadline", EXIT_INTERRUPTED: "interrupted",
          EXIT_UNDRAINED: "undrained"}
CODE_OF = {v: k for k, v in STATUS.items()}

# In-process only (tests set these on the module; no flag or variable reaches them)
CHILD_SCRIPT = Path(__file__).resolve()        # what every child runs
REPLACE_HOOK = None                            # called after each file moved into place by commit_tile
WARDEN_TICK = None                             # called on every poll of the warden
TIMELINE = []                                  # the warden's terminal steps, in order
host_memory = jobcap.host_memory
T0 = time.time()


class Refused(Exception):
    """Nothing was started: the command, or the child, may not run."""


class Stop(Exception):
    """A predicate of the admission was lost while running."""


class HeadroomLost(Exception):
    """The host no longer covers the live reservation and residual floors."""


def refuse(msg):
    raise Refused(msg)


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


def gib(x):
    return round(x / GiB, 3)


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


def _pairs(pairs):
    d = {}
    for k, v in pairs:
        if k in d:
            raise ValueError(f"duplicate key {k!r}")
        d[k] = v
    return d


def _const(c):
    raise ValueError(f"non-finite number {c}")


def read_bounded(path, limit, what):
    try:
        size = os.stat(path).st_size
    except FileNotFoundError:
        refuse(f"{what} {path} is missing")
    except OSError as e:
        refuse(f"{what} {path}: {e}")
    if size > limit:
        refuse(f"{what} {path} is {size} bytes, over {limit}")
    with open(path, "rb") as f:
        b = f.read(limit + 1)
    if len(b) > limit:
        refuse(f"{what} {path} grew over {limit} bytes")
    return b


def parse_json(b, what):
    try:
        return json.loads(b.decode("utf-8"), object_pairs_hook=_pairs, parse_constant=_const)
    except (ValueError, UnicodeDecodeError) as e:
        refuse(f"{what} is not valid JSON: {e}")


def read_json(path, limit, what):
    return parse_json(read_bounded(path, limit, what), what)


def atomic_write_json(path, obj):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f".{path.name}.{os.getpid()}.part")
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(json.dumps(obj, indent=1))
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)


def stream_lines(path, start=0, stop=None, maxlen=LEDGER_LINE_MAX):
    """(offset, line bytes or None, next offset) of every complete line from `start`, read line by line; a line longer
    than `maxlen` is passed over (None); a last line without its newline is not yet a line. Stops once a line starts
    at or after `stop`."""
    with open(path, "rb") as f:
        f.seek(start)
        off = start
        while stop is None or off < stop:
            ln = f.readline(maxlen + 1)
            if not ln:
                return
            if not ln.endswith(b"\n"):
                if len(ln) <= maxlen:
                    return                                   # torn last line
                while ln and not ln.endswith(b"\n"):       # over-long: skip to its end
                    ln = f.readline(maxlen + 1)
                if not ln:
                    return
                nxt = f.tell()
                yield off, None, nxt
                off = nxt
                continue
            yield off, ln, off + len(ln)
            off += len(ln)


# ------------------------------------------------------------------------------------------- the state and NEWS
def load_state():
    try:
        return lane_guard.dashboard(RENDER_STATE)
    except lane_guard.GateError as exc:
        refuse(str(exc))


def _scope_text(s):
    return s["reason"] + " " + json.dumps(s.get("scope", ""), sort_keys=True)


def restricted(s):
    return re.search(r"restrict", _scope_text(s), re.I) is not None


def says_hold(s):
    return re.search(r"\bHOLD\b", _scope_text(s)) is not None


def _split_news(line):
    parts = line.split(" | ", 2)
    return (parts[1].strip(), parts[2]) if len(parts) == 3 else (None, line)


def is_release(epoch, line, pins):
    """Recognize the exact affirmative owner record for this closure."""
    author, body = _split_news(line)
    return (author in {"astra-orch", "astra-orch (codex astra)"}
            and body == bake_preflight.release_text(epoch, *pins))


def newer_epoch(epoch, line):
    for m in STATE_TOKEN.finditer(line):
        if m.group(2) > epoch:
            return f"NEWS names {m.group(1)} {m.group(2)}, newer than {epoch}: the state admitted on is stale"
    return None


def revoked(epoch, line):
    author, body = _split_news(line)
    if author is not None and RELEASER.match(author) and re.search(
            rf"\b(revoke[sd]?|withdraw[sn]?|withdrawn|rescind(?:s|ed)?|suspend(?:s|ed)?|FREEZE)\b[^.]{{0,120}}?\b{epoch}\b",
            body, re.I):
        return f"astra-orch takes {epoch} back: {body[:160]}"
    return None


def news_records(stream, start, size):
    stream.seek(start)
    offset = start
    while offset < size:
        raw = stream.readline(min(NEWS_LINE_MAX + 1, size - offset))
        if len(raw) > NEWS_LINE_MAX or not raw.endswith(b"\n"):
            raise ValueError("NEWS has an oversized, incomplete or truncated record")
        next_offset = offset + len(raw)
        yield offset, raw, next_offset, raw.decode("utf-8").rstrip("\r\n")
        offset = next_offset


def find_release(epoch, pins):
    """The last astra-orch release of `epoch` in NEWS.md, streamed: (release, offset to watch from). Refuses when there
    is none, or a line names a newer epoch, or astra-orch takes it back after the release."""
    try:
        size = os.stat(NEWS).st_size
    except OSError as e:
        refuse(f"NEWS {NEWS}: {e}")
    if size > NEWS_MAX:
        refuse(f"NEWS {NEWS} is {size} bytes, over {NEWS_MAX}")
    rel, stale, back, end = None, None, None, 0
    try:
        with open(NEWS, "rb") as stream:
            for off, raw, end, line in news_records(stream, 0, size):
                stale = stale or newer_epoch(epoch, line)
                r = revoked(epoch, line)
                if r:
                    back = r
                elif is_release(epoch, line, pins):
                    rel = dict(offset=off, length=len(raw), sha256=hashlib.sha256(raw).hexdigest(),
                               line=line[:480], pins=list(pins))
                    back = None
            if os.fstat(stream.fileno()).st_size != size:
                refuse("NEWS changed during bake admission")
    except (OSError, ValueError) as exc:
        refuse(f"cannot verify NEWS: {exc}")
    if rel is None:
        refuse(f"NEWS.md has no astra-orch line releasing epoch {epoch}")
    if stale:
        refuse(stale)
    if back:
        refuse(back)
    return rel, end


class NewsWatch:
    """NEWS.md from where admission read it: the release line still there, byte for byte, and no newer epoch or
    revocation in the lines added since (at most NEWS_STEP bytes a call)."""

    def __init__(self, epoch, rel, pos):
        self.epoch, self.rel, self.pos = epoch, rel, int(pos)

    def lost(self):
        try:
            size = os.stat(NEWS).st_size
            if size < self.pos:
                return "NEWS.md shrank under the run"
            if size > NEWS_MAX or size - self.pos > NEWS_STEP:
                return "NEWS exceeds the live verification budget"
            with open(NEWS, "rb") as f:
                f.seek(self.rel["offset"])
                raw = f.read(self.rel["length"])
                if hashlib.sha256(raw).hexdigest() != self.rel["sha256"]:
                    return "the release line is no longer in NEWS.md"
                if not raw.endswith(b"\n") or not is_release(
                        self.epoch, raw.decode("utf-8").rstrip("\r\n"), self.rel["pins"]):
                    return "NEWS no longer contains the exact affirmative release"
                for _, _, nxt, line in news_records(f, self.pos, size):
                    self.pos = nxt
                    r = newer_epoch(self.epoch, line) or revoked(self.epoch, line)
                    if r:
                        return r
                if os.fstat(f.fileno()).st_size != size:
                    return "NEWS changed during the live verification"
        except (OSError, ValueError) as e:
            return f"NEWS.md unreadable: {e}"
        return None


def admit(epoch, cap_mb, pins):
    """The whole admission of a command (see the module's doc): a dict the warden keeps, or Refused."""
    if not epoch:
        refuse("--epoch is required: the exact epoch astra-orch released")
    if not EPOCH.match(epoch):
        refuse(f"--epoch {epoch!r} is not an epoch")
    s = load_state()
    if s["phase"] != "CPU_OPEN":
        refuse(f"render-state phase is {s['phase']}, not CPU_OPEN")
    if s["epoch"] != epoch:
        refuse(f"--epoch {epoch} is not the live epoch {s['epoch']}")
    if restricted(s):
        refuse(f"render-state's reason or scope is restricted: {s['reason'][:160]}")
    try:
        rel, pos = find_release(epoch, pins)
    except Refused as e:
        if says_hold(s):
            refuse(f"render-state says HOLD and {e}")
        raise
    if cap_mb is None or not math.isfinite(cap_mb) or cap_mb <= 0:
        refuse("--cap MB is required: the whole tree's cap, all in")
    cap = int(round(cap_mb * MiB))
    if cap > s["per_lane_GiB"] * GiB:
        refuse(f"--cap {cap_mb} MB is over the lane's {s['per_lane_GiB']} GiB, all in")
    job_limit = cap - WARDEN_RESERVE_MB * MiB
    if job_limit < MIN_JOB_MB * MiB:
        refuse(f"--cap {cap_mb} MB leaves the job under {MIN_JOB_MB} MB after the warden's {WARDEN_RESERVE_MB} MB")
    h = host_memory()
    try:
        lane_guard.headroom(h)
    except lane_guard.GateError as exc:
        refuse(str(exc))
    return dict(epoch=epoch, state=s, release=rel, newsPos=pos, cap=cap, jobLimit=job_limit,
                host=dict(physicalGiB=gib(h["physical"]), commitGiB=gib(h["commit"])))


def state_lost(epoch, cap):
    """(reason or None, state): the live state still admits `epoch` at `cap`?"""
    try:
        s = load_state()
    except Refused as e:
        return f"render-state: {e}", None
    if s["phase"] != "CPU_OPEN":
        return f"render-state phase is now {s['phase']}", s
    if s["epoch"] != epoch:
        return f"render-state epoch is now {s['epoch']}, not {epoch}", s
    if restricted(s):
        return "render-state is now restricted", s
    if cap is not None and s["per_lane_GiB"] * GiB < cap:
        return f"the lane's budget is now {s['per_lane_GiB']} GiB, under this run's cap", s
    return None, s


def headroom_lost():
    try:
        lane_guard.headroom(host_memory())
    except (lane_guard.GateError, jobcap.JobError) as exc:
        return str(exc)
    return None


# ------------------------------------------------------------------------------------------- roots and locks
def approved(p, parent, what):
    given = Path(p)
    if not given.is_absolute():
        given = Path.cwd() / given
    if not ROOT_NAME.fullmatch(given.name):
        refuse(f"{what} {given} is outside the bake's private root scope")
    return bake_preflight.private_root(given, parent, "v003-bake")


def roots(out, work):
    return approved(out, MAP_PARENT, "--out"), approved(work, WORK_PARENT, "--work")


def _lock(fd):
    if os.name == "nt":
        import msvcrt
        os.lseek(fd, 0, 0)
        msvcrt.locking(fd, msvcrt.LK_NBLCK, 1)
    else:
        import fcntl
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)


def _unlock(fd):
    if os.name == "nt":
        import msvcrt
        os.lseek(fd, 0, 0)
        msvcrt.locking(fd, msvcrt.LK_UNLCK, 1)
    else:
        import fcntl
        fcntl.flock(fd, fcntl.LOCK_UN)


@contextlib.contextmanager
def root_locks(*rs):
    """Each root's .bake.lock, held for the whole command (released last, after the tree is proved dead)."""
    held = []
    try:
        for r in rs:
            path = r / ".bake.lock"
            bake_preflight.checked_path(r, directory=True)
            if os.path.lexists(path):
                bake_preflight.checked_path(path)
            fd = os.open(str(path), os.O_RDWR | os.O_CREAT)
            try:
                bake_preflight.lock_identity(path, fd)
                _lock(fd)
            except BaseException:
                os.close(fd)
                raise
            held.append((r, fd))
        yield
    finally:
        for r, fd in reversed(held):
            _unlock(fd)
            os.close(fd)
            TIMELINE.append(("unlocked", str(r), time.monotonic()))


@contextlib.contextmanager
def locked(path):
    """A short exclusive lock (the ledger's), waited for."""
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    fd = os.open(str(path), os.O_RDWR | os.O_CREAT)
    try:
        while True:
            try:
                _lock(fd)
                break
            except OSError:
                time.sleep(0.02)
        try:
            yield fd
        finally:
            _unlock(fd)
    finally:
        os.close(fd)


# ------------------------------------------------------------------------------------------- the ledger
class Ledger:
    def __init__(self, root):
        self.path = Path(root) / "ledger.jsonl"
        self.lock = Path(root) / "ledger.lock"

    def append(self, rec):
        """Appends one line (a torn last line closed first); returns the line's offset."""
        line = (json.dumps(rec, separators=(",", ":")) + "\n").encode()
        with locked(self.lock):
            with open(self.path, "ab") as f:
                if f.tell() > 0:
                    with open(self.path, "rb") as r:
                        r.seek(-1, 2)
                        if r.read(1) != b"\n":
                            f.write(b"\n")
                off = f.tell()
                f.write(line)
                f.flush()
                os.fsync(f.fileno())
        return off

    def records(self, start=0):
        """(offset, record or None) of every complete line from `start`, streamed; None for a line that does not
        parse or is over LEDGER_LINE_MAX."""
        if not self.path.exists():
            return
        for off, raw, _ in stream_lines(self.path, start):
            rec = None
            if raw is not None:
                try:
                    rec = json.loads(raw)
                except ValueError:
                    rec = None
            yield off, (rec if isinstance(rec, dict) else None)

    def index(self):
        """{tile: offset of its last tile/coarse line}, and the count of lines that did not parse."""
        idx, bad = {}, 0
        for off, r in self.records():
            if r is None:
                bad += 1
            elif r.get("event") in ("tile", "coarse") and isinstance(r.get("tile"), str):
                idx[r["tile"]] = off
        return idx, bad

    def at(self, off):
        if off is None:
            return None
        for _, raw, _ in stream_lines(self.path, off, off + 1):
            try:
                r = json.loads(raw) if raw is not None else None
            except ValueError:
                return None
            return r if isinstance(r, dict) else None
        return None


def files_match(root, rec):
    L, face, tj, ti = rec["level"], rec["face"], rec["tj"], rec["ti"]
    if set(rec.get("files", {})) != set(v003.FILES):
        return False
    for kind, s in rec["files"].items():
        p = Path(root) / v003.tile_name(L, face, tj, ti, kind)
        if not p.exists() or sha256(p) != s:
            return False
    return True


def is_done(root, rec, key):
    """A tile of this generation whose every file on disk has the ledger's SHA-256 (re-hashed)."""
    return rec is not None and rec.get("generation") == key and files_match(root, rec)


# ------------------------------------------------------------------------------------------- tiles on disk
def _fsync(p):
    with open(p, "rb+") as f:
        os.fsync(f.fileno())


def write_staged(p, kind, a):
    if kind == "h.bin":
        with open(p, "wb") as f:
            f.write(np.ascontiguousarray(a, "<u2").tobytes())
            f.flush()
            os.fsync(f.fileno())
    else:
        v003.write_png(p, a)
        _fsync(p)


def commit_tile(root, ledger, key, L, face, tj, ti, coded, rec, check=None):
    """Stage, journal, move in, ledger, clean (the module's doc, TILES ON DISK). Returns ({kind: sha}, {kind: size}, the
    ledger line's offset)."""
    root = Path(root)
    jid = f"{L}_{face}_{tj}_{ti}-{os.getpid()}-{secrets.token_hex(4)}"
    sd = root / "stage" / key[:16] / jid
    sd.mkdir(parents=True)
    new, size = {}, {}
    for kind in FILE_ORDER:
        p = sd / f"new.{kind}"                                # the extension kept: PIL picks the format by it
        write_staged(p, kind, coded[kind])
        new[kind] = sha256(p)
        size[kind] = p.stat().st_size
    finals = {kind: root / v003.tile_name(L, face, tj, ti, kind) for kind in FILE_ORDER}
    had = {kind: finals[kind].exists() for kind in FILE_ORDER}
    j = dict(jid=jid, tile=name7(face, ti, tj, L), level=L, face=face, tj=tj, ti=ti, generation=key,
             stage=sd.relative_to(root).as_posix(), new=new, had=had, t=utc())
    def replaced(n):
        if REPLACE_HOOK is not None:
            REPLACE_HOOK(n, j)

    def committed():
        return ledger.append(dict(rec, tile=j["tile"], level=L, face=face, tj=tj, ti=ti, files=new,
                                  bytes=int(sum(size.values())), generation=key, journal=jid))

    off = bake_containment.replace_group(
        FILE_ORDER, sd, finals, had, lambda: atomic_write_json(root / "journal" / f"{jid}.json", j),
        committed, lambda: finish(root, j), check or (lambda: None), replaced,
    )
    return new, size, off


def finish(root, j):
    sd = Path(root) / j["stage"]
    for kind in FILE_ORDER:
        (sd / f"old.{kind}").unlink(missing_ok=True)
        (sd / f"new.{kind}").unlink(missing_ok=True)
    with contextlib.suppress(OSError):
        sd.rmdir()
    (Path(root) / "journal" / f"{j['jid']}.json").unlink(missing_ok=True)


def validate_journal(root, file, record):
    key, jid = record["generation"], record["jid"]
    level, face, tj, ti = (record[k] for k in ("level", "face", "tj", "ti"))
    if (not isinstance(key, str) or re.fullmatch(r"[0-9a-f]{64}", key) is None
            or not all(type(x) is int for x in (level, face, tj, ti))
            or not 0 <= level <= L7 or not 0 <= face < 6
            or not (0 <= tj < 2**level and 0 <= ti < 2**level)
            or not isinstance(jid, str)
            or re.fullmatch(rf"{level}_{face}_{tj}_{ti}-[0-9]+-[0-9a-f]{{8}}", jid) is None
            or file.name != f"{jid}.json" or record["stage"] != f"stage/{key[:16]}/{jid}"
            or record["tile"] != name7(face, ti, tj, level)
            or set(record["new"]) != set(FILE_ORDER) or set(record["had"]) != set(FILE_ORDER)):
        refuse(f"invalid private recovery journal: {file.name}")
    stage = root / record["stage"]
    if os.path.lexists(stage):
        bake_preflight.checked_path(stage, directory=True)
    for kind in FILE_ORDER:
        if (type(record["had"][kind]) is not bool or not isinstance(record["new"][kind], str)
                or re.fullmatch(r"[0-9a-f]{64}", record["new"][kind]) is None):
            refuse(f"invalid recovery channel pin: {kind}")
        for path in (stage / f"new.{kind}", stage / f"old.{kind}",
                     root / v003.tile_name(level, face, tj, ti, kind)):
            if os.path.lexists(path):
                bake_preflight.checked_path(path)


def rollback(root, j):
    """Puts back what a commit that never reached the ledger moved: old files restored, new ones removed."""
    root = Path(root)
    sd = root / j["stage"]
    restored, removed = [], []
    for kind in reversed(FILE_ORDER):
        final = root / v003.tile_name(j["level"], j["face"], j["tj"], j["ti"], kind)
        old = sd / f"old.{kind}"
        if old.exists():
            os.replace(old, final)
            restored.append(kind)
        elif not j["had"][kind] and final.exists() and sha256(final) == j["new"][kind]:
            final.unlink()
            removed.append(kind)
    finish(root, j)
    return restored, removed


def recover(root, ledger, check=lambda: None):
    """Every journal left by a killed writer: finished if its line is in the ledger, else rolled back; stages with no
    journal removed. Runs under the root's lock, before anything else writes."""
    root = Path(root)
    jd = root / "journal"
    pend = {}
    if jd.exists():
        bake_preflight.checked_path(jd, directory=True)
        for p in jd.glob(".*.part"):
            check()
            bake_preflight.checked_path(p)
            p.unlink()
        for p in sorted(jd.glob("*.json")):
            check()
            bake_preflight.checked_path(p)
            j = read_json(p, JOURNAL_MAX, f"journal {p.name}")
            validate_journal(root, p, j)
            pend[j["jid"]] = j
    out = dict(forward=[], rolledBack=[])
    if pend:
        done = {r["journal"]: r for _, r in ledger.records() if r is not None and r.get("journal") in pend}
        for jid, j in pend.items():
            check()
            if jid in done:
                seal = done[jid]
                if (seal.get("generation") != j["generation"] or seal.get("tile") != j["tile"]
                        or seal.get("files") != j["new"] or not is_done(root, seal, j["generation"])):
                    refuse(f"private recovered seal differs from journal or tile bytes: {jid}")
                finish(root, j)
                out["forward"].append(j["tile"])
                ledger.append(dict(event="recovered", t=utc(), tile=j["tile"], jid=jid))
            else:
                bake_preflight.checked_path(root / j["stage"], directory=True)
                restored, removed = rollback(root, j)
                out["rolledBack"].append(j["tile"])
                ledger.append(dict(event="rollback", t=utc(), tile=j["tile"], jid=jid, restored=restored, removed=removed))
                log(f"rolled back {j['tile']}: restored {restored}, removed {removed}")
    st = root / "stage"
    if st.exists():
        bake_preflight.checked_path(st, directory=True)
        for d in st.glob("*/*"):
            if d.is_dir() and d.name not in pend:
                check()
                bake_preflight.checked_path(d, directory=True)
                shutil.rmtree(d)
    return out


def require_no_pending(out):
    for directory, pattern in (("journal", "*"), ("stage", "*/*")):
        if next((Path(out) / directory).glob(pattern), None) is not None:
            refuse(f"{out}: interrupted private writes require explicit recovery")


# ------------------------------------------------------------------------------------------- the generation
def _excluded():
    return [Path(p).resolve() for p in {sys.base_prefix, sys.prefix, sys.exec_prefix, sys.base_exec_prefix}]


def _under(p, root):
    try:
        p.relative_to(root)
        return True
    except ValueError:
        return False


def code_key(p):
    return "world:" + p.relative_to(CODE_ROOT).as_posix() if _under(p, CODE_ROOT) else "abs:" + str(p)


def module_files():
    """{key: path} of every module this process has loaded that is not Python's own or an installed package's."""
    ex, out = _excluded(), {}
    for m in list(sys.modules.values()):
        f = getattr(m, "__file__", None)
        if not f:
            continue
        p = Path(f).resolve()
        if not any(_under(p, e) for e in ex):
            out[code_key(p)] = p
    return out


def packages():
    """{name: version} of the installed packages (site-packages) this process has loaded."""
    out = {}
    for name, m in list(sys.modules.items()):
        f = getattr(m, "__file__", None)
        if "." in name or not f or "site-packages" not in Path(f).parts:
            continue
        out[name] = str(getattr(m, "__version__", "?"))
    return out


def stat_manifest(d):
    """Every file under d by path, size and time, hashed (streamed): an input too large to hash at every start."""
    h, n = hashlib.sha256(), 0
    for dp, dns, fns in os.walk(d):
        dns.sort()
        for fn in sorted(fns):
            p = Path(dp) / fn
            st = p.stat()
            h.update(f"{p.relative_to(d).as_posix()}\t{st.st_size}\t{st.st_mtime_ns}\n".encode())
            n += 1
    return dict(files=n, sha256=h.hexdigest())


def generation_key(cl):
    core = dict(modules=cl["modules"], packages=cl["packages"], python=cl["python"], manifests=cl["manifests"],
                inputs={k: v["sha256"] for k, v in cl["inputs"].items()}, settings=cl["settings"])
    return hashlib.sha256(json.dumps(core, sort_keys=True).encode()).hexdigest()


def closure_drift(cl, seen):
    """What this process has loaded that the closure does not pin, or pins with other bytes or another version."""
    bad = []
    for k, p in module_files().items():
        if k in seen:
            continue
        want = cl["modules"].get(k)
        if want is None:
            bad.append(f"{k}: not in the generation's closure")
        elif sha256(p) != want:
            bad.append(f"{k}: other bytes than the generation's")
        seen.add(k)
    for name, v in packages().items():
        if cl["packages"].get(name) != v:
            bad.append(f"package {name} {v}: the generation has {cl['packages'].get(name)}")
    return bad


def inputs_drift(cl):
    bad = []
    for p, v in cl["inputs"].items():
        try:
            st = os.stat(p)
        except OSError:
            bad.append(f"{p}: gone")
            continue
        if st.st_size != v["size"] or st.st_mtime_ns != v["mtime"]:
            bad.append(f"{p}: size or time changed")
    return bad


def closure_diff(a, b, n=8):
    out = []
    for part in ("modules", "packages", "manifests", "settings", "python"):
        x, y = a.get(part, {}), b.get(part, {})
        for k in sorted(set(x) | set(y)):
            if x.get(k) != y.get(k):
                out.append(f"{part}: {k}")
    for k in sorted(set(a.get("inputs", {})) | set(b.get("inputs", {}))):
        if (a["inputs"].get(k) or {}).get("sha256") != (b["inputs"].get(k) or {}).get("sha256"):
            out.append(f"inputs: {k}")
    return out[:n]


def read_meta(out):
    p = Path(out) / "bake.json"
    return read_json(p, META_MAX, "bake.json") if p.exists() else None


def ensure_generation(out, work, cl, key, mode):
    """bake.json and work.json for a new generation, or the same generation continued; else Refused. mode: 'new' (a
    run or a sample without --resume), 'resume', 'continue' (prep-region, coarsen)."""
    meta, wj = read_meta(out), Path(work) / "work.json"
    if meta is None:
        if mode == "resume":
            refuse(f"--resume: {out} holds no generation to resume")
        if wj.exists():
            refuse(f"{work} already serves another out root (work.json): use a new work root")
        if (Path(out) / "ledger.jsonl").exists() or (Path(out) / "tiles").exists():
            refuse(f"{out} holds tiles without a generation (the old driver's): use a new root")
        meta = dict(what="map v003's global bake (bake_v003.py): the generation every tile here is made in",
                    generation=key, closure=cl, work=str(work), created=utc(), regionPatch=None)
        atomic_write_json(Path(out) / "bake.json", meta)
        atomic_write_json(wj, dict(generation=key, out=str(out), created=utc()))
        return meta
    if "generation" not in meta:
        refuse(f"{out} was made by the old driver (no generation key): use a new root")
    if mode == "new":
        refuse(f"{out} already holds generation {meta['generation'][:16]}: --resume to continue it, or a new root")
    if meta["generation"] != key:
        refuse(f"the code or inputs changed: generation {key[:16]} is not the root's {meta['generation'][:16]} "
               f"({closure_diff(meta.get('closure', {}), cl)}); a different key needs a new root")
    if Path(meta["work"]) != Path(work):
        refuse(f"{out} belongs with work root {meta['work']}, not {work}")
    w = read_json(wj, META_MAX, "work.json") if wj.exists() else None
    if w is None or w.get("generation") != key or Path(w.get("out", "")) != Path(out):
        refuse(f"{work}'s work.json does not name {out} and generation {key[:16]}")
    return meta


# ------------------------------------------------------------------------------------------- region v002's patch
def region_dir(work):
    return Path(work) / "region"


def load_box(work, key):
    p = region_dir(work) / "box.json"
    if not p.exists():
        return None
    b = read_json(p, META_MAX, "box.json")
    return b if b.get("generation") == key else None


def meets_box(face, ti, tj, box, halo=HALO):
    """Whether a tile's haloed grid meets the set-in box (face 0, [i_lo, i_hi) x [j_lo, j_hi))."""
    if box is None or face != box["face"]:
        return False
    i_lo, i_hi, j_lo, j_hi = box["box"]
    a0, a1 = ti * TILE - halo, (ti + 1) * TILE + halo
    b0, b1 = tj * TILE - halo, (tj + 1) * TILE + halo
    return a0 < i_hi and a1 > i_lo and b0 < j_hi and b1 > j_lo


def patch_state(work, key):
    """patch.json if it is this generation's and patch.npz has its SHA-256, else None."""
    p, npz = region_dir(work) / "patch.json", region_dir(work) / "patch.npz"
    if not p.exists() or not npz.exists():
        return None
    m = read_json(p, META_MAX, "patch.json")
    if m.get("generation") != key or sha256(npz) != m.get("sha256"):
        return None
    return m


def prep_region(work, key, check, box_only=False):
    """box.json (the set-in box and its tiles) and, unless box_only, patch.npz/.json: the box's tiles generated, the
    region's box means, publish_v003.region_patch on them. Both name the generation."""
    import publish_v003 as P
    rd = region_dir(work)
    check()
    rd.mkdir(parents=True, exist_ok=True)
    recipe = P.load_recipe()
    rb = P.RegionBox()
    box = P.region_bbox(rb, recipe)
    tiles = P.box_tiles(*box, face=P.BLOCK["face"])
    bj = dict(face=P.BLOCK["face"], box=[int(v) for v in box], tiles=[list(t) for t in tiles], generation=key,
              what="region v002's set-in box on face 0 (publish_v003.region_bbox: the region, 3 km and two cells round "
                   "it), i and j half-open, and the level-7 tiles whose cores meet it")
    atomic_write_json(rd / "box.json", bj)
    log(f"set-in box: face 0, i {box[0]}..{box[1]}, j {box[2]}..{box[3]}, tiles {tiles}")
    if box_only:
        return bj
    t = time.time()
    P.stage_generate(rd, recipe, only=tiles)
    r = P.stage_region(rd, recipe)
    patch = P.region_patch(rd, recipe, tiles=tiles)
    tmp = rd / ".patch.part.npz"
    np.savez(tmp, i0=patch["i0"], j0=patch["j0"], pub=patch["pub"], source=patch["source"], inside=patch["inside"], bed=patch["bed"])
    check()
    os.replace(tmp, rd / "patch.npz")
    m = dict(what="region v002 set in on the box (publish_v003.region_patch), taken by position by every tile meeting it",
             generation=key, sha256=sha256(rd / "patch.npz"), box=bj["box"], tiles=bj["tiles"], region=r,
             report=patch["report"], seconds=round(time.time() - t, 1), peakMB=peak_mb(), written=utc())
    atomic_write_json(rd / "patch.json", m)
    log(f"patch written: {m['seconds']} s, edge step after {patch['report']['heightStepM']['after']}")
    return m


# ------------------------------------------------------------------------------------------- one tile
def peak_mb():
    try:
        return round(jobcap.own_commit()[1] / MiB)
    except jobcap.JobError:
        return None


def heights_index(d):
    """P0b blocks under d: (face, i0, j0, n, folder, height sha) from each */block.json."""
    out = []
    for bj in sorted(Path(d).glob("*/block.json")):
        m = read_json(bj, META_MAX, str(bj))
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


class Maker:
    """A worker's makings: landform, the map, the recipe, the planet-wide inputs, the patch (loaded when a tile first
    needs it), the heights folder. imports() and inputs() are what the probe pins."""
    REGION = True

    @staticmethod
    def imports():
        return ["landform", "publish_v003", "dunes"]

    @staticmethod
    def inputs(heights=None):
        """(files hashed by content, folders pinned by a manifest of sizes and times)."""
        import landform
        import publish_v003 as P
        d = Path(P.MAPDIR)
        if not d.is_absolute() and not d.exists():           # as landform.Map resolves it (children run in HERE)
            d = landform.MASTER / d
        fp = d.parent.parent / "work" / "r4096h" / "flow.npy"
        if not fp.exists():
            fp = landform.MASTER / "planet" / "work" / "r4096h" / "flow.npy"
        files = [d / "planet" / "height.npy", d / "planet" / "masks.npy", d / "meta.json", fp]
        files += [P.R4096 / f"{k}.npy" for k in ("wind1_east", "wind1_north", "wind2_east", "wind2_north", "sand")]
        files += [P.RECIPE, CODE_ROOT / "recipes" / "tatooine" / "dunes.json", P.PHYSICS_DIR / "tile_physics.py"]
        if heights:
            files += sorted(Path(heights).glob("*/block.json")) + sorted(Path(heights).glob("*/block.npz"))
        return files, [P.REGION]

    def __init__(self, work, key, meta, heights=None):
        self.work, self.key, self.meta, self.heights = Path(work), key, meta, heights
        self.box = load_box(work, key)
        self.patch, self.patch_sha = None, None
        self.hindex = heights_index(heights) if heights else None
        import landform
        import publish_v003 as P
        if Path(P.MASTER) != MASTER or Path(landform.MASTER) != MASTER:
            raise ValueError(f"publish_v003 or landform reads {P.MASTER} / {landform.MASTER}, not {MASTER}")
        landform.QUIET["on"] = True
        landform.TILE_CACHE["L1"] = L1_CACHE
        self.L, self.P = landform, P
        self.recipe = P.load_recipe()
        self.mp = landform.Map(P.MAPDIR)
        self.I = P.Inputs(self.recipe)

    def get_patch(self):
        if self.patch is None:
            want = (self.meta.get("regionPatch") or {}).get("sha256")
            m = patch_state(self.work, self.key)
            if m is None or want is None or m["sha256"] != want:
                raise ValueError("the region patch is missing, of another generation or not the one bake.json records")
            z = np.load(region_dir(self.work) / "patch.npz")
            self.patch = dict(i0=int(z["i0"]), j0=int(z["j0"]), pub=z["pub"], source=z["source"], inside=z["inside"], bed=z["bed"])
            self.patch_sha = m["sha256"]
        return self.patch

    def make(self, face, ti, tj):
        """(kind -> encoded array, record fields) of one level-7 tile."""
        extra = {}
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


def coarsen_tile(raw):
    """A level-L tile from its four children's raw tiles (publish_v003.coarsen)."""
    import publish_v003 as P
    return P.coarsen(raw)


# ------------------------------------------------------------------------------------------- children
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


def child_env():
    env = {k: v for k, v in os.environ.items() if not k.upper().startswith(("TAT_", "BAKE_", "PYTHON"))}
    env.update(WORKER_ENV)
    return env


def child_argv(role, t, extra=()):
    rdir = Path(t["work"]) / "runs" / t["run"]
    return [sys.executable, "-I", "-S", "-B", "-u", str(CHILD_SCRIPT), role,
            "--nonce", t["nonce"], "--epoch", t["epoch"], "--ticket", str(rdir / "ticket.json"), *extra]


def tail(p, n=LOG_TAIL):
    try:
        with open(p, "rb") as f:
            f.seek(0, 2)
            f.seek(max(f.tell() - n, 0))
            return f.read(n).decode("utf-8", "replace")
    except OSError:
        return ""


def child_lost(t, watch):
    try:
        verify_outer(t)
    except jobcap.JobError as exc:
        return f"enclosing Job failed verification: {exc}"
    r, _ = state_lost(t["epoch"], t["cap"])
    return r or watch.lost()


def verify_outer(t):
    limit = jobcap.verify_enclosing(t["outerJob"], t["cap"], t["outerPid"])
    if limit != t["outerLimit"]:
        raise jobcap.JobError("enclosing Job cap changed after admission")


def admit_child(a, role, inventory):
    """A child runs only with its warden's ticket (nonce and epoch), inside the ticket's job, on a state that still
    admits the epoch."""
    if not a.nonce or not a.ticket or not a.epoch:
        refuse(f"{role} runs only inside a supervisor's job (--nonce, --ticket, --epoch); the commands to run are "
               "run, plan, prep-region, coarsen, verify and snapshot")
    tp = Path(a.ticket)
    bake_preflight.checked_path(tp)
    if tp.name != "ticket.json" or tp.parent.parent.name != "runs":
        refuse(f"{tp} is not a run's ticket")
    work = approved(tp.parent.parent.parent, WORK_PARENT, "the ticket's work root")
    t = read_json(tp, TICKET_MAX, "ticket")
    if not hmac.compare_digest(str(t.get("nonce", "")), str(a.nonce)):
        refuse("the nonce is not the ticket's")
    if t.get("epoch") != a.epoch:
        refuse(f"--epoch {a.epoch} is not the ticket's {t.get('epoch')}")
    if Path(t.get("work", "")) != work:
        refuse("the ticket names another work root")
    approved(t["out"], MAP_PARENT, "the ticket's out root")
    if not jobcap.member_of(t.get("job")):
        refuse(f"{role} is not inside the supervisor's job {t.get('job')}")
    release = t.get("release")
    if not isinstance(release, dict) or release.get("pins") != list(inventory.pins):
        refuse("the ticket has no release for the current closure")
    offset, length = release.get("offset"), release.get("length")
    digest = release.get("sha256")
    if (type(offset) is not int or type(length) is not int or not 0 <= offset < NEWS_MAX
            or not 0 < length <= NEWS_LINE_MAX or offset + length > NEWS_MAX
            or not isinstance(digest, str) or re.fullmatch(r"[0-9a-f]{64}", digest) is None):
        refuse("the ticket's release record is malformed")
    if (type(t.get("cap")) is not int or not 0 < t["cap"] <= lane_guard.POLICY["per_lane_GiB"] * GiB
            or type(t.get("jobLimit")) is not int or not 0 < t["jobLimit"] < t["cap"]
            or type(t.get("hardDeadline")) not in (int, float) or not math.isfinite(t["hardDeadline"])
            or not time.monotonic() < t["hardDeadline"] <= time.monotonic() + DEADLINE_MAX_MIN * 60):
        refuse("the ticket's cap or deadline is invalid")
    try:
        if role == "supervise":
            if t.get("wardenPid") != os.getppid():
                refuse("the supervisor's actual parent is not its ticketed warden")
            actual_limit = jobcap.verify_current(t["job"], t["jobLimit"])
        else:
            actual_limit = jobcap.verify_enclosing(t["job"], t["jobLimit"], os.getppid())
    except jobcap.JobError as exc:
        refuse(f"the child Job failed verification: {exc}")
    if actual_limit != t["jobLimit"]:
        refuse("the child Job's cap differs from its ticket")
    watch = NewsWatch(t["epoch"], release, offset + length)
    r = child_lost(t, watch)
    if r:
        refuse(r)
    return t, watch


def production_inventory(epoch):
    if not (sys.flags.isolated and sys.flags.no_site and sys.flags.dont_write_bytecode):
        refuse("production requires the exact isolated interpreter flags -I -S -B")
    if any(k.upper().startswith(("TAT_", "BAKE_")) for k in os.environ):
        refuse("production paths cannot be set through environment overrides")
    if not epoch or not EPOCH.fullmatch(epoch):
        refuse("an explicit valid release epoch is required")
    roots_ = dict(checkout=HERE.parents[3], python=Path(sys.base_prefix), assets=MASTER)
    families = {"runtime", "native", "code", "map", "flow", "wind", "recipe", "region"}
    inventory = bake_preflight.read_manifest(APPROVED_CLOSURE, epoch, "planet-v003-production", roots_, families)
    inventory.require_files([Path(sys.executable), Path(__file__).absolute(), *(
        HERE / f"{name}.py" for name in ("jobcap", "bake_lane_guard", "bake_containment", "bake_preflight"))])
    return inventory


def authority_check(t, watch):
    reason = child_lost(t, watch) or headroom_lost()
    if reason:
        raise Stop(reason)
    if time.monotonic() >= t["hardDeadline"]:
        raise TimeoutError("the supervised deadline passed")


def prepublish(t, watch):
    authority_check(t, watch)
    roots(t["out"], t["work"])
    approved_inventory.unchanged(lambda: authority_check(t, watch))
    authority_check(t, watch)


def require_science_inputs(t):
    import publish_v003 as publisher

    heights = t["args"].get("heights_from")
    if heights:
        heights = Path(heights)
        bake_preflight.checked_path(heights, directory=True)
    files, dirs = Maker.inputs(heights)
    approved_inventory.require_files(Path(p).absolute() for p in files)
    for root in dirs:
        meta = Path(root) / "meta.json"
        approved_inventory.require_files([meta])
        tiles = read_json(meta, META_MAX, "region input")["tiles"]
        nx, nz = tiles["nx"], tiles["nz"]
        if type(nx) is not int or type(nz) is not int or not 0 < nx * nz <= 256 or min(nx, nz) < 1:
            refuse("region source tile extent is invalid")
        approved_inventory.require_files(
            Path(root) / "tiles" / f"t_{i}_{j}" / f"{field}.npy"
            for i in range(nx) for j in range(nz) for field in ("height", "bed", *publisher.GROUND)
        )


class Guard(threading.Thread):
    """The supervisor's own poll of the state and NEWS (every POLL_S); check() raises Stop once it is lost."""

    def __init__(self, t):
        super().__init__(daemon=True)
        self.t, self.reason = t, None
        self.watch = NewsWatch(t["epoch"], t["release"], t["newsPos"])
        self.mine = NewsWatch(t["epoch"], t["release"], t["newsPos"])

    def run(self):
        while self.reason is None:
            try:
                self.reason = child_lost(self.t, self.watch)
            except Exception as exc:
                self.reason = f"authority monitor failed: {exc}"
            time.sleep(POLL_S)

    def check(self):
        if self.reason:
            raise Stop(self.reason)

    def before_child(self):
        """The admission again, now: state, NEWS, the host's headroom for what the job may still grow to."""
        self.check()
        prepublish(self.t, self.mine)


def spawn_child(t, G, role, logname, extra=()):
    rdir = Path(t["work"]) / "runs" / t["run"]
    (rdir / "logs").mkdir(parents=True, exist_ok=True)
    lf = open(rdir / "logs" / f"{logname}.log", "wb")
    try:
        argv, env = child_argv(role, t, extra), child_env()
        G.before_child()
        p = subprocess.Popen(argv, stdin=subprocess.DEVNULL, stdout=lf, stderr=subprocess.STDOUT,
                             env=env, cwd=str(HERE))
    except BaseException:
        lf.close()
        raise
    return p, lf


def wait_child(p, lf, G):
    try:
        while True:
            rc = p.poll()
            if rc is not None:
                return rc
            G.check()
            time.sleep(0.2)
    finally:
        lf.close()


# ------------------------------------------------------------------------------------------- the probe and the worker
def probe_role(t, a, watch):
    heights = t["args"].get("heights_from")
    for m in COMMON_IMPORTS + list(Maker.imports()):
        importlib.import_module(m)
    files, dirs = Maker.inputs(heights)
    inputs = {}
    for p in files:
        r = child_lost(t, watch)
        if r:
            log(f"probe stopped: {r}")
            return EXIT_STOPPED
        p = Path(p).resolve()
        st = p.stat()
        inputs[str(p)] = dict(sha256=sha256(p), size=st.st_size, mtime=st.st_mtime_ns)
    manifests = {str(Path(d).resolve()): stat_manifest(d) for d in dirs}
    cl = dict(modules={k: sha256(p) for k, p in sorted(module_files().items())}, packages=packages(),
              python=dict(version=sys.version, implementation=sys.implementation.name), inputs=inputs,
              manifests=manifests, settings=dict(halo=HALO, l1Cache=L1_CACHE, heightsFrom=heights,
                                                 maker=f"{Maker.__module__}.{Maker.__qualname__}"))
    atomic_write_json(Path(t["work"]) / "runs" / t["run"] / "closure.json", cl)
    log(f"closure: {len(cl['modules'])} modules, {len(inputs)} inputs, {len(manifests)} manifests")
    return EXIT_OK


def run_closure(t):
    return read_json(Path(t["work"]) / "runs" / t["run"] / "closure.json", CLOSURE_MAX, "closure.json")


def worker_role(t, a, watch):
    def before_commit():
        prepublish(t, watch)

    out, work = Path(t["out"]), Path(t["work"])
    key = a.generation
    ledger = Ledger(out)
    base = dict(run=t["run"], wid=a.wid, pid=os.getpid())
    tiles = [parse_name(s)[1:] for s in (a.tiles or "").split(",") if s.strip()]
    meta = read_meta(out) if out.exists() else None
    if meta is None or meta.get("generation") != key:
        log(f"worker: {out} holds no generation {key}")
        return EXIT_PIN
    cl = run_closure(t)
    if generation_key(cl) != key:
        ledger.append(dict(event="fail", t=utc(), error="the run's closure is not --generation's", **base))
        return EXIT_PIN
    t0 = time.time()
    try:
        mk = Maker(work, key, meta, t["args"].get("heights_from"))
    except MemoryError:
        ledger.append(dict(event="fail", t=utc(), error="MemoryError at start", peakMB=peak_mb(), **base))
        return EXIT_MEMORY
    seen = set()
    bad = closure_drift(cl, seen) + inputs_drift(cl)
    if bad:
        ledger.append(dict(event="fail", t=utc(), error=f"closure: {bad[:5]}", **base))
        return EXIT_PIN
    ledger.append(dict(event="worker", phase="start", t=utc(), tiles=[name7(*x) for x in tiles],
                       startupS=round(time.time() - t0, 2), peakMB=peak_mb(), workers=t["args"].get("workers"), **base))
    for k, (face, ti, tj) in enumerate(tiles):
        name = name7(face, ti, tj)
        r = child_lost(t, watch)
        if r:
            ledger.append(dict(event="stopped", t=utc(), tile=name, reason=r, **base))
            log(f"{name}: not begun, {r}")
            return EXIT_STOPPED
        bad = inputs_drift(cl)
        if bad:
            ledger.append(dict(event="fail", t=utc(), tile=name, error=f"inputs: {bad[:5]}", **base))
            return EXIT_PIN
        ledger.append(dict(event="start", t=utc(), tile=name, **base))
        ts, cs = time.time(), time.process_time()
        try:
            coded, extra = mk.make(face, ti, tj)
            commit_tile(out, ledger, key, L7, face, tj, ti, coded,
                        dict(event="tile", t=utc(), seconds=round(time.time() - ts, 2),
                             cpuS=round(time.process_time() - cs, 2), peakMB=peak_mb(), inBatch=k,
                             workers=t["args"].get("workers"), **extra, **base), check=before_commit)
            del coded
        except Stop as exc:
            ledger.append(dict(event="stopped", t=utc(), tile=name, reason=str(exc), **base))
            return EXIT_STOPPED
        except MemoryError as e:
            ledger.append(dict(event="fail", t=utc(), tile=name, error=f"MemoryError {e}"[:300], peakMB=peak_mb(), **base))
            log(f"{name}: MemoryError; the worker stops, nothing is retried")
            return EXIT_MEMORY
        except KeyboardInterrupt:
            ledger.append(dict(event="fail", t=utc(), tile=name, error="interrupted", **base))
            return EXIT_INTERRUPTED
        except Exception as e:  # noqa: BLE001
            ledger.append(dict(event="fail", t=utc(), tile=name, error=repr(e)[:300], trace=traceback.format_exc()[-1200:],
                               peakMB=peak_mb(), **base))
            log(f"{name}: failed: {e!r}")
            return EXIT_FAILED
        log(f"{name}: {time.time() - ts:.1f} s, peak {peak_mb()} MB")
        bad = closure_drift(cl, seen)
        if bad:
            ledger.append(dict(event="fail", t=utc(), tile=name, error=f"closure after the tile: {bad[:5]}", **base))
            return EXIT_PIN
    ledger.append(dict(event="worker", phase="end", t=utc(), made=len(tiles), seconds=round(time.time() - t0, 2),
                       peakMB=peak_mb(), **base))
    return EXIT_OK


def prep_role(t, a, watch):
    meta = read_meta(t["out"])
    cl = run_closure(t)
    if meta is None or meta.get("generation") != a.generation or generation_key(cl) != a.generation:
        return EXIT_PIN
    for m in COMMON_IMPORTS + list(Maker.imports()):         # what it will use, loaded and checked before it writes
        importlib.import_module(m)
    bad = closure_drift(cl, set())
    if bad:
        log(f"prep-region: closure {bad[:5]}")
        return EXIT_PIN
    r = child_lost(t, watch)
    if r:
        log(f"prep-region not begun: {r}")
        return EXIT_STOPPED
    prep_region(t["work"], a.generation, lambda: prepublish(t, watch), box_only=a.box_only)
    bad = closure_drift(cl, set())
    if bad:
        (region_dir(t["work"]) / "patch.json").unlink(missing_ok=True)
        log(f"prep-region: closure after the patch {bad[:5]}; the patch is not kept")
        return EXIT_PIN
    return EXIT_OK


def coarsen_role(t, a, watch):
    out = Path(t["out"])
    ledger = Ledger(out)
    meta = read_meta(out)
    cl = run_closure(t)
    if meta is None or meta.get("generation") != a.generation or generation_key(cl) != a.generation:
        return EXIT_PIN
    import publish_v003  # noqa: F401
    bad = closure_drift(cl, set())
    if bad:
        ledger.append(dict(event="fail", t=utc(), what="coarsen", error=f"closure: {bad[:5]}"))
        return EXIT_PIN
    try:
        res = coarsen_pass(out, a.generation, ledger, lambda: child_lost(t, watch),
                           check=lambda: prepublish(t, watch))
    except Stop as e:
        ledger.append(dict(event="stopped", t=utc(), what="coarsen", reason=str(e)))
        return EXIT_STOPPED
    except MemoryError as e:
        ledger.append(dict(event="fail", t=utc(), what="coarsen", error=f"MemoryError {e}"[:300], peakMB=peak_mb()))
        return EXIT_MEMORY
    except Exception as e:  # noqa: BLE001
        ledger.append(dict(event="fail", t=utc(), what="coarsen", error=repr(e)[:300], trace=traceback.format_exc()[-1200:]))
        log(f"coarsen failed: {e!r}")
        return EXIT_FAILED
    log(f"coarsen: made {len(res['made'])}, up to date {res['kept']}")
    return EXIT_OK


def verify_role(t, a, watch):
    v = t["args"]
    require_no_pending(t["out"])
    rep = verify(t["out"], v.get("chunk") or 4, v.get("face"), v.get("ti"), v.get("tj"), t["work"],
                 check=lambda: prepublish(t, watch))
    print(json.dumps(dict(passes=rep["passes"], fails=rep["fails"][:20], setInEdge=rep["setInEdge"][:10], tiles=rep["tiles"],
                          levels=rep["levels"], joinPairs=rep["joinPairs"], height=rep["joinWorst"].get("height")), indent=1))
    return EXIT_OK if rep["passes"] else EXIT_FAILED


# ------------------------------------------------------------------------------------------- the supervisor
def probe(t, G):
    p, lf = spawn_child(t, G, "probe", "probe")
    rc = wait_child(p, lf, G)
    if rc != 0:
        raise RuntimeError(f"the probe exited {rc}: {tail(Path(t['work']) / 'runs' / t['run'] / 'logs' / 'probe.log', 2000)}")
    cl = run_closure(t)
    key = generation_key(cl)
    if closure_drift(cl, set()):                               # the supervisor's own code is in the closure too
        raise Refused(f"the supervisor's own modules are not the probe's: {closure_drift(cl, set())[:5]}")
    return key, cl


def select_tiles(a):
    if a.get("tiles"):
        return [parse_name(s)[1:] for s in a["tiles"].split(",") if s.strip()]
    if a.get("face") is None:
        refuse("run needs --face (with --ti, --tj) or --tiles")
    return [(a["face"], ti, tj) for tj in parse_range(a.get("tj")) for ti in parse_range(a.get("ti"))]


def last_fail(ledger, start, wid):
    why = None
    for _, r in ledger.records(start):
        if r is not None and r.get("wid") == wid and r.get("event") in ("fail", "stopped"):
            why = f"{r.get('tile')}: {r.get('error') or r.get('reason')}"
    return why


def ensure_region(t, G, out, work, key, meta, todo):
    box = load_box(work, key)
    if box is None and any(f == 0 for f, _, _ in todo):
        p, lf = spawn_child(t, G, "prep-region", "region-box", ["--generation", key, "--box-only"])
        rc = wait_child(p, lf, G)
        box = load_box(work, key)
        if rc != 0 or box is None:
            raise RuntimeError(f"prep-region --box-only exited {rc}")
    if not any(meets_box(f, ti, tj, box) for f, ti, tj in todo):
        return meta
    return make_patch(t, G, out, work, key, meta)


def make_patch(t, G, out, work, key, meta):
    st = patch_state(work, key)
    rec = meta.get("regionPatch")
    if st is not None and rec is not None:
        if st["sha256"] != rec["sha256"]:
            refuse("region patch differs from the one this generation recorded: a new root")
        return meta
    if st is None and rec is not None:
        refuse("the generation's region patch is gone or changed: a new root")
    if st is None:
        log("region v002's patch: prep-region")
        p, lf = spawn_child(t, G, "prep-region", "region", ["--generation", key])
        rc = wait_child(p, lf, G)
        st = patch_state(work, key)
        if rc != 0 or st is None:
            raise RuntimeError(f"prep-region exited {rc}; no tile made")
    meta["regionPatch"] = dict(sha256=st["sha256"], recorded=utc())
    G.before_child()
    atomic_write_json(Path(out) / "bake.json", meta)
    return meta


def dispatch(t, G, todo, key):
    """Batches to at most `workers` workers in the job; the first worker that does not finish its batch ends the run
    (nothing is tried again)."""
    a = t["args"]
    ledger = Ledger(t["out"])
    start = ledger.path.stat().st_size if ledger.path.exists() else 0
    queue = deque(batches_of(todo, a["batch"]))
    running, k, made = {}, 0, 0
    while queue or running:
        while queue and len(running) < a["workers"]:
            b = queue.popleft()
            k += 1
            wid = f"{t['run']}-{k}"
            p, lf = spawn_child(t, G, "worker", wid, ["--generation", key, "--wid", wid,
                                                      "--tiles", ",".join(f"{f}/{tj}_{ti}" for f, ti, tj in b)])
            running[wid] = (p, lf, b)
            log(f"worker {wid}: {len(b)} tiles {name7(*b[0])}..{name7(*b[-1])}")
        for wid, (p, lf, b) in list(running.items()):
            rc = p.poll()
            if rc is None:
                continue
            lf.close()
            del running[wid]
            if rc != 0:
                why = last_fail(ledger, start, wid) or tail(Path(t["work"]) / "runs" / t["run"] / "logs" / f"{wid}.log", 600)
                status = {EXIT_STOPPED: "stopped-freeze", EXIT_INTERRUPTED: "interrupted"}.get(rc, "failed")
                return dict(status=status, made=made, reason=f"worker {wid} exit {rc} ({why}); nothing is retried: "
                                                             f"the run stops and the warden drains the tree")
            made += len(b)
            log(f"worker {wid}: {len(b)} made")
        G.check()
        time.sleep(0.2)
    return dict(status="complete", made=made)


def sup_run(t, G, tiles=None, label="run"):
    a = t["args"]
    out, work = Path(t["out"]), Path(t["work"])
    ledger = Ledger(out)
    if not a.get("resume"):
        require_no_pending(out)
    key, cl = probe(t, G)
    G.before_child()
    meta = ensure_generation(out, work, cl, key, "resume" if a.get("resume") else "new")
    rec = recover(out, ledger, G.before_child) if a.get("resume") else dict(forward=[], rolledBack=[])
    tiles = tiles if tiles is not None else select_tiles(a)
    index, bad = ledger.index()
    todo, skipped, redo = [], 0, []
    for x in tiles:
        n = name7(*x)
        r = ledger.at(index.get(n))
        if is_done(out, r, key):                             # re-hashed: a resume trusts no file unseen
            skipped += 1
        else:
            if r is not None:
                redo.append(n)
            todo.append(x)
    log(f"{label} {t['run']}: {len(tiles)} tiles, {skipped} done and re-verified, {len(todo)} to make "
        f"({len(redo)} remade), generation {key[:16]}")
    res = dict(label=label, generation=key, tiles=len(tiles), skipped=skipped, remade=redo[:FAILS_KEPT], toMake=len(todo),
               recovered=rec, ledgerBadLines=bad)
    if todo and Maker.REGION:
        meta = ensure_region(t, G, out, work, key, meta, todo)
    d = dispatch(t, G, todo, key) if todo else dict(status="complete", made=0)
    res.update(d)
    if d["status"] != "complete":
        return res
    if d["made"] and not a.get("no_coarsen"):
        p, lf = spawn_child(t, G, "coarsen", "coarsen", ["--generation", key])
        rc = wait_child(p, lf, G)
        res["coarsenExit"] = rc
        if rc != 0:
            res.update(status={EXIT_STOPPED: "stopped-freeze"}.get(rc, "failed"),
                       reason=f"coarsen exited {rc}: the run fails ({last_fail_any(ledger)})")
            return res
    secs = [r["seconds"] for _, r in ledger.records() if r and r.get("event") == "tile" and r.get("run") == t["run"]]
    res["secondsPerTile"] = dict(n=len(secs), median=round(float(np.median(secs)), 2) if secs else None,
                                 max=round(float(np.max(secs)), 2) if secs else None)
    return res


def last_fail_any(ledger):
    why = None
    for _, r in ledger.records():
        if r is not None and r.get("event") == "fail":
            why = f"{r.get('tile') or r.get('what')}: {r.get('error')}"
    return why


def sup_continue(t, G, what):
    out, work = Path(t["out"]), Path(t["work"])
    require_no_pending(out)
    key, cl = probe(t, G)
    meta = ensure_generation(out, work, cl, key, "continue")
    if what == "prep-region":
        if t["args"].get("box_only"):
            p, lf = spawn_child(t, G, "prep-region", "region-box", ["--generation", key, "--box-only"])
            rc = wait_child(p, lf, G)
            return dict(status="complete" if rc == 0 else "failed", exit=rc)
        make_patch(t, G, out, work, key, meta)
        return dict(status="complete", regionPatch=read_meta(out)["regionPatch"])
    p, lf = spawn_child(t, G, "coarsen", "coarsen", ["--generation", key])
    rc = wait_child(p, lf, G)
    return dict(status="complete" if rc == 0 else ("stopped-freeze" if rc == EXIT_STOPPED else "failed"), coarsenExit=rc)


def sup_verify(t, G):
    require_no_pending(t["out"])
    if read_meta(t["out"]) is None:
        refuse(f"{t['out']} holds no generation to verify")
    p, lf = spawn_child(t, G, "verify", "verify")
    rc = wait_child(p, lf, G)
    rep = read_json(Path(t["out"]) / "verify.json", META_MAX, "verify.json") if rc in (0, 1) else {}
    return dict(status="complete" if rc == 0 else "failed", verifyExit=rc, passes=rep.get("passes"),
                fails=(rep.get("fails") or [])[:20])


def sup_plan(t, G):
    a = t["args"]
    res = {}
    if a.get("sample"):
        tiles = sample_tiles_spread(a["sample"])
        log(f"plan: a timed sample of {len(tiles)} tiles: {[name7(*x) for x in tiles]}")
        res = sup_run(t, G, tiles=tiles, label="plan-sample")
        if res["status"] != "complete":
            return res
    p = estimate(t["out"], a.get("workers") or 3, a["batch"], (t["jobLimit"] // MiB))
    atomic_write_json(Path(t["out"]) / "plan.json", p)
    res.update(status="complete", plan=dict(wallHours=p["wallHours"], workerHours=p["workerHours"], diskGB=p["diskGB"]))
    return res


def supervise_role(t, a, watch):
    G = Guard(t)
    G.start()
    rdir = Path(t["work"]) / "runs" / t["run"]
    cmd = t["command"]
    try:
        if cmd == "snapshot":
            res = sup_snapshot(t, G)
        elif cmd == "verify":
            res = sup_verify(t, G)
        elif cmd == "plan":
            res = sup_plan(t, G)
        elif cmd in ("prep-region", "coarsen"):
            res = sup_continue(t, G, cmd)
        else:
            res = sup_run(t, G)
    except Stop as e:
        res = dict(status="stopped-freeze", reason=str(e))
    except Refused as e:
        res = dict(status="refused", reason=str(e))
    except MemoryError as e:
        res = dict(status="failed", reason=f"MemoryError in the supervisor {e}")
    except KeyboardInterrupt:
        res = dict(status="interrupted", reason="the supervisor was interrupted")
    except Exception as e:  # noqa: BLE001
        res = dict(status="failed", reason=repr(e)[:600], trace=traceback.format_exc()[-2000:])
    res.setdefault("reason", None)
    atomic_write_json(rdir / "result.json", res)
    log(f"supervisor: {res['status']}" + (f": {res['reason']}" if res["reason"] else ""))
    return CODE_OF.get(res["status"], EXIT_FAILED)


# ------------------------------------------------------------------------------------------- the warden
def ward(cmd, a, inventory):
    adm = admit(a.epoch, a.cap, inventory.pins)
    outer_pid = os.getppid()
    try:
        outer_limit = jobcap.verify_enclosing(a.outer_job, adm["cap"], outer_pid)
    except jobcap.JobError as exc:
        refuse(f"enclosing Job failed verification: {exc}")
    if not (a.deadline_min and 0 < a.deadline_min <= DEADLINE_MAX_MIN):
        refuse(f"--deadline-min must be in (0, {DEADLINE_MAX_MIN}]")
    out, work = roots(a.out, a.work)
    for r in (out, work):
        if (r / "UNDRAINED").exists():
            refuse(f"{r / 'UNDRAINED'}: an earlier command could not prove its tree dead; look, then remove it by hand")
    if cmd == "verify" and a.chunk is not None and not 1 <= a.chunk <= 4:
        refuse("--chunk must be 1..4")
    t0 = time.monotonic()
    deadline = t0 + a.deadline_min * 60.0
    guard_ticket = dict(epoch=adm["epoch"], cap=adm["cap"], outerJob=a.outer_job,
                        outerPid=outer_pid, outerLimit=outer_limit, hardDeadline=deadline)
    nw = NewsWatch(adm["epoch"], adm["release"], adm["newsPos"])
    TIMELINE.clear()
    with lane_guard.lane_lease(WORK_PARENT) as lease, root_locks(out, work):
        inventory.verify(lambda: authority_check(guard_ticket, nw))
        authority_check(guard_ticket, nw)
        run = time.strftime("%Y%m%dT%H%M%SZ", time.gmtime()) + f"-{os.getpid()}-{secrets.token_hex(2)}"
        rdir = work / "runs" / run
        rdir.mkdir(parents=True)
        nonce = secrets.token_hex(16)
        args = {k: v for k, v in vars(a).items() if k not in ("nonce", "ticket", "cmd")}
        t = dict(what="a bake command's ticket: its children run only with this nonce and epoch, inside this job",
                 run=run, nonce=nonce, epoch=adm["epoch"], release=adm["release"], newsPos=adm["newsPos"],
                 job=f"Local\\tat-bake-{nonce}", command=cmd, args=args, out=str(out), work=str(work), cap=adm["cap"],
                 outerJob=a.outer_job, outerPid=outer_pid, outerLimit=outer_limit, wardenPid=os.getpid(),
                 jobLimit=adm["jobLimit"], deadlineMin=a.deadline_min, hardDeadline=deadline, created=utc())
        atomic_write_json(rdir / "ticket.json", t)
        status = dict(run=run, command=cmd, epoch=adm["epoch"], release=adm["release"]["line"], capMB=round(adm["cap"] / MiB),
                      jobLimitMB=round(adm["jobLimit"] / MiB), hostAtAdmission=adm["host"], started=utc())
        log(f"{cmd} {run}: admitted under {adm['epoch']}, cap {status['capMB']} MB (job {status['jobLimitMB']} MB)")
        job, sup, code, reason = None, None, EXIT_FAILED, None
        try:
            lease.arm(run)
            job = jobcap.Job(adm["jobLimit"], t["job"])
            lf = open(rdir / "supervisor.log", "wb")
            try:
                argv, env = child_argv("supervise", t), child_env()
                nw = NewsWatch(adm["epoch"], adm["release"], adm["newsPos"])
                def before_resume():
                    reason = child_lost(t, nw) or headroom_lost()
                    if reason:
                        raise Stop(reason)
                    if time.monotonic() >= deadline:
                        raise TimeoutError("the supervised deadline passed before resume")
                sup = bake_containment.start(job, argv, before_resume, stdout=lf, env=env, cwd=str(HERE))
            finally:
                lf.close()
            status["supervisorPid"] = sup.pid
            code, reason = watch(sup, job, adm, t, deadline)
        except Stop as e:
            code, reason = EXIT_STOPPED, str(e)
        except TimeoutError as e:
            code, reason = EXIT_DEADLINE, str(e)
        except KeyboardInterrupt:
            code, reason = EXIT_INTERRUPTED, "interrupted in the warden (Ctrl+C)"
        except jobcap.JobError as e:
            code, reason = EXIT_FAILED, f"the job: {e}"
        except BaseException as e:  # noqa: BLE001
            code, reason = EXIT_FAILED, f"the warden: {e!r}"
        finally:
            zero, left, peak = True, [], None
            if job is not None and job.h:
                zero, left, peak = bake_containment.drain(
                    job, lease, DRAIN_S, code, lambda event, name: TIMELINE.append((event, name, time.monotonic())),
                )
            res = None
            if (rdir / "result.json").exists():
                with contextlib.suppress(Refused):
                    res = read_json(rdir / "result.json", META_MAX, "result.json")
            if code == EXIT_OK and (res is None or res.get("status") != "complete"):
                code = EXIT_FAILED
                reason = "the supervisor exited 0 without a complete result"
            if code == EXIT_OK:
                try:
                    prepublish(t, nw)
                except TimeoutError as exc:
                    code, reason = EXIT_DEADLINE, str(exc)
                except Stop as exc:
                    code, reason = EXIT_STOPPED, str(exc)
                except (bake_preflight.PreflightError, OSError) as exc:
                    code, reason = EXIT_PIN, str(exc)
            if not zero:
                for r in (out, work):
                    atomic_write_json(r / "UNDRAINED", dict(run=run, job=t["job"], left=left, t=utc()))
                code, reason = EXIT_UNDRAINED, f"the tree is not proved dead after {DRAIN_S} s: {left}"
            reason = reason or (res or {}).get("reason") or (None if code == EXIT_OK else f"the supervisor ended {STATUS[code]}")
            status.update(status=STATUS[code], exit=code, reason=reason, zeroVerified=zero,
                          activeAfterDrain=len(left), peakJobMB=round(peak / MiB) if peak else None,
                          wardenCommitMB=round(jobcap.own_commit()[1] / MiB), result=res, ended=utc(),
                          seconds=round(time.monotonic() - t0, 1),
                          supervisorLogTail=tail(rdir / "supervisor.log", 1500) if code != EXIT_OK else None)
            atomic_write_json(rdir / "status.json", status)
            TIMELINE.append(("status", run, time.monotonic()))
            if (out / "bake.json").exists():                      # a root's first line is its generation's
                with contextlib.suppress(OSError):
                    Ledger(out).append(dict(event="run", t=utc(), run=run, command=cmd, status=status["status"],
                                            exit=code, reason=status["reason"], zeroVerified=zero,
                                            peakJobMB=status["peakJobMB"]))
            log(f"{cmd} {run}: {status['status']} (exit {code}), tree zero {zero}, job peak {status['peakJobMB']} MB"
                + (f": {status['reason']}" if status["reason"] else ""))
    return code


def watch(sup, job, adm, t, deadline):
    nw = NewsWatch(adm["epoch"], adm["release"], adm["newsPos"])
    def tick():
        if WARDEN_TICK is not None:
            WARDEN_TICK(dict(job=job, sup=sup, ticket=t))

    def check():
        r = child_lost(t, nw)
        if r:
            raise Stop(r)
        r = headroom_lost()
        if r:
            raise HeadroomLost(r)
        own = jobcap.own_commit()[0]
        if own > WARDEN_RESERVE_MB * MiB:
            refuse(f"the warden's own commit {round(own / MiB)} MB is over its {WARDEN_RESERVE_MB} MB reserve")

    try:
        rc = bake_containment.monitor(sup, check, deadline, POLL_S, tick)
    except HeadroomLost as exc:
        return EXIT_HEADROOM, str(exc)
    return (rc if rc in STATUS and rc != EXIT_UNDRAINED else EXIT_FAILED), None


# ------------------------------------------------------------------------------------------- coarser levels
def read_raw_checked(root, L, face, tj, ti, files):
    """A tile's raw arrays from bytes that have the ledger's SHA-256."""
    raw = {}
    for kind in FILE_ORDER:
        limit = TILE * TILE * 2 if kind == "h.bin" else 1 << 20
        path = Path(root) / v003.tile_name(L, face, tj, ti, kind)
        with path.open("rb") as stream:
            b = stream.read(limit + 1)
        if len(b) > limit:
            raise ValueError(f"{name7(face, ti, tj, L)} {kind}: exceeds encoded size limit")
        if hashlib.sha256(b).hexdigest() != files[kind]:
            raise ValueError(f"{name7(face, ti, tj, L)} {kind}: bytes differ from the ledger")
        if kind == "h.bin":
            if len(b) != TILE * TILE * 2:
                raise v003.Invalid(f"{name7(face, ti, tj, L)} h.bin: {len(b)} bytes")
            raw[kind] = np.frombuffer(b, "<u2").reshape(TILE, TILE)
        else:
            raw[kind] = v003.read_png(io.BytesIO(b))
    return raw


def coarsen_pass(out, key, ledger, lost=None, check=None):
    """Each level-L tile whose four children are this generation's, from L = 6 down to 0; one is remade when its
    children's files change. Holds only the ledger's offsets; reads the children's bytes checked against it."""
    index, _ = ledger.index()
    made, kept = [], 0
    for L in range(L7 - 1, -1, -1):
        parents = set()
        for n in index:
            l_, f, ti, tj = parse_name(n)
            if l_ == L + 1:
                parents.add((f, tj // 2, ti // 2))
        for f, tj, ti in sorted(parents):
            kids = [ledger.at(index.get(name7(f, 2 * ti + b, 2 * tj + a_, L + 1))) for a_ in (0, 1) for b in (0, 1)]
            if not all(k is not None and k.get("generation") == key for k in kids):
                continue
            dig = hashlib.sha256(json.dumps([k["files"] for k in kids], sort_keys=True).encode()).hexdigest()
            n = name7(f, ti, tj, L)
            prev = ledger.at(index.get(n))
            if prev is not None and prev.get("generation") == key and prev.get("children") == dig and all(
                    (Path(out) / v003.tile_name(L, f, tj, ti, kind)).exists() for kind in FILE_ORDER):
                kept += 1
                continue
            if lost is not None:
                r = lost()
                if r:
                    raise Stop(r)
            t = time.time()
            raw = [[read_raw_checked(out, L + 1, f, 2 * tj + a_, 2 * ti + b, kids[2 * a_ + b]["files"]) for b in (0, 1)]
                   for a_ in (0, 1)]
            def before_commit():
                if check is not None:
                    check()
                if lost is not None and (reason := lost()):
                    raise Stop(reason)

            _, _, off = commit_tile(out, ledger, key, L, f, tj, ti, coarsen_tile(raw),
                                    dict(event="coarse", t=utc(), children=dig, seconds=round(time.time() - t, 2),
                                         peakMB=peak_mb()), check=before_commit)
            index[n] = off
            made.append(n)
            log(f"{n}: from its four children in {time.time() - t:.2f} s")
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
    quantum; categorical: the share that changes at most twice the band's + 0.02 (publish_v003's rule).
    Returns {channel: [(join, stats, ok), ...]}."""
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


def verify(out, chunk=4, face=None, ti=None, tj=None, work=None, check=None):
    """Re-hash, decode, coarse against children, joins chunk by chunk (C x C tiles and their neighbours decoded at
    once, C <= 4); lists kept to FAILS_KEPT. <out>/verify.json."""
    import publish_v003 as P
    out = Path(out)
    chunk = int(chunk)
    if not 1 <= chunk <= 4:
        raise ValueError("chunk must be 1..4")
    meta = read_meta(out)
    key = meta["generation"]
    ledger = Ledger(out)
    index, badlines = ledger.index()
    rng = (face, set(parse_range(ti)), set(parse_range(tj))) if face is not None else None
    sel = []
    for n, off in sorted(index.items()):
        L, f, ti_, tj_ = parse_name(n)
        if rng and not (f == rng[0] and (ti_ << (L7 - L)) in rng[1] and (tj_ << (L7 - L)) in rng[2]):
            continue
        sel.append((n, off))
    if rng is None and sum(1 for n, _ in sel if n.startswith(f"{L7}/")) > VERIFY_MAX:
        raise ValueError(f"over {VERIFY_MAX} level-7 tiles: verify a range (--face --ti --tj)")
    patch = None
    if work is not None and patch_state(work, key) is not None and load_box(work, key) is not None:
        z = np.load(region_dir(work) / "patch.npz")
        patch = dict(face=int(load_box(work, key)["face"]), i0=int(z["i0"]), j0=int(z["j0"]), pub=z["pub"], source=z["source"])
    fails, nfails, hashed, decoded_n = [], 0, 0, 0

    def fail(s):
        nonlocal nfails
        nfails += 1
        if len(fails) < FAILS_KEPT:
            fails.append(s)
    l7, levels = {}, {}
    for n, off in sel:
        r = ledger.at(off)
        L, f, tj_, ti_ = r["level"], r["face"], r["tj"], r["ti"]
        levels.setdefault(str(L), {}).setdefault(str(f), 0)
        levels[str(L)][str(f)] += 1
        if r.get("generation") != key:
            fail(f"{n}: made in another generation")
        try:
            raw = read_raw_checked(out, L, f, tj_, ti_, r["files"])
            hashed += len(FILE_ORDER)
            ch = P.decode_raw(raw)
            decoded_n += 1
        except (OSError, ValueError, v003.Invalid) as e:
            fail(f"{n}: {e}")
            continue
        h = raw["h.bin"]
        if np.any(h == 0) or np.any(h == 65535):
            fail(f"{n}: a height at the codec's end (unset?)")
        for c, v in ch.items():
            if not np.all(np.isfinite(v)):
                fail(f"{n}: {c} not finite")
        del ch
        if L == L7:
            l7[(f, tj_, ti_)] = r
        else:
            try:
                kids = [[read_raw_checked(out, L + 1, f, 2 * tj_ + a, 2 * ti_ + b,
                                          ledger.at(index.get(name7(f, 2 * ti_ + b, 2 * tj_ + a, L + 1)))["files"])
                         for b in (0, 1)] for a in (0, 1)]
                again = P.coarsen(kids)
            except (OSError, ValueError, TypeError, v003.Invalid) as e:
                fail(f"{n}: its children: {e}")
                continue
            for kind, v in again.items():
                if not np.array_equal(np.asarray(v), np.asarray(raw[kind])):
                    fail(f"{n}: {kind} is not its children coarsened by the rules")
    joins = P.find_joins(l7, sides=("+i", "-i", "+j", "-j"))
    groups = {}
    for jn in joins:
        A = jn[0]
        groups.setdefault((A[0], A[1] // chunk, A[2] // chunk), []).append(jn)
    chunk_fails, worst, local, set_edge, nchunks = [], {}, [], [], 0
    for key_ in sorted(groups):
        js = groups[key_]
        nchunks += 1
        need = sorted({T for jn in js for T in (jn[0], jn[1])})
        dec = {T: P.decode_raw(read_raw_checked(out, L7, T[0], T[1], T[2], l7[T]["files"])) for T in need}
        jr = P.join_stats(dec, js, [])
        lj = local_joins(dec, js)
        nf = 0
        for name, g in jr.items():
            for label, v in g.items():
                if v["pass"]:
                    continue
                grp = [x for x in range(len(js)) if (js[x][0][0] == js[x][1][0]) == (label == "joins")]
                flagged = [x for x in grp if not lj[name][x][2]]
                se = {x: set_in_edge(dec, js[x], name, patch) for x in flagged}
                rest = [js[x] for x in grp if x not in se]
                ok_rest = not rest or P.join_stats(dec, rest, [])[name][label]["pass"]
                if flagged and all(s is not None for s in se.values()) and ok_rest:
                    if len(set_edge) < FAILS_KEPT:
                        set_edge.append(dict(chunk=list(key_), group=label, channel=name, pooled=v,
                                             joins=[dict(join=f"{name7(*js[x][0])} | {name7(*js[x][1])}", own=lj[name][x][1],
                                                         setInEdge=s) for x, s in se.items()]))
                else:
                    fail(f"chunk {key_}: join {label} {name}: {v}")
                    nf += 1
        for name, res in lj.items():
            for x, (_, st, ok) in enumerate(res):
                if not ok and len(local) < FAILS_KEPT:
                    local.append(f"{name7(*js[x][0])} | {name7(*js[x][1])} {name}: {st}")
        del dec
        if nf and len(chunk_fails) < FAILS_KEPT:
            chunk_fails.append(dict(chunk=list(key_), pairs=len(js), fails=nf, height=jr["height"]))
        for name, g in jr.items():
            for label, v in g.items():
                ratio = (v["p95"] / max(v["insideP95"], 1e-12)) if "p95" in v else (v["changeShare"] / max(v["insideChangeShare"], 1e-12))
                w = worst.setdefault(name, {}).get(label)
                if w is None or ratio > w["ratioToInside"]:
                    worst[name][label] = dict(ratioToInside=round(ratio, 3), chunk=list(key_), **v)
    pending = sorted(p.name for p in (out / "journal").glob("*.json")) if (out / "journal").exists() else []
    if pending:
        fail(f"{len(pending)} journals pending (a killed writer): run --resume recovers them")
    rep = dict(when=utc(), generation=key, tiles=len(sel), levels=levels, filesHashed=hashed, decoded=decoded_n,
               ledgerBadLines=badlines, joinPairs=dict(within=sum(1 for j in joins if j[0][0] == j[1][0]),
                                                       faceEdge=sum(1 for j in joins if j[0][0] != j[1][0])),
               joinChunks=nchunks, failingChunks=chunk_fails, joinWorst=worst, setInEdge=set_edge, localFlags=local,
               pendingJournals=pending[:FAILS_KEPT], fails=fails, failCount=nfails, passes=nfails == 0,
               joinRule="publish_v003's join test (join_stats) per chunk of tiles, as its check: the differences across "
                        "the joins against every step inside the joined tiles. A failure is region v002's set-in edge, "
                        "listed in setInEdge and not a fail, when every join the per-join test flags (local_joins: against "
                        f"the steps inside its own two tiles within {BAND} samples) carries the region patch exactly on the "
                        "samples it sets in and the chunk's other joins pass. localFlags lists the per-join test's flags, "
                        "for reading: on sparse channels (silt, deposit, ledge) a feature along a join trips it without a seam")
    if check is not None:
        check()
        require_no_pending(out)
    atomic_write_json(out / "verify.json", rep)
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
    meta = read_meta(out)
    if meta is None:
        refuse(f"{out} holds no generation to estimate from")
    key = meta["generation"]
    ledger = Ledger(out)
    cold, warm, cpu_w, cpu_c, st, cos, b7s, bcos, peaks = [], [], [], [], [], [], [], [], []
    for _, r in ledger.records():
        if r is None:
            continue
        ev = r.get("event")
        if ev == "tile" and r.get("generation") == key:
            (warm if r.get("inBatch", 0) > 0 else cold).append(r["seconds"])
            if r.get("cpuS") is not None:
                (cpu_w if r.get("inBatch", 0) > 0 else cpu_c).append(r["cpuS"])
            if r.get("bytes"):
                b7s.append(r["bytes"])
            if r.get("peakMB"):
                peaks.append(r["peakMB"])
        elif ev == "coarse" and r.get("generation") == key:
            cos.append(r["seconds"])
            if r.get("bytes"):
                bcos.append(r["bytes"])
        elif ev == "worker" and r.get("phase") == "start" and r.get("startupS") is not None:
            st.append(r["startupS"])
    if not cold and not warm:
        refuse("no timed tile in the ledger: plan --sample K first")
    m = lambda x, d=None: float(np.mean(x)) if x else d  # noqa: E731
    warm_s = m(warm, m(cold))
    cold_s = m(cold, warm_s)
    start_s = m(st, 0.0)
    n7 = 6 * NT * NT
    nco = sum(6 * 4 ** L for L in range(L7))
    nb = math.ceil(n7 / batch)
    worker_s = nb * (start_s + cold_s + (batch - 1) * warm_s)
    cpu_s = nb * (m(cpu_c, cold_s) + (batch - 1) * m(cpu_w, warm_s))
    co_s = m(cos, 0.25) * nco
    b7 = m(b7s, 0.0)
    bco = m(bcos, b7)
    ntimed = len(cold) + len(warm)
    ledger_mb = ledger.path.stat().st_size / 1e6
    walls = {str(n): round((worker_s / n + co_s) / 3600.0, 1) for n in sorted({1, 2, 3, 4, 6, 8, workers})}
    return dict(when=utc(), generation=key, levelSevenTiles=n7, coarseTiles=nco, batch=batch, batches=nb,
                timedTiles=dict(n=ntimed, cold=len(cold), warm=len(warm)),
                secondsPerTile=dict(cold=round(cold_s, 2), warm=round(warm_s, 2),
                                    warmMedian=round(float(np.median(warm)), 2) if warm else None,
                                    warmP95=round(float(np.percentile(warm, 95)), 2) if warm else None,
                                    max=round(float(max(cold + warm)), 2)),
                workerStartupS=round(start_s, 2), coarseSecondsPerTile=round(co_s / nco, 3),
                workerHours=round(worker_s / 3600.0, 1), cpuHours=round((cpu_s + co_s) / 3600.0, 1),
                coarseHours=round(co_s / 3600.0, 2), wallHoursByWorkers=walls, workers=workers,
                wallHours=walls[str(workers)], wallDays=round(walls[str(workers)] / 24.0, 2),
                bytesPerTile=dict(level7=round(b7), coarse=round(bco)), diskGB=round((n7 * b7 + nco * bco) / 1e9, 1),
                ledgerMB=round(ledger_mb * (n7 + nco) / max(ntimed + len(cos), 1)),
                peakMB=dict(max=max(peaks) if peaks else None, median=float(np.median(peaks)) if peaks else None,
                            what="each worker's peak commit so far when it finished a tile"),
                memory=dict(workers=workers, jobLimitMB=cap),
                assumes="every worker as fast as the timed ones; coarsening in one process after the level-7 tiles; "
                        "tiles as the sample's mix of areas")


# ------------------------------------------------------------------------------------------- snapshot
def _git(args, cwd, timeout=120):
    r = subprocess.run(["git", "-c", "core.autocrlf=false", "-c", "core.eol=lf", *args], cwd=cwd, capture_output=True,
                       timeout=timeout)
    if r.returncode != 0:
        raise RuntimeError(f"git {args[0]} exited {r.returncode}: {r.stderr.decode('utf-8', 'replace')[:300]}")
    return r.stdout


def ls_tree(commit, world, top):
    """{path under world: (blob id, mode)} of the commit's tree, git's output read in 64 kB pieces."""
    out = {}
    p = subprocess.Popen(["git", "ls-tree", "-r", "-z", commit, "--", world], cwd=top, stdout=subprocess.PIPE,
                         stdin=subprocess.DEVNULL)
    buf = b""
    for chunk in iter(lambda: p.stdout.read(1 << 16), b""):
        buf += chunk
        *items, buf = buf.split(b"\0")
        for it in items:
            meta, path = it.split(b"\t", 1)
            mode, typ, oid = meta.split()
            if typ == b"blob":
                out[path.decode()[len(world) + 1:]] = (oid.decode(), mode.decode())
    if p.wait() != 0:
        raise RuntimeError(f"git ls-tree exited {p.returncode}")
    return out


def blob_id(p):
    st = os.stat(p)
    h = hashlib.sha1(f"blob {st.st_size}\0".encode())
    with open(p, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


SNAP_EXTRA = {"planet/COMMIT"}


def check_tree(dest, world, want, commit):
    """Where the extracted tree differs from the commit's: files missing, extra or with another blob id."""
    base = Path(dest) / world
    bad, seen = [], set()
    for dp, dns, fns in os.walk(base):
        dns[:] = sorted(d for d in dns if d != "__pycache__")
        for fn in sorted(fns):
            rel = (Path(dp) / fn).relative_to(base).as_posix()
            if rel in SNAP_EXTRA:
                continue
            seen.add(rel)
            w = want.get(rel)
            if w is None:
                bad.append(f"extra {rel}")
            elif w[1] == "120000" or blob_id(Path(dp) / fn) != w[0]:
                bad.append(f"differs {rel}")
    bad += [f"missing {rel}" for rel in sorted(set(want) - seen)]
    c = base / "planet" / "COMMIT"
    if not c.exists() or c.read_text(encoding="utf-8").strip() != commit:
        bad.append("COMMIT")
    return bad


def sup_snapshot(t, G):
    work, rev = Path(t["work"]), t["args"].get("commit") or "HEAD"
    G.before_child()                                         # git's few short children, then the archive
    commit = _git(["rev-parse", "--verify", rev + "^{commit}"], HERE).decode().strip()
    top = _git(["rev-parse", "--show-toplevel"], HERE).decode().strip()
    prefix = _git(["rev-parse", "--show-prefix"], HERE).decode().strip()
    world = prefix.rstrip("/").rsplit("/", 1)[0]                  # scripts/houdini/world
    G.before_child()
    want = ls_tree(commit, world, top)
    dest = work / "code" / commit[:12]
    entry = dest / world / "planet" / "bake_v003.py"
    if dest.exists():
        bad = check_tree(dest, world, want, commit)
        if bad:
            refuse(f"snapshot {dest} is not commit {commit}'s tree: {bad[:8]} (remove it by hand)")
        log(f"snapshot exists and matches {commit}: {entry}")
        return dict(status="complete", snapshot=str(entry), commit=commit, files=len(want), reused=True)
    tmp, tar = dest.with_name(dest.name + ".part"), dest.with_name(dest.name + ".part.tar")
    shutil.rmtree(tmp, ignore_errors=True)
    tar.parent.mkdir(parents=True, exist_ok=True)
    G.before_child()
    with open(tar, "wb") as f:                                # the archive goes through a file, not memory
        p = subprocess.Popen(["git", "-c", "core.autocrlf=false", "-c", "core.eol=lf", "archive", "--format=tar", commit, world],
                             cwd=top, stdout=f, stdin=subprocess.DEVNULL)
    lf = open(os.devnull, "wb")
    rc = wait_child(p, lf, G)
    if rc != 0:
        raise RuntimeError(f"git archive exited {rc}")
    with tarfile.open(tar) as tf:
        for m in tf:
            G.check()
            if not (m.isfile() or m.isdir()) or m.name.startswith(("/", "\\")) or ".." in Path(m.name).parts:
                if m.type == tarfile.XGLTYPE or m.name == "pax_global_header":
                    continue
                raise RuntimeError(f"archive member {m.name!r} is not a plain file under the tree")
            tf.extract(m, tmp, filter="data")
    (tmp / world / "planet" / "COMMIT").write_text(commit + "\n", encoding="utf-8")
    bad = check_tree(tmp, world, want, commit)
    if bad:
        raise RuntimeError(f"the extracted tree is not the commit's: {bad[:8]}")
    os.replace(tmp, dest)
    tar.unlink()
    log(f"snapshot of {commit}: {entry}")
    return dict(status="complete", snapshot=str(entry), commit=commit, files=len(want), reused=False)


# ------------------------------------------------------------------------------------------- main
ROLES = dict(supervise=supervise_role, worker=worker_role, probe=probe_role, **{"prep-region": prep_role},
             coarsen=coarsen_role, verify=verify_role)


def parser():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    sp = ap.add_subparsers(dest="cmd", required=True)

    def common(p):
        p.add_argument("--epoch", help="the exact epoch astra-orch released (required)")
        p.add_argument("--cap", type=float, help="MB for the whole tree, all in (required)")
        p.add_argument("--outer-job", help="name of the OS-verified enclosing Job (required)")
        p.add_argument("--deadline-min", type=float, default=60.0)
        p.add_argument("--out", default=str(OUT))
        p.add_argument("--work", default=str(WORK))
        p.add_argument("--nonce", help=argparse.SUPPRESS)
        p.add_argument("--ticket", help=argparse.SUPPRESS)
        p.add_argument("--generation", help=argparse.SUPPRESS)
        return p

    def runargs(p):
        p.add_argument("--workers", type=int, default=1)
        p.add_argument("--batch", type=int, default=32)
        p.add_argument("--heights-from")
        p.add_argument("--resume", action="store_true")
        p.add_argument("--no-coarsen", action="store_true")
        return p

    r = runargs(common(sp.add_parser("run")))
    r.add_argument("--face", type=int)
    r.add_argument("--ti")
    r.add_argument("--tj")
    r.add_argument("--tiles")
    p = runargs(common(sp.add_parser("plan")))
    p.add_argument("--sample", type=int, default=0)
    g = common(sp.add_parser("prep-region"))
    g.add_argument("--box-only", action="store_true")
    common(sp.add_parser("coarsen"))
    v = common(sp.add_parser("verify"))
    v.add_argument("--chunk", type=int)
    v.add_argument("--face", type=int)
    v.add_argument("--ti")
    v.add_argument("--tj")
    n = common(sp.add_parser("snapshot"))
    n.add_argument("--commit", default="HEAD")
    w = common(sp.add_parser("worker", help=argparse.SUPPRESS))
    w.add_argument("--tiles")
    w.add_argument("--wid")
    common(sp.add_parser("supervise", help=argparse.SUPPRESS))
    common(sp.add_parser("probe", help=argparse.SUPPRESS))
    return ap


def main(argv=None):
    global approved_inventory
    try:
        a = parser().parse_args(argv)
    except SystemExit as e:
        return EXIT_OK if e.code in (0, None) else EXIT_REFUSED
    try:
        approved_inventory = production_inventory(a.epoch)
        if a.cmd in ("supervise", "worker", "probe") or a.nonce is not None or a.ticket is not None:
            if a.cmd not in ROLES:
                refuse(f"{a.cmd} is a command, never a child")
            t, watch_ = admit_child(a, a.cmd, approved_inventory)
            approved_inventory.verify(lambda: authority_check(t, watch_))
            prepublish(t, watch_)
            load_science(t)
            require_science_inputs(t)
            return ROLES[a.cmd](t, a, watch_)
        if getattr(a, "workers", 1) < 1 or getattr(a, "batch", 1) < 1:
            refuse("--workers and --batch must be at least 1")
        return ward(a.cmd, a, approved_inventory)
    except (Refused, lane_guard.GateError, bake_preflight.PreflightError, OSError, ValueError, Stop) as e:
        print(f"refused: {e}", flush=True)
        return EXIT_REFUSED


if __name__ == "__main__":
    sys.exit(main())
