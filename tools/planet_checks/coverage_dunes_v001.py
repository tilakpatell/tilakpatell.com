"""Replay the official v001 dune publication and validate local periodic registration."""

import argparse
from collections import Counter
from hashlib import file_digest, sha256
import json
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory

import numpy as np
from scipy.ndimage import map_coordinates


def read(path):
    return json.loads(path.read_bytes())


def sha(path):
    with path.open("rb") as stream:
        return file_digest(stream, "sha256").hexdigest()


def require(condition, message):
    if not condition:
        raise ValueError(message)


parser = argparse.ArgumentParser(description="Read-only dune sample replay.")
parser.add_argument("master", type=Path)
parser.add_argument("producer", type=Path)
args = parser.parse_args()
producer = args.producer / "scripts/houdini/world/planet"
source_hashes = {
    "dunes.py": "b65907016d9043e4663612d215df439f953018243f11505fddfa4b59f939e9fa",
    "cube.py": "e7eccd267d0a92cc887703af256882098d6d93b67d47d1aa79504abf823f9572",
}
for name, digest in source_hashes.items():
    require(sha(producer / name) == digest, f"Unexpected producer hash: {name}")
numba_cache = TemporaryDirectory(prefix="tatooine-dunes-audit-")
os.environ["NUMBA_CACHE_DIR"] = numba_cache.name
sys.dont_write_bytecode = True
sys.path.insert(0, str(producer))
import dunes
import cube

root = args.master / "planet/map"
pointer = read(root / "dunes/current.json")
require(pointer["version"] == pointer["path"] == "v001", pointer)
folder = root / "dunes" / pointer["path"]
meta = read(folder / "meta.json")
fixtures = read(folder / "fixtures.json")
require(meta["version"] == "v001", 'Dunes replay check failed: meta["version"] == "v001"')
require(set(meta["kinds"]) == set(dunes.SMALL + dunes.DRAA) | {"ripple"}, 'Dunes replay check failed: set(meta["kinds"]) == set(dunes.SMALL + dunes.DRAA) | {"ripple"}')
expected = {"meta.json", "fixtures.json"} | {
    f"{kind}{suffix}.npy" for kind in meta["kinds"] for suffix in ("", "_masks")
}
require({p.name for p in folder.iterdir()} == expected, 'Dunes replay check failed: {p.name for p in folder.iterdir()} == expected')
asset_hashes = {p.name: sha(p) for p in sorted(folder.iterdir())}
asset_digest_bytes = "".join(f"{name} {digest}\n" for name, digest in sorted(asset_hashes.items())).encode()
require(sha256(asset_digest_bytes).hexdigest() ==
        "ec31432e620bde2f2a73585372dc6687d770609c6d5af63053da9d592679985c",
        "Dunes v001 publication asset hash mismatch")
loaded = dunes.Fields(folder)
sizes = {}
oracle_checks = 0
max_oracle = 0.0
max_wrap = 0.0
for kind, info in meta["kinds"].items():
    n, cell, period = info["N"], info["cellM"], info["periodM"]
    height = np.load(folder / f"{kind}.npy", mmap_mode="r", allow_pickle=False)
    masks = np.load(folder / f"{kind}_masks.npy", mmap_mode="r", allow_pickle=False)
    require(height.shape == (n, n) and height.dtype == np.dtype("<u2"), 'Dunes replay check failed: height.shape == (n, n) and height.dtype == np.dtype("<u2")')
    require(masks.shape == (n, n, 3) and masks.dtype == np.uint8, 'Dunes replay check failed: masks.shape == (n, n, 3) and masks.dtype == np.uint8')
    require(period == cell * n and info["levels"] == n.bit_length(), 'Dunes replay check failed: period == cell * n and info["levels"] == n.bit_length()')
    sizes[kind] = {"samples": n*n, "cellM": cell, "periodM": period,
                  "heightMinMaxM": [float(x)*info["heightStepM"] for x in (height.min(), height.max())]}
    _, packed, offsets, levels = loaded.kinds[kind]
    for lev in (0, 1, len(levels) - 2, len(levels) - 1):
        k, offset = int(levels[lev]), int(offsets[lev])
        metres = cell * 2 ** lev
        values = packed[offset:offset+k*k].reshape(k,k,5)
        raw_height = height.astype(np.float64) * info["heightStepM"]
        raw_mask = masks.astype(np.float64)
        raw = np.stack((raw_height, np.tan(np.radians(raw_mask[...,0]/4)),
                        raw_mask[...,1]/255, raw_mask[...,2]/255,
                        raw_height <= info.get("bandM",0)), axis=-1)
        ratio = 2 ** lev
        independent = raw.reshape(k,ratio,k,ratio,5).mean(axis=(1,3))
        require(np.max(abs(values - independent)) < 1e-10, 'Dunes replay check failed: np.max(abs(values - independent)) < 1e-10')
        for axis in (0,1):
            for edge in (-0.375, 0.375, k-0.375, k+0.375):
                uv = np.array([.371*k, .633*k])
                uv[axis] = edge
                got = np.zeros(5)
                other = np.zeros(5)
                dunes._bspline(packed, offset, k, *(uv*metres), metres, 5, got)
                want = np.array([map_coordinates(values[...,j], (uv[::-1]-.5)[:,None], order=3,
                                prefilter=False, mode="grid-wrap")[0] for j in range(5)])
                uv[axis] += k
                dunes._bspline(packed, offset, k, *(uv*metres), metres, 5, other)
                max_oracle = max(max_oracle, float(abs(got - want).max()))
                max_wrap = max(max_wrap, float(abs(got - other).max()))
                oracle_checks += 1
