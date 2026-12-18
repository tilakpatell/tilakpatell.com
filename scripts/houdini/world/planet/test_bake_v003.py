"""Checks of bake_v003.py and jobcap.py. The negatives each fail on the driver before them (blob 9e2b0a43): refused
state, release, epoch, headroom and roots for every command; a FREEZE with full slots and with an empty queue (the
whole tree dead within a bound, zero proved, the locks released after); a worker that stops at its next tile; a child
and the warden interrupted; MemoryError after the first tile and a failed coarsen with no retry; a code or input change
refusing the resume; a restart between two file replacements rolled back; children refusing outside the supervisor's
job; two commands on one work root. Fakes are set in-process on the module (and, in the small children, by the child
script these tests write); nothing is passed through the command line or the environment.

    python -I <M>/planet/work/tools/capped.py 700 -- python -m pytest -q -p no:cacheprovider test_bake_v003.py
"""
import hashlib
import json
import os
import sys
import time
from pathlib import Path

import numpy as np
import pytest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import bake_v003 as B  # noqa: E402
import jobcap  # noqa: E402
import publish_v003 as P  # noqa: E402
import v003  # noqa: E402

B.load_science()

T = v003.TILE
EPOCH = "20261218T140553566Z"
ISSUED = "2026-12-18T14:05:53.566Z"
OLD_EPOCH = "20261218T132450953Z"
RELEASE = f"18 Dec 14:06 UTC | astra-orch (codex astra) | Approve v003 bake under CPU_OPEN {EPOCH}."
GiB = 2 ** 30
REASON = "General capped CPU scope. ALL lanes HOLD until astra-orch expressly names this exact epoch for release."


def good_state(**kw):
    s = dict(version=1, epoch=EPOCH, phase="CPU_OPEN", owner="mgr-world", heavy_authorized=False, total_charge_GiB=40,
             per_lane_GiB=2, physical_floor_GiB=30, commit_floor_GiB=12, issued_utc=ISSUED, reason=REASON)
    s.update(kw)
    return s


# ------------------------------------------------------------------------------------------- the child script
CHILD_SRC = r'''
import json, os, subprocess, sys, time
from pathlib import Path
CFG = json.loads(Path(r"@CFG@").read_text())
sys.path.insert(0, CFG["planet"])
sys.path.insert(0, CFG["mods"])
import numpy as np
import bake_v003 as B

B.RENDER_STATE, B.NEWS = Path(CFG["state"]), Path(CFG["news"])
B.MAP_PARENT, B.WORK_PARENT = Path(CFG["map"]), Path(CFG["workp"])
B.CHILD_SCRIPT = Path(__file__).resolve()
B.POLL_S = CFG.get("poll", 0.5)
B.host_memory = lambda: dict(physical=CFG["phys"], commit=CFG["commit"])
B.pycache_dir = lambda rdir: Path(CFG["pyc"])


def note(kind, pid=None):
    with open(CFG["pids"], "a") as f:
        f.write(f"{kind} {pid or os.getpid()}\n")


def fake_record(face, ti, tj):
    n = B.TILE + 2 * B.HALO
    i = ti * B.TILE - B.HALO + np.arange(n)
    j = tj * B.TILE - B.HALO + np.arange(n)
    I, J = np.meshgrid(i.astype(np.float64), j.astype(np.float64))
    h = 400.0 + 300.0 * np.sin(I / 700.0) * np.cos(J / 900.0) + 25.0 * face
    g = np.stack([0.5 + 0.4 * np.sin(I / (300.0 + 40 * k) + k) * np.cos(J / (500.0 + 30 * k)) for k in range(11)], -1)
    a = np.stack([0.5 + 0.5 * np.sin(I / 2000.0 + k) for k in range(7)], -1)
    return dict(height=h, ground=g, area=np.argmax(a, -1), la=5.0 + 2.0 * np.sin(I / 400.0) * np.sin(J / 450.0))


def fake_coded(rec):
    import publish_v003 as P
    c = (slice(B.HALO, -B.HALO), slice(B.HALO, -B.HALO))
    h, g = rec["height"][c], rec["ground"][c]
    ch = {}
    for k, n in enumerate(P.CHANNELS):
        if n == "height":
            ch[n] = h
        elif n == "flow":
            ch[n] = 10.0 ** rec["la"][c]
        elif n.startswith("wind"):
            ch[n] = (h - 400.0) / 40.0
        elif n == "sand_depth":
            ch[n] = np.clip(h - 300.0, 0, 250)
        elif n in B.v003.CATEGORICAL:
            ch[n] = np.asarray(rec["area"], np.int16)[c] % len(B.v003.CATEGORICAL[n])
        else:
            ch[n] = g[..., k % 11]
    return P.encode_tile(ch)


class FakeMaker:
    REGION = False

    @staticmethod
    def imports():
        return ["fakemod"]

    @staticmethod
    def inputs(heights=None):
        return [Path(CFG["input"])], []

    def __init__(self, work, key, meta, heights=None):
        import fakemod  # noqa: F401
        self.n = 0

    def make(self, face, ti, tj):
        self.n += 1
        fault = CFG.get("faults", {}).get(B.name7(face, ti, tj))
        if CFG.get("grandchild") and self.n == 1:
            g = subprocess.Popen([sys.executable, "-I", "-c", "import time; time.sleep(300)"])
            note("grandchild", g.pid)
        if fault == "memory":
            raise MemoryError("injected")
        if fault == "interrupt":
            raise KeyboardInterrupt
        if fault == "crash-replace":
            B.REPLACE_HOOK = lambda n, j: os._exit(9) if n == 2 else None
        time.sleep(CFG.get("sleep", 0))
        return fake_coded(fake_record(face, ti, tj)), dict(fake=True)


B.Maker = FakeMaker
if CFG.get("coarsenFail"):
    def boom(raw):
        raise RuntimeError("injected coarsen failure")
    B.coarsen_tile = boom

note(sys.argv[1] if len(sys.argv) > 1 else "?")
sys.exit(B.main(sys.argv[1:]))
'''


