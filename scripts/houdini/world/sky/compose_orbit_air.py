"""Develop direct-only Karma orbit RGB + depth through the registered spherical air.

Run with --stage, --raw, --suns, --response and --out. Use --help for input
and diagnostic mode details. This CPU tool only reads the composed stage.
"""
import argparse
import hashlib
import importlib.util
import json
import math
from pathlib import Path
import time

import numpy as np
from numba import njit, prange
import OpenEXR
from PIL import Image
from pxr import Usd, UsdGeom, UsdLux, UsdRender, UsdShade

from atmosphere import Air, _dens, _lookup, _phase_cs, _phase_r, column_table, load_recipe, sun_spectra
from spectra import spectrum_to_rec709


RADIUS = 5_232_500.0
CENTER = np.array([0.0, -RADIUS, 0.0])
RAW_SCALE = 2.0**-13
LUMA = np.array([0.2126, 0.7152, 0.0722])
RGB_NM = [610.0, 550.0, 460.0]
RELIGHT_SAMPLES = 4097
RELIGHT_GAIN_CAP = 4.0
RECIPE = Path(__file__).resolve().parents[1] / "recipes/tatooine/sky.json"
CAMERA = "/World/W001Cameras/globe"
W4_MODE = "w4-matched"
W4_GLOBE_SHA = "70154703e954dea15c4d6024c4d8010ed38a9437f09c910b426a40700d2e55b1"
W4_SUNS_SHA = "440b79be6295d1aeded32197df05a142d871fb2d0ee1a7935d21f747823ace96"
W4_RESPONSE_SHA = "2e6471eb2e19d5c37b740aa1f3b37e5ab076de6d9024d940c7697f0f34c893fe"


@njit(inline="always")
def project_ray(u, v, frame):
    cosine = 1.0 / math.sqrt(1.0 + u*u + v*v)
    return (u * frame[0] + v * frame[1] - frame[2]) * cosine, cosine


@njit(inline="always")
def sphere_segment(eye, ray, radius):
    along = -np.dot(eye, ray)
    disc = along*along - np.dot(eye, eye) + radius*radius
    if disc < 0:
        return 0.0, 0.0
    half_chord = math.sqrt(disc)
    return max(along - half_chord, 0.0), max(along + half_chord, 0.0)


@njit
def march(eye, ray, start, end, closest_end, steps, suns, e0, bands, geo, table, surface_bands):
    """Single scatter, exact constant-density integration in each step."""
    scatter = np.zeros(bands.shape[0])
    columns = np.zeros(3)
    phase_r = np.empty(suns.shape[0])
    phase_d = np.empty((suns.shape[0], bands.shape[0]))
    for s in range(suns.shape[0]):
        angle = np.dot(suns[s], ray)
        phase_r[s] = _phase_r(angle)
        for j in range(bands.shape[0]):
            phase_d[s, j] = _phase_cs(angle, bands[j, 4])
    solar = np.empty((suns.shape[0], 3))
    for k in range(steps):
        u0, u1 = k / steps, (k + 1) / steps
        if closest_end:
            u0, u1 = 1.0 - (1.0-u0)**2, 1.0 - (1.0-u1)**2
        else:
            u0, u1 = u0*u0, u1*u1
        ds = (end - start) * (u1 - u0)
        p = eye + ray * (start + (end - start) * (u0 + u1) * 0.5)
        radius = math.sqrt(np.dot(p, p))
        m, d, o = _dens(radius - geo[0], geo)
        above_horizon = False
        for s in range(suns.shape[0]):
            mu = np.dot(p, suns[s]) / radius
            solar[s, 0], solar[s, 1], solar[s, 2] = _lookup(table, geo, radius, mu)
            above_horizon |= solar[s, 0] >= 0
        if above_horizon:
            for j in range(bands.shape[0]):
                sr, sd, sa, so = bands[j, :4]
                path_tau = sr*columns[0] + (sd+sa)*columns[1] + so*columns[2]
                sigma = sr*m + (sd+sa)*d + so*o
                within = -math.expm1(-sigma*ds) / sigma if sigma > 0 else ds
                source = 0.0
                for s in range(suns.shape[0]):
                    cr, cd, co = solar[s]
                    if cr >= 0:
                        sun_tau = sr*cr + (sd+sa)*cd + so*co
                        bounce = sr*m*phase_r[s] + sd*d*phase_d[s, j]
                        source += e0[s, j] * math.exp(-sun_tau) * bounce
                scatter[j] += source * math.exp(-path_tau) * within
        columns[0] += m * ds
        columns[1] += d * ds
        columns[2] += o * ds
    trans = np.empty(surface_bands.shape[0])
    for j in range(trans.size):
        sr, sd, sa, so = surface_bands[j, :4]
        trans[j] = math.exp(-(sr*columns[0] + (sd+sa)*columns[1] + so*columns[2]))
    return scatter, trans


