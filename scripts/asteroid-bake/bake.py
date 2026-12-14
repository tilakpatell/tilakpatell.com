#!/usr/bin/env python3
"""The worker of scripts/asteroid-bake.mjs: the data half of the rock baker.

It never draws and never calls a service. The driver runs it from a private
venv, one step at a time:

  source   a SPICE DSK shape kernel -> one normalised triangle mesh
  unwrap   the source cut to N triangles (quadric error) and unwrapped (xatlas)
  bake     one level's normal, occlusion and height maps, by rays to the source
  check    one level's numbers (is it closed, how much volume it kept), by hand

A level lives in its own folder as raw little-endian buffers (positions.f32,
uvs.f32, indices.u32, and after its bake normals.f32, tangents.f32) beside
mesh.json, so the Node half reads it with a typed array and no parser.

Everything is on the processor: the rays are Embree's (embreex), the cut is
fast-simplification's, the unwrap is xatlas's. No GPU, no Blender.
"""

import argparse
import hashlib
import json
import multiprocessing as mp
import os
import sys
import time

import numpy as np

# how far a texel looks for the source, in mean radii: the 250-triangle level
# sits several per cent off the measured surface, and a quarter of a radius
# is past any of that yet short of the far side of the body
REACH = 0.25
# a ray leaves its surface by this much (mean radii) so it does not meet the
# triangle it starts on: 2.5 cm on Bennu, a small part of a 0.9 m plate
EPSILON = 1e-4
# samples a task: at 128 rays each about eight million occlusion rays, some
# 300 MB of arrays, in each of the pool's processes
CHUNK = 65536


def log(*parts):
    print(*parts, file=sys.stderr, flush=True)


def write_json(path, value):
    with open(path, 'w', encoding='utf-8') as out:
        json.dump(value, out, indent=2, sort_keys=True)
        out.write('\n')


def read_json(path):
    with open(path, encoding='utf-8') as source:
        return json.load(source)


def unit(vectors):
    length = np.linalg.norm(vectors, axis=-1, keepdims=True)
    return vectors / np.where(length > 0, length, 1)


# --- source -----------------------------------------------------------------


def read_dsk(path):
    """Every vertex (km) and plate (0-based) of the DSK's first segment."""
    import spiceypy as spice

    handle = spice.dasopr(path)
    try:
        dla = spice.dlabfs(handle)
        descriptor = spice.dskgd(handle, dla)
        vertex_count, plate_count = spice.dskz02(handle, dla)
        vertices = np.empty((vertex_count, 3), np.float64)
        plates = np.empty((plate_count, 3), np.int64)
        # read in runs: one call for three million plates is one very large
        # buffer inside the wrapper
        run = 200000
        for start in range(0, vertex_count, run):
            count = min(run, vertex_count - start)
            vertices[start:start + count] = spice.dskv02(handle, dla, start + 1, count)
        for start in range(0, plate_count, run):
            count = min(run, plate_count - start)
            plates[start:start + count] = spice.dskp02(handle, dla, start + 1, count)
    finally:
        spice.dascls(handle)
    # a DSK counts its vertices from one
    return vertices, plates - 1, {'surface': int(descriptor.surfce), 'centre': int(descriptor.center), 'frame': int(descriptor.frmcde)}


def solid_properties(vertices, faces):
    """Signed volume, centroid of the volume and inertia about it, from the
    tetrahedra each face makes with the origin."""
    a, b, c = vertices[faces[:, 0]], vertices[faces[:, 1]], vertices[faces[:, 2]]
    six = np.einsum('ij,ij->i', a, np.cross(b, c))
    volume = six.sum() / 6
    centroid = ((a + b + c) * six[:, None]).sum(0) / (24 * volume)
    # the covariance of the solid, then its inertia: the second moments of a
    # tetrahedron with one corner at the origin
    total = a + b + c
    second = (np.einsum('n,ni,nj->ij', six, a, a) + np.einsum('n,ni,nj->ij', six, b, b) + np.einsum('n,ni,nj->ij', six, c, c) + np.einsum('n,ni,nj->ij', six, total, total)) / 120
    covariance = second / volume - np.outer(centroid, centroid)
    return volume, centroid, covariance


