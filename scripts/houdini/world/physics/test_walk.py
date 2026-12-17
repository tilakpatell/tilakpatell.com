"""Test: a person and a bantha walk four ground bands, through the HDA and through bake.py.

Run with hython (after make_hda.py): hython test_walk.py
Writes <TAT_SHARED>/physics/stamps/v001/test_walk.png, test_walk_heights.json,
and the footsteps/EXR used for the bake comparison under the temp folder.
"""
import json
import math
import os
import subprocess
import sys
import tempfile

import hou
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bake  # noqa: E402
import stamps_core as sc  # noqa: E402

SHARED = os.environ.get("TAT_SHARED", "C:/Users/tilak/tatooine-master")
ROOT = os.path.join(SHARED, "physics", "stamps", "v001")
HDA = os.path.join(HERE, "hda", "tat_physics_stamp.hda")
BANDS = [("sand", -3.0, -1.5), ("mud", -1.5, 0.0), ("gravel", 0.0, 1.5), ("hardpan", 1.5, 3.0)]


def band(x):
    for n, a, b in BANDS:
        if a <= x < b:
            return n
    return BANDS[-1][0]


def footsteps():
    fs = []
    t = 0
    for k in range(8):                                   # step length 0.75 m, feet alternate
        x = -2.625 + 0.75 * k
        # facing +X with Y up, right is +Z and left is -Z
        side, z = ("R", 0.08) if k % 2 == 0 else ("L", -0.08)
        fs.append({"p": [x, 0.0, z], "headingRad": math.pi / 2, "load": "person",
                   "material": band(x), "side": side, "t": t})
        t += 1
    for k in range(4):                                   # bantha lane at z = -0.6, in sand
        fs.append({"p": [-2.4 + 1.2 * k, 0.0, -0.6], "headingRad": math.pi / 2, "load": "bantha",
                   "material": "sand", "t": t})
        t += 1
    return fs


def close_crops(fs):
    """test_walk_close.png: per band a 1.5 m x 0.5 m crop round the person lane, 2 mm/px,
    hillshade x2, baked straight from the stamps (person steps only), four crops stacked."""
    from PIL import ImageDraw, ImageFont
    person = [f for f in fs if f["load"] == "person"]
    px = 0.002
    tint = {"sand": (0.93, 0.85, 0.68), "mud": (0.62, 0.52, 0.42), "gravel": (0.7, 0.7, 0.68),
            "hardpan": (0.8, 0.74, 0.66)}
    font = ImageFont.load_default(size=14)
    crops = []
    for n, a, b in BANDS:
        nx, nz = int(round((b - a) / px)), int(round(0.5 / px))
        res = bake.apply_stamps(np.zeros((nz, nx)), (a + px / 2, -0.25 + px / 2), px, person, ROOT)
        sh = sc.hillshade(res["height"], px, 2.0)
        im = Image.fromarray((np.clip(sh[..., None] * np.array(tint[n]), 0, 1) * 255).astype(np.uint8))
        dr = ImageDraw.Draw(im)
        dr.text((6, 4), "%s  x %.1f..%.1f m, z -0.25..0.25  (2 mm/px, hillshade x2)" % (n, a, b),
                fill=(255, 255, 255), font=font)
        crops.append(np.asarray(im))
        crops.append(np.full((4, nx, 3), 20, np.uint8))
    Image.fromarray(np.concatenate(crops, axis=0)).save(os.path.join(ROOT, "test_walk_close.png"))