class Env:
    def __init__(self, tmp, monkeypatch, pyc):
        self.tmp, self.mp_ = tmp, monkeypatch
        m = tmp / "master"
        self.state, self.news = m / "notes" / "orders" / "render-state.json", m / "NEWS.md"
        self.map, self.workp = m / "planet" / "map", m / "planet" / "work"
        for d in (self.state.parent, self.map, self.workp, tmp / "mods", tmp / "inputs"):
            d.mkdir(parents=True, exist_ok=True)
        for d in ("v002", "v003", "v003-sample"):
            (self.map / d).mkdir()
            (self.map / d / "keep.txt").write_text("published")
        self.out, self.work = self.map / "v003-bake-t", self.workp / "v003-bake-t"
        self.input = tmp / "inputs" / "fake-input.bin"
        self.input.write_bytes(b"input one")
        (tmp / "mods" / "fakemod.py").write_text("VERSION = 1\n")
        self.pids = tmp / "pids.txt"
        self.cfgp = tmp / "cfg.json"
        self.cfg = dict(planet=str(HERE), mods=str(tmp / "mods"), state=str(self.state), news=str(self.news),
                        map=str(self.map), workp=str(self.workp), input=str(self.input), pids=str(self.pids),
                        pyc=str(pyc), phys=200 * GiB, commit=300 * GiB, poll=0.5)
        self.child = tmp / "child.py"
        self.child.write_text(CHILD_SRC.replace("@CFG@", str(self.cfgp)))
        self.write_state(good_state())
        self.write_news([RELEASE])
        self.set_cfg()
        monkeypatch.setattr(B, "RENDER_STATE", self.state)
        monkeypatch.setattr(B, "NEWS", self.news)
        monkeypatch.setattr(B, "MAP_PARENT", self.map)
        monkeypatch.setattr(B, "WORK_PARENT", self.workp)
        monkeypatch.setattr(B, "CHILD_SCRIPT", self.child)
        monkeypatch.setattr(B, "host_memory", lambda: dict(physical=200 * GiB, commit=300 * GiB))
        monkeypatch.setattr(B, "pycache_dir", lambda rdir: Path(pyc))
        monkeypatch.setattr(B, "WARDEN_RESERVE_MB", 1024)     # pytest is the warden here: its own commit is larger
        monkeypatch.setattr(B, "WARDEN_TICK", None)

    def write_state(self, s):
        self.state.write_text(s if isinstance(s, str) else json.dumps(s), encoding="utf-8")

    def write_news(self, lines):
        head = ["18 Dec 14:05:53 UTC | mgr-world mgr-world general CPU_OPEN " + EPOCH + " live. ALL lanes HOLD."]
        self.news.write_text("\n".join(head + list(lines)) + "\n", encoding="utf-8")

    def set_cfg(self, **kw):
        self.cfg.update(kw)
        self.cfgp.write_text(json.dumps(self.cfg))

    def argv(self, cmd, *extra, out=None, work=None, epoch=EPOCH, cap="1536"):
        a = [cmd, "--out", str(out or self.out), "--work", str(work or self.work)]
        if epoch:
            a += ["--epoch", epoch]
        if cap:
            a += ["--cap", cap]
        if outer_job := os.environ.get("TAT_TEST_OUTER_JOB"):
            a += ["--outer-job", outer_job]
        return a + list(extra)

    def main(self, cmd, *extra, **kw):
        return B.main(self.argv(cmd, *extra, **kw))

    def ledger(self, root=None):
        p = Path(root or self.out) / "ledger.jsonl"
        if not p.exists():
            return []
        return [json.loads(ln) for ln in p.read_text(encoding="utf-8").splitlines() if ln.strip()]

    def status(self):
        runs = sorted((self.work / "runs").glob("*/status.json"), key=lambda p: p.stat().st_mtime)
        return json.loads(runs[-1].read_text())

    def children(self):
        if not self.pids.exists():
            return []
        return [(k, int(p)) for k, p in (ln.split() for ln in self.pids.read_text().splitlines() if ln.strip())]


@pytest.fixture(scope="session")
def pyc(tmp_path_factory):
    return tmp_path_factory.mktemp("pyc")


@pytest.fixture
def env(tmp_path, monkeypatch, pyc):
    B.TIMELINE.clear()
    return Env(tmp_path, monkeypatch, pyc)


RUN4 = ("--face", "0", "--ti", "10:12", "--tj", "20:22", "--workers", "2", "--batch", "2")


def all_dead(env):
    left = [(k, p) for k, p in env.children() if jobcap.alive(p)]
    return left


def order_ok():
    names = [x[0] for x in B.TIMELINE]
    return ("zero" in names and "unlocked" in names and names.index("zero") < names.index("unlocked")
            and names.index("status") < names.index("unlocked"))


def locks_free(env):
    with B.root_locks(env.out, env.work):
        return True


# ------------------------------------------------------------------------------------------- unchanged helpers
def test_batches_in_rows():
    tiles = [(0, ti, tj) for tj in (113, 112) for ti in (77, 74, 75, 76)] + [(4, 127, 83), (0, 0, 83)]
    bs = B.batches_of(tiles, 3)
    assert bs[0] == [(0, 0, 83)]
    assert bs[1] == [(0, 74, 112), (0, 75, 112), (0, 76, 112)] and bs[2] == [(0, 77, 112)]
    assert bs[3] == [(0, 74, 113), (0, 75, 113), (0, 76, 113)]
    assert bs[-1] == [(4, 127, 83)]
    assert B.batches_of([(0, 1, 5), (0, 3, 5)], 8) == [[(0, 1, 5)], [(0, 3, 5)]]
    assert list(B.parse_range("74:78")) == [74, 75, 76, 77] and B.parse_name("7/0/112_75") == (7, 0, 75, 112)


