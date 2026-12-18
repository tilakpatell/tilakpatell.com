"""Bounded host policy and one-writer lease shared by bake and inert checks."""

import contextlib
import datetime
import json
import os
from pathlib import Path


GIB = 1 << 30
POLICY = {
    "version": 1,
    "owner": "mgr-world",
    "heavy_authorized": False,
    "total_charge_GiB": 40,
    "per_lane_GiB": 2,
    "physical_floor_GiB": 30,
    "commit_floor_GiB": 12,
}
STATE_LIMIT = 4096


class GateError(RuntimeError):
    pass


def _pairs(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise GateError(f"duplicate dashboard key {key!r}")
        result[key] = value
    return result


def _constant(token):
    raise GateError(f"invalid dashboard number {token}")


def dashboard(path):
    try:
        with Path(path).open("rb") as stream:
            raw = stream.read(STATE_LIMIT + 1)
        if len(raw) > STATE_LIMIT:
            raise GateError("dashboard exceeds size limit")
        state = json.loads(raw.decode("utf-8"), object_pairs_hook=_pairs, parse_constant=_constant)
        if not isinstance(state, dict) or set(state) != POLICY.keys() | {"phase", "epoch", "issued_utc", "reason"}:
            raise GateError("unexpected dashboard schema")
        for key, expected in POLICY.items():
            if type(state[key]) is not type(expected) or state[key] != expected:
                raise GateError(f"unexpected dashboard policy {key}")
        issued = state["issued_utc"]
        if not isinstance(issued, str) or len(issued) != 24:
            raise GateError("unexpected dashboard issue time")
        utc = datetime.datetime.strptime(issued, "%Y-%m-%dT%H:%M:%S.%fZ")
        epoch = utc.strftime("%Y%m%dT%H%M%S") + f"{utc.microsecond // 1000:03d}Z"
        if state["epoch"] != epoch:
            raise GateError("dashboard epoch does not match issue time")
        if not isinstance(state["reason"], str) or not state["reason"].strip():
            raise GateError("missing dashboard scope")
        if state["phase"] != "CPU_OPEN" or "restrict" in state["reason"].casefold():
            raise GateError(f"dashboard phase {state['phase']!r} is not general CPU_OPEN")
        return state
    except (OSError, UnicodeError, ValueError) as exc:
        raise GateError(f"unreadable dashboard: {exc}") from exc


def headroom(host):
    """Conservatively charge the entire live reservation on every check."""
    for key, floor in (("physical", 30), ("commit", 12)):
        value = host.get(key)
        if type(value) is not int or value < (40 + floor) * GIB:
            raise GateError(f"host {key} below {floor} GiB after 40 GiB reservation")


class Lease:
    """Persist the armed marker until the caller has observed OS Job zero."""

    def __init__(self, root):
        self.marker = root / ".v003-bake-undrained"

    def arm(self, run_id):
        try:
            with self.marker.open("x", encoding="ascii") as stream:
                stream.write(run_id + "\n")
                stream.flush()
                os.fsync(stream.fileno())
        except OSError as exc:
            raise GateError(f"cannot arm the lane drain marker: {exc}") from exc

    def release_after_zero(self, job):
        if job is not None and (job.active() or job.pids()):
            raise GateError("cannot release lane while its Job is populated")
        self.marker.unlink()


@contextlib.contextmanager
def lane_lease(root):
    """Serialize all private bake roots in the single workspace lane."""
    if os.name != "nt":
        raise GateError("bake lane requires Windows containment")
    import msvcrt

    root = Path(root)
    if not root.is_dir() or root.is_symlink() or root.is_junction():
        raise GateError("invalid bake lane directory")
    path = root / ".v003-bake-lane.lock"
    if path.is_symlink() or path.is_junction():
        raise GateError("invalid bake lane lock")
    with path.open("a+b") as stream:
        stream.seek(0)
        try:
            msvcrt.locking(stream.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError as exc:
            raise GateError("another v003 bake holds the lane lease") from exc
        try:
            lease = Lease(root)
            if os.path.lexists(lease.marker):
                raise GateError("prior v003 bake drain is unverified")
            yield lease
        finally:
            stream.seek(0)
            msvcrt.locking(stream.fileno(), msvcrt.LK_UNLCK, 1)
