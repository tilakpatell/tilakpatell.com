"""Audit the published v002 cube map, tiles, and web mirror without regenerating terrain."""
import argparse
from collections import Counter, defaultdict
import hashlib
import io
import json
import math
from pathlib import Path
import re
import tempfile

import numpy as np
from PIL import Image

LAYERS = (".h.bin", ".m.png", ".w.png")
TILE_FILE = re.compile(r"(\d+)/(\d+)/(\d+)_(\d+)(\.h\.bin|\.m\.png|\.w\.png)")
FACE_FRAME = np.asarray([
    [[1, 0, 0], [0, 0, -1], [0, 1, 0]],
    [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
    [[0, 1, 0], [1, 0, 0], [0, 0, -1]],
    [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
    [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
    [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
])


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def projected_rect(rect, side):
    return [math.tan((2 * i / side - 1) * math.pi / 4) for i in rect]


def solid_angle(rect, side):
    x0, y0, x1, y1 = projected_rect(rect, side)

    def primitive(x, y):
        return math.atan2(x * y, math.sqrt(1 + x * x + y * y))

    return primitive(x1, y1) - primitive(x0, y1) - primitive(x1, y0) + primitive(x0, y0)


def triangle_oracle(rect, side):
    x0, y0, x1, y1 = projected_rect(rect, side)
    vertices = np.array([(1, x0, y0), (1, x1, y0), (1, x1, y1), (1, x0, y1)])
    vertices /= np.linalg.norm(vertices, axis=1, keepdims=True)
    a, b, c, d = vertices

    def triangle(u, v, w):
        return 2 * math.atan2(abs(np.dot(u, np.cross(v, w))), 1 + np.dot(u, v) + np.dot(v, w) + np.dot(w, u))

    return triangle(a, b, c) + triangle(a, c, d)


def coordinate(face, col, row, side):
    x, y = projected_rect((col + 0.5, row + 0.5), side)
    vx, vy, vz = np.array([1, x, y]) @ FACE_FRAME[face]
    return {
        "lat_deg": math.degrees(math.atan2(vy, math.hypot(vx, vz))),
        "lon_deg": math.degrees(math.atan2(-vz, vx)),
    }


def tile_key(tile):
    level, face, row, col = tile
    return f"{level}/{face}/{row}_{col}"


def coverage_geometry(meta):
    size = meta["tiles"]["tile"]
    global_side = meta["planet"]["faceSamples"]
    near = meta["near"]
    near_side = near["faceSamples"]
    global_level = int(math.log2(global_side // size))
    near_level = int(math.log2(near_side // size))
    expected = set()
    native = {}
    for level in range(near_level + 1):
        side = size * (2 ** level)
        if level <= global_level:
            window = (0, 0, side, side)
            faces = range(6)
        else:
            downsample = near_side // side
            x0, y0 = near["i0"] // downsample, near["j0"] // downsample
            span = near["size"] // downsample
            window = (x0, y0, x0 + span, y0 + span)
            faces = (near["face"],)
        for face in faces:
            native[level, face] = window
            x0, y0, x1, y1 = window
            for row in range(y0 // size, (y1 - 1) // size + 1):
                for col in range(x0 // size, (x1 - 1) // size + 1):
                    expected.add((level, face, row, col))
    return expected, native, global_level


def decode_layer(path, layer, size):
    data = path.read_bytes()
    if layer == ".h.bin":
        if len(data) != 2 * size * size:
            raise ValueError(f"Expected {2 * size * size} bytes, found {len(data)}")
        return np.frombuffer(data, dtype="<u2").reshape(size, size), data
    with Image.open(io.BytesIO(data)) as image:
        if image.format != "PNG" or image.size != (size, size) or image.mode != "RGBA":
            raise ValueError(f"Expected {size}x{size} RGBA PNG, got {image.format} {image.size} {image.mode}")
        image.verify()
    with Image.open(io.BytesIO(data)) as image:
        return np.asarray(image), data


def arrays_at_level(height, masks, block):
    if block == 1:
        return height, masks
    rows, cols = height.shape
    shape = (rows // block, block, cols // block, block)
    # Float32 is the published evaluation precision. A separate validity gate
    # compares decoded metres directly to the source before quantization.
    mean_height = height.reshape(shape).mean(axis=(1, 3), dtype=np.float32)
    mean_masks = np.rint(masks.reshape((*shape, 8)).mean(axis=(1, 3), dtype=np.float32)).astype(np.uint8)
    mean_masks[:, :, 7] = masks[block // 2::block, block // 2::block, 7]
    return mean_height, mean_masks


def interpolate_field(field, x, y):
    last_y, last_x = np.asarray(field.shape[:2]) - 1
    i = np.clip(np.floor(x).astype(np.int64), 0, last_x - 1)
    j = np.clip(np.floor(y).astype(np.int64), 0, last_y - 1)
    a = np.clip(x - i, 0, 1).astype(np.float32)
    b = np.clip(y - j, 0, 1).astype(np.float32)
    if field.ndim == 3:
        a, b = a[..., None], b[..., None]
    return (field[j, i] * (1 - a) * (1 - b) + field[j, i + 1] * a * (1 - b)
            + field[j + 1, i] * (1 - a) * b + field[j + 1, i + 1] * a * b)


def expected_data(tile, size, global_level, window, arrays):
    level, face, row, col = tile
    h, masks, near_h, near_masks = arrays
    col0, row0 = col * size, row * size
    if level <= global_level:
        block = 2 ** (global_level - level)
        src = (slice(row0 * block, (row0 + size) * block), slice(col0 * block, (col0 + size) * block))
        return arrays_at_level(h[face][src], masks[face][src], block)
    side = size * (2 ** level)
    x, y = np.meshgrid((np.arange(col0, col0 + size) + 0.5) * h.shape[1] / side - 0.5,
                       (np.arange(row0, row0 + size) + 0.5) * h.shape[1] / side - 0.5)
    ht = interpolate_field(h[face], x, y)
    mt = np.rint(interpolate_field(masks[face], x, y)).astype(np.uint8)
    mt[..., 7] = masks[face][np.clip(np.rint(y).astype(int), 0, h.shape[1] - 1),
                            np.clip(np.rint(x).astype(int), 0, h.shape[1] - 1), 7]
    wx0, wy0, wx1, wy1 = window
    x0, y0, x1, y1 = max(wx0, col0), max(wy0, row0), min(wx1, col0 + size), min(wy1, row0 + size)
    block = near_h.shape[0] // (wx1 - wx0)
    src = (slice((y0 - wy0) * block, (y1 - wy0) * block), slice((x0 - wx0) * block, (x1 - wx0) * block))
    dst = (slice(y0 - row0, y1 - row0), slice(x0 - col0, x1 - col0))
    ht[dst], mt[dst] = arrays_at_level(near_h[src], near_masks[src], block)
    return ht, mt


def validate_layer(path, layer, size, reference, minimum, step):
    actual, data = decode_layer(path, layer, size)
    if layer == ".h.bin":
        delta = np.abs(actual.astype(np.float64) * step + minimum - reference)
        threshold = step / 2 + 0.001  # float32 box-mean and quantizer rounding envelope
    else:
        delta = (actual != reference).any(axis=-1).astype(np.uint8)
        threshold = 0
    row, col = np.unravel_index(np.argmax(delta), delta.shape)
    return float(delta[row, col]), int(row), int(col), int(np.count_nonzero(delta > threshold)), data


def negative_controls():
    with tempfile.TemporaryDirectory(prefix="tatooine-coverage-") as temp:
        folder = Path(temp)
        missing = folder / "missing.h.bin"
        corrupt = folder / "broken.m.png"
        corrupt.write_bytes(b"invalid PNG")
        wrong = folder / "wrong.h.bin"
        wrong.write_bytes(np.full((4, 4), 50, dtype="<u2").tobytes())
        good = folder / "good.h.bin"
        good.write_bytes(np.full((4, 4), 40, dtype="<u2").tobytes())
        expected = np.full((4, 4), 4.0, dtype=np.float32)

        def rejected(path, layer):
            try:
                validate_layer(path, layer, 4, expected, 0, 0.1)
            except (OSError, ValueError, SyntaxError):
                return True
            return False

        controls = {
            "missing": rejected(missing, ".h.bin"),
            "corrupt_png": rejected(corrupt, ".m.png"),
            "same_size_wrong_height": validate_layer(wrong, ".h.bin", 4, expected, 0, 0.1)[3] == 16,
            "correct_height": validate_layer(good, ".h.bin", 4, expected, 0, 0.1)[3] == 0,
        }
    if not all(controls.values()):
        raise ValueError(f"Control failed: {controls}")
    return controls


def native_fields(version, meta):
    global_size = meta["planet"]["faceSamples"]
    near_size = meta["near"]["size"]
    arrays = []
    report = {}
    for name, side, stack in (("planet", global_size, (6,)), ("near", near_size, ())):
        height = np.load(version / name / "height.npy", mmap_mode="r", allow_pickle=False)
        masks = np.load(version / name / "masks.npy", mmap_mode="r", allow_pickle=False)
        expected = (*stack, side, side)
        if height.shape != expected or height.dtype != np.float32:
            raise ValueError(f"{name} height schema mismatch {height.shape} {height.dtype}")
        if masks.shape != (*expected, 8) or masks.dtype != np.uint8:
            raise ValueError(f"{name} mask schema mismatch {masks.shape} {masks.dtype}")
        groups = (zip(height, masks) if stack else [(height, masks)])
        report[name] = []
        for face, (heights, fields) in enumerate(groups):
            provinces = np.bincount(fields[..., 7].ravel(), minlength=256)
            invalid = int(provinces[0] + provinces[8:].sum())
            h_min_index = np.unravel_index(np.nanargmin(heights), heights.shape)
            h_max_index = np.unravel_index(np.nanargmax(heights), heights.shape)
            row_offset, col_offset = (0, 0) if stack else (meta["near"]["j0"], meta["near"]["i0"])
            absolute_side = side if stack else meta["near"]["faceSamples"]

            def extreme(index):
                row, col = index
                return {"m": float(heights[index]), **coordinate(face, col + col_offset, row + row_offset, absolute_side)}

            report[name].append({
                "face": face, "samples": int(heights.size),
                "nonfinite": int(heights.size - np.isfinite(heights).sum()),
                "invalid_province": invalid, "province_counts_1_to_7": provinces[1:8].tolist(),
                "materials_mask_zero_samples": int(np.count_nonzero(~fields[..., :4].any(axis=-1))),
                "minimum": extreme(h_min_index), "maximum": extreme(h_max_index),
            })
        arrays.extend([height, masks])
    return arrays, report


def readback(root, local_only=False):
    version = root / "planet/map/v002"
    meta_path = version / "meta.json"
    baseline_hashes = {
        "meta.json": "d2d594dc498ba8a29929d42b6a2880d05fc0e3b7790b05d733a1a8dd51c0cf3a",
        "heights.json": "d8081e5a7dd54a9a7f1574f89ed914b9fceca344025d134fd5ad924c7de48f07",
    }
    meta = read_json(meta_path)
    desktop_current = read_json(root / "planet/map/current.json")
    if (desktop_current["version"], desktop_current["path"], desktop_current["meta"],
            meta["version"]) != ("v002", "v002/", "v002/meta.json", "v002"):
        raise ValueError("This replay requires the current v002 desktop pointer")
    packages = {"desktop": version}
    if not local_only:
        web_part = read_json(root / "web/manifest.json")["parts"]["planet"]
        if (web_part["version"], web_part["path"], web_part["coverage"]) != (
                "v002", "planet/v002", "coverage.json"):
            raise ValueError("This replay requires the current v002 web pointer")
        packages["web"] = root / "web" / web_part["path"]
    for package in packages.values():
        for filename, digest in baseline_hashes.items():
            path = package / filename
            if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
                raise ValueError(f"Baseline metadata differs: {path}")
    size, minimum, step = (meta["tiles"][k] for k in ("tile", "heightMinM", "heightStepM"))
    radius_km_sq = (meta["radiusM"] / 1000) ** 2
    expected, windows, global_level = coverage_geometry(meta)
    expected_keys = {tile_key(tile) for tile in expected}
    if not local_only:
        manifest_index = read_json(packages["web"] / web_part["coverage"])
    arrays, field_report = native_fields(version, meta)
    groups = defaultdict(Counter)
    errors = []
    bytes_by_level = Counter()
    max_oracle_difference = 0.0
    max_height = {"delta_m": -1.0}
    for tile in sorted(expected):
        level, face, row, col = tile
        side = size * (2 ** level)
        key = tile_key(tile)
        rectangle = (col * size, row * size, (col + 1) * size, (row + 1) * size)
        area = solid_angle(rectangle, side)
        max_oracle_difference = max(max_oracle_difference, abs(area - triangle_oracle(rectangle, side)))
        window = windows[level, face]
        native_rectangle = tuple(op(a, b) for op, a, b in zip((max, max, min, min), rectangle, window))
        native_area = solid_angle(native_rectangle, side)
        group = groups[level, face]
        group.update(expected=1, tiled_km2=area * radius_km_sq, native_km2=native_area * radius_km_sq)
        reference_h, reference_m = expected_data(tile, size, global_level, window, arrays)
        complete = {
            layer: (version / "tiles" / (key + layer)).is_file() for layer in LAYERS
        }
        if all(complete.values()):
            group.update(present_triples=1, present_native_km2=native_area * radius_km_sq)
        healthy = True
        for layer, reference in zip(LAYERS, (reference_h, reference_m[..., :4], reference_m[..., 4:])):
            path = version / "tiles" / (key + layer)
            result = {"tile": key, "layer": layer, **coordinate(face, col * size + size / 2 - 0.5,
                                                               row * size + size / 2 - 0.5, side)}
            try:
                delta, at_row, at_col, bad, data = validate_layer(path, layer, size, reference, minimum, step)
                group.update(decoded_layers=1)
                bytes_by_level[level] += len(data)
                if layer == ".h.bin" and delta > max_height["delta_m"]:
                    max_height = {"tile": key, "row": at_row, "col": at_col, "delta_m": delta,
                                  **coordinate(face, col * size + at_col, row * size + at_row, side)}
                if bad:
                    healthy = False
                    errors.append({**result, "reason": "source readback mismatch", "samples": bad,
                                   "row": at_row, "col": at_col, "worst": delta,
                                   **coordinate(face, col * size + at_col, row * size + at_row, side)})
            except (OSError, ValueError, SyntaxError) as exc:
                healthy = False
                errors.append({**result, "reason": str(exc)})
                continue
            if local_only:
                continue
            mirror = packages["web"] / "tiles" / (key + layer)
            try:
                if mirror.read_bytes() != data:
                    errors.append({**result, "reason": "web bytes differ"})
                else:
                    group.update(web_identical_layers=1)
            except OSError as exc:
                errors.append({**result, "reason": str(exc)})
        if healthy:
            group.update(verified_triples=1, verified_native_km2=native_area * radius_km_sq)
    actual_files = {}
    unexpected = {}
    for label, package in packages.items():
        files = [(p.relative_to(package / "tiles").as_posix(), p.stat().st_size)
                 for p in (package / "tiles").rglob("*") if p.is_file()]
        actual_files[label] = {"files": len(files), "bytes": sum(size for _, size in files)}
        unexpected[label] = sorted(name for name, _ in files
                                    if not (match := TILE_FILE.fullmatch(name))
                                    or tuple(map(int, match.groups()[:4])) not in expected)
    result = {
        "producer_meta_sha256": hashlib.sha256(meta_path.read_bytes()).hexdigest(),
        "desktop_current": desktop_current,
        "declared_tiles": meta["tiles"]["count"], "expected_tiles": len(expected_keys),
        "declared_bytes": meta["tiles"]["bytes"], "declared_orbit_bytes": meta["tiles"]["orbitBytes"],
        "decoded_bytes": sum(bytes_by_level.values()),
        "decoded_orbit_bytes": bytes_by_level[0] + bytes_by_level[1],
        "scope": "Local shared desktop package" if local_only else "Local shared desktop package and local web mirror",
        "files": actual_files, "unexpected_files": unexpected,
        "area_oracle": {"sphere_km2": 4 * math.pi * radius_km_sq,
                        "max_abs_difference_triangle_solid_angle_sr": max_oracle_difference},
        "groups": [{"level": l, "face": f, **group} for (l, f), group in groups.items()],
        "native_fields": field_report, "greatest_height_roundtrip_delta": max_height,
        "errors": errors, "controls": negative_controls(),
    }
    if not local_only:
        indexed_keys = set(manifest_index)
        result["web_part"] = web_part
        result["web_index"] = {"length": len(manifest_index), "missing": sorted(expected_keys - indexed_keys),
                               "extra": sorted(indexed_keys - expected_keys)}
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path, help="Shared tatooine-master directory")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--local-only", action="store_true", help="Verify only the desktop publication")
    args = parser.parse_args()
    proof = readback(args.root, local_only=args.local_only)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(proof, indent=2) + "\n", encoding="utf-8")
    print(f"{proof['expected_tiles']} expected, {len(proof['errors'])} readback errors")
    has_failures = (
        proof["errors"] or any(proof["unexpected_files"].values())
        or proof["expected_tiles"] != proof["declared_tiles"]
        or proof["decoded_bytes"] != proof["declared_bytes"]
        or proof["decoded_orbit_bytes"] != proof["declared_orbit_bytes"]
        or any(row["nonfinite"] or row["invalid_province"]
               for group in proof["native_fields"].values() for row in group)
    )
    if not args.local_only:
        index = proof["web_index"]
        has_failures = (has_failures or index["missing"] or index["extra"]
                        or index["length"] != proof["declared_tiles"]
                        or proof["web_part"]["tiles"] != proof["declared_tiles"])
    raise SystemExit(1 if has_failures else 0)


if __name__ == "__main__":
    main()