def cmd_source(args):
    started = time.time()
    vertices, faces, descriptor = read_dsk(args.dsk)
    volume, centroid, _ = solid_properties(vertices, faces)
    flipped = bool(volume < 0)
    if flipped:
        # plates wound inwards would turn every normal and every ray round
        faces = faces[:, ::-1].copy()
        volume = -volume
    mean_radius_km = (3 * volume / (4 * np.pi)) ** (1 / 3)
    # centre on the centroid of the volume and make the sphere of equal
    # volume the unit sphere; then the body's z (the spin pole) becomes
    # glTF's y: (x, y, z) -> (x, z, -y), a turn, so winding holds
    scaled = (vertices - centroid) / mean_radius_km
    positions = np.stack([scaled[:, 0], scaled[:, 2], -scaled[:, 1]], axis=1)
    _, _, covariance = solid_properties(positions, faces)
    # the principal axes of the solid, longest first, and its length along each
    values, vectors = np.linalg.eigh(covariance)
    order = np.argsort(values)[::-1]
    axes = vectors[:, order].T
    along = positions @ axes.T
    principal = (along.max(0) - along.min(0)).tolist()
    extent = (positions.max(0) - positions.min(0)).tolist()
    radii = np.linalg.norm(positions, axis=1)
    edges = np.concatenate([positions[faces[:, 0]] - positions[faces[:, 1]], positions[faces[:, 1]] - positions[faces[:, 2]], positions[faces[:, 2]] - positions[faces[:, 0]]])
    os.makedirs(args.work, exist_ok=True)
    np.savez(os.path.join(args.work, 'source.npz'), positions=positions, faces=faces.astype(np.int32))
    with open(args.dsk, 'rb') as source:
        digest = hashlib.sha256(source.read()).hexdigest()
    metres = mean_radius_km * 1000
    write_json(os.path.join(args.work, 'source.json'), {
        'file': os.path.basename(args.dsk),
        'bytes': os.path.getsize(args.dsk),
        'sha256': digest,
        'plates': int(len(faces)),
        'vertices': int(len(vertices)),
        'units': 'km',
        'dsk': descriptor,
        'windingFlipped': flipped,
        'volumeKm3': float(volume),
        'centroidKm': centroid.tolist(),
        'meanRadiusM': float(metres),
        'meanPlateEdgeM': float(np.linalg.norm(edges, axis=1).mean() * metres),
        'boundingRadius': float(radii.max()),
        'minRadius': float(radii.min()),
        'extent': extent,
        'principalAxes': principal,
        'principalAxesM': [length * metres for length in principal],
        'principalDirections': axes.tolist(),
    })
    log(f'source: {len(faces)} plates, {len(vertices)} vertices, mean radius {metres:.2f} m, {time.time() - started:.1f} s')


def load_source(work):
    data = np.load(os.path.join(work, 'source.npz'))
    return data['positions'], data['faces']


# --- unwrap -----------------------------------------------------------------


def relaxed(positions, faces, reach):
    """The mesh with its relief ironed out over about `reach` (mean radii):
    each vertex moved halfway to the mean of its neighbours, as many times as
    the mesh's own edge length asks for that reach."""
    from scipy import sparse

    if reach <= 0:
        return positions
    faces = faces.astype(np.int64)
    count = len(positions)
    row = np.concatenate([faces[:, 0], faces[:, 1], faces[:, 2], faces[:, 1], faces[:, 2], faces[:, 0]])
    column = np.concatenate([faces[:, 1], faces[:, 2], faces[:, 0], faces[:, 0], faces[:, 1], faces[:, 2]])
    near = sparse.coo_matrix((np.ones(len(row)), (row, column)), shape=(count, count)).tocsr()
    near.data[:] = 1
    degree = np.asarray(near.sum(1)).ravel()
    mean = sparse.diags(1 / np.maximum(degree, 1)) @ near
    edge = np.linalg.norm(positions[faces[:, 0]] - positions[faces[:, 1]], axis=1).mean()
    moved = positions.astype(np.float64)
    for _ in range(int(np.ceil(4 * (reach / edge) ** 2))):
        moved = 0.5 * moved + 0.5 * (mean @ moved)
    return np.ascontiguousarray(moved, np.float32)


