"""Write a particle run for Houdini: bgeo.sc points per frame, a VDB density of the dust per frame, one USD.

Run with hython:  hython particles_houdini.py [out_dir]
With no argument it runs the test (a person across four ground bands and a landspeeder pass, frames 1-120
at 24 fps, wind 2 m/s toward +X) and writes to <TAT_SHARED>/physics/particles/v001/test/:
    bgeo/particles.####.bgeo.sc   points: kind (string), pscale, v, age, life, Cd (+ density 0.02)
    vdb/dust.####.vdb             dust density: Volume Rasterize Attributes, voxel 1 cm, gaussian of radius r(t)
    test.usd                      points (not dust) as UsdGeomPoints time samples, dust as OpenVDBAsset per frame
    preview.png, counts.json

Frame f is at t = (f - 1) / 24 s. pscale is the radius (Houdini sphere convention): the grain size / 2, for
dust the blob radius r(t); USD widths are diameters.
"""
import json
import math
import os
import sys
import time

import hou
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import particles as P  # noqa: E402

SHARED = os.environ.get("TAT_SHARED", "C:/Users/tilak/tatooine-master")
FPS = 24.0
VOXEL = 0.01                # near
VOXEL_FAR = 0.05            # presets: 1 cm near, 5 cm far. A fixed 1 cm VDB of the grown blobs (r to ~1 m) was 0.6-1.3 GB a frame.
VOXEL_PER_RADIUS = 8.0      # per frame voxel = clip(median dust radius / 8, 1 cm, 5 cm)
DUST_DENSITY = 0.02
# placeholder ground colours until the surfaces' own colours are wired in
GROUND_CD = {"sand": (0.76, 0.64, 0.44), "dune_sand": (0.80, 0.66, 0.45), "gravel": (0.55, 0.51, 0.46),
             "hardpan": (0.62, 0.54, 0.43), "salt_crust": (0.90, 0.89, 0.85), "mud": (0.30, 0.22, 0.15),
             "rock": (0.50, 0.42, 0.35)}


def cd_for(parts):
    cols = np.array([GROUND_CD[m] for m in parts["materials"]])
    cd = cols[parts["mat"]]
    dust = parts["kind"] == P.KINDS.index("dust")
    cd[dust] = np.clip(cd[dust] * 1.15, 0, 1)             # dust albedo: the ground colour lightened 15%
    return cd


# ----------------------------------------------------------------------------- Houdini writers

def write_points(path, parts, sim, f, cd):
    idx = np.where(sim["alive"][f])[0]
    dust = parts["kind"][idx] == P.KINDS.index("dust")
    pscale = np.where(dust, sim["size"][f][idx], sim["size"][f][idx] * 0.5)
    geo = hou.Geometry()
    geo.addAttrib(hou.attribType.Point, "kind", "")
    geo.addAttrib(hou.attribType.Point, "pscale", 1.0)
    geo.addAttrib(hou.attribType.Point, "v", (0.0, 0.0, 0.0))
    geo.addAttrib(hou.attribType.Point, "age", 0.0)
    geo.addAttrib(hou.attribType.Point, "life", 0.0)
    geo.addAttrib(hou.attribType.Point, "Cd", (1.0, 1.0, 1.0))
    geo.addAttrib(hou.attribType.Point, "density", DUST_DENSITY)
    n = len(idx)
    if n:
        geo.createPoints([tuple(float(c) for c in q) for q in sim["pos"][f][idx]])
        geo.setPointStringAttribValues("kind", [P.KINDS[k] for k in parts["kind"][idx]])
        geo.setPointFloatAttribValues("pscale", pscale.astype(np.float32).tolist())
        geo.setPointFloatAttribValues("v", sim["vel"][f][idx].astype(np.float32).ravel().tolist())
        geo.setPointFloatAttribValues("age", sim["age"][f][idx].astype(np.float32).tolist())
        geo.setPointFloatAttribValues("life", parts["life"][idx].astype(np.float32).tolist())
        geo.setPointFloatAttribValues("Cd", cd[idx].astype(np.float32).ravel().tolist())
    geo.saveToFile(path)
    return n