@njit(parallel=True)
def integrate(eye, frame, aperture, alpha, y_start, image_h, steps, suns, e0, bands, geo, table,
              surface_bands, solar_surface, lamp_rgb_lux):
    height, width = alpha.shape
    trans = np.ones((height, width, 3), dtype=np.float32)
    spectral = np.zeros((height, width, bands.shape[0]), dtype=np.float32)
    gain = np.ones((height, width, 3), dtype=np.float32)
    view_r = math.sqrt(np.dot(eye, eye))
    centre_ray = -eye / view_r
    tangent_sine = geo[0] / view_r
    for y in prange(height):
        for x in range(width):
            u = ((x + 0.5) / width * 2.0 - 1.0) * aperture[0]
            v = (1.0 - (y_start + y + 0.5) / image_h * 2.0) * aperture[1]
            ray, _ = project_ray(u, v, frame)
            entry, exit = sphere_segment(eye, ray, geo[1])
            if exit <= entry:
                continue
            near, _ = sphere_segment(eye, ray, geo[0])
            coverage = alpha[y, x]
            # A raw pixel may cover both planet and space. For the side whose
            # centre ray disagrees with the raw samples, use a grazing ray.
            if (coverage > 0 and near == 0) or (coverage < 1 and near > 0):
                side = ray - np.dot(ray, centre_ray) * centre_ray
                sideways = math.sqrt(np.dot(side, side))
                if sideways < 1e-12:
                    continue
                grazing = (math.sqrt(1.0 - tangent_sine*tangent_sine) * centre_ray
                           + tangent_sine / sideways * side)
            else:
                grazing = ray
            if coverage > 0:
                front_ray = ray if near > 0 else grazing
                a, _ = sphere_segment(eye, front_ray, geo[1])
                b = near if near > 0 else -np.dot(eye, front_ray)
                front, transmission = march(eye, front_ray, a, b, True, steps, suns, e0,
                                             bands, geo, table, surface_bands)
                trans[y, x] = transmission
                spectral[y, x] = front * coverage
                if len(solar_surface) > 0:
                    ground = eye + front_ray * b
                    normal = ground / math.sqrt(np.dot(ground, ground))
                    gain[y, x] = surface_gain(normal, suns, solar_surface, lamp_rgb_lux)
            if coverage < 1:
                sky_ray = grazing if near > 0 else ray
                a, b = sphere_segment(eye, sky_ray, geo[1])
                m = min(max(-np.dot(eye, sky_ray), a), b)
                head, head_trans = march(eye, sky_ray, a, m, True, steps, suns, e0,
                                         bands, geo, table, bands)
                tail_eye = eye + sky_ray * m
                tail, _ = march(tail_eye, sky_ray, 0.0, b - m, False, steps, suns, e0,
                                bands, geo, table, bands)
                spectral[y, x] += (head + tail * head_trans) * (1.0 - coverage)
    return trans, spectral, gain


@njit
def surface_gain(normal, suns, local_solar_rgb, lamp_rgb_lux):
    """Bound a diffuse-only radiometric comparison using the spherical normal."""
    reference_rgb = np.zeros(3)
    stage_rgb = np.zeros(3)
    max_mu = 0.0
    for s in range(suns.shape[0]):
        mu = min(max(np.dot(normal, suns[s]), 0.0), 1.0)
        max_mu = max(mu, max_mu)
        idx = mu * (RELIGHT_SAMPLES - 1)
        lo = min(int(idx), RELIGHT_SAMPLES - 2)
        frac = idx - lo
        local_rgb = (1 - frac) * local_solar_rgb[s, lo] + frac * local_solar_rgb[s, lo + 1]
        reference_rgb += local_rgb * mu
        stage_rgb += lamp_rgb_lux[s] * mu
    fade = min(max_mu / 0.04, 1.0)
    weight = fade * fade * (3.0 - 2.0 * fade)
    result = np.ones(3)
    for c in range(3):
        if stage_rgb[c] > 1e-6:
            ratio = min(max(reference_rgb[c] / stage_rgb[c], 0.0), RELIGHT_GAIN_CAP)
            result[c] = 1.0 + weight * (ratio - 1.0)
    return result