def without_flaps(positions, faces):
    """A cut can leave two triangles on the same three vertices, back to
    back: a fin with no inside, which shades black on one side and gives its
    corners no normal. Both go, and any vertex only they used."""
    key = np.sort(faces, axis=1)
    _, first, uses = np.unique(key, axis=0, return_index=True, return_counts=True)
    keep = np.zeros(len(faces), bool)
    keep[first[uses == 1]] = True
    keep &= (key[:, 0] != key[:, 1]) & (key[:, 1] != key[:, 2])
    faces = faces[keep]
    used, faces = np.unique(faces, return_inverse=True)
    return positions[used], faces.reshape(-1, 3)


def cmd_unwrap(args):
    import fast_simplification
    import xatlas

    started = time.time()
    positions, faces = load_source(args.work)
    if args.triangles < len(faces):
        positions, faces = fast_simplification.simplify(positions, faces, target_count=args.triangles, agg=args.aggression)
        positions, faces = without_flaps(positions, faces)
        # the cut leaves the body where it was only roughly: nothing below
        # re-centres it, so every level stays on the source's own centre
    positions = np.ascontiguousarray(positions, np.float32)
    faces = np.ascontiguousarray(faces, np.uint32)
    cut = time.time()

    atlas = xatlas.Atlas()
    # the charts are cut on a smoothed copy with the same triangles. Cut on
    # the rubble itself, a 30,000-triangle Bennu falls into some 900 charts,
    # one a boulder, and no cheaper level can keep that many seams; smoothed
    # by 3 % of the radius it is about 36, and the UVs fit the real mesh
    # because the triangles are the same ones.
    atlas.add_mesh(relaxed(positions, faces, args.smooth), faces)
    charts = xatlas.ChartOptions()
    # few, large charts: a rock has no hard edge to cut along. A chart that
    # grows past a bend costs some stretch, which a normal map on rubble
    # does not show.
    charts.max_cost = args.chart_cost
    # (one pass: more of them took a minute a level and moved no seam that matters)
    charts.max_iterations = 1
    pack = xatlas.PackOptions()
    pack.resolution = args.size
    # the gutter is set at this level's size and must still be a texel wide
    # at the smallest map that shares the layout
    pack.padding = args.padding
    pack.bilinear = True
    pack.blockAlign = False
    pack.bruteForce = False
    pack.rotate_charts = True
    atlas.generate(charts, pack)
    mapping, indices, uvs = atlas[0]
    folder = os.path.join(args.work, f'L{args.triangles}')
    os.makedirs(folder, exist_ok=True)
    positions[mapping].astype('<f4').tofile(os.path.join(folder, 'positions.f32'))
    uvs.astype('<f4').tofile(os.path.join(folder, 'uvs.f32'))
    indices.astype('<u4').tofile(os.path.join(folder, 'indices.u32'))
    write_json(os.path.join(folder, 'mesh.json'), {
        'vertices': int(len(mapping)),
        'triangles': int(len(indices)),
        'charts': int(atlas.chart_count),
        'atlas': [int(atlas.width), int(atlas.height)],
        'utilisation': float(atlas.utilization),
        'unwrap': 'own',
        'size': args.size,
    })
    log(f'unwrap {args.triangles}: {len(indices)} triangles, {len(mapping)} vertices, {atlas.chart_count} charts, atlas {atlas.width}x{atlas.height}, cut {cut - started:.1f} s, unwrap {time.time() - cut:.1f} s')


# --- a level's frame ----------------------------------------------------------


