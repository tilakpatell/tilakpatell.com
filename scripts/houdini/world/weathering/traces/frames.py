"""Frames of the traces: the canyon floor (the `walk` shot) and Mos Eisley's street.

    hython frames.py walk   --sky-tools DIR [--setting morning] [--res 1600 900] [--samples 128]
    hython frames.py street --sky-tools DIR [--setting morning] ...
    options: --master C:/Users/tilak/tatooine-master  --tag traces  --clean (without the traces)

A heavy job: it goes through the PC's queue. It renders with Karma XPU and
develops with the weather lane's one camera and air (PLAN.md: every
picture goes through camera.py and aerial.py), imported from DIR, a copy of
`scripts/houdini/world/sky/` from the weather lane's branch.

walk: the stage as it stands (stage/tatooine.usda) with
weathering/traces/walk/traces.usda sublayered over it.

street: Mos Eisley has no clean ground from the surfaces lane yet, so a
stand-in is made here and called one: a mesh over the traces' patch, 4 cm
faces, its heights read from the town lane's own 0.3 m ground (the `near`
mesh of town/work/grey.usd, the town as plan.json has it now), bound to the
surfaces lane's `wash_sand_rippled` material by reference. The town's
ground gets a hole under the patch, so the two never fight. The town's
houses, its `street` camera (eye 1.7 m over the main street, 28 mm) and its
1.8 m person for scale come from grey.usd as they are; all in the plan's
frame (x east, USD z = -north).

Writes renders/<date>-<shot>-<setting>-<tag>/ as the weather lane's
shots.py does: render.usda (and stage.usda), frame.exr, frame.png,
frame-noair.png, settings.json.
"""
import argparse
import json
import os
import sys
import time

import numpy as np
from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade, Vt

TOWN_USD = "town/work/grey.usd"  # the town lane's working town, in plan.json's frame
NEAR = "/World/Town/Ground/near"


