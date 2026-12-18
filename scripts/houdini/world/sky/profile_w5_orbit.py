"""Inspect 21 W5 F1 rays. Run only under the approved capped launcher."""
import argparse
import json
import math
from pathlib import Path
import struct
import zlib

import numpy as np
from pxr import Usd, UsdRender

from atmosphere import _lookup
from compose_orbit_air import (
    CAMERA, RAW_SCALE, RGB_NM, W4_RESPONSE_SHA, W4_SUNS_SHA, atmosphere_for, digest,
    load_camera_response, march, pixel_ray, read_stage, sphere_segment,
)
from spectra import spectrum_to_rec709


W5_WORLD = "eadb5b8c07b990c6e75b0a773177b5fc79d834460764282ebde8f94e110bdb68"
W5_FILES = {
    "render.usda": "2c44e0a612869de52941ac145151acc2b0d4108b7f046b41d5651bc0a9acd50e",
    "beauty.exr": "a2ee5963cc7a0f60fcef3f12c1e2318e5cd504a7fd24c1dc35200f546215d42d",
    "preflight.json": "2e0297c8f0436f85cf13adc0f1eb8465428ff725a8e36f4957b4a3883d811d2f",
    "proof.json": "3066ef8b7f289c8055729622cf183ba7c6c197a4c98db9d88ec2e0f93fae4214",
}
WIDTH, HEIGHT = 3840, 2160
IMPACTS = (.8, .95, .985, .995, .9995, 1.0005, 1.003, 1.008, 1.018, 1.020)
ALTITUDES = (0.0, 2000.0, 8000.0, 20000.0, 40000.0, 100000.0)
DISK_HALF_ANGLE = math.radians(0.53 / 2)
RELIEF_M = (-400, 2900)  # Rounded envelope from the unchanged v003 geometry audit.
GLOBE_SHA = "70154703e954dea15c4d6024c4d8010ed38a9437f09c910b426a40700d2e55b1"


def pinned_inputs(directory, suns_path, response_path):
    pinned = {directory / name: sha for name, sha in W5_FILES.items()}
    pinned.update({suns_path: W4_SUNS_SHA, response_path: W4_RESPONSE_SHA})
    verify_hashes(pinned)
    preflight = json.loads((directory / "preflight.json").read_text(encoding="utf-8"))
    proof = json.loads((directory / "proof.json").read_text(encoding="utf-8"))
    if (preflight["camera"], preflight["frame"], preflight["resolution"],
            preflight["representation"], preflight["variant_set"]) != (
            CAMERA, 1, [WIDTH, HEIGHT], "orbit", "coverage"):
        raise ValueError("Expected the pinned World W5 F1 orbit companion receipts")
    if proof["raw_sha256"] != W5_FILES["beauty.exr"] or proof["status"] != "PASS finite FLOAT and Pz":
        raise ValueError("W5 draw proof does not match the raw")
    manifest = {Path(name).resolve(): sha for name, sha in preflight["sha256"].items()}
    if manifest.get(directory.parent / "world.usda") != W5_WORLD:
        raise ValueError("W5 preflight does not identify the exact shared world")
    if GLOBE_SHA not in manifest.values():
        raise ValueError("W5 preflight does not identify the audited globe v003 geometry")
    return pinned, manifest


def verify_hashes(pinned):
    for path, sha in pinned.items():
        if digest(path) != sha:
            raise ValueError(f"Pinned input changed: {path}")