def load_level(folder):
    positions = np.fromfile(os.path.join(folder, 'positions.f32'), '<f4').reshape(-1, 3)
    uvs = np.fromfile(os.path.join(folder, 'uvs.f32'), '<f4').reshape(-1, 2)
    indices = np.fromfile(os.path.join(folder, 'indices.u32'), '<u4').reshape(-1, 3).astype(np.int64)
    return positions, uvs, indices


def accumulate(count, index, values):
    """Sum values[i] into row index[i]: bincount, far quicker than add.at."""
    return np.stack([np.bincount(index, values[:, axis], count) for axis in range(values.shape[1])], axis=1)


def smooth_normals(positions, indices, weld=True):
    """Area-weighted normals. Vertices the unwrap split along a seam share one
    position and must share one normal, or the seam shows as a crease."""
    if weld:
        _, group = np.unique(positions, axis=0, return_inverse=True)
        group = group.reshape(-1)
    else:
        group = np.arange(len(positions))
    a, b, c = positions[indices[:, 0]].astype(np.float64), positions[indices[:, 1]].astype(np.float64), positions[indices[:, 2]].astype(np.float64)
    face = np.cross(b - a, c - a)
    total = np.zeros((group.max() + 1, 3))
    for corner in range(3):
        total += accumulate(len(total), group[indices[:, corner]], face)
    return unit(total)[group], face


def vertex_tangents(positions, uvs, indices, normals):
    """A tangent and its sign for each vertex, as glTF reads them: the tangent
    runs with u, and cross(normal, tangent) * sign runs up the picture, which
    is against glTF's v. The baker and the renderer both use exactly these, so
    no rule of tangent generation has to be matched, only this file."""
    a, b, c = positions[indices[:, 0]].astype(np.float64), positions[indices[:, 1]].astype(np.float64), positions[indices[:, 2]].astype(np.float64)
    ua, ub, uc = uvs[indices[:, 0]].astype(np.float64), uvs[indices[:, 1]].astype(np.float64), uvs[indices[:, 2]].astype(np.float64)
    e1, e2 = b - a, c - a
    d1, d2 = ub - ua, uc - ua
    det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]
    safe = np.where(np.abs(det) > 1e-20, det, 1)
    along_u = (e1 * d2[:, 1:2] - e2 * d1[:, 1:2]) / safe[:, None]
    along_v = (e2 * d1[:, 0:1] - e1 * d2[:, 0:1]) / safe[:, None]
    # each face speaks with its area, not with how its texels are stretched
    area = np.linalg.norm(np.cross(e1, e2), axis=1, keepdims=True) * (np.abs(det) > 1e-20)[:, None]
    along_u = unit(along_u) * area
    up = -unit(along_v) * area
    tangent = np.zeros((len(positions), 3))
    bitangent = np.zeros((len(positions), 3))
    for corner in range(3):
        tangent += accumulate(len(positions), indices[:, corner], along_u)
        bitangent += accumulate(len(positions), indices[:, corner], up)
    tangent -= normals * np.einsum('ij,ij->i', normals, tangent)[:, None]
    # a vertex with no usable face gets any direction across its normal
    lost = np.linalg.norm(tangent, axis=1) < 1e-12
    if lost.any():
        axis = np.where(np.abs(normals[lost, 0:1]) < 0.9, [[1.0, 0, 0]], [[0, 1.0, 0]])
        tangent[lost] = np.cross(normals[lost], axis)
    tangent = unit(tangent)
    sign = np.where(np.einsum('ij,ij->i', np.cross(normals, tangent), bitangent) < 0, -1.0, 1.0)
    return np.concatenate([tangent, sign[:, None]], axis=1)


# --- the rays -----------------------------------------------------------------

# Set in the parent before the pool forks, so each task reads them for nothing.
# Embree itself is only ever opened inside a task: a scene made before a fork
# would take its threads with it.
SHARED = {}
SCENES = {}