def test_ledger_torn_line_streamed_index(tmp_path):
    lg = B.Ledger(tmp_path)
    o1 = lg.append(dict(event="tile", tile="7/0/1_1", n=1))
    with open(lg.path, "ab") as f:
        f.write(b'{"event":"tile","tile":"7/0/1_2","n"')           # a writer killed mid-line
    lg.append(dict(event="fail", tile="7/0/1_2"))
    with open(lg.path, "ab") as f:
        f.write(b"x" * (B.LEDGER_LINE_MAX + 10) + b"\n")            # an over-long line is passed over, not held
    o2 = lg.append(dict(event="tile", tile="7/0/1_1", n=2))
    idx, bad = lg.index()
    assert idx == {"7/0/1_1": o2} and o1 == 0 and bad == 2
    assert lg.at(o2)["n"] == 2 and lg.at(o1)["n"] == 1


def synthetic_coded(seed=3):
    rng = np.random.default_rng(seed)
    ch = {}
    for n in P.CHANNELS:
        if n == "height":
            ch[n] = rng.uniform(-200, 3000, (T, T))
        elif n == "flow":
            ch[n] = 10 ** rng.uniform(4.8, 11, (T, T))
        elif n in v003.CATEGORICAL:
            ch[n] = rng.integers(0, len(v003.CATEGORICAL[n]), (T, T)).astype(np.int16)
        elif n.startswith("wind"):
            ch[n] = rng.uniform(-20, 20, (T, T))
        elif n == "sand_depth":
            ch[n] = rng.uniform(0, 200, (T, T))
        else:
            ch[n] = rng.uniform(0, 1, (T, T))
    return P.encode_tile(ch)


def test_committed_tile_is_publish_v003s(tmp_path):
    coded = synthetic_coded()
    a = P.write_tile(tmp_path / "a", 7, 0, 112, 75, coded)
    lg = B.Ledger(tmp_path / "b")
    b, size, off = B.commit_tile(tmp_path / "b", lg, "k" * 64, 7, 0, 112, 75, coded, dict(event="tile"))
    assert a == b and set(size) == set(v003.FILES)
    assert not list((tmp_path / "b" / "journal").glob("*")) and not list((tmp_path / "b" / "stage").rglob("*.*"))
    rec = lg.at(off)
    assert B.is_done(tmp_path / "b", rec, "k" * 64) and not B.is_done(tmp_path / "b", rec, "j" * 64)
    p = tmp_path / "b" / v003.tile_name(7, 0, 112, 75, "x.png")
    p.write_bytes(p.read_bytes()[:-1] + b"\0")
    assert not B.is_done(tmp_path / "b", rec, "k" * 64)


def test_meets_box_and_heights_crop(tmp_path):
    box = dict(face=0, box=[19075, 19383, 28589, 28961])
    assert B.meets_box(0, 75, 112, box) and B.meets_box(0, 74, 111, box)
    assert not B.meets_box(0, 76, 112, box) and not B.meets_box(4, 75, 112, box) and not B.meets_box(0, 75, 110, box)
    assert B.meets_box(0, 76, 112, dict(face=0, box=[19454, 19460, 28700, 28710]))
    d = tmp_path / "blocks" / "f0_c64_127"
    d.mkdir(parents=True)
    i0, j0, n = 127 * T - 64, 64 * T - 64, 384
    I, J = np.meshgrid(np.arange(i0, i0 + n), np.arange(j0, j0 + n))
    h = (I + 1e-3 * J).astype(np.float32)
    np.savez(d / "block.npz", height=h)
    (d / "block.json").write_text(json.dumps(dict(index=dict(face=0, i0=i0, j0=j0, faceN=32768), shapes=dict(height=[n, n]),
                                                  sha256=dict(height=hashlib.sha256(h.tobytes()).hexdigest()))))
    idx = B.heights_index(tmp_path / "blocks")
    crop, rec = B.heights_crop(idx, 0, 127, 64)
    assert crop.shape == (T + 2 * B.HALO,) * 2 and rec["block"] == "f0_c64_127"
    assert crop[0, 0] == np.float32(127 * T - B.HALO + 1e-3 * (64 * T - B.HALO))
    with pytest.raises(ValueError):
        B.heights_crop(idx, 0, 126, 64)


def test_set_in_edge_tells_the_region_edge_from_a_seam():
    A, Bt = (0, 1, 0), (0, 0, 0)
    a = np.zeros((T, T))
    a[:, :100] = 0.6
    dec = {A: dict(ledge=a), Bt: dict(ledge=np.zeros((T, T)))}
    jn = [j for j in P.find_joins({A, Bt}, sides=("+i", "-i", "+j", "-j")) if {j[0], j[1]} == {A, Bt}][0]
    st, ok = B.local_test(*B.channel_edges(dec, jn, "ledge"), False, 1 / 255.0)
    assert not ok
    pub = np.zeros((13, 100, 12))
    pub[6:, :, 1 + P.GI["ledge"]] = 0.6
    patch = dict(face=0, i0=0, j0=250, pub=pub, source=np.where(np.arange(13)[:, None] >= 6, 2, 1) * np.ones((1, 100), int))
    se = B.set_in_edge(dec, jn, "ledge", patch)
    assert se is not None and se["setIn"] == 100 and se["patchStepThere"] == 0.6
    dec[Bt]["ledge"][:, :100] = 0.3
    assert B.set_in_edge(dec, jn, "ledge", patch) is None


