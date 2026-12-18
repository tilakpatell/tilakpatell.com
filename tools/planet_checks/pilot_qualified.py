"""Read-only preflight and shared physical grid for the bounded L7 P0b pilot."""

import argparse
from dataclasses import dataclass
import hashlib
import importlib.util
import json
from pathlib import Path

import numpy as np


N = 32768
RADIUS = 5232500
STEP = 175
ROWS = (16384, 16512)
CENTER = np.array([1, 0, -1], dtype=float) / np.sqrt(2)
EAST = np.array([-1, 0, -1], dtype=float) / np.sqrt(2)
NORTH = np.array([0, 1, 0], dtype=float)


@dataclass(frozen=True)
class Block:
    face: int
    j: int
    i: int
    core: int
    halo: int

    @property
    def id(self):
        return f"f{self.face}_c{self.j}_{self.i}"

    @property
    def origin(self):
        return (self.j * self.core - self.halo, self.i * self.core - self.halo)

    @property
    def size(self):
        return self.core + 2 * self.halo


BLOCKS = (Block(0, 64, 127, 256, 64), Block(5, 64, 0, 256, 64), Block(0, 16, 31, 1024, 128))


def sha256(path):
    with path.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


def cube_module(path):
    spec = importlib.util.spec_from_file_location("producer_cube", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def dirs(cube, face, i, j):
    return cube.dirs_of(face, (2 * i + 1) / N - 1, (2 * j + 1) / N - 1)


def indices(cube, face, q):
    normal, along_i, along_j = cube.FACES[face]
    base = q @ normal
    return tuple((np.arctan((q @ axis) / base) * (4 / np.pi) + 1) * N / 2 - 0.5
                 for axis in (along_i, along_j))


def arc_m(a, b):
    return 2 * RADIUS * np.arcsin(np.minimum(1, np.linalg.norm(a - b, axis=-1) / 2))


def project(q):
    east, north = q @ EAST, q @ NORTH
    lateral = np.hypot(east, north)
    angle = np.arctan2(lateral, q @ CENTER)
    scale = np.divide(angle, lateral, out=np.ones_like(lateral), where=lateral != 0) * RADIUS
    return east * scale, north * scale


def unproject(east, north):
    angle = np.hypot(east, north) / RADIUS
    tangent = (east[..., None] * EAST + north[..., None] * NORTH) / RADIUS
    return np.cos(angle)[..., None] * CENTER + np.sinc(angle / np.pi)[..., None] * tangent


def datum_area(east, north):
    """Area quadrature weights at projected cell centers, in square metres."""
    return STEP**2 * np.sinc(np.hypot(east, north) / (np.pi * RADIUS))


def stats(values):
    return {"min": float(values.min()), "mean": float(values.mean()), "max": float(values.max())}


def bounds(cube, block):
    """Conservative inscribed rectangle, tested against exact inverse chart.

    Keep one native sample of clearance for interpolation. Grid index k maps to
    (k + 0.5) * STEP on both axes, including negative indices.
    """
    j0, i0 = block.origin
    j1, i1 = j0 + block.size - 1, i0 + block.size - 1
    js, ii = np.arange(j0 + 1, j1), np.arange(i0 + 1, i1)
    left, _ = project(dirs(cube, block.face, np.full_like(js, i0 + 1), js))
    right, _ = project(dirs(cube, block.face, np.full_like(js, i1 - 1), js))
    _, bottom = project(dirs(cube, block.face, ii, np.full_like(ii, j0 + 1)))
    _, top = project(dirs(cube, block.face, ii, np.full_like(ii, j1 - 1)))
    lo = np.ceil(np.array([left.max(), bottom.max()]) / STEP - 0.5).astype(int)
    hi = np.floor(np.array([right.min(), top.min()]) / STEP - 0.5).astype(int)
    return lo, hi


def native_area_km2(block):
    def integral(i, j):
        x, y = np.tan(np.pi / 4 * (2 * np.array([i, j]) / N - 1))
        return np.arctan2(x * y, np.sqrt(1 + x * x + y * y))

    j, i = block.j * block.core, block.i * block.core
    c = block.core
    return float((integral(i+c, j+c) - integral(i+c, j) - integral(i, j+c) + integral(i, j))
                 * RADIUS**2 / 1e6)


def sample(values, i, j, categorical=False):
    """Register a layout in sample-centre coordinates, refusing extrapolation."""
    if not np.isfinite(i).all() or not np.isfinite(j).all():
        raise ValueError("Nonfinite sample coordinate")
    if i.min() < 0 or j.min() < 0 or i.max() >= values.shape[1] - 1 or j.max() >= values.shape[0] - 1:
        raise ValueError("Bilinear support leaves the supplied extent")
    if categorical:
        return values[np.floor(j + 0.5).astype(int), np.floor(i + 0.5).astype(int)]
    x, y = np.floor(i).astype(int), np.floor(j).astype(int)
    fx, fy = i - x, j - y
    lower = (1 - fx) * values[y, x] + fx * values[y, x+1]
    upper = (1 - fx) * values[y+1, x] + fx * values[y+1, x+1]
    return (1 - fy) * lower + fy * upper


def chart_grid(lo, hi):
    i, j = (np.arange(lower, upper + 1) for lower, upper in zip(lo, hi))
    return np.meshgrid((i + 0.5) * STEP, (j + 0.5) * STEP)


def native_grid(cube, block, crop_core=False):
    j0, i0 = block.origin
    offset = block.halo if crop_core else 0
    count = block.core if crop_core else block.size
    k = np.arange(offset, offset + count)
    i, j = np.meshgrid(i0 + k, j0 + k)
    return dirs(cube, block.face, i, j)


def to_chart(cube, block, field, east, north, categorical=False):
    if field.shape != (block.size, block.size) or not np.isfinite(field).all():
        raise ValueError(f"{block.id}: expected finite native field including halo")
    j0, i0 = block.origin
    i, j = indices(cube, block.face, unproject(east, north))
    return sample(field, i - i0, j - j0, categorical)


def to_native_core(cube, block, chart, lo):
    east, north = project(native_grid(cube, block, crop_core=True))
    return sample(chart, east / STEP - 0.5 - lo[0], north / STEP - 0.5 - lo[1])


def wind_to_chart(cube, block, wind_east, wind_north, east, north):
    """Interpolate ambient vectors, then resolve into the local chart-tangent frame."""
    q = native_grid(cube, block)
    e = np.stack([q[..., 2], np.zeros(q.shape[:2]), -q[..., 0]], axis=-1)
    e /= np.linalg.norm(e, axis=-1, keepdims=True)
    n = np.cross(q, e)
    vectors = wind_east[..., None] * e + wind_north[..., None] * n
    moved = np.stack([to_chart(cube, block, vectors[..., k], east, north) for k in range(3)], axis=-1)
    target = unproject(east, north)
    x = unproject(east + 0.5, north) - unproject(east - 0.5, north)
    x /= np.linalg.norm(x, axis=-1, keepdims=True)
    y = np.cross(target, x)
    return np.sum(moved * x, axis=-1), np.sum(moved * y, axis=-1)


def synthetic_control(cube, block):
    """Exercise geometric transport using a known asymmetric radial height field."""
    lo, hi = bounds(cube, block)
    east, north = chart_grid(lo, hi)
    native_e, native_n = project(native_grid(cube, block))
    height = 517.25 + 0.02 * native_e - 0.006 * native_n
    chart = to_chart(cube, block, height, east, north)
    expected = 517.25 + 0.02 * east - 0.006 * north
    core = np.s_[block.halo:block.halo+block.core, block.halo:block.halo+block.core]
    roundtrip = to_native_core(cube, block, chart, lo)
    chart_null_delta = chart - chart
    preserved = height[core] + to_native_core(cube, block, chart_null_delta, lo)
    flipped = to_chart(cube, block, height[::-1, :], east, north)
    windy_e, windy_n = wind_to_chart(cube, block, np.full_like(height, 7), np.full_like(height, -3), east, north)
    error = float(np.max(np.abs(roundtrip - height[core])))
    flip_error = float(np.max(np.abs(flipped - expected)))
    speed_error = float(np.max(np.abs(np.hypot(windy_e, windy_n) - np.hypot(7, 3))))
    categories = np.where(native_e <= -250, 0, 6).astype(np.uint8)
    observed = to_chart(cube, block, categories, east, north, categorical=True)
    if not np.array_equal(preserved, height[core]) or error > 0.02 or flip_error < 100 or speed_error > 0.001:
        raise ValueError("Synthetic datum, row, height or wind registration control failed")
    if not set(np.unique(observed)) <= {0, 6}:
        raise ValueError("Categorical interpolation produced an unknown ID")
    return {"id": block.id, "height_chart_abs_error_m": stats(np.abs(chart - expected)),
            "height_full_roundtrip_abs_error_m": stats(np.abs(roundtrip - height[core])),
            "zero_delta_exact_native_core": True, "flipped_row_max_error_m": flip_error,
            "wind_speed_max_error_ms": speed_error,
            "categorical_output_ids": np.unique(observed).tolist()}


def geometry(cube, block):
    j0, i0 = block.origin
    line = np.linspace(0, block.size - 1, 31)
    i, j = np.meshgrid(i0 + line, j0 + line)
    q = dirs(cube, block.face, i, j)
    a, b = dirs(cube, block.face, i - 0.5, j), dirs(cube, block.face, i + 0.5, j)
    c, d = dirs(cube, block.face, i, j - 0.5), dirs(cube, block.face, i, j + 0.5)
    u, v = b - a, d - c
    angle = np.degrees(np.arccos(np.clip(np.sum(u * v, axis=-1)
                      / (np.linalg.norm(u, axis=-1) * np.linalg.norm(v, axis=-1)), -1, 1)))
    lo, hi = bounds(cube, block)
    x, y = project(q)
    mapping_error = arc_m(unproject(x, y), q)
    gx, gy = np.meshgrid(*(np.linspace(lower, upper, 41) * STEP + STEP / 2
                           for lower, upper in zip(lo, hi)))
    ti, tj = indices(cube, block.face, unproject(gx, gy))
    clearance = min(ti.min()-i0, tj.min()-j0, i0+block.size-1-ti.max(), j0+block.size-1-tj.max())
    core = np.arange(block.core)
    ci, cj = np.meshgrid(block.i * block.core + core[[0, -1]], block.j * block.core + core)
    bi, bj = np.meshgrid(block.i * block.core + core, block.j * block.core + core[[0, -1]])
    cx, cy = project(dirs(cube, block.face, np.concatenate([ci.ravel(), bi.ravel()]),
                           np.concatenate([cj.ravel(), bj.ravel()])))
    core_support = min(cx.min()/STEP-0.5-lo[0], cy.min()/STEP-0.5-lo[1],
                       hi[0]-cx.max()/STEP+0.5, hi[1]-cy.max()/STEP+0.5)
    if clearance < 0 or core_support < 1:
        raise ValueError(f"{block.id}: insufficient interpolation support")
    return {"id": block.id, "C": block.core, "H": block.halo, "core_km2": native_area_km2(block),
            "native_origin_ji": block.origin, "native_shape_ji": [block.size] * 2,
            "chart_min_ij": lo.tolist(), "chart_max_inclusive_ij": hi.tolist(),
            "chart_shape_ji": (hi - lo + 1)[::-1].tolist(),
            "min_chart_native_support_cells_sampled_41x41": float(clearance),
            "min_chart_halo_beyond_native_core_cells": float(core_support),
            "native_i_m_sampled_31x31": stats(arc_m(a, b)),
            "native_j_m_sampled_31x31": stats(arc_m(c, d)),
            "native_angle_degrees_sampled_31x31": stats(angle),
            "analytic_roundtrip_m_sampled_31x31": stats(mapping_error),
            "chart_area_weight_m2_sampled_41x41": stats(datum_area(gx, gy))}


def crossing(cube, fixture):
    left, right = BLOCKS[:2]
    actual = (fixture["level"], fixture["face"], fixture["i"], fixture["j"],
              fixture["across"]["face"], fixture["across"]["i"], fixture["across"]["j"])
    if actual != (7, 0, N - 1, ROWS[0], 5, 0, ROWS[0]):
        raise ValueError(f"Unexpected frozen cubeEdges[0]: {actual}")
    records = []
    for row in ROWS:
        a, b = dirs(cube, left.face, N-1, row), dirs(cube, right.face, 0, row)
        p, q = dirs(cube, left.face, N-0.5, row), dirs(cube, right.face, -0.5, row)
        records.append({"row": row, "centre_distance_m": float(arc_m(a, b)),
                        "boundary_disagreement_m": float(arc_m(p, q)),
                        "boundary_lat_lon": [float(x) for x in cube.latlon_of_dirs(p)],
                        "right_centre_in_left_ij": [float(x) for x in indices(cube, 0, b)],
                        "left_centre_in_right_ij": [float(x) for x in indices(cube, 5, a)]})
    return records


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cube", required=True, type=Path, help="Trusted local producer cube.py")
    parser.add_argument("--cube-sha256", required=True, help="Expected producer cube.py digest")
    parser.add_argument("--fixtures", required=True, type=Path)
    parser.add_argument("--fixtures-sha256", required=True, help="Expected frozen fixture digest")
    args = parser.parse_args()
    cube_hash = sha256(args.cube)
    fixture_hash = sha256(args.fixtures)
    if cube_hash != args.cube_sha256 or fixture_hash != args.fixtures_sha256:
        parser.error("Producer cube.py or fixture digest mismatch")
    cube = cube_module(args.cube)
    fixtures = json.loads(args.fixtures.read_text(encoding="utf-8-sig"))
    result = {"cube_sha256": cube_hash, "fixture_sha256": fixture_hash,
              "N": N, "R_m": RADIUS, "projection": "AEQD", "centre_lat_lon_deg": [0, 45],
              "axis_order": ["east", "north"], "step_m": STEP, "cell_centres": "(k+0.5)*step",
              "blocks": [geometry(cube, block) for block in BLOCKS],
              "crossing": crossing(cube, fixtures["cubeEdges"][0]),
              "synthetic_controls": [synthetic_control(cube, block) for block in BLOCKS[:2]]}
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