def scene_of(name, positions, faces):
    from embreex import rtcore_scene
    from embreex.mesh_construction import TriangleMesh

    if name not in SCENES:
        scene = rtcore_scene.EmbreeScene()
        TriangleMesh(scene, np.ascontiguousarray(positions, np.float32), np.ascontiguousarray(faces, np.int32))
        SCENES[name] = scene
    return SCENES[name]


def task_raster(band):
    """Which triangle lies under each texel centre of some rows, and where in
    it: a ray straight down on to the level drawn flat in its own UVs."""
    first, last = band
    size = SHARED['size']
    flat = np.zeros((len(SHARED['uvs']), 3), np.float32)
    flat[:, :2] = SHARED['uvs'] * size
    scene = scene_of('uv', flat, SHARED['indices'])
    columns, rows = np.meshgrid(np.arange(size, dtype=np.float32) + 0.5, np.arange(first, last, dtype=np.float32) + 0.5)
    origins = np.stack([columns.ravel(), rows.ravel(), np.ones(columns.size, np.float32)], axis=1)
    down = np.zeros_like(origins)
    down[:, 2] = -1
    hit = scene.run(origins, down, output=True)
    return hit['primID'].astype(np.int32), hit['u'].astype(np.float32), hit['v'].astype(np.float32)


def first_hit(scene, origins, directions):
    reach = np.full(len(origins), REACH, np.float32)
    hit = scene.run(np.ascontiguousarray(origins, np.float32), np.ascontiguousarray(directions, np.float32), dists=reach, output=True)
    return hit['primID'], hit['tfar'], hit['u'], hit['v']


def task_bake(chunk):
    """For a run of texels on the level's surface: the source's normal and its
    signed distance along the level's normal, and how much sky the source
    point sees."""
    points, normals = chunk
    source_positions, source_faces = SHARED['source_positions'], SHARED['source_faces']
    source_normals, face_normals = SHARED['source_normals'], SHARED['face_normals']
    scene = scene_of('source', source_positions, source_faces)
    count = len(points)

    # out along the normal and back along it; the source is whichever it
    # meets first that faces the same way. One that faces away is the back of
    # a boulder or the far side of the body, not the surface under the texel.
    candidates = []
    for sign in (1.0, -1.0):
        prim, distance, u, v = first_hit(scene, points, normals * sign)
        found = prim >= 0
        facing = np.zeros(count, bool)
        facing[found] = np.einsum('ij,ij->i', face_normals[prim[found]], normals[found]) > 0
        candidates.append((prim, np.where(found, distance, np.inf), u, v, facing, sign))
    # (a hit that faces the level's way wins over any that does not)
    rank = [np.where(facing, distance, distance + 4 * REACH) for (_, distance, _, _, facing, _) in candidates]
    use_back = rank[1] < rank[0]
    prim = np.where(use_back, candidates[1][0], candidates[0][0])
    distance = np.where(use_back, candidates[1][1], candidates[0][1])
    u = np.where(use_back, candidates[1][2], candidates[0][2])
    v = np.where(use_back, candidates[1][3], candidates[0][3])
    found = np.isfinite(distance)
    height = np.where(found, np.where(use_back, -distance, distance), 0).astype(np.float32)

    seen = np.where(found, prim, 0)
    corners = source_faces[seen]
    w = (1 - u - v)[:, None]
    normal = unit(source_normals[corners[:, 0]] * w + source_normals[corners[:, 1]] * u[:, None] + source_normals[corners[:, 2]] * v[:, None])
    normal = np.where(found[:, None], normal, normals).astype(np.float32)
    where = points + normals * height[:, None]
    flat = np.where(found[:, None], face_normals[seen], normals)

    # occlusion: one fixed set of directions for every texel, each counted by
    # its cosine. A set turned or jittered per texel leaves grain that a lossy
    # picture then spends its bytes on; a fixed one leaves none.
    sky = SHARED['sky']
    cosine = normal @ sky.T
    texel, ray = np.nonzero(cosine > 0.02)
    origins = (where + flat * EPSILON)[texel]
    blocked = scene.run(np.ascontiguousarray(origins, np.float32), np.ascontiguousarray(sky[ray], np.float32), query='OCCLUDED') == 0
    weight = cosine[texel, ray]
    total = np.bincount(texel, weight, count)
    shut = np.bincount(texel, weight * blocked, count)
    open_share = 1 - shut / np.where(total > 0, total, 1)
    return normal, height, found, open_share.astype(np.float32)