# ------------------------------------------------------------------------------------------- admission refused
def _bad(env, case):
    """Changes exactly one thing of a good state and NEWS; returns the --epoch to give."""
    s = good_state()
    if case == "missing":
        env.state.unlink()
    elif case == "truncated":
        env.write_state('{"version":1,"epoch":"2026')
    elif case == "duplicate-phase":
        env.write_state(json.dumps(s)[:-1] + ', "phase": "FREEZE"}')
    elif case == "non-finite":
        env.write_state(json.dumps(good_state(per_lane_GiB=float("nan"))))
    elif case == "wrong-type":
        env.write_state(good_state(phase=["CPU_OPEN"]))
    elif case == "wrong-owner":
        env.write_state(good_state(owner="someone"))
    elif case == "issued-not-epoch":
        env.write_state(good_state(issued_utc="2026-12-18T14:05:53.567Z"))
    elif case == "freeze":
        env.write_state(good_state(phase="FREEZE"))
    elif case == "restricted-draw":
        env.write_state(good_state(phase="DRAW", reason="Restricted World readback only"))
    elif case == "restricted-reason":
        env.write_state(good_state(reason="Restricted World-readback CPU scope only. " + REASON))
    elif case == "restricted-scope":
        env.write_state(good_state(scope=dict(kind="restricted", lanes=["mgr-world"])))
    elif case == "stale-newer-epoch":
        env.write_news([RELEASE, "18 Dec 15:01 UTC | mgr-world mgr-world FREEZE 20261218T150100000Z called."])
    elif case == "stale-previous-epoch":
        env.write_state(good_state(epoch=OLD_EPOCH, issued_utc="2026-12-18T13:24:50.953Z"))
        env.write_news([f"18 Dec 13:25 UTC | astra-orch (codex astra) | ALL. General release CPU_OPEN {OLD_EPOCH}.", RELEASE])
        return OLD_EPOCH
    elif case == "hold-without-release":
        env.write_news(["18 Dec 14:07 UTC | mgr-site (codex sol) | waiting for the release."])
    elif case == "release-by-another":
        env.write_news([RELEASE.replace("astra-orch (codex astra)", "mgr-world")])
    elif case == "release-of-another-epoch":
        env.write_news([RELEASE.replace(EPOCH, OLD_EPOCH)])
    elif case == "release-restricted":
        env.write_news([RELEASE.replace("Approve", "Restricted. Approve")])
    elif case == "release-denial":
        env.write_news([RELEASE.replace("Approve", "Do not approve")])
    elif case == "release-quoted":
        env.write_news([RELEASE.replace("Approve", '"Approve') + '"'])
    elif case == "revoked":
        env.write_news([RELEASE, f"18 Dec 14:30 UTC | astra-orch (codex astra) | ALL. Release revoked for {EPOCH}."])
    elif case == "wrong-epoch":
        return OLD_EPOCH
    elif case == "no-epoch":
        return ""
    else:
        raise AssertionError(case)
    return EPOCH


CASES = ["missing", "truncated", "duplicate-phase", "non-finite", "wrong-type", "wrong-owner", "issued-not-epoch",
         "freeze", "restricted-draw", "restricted-reason", "restricted-scope", "stale-newer-epoch",
         "stale-previous-epoch", "hold-without-release", "release-by-another", "release-of-another-epoch",
         "release-restricted", "release-denial", "release-quoted", "revoked", "wrong-epoch", "no-epoch"]
COMMANDS = {"run": RUN4, "plan": ("--sample", "1"), "prep-region": (), "coarsen": (), "verify": (), "snapshot": (),
            "worker": ("--tiles", "0/20_10", "--wid", "w")}


def no_start(monkeypatch):
    def nope(*a, **k):
        raise AssertionError("something was started")
    monkeypatch.setattr(B.jobcap, "Job", nope)
    monkeypatch.setattr(B.subprocess, "Popen", nope)
    monkeypatch.setattr(B.subprocess, "run", nope)


@pytest.mark.parametrize("case", CASES)
def test_state_refused_for_every_command(env, monkeypatch, case):
    epoch = _bad(env, case)
    no_start(monkeypatch)
    for cmd, extra in COMMANDS.items():
        assert env.main(cmd, *extra, epoch=epoch) == B.EXIT_REFUSED, (case, cmd)
    assert not env.out.exists() and not env.work.exists()


@pytest.mark.parametrize("what", ["physical", "commit", "cap-over-lane", "lane-shrunk", "no-cap"])
def test_headroom_refused(env, monkeypatch, what):
    no_start(monkeypatch)
    cap = 1536 * 2 ** 20
    if what == "physical":
        monkeypatch.setattr(B, "host_memory", lambda: dict(physical=30 * GiB + cap - 1, commit=300 * GiB))
    elif what == "commit":
        monkeypatch.setattr(B, "host_memory", lambda: dict(physical=200 * GiB, commit=12 * GiB + cap - 1))
    elif what == "lane-shrunk":
        env.write_state(good_state(per_lane_GiB=1))
    if what == "cap-over-lane":
        assert env.main("run", *RUN4, cap="2049") == B.EXIT_REFUSED
    elif what == "no-cap":
        assert env.main("run", *RUN4, cap=None) == B.EXIT_REFUSED
    else:
        assert env.main("run", *RUN4) == B.EXIT_REFUSED
    assert not env.out.exists()


def test_news_watch_sees_a_newer_epoch_and_a_lost_release(env):
    rel, pos = B.find_release(EPOCH)
    w = B.NewsWatch(EPOCH, rel, pos)
    assert w.lost() is None
    with open(env.news, "a", encoding="utf-8") as f:
        f.write("18 Dec 14:50 UTC | mgr-world mgr-world general CPU_OPEN 20261218T145000000Z live.\n")
    assert "newer" in w.lost()
    env.write_news(["18 Dec 14:06 UTC | someone | nothing here, and longer than the release line was " * 3])
    assert "no longer" in B.NewsWatch(EPOCH, rel, 0).lost()


