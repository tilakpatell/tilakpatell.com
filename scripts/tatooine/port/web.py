"""The web folder and its manifest: where every exporter writes and how the site finds it.

    <shared>/web/<part>/<version>/...      one folder a version, never changed once written
    <shared>/web/manifest.json             { parts: { <part>: { version, path, made, from, ... } } }
    <shared>/web/<part>/current.json       { version, path } (the part's pointer, as the Houdini parts have)

`publish(part, version, info)` is the only writer of the manifest (an atomic replace, so the static server never serves a
half file). `version_dir(part, version)` gives the folder an exporter fills before it publishes.
"""

import json
import os
import time
from pathlib import Path

SHARED = Path(os.environ.get("TAT_SHARED", Path.home() / "tatooine-master"))
WEB = Path(os.environ.get("TAT_WEB", SHARED / "web"))


def version_dir(part, version):
    d = WEB / part / version
    d.mkdir(parents=True, exist_ok=True)
    return d


def pointer(d: Path) -> str:
    """The version a Houdini part's current.json names, or '' when the folder has none."""
    cur = Path(d) / "current.json"
    return json.loads(cur.read_text())["version"] if cur.exists() else ""


def _replace(path: Path, text: str):
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(text)
    for _ in range(60):
        try:
            os.replace(tmp, path)
            return
        except PermissionError:
            time.sleep(1)
    os.replace(tmp, path)


def publish(part, version, info=None):
    WEB.mkdir(parents=True, exist_ok=True)
    mf = WEB / "manifest.json"
    doc = json.loads(mf.read_text()) if mf.exists() else {"parts": {}}
    rel = f"{part}/{version}"
    row = {"version": version, "path": rel, "made": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}
    row.update(info or {})
    doc["parts"][part] = row
    doc["frame"] = "stage frame: x east, y up, z = -north, metres, origin at the region's anchor (33.6 N, 8.0 E); radius 5232500 m"
    _replace(mf, json.dumps(doc, indent=1))
    _replace(WEB / part / "current.json", json.dumps({"version": version, "path": rel}, indent=1))
    return row
