"""Blown sand from streamers.py as a USD layer of its own: points with true widths, velocities for the
shutter, the sand's colour, in a frame at the camera.

Run with Houdini's Python:
  hython scripts/houdini/world/sky/sand_usd.py <grains.npz> <out.usdc>

The world sits kilometres from the origin, where float32 positions step in half-millimetres: grains a
quarter of a millimetre across could not be drawn there. So the points sit under /World/Weather, whose
double translate puts them in place, and the renderer intersects them in that small frame. Binary,
because millions of points as text made a 560 MB layer. Render it under a stills shutter (1/250 s): a
1/30 s shutter's velocity blur over 575k points took 22 GB of the card.
"""
import json
import os
import sys

import numpy as np
from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade, Vt


def write(npz, usdc):
    z = np.load(npz)
    info = json.loads(str(z["info"]))
    tmp = usdc[:-5] + ".new.usdc"
    if os.path.exists(tmp):
        os.remove(tmp)
    stage = Usd.Stage.Open(Sdf.Layer.CreateNew(tmp))
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    world = UsdGeom.Xform.Define(stage, "/World")
    stage.SetDefaultPrim(world.GetPrim())
    p64 = np.asarray(z["positions"], np.float64)
    origin = np.round(np.median(p64, axis=0)) if len(p64) else np.zeros(3)
    frame = UsdGeom.Xform.Define(stage, "/World/Weather")
    frame.AddTranslateOp(UsdGeom.XformOp.PrecisionDouble).Set(Gf.Vec3d(*map(float, origin)))
    pts = UsdGeom.Points.Define(stage, "/World/Weather/blownSand")
    p = (p64 - origin).astype(np.float32)
    pts.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(p))
    pts.CreateVelocitiesAttr(Vt.Vec3fArray.FromNumpy(z["velocities"].astype(np.float32)))
    pts.CreateWidthsAttr(Vt.FloatArray.FromNumpy(z["widths"].astype(np.float32)))
    pts.SetWidthsInterpolation(UsdGeom.Tokens.vertex)
    if len(p):
        pts.CreateExtentAttr([Gf.Vec3f(*map(float, p.min(0) - 1)), Gf.Vec3f(*map(float, p.max(0) + 1))])
    prim = pts.GetPrim()
    prim.CreateAttribute("primvars:karma:object:geovelblur", Sdf.ValueTypeNames.Int).Set(1)
    mat = UsdShade.Material.Define(stage, "/World/Weather/Looks/sandGrain")
    sh = UsdShade.Shader.Define(stage, "/World/Weather/Looks/sandGrain/S")
    sh.CreateIdAttr("UsdPreviewSurface")
    sh.CreateInput("diffuseColor", Sdf.ValueTypeNames.Color3f).Set(Gf.Vec3f(*map(float, info["colourRec709"])))
    sh.CreateInput("roughness", Sdf.ValueTypeNames.Float).Set(0.6)
    mat.CreateSurfaceOutput().ConnectToSource(sh.ConnectableAPI(), "surface")
    UsdShade.MaterialBindingAPI.Apply(prim).Bind(mat)
    stage.GetRootLayer().customLayerData = {"madeBy": "scripts/houdini/world/sky/sand_usd.py", "from": os.path.basename(npz),
                                            "points": int(len(p)), "shutterS": 0.004}
    stage.GetRootLayer().Save()
    del stage
    os.replace(tmp, usdc)
    return info


if __name__ == "__main__":
    print(json.dumps(write(sys.argv[1], sys.argv[2]))[:400])
