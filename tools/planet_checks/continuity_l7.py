"""Independent v003 fixture and L7 partition geometry audit."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np

from continuity_registration import FRAMES, direction_of, latlon
from continuity_pilot import frame, sample

RADIUS = 5232500
WIDTH = 32768
TILE = 256
FIXTURE_COUNTS = dict(coarsenClass=8, decodeClass=6, encodeClass=3, height=6, wind=6, albedo=7, flow=4, cubeEdges=24)
EDGES = {"s=+1 edge": (0, 1), "s=-1 edge": (0, -1), "t=+1 edge": (1, 1), "t=-1 edge": (1, -1)}


def face_directions(face, j, i):
    s = np.tan(np.pi / 4 * (2 * (np.asarray(i) + 0.5) / WIDTH - 1))
    t = np.tan(np.pi / 4 * (2 * (np.asarray(j) + 0.5) / WIDTH - 1))
    normal, east, north = FRAMES[face]
    vec = normal + s[..., None] * east + t[..., None] * north
    return vec / np.linalg.norm(vec, axis=-1, keepdims=True)


def fractional_indices(face, vector):
    normal, east, north = FRAMES[face]
    j = (np.arctan2(vector @ north, vector @ normal) * 4 / np.pi + 1) * WIDTH / 2 - 0.5
    i = (np.arctan2(vector @ east, vector @ normal) * 4 / np.pi + 1) * WIDTH / 2 - 0.5
    return j, i


def arc_m(a, b):
    return 2 * RADIUS * np.arcsin(np.linalg.norm(a - b, axis=-1) / 2)


def block_metrics(face, row, col, core, halo):
    j, i = np.ogrid[row - halo:row + core + halo, col - halo:col + core + halo]
    p = face_directions(face, j, i)
    dx = (face_directions(face, j, i + 0.5) - face_directions(face, j, i - 0.5)) * RADIUS
    dy = (face_directions(face, j + 0.5, i) - face_directions(face, j - 0.5, i)) * RADIUS
    lx = np.linalg.norm(dx, axis=-1)
    ly = np.linalg.norm(dy, axis=-1)
    area = np.einsum("...k,...k->...", np.cross(dx, dy), p)
    orth = np.einsum("...k,...k->...", dx, dy) / (lx * ly)
    corner = slice(halo, halo + core)
    return dict(face=face, row0=row, col0=col, core=core, halo=halo,
                xRangeM=[float(lx.min()), float(lx.max())], yRangeM=[float(ly.min()), float(ly.max())],
                cellAreaRangeM2=[float(area.min()), float(area.max())],
                coreAreaKm2=float(area[corner, corner].sum() / 1e6),
                maximumGridSkewDeg=float(np.degrees(np.arcsin(abs(orth).max()))),
                maxAxisRatio=float(np.maximum(lx / ly, ly / lx).max()))


def normalized(v):
    return v / np.linalg.norm(v)


def local_chart_basis(face, at):
    _, u, v = FRAMES[face]
    east = normalized(u - at * (at @ u))
    north = np.cross(at, east)
    if north @ v < 0:
        north *= -1
    return np.array([east, north])


def to_metric(vectors, basis):
    up, east, north = basis
    xy = vectors @ np.array([east, north]).T
    angle = np.arctan2(np.linalg.norm(xy, axis=-1), vectors @ up)
    return xy * (RADIUS / np.sinc(angle / np.pi))[..., None]


def from_metric(x, y, basis):
    up, east, north = basis
    angle = np.hypot(x, y) / RADIUS
    return (np.cos(angle)[..., None] * up +
            (x[..., None] * east + y[..., None] * north) * (np.sinc(angle / np.pi) / RADIUS)[..., None])


def core_geometry(face, row, col, core):
    j, i = np.ogrid[row:row + core, col:col + core]
    vec = face_directions(face, j, i)
    da = face_directions(face, j, i + 0.5) - face_directions(face, j, i - 0.5)
    db = face_directions(face, j + 0.5, i) - face_directions(face, j - 0.5, i)
    area = np.einsum("...k,...k->...", np.cross(da, db), vec) * RADIUS ** 2
    return vec, area


def test_wave(x, y):
    return 0.50 * np.sin(2 * np.pi * x / 8000) + 0.23 * np.cos(2 * np.pi * y / 9000)


def metric_preflight(core, halo, step):
    basis = frame(0.0, 45.0)
    row = WIDTH // 2
    ranges = [(0, WIDTH - core), (5, 0)]
    blocks = []
    for face, col in ranges:
        vec, area = core_geometry(face, row, col, core)
        xy = to_metric(vec, basis)
        blocks.append((vec, xy, area))
    extent = np.concatenate([xy.reshape(-1, 2) for _, xy, _ in blocks])
    low = np.floor(extent.min(axis=0) / step - 0.5).astype(int) - 3
    high = np.ceil(extent.max(axis=0) / step - 0.5).astype(int) + 3
    if np.prod(high - low + 1) > 10_000_000:
        raise ValueError("Unbounded metric test")
    grid_e, grid_n = np.meshgrid((np.arange(low[0], high[0] + 1) + 0.5) * step,
                                (np.arange(low[1], high[1] + 1) + 0.5) * step)
    grid_values = test_wave(grid_e, grid_n)
    grid_directions = from_metric(grid_e, grid_n, basis)
    # Native->chart computes an off-seam co-located query in the correct owner frame.
    # Ideal values come from a known metric-plane surface sampled on L7 centres.
    grid_reference = np.empty_like(grid_values)
    owner = np.argmax(grid_directions @ FRAMES[:, 0].T, axis=-1)
    unsupported = 0
    for face, col in ranges:
        target = owner == face
        j, i = fractional_indices(face, grid_directions[target])
        native_rows = np.arange(row - halo, row + core + halo)
        native_cols = np.arange(col - halo, col + core + halo)
        native_query = to_metric(face_directions(face, native_rows[:, None], native_cols[None, :]), basis)
        native_value = test_wave(native_query[..., 0], native_query[..., 1])
        jj, ii = j - native_rows[0], i - native_cols[0]
        supported = (jj >= 0) & (ii >= 0) & (jj < len(native_rows) - 1) & (ii < len(native_cols) - 1)
        unsupported += int((~supported).sum())
        if not supported.all():
            raise ValueError("Native->chart interpolation would cross the supplied halo")
        grid_reference[target] = sample(native_value, jj, ii)
    if np.any((owner != 0) & (owner != 5)):
        raise ValueError("Unexpected owner outside the two-block fixture")
    output = []
    for (face, col), (vec, xy, cell_area) in zip(ranges, blocks):
        east, north = np.moveaxis(xy, -1, 0)
        vi, vj = east / step - low[0] - 0.5, north / step - low[1] - 0.5
        if not ((vi >= 0).all() and (vj >= 0).all() and
                (vi < grid_values.shape[1] - 1).all() and (vj < grid_values.shape[0] - 1).all()):
            raise ValueError("Chart->native interpolation would cross the supplied solver grid")
        expected = test_wave(east, north)
        recovered = sample(grid_reference, vj, vi)
        direct = sample(grid_values, vj, vi)
        wrong = sample(grid_reference, vj, vi + 1)
        ds = arc_m(vec[:, 1:, :], vec[:, :-1, :])
        dn = arc_m(vec[1:, :, :], vec[:-1, :, :])
        gradient_i = (np.diff(recovered, axis=1) - np.diff(expected, axis=1)) / ds
        gradient_j = (np.diff(recovered, axis=0) - np.diff(expected, axis=0)) / dn
        area_factor = np.sinc(np.linalg.norm(xy, axis=-1) / (np.pi * RADIUS))
        output.append(dict(face=face, row0=row, col0=col,
                           directionRoundtripM=float(arc_m(vec, from_metric(east, north, basis)).max()),
                           chartAreaScaleMaximumErrorPpm=float((1 - area_factor.min()) * 1e6),
                           syntheticChartDirectMaxM=float(abs(direct - expected).max()),
                           syntheticHeightRoundtripMaxM=float(abs(recovered - expected).max()),
                           oneMetricColumnShiftMaxM=float(abs(wrong - expected).max()),
                           syntheticGradientErrorMaxMPerM=float(max(abs(gradient_i).max(), abs(gradient_j).max())),
                           syntheticVolumeErrorM3=float(np.sum((recovered - expected) * cell_area))))
    return dict(chart="AEQD about 0 N, 45 E with common metric centres (k+0.5)*step",
                metricSpacingM=step, metricGridShape=list(grid_values.shape),
                testWaveMetres=[8000, 9000], unsupported=unsupported, blocks=output,
                scope="analytic round trip and signed interpolation-volume residual; solver mass and halo support open")


def require_supported(j, i, rows, cols):
    return float(min(j.min(), i.min(), rows - 1 - j.max(), cols - 1 - i.max()))


def review_producer_geometry(path, fixture_sha, step):
    payload = path.read_bytes()
    spec = json.loads(payload)
    if (spec["fixture_sha256"] != fixture_sha or spec["N"] != WIDTH or spec["R_m"] != RADIUS or
            spec["projection"] != "AEQD" or spec["centre_lat_lon_deg"] != [0, 45] or
            spec["step_m"] != step or spec["axis_order"] != ["east", "north"] or
            spec["cell_centres"] != "(k+0.5)*step"):
        raise ValueError("Producer projection differs from the frozen preflight")
    wanted = {"f0_c64_127", "f5_c64_0", "f0_c16_31"}
    if {block["id"] for block in spec["blocks"]} != wanted or len(spec["blocks"]) != len(wanted):
        raise ValueError("Producer block list changed or contains duplicates")
    basis = frame(0.0, 45.0)
    reports = {}
    data = {}
    for block in spec["blocks"]:
        tag = block["id"]
        col_part, row_part, face_part = reversed(tag.split("_"))
        face, row, col = int(face_part[1:]), int(row_part[1:]) * block["C"], int(col_part) * block["C"]
        core, halo = (block[k] for k in ("C", "H"))
        if (core, halo) != ((1024, 128) if tag == "f0_c16_31" else (256, 64)):
            raise ValueError(f"Producer C/H differs at {tag}")
        r0, c0 = block["native_origin_ji"]
        rows, cols = block["native_shape_ji"]
        if ((r0, c0), (rows, cols)) != ((row - halo, col - halo), (core + 2 * halo,) * 2):
            raise ValueError(f"Producer halo/native indices differ at {tag}")
        imin, jmin = block["chart_min_ij"]
        imax, jmax = block["chart_max_inclusive_ij"]
        if (block["chart_shape_ji"] != [jmax - jmin + 1, imax - imin + 1] or
                (jmax - jmin + 1) * (imax - imin + 1) > 3_000_000):
            raise ValueError(f"Producer chart rectangle differs at {tag}")
        x, y = np.meshgrid((np.arange(imin, imax + 1) + 0.5) * step, (np.arange(jmin, jmax + 1) + 0.5) * step)
        vectors = from_metric(x, y, basis)
        j, i = fractional_indices(face, vectors)
        safe = require_supported(j - r0, i - c0, rows, cols)
        core_vec, area = core_geometry(face, row, col, core)
        ec, nc = np.moveaxis(to_metric(core_vec, basis), -1, 0)
        reverse = require_supported(nc / step - 0.5 - jmin, ec / step - 0.5 - imin, *x.shape)
        if min(safe, reverse) < 1:
            raise ValueError(f"Insufficient two-sided bilinear support at {tag}")
        native_j, native_i = np.ogrid[r0:r0 + rows, c0:c0 + cols]
        nx, ny = np.moveaxis(to_metric(face_directions(face, native_j, native_i), basis), -1, 0)
        values = sample(test_wave(nx, ny), j - r0, i - c0)
        reports[tag] = dict(chartNodes=x.size, coreNodes=core_vec.shape[0] * core_vec.shape[1],
                           minChartNodeToNativeHaloEdgeCells=safe, minNativeCoreToChartEdgeCells=reverse,
                           independentCoreAreaKm2=float(area.sum() / 1e6),
                           syntheticSingleResampleMaxM=float(abs(values - test_wave(x, y)).max()))
        if core == 256:
            data[face] = imin, imax, jmin, jmax, values
    a, b = data[0], data[5]
    imin, imax = max(a[0], b[0]), min(a[1], b[1])
    jmin, jmax = max(a[2], b[2]), min(a[3], b[3])
    if imin >= imax or jmin >= jmax:
        raise ValueError("Independent producer chart rectangles have no shared stencil")
    left, right = (v[4][jmin - v[2]:jmax - v[2] + 1, imin - v[0]:imax - v[0] + 1] for v in (a, b))
    delta = abs(left - right)
    j, i = np.unravel_index(delta.argmax(), delta.shape)
    lonlat = latlon(from_metric(np.array((imin + i + 0.5) * step),
                               np.array((jmin + j + 0.5) * step), basis))
    return dict(sha256=hashlib.sha256(payload).hexdigest(), allNodeSupport=reports,
                sharedChartShape=list(delta.shape), sharedChartNodes=delta.size,
                syntheticPreSolveDifferenceMaxM=float(delta.max()), worstSyntheticLatLonDeg=lonlat.tolist(),
                scope="Declared geometry and analytic source only; awaits real versioned inlet/cook and repeat")


def corner_fixture(signs, halo):
    vector = normalized(np.asarray(signs, dtype=float))
    faces = np.flatnonzero(np.isclose(FRAMES[:, 0] @ vector, 1 / np.sqrt(3)))
    records = []
    for face in faces:
        j, i = fractional_indices(face, vector)
        node_error = max(min(abs(j + 0.5), abs(j - WIDTH + 0.5)),
                         min(abs(i + 0.5), abs(i - WIDTH + 0.5)))
        offj = -halo if j < 0 else WIDTH - 1 + halo
        offi = -halo if i < 0 else WIDTH - 1 + halo
        offvec = face_directions(face, offj, offi)
        dominant = offvec @ FRAMES[:, 0].T
        owners = np.flatnonzero(np.isclose(dominant, dominant.max(), rtol=0, atol=1e-14))
        records.append(dict(face=int(face), nodeResidualCells=float(node_error),
                            doubleHaloDominantFaces=owners.tolist()))
    return dict(xyzSigns=list(signs), latLonDeg=latlon(vector).tolist(), frames=records)


def edge_remap(edge, halo):
    face, neighbour = edge["face"], edge["across"]["face"]
    side, sign = edge["edge"][0], 1 if "+" in edge["edge"] else -1
    outside = WIDTH - 1 + halo if sign > 0 else -halo
    cross = np.arange(WIDTH)
    j, i = (cross, outside) if side == "s" else (outside, cross)
    vectors = face_directions(face, j, i)
    nj, ni = fractional_indices(neighbour, vectors)
    fixed_is_row = float(np.ptp(nj)) < float(np.ptp(ni))
    transverse = ni if fixed_is_row else nj
    expected = cross if transverse[0] < transverse[-1] else WIDTH - 1 - cross
    nearest = face_directions(neighbour, np.rint(nj), np.rint(ni))
    index = int(np.argmax(abs(transverse - expected)))
    exact = face_directions(neighbour, nj, ni)
    lat, lon = latlon(vectors[index])
    owner = np.argmax(vectors @ FRAMES[:, 0].T, axis=-1)
    return dict(face=face, edge=edge["edge"], neighbour=neighbour, haloDepth=halo,
                transverseIndexDriftMax=float(abs(transverse - expected).max()),
                nearestCentreErrorMaxM=float(arc_m(nearest, vectors).max()),
                fractionalRemapErrorMaxM=float(arc_m(exact, vectors).max()),
                rowOrColumnSwapped=fixed_is_row == (side == "s"),
                offFaceCornerOwnerExceptions=int(np.count_nonzero(owner != neighbour)),
                worstLatLonDeg=[float(lat), float(lon)])


def encode(value, max_code):
    return int(np.clip(np.rint(value), 0, max_code))


def audit_fixtures(fixtures):
    c = fixtures["constants"]
    groups = {key: len(fixtures[key]) for key in FIXTURE_COUNTS}
    if groups != FIXTURE_COUNTS:
        raise ValueError("A frozen fixture group is incomplete or unexpectedly extended")
    keyed = {(row["face"], row["edge"]): row for row in fixtures["cubeEdges"]}
    if set(keyed) != {(face, label) for face in range(6) for label in EDGES}:
        raise ValueError("Missing or duplicated directed cube edge witness")
    for case in fixtures["coarsenClass"]:
        children = np.array(case["children"]).ravel()
        out = "fail publication"
        if np.all((1 <= children) & (children <= 7)):
            out = int(np.bincount(children).argmax())
        if out != case["coarse"]:
            raise ValueError(f"Wrong categorical coarsen: {case}")
    for case in fixtures["decodeClass"]:
        code = case["byte"]
        if (code - 1 if 1 <= code <= 7 else "reject") != case["id"]:
            raise ValueError(f"Wrong class decode: {case}")
    for case in fixtures["encodeClass"]:
        if case["id"] + 1 != case["byte"]:
            raise ValueError(f"Wrong class encode: {case}")
    for case in fixtures["height"]:
        raw = encode((case["m"] - c["HEIGHT_MIN_M"]) / c["HEIGHT_STEP_M"], 65535)
        if raw != case["u16"] or abs(c["HEIGHT_MIN_M"] + raw * c["HEIGHT_STEP_M"] - case["back"]) > 1e-8:
            raise ValueError(f"Wrong height: {case}")
    for case in fixtures["wind"]:
        raw = encode(case["ms"] / c["WIND_STEP_MS"] + 128, 255)
        if raw != case["byte"] or (raw - 128) * c["WIND_STEP_MS"] != case["back"]:
            raise ValueError(f"Wrong wind: {case}")
    for case in fixtures["albedo"]:
        linear = case["linear"]
        srgb = linear * 12.92 if linear <= 0.0031308 else 1.055 * linear ** (1 / 2.4) - 0.055
        raw = encode(srgb * 255, 255)
        srgb = raw / 255
        back = srgb / 12.92 if srgb <= 0.04045 else ((srgb + 0.055) / 1.055) ** 2.4
        if raw != case["byte"] or abs(back - case["back"]) > 0.00000051:
            raise ValueError(f"Wrong albedo: {case}")
    for case in fixtures["flow"]:
        raw = encode(np.log10(case["m2"]) / c["FLOW_LOG10_MAX"] * 255, 255)
        if raw != case["byte"]:
            raise ValueError(f"Wrong flow: {case}")
    for pair in fixtures["cubeEdges"]:
        face, j, i = (pair[k] for k in ("face", "j", "i"))
        along, sign = EDGES[pair["edge"]]
        at = (i, j)
        if pair["level"] != 7 or at[along] != (WIDTH - 1 if sign > 0 else 0):
            raise ValueError(f"Source does not lie on claimed L7 edge: {pair}")
        off = list(at)
        off[along] += sign
        across = pair["across"]
        vec = face_directions(face, off[1], off[0])
        owner = int(np.argmax(FRAMES[:, 0] @ vec))
        oj, oi = fractional_indices(owner, vec)
        reciprocal = [label for label, (axis, orientation) in EDGES.items()
                      if (across["i"], across["j"])[axis] == (WIDTH - 1 if orientation > 0 else 0)]
        if (owner != across["face"] or (round(float(oj)), round(float(oi))) != (across["j"], across["i"]) or
                len(reciprocal) != 1 or keyed[owner, reciprocal[0]]["across"]["face"] != face):
            raise ValueError(f"Wrong across-edge ownership or remapped L7 index: {pair}")
        gap = float(arc_m(face_directions(face, j, i), face_directions(owner, across["j"], across["i"])))
        if not 170 < gap < 260:
            raise ValueError(f"Adjacent native centre gap is outside the expected L7 spacing: {gap:.6f} m")
        for witness, tile in ((pair, pair["tile"]), (pair["across"], pair["tileAcross"])):
            face, j, i = (witness[k] for k in ("face", "j", "i"))
            if np.max(abs(latlon(face_directions(face, j, i)) - [witness["lat"], witness["lon"]])) > 0.00000051:
                raise ValueError(f"Wrong cube centre: {witness}")
            if tile != f"tiles/7/{face}/{j // TILE}_{i // TILE}.h.bin":
                raise ValueError(f"Wrong cube tile: {witness}")
    child = fixtures["children"]
    level, face, j, i = child["of"]
    if child["are"] != [[level + 1, face, 2 * j + dj, 2 * i + di] for dj in (0, 1) for di in (0, 1)]:
        raise ValueError("Wrong parent-child mapping")
    return groups


def witness(face, j, i, core):
    source = direction_of(face, j, i, 4096)
    row, col = fractional_indices(face, source)
    brackets = [(int(np.floor(row)) + dj, int(np.floor(col)) + di) for dj in (0, 1) for di in (0, 1)]
    jr, ir = min(brackets, key=lambda cell: float(arc_m(source, face_directions(face, *cell))))
    p = face_directions(face, jr, ir)
    return dict(v002FaceJI=[face, j, i], sourceLatLonDeg=latlon(source).tolist(),
                l7FractionalJI=[float(row), float(col)], nearestL7FaceJI=[face, jr, ir],
                bracketingL7JI=brackets,
                nearestL7LatLonDeg=latlon(p).tolist(), centreOffsetM=float(arc_m(source, p)),
                tile=f"tiles/7/{face}/{jr // TILE}_{ir // TILE}.h.bin",
                proposedBlock=f"f{face}_c{jr // core}_{ir // core}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("fixture", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--core", type=int, default=1024)
    parser.add_argument("--halo", type=int, default=128)
    parser.add_argument("--metric-step", type=float, default=175.0)
    parser.add_argument("--producer-preflight", type=Path)
    args = parser.parse_args()
    if args.core not in (256, 512, 1024) or not 0 < args.halo <= args.core // 2 or not 100 <= args.metric_step <= 176:
        parser.error("Use core 256, 512 or 1024, a positive halo at most C/2, and metric spacing 100–176 m")
    if args.output.suffix.lower() != ".json" or args.output.exists():
        parser.error("Use a new .json output file")
    data = args.fixture.read_bytes()
    fixtures = json.loads(data)
    groups = audit_fixtures(fixtures)
    core, halo = args.core, args.halo
    witnesses = {key: witness(face, j, i, core) for key, (face, j, i) in {
        "face0_gravel": (0, 3712, 4095), "face5_gravel": (5, 3712, 0),
        "remote_sand": (5, 1824, 480), "old_rock": (5, 1824, 512), "salt_candidate": (5, 256, 2656)}.items()}
    blocks = {}
    for row in witnesses.values():
        face, j, i = row["nearestL7FaceJI"]
        tag = row["proposedBlock"]
        if tag not in blocks:
            blocks[tag] = block_metrics(face, (j // core) * core, (i // core) * core, core, halo)
    blocks["corner_control"] = block_metrics(0, WIDTH - core, WIDTH - core, core, halo)
    for face, col in ((0, WIDTH - core), (5, 0)):
        blocks[f"f{face}_c{WIDTH // 2 // core}_{col // core}"] = block_metrics(face, WIDTH // 2, col, core, halo)
    seam_centres = []
    for row in (16384, 16512):
        left, right = face_directions(0, row, WIDTH - 1), face_directions(5, row, 0)
        outside = face_directions(0, row, WIDTH)
        dst_j, dst_i = fractional_indices(5, outside)
        seam_centres.append(dict(row=row, face0LatLonDeg=latlon(left).tolist(),
                               face5LatLonDeg=latlon(right).tolist(), centreSeparationM=float(arc_m(left, right)),
                               firstFace0HaloToFace5FractionalJI=[float(dst_j), float(dst_i)],
                               firstFace0HaloTransverseDriftCells=float(dst_j - row)))
    where = face_directions(0, WIDTH - 1 + halo, WIDTH - 1 + halo)
    owner_scores = where @ FRAMES[:, 0].T
    corner_faces = np.flatnonzero(np.isclose(owner_scores, owner_scores.max(), rtol=0, atol=1e-14))
    at = normalized(np.array([1.0, 1.0, -1.0]))
    basis_a, basis_b = local_chart_basis(0, at), local_chart_basis(5, at)
    motion = np.array([4.0, -2.0])
    vector = motion @ basis_a
    projected = basis_b @ vector
    report = dict(fixtureSHA256=hashlib.sha256(data).hexdigest(), fixtures=groups, childrenFixtures=1,
                  witnesses=witnesses, blocks=blocks,
                  seamWitnesses=seam_centres, metricPreflight=metric_preflight(core, halo, args.metric_step),
                  edgeRemaps=[edge_remap(pair, halo) for pair in fixtures["cubeEdges"]],
                  cornerRemaps=[corner_fixture((x, y, z), halo) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)],
                  cornerControl=dict(latLonDeg=latlon(where).tolist(), dominantFaces=corner_faces.tolist(),
                      windMotionChart0Mps=motion.tolist(), sameMotionChart5Mps=projected.tolist(),
                      unrotatedWorldErrorMps=float(np.linalg.norm(vector - motion @ basis_b)),
                      rotatedWorldErrorMps=float(np.linalg.norm(vector - projected @ basis_b))),
                  scope="Analytic preflight and codec fixtures. Awaits versioned solver and post-solve inputs.")
    if args.producer_preflight:
        report["producerGeometry"] = review_producer_geometry(args.producer_preflight, report["fixtureSHA256"],
                                                             args.metric_step)
    with args.output.open("x", encoding="utf-8") as stream:
        stream.write(json.dumps(report, indent=2, allow_nan=False) + "\n")


if __name__ == "__main__":
    main()