require(max_oracle < 1e-10 and max_wrap < 1e-10, 'Dunes replay check failed: max_oracle < 1e-10 and max_wrap < 1e-10')

points = fixtures["points"]
require(len(points) == fixtures["count"] == 235, 'Dunes replay check failed: len(points) == fixtures["count"] == 235')
X, Z, C, T, S = [np.array([p[key] for p in points])
                  for key in ("x", "z", "cell_m", "toward_deg", "supply")]
weights = {k: np.array([p["weights"][k] for p in points]) for k in dunes.SMALL+dunes.DRAA}
outs = dunes.dunes_at(X,Z,C,T,weights,S,loaded)
error = {}
for key, values in outs.items():
    residues = abs(values - np.array([p["expect"][key] for p in points]))
    idx = int(np.argmax(residues))
    error[key] = {"maxAbs": float(residues[idx]), "tag": points[idx]["tag"],
                  "eastNorthM": [float(X[idx]), float(Z[idx])]}
    require(error[key]["maxAbs"] <= 1e-9, 'Dunes replay check failed: error[key]["maxAbs"] <= 1e-9')
raw_errors = []
for kind in loaded.kinds:
    rows = [i for i,p in enumerate(points) if kind in p["read"]]
    if rows:
        got = loaded.read(kind, X[rows], Z[rows], C[rows], T[rows])
        want = [points[i]["read"][kind] for i in rows]
        raw_errors.extend(abs(got - np.array(want)).ravel().tolist())
require(len(raw_errors) == 3080, "Missing raw fixture scalars")
require(max(raw_errors) <= 1e-9, 'Dunes replay check failed: max(raw_errors) <= 1e-9')
windows = {tag: {(p["x"],p["z"]): i for i,p in enumerate(points) if p["tag"] == f"window {tag}"}
           for tag in ("A","B")}
shared = set(windows["A"]) & set(windows["B"])
require(len(shared) == 15, 'Dunes replay check failed: len(shared) == 15')
require(all(all(v[windows["A"][key]] == v[windows["B"][key]] for v in outs.values()) for key in shared), 'Dunes replay check failed: all(all(v[windows["A"][key]] == v[windows["B"][key]] for v in outs.values()) for key in shared)')
parent = read(root / "v002/meta.json")
require(parent["sphere"]["anchorLatDeg"] == 33.6 and parent["sphere"]["anchorLonDeg"] == 8.0, 'Dunes replay check failed: parent["sphere"]["anchorLatDeg"] == 33.6 and parent["sphere"]["anchorLonDeg"] == 8.0')
require(parent["sphere"]["radiusM"] == 5232500.0 and parent["region"]["datumM"] == 0.0, 'Dunes replay check failed: parent["sphere"]["radiusM"] == 5232500.0 and parent["region"]["datumM"] == 0.0')
require("33.6" in meta["chart"] and "8.0" in meta["chart"], 'Dunes replay check failed: "33.6" in meta["chart"] and "8.0" in meta["chart"]')
radius = parent["sphere"]["radiusM"]
latitude, longitude = np.radians([parent["sphere"]["anchorLatDeg"], parent["sphere"]["anchorLonDeg"]])
up = np.array([np.cos(latitude)*np.cos(longitude), np.sin(latitude), -np.cos(latitude)*np.sin(longitude)])
east = np.array([-np.sin(longitude), 0, -np.cos(longitude)])
north = np.cross(up, east)
parent_masks = np.load(root / "v002/planet/masks.npy", mmap_mode="r", allow_pickle=False)
side = parent_masks.shape[1]
native = []
for face, j, i in ((0,2048,4095),(5,2048,0),(5,1824,480),(5,1824,512)):
    s,t = 2*np.array([i+.5,j+.5])/side - 1
    d = cube.dirs_of(face,s,t)
    arc = np.arctan2(np.linalg.norm(np.cross(up,d)), up@d)
    en = np.array([d@east,d@north])*radius/np.sinc(arc/np.pi)
    code = dict(zip(parent["masks"]["channels"], parent_masks[face,j,i].tolist()))
    native.append({"faceJI": [face,j,i],
                   "latLonDeg": np.degrees([np.arcsin(d[1]), np.arctan2(-d[2],d[0])]).tolist(),
                   "chartENM": en.tolist(), "sandCover": code["sand_cover"]/255,
                   "rock": code["rock"]/255,"gravel": code["gravel"]/255,"salt": code["salt"]/255,
                   "windENMps": [(code[key]-128)*parent["masks"]["windStepMS"]
                                 for key in ("wind_east","wind_north")]})
report = {"version": "v001", "assetCount": len(expected),
          "bytes": sum(p.stat().st_size for p in folder.iterdir()),
          "assetSha256": asset_hashes,
          "readerSha256": source_hashes["dunes.py"], "cubeSha256": source_hashes["cube.py"], "datasets": sizes,
          "positionFixtureCount": len(points), "positionFixtureTags": dict(Counter(p["tag"].split()[0] for p in points)),
          "positionBoundsENM": [float(X.min()),float(Z.min()),float(X.max()),float(Z.max())],
          "rawFixtureScalarCount": len(raw_errors), "rawFixtureMaxAbs": max(raw_errors),
          "fixtureErrors": error, "sharedWindowExactCount": len(shared),
          "independentPeriodicSplinePoints": oracle_checks,
          "independentSplineMaxAbs": max_oracle, "periodShiftMaxAbs": max_wrap,
          "parentRegistration": {"sphere": parent["sphere"], "channels": parent["masks"]["channels"],
            "availableV002ParentWitnesses": native,
            "missing": ["two seasonal EN vectors", "independent sand depth", "v003 solved base", "registered postsolve drivers"]}}
print(json.dumps(report, indent=2, allow_nan=False))
