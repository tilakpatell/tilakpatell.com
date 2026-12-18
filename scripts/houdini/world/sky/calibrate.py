"""Calibrate the light: a grey ball, a chrome ball and a colour chart on the land, in each setting.

Run with Houdini's Python, after sky_usd.py:
  hython scripts/houdini/world/sky/calibrate.py --sky C:/Users/tilak/tatooine-master/sky/sky.usd \
      --tile C:/Users/tilak/houdini-terrain/out-mac/astra/houdini/tatooine-hero-3750-3300 \
      --recipe scripts/houdini/world/recipes/tatooine/sky.json \
      --out C:/Users/tilak/tatooine-master/renders/<date>-calib --res 960 540

The land is a tile's height (the land lane's land.usd when it comes); its ground is one
Lambertian albedo, the recipe's sand under a white light, so what is measured is the light
and not a surface. On a spot near the canyon's mouth that sees both suns in every setting
stand:
  - an 18% grey ball (25 cm), the photographer's sun-to-shade and the shadow's colour;
  - a chrome ball (25 cm, reflectance 0.62), the sky and suns as the camera sees them;
  - a 24-patch colour chart (the classic chart's published sRGB values), tilted to the sky.
Karma XPU renders absolute light (cd/m2); camera.py develops it with the lane's one response.
measure() reads the numbers off the render: the ball's lit side against its shade side,
sunlit ground against the ball's shadow on it, the shadow's colour, a sunlit white's colour.
"""
import argparse
import json
import math
import os
import subprocess
import sys
import time

import numpy as np
import OpenImageIO as oiio
from pxr import Gf, Sdf, Usd, UsdGeom, UsdLux, UsdShade, Vt

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import camera as C  # noqa: E402
import spectra as S  # noqa: E402

FOCAL = 28.0
RENDER_SCALE = 2.0 ** -13  # the sky's lights carry an exposure of -13 (sky_usd.py)
HUSK = r"C:\Program Files\Side Effects Software\Houdini 22.0.508\bin\husk.exe"
SETTINGS = ("morning", "noon", "sunset")

# The classic 24-patch chart, sRGB (D65) as published by its maker after 2009, row by row
CHART = [
    (115, 82, 68), (194, 150, 130), (98, 122, 157), (87, 108, 67), (133, 128, 177), (103, 189, 170),
    (214, 126, 44), (80, 91, 166), (193, 90, 99), (94, 60, 108), (157, 188, 64), (224, 163, 46),
    (56, 61, 150), (70, 148, 73), (175, 54, 60), (231, 199, 31), (187, 86, 149), (8, 133, 161),
    (243, 243, 242), (200, 200, 200), (160, 160, 160), (122, 122, 121), (85, 85, 85), (52, 52, 52),
]


def srgb_to_linear(c):
    c = np.asarray(c, float) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def read_image(path):
    i = oiio.ImageInput.open(path)
    a = np.asarray(i.read_image(oiio.FLOAT))
    i.close()
    return a


def write_png(path, rgb01):
    h, w = rgb01.shape[:2]
    o = oiio.ImageOutput.create(path)
    o.open(path, oiio.ImageSpec(w, h, 3, oiio.UINT8))
    o.write_image(np.ascontiguousarray((np.clip(rgb01, 0, 1) * 255 + 0.5).astype(np.uint8)))
    o.close()