def stage_metadata(path, suns):
    mask = Usd.StagePopulationMask()
    for prim in (CAMERA, "/World/Sky", "/Render/frame"):
        mask.Add(prim)
    stage = Usd.Stage.OpenMasked(str(path), mask, Usd.Stage.LoadNone)
    settings = UsdRender.Settings.Get(stage, "/Render/frame")
    beauty = UsdRender.Var.Get(stage, "/Render/frame/vars/C")
    depth = UsdRender.Var.Get(stage, "/Render/frame/vars/depth")
    if (stage.GetPrimAtPath("/World").GetVariantSets().GetVariantSelection("coverage") != "orbit"
            or list(map(str, settings.GetCameraRel().GetTargets())) != [CAMERA]
            or tuple(settings.GetResolutionAttr().Get()) != (WIDTH, HEIGHT)
            or settings.GetPixelAspectRatioAttr().Get() != 1.0
            or settings.GetRenderingColorSpaceAttr().Get() != "Linear Rec.709 (sRGB)"
            or beauty.GetSourceNameAttr().Get() != "C.*[LO]"
            or depth.GetSourceNameAttr().Get() != "Pz"):
        raise ValueError("Unexpected composed W5 orbit settings")
    metadata_paths = (CAMERA, "/World/W001Cameras", "/World/Sky/TatooI", "/World/Sky/TatooII",
                      "/World/Sky/Dome", "/World/Sky", "/Render/frame")
    contributors = {spec.layer.realPath for prim in metadata_paths
                    for spec in stage.GetPrimAtPath(prim).GetPrimStack() if spec.layer.realPath}
    return (*read_stage(path, CAMERA, 1, suns, False, stage=stage)[:-1], contributors)


def c_string(stream):
    value = bytearray()
    for _ in range(256):
        byte = stream.read(1)
        if byte == b"\0":
            return bytes(value)
        if not byte:
            break
        value.extend(byte)
    raise ValueError("Invalid EXR identifier")