@njit
def local_surface_spectra(e0, bands, geo, table):
    out = np.empty((e0.shape[0], RELIGHT_SAMPLES, e0.shape[1]))
    for i in range(RELIGHT_SAMPLES):
        mu = i / (RELIGHT_SAMPLES - 1)
        cr, cd, co = _lookup(table, geo, geo[0], mu)
        for j in range(bands.shape[0]):
            r, d, a, o = bands[j, :4]
            out[:, i, j] = e0[:, j] * math.exp(-(r*cr + (d+a)*cd + o*co))
    return out


@njit
def terrain_gain(point, normal, suns, e0, bands, geo, table, rgb_weights, lamp_rgb_lux):
    """Transfer the authored diffuse irradiance to the local terrain air mass."""
    radius = math.sqrt(np.dot(point, point))
    stage = np.zeros(3)
    local = np.zeros(3)
    for s in range(len(suns)):
        incidence = max(0.0, np.dot(normal, suns[s]))
        if incidence == 0.0:
            continue
        stage += lamp_rgb_lux[s] * incidence
        mu = np.dot(point, suns[s]) / radius
        cr, cd, co = _lookup(table, geo, radius, mu)
        if cr < 0.0:
            continue
        for j in range(len(bands)):
            sr, sd, sa, so = bands[j, :4]
            tau = sr * cr + (sd + sa) * cd + so * co
            value = incidence * e0[s, j] * math.exp(-tau)
            for c in range(3):
                local[c] += value * rgb_weights[j, c]
    for c in range(3):
        local[c] = min(max(local[c] / stage[c], 0.0), RELIGHT_GAIN_CAP) if stage[c] > 1e-6 else 0.0
    return local


@njit(inline="always")
def pixel_ray(x, y, width, height, frame, aperture):
    u = (x / width * 2.0 - 1.0) * aperture[0]
    v = (1.0 - y / height * 2.0) * aperture[1]
    return project_ray(u, v, frame)


@njit(parallel=True)
def integrate_terrain(eye, frame, aperture, alpha, y_start, image_h, steps, suns, e0, bands,
                      geo, table, surface_bands, lamp_rgb_lux, rgb_weights, distance, normal,
                      offsets, sky_offsets):
    height, width = alpha.shape
    trans = np.ones((height, width, 3), dtype=np.float32)
    spectral = np.zeros((height, width, bands.shape[0]), dtype=np.float32)
    gain = np.ones((height, width, 3), dtype=np.float32)
    axial = np.zeros((height, width), dtype=np.float32)
    for y in prange(height):
        for x in range(width):
            coverage = alpha[y, x]
            px, py = x + 0.5, y_start + y + 0.5
            if coverage > 0.0:
                dx, dy = offsets[y, x]
                ray, cosine = pixel_ray(px + dx, py + dy, width, image_h, frame, aperture)
                a, _ = sphere_segment(eye, ray, geo[1])
                b = distance[y, x]
                axial[y, x] = b * cosine
                front, transmission = march(eye, ray, a, b, True, steps, suns, e0, bands, geo,
                                             table, surface_bands)
                trans[y, x] = transmission
                spectral[y, x] = front * coverage
                gain[y, x] = terrain_gain(eye + ray * b, normal[y, x], suns, e0, bands, geo,
                                          table, rgb_weights, lamp_rgb_lux)
            if coverage < 1.0:
                dx, dy = sky_offsets[y, x]
                ray, _ = pixel_ray(px + dx, py + dy, width, image_h, frame, aperture)
                a, b = sphere_segment(eye, ray, geo[1])
                if b > a:
                    m = min(max(-np.dot(eye, ray), a), b)
                    head, head_trans = march(eye, ray, a, m, True, steps, suns, e0, bands, geo,
                                             table, bands)
                    tail, _ = march(eye + ray * m, ray, 0.0, b - m, False, steps, suns, e0, bands,
                                    geo, table, bands)
                    spectral[y, x] += (head + tail * head_trans) * (1.0 - coverage)
    return trans, spectral, gain, axial


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def load_raw(path):
    with OpenEXR.File(str(path), separate_channels=True) as exr:
        parts = {part.name(): part for part in exr.parts}
        if len(exr.parts) != 2 or set(parts) != {"C", "depth"}:
            raise ValueError("Expected Karma multipart C and depth")
        beauty = parts["C"]
        depth = parts["depth"]
        if beauty.header.get("oiio:ColorSpace") != "lin_rec709":
            raise ValueError("Expected lin_rec709 in Karma beauty metadata")
        rgb = np.stack([beauty.channels[key].pixels for key in "RGB"], axis=-1)
        alpha = beauty.channels["A"].pixels
        pz = depth.channels["depth.Z"].pixels
        rows, cols = alpha.shape
        for part in (beauty, depth):
            for key in ("dataWindow", "displayWindow"):
                lo, hi = part.header[key]
                if tuple(lo) != (0, 0) or tuple(hi) != (cols - 1, rows - 1):
                    raise ValueError("Expected matching full-frame, zero-origin EXR windows")
        for a in (rgb, alpha, pz):
            if a.dtype != np.float32 or a.shape[:2] != (rows, cols) or not np.isfinite(a).all():
                raise ValueError("Expected finite FLOAT channels with identical resolution")
        if (pz < 0).any() or (alpha < 0).any() or (alpha > 1).any():
            raise ValueError("Expected positive axial depths, zero misses and unit interval alpha")
        if not np.array_equal(pz > 0, alpha > 0) or not (pz > 0).any():
            raise ValueError("Beauty alpha and depth disagree on the planetary silhouette")
        return rgb, alpha, pz