def street_ground(master, meta, out):
    """The stand-in street ground: a 4 cm mesh over the traces' patch (and
    0.32 m round it, so no seam opens against the town's 0.3 m faces), and
    an over that takes the town's near ground away beneath it."""
    path = os.path.join(out, f"street_ground-{meta['version']}.usdc")
    if os.path.exists(path):
        return path
    src = Usd.Stage.Open(os.path.join(master, TOWN_USD))
    near = src.GetPrimAtPath(NEAR)
    m = UsdGeom.Mesh(near)
    T = UsdGeom.Xformable(near).ComputeLocalToWorldTransform(Usd.TimeCode.Default()).ExtractTranslation()
    P = np.array(m.GetPointsAttr().Get(), np.float64) + np.array([T[0], T[1], T[2]])
    xs, zs = np.unique(np.round(P[:, 0], 4)), np.unique(np.round(P[:, 2], 4))
    grid = np.full((len(zs), len(xs)), np.nan)
    grid[np.searchsorted(zs, np.round(P[:, 2], 4)), np.searchsorted(xs, np.round(P[:, 0], 4))] = P[:, 1]
    f = meta["far"]
    size_x, size_z = f["sizeX"], f["sizeZ"]
    cell, pad = 0.04, 0.32
    nx, nz = int(round((size_x + 2 * pad) / cell)) + 1, int(round((size_z + 2 * pad) / cell)) + 1
    x = f["x0"] - pad + np.arange(nx) * cell
    north = f["z0"] + size_z + pad - np.arange(nz) * cell  # row 0 north
    uz = -north  # USD z
    ix = np.clip(np.interp(x, xs, np.arange(len(xs))), 0, len(xs) - 1.001)
    iz = np.clip(np.interp(uz, zs, np.arange(len(zs))), 0, len(zs) - 1.001)
    X0, Z0 = np.meshgrid(np.floor(ix).astype(int), np.floor(iz).astype(int))
    TX, TZ = np.meshgrid(ix - np.floor(ix), iz - np.floor(iz))
    g = np.nan_to_num(grid, nan=np.nanmean(grid))
    y = (g[Z0, X0] * (1 - TX) + g[Z0, X0 + 1] * TX) * (1 - TZ) + (g[Z0 + 1, X0] * (1 - TX) + g[Z0 + 1, X0 + 1] * TX) * TZ
    XX, UZ = np.meshgrid(x, uz)
    pts = np.stack([XX, y, UZ], -1).reshape(-1, 3).astype(np.float32)
    # st as the traces' maps want it: texel i of n at (i + 0.5) / n, v = 1 at the north edge
    s = (XX - f["x0"] + 0.5 * f["cell"]) / (size_x + f["cell"])
    t = (north[:, None] - f["z0"] + 0.5 * f["cell"]) / (size_z + f["cell"]) + 0 * XX
    st = np.stack([s, t], -1).reshape(-1, 2).astype(np.float32)
    r = np.arange(nz - 1)[:, None] * nx + np.arange(nx - 1)[None, :]
    quads = np.stack([r, r + nx, r + nx + 1, r + 1], -1).reshape(-1)  # counter-clockwise seen from above
    stage = Usd.Stage.CreateNew(path)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    UsdGeom.Xform.Define(stage, "/World/Ground")
    mesh = UsdGeom.Mesh.Define(stage, "/World/Ground/street")
    mesh.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(pts))
    mesh.CreateFaceVertexCountsAttr(Vt.IntArray.FromNumpy(np.full((nx - 1) * (nz - 1), 4, np.int32)))
    mesh.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(quads.astype(np.int32)))
    mesh.CreateSubdivisionSchemeAttr("none")
    mesh.CreateExtentAttr([Gf.Vec3f(*map(float, pts.min(0))), Gf.Vec3f(*map(float, pts.max(0)))])
    pv = UsdGeom.PrimvarsAPI(mesh).CreatePrimvar("st", Sdf.ValueTypeNames.TexCoord2fArray, UsdGeom.Tokens.vertex)
    pv.Set(Vt.Vec2fArray.FromNumpy(st))
    prim = mesh.GetPrim()
    prim.CreateAttribute("primvars:karma:object:dicingquality", Sdf.ValueTypeNames.Float).Set(1.0)
    prim.CreateAttribute("primvars:karma:object:displacebound", Sdf.ValueTypeNames.Float).Set(0.06)
    prim.CreateAttribute("primvars:karma:object:truedisplace", Sdf.ValueTypeNames.Int).Set(1)
    stage.DefinePrim("/World/Looks", "Scope")
    mat = stage.DefinePrim("/World/Looks/street_ground", "Material")
    mat.GetReferences().AddReference(os.path.join(master, "surfaces", "surfaces.usda").replace("\\", "/"),
                                     "/World/Looks/wash_sand_rippled")
    UsdShade.MaterialBindingAPI.Apply(prim).Bind(UsdShade.Material(mat))
    # the hole: the town's near faces with a corner inside the stand-in go
    idx = np.array(m.GetFaceVertexIndicesAttr().Get(), np.int64).reshape(-1, 4)
    inside = (P[:, 0] > x[0]) & (P[:, 0] < x[-1]) & (-P[:, 2] > north[-1]) & (-P[:, 2] < north[0])
    keep = ~inside[idx].any(1)
    hole = stage.OverridePrim(NEAR)
    hole.CreateAttribute("faceVertexCounts", Sdf.ValueTypeNames.IntArray).Set(
        Vt.IntArray.FromNumpy(np.full(int(keep.sum()), 4, np.int32)))
    hole.CreateAttribute("faceVertexIndices", Sdf.ValueTypeNames.IntArray).Set(
        Vt.IntArray.FromNumpy(idx[keep].reshape(-1).astype(np.int32)))
    stage.GetRootLayer().customLayerData = {
        "standIn": "a stand-in street ground for the traces' frames, until the surfaces lane makes Mos Eisley's",
        "heightsFrom": TOWN_USD + " " + NEAR}
    stage.Save()
    return path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("shot", choices=("walk", "street"))
    ap.add_argument("--master", default="C:/Users/tilak/tatooine-master")
    ap.add_argument("--sky-tools", required=True)
    ap.add_argument("--setting", default="morning")
    ap.add_argument("--res", nargs=2, type=int, default=[1600, 900])
    ap.add_argument("--samples", type=int, default=128)
    ap.add_argument("--tag", default="traces")
    ap.add_argument("--clean", action="store_true", help="the same frame without the traces, for the before")
    ap.add_argument("--white", type=float, default=5500)
    a = ap.parse_args()
    sys.path.insert(0, a.sky_tools)
    import apply_aerial as AA  # noqa: E402
    import camera as C  # noqa: E402
    import render as R  # noqa: E402
    import shade as SH  # noqa: E402

    master = a.master
    tag = a.tag + ("-clean" if a.clean else "")
    name = f"{time.strftime('%Y-%m-%d')}-{a.shot}-{a.setting}-{tag}"
    out = os.path.join(master, "renders", name)
    os.makedirs(out, exist_ok=True)
    traces = os.path.join(master, "weathering", "traces", a.shot, "traces.usda").replace("\\", "/")
    usd = os.path.join(out, "render.usda")
    exr_path = os.path.join(out, "frame.exr")
    layer = Sdf.Layer.CreateNew(usd, args={"format": "usda"})
    if not a.clean:
        layer.subLayerPaths.append(traces)
    if a.shot == "walk":
        layer.subLayerPaths.append(os.path.join(master, "stage", "tatooine.usda").replace("\\", "/"))
        cam_path = "/World/Cameras/walk"
    else:
        meta = json.load(open(os.path.join(master, "weathering", "traces", "street",
                                           json.load(open(os.path.join(master, "weathering", "traces", "street", "current.json")))["version"],
                                           "meta.json"), encoding="utf-8"))
        tdir = os.path.join(master, "weathering", "traces", "street")
        for p in (street_ground(master, meta, tdir), os.path.join(master, "sky", "sky.usd"),
                  os.path.join(master, TOWN_USD), os.path.join(master, "surfaces", "surfaces.usda")):
            layer.subLayerPaths.append(p.replace("\\", "/"))
        cam_path = "/World/Cameras/street"
    stage = Usd.Stage.Open(layer)
    stage.SetEditTarget(layer)
    stage.GetPrimAtPath("/World/Sky").GetVariantSets().GetVariantSet("setting").SetVariantSelection(a.setting)
    if a.shot == "walk" and stage.GetPrimAtPath("/World/Land/region"):
        stage.GetPrimAtPath("/World/Land/region").SetActive(False)
    R.add_settings(stage, "shot", cam_path, a.res, a.samples, exr_path)
    layer.Save()
    secs, r = R.run(usd, "shot")
    if not os.path.exists(exr_path):
        print("render failed", r.stderr[-2000:])
        sys.exit(1)
    info = json.load(open(os.path.join(master, "sky", a.setting, "suns.json"), encoding="utf-8"))
    cam = R.camera_info(stage, cam_path, a.res)
    rgb, depth = R.read_frame(exr_path)
    dirs, cos_axis = R.pixel_rays(cam, a.res)
    pic0, dev = C.develop(rgb, info["levelLux"], white_K=a.white)
    R.write_png(os.path.join(out, "frame-noair.png"), pic0)
    import glob
    tables = glob.glob(os.path.join(master, "sky", a.setting, "aerial-*.npz"))
    table = min(tables, key=lambda t: abs(float(os.path.basename(t).split("-")[-1][:-5]) - 1.7)) if tables else None
    if table:
        sp = os.path.join(master, "sky", a.setting, "shade.npz")
        aired = AA.apply(rgb, depth, dirs, cos_axis, AA.load(table), cam_pos=cam["position"],
                         shade=SH.Shade(sp) if os.path.exists(sp) else None)
        pic, _ = C.develop(aired, info["levelLux"], white_K=a.white)
        R.write_png(os.path.join(out, "frame.png"), pic)
    json.dump({"shot": a.shot, "setting": a.setting, "traces": None if a.clean else traces, "camera": cam,
               "levelLux": info["levelLux"], "develop": dev, "airTable": table, "renderer": "Karma XPU",
               "samples": a.samples, "res": a.res, "renderSeconds": round(secs, 1),
               "standIn": "street ground (see frames.py)" if a.shot == "street" else None},
              open(os.path.join(out, "settings.json"), "w", encoding="utf-8"), indent=1)
    print(name, f"{secs:.0f} s")


if __name__ == "__main__":
    main()