# ------------------------------------------------------------------------------------------- roots
def test_out_root_under_a_published_root_refused(env, monkeypatch):
    import _winapi
    no_start(monkeypatch)
    _winapi.CreateJunction(str(env.map / "v002"), str(env.map / "v003-bake-j"))
    bad_outs = [env.map / "v003" / "v003-bake", env.map / "v003-bake" / ".." / "v002", env.map / "v002",
                env.map / "v003-sample", env.map / "v003-bake-j", env.map / "v003-bakery", env.tmp / "v003-bake",
                env.map / "v003-bake-x" / "deeper"]
    for o in bad_outs:
        assert env.main("run", *RUN4, out=o) == B.EXIT_REFUSED, o
    for w in [env.tmp / "elsewhere" / "v003-bake", env.workp / "v003", env.map / "v003-bake-w"]:
        assert env.main("run", *RUN4, work=w) == B.EXIT_REFUSED, w
    assert sorted(p.name for p in (env.map / "v002").iterdir()) == ["keep.txt"]
    assert not (env.map / "v003" / "v003-bake").exists()


def test_two_commands_on_one_work_root_refused(env):
    with B.root_locks(env.work):                              # another command holds the work root
        assert env.main("run", *RUN4, out=env.map / "v003-bake-other") == B.EXIT_REFUSED
    assert not (env.map / "v003-bake-other").exists() or not (env.map / "v003-bake-other" / "ledger.jsonl").exists()
    assert env.main("run", "--face", "0", "--ti", "10:11", "--tj", "20:21", "--no-coarsen") == B.EXIT_OK
    # a second out root on the same work root, one after the other: refused by work.json
    assert env.main("run", "--face", "0", "--ti", "11:12", "--tj", "20:21", out=env.map / "v003-bake-other") == B.EXIT_REFUSED
    assert env.status()["status"] == "refused" and "serves another out root" in env.status()["reason"]


# ------------------------------------------------------------------------------------------- children outside the job
@pytest.mark.parametrize("role", ["worker", "prep-region", "coarsen", "verify", "supervise", "probe"])
def test_direct_child_without_supervisor_refused(env, monkeypatch, role):
    no_start(monkeypatch)
    if role in ("worker", "supervise", "probe"):              # children only; prep-region, coarsen and verify bare
        bare = [role, "--epoch", EPOCH, "--cap", "1536", "--out", str(env.out), "--work", str(env.work)]
        assert B.main(bare + (["--tiles", "0/20_10", "--wid", "w"] if role == "worker" else [])) == B.EXIT_REFUSED
    run = env.work / "runs" / "forged"
    run.mkdir(parents=True)
    t = dict(run="forged", nonce="n" * 32, epoch=EPOCH, release=B.find_release(EPOCH)[0], newsPos=0,
             job="Local\\tat-bake-forged-job", out=str(env.out), work=str(env.work), cap=2 ** 30, args={})
    (run / "ticket.json").write_text(json.dumps(t))
    argv = [role, "--epoch", EPOCH, "--nonce", "n" * 32, "--ticket", str(run / "ticket.json"), "--generation", "g" * 64,
            "--tiles", "0/20_10", "--wid", "w"] if role == "worker" else [
        role, "--epoch", EPOCH, "--nonce", "n" * 32, "--ticket", str(run / "ticket.json")]
    assert B.main(argv) == B.EXIT_REFUSED
    assert not env.out.exists() and sorted(p.name for p in run.iterdir()) == ["ticket.json"]


def test_child_in_the_job_still_refuses_a_lost_state(env):
    """Inside a real job with a true ticket, a worker is admitted only while the state admits the epoch."""
    run = env.work / "runs" / "real"
    run.mkdir(parents=True)
    nonce = "r" * 32
    job = jobcap.Job(256 * 2 ** 20, f"Local\\tat-bake-test-{os.getpid()}-{time.time_ns()}")
    rel, pos = B.find_release(EPOCH)
    t = dict(run="real", nonce=nonce, epoch=EPOCH, release=rel, newsPos=pos, job=job.name, out=str(env.out),
             work=str(env.work), cap=2 ** 30, args={})
    (run / "ticket.json").write_text(json.dumps(t))
    argv = [sys.executable, "-I", str(env.child), "worker", "--epoch", EPOCH, "--nonce", nonce, "--ticket",
            str(run / "ticket.json"), "--generation", "g" * 64, "--tiles", "0/20_10", "--wid", "w"]
    try:
        env.write_state(good_state(phase="FREEZE"))
        assert job.spawn(argv, env=B.child_env()).wait(60) == B.EXIT_REFUSED
        env.write_state(good_state())
        assert job.spawn(argv, env=B.child_env()).wait(60) == B.EXIT_PIN      # admitted; then no generation: refuses
        assert job.wait_zero(10)
    finally:
        job.terminate()
        job.close()


# ------------------------------------------------------------------------------------------- the guard
def started(env, n):
    """n tiles begun, and (when the fakes make them) their workers' grandchildren running."""
    starts = sum(1 for r in env.ledger() if r.get("event") == "start")
    grand = sum(1 for k, _ in env.children() if k == "grandchild")
    return starts >= n and (not env.cfg.get("grandchild") or grand >= n)


def flip_when(env, starts, change):
    seen = {}

    def tick(ctx):
        if "t" in seen or not started(env, starts):
            return
        seen["active"] = ctx["job"].active()
        change()
        seen["t"] = time.monotonic()
    return tick, seen


def assert_drained(env, code, seen, bound=6.0):
    st = env.status()
    assert st["exit"] == code and st["status"] == B.STATUS[code]
    assert st["zeroVerified"] is True and st["activeAfterDrain"] == 0
    zero = [x for x in B.TIMELINE if x[0] == "zero"][0][2]
    assert zero - seen["t"] < bound, zero - seen["t"]
    assert order_ok(), B.TIMELINE
    assert all_dead(env) == []
    assert locks_free(env)


CHANGES = {
    "freeze": lambda e: e.write_state(good_state(phase="FREEZE")),
    "new-epoch": lambda e: e.write_state(good_state(epoch="20261218T150000000Z", issued_utc="2026-12-18T15:00:00.000Z")),
    "deleted": lambda e: e.state.unlink(),
    "news-freeze": lambda e: open(e.news, "a").write("18 Dec 15:00 UTC | mgr-world mgr-world FREEZE 20261218T150000000Z\n"),
}


