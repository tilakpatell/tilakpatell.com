"""One recipe, several of its knobs turned: each variant's map and its frame from orbit, then one sheet.

    python variants.py <recipe planet.json> <variants.json> <out dir> [--n 512] [--w 960 --h 540]
                       [--shot disc] [--only a,b]

variants.json: {"variants": {"<name>": {"label": "...", "set": {"map.sea.pastShare": 0.6, "suns.0.temperatureK": 3600}}}}
A key is a dotted path into the recipe; a number in it indexes a list. Each variant gets its own
folder: recipe.json (the whole recipe as run), map/ (make_map.py), frame.png (render_orbit.py).
sheet.png lays the frames out with their labels, in the file's order.
"""
import argparse
import copy
import json
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent


def set_path(obj, path, value):
    keys = path.split(".")
    for k in keys[:-1]:
        obj = obj[int(k)] if isinstance(obj, list) else obj[k]
    last = keys[-1]
    if isinstance(obj, list):
        obj[int(last)] = value
    else:
        if last not in obj:
            raise KeyError(f"{path}: no such key in the recipe")
        obj[last] = value


def sheet(frames, labels, out, cols=3):
    from PIL import Image, ImageDraw, ImageFont
    ims = [Image.open(f).convert("RGB") for f in frames]
    w, h = ims[0].size
    pad = 48
    rows = (len(ims) + cols - 1) // cols
    S = Image.new("RGB", (cols * w, rows * (h + pad)), (12, 12, 12))
    try:
        font = ImageFont.load_default(size=30)
    except TypeError:
        font = ImageFont.load_default()
    d = ImageDraw.Draw(S)
    for k, (im, lab) in enumerate(zip(ims, labels)):
        x, y = (k % cols) * w, (k // cols) * (h + pad)
        S.paste(im, (x, y + pad))
        d.text((x + 12, y + 8), lab, fill=(235, 235, 235), font=font)
    S.save(out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("recipe")
    ap.add_argument("variants")
    ap.add_argument("out")
    ap.add_argument("--n", type=int, default=512)
    ap.add_argument("--w", type=int, default=960)
    ap.add_argument("--h", type=int, default=540)
    ap.add_argument("--shot", default="disc")
    ap.add_argument("--only", default="")
    a = ap.parse_args()
    base = json.loads(Path(a.recipe).read_text(encoding="utf-8"))
    V = json.loads(Path(a.variants).read_text(encoding="utf-8"))["variants"]
    only = [s for s in a.only.split(",") if s]
    out = Path(a.out)
    frames, labels, log = [], [], {}
    for name, v in V.items():
        if only and name not in only:
            continue
        r = copy.deepcopy(base)
        for k, val in v.get("set", {}).items():
            set_path(r, k, val)
        d = out / name
        d.mkdir(parents=True, exist_ok=True)
        (d / "recipe.json").write_text(json.dumps(r, indent=1), encoding="utf-8")
        t0 = time.time()
        subprocess.run([sys.executable, str(HERE / "make_map.py"), str(d / "recipe.json"), str(d / "map"), "--n", str(a.n)],
                       check=True, stdout=open(d / "map.log", "w"), stderr=subprocess.STDOUT)
        t1 = time.time()
        subprocess.run([sys.executable, str(HERE / "render_orbit.py"), str(d / "recipe.json"), str(d / "map"), str(d / "frame.png"),
                        "--shot", a.shot, "--w", str(a.w), "--h", str(a.h)],
                       check=True, stdout=open(d / "render.log", "w"), stderr=subprocess.STDOUT)
        t2 = time.time()
        shares = json.loads((d / "map" / "meta.json").read_text()).get("shares", {})
        log[name] = {"set": v.get("set", {}), "mapSeconds": round(t1 - t0, 1), "renderSeconds": round(t2 - t1, 1), "shares": shares}
        print(name, log[name], flush=True)
        frames.append(d / "frame.png")
        labels.append(v.get("label", name))
    sheet(frames, labels, out / "sheet.png")
    (out / "variants.json").write_text(json.dumps({"n": a.n, "shot": a.shot, "size": [a.w, a.h], "variants": log}, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
