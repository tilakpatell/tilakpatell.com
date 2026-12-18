"""Audit regional raw fields, published web land, and coverage provenance for map v002."""
import argparse
from collections import Counter
import csv
import hashlib
import json
import math
from pathlib import Path
import re

import numpy as np
from numpy.polynomial.legendre import leggauss
from PIL import Image

from coverage_map_v002 import FACE_FRAME, coordinate, read_json, solid_angle


def rectangle_area(rect, radius_m):
    """Integrate the inverse azimuthal-equidistant projection's area scale."""
    x0, z0, x1, z1 = rect
    if x1 <= x0 or z1 <= z0:
        return 0.0
    u, w = leggauss(16)
    x = x0 + (u + 1) * (x1 - x0) / 2
    z = z0 + (u + 1) * (z1 - z0) / 2
    scale = np.sinc(np.hypot(x[:, None], z) / (math.pi * radius_m))
    return float(w @ scale @ w) * (x1 - x0) * (z1 - z0) / 4e6


def window_rect(window):
    x, z = window["x0"], window["z0"]
    return x, z, x + window.get("sizeX", window.get("size")), z + window.get("sizeZ", window.get("size"))


def union_area(rectangles, radius):
    xs = sorted({x for rect in rectangles for x in (rect[0], rect[2])})
    zs = sorted({z for rect in rectangles for z in (rect[1], rect[3])})
    area = 0.0
    for x0, x1 in zip(xs, xs[1:]):
        for z0, z1 in zip(zs, zs[1:]):
            if any(a <= x0 and b <= z0 and x1 <= c and z1 <= d for a, b, c, d in rectangles):
                area += rectangle_area((x0, z0, x1, z1), radius)
    return area


def scan_field(path, name, size):
    values = np.load(path, mmap_mode="r", allow_pickle=False)
    expected = (2, size, size) if name == "wind" else (size, size)
    if values.shape != expected or values.dtype != np.float32:
        raise ValueError(f"{name}: {values.shape} {values.dtype}, expected {expected} float32")
    invalid = ~np.isfinite(values)
    if name not in {"height", "wind", "bed", "block", "fallen"}:
        invalid |= (values < -1e-6) | (values > 1 + 1e-6)
    if name in {"bed", "block", "fallen"}:
        invalid |= values < -1e-6
    count = int(np.count_nonzero(invalid))
    return count, (tuple(map(int, np.unravel_index(np.argmax(invalid), invalid.shape))) if count else None)


def scan_land(base, manifest, region_masks):
    rows = []
    for tile in manifest["tiles"]:
        height_path = base / tile["file"]
        folder = height_path.parent
        meta = read_json(folder / "meta.json")
        indexed = {k: f"{k}.npy" for k in region_masks} | {"height": height_path.name}
        for name, files in meta.get("files", {}).items():
            for filename in ([files] if isinstance(files, str) else files):
                if filename.endswith(".npy"):
                    indexed[name] = filename
        indexed.update({p.stem: p.name for p in folder.glob("*.npy")})
        row = {"name": tile["name"], "window": window_rect(tile), "samples": tile["samples"],
               "fields": {}, "absent": [], "invalid": [], "standalone_usd_exists": (folder / "land.usd").exists()}
        for name, filename in indexed.items():
            path = folder / filename
            if not path.is_file():
                row["absent"].append(name)
                continue
            try:
                count, first_index = scan_field(path, name, tile["samples"])
                row["fields"][name] = path.stat().st_size
                if count:
                    j, i = first_index[-2:]
                    cell = tile.get("sizeX", tile.get("size")) / (tile["samples"] - 1)
                    row["invalid"].append({
                        "field": name, "invalid_values": count, "index": first_index,
                        "east_m": tile["x0"] + i * cell, "north_m": tile["z0"] + tile.get("sizeZ", tile.get("size")) - j * cell,
                    })
            except (ValueError, OSError) as exc:
                row["invalid"].append({"field": name, "error": str(exc)})
        rows.append(row)
    return rows