@pytest.mark.parametrize("change", sorted(CHANGES))
def test_freeze_with_full_slots_kills_the_whole_tree(env, monkeypatch, change):
    env.set_cfg(sleep=3.0, grandchild=True)
    tick, seen = flip_when(env, 2, lambda: CHANGES[change](env))
    monkeypatch.setattr(B, "WARDEN_TICK", tick)
    code = env.main("run", "--face", "0", "--ti", "10:14", "--tj", "20:21", "--workers", "2", "--batch", "2")
    assert code == B.EXIT_STOPPED
    assert seen["active"] >= 5                                # supervisor, two workers, two grandchildren
    assert_drained(env, code, seen)
    assert not [r for r in env.ledger() if r.get("event") == "tile"]
    assert sum(1 for k, _ in env.children() if k == "grandchild") == 2


def test_freeze_with_an_empty_queue_kills_the_whole_tree(env, monkeypatch):
    env.set_cfg(sleep=3.0, grandchild=True)
    tick, seen = flip_when(env, 1, lambda: env.write_state(good_state(phase="FREEZE")))
    monkeypatch.setattr(B, "WARDEN_TICK", tick)
    code = env.main("run", "--face", "0", "--ti", "10:12", "--tj", "20:21", "--workers", "2", "--batch", "2")
    assert code == B.EXIT_STOPPED                             # one batch: the queue was empty when the state changed
    assert_drained(env, code, seen)


def test_a_worker_rechecks_the_state_before_each_tile(env, monkeypatch):
    env.set_cfg(sleep=1.5, poll=60)                           # the supervisor's own poll will not see it in time
    monkeypatch.setattr(B, "state_lost", lambda epoch, cap: (None, good_state()))   # nor the warden's
    tick, seen = flip_when(env, 1, lambda: env.write_state(good_state(phase="FREEZE")))
    monkeypatch.setattr(B, "WARDEN_TICK", tick)
    code = env.main("run", "--face", "0", "--ti", "10:13", "--tj", "20:21", "--workers", "1", "--batch", "3")
    assert code == B.EXIT_STOPPED
    ev = [(r["event"], r.get("tile")) for r in env.ledger() if r.get("event") in ("start", "tile", "stopped")]
    assert ev[:3] == [("start", "7/0/20_10"), ("tile", "7/0/20_10"), ("stopped", "7/0/20_11")]
    assert "FREEZE" in [r for r in env.ledger() if r.get("event") == "stopped"][0]["reason"]
    assert env.status()["zeroVerified"]


def test_the_warden_interrupted_drains_then_unlocks(env, monkeypatch):
    env.set_cfg(sleep=3.0, grandchild=True)
    seen = {}

    def tick(ctx):                                            # Ctrl+C reaches the warden while a tile is being made
        if started(env, 1):
            seen["t"] = time.monotonic()
            raise KeyboardInterrupt
    monkeypatch.setattr(B, "WARDEN_TICK", tick)
    code = env.main("run", "--face", "0", "--ti", "10:12", "--tj", "20:21", "--workers", "1", "--batch", "2")
    assert code == B.EXIT_INTERRUPTED
    assert_drained(env, code, seen)
    assert not [r for r in env.ledger() if r.get("event") == "tile"]


def test_the_deadline_stops_and_drains(env, monkeypatch):
    env.set_cfg(sleep=2.0)
    seen = {}
    code = env.main("run", "--face", "0", "--ti", "10:16", "--tj", "20:21", "--workers", "1", "--batch", "6",
                    "--deadline-min", "0.12")
    assert code == B.EXIT_DEADLINE
    seen["t"] = [x for x in B.TIMELINE if x[0] == "terminate"][0][2]
    assert_drained(env, code, seen)


# ------------------------------------------------------------------------------------------- no retry
def test_memory_error_after_the_first_tile_is_not_retried(env):
    env.set_cfg(faults={"7/0/20_11": "memory"})
    code = env.main("run", "--face", "0", "--ti", "10:13", "--tj", "20:21", "--workers", "1", "--batch", "3")
    assert code == B.EXIT_FAILED
    led = env.ledger()
    starts = [r["tile"] for r in led if r.get("event") == "start"]
    assert starts == ["7/0/20_10", "7/0/20_11"]               # once each; the third never begun
    assert [r["tile"] for r in led if r.get("event") == "tile"] == ["7/0/20_10"]
    assert "MemoryError" in [r for r in led if r.get("event") == "fail"][0]["error"]
    assert [k for k, _ in env.children()].count("worker") == 1  # no worker after the failure
    st = env.status()
    assert st["status"] == "failed" and "nothing is retried" in st["reason"] and st["zeroVerified"]


def test_a_child_interrupted_ends_the_run_without_retry(env):
    env.set_cfg(faults={"7/0/20_11": "interrupt"})
    code = env.main("run", "--face", "0", "--ti", "10:13", "--tj", "20:21", "--workers", "1", "--batch", "3")
    assert code == B.EXIT_INTERRUPTED
    assert [r["tile"] for r in env.ledger() if r.get("event") == "start"] == ["7/0/20_10", "7/0/20_11"]
    assert [k for k, _ in env.children()].count("worker") == 1
    assert env.status()["zeroVerified"]


def test_a_failed_coarsen_fails_the_run(env):
    env.set_cfg(coarsenFail=True)
    code = env.main("run", *RUN4)
    assert code == B.EXIT_FAILED
    st = env.status()
    assert st["status"] == "failed" and "coarsen exited" in st["reason"] and st["zeroVerified"]
    assert len([r for r in env.ledger() if r.get("event") == "tile"]) == 4
    assert [r for r in env.ledger() if r.get("event") == "fail" and r.get("what") == "coarsen"]