def read_stage(path, camera_path, frame_number, sun_info, relight, *, stage=None):
    metadata_only = stage is not None
    if stage is None:
        stage = Usd.Stage.Open(str(path), Usd.Stage.LoadNone)
    if UsdGeom.GetStageMetersPerUnit(stage) != 1.0 or UsdGeom.GetStageUpAxis(stage) != "Y":
        raise ValueError("Expected W001 metre/Y-up chart")
    t = Usd.TimeCode(frame_number)
    camera = UsdGeom.Camera(stage.GetPrimAtPath(camera_path))
    if camera.GetProjectionAttr().Get(t) != "perspective":
        raise ValueError("Expected perspective camera")
    for offset in (camera.GetHorizontalApertureOffsetAttr(), camera.GetVerticalApertureOffsetAttr()):
        if offset.Get(t) != 0:
            raise ValueError("Expected centred lens aperture")
    matrix = np.asarray(camera.ComputeLocalToWorldTransform(t))
    frame = matrix[:3, :3].copy()
    if not np.allclose(frame @ frame.T, np.eye(3), atol=1e-10, rtol=0):
        raise ValueError("Expected rigid camera axes")
    eye = matrix[3, :3] - CENTER
    aperture = np.array([camera.GetHorizontalApertureAttr().Get(t),
                         camera.GetVerticalApertureAttr().Get(t)]) / (2 * camera.GetFocalLengthAttr().Get(t))
    traversal = stage.Traverse(Usd.PrimIsActive & Usd.PrimIsDefined & ~Usd.PrimIsAbstract) if metadata_only else stage.Traverse()
    prims = [p for p in traversal if p.HasAPI(UsdLux.LightAPI)]
    if {str(p.GetPath()) for p in prims} != {"/World/Sky/TatooI", "/World/Sky/TatooII"}:
        raise ValueError("Expected only the two Scene distant lights, with no active dome")
    if relight:
        meshes = [p for p in stage.Traverse() if p.IsA(UsdGeom.Mesh)
                  and UsdGeom.Imageable(p).ComputeVisibility(t) != "invisible"]
        if len(meshes) != 1 or not str(meshes[0].GetPath()).startswith("/World/W001Globe/"):
            raise ValueError("Matched-direct diagnostic requires one visible W001 orbital sphere")
        material, _ = UsdShade.MaterialBindingAPI(meshes[0]).ComputeBoundMaterial()
        shader, _, _ = material.ComputeSurfaceSource("mtlx")
        specular = shader.GetInput("specular")
        if not specular or specular.Get(t) != 0 or specular.HasConnectedSource():
            raise ValueError("Matched-direct diagnostic requires the diffuse orbital material")
    suns = []
    lamp_rgb_lux = []
    for path, published in zip(("TatooI", "TatooII"), sun_info["suns"], strict=True):
        prim = stage.GetPrimAtPath(f"/World/Sky/{path}")
        light = UsdLux.DistantLight(prim)
        transform = np.asarray(UsdGeom.Xformable(prim).ComputeLocalToWorldTransform(t))
        direction = transform[2, :3].copy()
        direction /= np.linalg.norm(direction)
        if (light.GetExposureAttr().Get(t) != -13.0
                or not np.allclose(direction, published["direction"], atol=1e-6, rtol=0)):
            raise ValueError(f"Composed sun and Scene meter data differ for {path}")
        angle = float(light.GetAngleAttr().Get(t))
        if light.GetNormalizeAttr().Get(t) or not math.isclose(angle, 0.53, abs_tol=1e-6):
            raise ValueError(f"Expected an unnormalized 0.53 degree disc for {path}")
        solid_angle = 4.0 * math.pi * math.sin(math.radians(angle) / 4.0)**2
        rgb_lux = (float(light.GetIntensityAttr().Get(t)) * solid_angle
                   * np.asarray(light.GetColorAttr().Get(t)))
        if not np.allclose(rgb_lux, published["rgbLux"], rtol=1e-3, atol=0):
            raise ValueError(f"Composed RGB illuminance differs from the Scene pin for {path}")
        suns.append(direction)
        lamp_rgb_lux.append(rgb_lux)
    used = sorted(Path(layer.realPath) for layer in stage.GetUsedLayers() if layer.realPath)
    return eye, frame, aperture, np.asarray(suns), np.asarray(lamp_rgb_lux), used