def verify_web_land(root, part):
    folder = root / "web" / part["path"]
    if part["version"] != "v001-v003-near-v003":
        raise ValueError("This replay requires the baseline staged web land")
    manifest_path = folder / part["manifest"]
    manifest_hash = hashlib.sha256(manifest_path.read_bytes()).hexdigest()
    if manifest_hash != "4ed0d2d6f76ee70ff89ff909545738a5050bf60c5d8e4d76162fe2af584e8a2e":
        raise ValueError(f"Baseline metadata differs: {manifest_path}")
    manifest = read_json(manifest_path)
    dimensions = manifest["samples"]
    expected_files = set(manifest["files"])
    all_files = {p.relative_to(folder).as_posix() for p in folder.rglob("*")
                 if p.is_file() and p.parent != folder}
    problems = []
    for filename, (size, digest) in manifest["files"].items():
        try:
            path = folder / filename
            raw = path.read_bytes()
            if len(raw) != size or hashlib.sha256(raw).hexdigest()[:len(digest)] != digest:
                problems.append([filename, "size or SHA mismatch"])
            if filename.startswith("h/") and len(raw) != 2 * dimensions ** 2:
                problems.append([filename, "uint16 grid byte count mismatch"])
            if filename.startswith("n/") or filename.startswith("m/"):
                with Image.open(path) as image:
                    if image.format != "PNG":
                        problems.append([filename, "expected PNG"])
                    if filename.startswith("n/") and (image.size != (dimensions - 1, dimensions - 1)
                                                       or image.mode != "RGB"):
                        problems.append([filename, "normal map format or dimensions mismatch"])
                    image.verify()
        except (OSError, ValueError, SyntaxError) as exc:
            problems.append([filename, str(exc)])
    by_level = Counter(int(key.split("/")[0]) for key in manifest["tiles"])
    declared = {level["level"]: level["count"] for level in manifest["levels"]}
    expected_pairs = {f"h/{key}.u16" for key in manifest["tiles"]} | {f"n/{key}.png" for key in manifest["tiles"]}
    return {"part": part, "manifest_sha256": manifest_hash, "levels": by_level, "declared_levels": declared,
            "distinct_indexed_tiles": len(manifest["tiles"]), "indexed_files": len(expected_files),
            "missing_manifest_height_or_normal_entries": sorted(expected_pairs - expected_files),
            "missing_files": sorted(expected_files - all_files), "extra_files": sorted(all_files - expected_files),
            "files_by_layer": Counter(path[0] for path in expected_files),
            "readback_failures": problems, "region_window": manifest["region"]["window"],
            "mouth_window": manifest["mouth"]["window"], "near_window": manifest["near"]["window"],
            "mask_mosaics": manifest["mask_mosaics"], "mask_sets": manifest["masks"]}


def locate_face(lat, lon):
    lat, lon = np.radians([lat, lon])
    direction = np.array([np.cos(lat) * np.cos(lon), np.sin(lat), -np.cos(lat) * np.sin(lon)])
    face = int(np.argmax(FACE_FRAME[:, 0] @ direction))
    normal, east, north = FACE_FRAME[face] @ direction
    return face, 4 / math.pi * math.atan2(east, normal), 4 / math.pi * math.atan2(north, normal)


def sample_cases(root, config, near, region_rect, fine_windows):
    source = root / "planet/map/v002"
    height = np.load(source / "planet/height.npy", mmap_mode="r")
    masks = np.load(source / "planet/masks.npy", mmap_mode="r")
    cases = []
    for place in config["places"]:
        cases.append((place["id"], place["lat"], place["lon"], place.get("regionX"), place.get("regionZ")))
    cases.extend((f"remote-face-{face}", lat, lon, None, None) for face, (lat, lon) in enumerate(
        [(0, 0), (0, 177), (82, 42), (-82, -130), (0, -90), (0, 90)]
    ))
    rows = []
    for name, lat, lon, east, north in cases:
        face, s, t = locate_face(lat, lon)
        n = height.shape[1]
        col, row = np.clip(np.floor(0.5 * (np.array([s, t]) + 1) * n).astype(int), 0, n - 1)
        col_near, row_near = 0.5 * (np.array([s, t]) + 1) * near["faceSamples"]
        in_near = (face == near["face"] and near["i0"] <= col_near < near["i0"] + near["size"]
                   and near["j0"] <= row_near < near["j0"] + near["size"])
        in_region = east is not None and north is not None and (
            region_rect[0] <= east <= region_rect[2] and region_rect[1] <= north <= region_rect[3])
        in_fine = east is not None and north is not None and any(
            a <= east <= c and b <= north <= d for a, b, c, d in fine_windows)
        tile = f"4/{face}/{row // 256}_{col // 256}"
        rows.append({"id": name, "lat_deg": lat, "lon_deg": lon, "map_tile": tile,
                     "nearest_global_height_m": float(height[face, row, col]), "province": int(masks[face, row, col, 7]),
                     "near_125m": bool(in_near), "region_4m_at_catalog_chart_position": in_region,
                     "any_1m_at_catalog_chart_position": in_fine})
    return rows


