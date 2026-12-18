"""Shared Windows bake containment and private transaction primitives."""

import contextlib
import os
import time

import jobcap


def start(job, argv, check, **kwargs):
    """Check authority before creation and again after suspended-process assignment."""
    check()
    return job.spawn(argv, before_resume=check, **kwargs)


def monitor(proc, check, deadline, interval, tick):
    """Return an exit only while authority and deadline still hold."""
    while True:
        tick()
        result = proc.poll()
        check()
        if time.monotonic() >= deadline:
            raise TimeoutError("the supervised deadline passed")
        if result is not None:
            return result
        time.sleep(interval)


def drain(job, lease, grace, status, record):
    """Terminate contained work and release the durable marker only after verified zero."""
    with contextlib.suppress(jobcap.JobError):
        job.terminate(status or 1)
    record("terminate", job.name)
    try:
        zero = job.wait_zero(grace)
        pending = job.pids()
        peak = job.peak()
        if not zero or pending or job.active():
            record("undrained", job.name)
            return False, pending, peak
        record("zero", job.name)
        lease.release_after_zero(job)
        job.close()
        return True, [], peak
    except Exception as exc:
        record("undrained", job.name)
        return False, [f"cannot verify contained drain: {exc}"], None


def replace_group(kinds, stage, finals, had, arm, commit, finish, check, after_replace):
    """A journaled private write. Readers require a separate generation seal."""
    check()
    arm()
    for number, kind in enumerate(kinds, 1):
        check()
        final = finals[kind]
        final.parent.mkdir(parents=True, exist_ok=True)
        if had[kind]:
            os.replace(final, stage / f"old.{kind}")
        os.replace(stage / f"new.{kind}", final)
        after_replace(number)
    check()
    offset = commit()
    finish()
    return offset