class Tile:
    """A height raster in region coordinates: x east, z north, row 0 the north edge, 1 m cells."""

    def __init__(self, folder):
        with open(os.path.join(folder, "meta.json"), encoding="utf-8") as f:
            self.meta = json.load(f)
        self.h = read_image(os.path.join(folder, self.meta["height"]))[..., 0] + self.meta.get("datumM", 0.0)
        win = self.meta["window"]
        self.x0, self.z0, self.size = win["x0"], win["z0"], win["size"]
        self.n = self.h.shape[0]
        self.step = self.size / (self.n - 1)

    def rc(self, x, z):
        return (self.z0 + self.size - z) / self.step, (x - self.x0) / self.step

    def height(self, x, z):
        r, c = self.rc(x, z)
        r0 = int(np.clip(math.floor(r), 0, self.n - 2))
        c0 = int(np.clip(math.floor(c), 0, self.n - 2))
        a, b = r - r0, c - c0
        h = self.h
        return float((1 - a) * ((1 - b) * h[r0, c0] + b * h[r0, c0 + 1]) + a * ((1 - b) * h[r0 + 1, c0] + b * h[r0 + 1, c0 + 1]))

    def sees(self, x, z, d, lift=0.2, reach=3000.0):
        """True when a direction (x east, y up, z = -north) from a point clears the land."""
        y = self.height(x, z) + lift
        t = 1.0
        while t < reach:
            px, py, pnorth = x + d[0] * t, y + d[1] * t, z - d[2] * t
            r, c = self.rc(px, pnorth)
            if not (0 <= r < self.n - 1 and 0 <= c < self.n - 1):
                return True
            if self.height(px, pnorth) > py:
                return False
            t += max(1.0, t * 0.02)
        return True

    def mesh(self, stage, path, stride=1):
        h = self.h[::stride, ::stride]
        n = h.shape[0]
        step = self.step * stride
        cols, rows = np.meshgrid(np.arange(n), np.arange(n))
        x = self.x0 + cols * step
        north = self.z0 + self.size - rows * step
        pts = np.stack([x, h, -north], -1).reshape(-1, 3).astype(np.float32)
        i = np.arange(n * n).reshape(n, n)
        a, b, c, d = i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]
        # counter-clockwise seen from above (+y)
        quads = np.stack([a, d, c, b], -1).reshape(-1)
        m = UsdGeom.Mesh.Define(stage, path)
        m.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(pts))
        m.CreateFaceVertexCountsAttr(Vt.IntArray.FromNumpy(np.full((n - 1) ** 2, 4, np.int32)))
        m.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(quads.astype(np.int32)))
        m.CreateSubdivisionSchemeAttr("none")
        m.CreateOrientationAttr(UsdGeom.Tokens.rightHanded)
        return m


def preview(stage, path, diffuse, roughness=1.0, metallic=0.0, specular=0.0):
    mat = UsdShade.Material.Define(stage, path)
    sh = UsdShade.Shader.Define(stage, path + "/S")
    sh.CreateIdAttr("UsdPreviewSurface")
    sh.CreateInput("diffuseColor", Sdf.ValueTypeNames.Color3f).Set(Gf.Vec3f(*[float(v) for v in diffuse]))
    sh.CreateInput("roughness", Sdf.ValueTypeNames.Float).Set(float(roughness))
    sh.CreateInput("metallic", Sdf.ValueTypeNames.Float).Set(float(metallic))
    if metallic == 0.0:
        sh.CreateInput("useSpecularWorkflow", Sdf.ValueTypeNames.Int).Set(1)
        sh.CreateInput("specularColor", Sdf.ValueTypeNames.Color3f).Set(Gf.Vec3f(specular, specular, specular))
    mat.CreateSurfaceOutput().ConnectToSource(sh.ConnectableAPI(), "surface")
    return mat


def bind(prim, mat):
    UsdShade.MaterialBindingAPI.Apply(prim).Bind(mat)


def quad(stage, path, centre, right, up, w, h, mat):
    c, r, u = np.array(centre), np.array(right), np.array(up)
    pts = [c - r * w / 2 - u * h / 2, c + r * w / 2 - u * h / 2, c + r * w / 2 + u * h / 2, c - r * w / 2 + u * h / 2]
    m = UsdGeom.Mesh.Define(stage, path)
    m.CreatePointsAttr([Gf.Vec3f(*map(float, p)) for p in pts])
    m.CreateFaceVertexCountsAttr([4])
    m.CreateFaceVertexIndicesAttr([0, 1, 2, 3])
    m.CreateSubdivisionSchemeAttr("none")
    bind(m.GetPrim(), mat)
    return m