def near_zero_surface(source, meta):
    near = meta["near"]
    h = np.load(source / "near/height.npy", mmap_mode="r")
    masks = np.load(source / "near/masks.npy", mmap_mode="r")
    n, side = near["size"], near["faceSamples"]
    no_material = ~masks[..., :4].any(axis=-1)
    row, col = np.nonzero(no_material)
    if not row.size:
        return {"samples": 0, "area_km2": 0.0}
    geocoords = np.tan((2 * (np.arange(n + 1) + near["i0"]) / side - 1) * math.pi / 4)
    latcoords = np.tan((2 * (np.arange(n + 1) + near["j0"]) / side - 1) * math.pi / 4)
    x0, x1, y0, y1 = geocoords[col], geocoords[col + 1], latcoords[row], latcoords[row + 1]

    def primitive(x, y):
        return np.arctan2(x * y, np.sqrt(1 + x * x + y * y))

    areas = primitive(x1, y1) - primitive(x1, y0) - primitive(x0, y1) + primitive(x0, y0)
    most = int(np.argmax(areas))
    i, j = int(col[most]), int(row[most])
    provinces = np.bincount(masks[row, col, 7], minlength=8)
    return {"samples": int(row.size), "area_km2": float(areas.sum() * (meta["radiusM"] / 1000) ** 2),
            "province_counts_1_to_7": provinces[1:8].tolist(),
            "largest_sample": {"row": j, "col": i, "height_m": float(h[j, i]), "masks": masks[j, i].tolist(),
                               **coordinate(near["face"], i + near["i0"], j + near["j0"], side)}}


def r2_inventory(root):
    capture = root / "notes/assets-r2-2026-12-18"
    paths = {"textures/tatooine/sand/height.16.png", "t_cantinasand_01_cs.png", "t_cantinasand_01_nm.png"}
    matches = {p: [] for p in sorted(paths)}
    map_candidates = []
    for index in sorted(capture.glob("r2-*.tsv")):
        with index.open(encoding="utf-8-sig", newline="") as stream:
            for asset in csv.DictReader(stream, delimiter="\t"):
                asset_path = asset["asset_path"]
                for target in paths.intersection({asset_path, Path(asset_path).name}):
                    matches[target].append(asset)
                if re.search(r"(?:^|/)(?:map|planet)/(?:v002|v003)/", asset_path):
                    map_candidates.append(asset_path)
    return {"matches": matches, "matching_versioned_planet_prefix_count": len(map_candidates),
            "matching_versioned_planet_prefix_examples": map_candidates[:10]}