def main():
    hou.hda.installFile(HDA)
    fs = footsteps()
    tmp = os.path.join(tempfile.gettempdir(), "tat_physics_test")
    os.makedirs(tmp, exist_ok=True)
    fjson = os.path.join(tmp, "footsteps.json")
    with open(fjson, "w") as f:
        json.dump(fs, f, indent=1)

    g = hou.node("/obj").createNode("geo", "tw")
    hf = g.createNode("heightfield")
    hf.parm("sizex").set(6)
    hf.parm("sizey").set(2)
    hf.parm("gridspacing").set(0.01)
    pts = g.createNode("python", "pts")
    pts.parm("python").set(
        "import hou, json\n"
        "geo = hou.pwd().geometry()\n"
        "for a, t in (('load', ''), ('material', ''), ('side', '')):\n"
        "    geo.addAttrib(hou.attribType.Point, a, t)\n"
        "geo.addAttrib(hou.attribType.Point, 'heading', 0.0)\n"
        "for s in json.load(open(%r)):\n"
        "    p = geo.createPoint()\n"
        "    p.setPosition(hou.Vector3(*s['p']))\n"
        "    p.setAttribValue('load', s['load'])\n"
        "    p.setAttribValue('material', s['material'])\n"
        "    p.setAttribValue('side', s.get('side', 'R'))\n"
        "    p.setAttribValue('heading', s['headingRad'])\n" % fjson.replace("\\", "/"))
    stamp = g.createNode("tat_physics::stamp::1.0")
    stamp.setInput(0, hf)
    stamp.setInput(1, pts)
    stamp.parm("code_dir").set(HERE.replace("\\", "/"))
    try:
        stamp.cook(force=True)
    except hou.OperationFailed:
        errs = [(n.path(), n.errors()) for n in [stamp, pts, hf] + list(stamp.allSubChildren()) if n.errors()]
        raise SystemExit("cook failed: %s" % errs)
    geo = stamp.geometry()
    layers = {p.attribValue("name"): p for p in geo.prims() if p.type() == hou.primType.Volume}
    print("layers:", sorted(layers))
    hv = layers["height"]
    info = bake.volume_grid_info(hv.resolution(), hv.indexToPos((0, 0, 0)), hv.indexToPos((1, 0, 0)),
                                 hv.indexToPos((0, 1, 0)))
    grid = bake.volume_to_grid(hv.allVoxelsAsString(), info)
    print("grid", grid.shape, "px", info["px"], "origin", info["origin"])

    # bake.py CLI on the same footsteps
    out_exr = os.path.join(tmp, "bake.exr")
    hy = os.path.join(os.path.dirname(sys.executable), "hython.exe")
    if not os.path.exists(hy):
        hy = sys.executable
    subprocess.run([hy, os.path.join(HERE, "bake.py"), "--rect", "-3", "-1", "3", "1", "--px", "0.01",
                    "--footsteps", fjson, "--out", out_exr, "--stamps", ROOT], check=True)
    ex = bake.read_exr(out_exr)
    diff = float(np.abs(ex["height"] - grid).max())
    ldiff = {k: float(np.abs(ex[k] - bake.volume_to_grid(layers[k].allVoxelsAsString(), info)).max())
             for k in ("wet", "disturbed", "contact", "crack")}
    print("HDA vs bake max abs height diff: %.3g m; layers %s" % (diff, ldiff))

    # per-band heights
    ox, oz = info["origin"]
    xs = ox + info["px"] * np.arange(grid.shape[1])
    res = {}
    zs_ = oz + info["px"] * np.arange(grid.shape[0])
    person_only = bake.apply_stamps(np.zeros_like(grid), info["origin"], info["px"],
                                    [f for f in fs if f["load"] == "person"], ROOT)["height"]
    lane = np.abs(zs_) < 0.3                             # the person's lane only (the bantha is at z = -0.6)
    for n, a, b in BANDS:
        cols = (xs >= a) & (xs < b)
        sel = grid[:, cols]
        pl = person_only[lane][:, cols]
        res[n] = {"minM": float(sel.min()), "maxM": float(sel.max()),
                  "personLaneMinM": float(pl.min()), "personLaneMaxM": float(pl.max())}
    res["hdaVsBakeMaxAbsM"] = diff
    res["layersVsBakeMaxAbs"] = ldiff
    res["footsteps"] = len(fs)
    with open(os.path.join(ROOT, "test_walk_heights.json"), "w") as f:
        json.dump(res, f, indent=1)

    # picture: 6 m at 200 px/m = 1200 px wide, hillshade x3
    h = grid
    W = 1200
    Hh = int(round(W * h.shape[0] / h.shape[1]))
    zs = np.clip((np.arange(Hh) + 0.5) * h.shape[0] / Hh - 0.5, 0, h.shape[0] - 1)
    xi = np.clip((np.arange(W) + 0.5) * h.shape[1] / W - 0.5, 0, h.shape[1] - 1)
    z0, x0 = np.floor(zs).astype(int), np.floor(xi).astype(int)
    z1, x1 = np.minimum(z0 + 1, h.shape[0] - 1), np.minimum(x0 + 1, h.shape[1] - 1)
    tz, tx = (zs - z0)[:, None], (xi - x0)[None, :]
    big = ((h[np.ix_(z0, x0)] * (1 - tx) + h[np.ix_(z0, x1)] * tx) * (1 - tz)
           + (h[np.ix_(z1, x0)] * (1 - tx) + h[np.ix_(z1, x1)] * tx) * tz)
    sh = sc.hillshade(big, 6.0 / W, 3.0)
    tint = {"sand": (0.93, 0.85, 0.68), "mud": (0.62, 0.52, 0.42), "gravel": (0.7, 0.7, 0.68),
            "hardpan": (0.8, 0.74, 0.66)}
    rgb = np.zeros((Hh, W, 3))
    xw = ox + (np.arange(W) + 0.5) * 6.0 / W
    for n, a, b in BANDS:
        m = (xw >= a) & (xw < b)
        rgb[:, m, :] = np.array(tint[n])[None, None, :] * sh[:, m, None]
    Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8)).save(os.path.join(ROOT, "test_walk.png"))
    close_crops(fs)
    print("heights:", json.dumps({k: v for k, v in res.items() if k in dict((b[0], 0) for b in BANDS)}))
    assert diff < 1e-3, "HDA and bake differ by %g m" % diff


if __name__ == "__main__":
    main()