def find_spot(tile, suns_by_setting, near, radius=260.0):
    """The flattest spot nearest `near` (region x, z) that sees both suns in every setting."""
    best = None
    for rr in np.arange(0, radius, 8.0):
        for ang in np.linspace(0, 2 * math.pi, max(1, int(rr / 4)), endpoint=False):
            x, z = near[0] + rr * math.cos(ang), near[1] + rr * math.sin(ang)
            hs = [tile.height(x + dx, z + dz) for dx, dz in ((-3, 0), (3, 0), (0, -3), (0, 3))]
            if max(hs) - min(hs) > 0.6:
                continue
            if all(tile.sees(x, z, d) for suns in suns_by_setting.values() for d in suns):
                best = (x, z)
                break
        if best:
            break
    return best


def build(stage_path, sky_usd, tile, recipe, spot, look_at, res, samples, sun=None):
    stage = Usd.Stage.Open(Sdf.Layer.CreateNew(stage_path, args={"format": "usda"}))
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    world = UsdGeom.Xform.Define(stage, "/World")
    stage.SetDefaultPrim(world.GetPrim())
    stage.GetRootLayer().subLayerPaths.append(sky_usd.replace("\\", "/"))
    nm = np.arange(380, 781, 10.0)
    alb_tab = recipe["air"]["groundAlbedo"]
    keys = sorted((float(k), float(v)) for k, v in alb_tab.items() if not k.startswith("_"))
    refl = np.interp(nm, [k for k, _ in keys], [v for _, v in keys])
    ground_rgb = S.reflectance_to_rec709(refl, nm)
    ground = tile.mesh(stage, "/World/Land/standin")
    bind(ground.GetPrim(), preview(stage, "/World/Looks/sand_flat", ground_rgb))

    x, z = spot
    y = tile.height(x, z)
    p0 = np.array([x, y, -z])
    look = np.array([look_at[0], tile.height(*look_at) + 1.0, -look_at[1]])
    fwd = look - p0
    fwd[1] = 0
    fwd /= np.linalg.norm(fwd)
    right = np.cross(fwd, [0, 1, 0])
    right /= np.linalg.norm(right)
    # the props in a row across the view, 3.2 m in front of a camera 1 m up
    cam = p0 - fwd * 3.2 + np.array([0, 1.0, 0])
    r = 0.125
    grey_c = p0 - right * 0.55 + np.array([0, r, 0])
    grey_c[1] = tile.height(grey_c[0], -grey_c[2]) + r
    chrome_c = p0 + right * 0.55 + np.array([0, r, 0])
    chrome_c[1] = tile.height(chrome_c[0], -chrome_c[2]) + r
    for name, c, mat in (
        ("grey", grey_c, preview(stage, "/World/Looks/grey18", (0.18, 0.18, 0.18))),
        ("chrome", chrome_c, preview(stage, "/World/Looks/chrome", (0.62, 0.62, 0.62), roughness=0.0, metallic=1.0)),
    ):
        s = UsdGeom.Sphere.Define(stage, f"/World/Calibration/{name}")
        s.CreateRadiusAttr(r)
        UsdGeom.Xformable(s).AddTranslateOp().Set(Gf.Vec3d(*map(float, c)))
        bind(s.GetPrim(), mat)
    # the chart on a post, tilted back 35 degrees so it sees the sky as a card held up does
    tilt = math.radians(35)
    n = -fwd * math.cos(tilt) + np.array([0, 1, 0]) * math.sin(tilt)
    up = np.cross(n, right)
    up /= np.linalg.norm(up)
    chart_c = p0 + np.array([0, 0, 0]) + up * 0.0
    chart_c[1] = tile.height(chart_c[0], -chart_c[2]) + 0.55
    board = preview(stage, "/World/Looks/chartboard", (0.03, 0.03, 0.03))
    quad(stage, "/World/Calibration/chart/board", chart_c - n * 0.002, -right, up, 0.28, 0.19, board)
    patches = []
    for i, srgb in enumerate(CHART):
        row, col = divmod(i, 6)
        pc = chart_c + right * ((col - 2.5) * 0.043) + up * ((1.5 - row) * 0.043)
        m = preview(stage, f"/World/Looks/chart{i:02d}", srgb_to_linear(srgb))
        quad(stage, f"/World/Calibration/chart/p{i:02d}", pc, -right, up, 0.037, 0.037, m)
        patches.append(pc)
    post = UsdGeom.Cylinder.Define(stage, "/World/Calibration/chart/post")
    post.CreateRadiusAttr(0.012)
    post.CreateHeightAttr(0.5)
    post.CreateAxisAttr("Y")
    UsdGeom.Xformable(post).AddTranslateOp().Set(Gf.Vec3d(float(chart_c[0]), float(chart_c[1] - 0.3), float(chart_c[2] + 0.0) ) )
    bind(post.GetPrim(), preview(stage, "/World/Looks/postgrey", (0.2, 0.2, 0.2)))

    # the camera: 28 mm on a full-frame sensor, as the walk shot, pitched 8 degrees down
    camp = UsdGeom.Camera.Define(stage, "/World/Cameras/calib")
    camp.CreateFocalLengthAttr(FOCAL)
    camp.CreateHorizontalApertureAttr(36.0)
    camp.CreateVerticalApertureAttr(36.0 * res[1] / res[0])
    camp.CreateClippingRangeAttr(Gf.Vec2f(0.05, 200000))
    target = cam + fwd * 10.0 - np.array([0, 10.0 * math.tan(math.radians(8)), 0])
    m = Gf.Matrix4d().SetLookAt(Gf.Vec3d(*map(float, cam)), Gf.Vec3d(*map(float, target)), Gf.Vec3d(0, 1, 0)).GetInverse()
    UsdGeom.Xformable(camp).AddTransformOp().Set(m)

    # a second camera toward the suns, sky in frame: Tatoo I 25 degrees right of the middle, the horizon low
    names = ["calib"]
    if sun is not None:
        az = math.atan2(sun[0], -sun[2]) - math.radians(25)
        look_dir = np.array([math.sin(az), math.tan(math.radians(6)), -math.cos(az)])
        sv = UsdGeom.Camera.Define(stage, "/World/Cameras/skyview")
        sv.CreateFocalLengthAttr(FOCAL)
        sv.CreateHorizontalApertureAttr(36.0)
        sv.CreateVerticalApertureAttr(36.0 * res[1] / res[0])
        sv.CreateClippingRangeAttr(Gf.Vec2f(0.05, 200000))
        eye = cam + np.array([0, 0.7, 0])
        mv = Gf.Matrix4d().SetLookAt(Gf.Vec3d(*map(float, eye)), Gf.Vec3d(*map(float, eye + look_dir)), Gf.Vec3d(0, 1, 0)).GetInverse()
        UsdGeom.Xformable(sv).AddTransformOp().Set(mv)
        names.append("skyview")
    for name in names:
        rs = stage.DefinePrim(f"/Render/{name}", "RenderSettings")
        rs.CreateRelationship("camera").SetTargets([f"/World/Cameras/{name}"])
        rs.CreateAttribute("resolution", Sdf.ValueTypeNames.Int2).Set(Gf.Vec2i(*res))
        rs.CreateAttribute("karma:global:pathtracedsamples", Sdf.ValueTypeNames.Int).Set(samples)
        rs.CreateAttribute("karma:global:diffuselimit", Sdf.ValueTypeNames.Int).Set(4)
    stage.GetRootLayer().Save()
    geo = {
        "camera": cam.tolist(), "target": target.tolist(), "focalMm": FOCAL, "res": list(res),
        "grey": grey_c.tolist(), "chrome": chrome_c.tolist(), "radius": r, "patches": [p.tolist() for p in patches],
        "chartNormal": n.tolist(), "spot": [x, z], "groundAlbedoRgb": ground_rgb.tolist(),
    }
    return geo


