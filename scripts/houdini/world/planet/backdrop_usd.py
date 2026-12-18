"""The backdrop's USD from backdrop.py's grids, published as planet/map/backdrop/vNNN with a pointer.

    python backdrop_usd.py <backdrop.py out dir> <planet/map dir> [--material /World/Looks/land_mouth]

Runs in any Python with pxr (Houdini's own python313 needs no licence). Writes
  planet/map/backdrop/vNNN/backdrop.usdc   /World/Planet/backdrop/{inner,outer}: flat in the land's chart
                                           (x east, y up, z = -north), quads, vertex normals, the land lane's
                                           ground masks as float primvars, displayColor as a fallback, bound to
                                           the stage's land material (--material)
  planet/map/backdrop/vNNN/meta.json       backdrop.py's numbers and the counts here
  planet/map/backdrop/vNNN/{inner,outer}.png  look-down previews
  planet/map/backdrop/current.json and planet/map/backdrop.usd (a sublayer of the current version), so the
  stage's full.py finds it as planet/map/*.usd and its sphere.py bends it with the land.
"""
import argparse
import json
import os
import shutil
import sys
import time
from pathlib import Path

import numpy as np
from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade, Vt

GROUND = ["rock", "talus", "gravel", "pavement", "varnish", "sand", "silt", "deposit", "fresh", "salt", "ledge"]
# fallback colours (linear albedo) when no material is bound: the region's palette, roughly
LIN = dict(rock=(0.30, 0.17, 0.09), talus=(0.27, 0.16, 0.09), gravel=(0.34, 0.21, 0.12), pavement=(0.18, 0.10, 0.055),
           sand=(0.55, 0.36, 0.18), silt=(0.52, 0.41, 0.27), deposit=(0.43, 0.29, 0.16), fresh=(0.55, 0.43, 0.27), salt=(0.75, 0.72, 0.66))


