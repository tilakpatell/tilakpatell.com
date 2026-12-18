"""Private inert adapter for the bake's shared Windows Job and transaction code."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import stat
import subprocess
import sys
import tempfile
import time
import types

if __name__ == "__main__" and not (
    sys.flags.isolated and sys.flags.no_site and sys.flags.dont_write_bytecode
):
    raise RuntimeError("the inert fixture requires python -I -S -B")

HERE = Path(__file__).resolve().parent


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
guard = pinned_sibling("bake_lane_guard", "54d4c42f297301b379aba3b5d17f8cfeb53089a6bed5ed781aca2bdc4d6db24f")
ward = pinned_sibling("bake_containment", "1adbb867c98393c33014fc9cac926a48377a49934dc003035cb87113a478fa3a")


CASES = ("positive", "freeze", "contention", "deadline", "exit-freeze", "sync-freeze")
EPOCH = "20000101T000000000Z"
STATE = dict(guard.POLICY, epoch=EPOCH, issued_utc="2000-01-01T00:00:00.000Z",
             phase="CPU_OPEN", reason="Private inert fixture")
KINDS = ("height", "bed", "mask")
OUTER_LIMIT = 2 << 30
INNER_LIMIT = 256 << 20
LIVE_STATE = Path("C:/Users/tilak/tatooine-master/notes/orders/render-state.json")
PRIVATE_RELEASE = b"INERT FIXTURE ONLY 20000101T000000000Z\n"
SOURCE_FILES = ("bake_v003.py", "jobcap.py", "bake_lane_guard.py",
                "bake_containment.py", "test_bake_containment.py")
SOURCE_LIMIT = 256 << 10


class FixtureFreeze(Exception):
    """The separate controller has closed the private fixture dashboard."""


def check_live(epoch):
    if not epoch or guard.dashboard(LIVE_STATE)["epoch"] != epoch:
        raise guard.GateError("live fixture admission epoch changed")


def private_root(path, empty=False):
    temp = Path(tempfile.gettempdir()).resolve(strict=True)
    path = path.absolute()
    if (path.parent != temp or not path.name.startswith("tat-bake-guard-")
            or not path.is_dir() or has_alias(path)
            or (empty and next(path.iterdir(), None) is not None)):
        raise guard.GateError("expected a private fixture directory directly under TEMP")
    if not empty:
        for name in ("shared", "work-a", "stage", "final"):
            child = path / name
            if not child.is_dir() or has_alias(child):
                raise guard.GateError(f"unsafe fixture directory: {name}")
    return path


def has_alias(path):
    attributes = getattr(path.lstat(), "st_file_attributes", 0)
    return bool(attributes & stat.FILE_ATTRIBUTE_REPARSE_POINT) or path.resolve(strict=True) != path


def content(path, limit):
    if has_alias(path):
        raise guard.GateError(f"unsafe reviewed source: {path.name}")
    with path.open("rb") as stream:
        raw = stream.read(limit + 1)
    if len(raw) > limit:
        raise guard.GateError(f"oversized reviewed source: {path.name}")
    return raw


def verify_source(manifest_sha):
    manifest = HERE / "manifest.json"
    raw = content(manifest, 4096)
    if hashlib.sha256(raw).hexdigest() != manifest_sha:
        raise guard.GateError("reviewed manifest digest mismatch")
    pins = json.loads(raw)
    if not isinstance(pins, dict) or set(pins) != set(SOURCE_FILES):
        raise guard.GateError("unexpected reviewed source closure")
    for name in SOURCE_FILES:
        data = content(HERE / name, SOURCE_LIMIT)
        if pins[name] != {"sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data)}:
            raise guard.GateError(f"reviewed source changed: {name}")


def require_payload(path, expected):
    if has_alias(path):
        raise guard.GateError(f"unsafe fixture payload: {path.name}")
    with path.open("rb") as stream:
        if stream.read(len(expected) + 1) != expected:
            raise guard.GateError(f"unexpected fixture payload: {path.name}")


def check_release(root):
    require_payload(root / "release.txt", PRIVATE_RELEASE)


def record(path, value):
    temp = path.with_suffix(path.suffix + ".stage")
    with temp.open("x", encoding="utf-8") as stream:
        json.dump(value, stream, separators=(",", ":"))
        stream.flush()
        os.fsync(stream.fileno())
    temp.replace(path)


def read(path):
    if has_alias(path):
        raise guard.GateError("unsafe private fixture receipt")
    with path.open("rb") as stream:
        raw = stream.read(4097)
    if len(raw) > 4096:
        raise guard.GateError("fixture receipt oversized")
    return json.loads(raw)


def wait_for(path, check):
    deadline = time.monotonic() + 8
    while not path.is_file():
        check()
        if time.monotonic() >= deadline:
            raise TimeoutError(f"fixture barrier {path.name} timed out")
        time.sleep(.02)


def controller(root, case, name, outer, epoch, manifest):
    check_live(epoch)
    root = private_root(root)
    jobcap.verify_enclosing(outer, OUTER_LIMIT, os.getppid())
    jobcap.verify_current(name, INNER_LIMIT)
    verify_source(manifest)
    check_release(root)
    wait_for(root / "trigger.json", lambda: check_live(epoch))
    check_live(epoch)
    if case == "contention":
        try:
            with guard.lane_lease(root / "shared"):
                (root / "work-b").mkdir()
        except guard.GateError:
            record(root / "controller.json", {"outcome": "contention-refused", "pid": os.getpid()})
        else:
            raise guard.GateError("second process entered the shared lease")
    else:
        record(root / "dashboard.json", dict(STATE, phase="FREEZE"))
        record(root / "controller.json", {"outcome": "state-frozen", "pid": os.getpid()})


def worker(root, name, outer, epoch, manifest):
    check_live(epoch)
    root = private_root(root)
    jobcap.verify_enclosing(outer, OUTER_LIMIT, os.getppid())
    jobcap.verify_current(name, INNER_LIMIT)
    verify_source(manifest)
    check_release(root)
    argv = [sys.executable, "-I", "-S", "-B", "-c", "import time; time.sleep(20)"]
    children = [subprocess.Popen(argv) for _ in range(3)]
    record(root / "ready.json", {"worker": os.getpid(), "descendants": [p.pid for p in children]})
    time.sleep(20)


def run(root, case, outer, epoch, manifest):
    check_live(epoch)
    outer_limit = jobcap.verify_enclosing(outer, OUTER_LIMIT, os.getppid())
    verify_source(manifest)
    root = private_root(root, empty=True)
    for component in ("shared", "work-a", "stage", "final"):
        (root / component).mkdir()
    with (root / "release.txt").open("xb") as stream:
        stream.write(PRIVATE_RELEASE)
    record(root / "dashboard.json", STATE)
    notes = []

    def note(event, **fields):
        notes.append(dict(event=event, ns=time.monotonic_ns(), **fields))

    def check():
        check_live(epoch)
        if jobcap.verify_enclosing(outer, OUTER_LIMIT, os.getppid()) != outer_limit:
            raise guard.GateError("fixture outer Job changed")
        check_release(root)
        try:
            state = guard.dashboard(root / "dashboard.json")
        except guard.GateError:
            if read(root / "dashboard.json") == dict(STATE, phase="FREEZE"):
                raise FixtureFreeze from None
            raise
        if state["epoch"] != EPOCH:
            raise guard.GateError("fixture epoch changed")
        guard.headroom(jobcap.host_memory())

    def barrier():
        record(root / "trigger.json", {"case": case})
        wait_for(root / "controller.json", lambda: check_live(epoch))
        note("controller", **read(root / "controller.json"))

    def replace_stage():
        stage = root / "stage"
        finals = {kind: root / "final" / kind for kind in KINDS}
        for kind, final in finals.items():
            final.write_bytes(("old:" + kind).encode("ascii"))
            (stage / f"new.{kind}").write_bytes(("new:" + kind).encode("ascii"))

        def after_replace(number):
            note("replaced", number=number)
            if number == 1 and case == "sync-freeze":
                barrier()

        def finish():
            for kind in KINDS:
                (stage / f"old.{kind}").unlink()
            (root / "journal.json").unlink()

        ward.replace_group(
            KINDS, stage, finals, dict.fromkeys(KINDS, True),
            lambda: record(root / "journal.json", {"armed": True}),
            lambda: record(root / "ledger.json", {"committed": True}),
            finish, check, after_replace,
        )

    def child_argv(role, name):
        return [sys.executable, "-I", "-S", "-B", str(Path(__file__).resolve()),
                "--root", str(root), "--case", case, "--role", role, "--job", name,
                "--outer-job", outer, "--live-epoch", epoch, "--manifest-sha256", manifest]

    check()
    with guard.lane_lease(root / "shared") as lease:
        lease.arm(f"test-{os.getpid()}")
        name = f"Local\\tat-bake-safety-inert-{os.getpid()}"
        job = jobcap.Job(INNER_LIMIT, name)
        outcome = "unverified"
        try:
            control = None
            if case in ("contention", "freeze", "exit-freeze", "sync-freeze"):
                control = ward.start(job, child_argv("controller", name), check)
                note("controller-start", pid=control.pid)
            if case in ("freeze", "contention", "deadline"):
                if case == "deadline":
                    ended = ward.start(job, [sys.executable, "-I", "-S", "-B", "-c", "pass"], check)
                    if ended.wait(timeout=5) != 0:
                        raise guard.GateError("expected a real exit-zero for the deadline race")
                    try:
                        ward.monitor(ended, check, time.monotonic() - .001, .02, lambda: None)
                    except TimeoutError as exc:
                        if str(exc) != "the supervised deadline passed":
                            raise
                        note("deadline-refused-exit-zero", pid=ended.pid)
                    else:
                        raise guard.GateError("accepted exit zero after deadline")
                proc = ward.start(job, child_argv("worker", name), check)
                wait_for(root / "ready.json", check)
                ready = read(root / "ready.json")
                expected = {proc.pid, *ready["descendants"]}
                if control:
                    expected.add(control.pid)
                if ready["worker"] != proc.pid or len(ready["descendants"]) != 3 or set(job.pids()) != expected:
                    raise guard.GateError("unexpected active Job membership")
                note("batch-ready", pids=sorted(expected), active=job.active(), cap=INNER_LIMIT)
                triggered = False

                def tick():
                    nonlocal triggered
                    if not triggered and control:
                        triggered = True
                        barrier()
                        if case == "contention":
                            job.terminate(42)

                rc = ward.monitor(proc, check, time.monotonic() + (.15 if case == "deadline" else 8), .02, tick)
                if case != "contention" or rc != 42 or (root / "work-b").exists():
                    raise guard.GateError(f"unexpected monitored exit {rc}")
                outcome = "contention-refused"
            elif case == "exit-freeze":
                proc = ward.start(job, [sys.executable, "-I", "-S", "-B", "-c", "pass"], check)
                if proc.wait(timeout=5) != 0:
                    raise guard.GateError("fixture expected supervisor exit zero")
                note("exited-zero", pid=proc.pid)
                ward.monitor(proc, check, time.monotonic() + 8, .02, barrier)
                raise guard.GateError("accepted exited supervisor after FREEZE")
            else:
                if case == "positive":
                    proc = ward.start(job, [sys.executable, "-I", "-S", "-B", "-c", "pass"], check)
                    if ward.monitor(proc, check, time.monotonic() + 8, .02, lambda: None) != 0:
                        raise guard.GateError("positive supervisor did not exit zero")
                    note("exited-zero", pid=proc.pid)
                replace_stage()
                if case != "positive":
                    raise guard.GateError("committed during the sync FREEZE")
                for kind in KINDS:
                    require_payload(root / "final" / kind, ("new:" + kind).encode("ascii"))
                if read(root / "ledger.json") != {"committed": True} or (root / "journal.json").exists():
                    raise guard.GateError("positive completion lacked an exact ledger and clean journal")
                outcome = "complete"
        except TimeoutError as exc:
            if case != "deadline" or str(exc) != "the supervised deadline passed":
                raise
            outcome = "deadline"
        except FixtureFreeze:
            if case not in ("freeze", "exit-freeze", "sync-freeze"):
                raise
            if read(root / "dashboard.json")["phase"] != "FREEZE" or (root / "ledger.json").exists():
                raise
            if case == "sync-freeze":
                if not (root / "journal.json").is_file():
                    raise
                expect = (b"new:height", b"old:bed", b"old:mask")
                for kind, content in zip(KINDS, expect, strict=True):
                    require_payload(root / "final" / kind, content)
                note("partial-write-held")
            outcome = "freeze"
        finally:
            try:
                total = int(job.accounting().TotalProcesses)
            finally:
                zero, pending, peak = ward.drain(job, lease, 8, 1, lambda event, _: note(event))
            try:
                check_live(epoch)
            except guard.GateError:
                outcome = "live-state-lost"
            else:
                try:
                    verify_source(manifest)
                except (OSError, ValueError, guard.GateError):
                    outcome = "reviewed-source-lost"
            record(root / "terminal.json", dict(case=case, outcome=outcome, zero=zero,
                                               pending=pending, total=total, inner_peak=peak,
                                               outer_limit=outer_limit, manifest=manifest, events=notes))
            if not zero or pending or outcome in ("unverified", "live-state-lost", "reviewed-source-lost"):
                raise guard.GateError("fixture lacked a proved terminal result")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, required=True)
    parser.add_argument("--case", choices=CASES, required=True)
    parser.add_argument("--outer-job")
    parser.add_argument("--live-epoch", required=True)
    parser.add_argument("--manifest-sha256", required=True)
    parser.add_argument("--role", choices=("controller", "worker"))
    parser.add_argument("--job")
    args = parser.parse_args()
    if args.role == "controller":
        controller(args.root, args.case, args.job, args.outer_job, args.live_epoch, args.manifest_sha256)
    elif args.role == "worker":
        worker(args.root, args.job, args.outer_job, args.live_epoch, args.manifest_sha256)
    else:
        run(args.root, args.case, args.outer_job, args.live_epoch, args.manifest_sha256)