class DustRasteriser:
    """file SOP -> blast (not dust) -> Volume Rasterize Attributes -> save a .vdb. One network, the file parm changes."""

    def __init__(self, voxel=VOXEL):
        g = hou.node("/obj").createNode("geo", "dust_raster")
        self.f = g.createNode("file")
        bl = g.createNode("blast")
        bl.setInput(0, self.f)
        bl.parm("grouptype").set("points")
        bl.parm("group").set("@kind=dust")
        bl.parm("negate").set(1)                          # delete everything that is not dust
        self.r = g.createNode("volumerasterizeattributes")
        self.r.setInput(0, bl)
        self.r.parm("attributes").set("density")
        self.r.parm("densityattrib").set("density")
        self.r.parm("filter").set("gauss")
        self.r.parm("voxelsize").set(voxel)
        self.r.parm("particlescale").set(1.0)

    def run(self, bgeo, vdb, voxel=None):
        if voxel is not None:
            self.r.parm("voxelsize").set(voxel)
        self.f.parm("file").set(bgeo.replace("\\", "/"))
        self.r.cook(force=True)
        geo = self.r.geometry()
        if not geo.prims():
            return False
        geo.saveToFile(vdb)
        return True


def write_usd(path, parts, sim, frames, vdb_names, cd):
    from pxr import Sdf, Usd, UsdGeom, UsdVol, Vt
    stage = Usd.Stage.CreateNew(path)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    stage.SetTimeCodesPerSecond(FPS)
    stage.SetFramesPerSecond(FPS)
    stage.SetStartTimeCode(frames[0])
    stage.SetEndTimeCode(frames[-1])
    root = UsdGeom.Xform.Define(stage, "/Particles")
    stage.SetDefaultPrim(root.GetPrim())
    prims = {}
    for kn in P.KINDS:
        if kn == "dust":
            continue
        pr = UsdGeom.Points.Define(stage, "/Particles/%s" % kn)
        pr.CreateVelocitiesAttr()
        UsdGeom.PrimvarsAPI(pr).CreatePrimvar("displayColor", Sdf.ValueTypeNames.Color3fArray, UsdGeom.Tokens.vertex)
        prims[kn] = pr
    vol = UsdVol.Volume.Define(stage, "/Particles/dust")
    fld = UsdVol.OpenVDBAsset.Define(stage, "/Particles/dust/density")
    fld.CreateFieldNameAttr("density")
    vol.CreateFieldRelationship("density", fld.GetPath())
    fp = fld.CreateFilePathAttr()
    for i, f in enumerate(frames):
        tc = float(f)
        a = sim["alive"][i]
        for kn, pr in prims.items():
            sel = np.where(a & (parts["kind"] == P.KINDS.index(kn)))[0]
            pr.GetPointsAttr().Set(Vt.Vec3fArray.FromNumpy(np.ascontiguousarray(sim["pos"][i][sel], np.float32)), tc)
            pr.GetWidthsAttr().Set(Vt.FloatArray.FromNumpy(np.ascontiguousarray(sim["size"][i][sel], np.float32)), tc)
            pr.GetVelocitiesAttr().Set(Vt.Vec3fArray.FromNumpy(np.ascontiguousarray(sim["vel"][i][sel], np.float32)), tc)
            UsdGeom.PrimvarsAPI(pr).GetPrimvar("displayColor").Set(Vt.Vec3fArray.FromNumpy(np.ascontiguousarray(cd[sel], np.float32)), tc)
        fp.Set(Sdf.AssetPath(vdb_names[i] or ""), tc)
    stage.GetRootLayer().Save()


# ----------------------------------------------------------------------------- preview and counts