def w4_contract(args, assets):
    """Verify the published World draw contract and its complete input manifest."""
    if (args.camera != CAMERA or args.frame_number != 1 or args.solar_mode != "above-air"
            or args.experimental_column_factor != 1.0 or not args.stage_sha or not args.raw_sha
            or not args.world_preflight or not args.world_proof):
        raise ValueError("W4 matched mode requires F1, physical air, USD/raw pins and both World receipts")
    if len({p.resolve().parent for p in (args.stage, args.raw, args.world_preflight, args.world_proof)}) != 1:
        raise ValueError("W4 stage, raw and World receipts must be companions from the same draw")
    preflight = json.loads(args.world_preflight.read_text(encoding="utf-8"))
    proof = json.loads(args.world_proof.read_text(encoding="utf-8"))
    published = {str(Path(p).resolve()): sha for p, sha in preflight["sha256"].items()}
    if (preflight["camera"], preflight["frame"], preflight["resolution"], preflight["representation"]) != (
            CAMERA, 1, [3840, 2160], "orbit"):
        raise ValueError("Unexpected World W4 camera, frame, representation or resolution")
    for path, expected in [(args.stage, args.stage_sha), (args.raw, args.raw_sha)]:
        if assets[str(path)] != expected:
            raise ValueError(f"World W4 hash differs for {path.name}")
    if (published.get(str(args.stage.resolve())) != args.stage_sha or proof["raw_sha256"] != args.raw_sha
            or proof["command"][-1] != args.stage.name or W4_GLOBE_SHA not in published.values()
            or proof["status"] != "PASS finite FLOAT and Pz"):
        raise ValueError("World receipts disagree on the W4 draw or exact globe")
    if assets[str(args.suns)] != W4_SUNS_SHA or assets[str(args.response)] != W4_RESPONSE_SHA:
        raise ValueError("World W4 requires the pinned Scene suns and camera response")
    for path, expected in published.items():
        if digest(Path(path)) != expected:
            raise ValueError(f"World W4 published input changed: {path}")
    stage = Usd.Stage.Open(str(args.stage), Usd.Stage.LoadNone)
    settings_path = preflight["settings"]
    settings = UsdRender.Settings.Get(stage, settings_path)
    beauty = UsdRender.Var.Get(stage, settings_path + "/vars/C")
    depth = UsdRender.Var.Get(stage, settings_path + "/vars/depth")
    if (stage.GetPrimAtPath("/World").GetVariantSets().GetVariantSelection("representation") != "orbit"
            or list(map(str, settings.GetCameraRel().GetTargets())) != [CAMERA]
            or tuple(settings.GetResolutionAttr().Get()) != (3840, 2160)
            or settings.GetPixelAspectRatioAttr().Get() != 1.0
            or settings.GetRenderingColorSpaceAttr().Get() != "Linear Rec.709 (sRGB)"
            or beauty.GetSourceNameAttr().Get() != "C.*[LO]"
            or depth.GetSourceNameAttr().Get() != "Pz"):
        raise ValueError("Unexpected World W4 composed render settings or AOV contract")
    assets.update(published)
    assets.update({str(p): digest(p) for p in (args.world_preflight, args.world_proof)})
    return published


def atmosphere_for(sun_info, dust_height=None, column_factor=1.0):
    recipe = load_recipe(RECIPE)
    recipe["planet"]["radiusM"] = RADIUS
    if dust_height is not None:
        recipe["air"]["dust"]["scaleHeightM"] = dust_height
    recipe["air"]["rayleigh"]["pressureScale"] *= column_factor
    recipe["air"]["ozone"]["columnDobson"] *= column_factor
    aod = float(sun_info["aod550"]) * column_factor
    air = Air.from_recipe(recipe, aod=aod)
    bands, geo = air.pack()
    table = column_table(geo)
    surface_bands, _ = Air.from_recipe(recipe, nm=RGB_NM, aod=aod).pack()
    return air, bands, geo, table, surface_bands, sun_spectra(recipe, air.nm)