def mesh_from(stage, path, z, material):
    h = z["height"]
    g = z["ground"]
    hole = z["hole"]
    n = int(z["n"])
    x0, cell = float(z["x0"]), float(z["cell"])
    xs = x0 + np.arange(n) * cell
    X, NN = np.meshgrid(xs, xs)
    # quads (j, i) .. (j + 1, i + 1), counter-clockwise seen from above; none with a corner in the hole
    keep = ~(hole[:-1, :-1] | hole[:-1, 1:] | hole[1:, :-1] | hole[1:, 1:])
    jj, ii = np.nonzero(keep)
    q = np.stack([jj * n + ii, jj * n + ii + 1, (jj + 1) * n + ii + 1, (jj + 1) * n + ii], 1)
    used = np.zeros(n * n, bool)
    used[q.ravel()] = True
    remap = np.full(n * n, -1, np.int64)
    remap[used] = np.arange(used.sum())
    q = remap[q]
    P = np.stack([X.ravel(), h.ravel(), -NN.ravel()], 1)[used].astype(np.float32)
    gy, gx = np.gradient(h.astype(np.float64), cell)       # gy along north
    nr = np.stack([-gx, np.ones_like(gx), gy], -1).reshape(-1, 3)[used]
    nr = (nr / np.linalg.norm(nr, axis=1, keepdims=True)).astype(np.float32)
    m = UsdGeom.Mesh.Define(stage, path)
    m.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(P))
    m.CreateFaceVertexCountsAttr(Vt.IntArray.FromNumpy(np.full(len(q), 4, np.int32)))
    m.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(q.ravel().astype(np.int32)))
    m.CreateNormalsAttr(Vt.Vec3fArray.FromNumpy(nr))
    m.SetNormalsInterpolation(UsdGeom.Tokens.vertex)
    m.CreateSubdivisionSchemeAttr(UsdGeom.Tokens.none)
    m.CreateExtentAttr(Vt.Vec3fArray([Gf.Vec3f(*P.min(0).tolist()), Gf.Vec3f(*P.max(0).tolist())]))
    pv = UsdGeom.PrimvarsAPI(m)
    gf = g.reshape(-1, len(GROUND))[used].astype(np.float32) / 255.0
    for c, name in enumerate(GROUND):
        pv.CreatePrimvar(name, Sdf.ValueTypeNames.FloatArray, UsdGeom.Tokens.vertex).Set(Vt.FloatArray.FromNumpy(np.ascontiguousarray(gf[:, c])))
    col = np.full((len(gf), 3), 0.33, np.float32) * np.array([1.0, 0.62, 0.36], np.float32)
    for name in ["gravel", "pavement", "talus", "rock", "deposit", "fresh", "silt", "sand", "salt"]:
        w = gf[:, GROUND.index(name)][:, None]
        col = col * (1 - w) + np.array(LIN[name], np.float32) * w
    col *= (1 - 0.3 * gf[:, GROUND.index("varnish")])[:, None]
    pv.CreatePrimvar("displayColor", Sdf.ValueTypeNames.Color3fArray, UsdGeom.Tokens.vertex).Set(Vt.Vec3fArray.FromNumpy(col))
    if material:
        UsdShade.MaterialBindingAPI.Apply(m.GetPrim())
        m.GetPrim().CreateRelationship("material:binding", custom=False).SetTargets([Sdf.Path(material)])
    return dict(points=int(len(P)), quads=int(len(q)), cellM=cell, halfM=float(-x0))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("mapdir")
    ap.add_argument("--material", default="/World/Looks/land_mouth")
    a = ap.parse_args()
    src, mapdir = Path(a.src), Path(a.mapdir)
    root = mapdir / "backdrop"
    root.mkdir(parents=True, exist_ok=True)
    have = sorted(int(p.name[1:]) for p in root.glob("v[0-9][0-9][0-9]") if p.is_dir())
    ver = f"v{(have[-1] + 1 if have else 1):03d}"
    vdir = root / ver
    vdir.mkdir()
    meta = json.loads((src / "meta.json").read_text())
    stage = Usd.Stage.CreateNew(str(vdir / "backdrop.usdc"))
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    world = UsdGeom.Xform.Define(stage, "/World")
    stage.SetDefaultPrim(world.GetPrim())
    UsdGeom.Scope.Define(stage, "/World/Planet")
    UsdGeom.Xform.Define(stage, "/World/Planet/backdrop")
    counts = {}
    for part in ("inner", "outer"):
        counts[part] = mesh_from(stage, f"/World/Planet/backdrop/{part}", np.load(src / f"{part}.npz"), a.material)
        print(part, counts[part], flush=True)
    stage.GetRootLayer().customLayerData = {"tat": {"what": "the planet round the heartland (planet/backdrop.py, backdrop_usd.py)", "version": ver,
                                                    "map": meta["map"], "chart": meta["chart"], "material": a.material}}
    stage.GetRootLayer().Save()
    for f in ("inner.png", "outer.png"):
        if (src / f).exists():
            shutil.copy2(src / f, vdir / f)
    meta.update(version=ver, written=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), by="tat-planet", material=a.material,
                usd="backdrop.usdc", prims={"inner": "/World/Planet/backdrop/inner", "outer": "/World/Planet/backdrop/outer"}, counts=counts)
    (vdir / "meta.json").write_text(json.dumps(meta, indent=1))
    ptr = mapdir / "backdrop.usd"
    tmp = mapdir / "backdrop.usd.new"
    tmp.write_text("\n".join(["#usda 1.0", "(", f'    doc = "Tatooine\'s planet round the heartland, {ver} (planet/map/backdrop/{ver}/meta.json)"',
                              '    defaultPrim = "World"', "    metersPerUnit = 1", '    upAxis = "Y"', f"    subLayers = [@./backdrop/{ver}/backdrop.usdc@]", ")", ""]), newline="\n")
    os.replace(tmp, ptr)
    cur = root / "current.json.new"
    cur.write_text(json.dumps(dict(version=ver, path=f"{ver}/backdrop.usdc", meta=f"{ver}/meta.json", versions=[f"v{v:03d}" for v in have] + [ver],
                                   written=meta["written"]), indent=1))
    os.replace(cur, root / "current.json")
    print("published", vdir, flush=True)


if __name__ == "__main__":
    sys.exit(main())
