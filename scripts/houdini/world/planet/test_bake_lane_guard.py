"""Inert Job, dashboard and lease controls. Does not import the bake driver."""

import argparse
from contextlib import closing
import json
import os
from pathlib import Path
import sys
import tempfile
import time


sys.path.insert(0, str(Path(__file__).resolve().parent))
import bake_lane_guard as guard
import jobcap


EPOCH = "20261218T140553566Z"
STATE = dict(
    guard.POLICY,
    phase="CPU_OPEN",
    epoch=EPOCH,
    issued_utc="2026-12-18T14:05:53.566Z",
    reason="General capped CPU scope for inert fixture.",
)
WORKER = """
import json, os, pathlib, subprocess, sys, time
child = subprocess.Popen([sys.executable, '-I', '-B', '-c', 'import time; time.sleep(20)'])
pathlib.Path(sys.argv[1]).write_text(json.dumps([os.getpid(), child.pid]), encoding='utf-8')
time.sleep(20)
"""


def run(root, case):
    temp = Path(tempfile.gettempdir()).resolve(strict=True)
    if (root.resolve(strict=True).parent != temp or not root.name.startswith("tat-bake-guard-")
            or root.is_symlink() or root.is_junction() or not root.is_dir() or next(root.iterdir(), None)):
        raise guard.GateError("inert fixture needs an empty tat-bake-guard-* directory directly under TEMP")
    state_path = root / "dashboard.json"
    state_path.write_text(json.dumps(STATE), encoding="utf-8")
    events = root / "events.jsonl"

    def note(name, **fields):
        with events.open("a", encoding="utf-8") as out:
            out.write(json.dumps(dict(event=name, monotonic_ns=time.monotonic_ns(), **fields)) + "\n")

    def check():
        if guard.dashboard(state_path)["epoch"] != EPOCH:
            raise guard.GateError("fixture lost its epoch")
        guard.headroom(jobcap.host_memory())

    check()
    with guard.lane_lease(root) as lease:
        lease.arm(f"inert-{os.getpid()}")
        with closing(jobcap.Job(128 << 20, f"Local\\tat-bake-inert-{os.getpid()}")) as job:
            note("admitted", limit=job.limit, case=case)
            expected = 2 if case == "freeze" else 1
            ready = [root / f"ready-{i}.json" for i in range(expected)]
            processes, observed = [], []
            outcome = "failed"
            try:
                for path in ready:
                    check()
                    argv = [sys.executable, "-I", "-B", "-c", WORKER, str(path)]
                    processes.append(job.spawn(argv, before_resume=check))
                deadline = time.monotonic() + 8
                while time.monotonic() < deadline:
                    check()
                    if all(path.is_file() for path in ready):
                        observed = [json.loads(path.read_text(encoding="utf-8")) for path in ready]
                        break
                    time.sleep(0.05)
                if len(observed) != expected or set(job.pids()) != {pid for pair in observed for pid in pair}:
                    raise guard.GateError("fixture did not establish the complete contained child trees")
                note("ready", pairs=observed, active=job.active())
                if case == "freeze":
                    next_state = state_path.with_suffix(".stage")
                    next_state.write_text(json.dumps(dict(STATE, phase="FREEZE")), encoding="utf-8")
                    next_state.replace(state_path)
                    try:
                        check()
                    except guard.GateError as exc:
                        note("state-lost", reason=str(exc))
                    else:
                        raise guard.GateError("fixture FREEZE accepted")
                elif case == "contention":
                    try:
                        with guard.lane_lease(root):
                            pass
                    except guard.GateError as exc:
                        note("contention-refused", reason=str(exc))
                    else:
                        raise guard.GateError("competing lease accepted")
                outcome = "expected"
            finally:
                note("terminate", before=job.active())
                job.terminate()
                if not job.wait_zero(8):
                    raise guard.GateError("fixture Job did not drain")
                for proc in processes:
                    proc.wait(timeout=1)
                terminal = dict(case=case, outcome=outcome, pids=observed, active=job.active(),
                                total=int(job.accounting().TotalProcesses), peak_bytes=job.peak())
                note("zero", **terminal)
                lease.release_after_zero(job)
    note("lease-release")
    (root / "terminal.json").write_text(json.dumps(terminal, indent=2), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, required=True)
    parser.add_argument("--case", choices=("positive", "freeze", "contention"), required=True)
    args = parser.parse_args()
    run(args.root, args.case)