# ------------------------------------------------------------------------------------------- the generation
@pytest.mark.parametrize("what", ["input", "code"])
def test_a_code_or_input_change_refuses_the_resume(env, what):
    assert env.main("run", "--face", "0", "--ti", "10:12", "--tj", "20:21", "--no-coarsen") == B.EXIT_OK
    before = (env.out / "ledger.jsonl").read_bytes()
    tiles = {p: p.read_bytes() for p in (env.out / "tiles").rglob("*.*")}
    assert env.main("run", "--face", "0", "--ti", "10:12", "--tj", "20:21") == B.EXIT_REFUSED   # no --resume
    if what == "input":
        env.input.write_bytes(b"input two")
    else:
        (env.tmp / "mods" / "fakemod.py").write_text("VERSION = 2\n")
    assert env.main("run", "--face", "0", "--ti", "10:13", "--tj", "20:21", "--resume") == B.EXIT_REFUSED
    st = env.status()
    assert st["status"] == "refused" and "code or inputs changed" in st["reason"]
    assert (what == "input" and "inputs:" in st["reason"]) or (what == "code" and "fakemod.py" in st["reason"])
    after = (env.out / "ledger.jsonl").read_bytes()
    assert after.startswith(before) and b'"event":"tile"' not in after[len(before):]
    assert {p: p.read_bytes() for p in (env.out / "tiles").rglob("*.*")} == tiles


def test_closure_drift_names_an_unpinned_or_changed_module():
    seen = set()
    mods = {k: B.sha256(p) for k, p in B.module_files().items()}
    cl = dict(modules=dict(mods), packages=B.packages())
    assert B.closure_drift(cl, seen) == []
    k = "world:planet/v003.py"
    cl["modules"][k] = "0" * 64
    assert any("v003.py" in x for x in B.closure_drift(cl, set()))
    del cl["modules"][k]
    assert any("not in the generation" in x for x in B.closure_drift(cl, set()))


# ------------------------------------------------------------------------------------------- tiles on disk
def _tile_bytes(root, L, f, tj, ti):
    return {k: (Path(root) / v003.tile_name(L, f, tj, ti, k)).read_bytes() for k in v003.FILES}


@pytest.mark.parametrize("had", [True, False])
def test_a_restart_between_replacements_rolls_back(tmp_path, monkeypatch, had):
    lg = B.Ledger(tmp_path)
    key = "k" * 64
    if had:
        B.commit_tile(tmp_path, lg, key, 7, 0, 3, 4, synthetic_coded(1), dict(event="tile"))
        old = _tile_bytes(tmp_path, 7, 0, 3, 4)
    n_lines = len(lg.path.read_bytes().splitlines()) if lg.path.exists() else 0

    class Killed(Exception):
        pass

    def hook(n, j):
        if n == 2:
            raise Killed
    monkeypatch.setattr(B, "REPLACE_HOOK", hook)
    with pytest.raises(Killed):
        B.commit_tile(tmp_path, lg, key, 7, 0, 3, 4, synthetic_coded(2), dict(event="tile"))
    monkeypatch.setattr(B, "REPLACE_HOOK", None)
    assert len(list((tmp_path / "journal").glob("*.json"))) == 1   # mixed files on disk, the journal names them
    rec = B.recover(tmp_path, lg)
    assert rec["rolledBack"] == ["7/0/3_4"] and not list((tmp_path / "journal").glob("*"))
    assert not [d for d in (tmp_path / "stage").glob("*/*")]
    if had:
        assert _tile_bytes(tmp_path, 7, 0, 3, 4) == old          # the last good tile, whole
        idx, _ = lg.index()
        assert B.is_done(tmp_path, lg.at(idx["7/0/3_4"]), key)
    else:
        assert not list((tmp_path / "tiles").rglob("*.*"))
    assert [json.loads(x)["event"] for x in lg.path.read_bytes().splitlines()[n_lines:]] == ["rollback"]


def test_a_commit_killed_after_its_ledger_line_is_finished_forward(tmp_path, monkeypatch):
    lg = B.Ledger(tmp_path)
    real = B.finish
    monkeypatch.setattr(B, "finish", lambda root, j: None)      # killed before the stage and journal went
    new, _, _ = B.commit_tile(tmp_path, lg, "k" * 64, 7, 0, 3, 4, synthetic_coded(2), dict(event="tile"))
    monkeypatch.setattr(B, "finish", real)
    assert B.recover(tmp_path, lg)["forward"] == ["7/0/3_4"]
    assert {k: B.sha256(tmp_path / v003.tile_name(7, 0, 3, 4, k)) for k in v003.FILES} == new


def test_a_worker_killed_between_replacements_then_resume_rolls_back(env):
    assert env.main("run", "--face", "0", "--ti", "10:12", "--tj", "20:21", "--no-coarsen") == B.EXIT_OK
    first = {r["tile"]: r["files"] for r in env.ledger() if r.get("event") == "tile"}
    p = env.out / v003.tile_name(7, 0, 20, 10, "m.png")
    p.write_bytes(b"spoiled")                                 # so the resume remakes it
    env.set_cfg(faults={"7/0/20_10": "crash-replace"})
    assert env.main("run", "--face", "0", "--ti", "10:12", "--tj", "20:21", "--resume", "--no-coarsen") == B.EXIT_FAILED
    assert len(list((env.out / "journal").glob("*.json"))) == 1
    env.set_cfg(faults={})
    assert env.main("run", "--face", "0", "--ti", "10:12", "--tj", "20:21", "--resume", "--no-coarsen") == B.EXIT_OK
    led = env.ledger()
    assert [r["tile"] for r in led if r.get("event") == "rollback"] == ["7/0/20_10"]
    last = {r["tile"]: r["files"] for r in led if r.get("event") == "tile"}
    assert last == first                                      # remade to the same bytes
    assert not list((env.out / "journal").glob("*.json"))


