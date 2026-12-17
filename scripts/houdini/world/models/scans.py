"""Make the recipe's scanned stones, one after another: recolour, scan, turntable.

    python -I scans.py [--recipe models.json] [--only id-bed,...] [--first N] [--no-frames]

Reads `rocks.scanned` in the recipe: where the scans are, each bed's colours
(the surfaces lane's published `surface.json` when it names one, else the
recipe's own), the light version's size, and the items (`id`, `bed`). A stone
is `<shared>/models/<id>-<bed>/`. Heavy steps go through blender.ps1, which
takes a card place from the desktop's queue.
"""

import argparse
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
RECIPE = os.path.normpath(os.path.join(HERE, "..", "recipes", "tatooine", "models.json"))
ENV = dict(os.environ, OMP_NUM_THREADS="4", OPENBLAS_NUM_THREADS="4")


def bed_colours(bed, shared):
    if bed.get("surface"):
        path = os.path.join(shared, "surfaces", bed["surface"], "surface.json")
        if os.path.exists(path):
            def find(o):
                if isinstance(o, dict):
                    alb = o.get("albedo")
                    if isinstance(alb, dict) and "fresh" in alb and "weathered" in alb:
                        return alb
                    for v in o.values():
                        r = find(v)
                        if r:
                            return r
                return None
            alb = find(json.load(open(path, encoding="utf-8")))
            if alb:
                return alb["fresh"], alb["weathered"], f"surfaces/{bed['surface']}"
    return bed["fresh"], bed["weathered"], "the recipe"


def blender(script, *args):
    # quoted, so that PowerShell passes '--source' and the like through as text,
    # not as parameter names of its own
    q = lambda s: "'" + str(s).replace("'", "''") + "'"
    line = "& " + " ".join(q(x) for x in (os.path.join(HERE, "blender.ps1"), os.path.join(HERE, script), *args)) + "; exit $LASTEXITCODE"
    cmd = ["powershell", "-NoProfile", "-Command", line]
    r = subprocess.run(cmd, env=ENV, capture_output=True, text=True)
    keep = [l for l in (r.stdout + r.stderr).splitlines() if l.startswith("[") or "rror" in l or "Traceback" in l or ": x " in l]
    print("\n".join(keep[-12:]), flush=True)
    return r.returncode


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--recipe", default=RECIPE)
    ap.add_argument("--only", default="")
    ap.add_argument("--first", type=int, default=0)
    ap.add_argument("--no-frames", action="store_true")
    a = ap.parse_args()
    r = json.load(open(a.recipe, encoding="utf-8"))
    sc = r["rocks"]["scanned"]
    shared = r["shared"]
    src_root = os.path.join(shared, sc["source"])
    only = {x for x in a.only.split(",") if x}
    items = [it for it in sc["items"] if not only or f"{it['id']}-{it['bed']}" in only]
    if a.first:
        items = items[:a.first]
    for it in items:
        name = f"{it['id']}-{it['bed']}"
        out = os.path.join(shared, "models", name)
        os.makedirs(os.path.join(out, "work"), exist_ok=True)
        fresh, weathered, whence = bed_colours(sc["beds"][it["bed"]], shared)
        src = os.path.join(src_root, it["id"])
        meta = json.load(open(os.path.join(src, "source.json")))
        diff = os.path.join(src, "source", "textures", f"{it['id']}_diff_{meta['resolution']}.jpg")
        colour = os.path.join(out, "work", "colour.jpg")
        report = os.path.join(out, "work", "recolour.json")
        print(f"== {name}: colours from {whence}", flush=True)
        subprocess.run([sys.executable, "-I", os.path.join(HERE, "recolour.py"), diff, colour,
                        "--fresh", *map(str, fresh), "--weathered", *map(str, weathered),
                        "--keep", str(sc.get("keep", 0.12)), "--contrast", str(sc.get("contrast", 0.85)), "--report", report],
                       env=ENV, check=True, capture_output=True)
        rc = blender("scan.py", "--source", os.path.join(src, "source", meta["gltf"]), "--credit", os.path.join(src, "source.json"),
                     "--colour", colour, "--recolour-report", report, "--out", out, "--name", name, "--bed", it["bed"],
                     "--light-tris", str(sc["light"]["triangles"]), "--light-res", str(sc["light"]["res"]))
        if rc:
            print(f"{name}: scan.py failed ({rc})", flush=True)
            continue
        if not a.no_frames:
            frames = os.path.join(shared, "models", "_test", "frames")
            blender("turntable.py", "--model", os.path.join(out, f"{name}.usd"), "--out", frames, "--name", name,
                    "--views", "whole,near", "--samples", "96")


main()
