"""Verify approved bake inputs before science imports and guarded writes."""

import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import stat

MANIFEST_MAX = 1 << 20
FILE_MAX = 65536
CHUNK = 1 << 20
BYTE_MAX = 16 << 30
SHA256 = re.compile(r"[0-9a-f]{64}\Z")
GIT_ID = re.compile(r"[0-9a-f]{40}\Z")


class PreflightError(RuntimeError):
    pass


def unique_object(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise PreflightError("duplicate closure field")
    return obj


def bad_constant(token):
    raise PreflightError(f"invalid closure token {token}")


def stamp(info):
    return info.st_dev, info.st_ino, info.st_mode, info.st_size, info.st_mtime_ns, info.st_ctime_ns


def reparse(info):
    return stat.S_ISLNK(info.st_mode) or bool(
        getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT
    )


def checked_path(path, directory=False):
    path = Path(path)
    if not path.is_absolute() or ".." in path.parts or path.resolve(strict=True) != path:
        raise PreflightError(f"noncanonical closure path: {path}")
    for parent in path.parents:
        info = parent.lstat()
        if reparse(info) or not stat.S_ISDIR(info.st_mode):
            raise PreflightError(f"aliased closure ancestor: {parent}")
    info = path.lstat()
    kind = stat.S_ISDIR if directory else stat.S_ISREG
    if reparse(info) or not kind(info.st_mode):
        raise PreflightError(f"unexpected closure file type: {path}")
    return info


def private_root(path, parent, prefix):
    path, parent = Path(path), Path(parent)
    if path.parent != parent or not path.name.startswith(prefix):
        raise PreflightError(f"out-of-scope private root: {path}")
    checked_path(path, directory=True)
    return path


def lock_identity(path, fd):
    info = checked_path(path)
    if stamp(info) != stamp(os.fstat(fd)) or info.st_nlink != 1:
        raise PreflightError(f"lock handle differs from its private path: {path}")


def release_text(epoch, manifest, commit, tree):
    return f"Approve v003 bake under CPU_OPEN {epoch}. Manifest {manifest}; commit {commit}; tree {tree}."


def read_manifest(path, epoch, scope, roots, required_families):
    info = checked_path(path)
    with path.open("rb") as stream:
        raw = stream.read(MANIFEST_MAX + 1)
        if stamp(info) != stamp(os.fstat(stream.fileno())):
            raise PreflightError("closure manifest changed during read")
    if stamp(info) != stamp(checked_path(path)) or len(raw) > MANIFEST_MAX:
        raise PreflightError("closure manifest oversized or changed")
    body = json.loads(raw, object_pairs_hook=unique_object, parse_constant=bad_constant)
    if (not isinstance(body, dict)
            or set(body) != {"schema", "scope", "epoch", "commit", "tree", "files"}
            or type(body["schema"]) is not int or body["schema"] != 1
            or body["scope"] != scope or body["epoch"] != epoch
            or not isinstance(body["commit"], str) or not GIT_ID.fullmatch(body["commit"])
            or not isinstance(body["tree"], str) or not GIT_ID.fullmatch(body["tree"])):
        raise PreflightError("unexpected closure authority or manifest schema")
    records = body["files"]
    if not isinstance(records, list) or not 0 < len(records) <= FILE_MAX:
        raise PreflightError("invalid closure file count")
    files, families, total = {}, set(), 0
    for record in records:
        if not isinstance(record, dict) or set(record) != {"root", "path", "family", "bytes", "sha256"}:
            raise PreflightError("unexpected closure entry schema")
        base, name, family, size, digest = (record[key] for key in ("root", "path", "family", "bytes", "sha256"))
        if (not isinstance(base, str) or base not in roots
                or not isinstance(family, str) or family not in required_families
                or not isinstance(name, str) or any(c in name for c in "\\:\0")
                or type(size) is not int or size < 0
                or not isinstance(digest, str) or not SHA256.fullmatch(digest)):
            raise PreflightError("invalid closure entry")
        relative = PurePosixPath(name)
        if relative.is_absolute() or not relative.parts or relative.as_posix() != name or ".." in relative.parts:
            raise PreflightError(f"invalid closure relative path: {name}")
        source = Path(roots[base]).joinpath(*relative.parts)
        if source in files:
            raise PreflightError(f"duplicate closure source: {source}")
        files[source] = size, digest
        families.add(family)
        total += size
    if families != required_families or total > BYTE_MAX:
        raise PreflightError("missing required family or closure exceeds byte budget")
    return Inventory(path, stamp(info), (hashlib.sha256(raw).hexdigest(), body["commit"], body["tree"]), files)


class Inventory:
    def __init__(self, manifest, manifest_stamp, pins, files):
        self.manifest = manifest
        self.manifest_stamp = manifest_stamp
        self.pins = pins
        self.files = files
        self.observed = {}

    def verify(self, check):
        """Stream every approved file before opening science or production outputs."""
        observed = {}
        for path, (size, digest) in self.files.items():
            check()
            info = checked_path(path)
            if info.st_size != size:
                raise PreflightError(f"closure size changed: {path}")
            actual = hashlib.sha256()
            remaining = size
            with path.open("rb") as stream:
                while remaining:
                    check()
                    raw = stream.read(min(remaining, CHUNK))
                    if not raw:
                        raise PreflightError(f"short closure file: {path}")
                    remaining -= len(raw)
                    actual.update(raw)
                if (stream.read(1) or actual.hexdigest() != digest
                        or stamp(info) != stamp(os.fstat(stream.fileno()))):
                    raise PreflightError(f"closure bytes changed: {path}")
            if stamp(info) != stamp(checked_path(path)):
                raise PreflightError(f"closure path changed while open: {path}")
            observed[path] = stamp(info)
        self.observed = observed
        self.unchanged(check)

    def unchanged(self, check):
        if stamp(checked_path(self.manifest)) != self.manifest_stamp:
            raise PreflightError("closure manifest changed")
        if set(self.observed) != set(self.files):
            raise PreflightError("closure has no complete byte verification")
        for index, (path, before) in enumerate(self.observed.items()):
            if index % 64 == 0:
                check()
            if stamp(checked_path(path)) != before:
                raise PreflightError(f"approved input changed: {path}")

    def require_files(self, paths):
        for path in paths:
            if Path(path) not in self.files:
                raise PreflightError(f"unapproved science input: {path}")