# ------------------------------------------------------------------------------------------- a whole run
def test_a_run_completes_coarsens_resumes_and_verifies(env):
    assert env.main("run", *RUN4) == B.EXIT_OK
    st = env.status()
    assert st["status"] == "complete" and st["zeroVerified"] and order_ok() and all_dead(env) == []
    assert st["peakJobMB"] and st["peakJobMB"] < 512
    idx, _ = B.Ledger(env.out).index()
    assert sorted(idx) == ["6/0/10_5", "7/0/20_10", "7/0/20_11", "7/0/21_10", "7/0/21_11"]
    meta = json.loads((env.out / "bake.json").read_text())
    assert "world:planet/bake_v003.py" in meta["closure"]["modules"] and str(env.input) in meta["closure"]["inputs"]
    # resume: a spoiled file is found by re-hashing and only that tile is remade, to the same bytes
    n = len(env.ledger())
    (env.out / v003.tile_name(7, 0, 21, 11, "m.png")).write_bytes(b"spoiled")
    assert env.main("run", *RUN4, "--resume") == B.EXIT_OK
    new = env.ledger()[n:]
    assert [r["tile"] for r in new if r.get("event") == "tile"] == ["7/0/21_11"]
    assert not [r for r in new if r.get("event") == "coarse"]
    assert env.main("verify") == B.EXIT_OK
    rep = json.loads((env.out / "verify.json").read_text())
    assert rep["passes"] and rep["decoded"] == 5 and rep["joinPairs"] == dict(within=4, faceEdge=0)


def test_snapshot_is_admitted_and_checks_its_content(env):
    assert env.main("snapshot") == B.EXIT_OK
    res = env.status()["result"]
    entry = Path(res["snapshot"])
    assert entry.exists() and len((entry.parent / "COMMIT").read_text().strip()) == 40
    assert env.main("snapshot") == B.EXIT_OK and env.status()["result"]["reused"]
    (entry.parent / "v003.py").write_text("# changed\n" + (entry.parent / "v003.py").read_text())
    assert env.main("snapshot") == B.EXIT_REFUSED
    assert "differs planet/v003.py" in env.status()["reason"]


def test_jobcap_kills_the_tree_and_counts_zero():
    job = jobcap.Job(128 * 2 ** 20, f"Local\\tat-bake-jobtest-{os.getpid()}-{time.time_ns()}")
    try:
        p = job.spawn([sys.executable, "-I", "-c",
                       "import subprocess, sys, time; subprocess.Popen([sys.executable, '-I', '-c', "
                       "'import time; time.sleep(300)']); time.sleep(300)"])
        t0 = time.monotonic()
        want = 4 if Path(sys.executable).parent.name == "Scripts" else 2     # a venv's python.exe starts the real one
        while job.active() < want and time.monotonic() - t0 < 20:
            time.sleep(0.05)
        time.sleep(0.3)
        assert job.active() == want and p.pid in job.pids()
        assert not jobcap.member_of(job.name)                   # this process is not in it
        job.terminate(7)
        assert job.wait_zero(10) and p.wait(10) == 7
        info = jobcap._Extended()
        assert jobcap._k.QueryInformationJobObject(job.h, 9, jobcap.ctypes.byref(info), jobcap.ctypes.sizeof(info), None)
        assert info.JobMemoryLimit == 128 * 2 ** 20 and info.Basic.LimitFlags & jobcap.FLAGS == jobcap.FLAGS
        assert not info.Basic.LimitFlags & (jobcap.LIMIT_BREAKAWAY_OK | jobcap.LIMIT_SILENT_BREAKAWAY_OK)
    finally:
        job.close()


needs_inputs = pytest.mark.skipif(not (P.R4096 / "sand.npy").exists() or not (P.PHYSICS_DIR / "tile_physics.py").exists(),
                                  reason="the planet's 2 km fields or the physics lane not on this machine")


def gen_like(face, ti, tj):
    """A smooth synthetic gen_record of a tile, a function of the face's global index only."""
    n = T + 2 * B.HALO
    i = ti * T - B.HALO + np.arange(n)
    j = tj * T - B.HALO + np.arange(n)
    I, J = np.meshgrid(i.astype(np.float64), j.astype(np.float64))
    h = 400.0 + 300.0 * np.sin(I / 700.0) * np.cos(J / 900.0) + 25.0 * face
    g = np.stack([0.5 + 0.4 * np.sin(I / (300.0 + 40 * k) + k) * np.cos(J / (500.0 + 30 * k)) for k in range(11)], -1)
    a = np.stack([0.5 + 0.5 * np.sin(I / 2000.0 + k) for k in range(7)], -1)
    return dict(height=h.astype(np.float32), ground=g.astype(np.float32), areas=a.astype(np.float32),
                bed=((I // 64) % 5).astype(np.uint8), area=np.argmax(a, -1).astype(np.uint8),
                la=(5.0 + 2.0 * np.sin(I / 400.0) * np.sin(J / 450.0)).astype(np.float32),
                i0=int(i[0]), j0=int(j[0]), face=face)


@needs_inputs
def test_publish_tile_is_deterministic():
    I = P.Inputs(P.load_recipe())
    a = P.publish_tile(P.as_tile(gen_like(0, 76, 112), 0), None, I)
    b = P.publish_tile(P.as_tile(gen_like(0, 76, 112), 0), None, I)
    for kind in v003.FILES:
        assert np.array_equal(a[0][kind], b[0][kind]), kind
    assert a[1]["samples"]["generated"] == T * T


@needs_inputs
def test_the_real_maker_declares_inputs_that_exist():
    files, dirs = B.Maker.inputs(None)
    names = {Path(f).name for f in files}
    assert {"height.npy", "masks.npy", "meta.json", "flow.npy", "sand.npy", "wind1_east.npy", "planet.json",
            "dunes.json", "tile_physics.py"} <= names
    assert all(Path(f).exists() for f in files) and [Path(d).name for d in dirs] == ["v002"]
    assert set(B.Maker.imports()) >= {"landform", "publish_v003"}
