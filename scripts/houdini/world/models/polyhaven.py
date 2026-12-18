"""Fetch a Poly Haven model (CC0) as glTF at a chosen resolution, with its credit.

    python -I polyhaven.py <out dir> <asset id> [<asset id> ...] [--res 8k]

Writes `<out>/<id>/source/` (the .gltf, its .bin and textures, as Poly Haven
lays them out) and `<out>/<id>/source.json` (name, authors, licence, link,
resolution, the date fetched). Data only: no program is downloaded.
"""

import argparse
import datetime
import json
import os
import urllib.request

UA = "tilakpatell.com-models/1.0 (model pipeline; CC0 scans)"


def get(url, binary=False):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=300) as r:
        data = r.read()
    return data if binary else json.loads(data)


def safe_join(root, rel):
    path = os.path.normpath(os.path.join(root, rel))
    if not path.startswith(os.path.normpath(root) + os.sep):
        raise ValueError(f"refusing a path outside the folder: {rel}")
    return path


def fetch(out, aid, res):
    info = get(f"https://api.polyhaven.com/info/{aid}")
    files = get(f"https://api.polyhaven.com/files/{aid}")
    sizes = files.get("gltf", {})
    pick = res if res in sizes else sorted(sizes, key=lambda s: int(s.rstrip("k")))[-1]
    g = sizes[pick]["gltf"]
    src = os.path.join(out, aid, "source")
    os.makedirs(src, exist_ok=True)
    total = 0
    items = [(os.path.basename(g["url"]), g["url"])] + [(rel, v["url"]) for rel, v in g.get("include", {}).items()]
    for rel, url in items:
        path = safe_join(src, rel)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        if not os.path.exists(path):
            data = get(url, binary=True)
            with open(path, "wb") as f:
                f.write(data)
        total += os.path.getsize(path)
    credit = {
        "id": aid, "name": info.get("name", aid), "authors": list(info.get("authors", {}).keys()),
        "licence": "CC0 1.0", "source": f"https://polyhaven.com/a/{aid}", "resolution": pick,
        "gltf": os.path.basename(g["url"]), "fetched": datetime.date.today().isoformat(),
        "dimensions_mm": info.get("dimensions"),
    }
    with open(os.path.join(out, aid, "source.json"), "w") as f:
        json.dump(credit, f, indent=1)
    print(f"{aid}: {pick}, {len(items)} files, {total / 1e6:.0f} MB, by {', '.join(credit['authors'])}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("out")
    ap.add_argument("ids", nargs="+")
    ap.add_argument("--res", default="8k")
    a = ap.parse_args()
    for aid in a.ids:
        try:
            fetch(a.out, aid, a.res)
        except Exception as e:  # one bad asset does not stop the others
            print(f"{aid}: failed: {e}")


main()