def run(root, local_only=False):
    land = root / "land/region/v002"
    morph = root / "land/mouth-v3"
    planet = root / "planet/map/v002"
    land_meta = read_json(land / "meta.json")
    map_meta = read_json(planet / "meta.json")
    radius = map_meta["radiusM"]
    land_grid = read_json(land / "heights.json")
    mouth_grid = read_json(morph / "heights.json")
    region_fields = scan_land(land, land_grid, land_meta["masks"])
    mouth_fields = scan_land(morph, mouth_grid, land_meta["masks"])
    region_rect = window_rect(land_meta["window"])
    fine_windows = [row["window"] for row in region_fields if row["name"] in {p["id"] for p in land_meta["places"]}]
    source_path = Path(map_meta["region"]["dir"])
    source_metadata = read_json(source_path / "meta.json")
    source_side = source_metadata["footprintKm"] * 1000
    actual_houdini_area = rectangle_area((-source_side / 2, -source_side / 2, source_side / 2, source_side / 2), radius)
    provenance_inputs = []
    for metadata in map_meta["manifest"].values():
        for name, digest in metadata["inputs"].items():
            path = Path(name) / "meta.json"
            actual = hashlib.sha256(path.read_bytes()).hexdigest() if path.is_file() else None
            provenance_inputs.append({"path": str(path), "expected_sha256": digest, "matches": actual == digest})
    backdrop_path = root / "planet/map/backdrop"
    backdrop = read_json(backdrop_path / "v001/meta.json")
    backdrop_areas = {}
    for name in ("inner", "outer"):
        half = backdrop[name]["halfM"]
        backdrop_areas[name] = rectangle_area((-half, -half, half, half), radius)
    near = map_meta["near"]
    near_rect = (near["i0"], near["j0"], near["i0"] + near["size"], near["j0"] + near["size"])
    near_area = solid_angle(near_rect, near["faceSamples"]) * (radius / 1000) ** 2
    stage = (morph / "land.usd").read_text(encoding="utf-8-sig")
    report = {
        "scope": "Local desktop land and provenance" if local_only else "Local desktop land and staged web land",
        "versions": {
            "region": read_json(root / "land/region/current.json"),
            "mouth": {"pointer": read_json(morph / "current.json"), "usd_payloads": re.findall(r"@(.*?)@", stage),
                      "height_payloads": [tile["file"] for tile in mouth_grid["tiles"]]},
            "backdrop": read_json(backdrop_path / "current.json"),
            "published_map_v003_path_exists": (root / "planet/map/v003").is_dir(),
            "published_dunes_v001_path_exists": (root / "planet/map/dunes/v001").is_dir(),
        },
        "sphere_area_km2": 4 * math.pi * (radius / 1000) ** 2,
        "provenance_v002": {
            "legacy_houdini_source": str(source_path / "meta.json"),
            "legacy_houdini_area_km2": actual_houdini_area, "legacy_houdini_version": source_metadata["houdiniVersion"],
            "legacy_houdini_cell_m": source_metadata["metresPerPixel"], "legacy_houdini_seed": source_metadata["seed"],
            "legacy_houdini_erosion": source_metadata["erosion"],
            "near_window_km2": near_area, "near_outside_houdini_insert_km2": near_area - actual_houdini_area,
            "input_fingerprints": provenance_inputs,
            "generation_log": "planet/work/job-h.log", "recipe_entrypoint_log": "planet/work/job-h.sh",
        },
        "native_mask_zero_cases": near_zero_surface(planet, map_meta),
        "region": {"declared_core_count": land_meta["tiles"]["nx"] * land_meta["tiles"]["nz"],
                   "declared_place_count": len(land_meta["places"]), "fields": region_fields,
                   "region_sphere_km2": rectangle_area(region_rect, radius),
                   "unique_fine_sphere_km2": union_area(fine_windows, radius)},
        "mouth": mouth_fields,
        "backdrop": {"outer_full_envelope_km2": backdrop_areas["outer"],
                     "inner_full_envelope_km2": backdrop_areas["inner"], "meshes": backdrop["counts"],
                     "material_masks": backdrop["ground"], "source_map": backdrop["map"],
                     "source_region": backdrop["region"], "note": "Envelope areas overlap and do not subtract mesh cutouts."},
        "catalog_and_remote_cases": sample_cases(root, read_json(root / "planet/places.json"), near, region_rect, fine_windows),
        "r2_inventory": r2_inventory(root),
    }
    if not local_only:
        web_parts = read_json(root / "web/manifest.json")["parts"]
        web = verify_web_land(root, web_parts["land"])
        report["web_land"] = web | {"legacy_region_window_km2": rectangle_area(window_rect(web["region_window"]), radius)}
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--local-only", action="store_true", help="Verify only local desktop land and provenance")
    args = parser.parse_args()
    report = run(args.root, local_only=args.local_only)
    region = report["region"]
    integrity_ok = (
        len(region["fields"]) == region["declared_core_count"] + region["declared_place_count"]
        and all(not (row["absent"] or row["invalid"]) for row in region["fields"] + report["mouth"])
        and all(row["matches"] for row in report["provenance_v002"]["input_fingerprints"])
    )
    summary = f"{len(region['fields'])} region grids, {len(report['mouth'])} mouth grids"
    if not args.local_only:
        web = report["web_land"]
        integrity_ok = (integrity_ok and web["levels"] == web["declared_levels"]
                        and not (web["readback_failures"] or web["missing_manifest_height_or_normal_entries"]
                                 or web["missing_files"] or web["extra_files"]))
        summary += f", {web['distinct_indexed_tiles']} web grids"
    report["raw_data_integrity_ok"] = integrity_ok
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2, allow_nan=False) + "\n", encoding="utf-8")
    print(f"{summary}, raw integrity {'ok' if integrity_ok else 'failed'}")
    raise SystemExit(0 if integrity_ok else 1)


if __name__ == "__main__":
    main()
