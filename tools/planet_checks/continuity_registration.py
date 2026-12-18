"""Read-only published cube-map registration checks against the web export."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image

# Match cube.py and cubeface.js. Rows are +t from row zero, longitude +east points toward -Z.
FRAMES = np.array([
    [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
    [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
    [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
], dtype=float)
REMOTE = [
    ("remote-face-0", -20, -15), ("antipode", -33.6, -172), ("remote-north", 61, 112),
    ("remote-south", -65, 145), ("remote-west", -25, -95), ("remote-east", 0, 92),
    ("legacy-L4-edge", -35.28509246339472, -44.9560546875),
    ("legacy-L4-edge-other-face", -35.277, -44.9560546875),
    ("outer-Chott", 33.2502, 8.73308),
    ("pilot-face0", 27.5, 44.98), ("pilot-face5", 27.5, 45.02),
    ("pilot-local-left", -4.07, 55.56), ("pilot-local-right", -4.07, 56.26),
]


def unit(vector):
    return vector / np.linalg.norm(vector, axis=-1, keepdims=True)


def latlon(direction):
    x, y, z = np.moveaxis(direction, -1, 0)
    return np.stack([np.degrees(np.arctan2(y, np.hypot(x, z))), np.degrees(np.arctan2(-z, x))], axis=-1)


def direction(lat_deg, lon_deg):
    lat, lon = np.radians([lat_deg, lon_deg])
    return np.array([np.cos(lat) * np.cos(lon), np.sin(lat), -np.cos(lat) * np.sin(lon)])


def index_of(vector, width):
    face = int(np.argmax(FRAMES[:, 0] @ vector))
    normal, east, north = FRAMES[face]
    st = np.arctan(np.array([east @ vector, north @ vector]) / (normal @ vector)) * 4 / np.pi
    i, j = np.clip(np.floor((st + 1) * width / 2), 0, width - 1).astype(int)
    return face, int(j), int(i)


def direction_of(face, j, i, width):
    normal, east, north = FRAMES[face]
    s = np.tan((-1 + (2 * np.asarray(i) + 1) / width) * np.pi / 4)
    t = np.tan((-1 + (2 * np.asarray(j) + 1) / width) * np.pi / 4)
    return unit(normal + s[..., None] * east + t[..., None] * north)


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def rgba(path):
    with Image.open(path) as image:
        if image.mode != "RGBA":
            raise ValueError(f"{path} has unexpected PNG mode {image.mode}")
        return np.array(image)


def measure_tile(source, web, meta, heights, masks, label, lat, lon, web_coverage):
    width = meta["planet"]["faceSamples"]
    tile = meta["tiles"]["tile"]
    level = int(np.log2(width // tile))
    face, j, i = index_of(direction(lat, lon), width)
    row, column = j // tile, i // tile
    key = f"{level}/{face}/{row}_{column}"
    j0, i0 = row * tile, column * tile
    region = np.s_[face, j0:j0 + tile, i0:i0 + tile]
    source_masks = masks[region]
    source_heights = heights[region]
    paths = {suffix: f"tiles/{key}{suffix}" for suffix in (".h.bin", ".m.png", ".w.png")}
    hashes = {suffix: [digest(root / path) for root in (source, web)] for suffix, path in paths.items()}
    height_arrays = np.fromfile(web / paths[".h.bin"], dtype="<u2").reshape(tile, tile)
    decoded = meta["tiles"]["heightMinM"] + height_arrays * meta["tiles"]["heightStepM"]
    masks_decoded = np.concatenate([rgba(web / paths[k]) for k in (".m.png", ".w.png")], axis=-1)
    height_delta = abs(decoded - source_heights)
    local = j - j0, i - i0
    codes, counts = np.unique(masks_decoded[..., 7], return_counts=True)
    flip_control = np.abs(decoded[::-1] - source_heights)
    mask_flip_control = int(np.count_nonzero(masks_decoded[::-1] != source_masks))
    distance = meta["radiusM"] * np.arccos(
        np.clip(direction(lat, lon) @ direction(meta["sphere"]["anchorLatDeg"], meta["sphere"]["anchorLonDeg"]), -1, 1))
    terrain_transition = masks_decoded[:-1, :, 7] != masks_decoded[1:, :, 7]
    transitions = np.argwhere(terrain_transition)
    sample_transition = None
    if len(transitions):
        dj, di = (int(k) for k in transitions[len(transitions) // 2])
        sample_transition = [
            {"faceJI": [face, j0 + dj + d, i0 + di],
             "latLonDeg": latlon(direction_of(face, j0 + dj + d, i0 + di, width)).tolist(),
             "heightM": float(decoded[dj + d, di]),
             "masks": masks_decoded[dj + d, di].tolist()}
            for d in (0, 1)
        ]
    return dict(label=label, requestedLatLonDeg=[lat, lon],
                measuredLatLonDeg=latlon(direction_of(face, j, i, width)).tolist(),
                fromAnchorKm=round(float(distance / 1000), 3), faceJI=[face, j, i],
                tile=key, inWebCoverage=key in web_coverage, dimensions=[tile, tile],
                heightM=decoded[local], masks=masks_decoded[local].tolist(),
                windMS=((masks_decoded[local][5:7].astype(int) - 128) * meta["masks"]["windStepMS"]).tolist(),
                provinces={int(code): int(count) for code, count in zip(codes, counts)},
                provinceBoundaryControls=sample_transition,
                maxErrorM=float(height_delta.max()), maskMismatches=int(np.count_nonzero(masks_decoded != source_masks)),
                identicalProducerAndWebFiles=all(left == right for left, right in hashes.values()),
                inputFilesSha256=hashes, wrongNorthControlMaxM=float(flip_control.max()),
                wrongNorthControlMaskMismatches=mask_flip_control)


def pilot_pairs(meta, heights, masks):
    width, tile = meta["planet"]["faceSamples"], meta["tiles"]["tile"]
    rows = np.arange(14 * tile, 15 * tile)
    chart_left = direction_of(0, rows, width - 0.5, width)
    chart_right = direction_of(5, rows, -0.5, width)
    assert np.max(abs(chart_left - chart_right)) < 1e-12, "Pilot edge row pairing is wrong"

    def witness(face, j, i):
        return dict(faceJI=[face, j, i], latLonDeg=latlon(direction_of(face, j, i, width)).tolist(),
                    heightM=float(heights[face, j, i]), channels=masks[face, j, i].tolist())

    edge_delta = heights[5, rows, 0] - heights[0, rows, width - 1]
    interior_0 = heights[0, rows, width - 1] - heights[0, rows, width - 2]
    interior_5 = heights[5, rows, 1] - heights[5, rows, 0]
    channel_delta = masks[5, rows, 0].astype(int) - masks[0, rows, width - 1]
    peak = int(np.argmax(abs(edge_delta)))
    j = int(rows[peak])
    return dict(edge=dict(tiles=["4/0/14_15", "4/5/14_0"], sameRows=len(rows),
                          boundaryEndpointsLatLonDeg=latlon(chart_left[[0, -1]]).tolist(),
                          maxBoundaryDirectionDifference=float(np.max(abs(chart_left - chart_right))),
                          maxNativeCenterHeightDiffM=float(np.max(abs(edge_delta))),
                          p95NativeCenterHeightDiffM=float(np.quantile(abs(edge_delta), 0.95)),
                          nativeCenterMaskDiffMax=abs(channel_delta).max(axis=0).tolist(),
                          nativeCenterProvinceDiffCount=int(np.count_nonzero(channel_delta[:, 7])),
                          nearestCentresAtPeak=[witness(0, j, width - 1), witness(5, j, 0)],
                          sameFaceNativeControlAtPeakM=[float(interior_0[peak]), float(interior_5[peak])]),
                groundControl=[witness(0, 3712, width - 1), witness(5, 3712, 0)],
                face5LocalSegment=[witness(5, 1824, i) for i in (480, 511, 512)],
                auxiliarySalt=witness(5, 256, 2656))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("web", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    meta = json.loads((args.source / "meta.json").read_text())
    web_coverage = set(json.loads((args.web / "coverage.json").read_text()))
    heights = np.load(args.source / meta["planet"]["height"].split(",", 1)[0], mmap_mode="r")
    masks = np.load(args.source / meta["planet"]["masks"], mmap_mode="r")
    rows = [measure_tile(args.source, args.web, meta, heights, masks, *point, web_coverage) for point in REMOTE]
    # Publisher subtracts the offset and divides by the step in float32.
    largest_offset = np.float32(max(meta["heightRangeM"]) - meta["tiles"]["heightMinM"])
    height_tolerance = float(meta["tiles"]["heightStepM"] / 2 + 2 * np.spacing(largest_offset))
    report = dict(version=meta["version"], radiusM=meta["radiusM"],
                  medianNativeCellKm=meta["planet"]["medianCellKm"],
                  maskChannels=meta["masks"]["channels"], heightToleranceM=height_tolerance,
                  passRegistration=all(r["maxErrorM"] <= height_tolerance and r["maskMismatches"] == 0
                                       and r["identicalProducerAndWebFiles"] and r["inWebCoverage"] for r in rows),
                  flipControlDetected=all(r["wrongNorthControlMaskMismatches"] > 0 for r in rows),
                  metadataSha256=[digest(root / "meta.json") for root in (args.source, args.web)],
                  pilotRehearsal=pilot_pairs(meta, heights, masks), rows=rows)
    args.output.parent.mkdir(exist_ok=True, parents=True)
    args.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    if not (report["passRegistration"] and report["flipControlDetected"]):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