def load_camera_response(path):
    spec = importlib.util.spec_from_file_location("w001_camera_response", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def develop_bytes(rgb, response, sun_info, trans=None, scatter=None, surface_multiplier=None):
    display = np.empty(rgb.shape, dtype=np.uint8)
    for row in range(0, len(rgb), 96):
        rows = slice(row, row + 96)
        scene = rgb[rows].astype(np.float64) / RAW_SCALE
        if surface_multiplier is not None:
            scene *= surface_multiplier[rows]
        if trans is not None:
            scene *= trans[rows]
            scene += scatter[rows]
        graded, settings = response.develop_frame(scene, sun_info, lit=1.0)
        if not np.isfinite(graded).all():
            raise ValueError("Nonfinite display")
        display[rows] = (np.clip(graded, 0, 1) * 255 + 0.5).astype(np.uint8)
    return display, settings


def png(display, path):
    with path.open("xb") as stream:
        Image.fromarray(display).save(stream, format="PNG")


def w4_stripe(geometry, camera, alpha, y, image_h, steps, suns, light, air, rgb):
    from orbit_intersections import surface_hits

    eye, frame, aperture = camera
    stripes, width = alpha.shape
    distance, normal, hit, offsets, sky_offsets, sky = surface_hits(
        eye, frame, aperture, width, image_h, y, stripes, geometry, alpha,
        return_offsets=True, return_sky=True)
    if np.any((alpha > 0) & ~hit) or np.any((alpha < 1) & ~sky):
        raise ValueError(f"Raw W4 coverage is unsupported by exact terrain rays in rows {y}:{y + stripes}")
    e0, bands, geo, table, surface_bands = air
    return integrate_terrain(eye, frame, aperture, alpha, y, image_h, steps, suns, e0, bands,
                             geo, table, surface_bands, light, rgb, distance, normal,
                             offsets, sky_offsets)


def develop(args):
    start = time.perf_counter()
    stage_sha = digest(args.stage)
    if args.stage_sha and stage_sha != args.stage_sha:
        raise ValueError("USD stage hash differs from the requested pin")
    sun_info = json.loads(args.suns.read_text(encoding="utf-8"))
    relight = args.surface_mode == "matched-direct-diagnostic"
    terrain = args.surface_mode == W4_MODE
    if relight and (not args.raw_sha or args.camera != CAMERA or args.solar_mode != "above-air"):
        raise ValueError("Matched-direct diagnostic requires pinned raw, globe camera and above-air solar mode")
    eye, frame, aperture, suns, lamp_rgb_lux, layers = read_stage(
        args.stage, args.camera, args.frame_number, sun_info, relight)
    assets = {str(p): digest(p) for p in [args.stage, args.raw, args.suns, args.response, RECIPE,
                                        Path(__file__).resolve(), Path(__file__).with_name("atmosphere.py"),
                                        Path(__file__).with_name("spectra.py"), *layers]}
    if args.raw_sha and assets[str(args.raw)] != args.raw_sha:
        raise ValueError("Raw frame hash differs from the requested pin")
    if terrain:
        published = w4_contract(args, assets)
        from orbit_intersections import read_orbit_surface

        geometry_path = Path(__file__).with_name("orbit_intersections.py")
        assets[str(geometry_path)] = digest(geometry_path)
        geometry = read_orbit_surface(args.stage, args.frame_number)
        if not set(str(Path(p).resolve()) for p in geometry.assets).issubset(published):
            raise ValueError("W4 orbital geometry uses inputs outside the World manifest")
    response = load_camera_response(args.response)
    rgb, alpha, pz = load_raw(args.raw)
    h, w = alpha.shape
    if terrain and ((w, h) != (3840, 2160) or np.any(rgb[alpha == 0] != 0)):
        raise ValueError("W4 requires its full-resolution raw with black uncovered background")
    if not math.isclose(w / h, aperture[0] / aperture[1], rel_tol=1e-6):
        raise ValueError("Expected EXR aspect to match USD lens aperture")
    args.out.mkdir(parents=True, exist_ok=False)
    off, settings = develop_bytes(rgb, response, sun_info)
    png(off, args.out / "off.png")
    del off
    report = {
        "inputs_sha256": assets, "camera": args.camera, "frame": args.frame_number,
        "resolution": [w, h], "eye_m": (eye + CENTER).tolist(), "centre_m": CENTER.tolist(),
        "radius_m": RADIUS, "suns_in_world_xyz": suns.tolist(), "raw_scale": RAW_SCALE,
        "usd_lamp_rgb_lux_at_ground_anchor": lamp_rgb_lux.tolist(),
        "pinned_development": settings, "hit_px": int((pz > 0).sum()), "miss_px": int((pz == 0).sum()),
        "partial_coverage_px": int(((alpha > 0) & (alpha < 1)).sum()), "enabled": not args.off,
    }
    if not args.off:
        air, bands, geo, table, surface_bands, e0 = atmosphere_for(
            sun_info, args.dust_scale_height, args.experimental_column_factor)
        if np.linalg.norm(eye) <= geo[1]:
            raise ValueError("Orbital air requires the eye above the air shell")
        e0_lux = spectrum_to_rec709(e0, air.nm) @ LUMA
        scale = lamp_rgb_lux @ LUMA / e0_lux if args.solar_mode == "stage-equivalent" else np.ones(len(e0))
        e0 *= scale[:, None]
        surface_solar = (spectrum_to_rec709(local_surface_spectra(e0, bands, geo, table), air.nm)
                         if relight else np.empty((0, 0, 0)))
        scatter = np.empty_like(rgb)
        trans = np.empty_like(rgb)
        surface_multiplier = np.empty_like(rgb) if relight or terrain else None
        if terrain:
            rgb_weights = spectrum_to_rec709(np.eye(len(air.nm)), air.nm)
            depth_residual = np.empty_like(pz)
            transport = (e0, bands, geo, table, surface_bands)
        integrate_start = time.perf_counter()
        for y in range(0, h, 96):
            sl = slice(y, min(y + 96, h))
            if terrain:
                trans[sl], spec, gain, axial = w4_stripe(
                    geometry, (eye, frame, aperture), alpha[sl], y, h, args.steps, suns, lamp_rgb_lux,
                    transport, rgb_weights)
                depth_residual[sl] = np.abs(axial - pz[sl])
            else:
                trans[sl], spec, gain = integrate(eye, frame, aperture, alpha[sl], y, h, args.steps,
                                                 suns, e0, bands, geo, table, surface_bands,
                                                 surface_solar, lamp_rgb_lux)
            scatter[sl] = spectrum_to_rec709(spec, air.nm)
            if surface_multiplier is not None:
                surface_multiplier[sl] = gain
        integration_seconds = time.perf_counter() - integrate_start
        if terrain:
            axial_quantiles = np.quantile(depth_residual[alpha == 1], [.5, .95, .99, 1.0])
            # Karma samples Pz over the pixel footprint. Use broad sanity
            # limits against the physical centre ray, never Pz as its stop.
            if axial_quantiles[0] > 4_000 or axial_quantiles[2] > 45_000:
                raise ValueError(f"W4 terrain and full-coverage raw Pz disagree: {axial_quantiles}")
            del depth_residual
        if not np.isfinite(trans).all() or (trans < 0).any() or (trans > 1).any():
            raise ValueError("Out-of-domain transmittance")
        if not np.isfinite(scatter).all():
            raise ValueError("Nonfinite spectral colour")
        negative_scatter = int((scatter < 0).sum())
        np.maximum(scatter, 0, out=scatter)
        on, _ = develop_bytes(rgb, response, sun_info, trans, scatter, surface_multiplier)
        png(on, args.out / "on.png")
        del on
        if terrain:
            direct, _ = develop_bytes(rgb, response, sun_info, surface_multiplier=surface_multiplier)
            png(direct, args.out / "matched-no-view-air.png")
            del direct
        if args.layers:
            with (args.out / "passes.npz").open("xb") as out:
                extra = {"surface_gain": surface_multiplier} if surface_multiplier is not None else {}
                np.savez_compressed(out, transmittance=trans, inscatter_cdm2=scatter, **extra)
        luma_f32 = LUMA.astype(np.float32)
        scatter_y = scatter @ luma_f32
        hit_y = (rgb @ luma_f32) / RAW_SCALE
        reports = {
            "steps_per_segment": args.steps, "air_top_m": geo[1] - geo[0],
            "integration_seconds": integration_seconds,
            "solar_mode": args.solar_mode, "physical_above_air_lux_each": e0_lux.tolist(),
            "surface_mode": args.surface_mode,
            "inscatter_source_scale_each": scale.tolist(),
            "rayleigh_scale_height_m": geo[2], "dust_scale_height_m": geo[3],
            "atmosphere_column_factor": args.experimental_column_factor,
            "dust_aod_550": sun_info["aod550"] * args.experimental_column_factor,
            "surface_transmittance_wavelength_nm": RGB_NM,
            "vertical_transmittance_rgb": np.exp(-(
                surface_bands[:, 0] * geo[2] * -np.expm1(-(geo[1] - geo[0]) / geo[2])
                + (surface_bands[:, 1] + surface_bands[:, 2]) * geo[3]
                * -np.expm1(-(geo[1] - geo[0]) / geo[3])
                + surface_bands[:, 3] * geo[5])).tolist(),
            "negative_inscatter_samples_clamped_to_rec709_gamut": negative_scatter,
            "surface_transmittance_rgb_p01_p50_p99": np.quantile(trans[alpha == 1], [.01, .5, .99], axis=0).tolist(),
            "air_luma_over_black_miss_px": int(((pz == 0) & (scatter_y > 0)).sum()),
            "black_space_miss_px": int(((pz == 0) & (scatter_y == 0)).sum()),
            "raw_umbra_px": int(((pz > 0) & (hit_y == 0)).sum()),
            "raw_umbra_scatter_cdm2_p50_p95_max": (
                np.quantile(scatter_y[(pz > 0) & (hit_y == 0)], [.5, .95, 1]).tolist()
                if ((pz > 0) & (hit_y == 0)).any() else []),
            "inscatter_cdm2_RGB_min_max": [scatter.min(axis=(0, 1)).tolist(), scatter.max(axis=(0, 1)).tolist()],
        }
        report.update(reports)
        if surface_multiplier is not None:
            report["surface_gain_cap"] = RELIGHT_GAIN_CAP
            report["surface_gain_rgb_p01_p50_p99_max"] = np.quantile(
                surface_multiplier[alpha > 0], [.01, .5, .99, 1.0], axis=0).tolist()
            report["surface_gain_capped_components"] = int((surface_multiplier >= RELIGHT_GAIN_CAP).sum())
        if terrain:
            report["world_geometry_sha256"] = W4_GLOBE_SHA
            report["full_coverage_axial_depth_error_m_p50_p95_p99_max"] = axial_quantiles.tolist()
            dark = (alpha > 0) & (surface_multiplier == 0).all(axis=2)
            report["terrain_pixels_without_visible_direct_sun"] = int(dark.sum())
            report["terrain_pixels_without_visible_direct_sun_but_positive_scatter"] = int(
                (dark & (scatter_y > 0)).sum())
    if any(digest(Path(path)) != sha for path, sha in assets.items()) or digest(args.stage) != stage_sha:
        raise ValueError("A pinned input changed mid-development")
    report["elapsed_seconds"] = time.perf_counter() - start
    report["outputs_sha256"] = {p.name: digest(p) for p in sorted(args.out.iterdir())}
    with (args.out / "receipt.json").open("x", encoding="utf-8") as stream:
        json.dump(report, stream, indent=2, allow_nan=False)
        stream.write("\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ("stage", "raw", "suns", "response", "out"):
        parser.add_argument(f"--{flag}", type=Path, required=True)
    parser.add_argument("--raw-sha")
    parser.add_argument("--stage-sha")
    parser.add_argument("--world-preflight", type=Path)
    parser.add_argument("--world-proof", type=Path)
    parser.add_argument("--camera", default=CAMERA)
    parser.add_argument("--frame-number", type=float, default=1.0)
    parser.add_argument("--steps", type=int, choices=(24, 48, 96), default=48)
    parser.add_argument("--solar-mode", choices=("above-air", "stage-equivalent"), default="above-air",
                        help="Stage-equivalent is an approximate preview for ground-calibrated raw lights")
    parser.add_argument("--surface-mode", choices=("stage", "matched-direct-diagnostic", W4_MODE),
                        default="stage", help="W4 matched requires exact World draw and terrain inputs")
    parser.add_argument("--dust-scale-height", type=float, choices=(1600.0, 2000.0),
                        help="Compare 1600 m orbital-profile dust to the 2000 m sky recipe default")
    parser.add_argument("--experimental-column-factor", type=float, choices=(0.45, 1.0), default=1.0,
                        help="Experimental thinner dry column. Scales Rayleigh, ozone and dust together")
    parser.add_argument("--off", action="store_true", help="Only develop the untouched raw RGB")
    parser.add_argument("--layers", action="store_true", help="Save linear T and in-scatter arrays")
    develop(parser.parse_args())


if __name__ == "__main__":
    main()
