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
faces, its heights read from the town's own test ground
(renders/2026-12-17-town-test-morning-r1/ground.usdc), bound to the
surfaces lane's `wash_sand_rippled` material by reference, with the town's
houses (town/work/test/town.usd), the sky, the person for scale, and the
plan's `street` camera (plan.json: eye 1.7 m over the main street, 28 mm).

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

TOWN = (-1370.0, 2340.0)  # plan.json's origin in the region
TEST = "renders/2026-12-17-town-test-morning-r1"


def street_ground(master, meta, out):
    """The stand-in street ground: a 4 cm mesh over the traces' patch."""
    path = os.path.join(out, "street_ground.usdc")
    if os.path.exists(path):
        return path
    src = Usd.Stage.Open(os.path.join(master, TEST, "ground.usdc"))
    m = UsdGeom.Mesh(src.GetPrimAtPath("/World/Town/Ground"))
    P = np.array(m.GetPointsAttr().Get(), np.float64)
    xs, zs = np.unique(np.round(P[:, 0], 4)), np.unique(np.round(P[:, 2], 4))
    grid = np.full((len(zs), len(xs)), np.nan)
    grid[np.searchsorted(zs, np.round(P[:, 2], 4)), np.searchsorted(xs, np.round(P[:, 0], 4))] = P[:, 1]
    f = meta["far"]
    size_x, size_z = f["sizeX"], f["sizeZ"]
    cell = 0.04
    nx, nz = int(round(size_x / cell)) + 1, int(round(size_z / cell)) + 1
    x = f["x0"] + np.arange(nx) * cell
    north = f["z0"] + size_z - np.arange(nz) * cell  # row 0 north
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
    nfx, nfz = f["samplesX"], f["samplesZ"]
    s = (XX - f["x0"] + 0.5 * f["cell"]) / (size_x + f["cell"])
    t = (north[:, None] - f["z0"] + 0.5 * f["cell"]) / (size_z + f["cell"]) + 0 * XX
    st = np.stack([s, t], -1).reshape(-1, 2).astype(np.float32)
    r = np.arange(nz - 1)[:, None] * nx + np.arange(nx - 1)[None, :]
    quads = np.stack([r, r + nx, r + nx + 1, r + 1], -1).reshape(-1)  # counter-clockwise seen from above
    stage = Usd.Stage.CreateNew(path)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    root = UsdGeom.Xform.Define(stage, "/World/Ground")
    root.AddTranslateOp().Set(Gf.Vec3d(TOWN[0], 0.0, -TOWN[1]))  # the town's frame, in double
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
    looks = stage.DefinePrim("/World/Looks", "Scope")
    mat = stage.DefinePrim("/World/Looks/street_ground", "Material")
    mat.GetReferences().AddReference(os.path.join(master, "surfaces", "surfaces.usda").replace("\\", "/"),
                                     "/World/Looks/wash_sand_rippled")
    UsdShade.MaterialBindingAPI.Apply(prim).Bind(UsdShade.Material(mat))
    stage.GetRootLayer().customLayerData = {"standIn": "a stand-in street ground for the traces' frames, until the surfaces lane makes Mos Eisley's"}
    stage.Save()
    return path


def street_camera(master, out, plan):
    c = next(c for c in plan["cameras"] if c["name"] == "street")
    path = os.path.join(out, "street_camera.usda")
    stage = Usd.Stage.CreateNew(path)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    eye = Gf.Vec3d(TOWN[0] + c["eye"][0], c["eye"][1] + 0.014, -(TOWN[1] + c["eye"][2]))
    at = Gf.Vec3d(TOWN[0] + c["look"][0], c["look"][1], -(TOWN[1] + c["look"][2]))
    m = Gf.Matrix4d().SetLookAt(eye, at, Gf.Vec3d(0, 1, 0)).GetInverse()
    cam = UsdGeom.Camera.Define(stage, "/World/Cameras/street")
    cam.CreateFocalLengthAttr(float(c["mm"]))
    cam.CreateHorizontalApertureAttr(36.0)
    cam.CreateVerticalApertureAttr(20.25)
    cam.CreateClippingRangeAttr(Gf.Vec2f(0.05, 200000))
    cam.AddTransformOp().Set(m)
    # the 1.8 m person, 9 m ahead and a little right, on the street
    person = stage.DefinePrim("/World/Town/ScaleStreet")
    person.GetReferences().AddReference(os.path.join(master, "life", "scale", "person.usd").replace("\\", "/"))
    x = UsdGeom.Xformable(person)
    x.AddTranslateOp().Set(Gf.Vec3d(c["eye"][0] + 1.6, 0.0, -(c["eye"][2] + 9.0)))
    x.AddRotateYOp().Set(200.0)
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
        plan = json.load(open(os.path.join(master, "town", "plan.json"), encoding="utf-8"))
        meta = json.load(open(os.path.join(master, "weathering", "traces", "street",
                                           json.load(open(os.path.join(master, "weathering", "traces", "street", "current.json")))["version"],
                                           "meta.json"), encoding="utf-8"))
        tdir = os.path.join(master, "weathering", "traces", "street")
        for p in (street_camera(master, out, plan), os.path.join(master, "sky", "sky.usd"),
                  os.path.join(master, "town", "work", "test", "town.usd"), street_ground(master, meta, tdir),
                  os.path.join(master, "surfaces", "surfaces.usda")):
            layer.subLayerPaths.append(p.replace("\\", "/"))
        cam_path = "/World/Cameras/street"
    stage = Usd.Stage.Open(layer)
    stage.SetEditTarget(layer)
    stage.GetPrimAtPath("/World/Sky").GetVariantSets().GetVariantSet("setting").SetVariantSelection(a.setting)
    if a.shot == "street":
        g = stage.GetPrimAtPath("/World/Town/Ground")
        if g:
            g.SetActive(False)  # the town's coarse test ground, under the stand-in
    elif stage.GetPrimAtPath("/World/Land/region"):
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
