"""A bake's manifest: what made it, so the same inputs make the same map and a changed one is seen.

manifest(recipe_path, out_dir, inputs=()) -> dict, written into the map's meta.json by make_map.py and refine.py:
  the recipe's sha256; the sha256 of every tool in this folder; the input folders' meta.json hashes;
  Python, numpy, numba and scipy versions; the machine (processor, threads, OS); and each output
  file's sha256 and size. (The audit's P5, pull request 3279: "each bake's manifest records the
  spec's hash, the build and the device that cooked it, each output's hash and size".)
"""
import hashlib
import os
import platform
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent


def sha(path, chunk=1 << 24):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while True:
            b = f.read(chunk)
            if not b:
                break
            h.update(b)
    return h.hexdigest()


def versions():
    out = {"python": sys.version.split()[0]}
    for m in ("numpy", "numba", "scipy"):
        try:
            out[m] = __import__(m).__version__
        except ImportError:
            pass
    return out


def manifest(recipe_path, out_dir, inputs=()):
    out_dir = Path(out_dir)
    return {
        "recipe": {"path": Path(recipe_path).as_posix(), "sha256": sha(recipe_path)},
        "tools": {p.name: sha(p) for p in sorted(HERE.glob("*.py")) if not p.name.startswith("test_")},
        "inputs": {Path(d).as_posix(): sha(Path(d) / "meta.json") for d in inputs if (Path(d) / "meta.json").exists()},
        "versions": versions(),
        "machine": {"processor": platform.processor(), "threads": os.cpu_count(), "os": platform.platform(),
                    "numbaThreads": os.environ.get("NUMBA_NUM_THREADS")},
        "outputs": {p.name: {"sha256": sha(p), "bytes": p.stat().st_size} for p in sorted(out_dir.glob("*.npy"))},
    }
