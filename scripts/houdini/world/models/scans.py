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


BLENDER = os.environ.get("BLENDER", r"C:\Program Files\Blender Foundation\Blender 5.2\blender.exe")
TAKE_PLACE = r"C:\houdini-space\tools\take_place.py"
INSIDE = False  # True inside a place the queue gave us: Blender is run directly


def blender(script, *args):
    """Blender in the background, its useful lines printed. Outside a place,
    through blender.ps1 (the queue); inside one (--inside), directly."""
    if INSIDE:
        cmd = [BLENDER, "-b", "-t", "4", "--python-exit-code", "1", "--python", os.path.join(HERE, script), "--", *map(str, args)]
    else:
        # quoted, so that PowerShell passes '--source' and the like through as
        # text, not as parameter names of its own
        q = lambda s: "'" + str(s).replace("'", "''") + "'"
        line = "& " + " ".join(q(x) for x in (os.path.join(HERE, "blender.ps1"), os.path.join(HERE, script), *args)) + "; exit $LASTEXITCODE"
        cmd = ["powershell", "-NoProfile", "-Command", line]
    r = subprocess.run(cmd, env=ENV, capture_output=True, text=True)
    keep = [l for l in (r.stdout + r.stderr).splitlines() if l.startswith("[") or "rror" in l or "Traceback" in l or ": x " in l or l.startswith("sunk") or l.startswith("ground:")]
    print("\n".join(keep[-14:]), flush=True)
    return r.returncode


def queued(name, minutes, waited):
    """One stone, its scan and its frames, as one job in the desktop's queue."""
    cmd = [sys.executable, "-I", TAKE_PLACE, "tat-models", f"scanned stone {name}: make and three frames", str(minutes), "solve"]
    if waited:
        cmd += ["--waited", str(waited)]
    cmd += ["--", sys.executable, "-I", os.path.abspath(__file__), "--only", name, "--inside"]
    r = subprocess.run(cmd, env=ENV, capture_output=True, text=True)
    out = [l for l in (r.stdout + r.stderr).splitlines() if l.strip()]
    print("\n".join(out[-24:]), flush=True)
    return r.returncode


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--recipe", default=RECIPE)
    ap.add_argument("--only", default="")
    ap.add_argument("--first", type=int, default=0)
    ap.add_argument("--no-frames", action="store_true")
    ap.add_argument("--inside", action="store_true", help="already in a place the queue gave: run Blender directly")
    ap.add_argument("--queue", action="store_true", help="each stone its own job in the desktop's queue (take_place.py)")
    ap.add_argument("--minutes", type=int, default=20)
    ap.add_argument("--waited", type=int, default=0, help="minutes the first stone already waited in the queue")
    a = ap.parse_args()
    global INSIDE
    INSIDE = a.inside
    r = json.load(open(a.recipe, encoding="utf-8"))
    sc = r["rocks"]["scanned"]
    shared = r["shared"]
    src_root = os.path.join(shared, sc["source"])
    only = {x for x in a.only.split(",") if x}
    items = [it for it in sc["items"] if not only or f"{it['id']}-{it['bed']}" in only]
    if a.first:
        items = items[:a.first]
    if a.queue:
        for i, it in enumerate(items):
            name = f"{it['id']}-{it['bed']}"
            print(f"== {name}: queued", flush=True)
            queued(name, a.minutes, a.waited if i == 0 else 0)
        return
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
                    "--views", "whole,near,base", "--samples", "96",
                    "--ground", os.path.join(shared, "surfaces", sc.get("ground", "desert_pavement")))


main()