def raw_sites(path, coordinates):
    """Read only the pinned ZIP multipart scanline chunks containing requested pixels."""
    with path.open("rb") as stream:
        magic, version = struct.unpack("<II", stream.read(8))
        if magic != 20000630 or version & ~(0x400 | 0x1000) != 2 or not version & 0x1000:
            raise ValueError("Expected multipart scanline EXR v2")
        for name, channels, colour in [(b"C", (b"A", b"B", b"G", b"R"), b"lin_rec709"),
                                        (b"depth", (b"depth.Z",), b"raw")]:
            attrs = {}
            while key := c_string(stream):
                c_string(stream)
                size, = struct.unpack("<I", stream.read(4))
                if size > 1 << 18:
                    raise ValueError("Unexpected pinned EXR header size")
                attrs[key] = stream.read(size)
            window = struct.pack("<4i", 0, 0, WIDTH-1, HEIGHT-1)
            channel_bytes = b"".join(ch + b"\0" + struct.pack("<iB3xii", 2, 0, 1, 1)
                                     for ch in channels) + b"\0"
            if (attrs[b"name"], attrs[b"type"], attrs[b"dataWindow"], attrs[b"displayWindow"],
                    attrs[b"compression"], attrs[b"lineOrder"], attrs[b"chunkCount"],
                    attrs[b"oiio:ColorSpace"]) != (name, b"scanlineimage", window, window,
                                                  b"\x03", b"\0", struct.pack("<i", HEIGHT//16), colour):
                raise ValueError("Unexpected pinned EXR part")
            # The pLinear hint has no bearing on float samples or ZIP bytes.
            actual = bytearray(attrs[b"channels"])
            offset = 0
            for channel in channels:
                offset += len(channel) + 1
                actual[offset + 4] = 0
                offset += 16
            if actual != channel_bytes:
                raise ValueError("Unexpected pinned EXR channel layout")
        if c_string(stream):
            raise ValueError("Unexpected additional EXR parts")
        count = HEIGHT // 16
        positions = struct.unpack(f"<{2*count}Q", stream.read(2*count*8))
        result = {xy: [] for xy in coordinates}
        sites_by_chunk = {}
        for x, y in result:
            sites_by_chunk.setdefault(y//16, []).append((x, y))
        for part, channels in enumerate((4, 1)):
            decoded_size = 16*WIDTH*channels*4
            for chunk, points in sites_by_chunk.items():
                stream.seek(positions[part*count + chunk])
                index, row, size = struct.unpack("<iiI", stream.read(12))
                if (index, row) != (part, chunk*16) or not 0 < size <= decoded_size:
                    raise ValueError("Invalid pinned EXR chunk")
                data = stream.read(size)
                if size != decoded_size:
                    decoder = zlib.decompressobj()
                    data = np.frombuffer(decoder.decompress(data, decoded_size+1), dtype=np.uint8).copy()
                    if len(data) != decoded_size or not decoder.eof or decoder.unused_data:
                        raise ValueError("Invalid EXR ZIP payload length")
                    data[1:] -= np.uint8(128)
                    data = np.add.accumulate(data, dtype=np.uint8)
                    interleaved = np.empty_like(data)
                    interleaved[::2], interleaved[1::2] = np.split(data, 2)
                    data = interleaved
                for x, y in points:
                    result[x, y].extend(struct.unpack_from("<f", data, (((y-row)*channels+c)*WIDTH+x)*4)[0]
                                        for c in range(channels))
        return result, 2*len(sites_by_chunk)


def sites(eye, frame, aperture, suns, radius):
    outward = eye / np.linalg.norm(eye)
    mean_sun = suns.mean(axis=0)
    across = mean_sun - (mean_sun @ outward) * outward
    across /= np.linalg.norm(across)
    for side, ratio in [(0, 0.0)] + [(s, b) for s in (1, -1) for b in IMPACTS]:
        sine = ratio * radius / np.linalg.norm(eye)
        ray = -outward * math.sqrt(1 - sine*sine) + across * side * sine
        local = frame @ ray
        pos = local[:2] / (-local[2] * aperture)
        x, y = int((1 + pos[0]) * WIDTH / 2), int((1 - pos[1]) * HEIGHT / 2)
        if not (0 <= x < WIDTH and 0 <= y < HEIGHT):
            raise ValueError("Profile sample projects outside the pinned W5 frame")
        yield side, ratio, x, y


def occulted_metres(point, ray, length, sun, radius):
    z, dz = point @ sun, ray @ sun
    perpendicular, direction = point - z * sun, ray - dz * sun
    aa, bb = direction @ direction, perpendicular @ direction
    cc = perpendicular @ perpendicular - radius*radius
    start, end = 0.0, length
    if aa > 1e-15:
        disc = bb*bb - aa*cc
        if disc <= 0:
            return 0.0
        delta = math.sqrt(disc)
        start, end = max(start, (-bb-delta)/aa), min(end, (-bb+delta)/aa)
    elif cc >= 0:
        return 0.0
    if dz > 1e-15:
        end = min(end, -z/dz)
    elif dz < -1e-15:
        start = max(start, -z/dz)
    elif z >= 0:
        return 0.0
    return max(0.0, end - start)


def disk_eclipsed(point, sun, radius):
    z = point @ sun
    margin = 2 * np.linalg.norm(point) * math.sin(DISK_HALF_ANGLE / 2)
    return bool(z < -margin and np.linalg.norm(point - z * sun) < radius - margin)


def independent_columns550(point, ray, length, geo, proxy_bands):
    """Dense physical midpoint quadrature, independent of the transport march and sun LUT."""
    n = 32_768
    ds = length / n
    t = (np.arange(n) + 0.5) * ds
    radius, _, h_r, h_d, ozone_peak, ozone_half = geo
    r0 = np.linalg.norm(point)
    delta = 2.0 * (point @ ray) * t + t*t
    height = ((r0 - radius) * (r0 + radius) + delta) / (np.sqrt(r0*r0 + delta) + radius)
    height = np.maximum(height, 0)
    cm = np.exp(-height/h_r).sum() * ds
    cd = np.exp(-height/h_d).sum() * ds
    co = np.maximum(0, 1 - np.abs(height - ozone_peak)/ozone_half).sum() * ds
    r, d, a, o = proxy_bands[1, :4]
    return {"rayleigh": float(r*cm), "dust_scatter": float(d*cd), "dust_absorb": float(a*cd),
            "ozone": float(o*co)}


def direct_terms(point, normal, suns, stage_lux, air, bands, geo, table, proxy, e0):
    output = []
    for sun, authored, incident in zip(suns, stage_lux, e0, strict=True):
        incidence = max(0.0, float(normal @ sun))
        r0 = np.linalg.norm(point)
        cr, cd, co = _lookup(table, geo, r0, np.clip(point @ sun / r0, -1, 1))
        transmission = np.zeros_like(incident)
        tau550 = None
        species = None
        if cr >= 0:
            r, d, a, o = bands[:, :4].T
            transmission = np.exp(-(r*cr + (d+a)*cd + o*co))
            _, top = sphere_segment(point, sun, geo[1])
            species = independent_columns550(point, sun, top, geo, proxy)
            tau550 = sum(species.values())
        local_normal = spectrum_to_rec709(incident * transmission, air.nm)
        output.append({
            "projected_incidence": incidence, "point_sun_eclipsed": bool(cr < 0),
            "full_disc_eclipse_certified": disk_eclipsed(point, sun, geo[0]),
            "independent_tau550": tau550, "independent_T550": math.exp(-tau550) if tau550 is not None else 0.0,
            "independent_tau550_species": species,
            "local_normal_rgb_lux": local_normal.tolist(), "stage_normal_rgb_lux": authored.tolist(),
            "local_diffuse_rgb_over_stage_diffuse_rgb": (local_normal / authored).tolist() if incidence > 0 else None,
        })
    return output


def path_profile(eye, ray, start, end, suns, air, bands, geo, table, proxy, e0):
    merged = np.vstack((bands, proxy))
    knots = {start, end}
    closest = -eye @ ray
    if start < closest < end:
        knots.add(closest)
    for altitude in ALTITUDES:
        knots.update(t for t in sphere_segment(eye, ray, geo[0] + altitude) if start < t < end)
    knots = sorted(knots)
    prefix = np.ones(len(merged))
    total = np.zeros(len(bands))
    segments = []
    for a, b in zip(knots[:-1], knots[1:], strict=True):
        points = [eye + ray*t for t in (a, b, np.clip(closest, a, b))]
        heights = [float(np.linalg.norm(p)-geo[0]) for p in points]
        scatter, t = march(eye, ray, a, b, closest >= b, 48, suns, e0, bands, geo, table, merged)
        contribution = scatter * prefix[:len(bands)]
        total += contribution
        prefix *= t
        segments.append({
            "altitude_m_min_max": [min(heights), max(heights)], "length_m": b-a,
            "independent_tau550_species": independent_columns550(points[0], ray, b-a, geo, proxy),
            "camera_path_inscatter_rgb_cdm2": spectrum_to_rec709(contribution, air.nm).tolist(),
            "occluded_path_m_each_central_sun": [occulted_metres(points[0], ray, b-a, s, geo[0]) for s in suns],
            "full_disc_eclipse_certified_each_sun": [
                disk_eclipsed(points[0], s, geo[0]) and disk_eclipsed(points[1], s, geo[0]) for s in suns],
        })
    species = independent_columns550(eye + ray*start, ray, end-start, geo, proxy)
    tau550 = sum(species.values())
    shadow = np.array([segment["occluded_path_m_each_central_sun"] for segment in segments]).sum(axis=0)
    point_eclipse = np.isclose(shadow, end-start, atol=1e-6, rtol=0.0)
    if point_eclipse.all() and np.any(total != 0):
        raise ValueError("Positive in-scatter along a completely eclipsed profile path")
    return {
        "inside_shell_range_m": [start, end], "altitude_segments": segments,
        "point_sun_eclipsed_throughout_each": point_eclipse.tolist(),
        "full_disc_eclipse_throughout_each": [all(s["full_disc_eclipse_certified_each_sun"][i]
                                                   for s in segments) for i in range(len(suns))],
        "independent_tau550": tau550, "independent_T550": math.exp(-tau550),
        "independent_tau550_species": species, "independent_T550_without_ozone": math.exp(-tau550 + species["ozone"]),
        "T_rgb_proxy": prefix[-3:].tolist(), "tau_rgb_proxy": (-np.log(prefix[-3:])).tolist(),
        "inscatter_rgb_cdm2": spectrum_to_rec709(total, air.nm).tolist(),
    }


def display_bytes(response, sun_info, rgb):
    result, _ = response.develop_frame(np.reshape(rgb, (1, 1, 3)), sun_info, lit=1.0)
    return np.floor(np.clip(result[0, 0], 0, 1)*255 + .5).astype(int).tolist()


def diagnostic_displays(response, sun_info, raw, direct, view):
    weights = np.array([s["projected_incidence"] for s in direct])
    authored = weights @ np.array([s["stage_normal_rgb_lux"] for s in direct])
    local = weights @ np.array([s["local_normal_rgb_lux"] for s in direct])
    matched = raw * np.divide(local, authored, out=np.ones(3), where=authored > 0)
    transmission, scatter = np.array(view["T_rgb_proxy"]), np.array(view["inscatter_rgb_cdm2"])
    return {"matched_no_view_air": display_bytes(response, sun_info, matched),
            "stage_direct_with_view_air": display_bytes(response, sun_info, raw*transmission + scatter),
            "matched_direct_with_view_air": display_bytes(response, sun_info, matched*transmission + scatter)}


def profile(directory, suns_path, response_path, checkpoint=lambda: None):
    pinned, manifest = pinned_inputs(directory, suns_path, response_path)
    stage_path = directory / "render.usda"
    sun_info = json.loads(suns_path.read_text(encoding="utf-8"))
    eye, frame, aperture, suns, stage_lux, layer_paths = stage_metadata(stage_path, sun_info)
    scoped_manifest = {Path(p).resolve(): manifest[Path(p).resolve()] for p in layer_paths
                       if Path(p).resolve() != stage_path}
    if any(p.stat().st_size > 4*1024**2 for p in scoped_manifest):
        raise ValueError("W5 metadata contributor exceeds the bounded layer check")
    verify_hashes(scoped_manifest)
    checkpoint()
    response = load_camera_response(response_path)
    air, bands, geo, table, proxy, e0 = atmosphere_for(sun_info)
    samples_at = list(sites(eye, frame, aperture, suns, geo[0]))
    requests = {}
    for side, ratio, x, y in samples_at:
        requests.setdefault((x, y), []).append({"side": side, "requested_impact_over_radius": ratio})
    readings, chunks = raw_sites(directory / "beauty.exr", requests)
    checkpoint()
    profile_args = (suns, air, bands, geo, table, proxy, e0)
    samples = []
    for (x, y), witnesses in requests.items():
        checkpoint()
        cover, b, g, r, pz = readings[x, y]
        if not np.isfinite([cover, r, g, b, pz]).all() or not (0 <= cover <= 1) or pz < 0 or (pz > 0) != (cover > 0):
            raise ValueError(f"Pinned W5 raw sample disagrees with alpha/depth at {(x, y)}")
        scene_rgb = np.array([r, g, b]) / RAW_SCALE
        ray, cosine = pixel_ray(x+.5, y+.5, WIDTH, HEIGHT, frame, aperture)
        start, exit = sphere_segment(eye, ray, geo[1])
        distance, _ = sphere_segment(eye, ray, geo[0])
        relief = [sphere_segment(eye, ray, geo[0] + h)[0] or None for h in RELIEF_M]
        impact = np.linalg.norm(np.cross(eye, ray))
        record = {
            "x": x, "y": y, "requested_witnesses": witnesses,
            "centre_ray_impact_m": float(impact), "centre_ray_impact_over_radius": float(impact/geo[0]),
            "near_hit_m_at_low_high_relief": relief,
            "raw_alpha": cover, "raw_Pz_m": pz, "raw_rgb_cdm2": scene_rgb.tolist(),
            "raw_pinned_display_srgb_8bit": display_bytes(response, sun_info, scene_rgb),
        }
        if start < distance <= exit:
            point = eye + ray*distance
            normal = point / np.linalg.norm(point)
            path = path_profile(eye, ray, start, distance, *profile_args)
            direct = direct_terms(point, normal, suns, stage_lux, air, bands, geo, table, proxy, e0)
            record["datum_terrain"] = {
                "reference_hit_distance_m": distance, "reference_axial_m": distance*cosine,
                "altitude_m": float(np.linalg.norm(point)-geo[0]), "normal_world": normal.tolist(),
                "suns": direct,
                "view": path, "raw_times_view_T_rgb_cdm2": (scene_rgb * path["T_rgb_proxy"]).tolist(),
                "isolated_inscatter_display_srgb_8bit": display_bytes(response, sun_info, path["inscatter_rgb_cdm2"]),
            }
            if cover == 1.0:
                record["sample_only_display_srgb_8bit"] = diagnostic_displays(response, sun_info, scene_rgb, direct, path)
        elif exit > start:
            path = path_profile(eye, ray, start, exit, *profile_args)
            record["datum_sky"] = {"view": path, "isolated_inscatter_display_srgb_8bit":
                                   display_bytes(response, sun_info, path["inscatter_rgb_cdm2"])}
        else:
            record["datum_vacuum"] = {"independent_T550": 1, "T_rgb_proxy": [1, 1, 1], "inscatter_rgb_cdm2": [0, 0, 0]}
        samples.append(record)
    verify_hashes(pinned | scoped_manifest)
    return {
        "source_sha256": {str(p): sha for p, sha in (pinned | scoped_manifest).items()},
        "dust_scale_height_m_sky_recipe": float(geo[3]), "dust_scale_height_m_orbit_recipe_for_comparison": 1600,
        "rayleigh_scale_height_m": float(geo[2]), "top_above_datum_m": float(geo[1]-geo[0]),
        "proxy_nm": RGB_NM, "inscatter_spectral_samples_nm": air.nm.tolist(), "dust_AOD550": sun_info["aod550"],
        "eye_relative_to_planet_centre_m": eye.tolist(), "camera_basis": frame.tolist(),
        "aperture_half_over_focal": aperture.tolist(), "towards_sun_vectors": suns.tolist(),
        "raw_decoded_ZIP_chunks": chunks, "raw_unique_pixels": len(readings), "reference_radius_m": float(geo[0]),
        "rounded_v003_relief_envelope_m": RELIEF_M,
        "selected_density_recipe": "sky.json; orbit planet.json dust scale height recorded for comparison only",
        "assumptions": "Single scatter; physical above-air spectra; sun centres for transport; "
        "conservative finite-disc eclipse witness; density clamped at the datum below zero altitude; "
        "reference sphere and centre rays, without a terrain payload or fractional-alpha geometry. "
        "Relief and footprint affect grazing endpoints. Three display comparisons are individual fully covered witnesses only.",
        "samples": samples,
    }


def main(checkpoint=lambda: None):
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("w5", "suns", "response", "out"):
        parser.add_argument(f"--{name}", type=Path, required=True)
    args = parser.parse_args()
    result = profile(args.w5.resolve(), args.suns.resolve(), args.response.resolve(), checkpoint)
    with args.out.open("x", encoding="utf-8") as stream:
        json.dump(result, stream, indent=2, allow_nan=False)
        stream.write("\n")


if __name__ == "__main__":
    main()