def preview(path, parts, sim, frames_pick, width=1600):
    from PIL import Image, ImageDraw, ImageFont
    font = ImageFont.load_default(size=16)
    col = {"scatter": (255, 170, 60), "pebble": (90, 170, 255), "splash": (200, 110, 50),
           "flake": (255, 255, 255), "dust": (190, 190, 190)}
    panels = []
    for f in frames_pick:
        i = f - 1
        pos = sim["pos"][i]
        sel = np.where(sim["alive"][i])[0]
        x0 = float(pos[sel, 0].min()) - 0.5 if len(sel) else -3.0
        x1 = float(pos[sel, 0].max()) + 0.5 if len(sel) else 3.0
        if x1 - x0 < 6.0:
            c = 0.5 * (x0 + x1)
            x0, x1 = c - 3.0, c + 3.0
        ppm = width / (x1 - x0)
        top = max(2.0, float(pos[sel, 1].max()) + 0.3 if len(sel) else 2.0)
        h = min(int(top * ppm) + 40, 700)
        im = Image.new("RGB", (width, h), (28, 32, 42))
        dr = ImageDraw.Draw(im, "RGBA")
        gy = h - 30
        dr.rectangle([0, gy, width, h], fill=(70, 60, 48))
        order = np.argsort(parts["kind"][sel] != 0, kind="stable")      # dust first, dots over it
        for j in sel[order]:
            kn = P.KINDS[parts["kind"][j]]
            px = (pos[j, 0] - x0) * ppm
            py = gy - pos[j, 1] * ppm
            if kn == "dust":
                r = max(1.5, float(sim["size"][i, j]) * ppm)
                dr.ellipse([px - r, py - r, px + r, py + r], fill=(200, 200, 200, 14))
            else:
                dr.ellipse([px - 2, py - 2, px + 2, py + 2], fill=col[kn] + (255,))
        dr.rectangle([20, h - 14, 20 + ppm, h - 10], fill=(255, 255, 255))
        dr.text((20 + ppm + 8, h - 22), "1 m", fill=(255, 255, 255), font=font)
        dr.text((width - 560, 6), "frame %d  t=%.2f s  x %.1f..%.1f m  %d alive  (%.0f px/m)"
                % (f, (f - 1) / FPS, x0, x1, len(sel), ppm), fill=(255, 255, 255), font=font)
        lx = 20
        for kn in P.KINDS:
            dr.ellipse([lx, 10, lx + 8, 18], fill=col[kn] + (255,))
            dr.text((lx + 12, 4), kn, fill=(255, 255, 255), font=font)
            lx += 90
        panels.append(np.asarray(im))
        panels.append(np.zeros((4, width, 3), np.uint8))
    Image.fromarray(np.concatenate(panels, axis=0)).save(path)


def counts(parts, sim):
    emitted = {}
    for ki, kn in enumerate(P.KINDS):
        for mi, mn in enumerate(parts["materials"]):
            n = int(((parts["kind"] == ki) & (parts["mat"] == mi)).sum())
            if n:
                emitted.setdefault(kn, {})[mn] = n
    per = {kn: int((parts["kind"] == ki).sum()) for ki, kn in enumerate(P.KINDS)}
    alive = sim["alive"]
    tot = alive.sum(1)
    peak_kind = {}
    for ki, kn in enumerate(P.KINDS):
        c = (alive & (parts["kind"] == ki)[None, :]).sum(1)
        peak_kind[kn] = {"peakAlive": int(c.max()), "frame": int(c.argmax()) + 1}
    return {"emittedPerKind": per, "emittedPerKindPerMaterial": emitted,
            "emittedBySource": {"contacts": int((parts["src"] == 0).sum()), "hover": int((parts["src"] == 1).sum())},
            "peakAlive": {"total": int(tot.max()), "frame": int(tot.argmax()) + 1, "perKind": peak_kind},
            "landings": {k: len(v) for k, v in sim["landings"].items()}}


# ----------------------------------------------------------------------------- the run