def sphere_directions(count):
    """Evenly spread directions over the whole sphere (a Fibonacci spiral)."""
    step = np.arange(count) + 0.5
    y = 1 - 2 * step / count
    radius = np.sqrt(1 - y * y)
    angle = step * np.pi * (3 - np.sqrt(5))
    return np.stack([radius * np.cos(angle), y, radius * np.sin(angle)], axis=1).astype(np.float32)


def fill_empty(image, covered, reach, rest):
    """A texel no triangle covers takes its nearest covered one if that is
    within `reach`, so a filter or a smaller mip at a chart's edge reads the
    chart and not a void. Past that it is `rest`, one flat value: nothing
    samples it, and a flat field costs a lossy picture nothing."""
    from scipy import ndimage

    distance, nearest = ndimage.distance_transform_edt(~covered, return_indices=True)
    filled = image[nearest[0], nearest[1]]
    filled[distance > reach] = rest
    return filled


def cmd_bake(args):
    from PIL import Image

    started = time.time()
    size = args.size
    # the level is sampled on a finer grid and each texel is the mean of its
    # samples: one ray a texel on a map coarser than the source's plates
    # picks one plate of several and the map crawls
    fine = args.supersample
    grid = size * fine
    positions, uvs, indices = load_level(args.level)
    normals, _ = smooth_normals(positions, indices)
    tangents = vertex_tangents(positions, uvs, indices, normals)
    normals.astype('<f4').tofile(os.path.join(args.level, 'normals.f32'))
    tangents.astype('<f4').tofile(os.path.join(args.level, 'tangents.f32'))
    # from here the frame is the one the GLB will carry: 32-bit, as written
    normals = normals.astype(np.float32).astype(np.float64)
    tangents = tangents.astype(np.float32).astype(np.float64)

    source_positions, source_faces = load_source(args.work)
    source_normals, face_normals = smooth_normals(source_positions, source_faces, weld=False)
    SHARED.update(
        size=grid, uvs=uvs, indices=indices,
        source_positions=source_positions.astype(np.float32), source_faces=source_faces.astype(np.int32),
        source_normals=source_normals.astype(np.float32), face_normals=unit(face_normals).astype(np.float32),
        sky=sphere_directions(args.ao_samples * 2),
    )

    with mp.get_context('fork').Pool(args.procs) as pool:
        rows = max(16, grid // 16)
        bands = [(first, min(grid, first + rows)) for first in range(0, grid, rows)]
        parts = pool.map(task_raster, bands)
        prim = np.concatenate([part[0] for part in parts])
        bu = np.concatenate([part[1] for part in parts])
        bv = np.concatenate([part[2] for part in parts])
        samples = np.nonzero(prim >= 0)[0]
        corners = indices[prim[samples]]
        weights = np.stack([1 - bu[samples] - bv[samples], bu[samples], bv[samples]], axis=1).astype(np.float64)
        del prim, bu, bv, parts

        def blend(values):
            return values[corners[:, 0]] * weights[:, 0:1] + values[corners[:, 1]] * weights[:, 1:2] + values[corners[:, 2]] * weights[:, 2:3]

        points = blend(positions.astype(np.float64)).astype(np.float32)
        # the renderer's frame at the sample: each of the three is blended
        # across the triangle and then made unit, the bitangent from each
        # vertex's own cross product (three.js's normal map chunk)
        normal = unit(blend(normals))
        tangent = unit(blend(tangents[:, :3]))
        bitangent = unit(blend(np.cross(normals, tangents[:, :3]) * tangents[:, 3:4]))
        rastered = time.time()

        runs = [(points[first:first + CHUNK], normal[first:first + CHUNK].astype(np.float32)) for first in range(0, len(samples), CHUNK)]
        results = pool.map(task_bake, runs, chunksize=1)
    seen_normal = np.concatenate([result[0] for result in results]).astype(np.float64)
    height = np.concatenate([result[1] for result in results])
    found = np.concatenate([result[2] for result in results])
    occlusion = np.concatenate([result[3] for result in results])
    del results, runs, points

    # the map's value m is the one the renderer turns back into the source's
    # normal: normalise(tangent * m.x + bitangent * m.y + normal * m.z). The
    # three are not quite square to one another once blended, so solve for m
    # rather than take three dot products.
    det = np.einsum('ij,ij->i', tangent, np.cross(bitangent, normal))
    det = np.where(np.abs(det) > 1e-9, det, 1)
    mapped = np.stack([
        np.einsum('ij,ij->i', seen_normal, np.cross(bitangent, normal)),
        np.einsum('ij,ij->i', seen_normal, np.cross(normal, tangent)),
        np.einsum('ij,ij->i', seen_normal, np.cross(tangent, bitangent)),
    ], axis=1) / det[:, None]
    mapped = unit(mapped)
    del tangent, bitangent, normal, seen_normal

    # each texel: the mean of the samples that landed on the level inside it
    texel_of = (samples // grid // fine) * size + (samples % grid) // fine
    landed = np.bincount(texel_of, minlength=size * size)
    texels = np.nonzero(landed)[0]

    def mean(values):
        return np.bincount(texel_of, values, size * size)[texels] / landed[texels]

    mapped = unit(np.stack([mean(mapped[:, axis]) for axis in range(3)], axis=1))
    # (samples so tilted that they cancel leave no direction: straight out)
    mapped[np.linalg.norm(mapped, axis=1) < 0.5] = [0, 0, 1]
    height = mean(height)
    occlusion = mean(occlusion)
    missed = int((~found).sum())
    del texel_of, samples

    # height in a byte: the range the texels really span, a hair trimmed at
    # each end so one stray ray does not flatten the rest
    low, high = np.percentile(height, [0.02, 99.98])
    if high - low < 1e-9:
        high = low + 1e-9
    scale, offset = float(high - low), float(low)

    covered = np.zeros(size * size, bool)
    covered[texels] = True
    covered = covered.reshape(size, size)
    # far enough for the five smaller mips to stay on the chart
    reach = max(4, size // 128)

    def picture(values, channels, rest):
        image = np.zeros((size * size, channels), np.uint8)
        image[texels] = values
        return fill_empty(image.reshape(size, size, channels), covered, reach, rest)

    normal_bytes = np.clip(np.rint((mapped * 0.5 + 0.5) * 255), 0, 255).astype(np.uint8)
    occlusion_bytes = np.clip(np.rint(occlusion * 255), 0, 255).astype(np.uint8)
    # glTF's packing: occlusion in red, roughness (all of it) in green,
    # metal (none) in blue
    packed = np.stack([occlusion_bytes, np.full_like(occlusion_bytes, 255), np.zeros_like(occlusion_bytes)], axis=1)
    height_bytes = np.clip(np.rint((height - offset) / scale * 255), 0, 255).astype(np.uint8)
    # what no chart reaches: a normal straight out, the map's own mean
    # occlusion, the height of the level's own surface
    level_height = int(np.clip(np.rint(-offset / scale * 255), 0, 255))
    # (a fixed, light compression: the PNGs are only the hand-over to the Node half)
    Image.fromarray(picture(normal_bytes, 3, [128, 128, 255]), 'RGB').save(os.path.join(args.level, 'normal.png'), compress_level=1)
    Image.fromarray(picture(packed, 3, [int(round(occlusion_bytes.mean())), 255, 0]), 'RGB').save(os.path.join(args.level, 'orm.png'), compress_level=1)
    Image.fromarray(picture(height_bytes[:, None], 1, level_height)[:, :, 0], 'L').save(os.path.join(args.level, 'height.png'), compress_level=1)

    write_json(os.path.join(args.level, 'bake.json'), {
        'size': size,
        'supersample': fine,
        'texels': int(len(texels)),
        'coverage': float(len(texels) / (size * size)),
        'samples': int(len(found)),
        'missed': missed,
        'height': {'scale': scale, 'offset': offset, 'min': float(height.min()), 'max': float(height.max())},
        'occlusionMean': float(occlusion.mean()),
        'normalZMean': float(mapped[:, 2].mean()),
        'normalZMin': float(mapped[:, 2].min()),
        'aoSamples': int(len(SHARED['sky']) // 2),
    })
    log(f'bake {os.path.basename(args.level)} at {size} (x{fine}): {len(texels)} texels, {len(found)} samples, {missed} missed, raster {rastered - started:.1f} s, rays {time.time() - rastered:.1f} s')


def cmd_check(args):
    """A level's own numbers, printed as JSON: run by hand after a change to the cut."""
    positions, uvs, indices = load_level(args.level)
    welded, group = np.unique(positions, axis=0, return_inverse=True)
    group = group.reshape(-1)
    edges = np.sort(np.concatenate([group[indices[:, [0, 1]]], group[indices[:, [1, 2]]], group[indices[:, [2, 0]]]]), axis=1)
    _, uses = np.unique(edges, axis=0, return_counts=True)
    a, b, c = positions[indices[:, 0]].astype(np.float64), positions[indices[:, 1]].astype(np.float64), positions[indices[:, 2]].astype(np.float64)
    volume = np.einsum('ij,ij->i', a, np.cross(b, c)).sum() / 6
    ua, ub, uc = uvs[indices[:, 0]], uvs[indices[:, 1]], uvs[indices[:, 2]]
    turn = (ub - ua)[:, 0] * (uc - ua)[:, 1] - (uc - ua)[:, 0] * (ub - ua)[:, 1]
    print(json.dumps({
        'triangles': int(len(indices)),
        'vertices': int(len(positions)),
        'weldedVertices': int(len(welded)),
        'openEdges': int((uses == 1).sum()),
        'manyFacedEdges': int((uses > 2).sum()),
        # against the unit sphere's 4/3 pi: how much of the body the cut kept
        'volumeShare': float(volume / (4 * np.pi / 3)),
        'uvMin': uvs.min(0).tolist(),
        'uvMax': uvs.max(0).tolist(),
        # xatlas lays some charts down mirrored; the tangent's sign carries it
        'mirroredTriangles': int(min((turn > 0).sum(), (turn < 0).sum())),
    }))


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = parser.add_subparsers(dest='command', required=True)

    source = commands.add_parser('source')
    source.add_argument('--dsk', required=True)
    source.add_argument('--work', required=True)
    source.set_defaults(run=cmd_source)

    unwrap = commands.add_parser('unwrap')
    unwrap.add_argument('--work', required=True)
    unwrap.add_argument('--triangles', type=int, required=True)
    unwrap.add_argument('--size', type=int, required=True)
    unwrap.add_argument('--padding', type=int, default=8)
    unwrap.add_argument('--aggression', type=float, default=5)
    unwrap.add_argument('--chart-cost', type=float, default=8)
    unwrap.add_argument('--smooth', type=float, default=0.03)
    unwrap.set_defaults(run=cmd_unwrap)

    bake = commands.add_parser('bake')
    bake.add_argument('--work', required=True)
    bake.add_argument('--level', required=True)
    bake.add_argument('--size', type=int, required=True)
    bake.add_argument('--ao-samples', type=int, default=64)
    bake.add_argument('--supersample', type=int, default=1)
    bake.add_argument('--procs', type=int, default=max(1, (os.cpu_count() or 2)))
    bake.set_defaults(run=cmd_bake)

    check = commands.add_parser('check')
    check.add_argument('--level', required=True)
    check.set_defaults(run=cmd_check)

    args = parser.parse_args()
    args.run(args)


if __name__ == '__main__':
    main()