def project(geo, p):
    cam = np.array(geo["camera"])
    fwd = np.array(geo["target"]) - cam
    fwd /= np.linalg.norm(fwd)
    right = np.cross(fwd, [0, 1, 0])
    right /= np.linalg.norm(right)
    up = np.cross(right, fwd)
    v = np.array(p) - cam
    zc = v @ fwd
    w, h = geo["res"]
    f = geo["focalMm"] / 36.0 * w
    return w / 2 + f * (v @ right) / zc, h / 2 - f * (v @ up) / zc


def lum(rgb):
    return float(0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2])


def measure(img, geo, suns):
    """The numbers off a render in cd/m2."""
    w, h = geo["res"]
    out = {}
    # the grey ball: pixels inside its disc, their brightest and darkest
    cx, cy = project(geo, geo["grey"])
    edge = project(geo, np.array(geo["grey"]) + np.array([0, geo["radius"], 0]))
    rad = abs(cy - edge[1]) * 0.85
    yy, xx = np.mgrid[0:h, 0:w]
    inside = (xx - cx) ** 2 + (yy - cy) ** 2 < rad * rad
    vals = img[inside][:, :3]
    if len(vals) > 20:
        L = vals @ np.array([0.2126, 0.7152, 0.0722])
        lit = vals[L >= np.percentile(L, 97)].mean(0)
        shade = vals[L <= np.percentile(L, 8)].mean(0)
        out["greyBallLit"] = lit.tolist()
        out["greyBallShade"] = shade.tolist()
        out["greyBallLitToShade"] = lum(lit) / max(lum(shade), 1e-9)
        out["greyBallShadeColour"] = (shade / max(lum(shade), 1e-9)).tolist()
    # the grey ball's shadow on the ground, against sunlit ground beside it
    s0 = np.array(suns[0]["direction"])
    g = np.array(geo["grey"]) - np.array([0, geo["radius"], 0])
    # where the ray from the ball's centre away from Tatoo I meets the ground: the middle of its shadow
    sh = g + np.array([0, geo["radius"], 0]) - s0 / max(s0[1], 0.05) * geo["radius"]
    sh_px = project(geo, sh)
    lit_px = project(geo, g + np.cross(s0, [0, 1, 0]) / max(np.linalg.norm(np.cross(s0, [0, 1, 0])), 1e-6) * 0.45)

    def patch(px, r=2):
        x, y = int(round(px[0])), int(round(px[1]))
        if not (r <= x < w - r and r <= y < h - r):
            return None
        return img[y - r:y + r + 1, x - r:x + r + 1, :3].reshape(-1, 3).mean(0)

    a, b = patch(lit_px), patch(sh_px)
    if a is not None and b is not None:
        out["groundSunlit"] = a.tolist()
        out["groundInBallShadow"] = b.tolist()
        out["groundSunToShadow"] = lum(a) / max(lum(b), 1e-9)
        out["shadowColour"] = (b / max(lum(b), 1e-9)).tolist()
    pv = [patch(project(geo, p)) for p in geo["patches"]]
    if all(p is not None for p in pv):
        out["chart"] = [p.tolist() for p in pv]
        white = pv[18]
        out["whitePatchColour"] = (white / max(lum(white), 1e-9)).tolist()
    out["pixels"] = {"greyBall": [cx, cy, rad], "shadow": list(sh_px), "sunlitGround": list(lit_px)}
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sky", required=True)
    ap.add_argument("--tile", required=True)
    ap.add_argument("--recipe", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--res", nargs=2, type=int, default=[960, 540])
    ap.add_argument("--samples", type=int, default=256)
    ap.add_argument("--near", nargs=2, type=float, default=[3486.0, 2617.0], help="region x, z to look for a spot near")
    ap.add_argument("--look", nargs=2, type=float, default=[3553.0, 3257.0], help="region x, z the camera looks toward")
    ap.add_argument("--settings", nargs="+", default=list(SETTINGS))
    a = ap.parse_args()
    with open(a.recipe, encoding="utf-8") as f:
        recipe = json.load(f)
    os.makedirs(a.out, exist_ok=True)
    tile = Tile(a.tile)
    skydir = os.path.dirname(a.sky)
    suns_by = {}
    infos = {}
    for s in a.settings:
        with open(os.path.join(skydir, s, "suns.json"), encoding="utf-8") as f:
            infos[s] = json.load(f)
        suns_by[s] = [np.array(x["direction"]) for x in infos[s]["suns"]]
    spot = find_spot(tile, suns_by, a.near)
    if spot is None:
        raise SystemExit("no spot near the mouth sees every sun")
    print("spot", spot)
    report = {"spot": spot, "settings": {}}
    for s in a.settings:
        stage_path = os.path.join(a.out, f"calib-{s}.usda")
        if os.path.exists(stage_path):
            os.remove(stage_path)
        geo = build(stage_path, a.sky, tile, recipe, spot, a.look, tuple(a.res), a.samples, sun=suns_by[s][0])
        layer = Sdf.Layer.FindOrOpen(stage_path)
        st = Usd.Stage.Open(layer)
        st.GetPrimAtPath("/World/Sky").GetVariantSets().GetVariantSet("setting").SetVariantSelection(s)
        st.GetRootLayer().Save()
        exr = os.path.join(a.out, f"calib-{s}.exr")
        t0 = time.time()
        r = subprocess.run([HUSK, "-R", "BRAY_HdKarmaXPU", "-s", "/Render/calib", "-o", exr, stage_path], capture_output=True, text=True)
        secs = time.time() - t0
        if not os.path.exists(exr):
            print(r.stdout[-3000:], r.stderr[-3000:])
            raise SystemExit("render failed")
        img = read_image(exr)
        img[..., :3] /= RENDER_SCALE  # back to cd/m2
        m = measure(img, geo, infos[s]["suns"])
        pic, dev = C.develop(img[..., :3], infos[s]["levelLux"], white_K=recipe["camera"]["whiteBalanceK"])
        write_png(os.path.join(a.out, f"calib-{s}.png"), pic)
        m["develop"] = dev
        m["renderSeconds"] = round(secs, 1)
        m["sky"] = {k: infos[s][k] for k in ("levelLux", "sunsOnLevelLux", "skyOnLevelLux", "sunToShadeOnLevel", "higherOrdersShare", "shadeColour", "sunlitColour")}
        m["suns"] = [{k: x[k] for k in ("name", "elevationDeg", "azimuthDeg", "normalLux")} for x in infos[s]["suns"]]
        m["geometry"] = geo
        # the view toward the suns, developed with the same response
        exr2 = os.path.join(a.out, f"skyview-{s}.exr")
        subprocess.run([HUSK, "-R", "BRAY_HdKarmaXPU", "-s", "/Render/skyview", "-o", exr2, stage_path], capture_output=True, text=True)
        if os.path.exists(exr2):
            img2 = read_image(exr2)[..., :3] / RENDER_SCALE
            pic2, _ = C.develop(img2, infos[s]["levelLux"], white_K=recipe["camera"]["whiteBalanceK"], mid=dev["midGreyScene"])
            write_png(os.path.join(a.out, f"skyview-{s}.png"), pic2)
            # the sky's luminance down the middle column, every 20 rows: a band at the horizon shows as a step
            m["skyviewCentreColumn"] = [lum(img2[y, img2.shape[1] // 2]) for y in range(0, img2.shape[0], 20)]
        report["settings"][s] = m
        print(s, "rendered in", round(secs, 1), "s;", {k: m.get(k) for k in ("greyBallLitToShade", "groundSunToShadow")})
    with open(os.path.join(a.out, "calibration.json"), "w", encoding="utf-8") as f:
        json.dump(report, f, indent=1)


if __name__ == "__main__":
    main()