def run(out_dir, footsteps, hover, material_fn, frames, wind, seed, name, materials, presets, ground_fn=None,
        voxel=None, pick=(24, 48, 72, 96)):
    os.makedirs(os.path.join(out_dir, "bgeo"), exist_ok=True)
    os.makedirs(os.path.join(out_dir, "vdb"), exist_ok=True)
    t0 = time.time()
    parts = P.emit(footsteps, hover, materials, presets, seed, material_fn, ground_fn)
    tf = (np.asarray(frames, float) - 1.0) / FPS
    sim = P.simulate(parts, tf, ground_fn, wind, presets, materials)
    t_sim = time.time() - t0
    cd = cd_for(parts)
    t0 = time.time()
    ras = DustRasteriser(voxel or VOXEL)
    vdb_names = []
    voxels = []
    t_vdb = 0.0
    for i, f in enumerate(frames):
        bg = os.path.join(out_dir, "bgeo", "particles.%04d.bgeo.sc" % f)
        write_points(bg, parts, sim, i, cd)
        ta = time.time()
        vx = voxel
        if vx is None:                                    # 1 cm while the blobs are small, up to 5 cm far / when they are big
            dr = sim["size"][i][sim["alive"][i] & (parts["kind"] == P.KINDS.index("dust"))]
            vx = float(np.clip(np.median(dr) / VOXEL_PER_RADIUS, VOXEL, VOXEL_FAR)) if len(dr) else VOXEL
        voxels.append(round(vx, 4))
        ok = ras.run(bg, os.path.join(out_dir, "vdb", "dust.%04d.vdb" % f), vx)
        t_vdb += time.time() - ta
        vdb_names.append("./vdb/dust.%04d.vdb" % f if ok else None)
    write_usd(os.path.join(out_dir, name + ".usd"), parts, sim, frames, vdb_names, cd)
    t_write = time.time() - t0
    c = counts(parts, sim)
    c["timeEmitSimS"] = round(t_sim, 2)
    c["timeWriteS"] = round(t_write, 2)
    c["timeVdbS"] = round(t_vdb, 2)
    c["dustVoxelM"] = {"min": min(voxels), "max": max(voxels)}
    with open(os.path.join(out_dir, "counts.json"), "w") as fh:
        json.dump(c, fh, indent=1)
    preview(os.path.join(out_dir, "preview.png"), parts, sim, pick)
    return parts, sim, c


# ----------------------------------------------------------------------------- the test scene

BANDS = [("sand", -3.0, -1.5), ("mud", -1.5, 0.0), ("gravel", 0.0, 1.5), ("hardpan", 1.5, 3.0)]


def band(x):
    for n, a, b in BANDS:
        if a <= x < b:
            return n
    return "sand"                                         # sand everywhere beyond the 6 m strip


def test_scene():
    fs = []
    for k in range(8):                                    # the person of test_walk.py, one step per 0.55 s
        x = -2.625 + 0.75 * k
        side, z = ("R", 0.08) if k % 2 == 0 else ("L", -0.08)
        fs.append({"p": [x, 0.0, z], "headingRad": math.pi / 2, "load": "person", "material": band(x),
                   "side": side, "t": 0.55 * k})
    hover = []
    n = int(round(40.0 / 15.0 * FPS))
    for k in range(n + 1):                                # landspeeder along z = 1.5, 15 m/s, hover 0.6 m
        t = k / FPS
        hover.append({"t": t, "p": [-20.0 + 15.0 * t, 0.6, 1.5], "v": [15.0, 0.0, 0.0], "load": "landspeeder"})
    return fs, hover


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(SHARED, "physics", "particles", "v001", "test")
    mat = P.load_json(os.path.join(HERE, "materials.json"))
    pre = P.load_json(os.path.join(HERE, "particles_presets.json"))
    fs, hover = test_scene()
    parts, sim, c = run(out, fs, hover, lambda x, z: band(x), list(range(1, 121)), [2.0, 0.0, 0.0], 1, "test", mat,
                        pre)
    print(json.dumps(c, indent=1))


if __name__ == "__main__":
    main()
