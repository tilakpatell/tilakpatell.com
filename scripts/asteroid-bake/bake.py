#!/usr/bin/env python3
"""The worker of scripts/asteroid-bake.mjs: the data half of the rock baker.

It never draws and never calls a service. The driver runs it from a private
venv, one step at a time:

  source   a SPICE DSK shape kernel -> one normalised triangle mesh
  generate a rock made from a plan of seeded numbers -> the same
  unwrap   the source cut to N triangles (quadric error) and unwrapped (xatlas)
  bake     one level's normal, occlusion and height maps, by rays to the source
  render   one baked level lit by one far light, as a PNG to judge it by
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


def write_source(work, vertices, faces, record, metres_per_unit=None, mean_radius_m=None):
    """The common end of every kind of source: centre the solid on the
    centroid of its volume, make the sphere of equal volume the unit sphere,
    turn the body's z (the spin pole, the short axis) into glTF's y, and
    write source.npz and source.json. Its size is either what its units say
    (`metres_per_unit`) or one given outright (`mean_radius_m`)."""
    volume, centroid, _ = solid_properties(vertices, faces)
    flipped = bool(volume < 0)
    if flipped:
        # plates wound inwards would turn every normal and every ray round
        faces = faces[:, ::-1].copy()
        volume = -volume
    mean_radius = (3 * volume / (4 * np.pi)) ** (1 / 3)
    # (x, y, z) -> (x, z, -y) is a turn, so winding holds
    scaled = (vertices - centroid) / mean_radius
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
    os.makedirs(work, exist_ok=True)
    faces = faces.astype(np.int32)
    np.savez(os.path.join(work, 'source.npz'), positions=positions, faces=faces)
    metres = mean_radius * metres_per_unit if mean_radius_m is None else mean_radius_m
    write_json(os.path.join(work, 'source.json'), {
        **record,
        'plates': int(len(faces)),
        'vertices': int(len(vertices)),
        'windingFlipped': flipped,
        'volume': float(volume),
        'centroid': centroid.tolist(),
        'meanRadiusM': float(metres),
        'meanPlateEdgeM': float(np.linalg.norm(edges, axis=1).mean() * metres),
        'boundingRadius': float(radii.max()),
        'minRadius': float(radii.min()),
        'extent': extent,
        'principalAxes': principal,
        'principalAxesM': [length * metres for length in principal],
        'principalDirections': axes.tolist(),
    })
    return positions, faces, metres


def cmd_source(args):
    started = time.time()
    vertices, faces, descriptor = read_dsk(args.dsk)
    with open(args.dsk, 'rb') as source:
        digest = hashlib.sha256(source.read()).hexdigest()
    # a DSK is in kilometres
    _, faces, metres = write_source(args.work, vertices, faces, {
        'file': os.path.basename(args.dsk),
        'bytes': os.path.getsize(args.dsk),
        'sha256': digest,
        'units': 'km',
        'dsk': descriptor,
    }, metres_per_unit=1000)
    log(f'source: {len(faces)} plates, {len(vertices)} vertices, mean radius {metres:.2f} m, {time.time() - started:.1f} s')


# --- a shape model from a mesh file ------------------------------------------------
#
# A body measured by someone else and published as a mesh, not a kernel: the
# driver reads the file (a GLB, with gltf-transform), lays every triangle of it
# in the body's own frame (+z its pole) and writes the arrays raw beside a
# record of where they came from; this half reads them and ends as every
# source does. A mesh's units are whatever its maker chose, so its size is the
# body's measured mean radius, given outright.


def cmd_mesh(args):
    started = time.time()
    with open(args.record, encoding='utf-8') as record_file:
        record = json.load(record_file)
    vertices = np.fromfile(args.positions, dtype='<f4').astype(np.float64).reshape(-1, 3)
    faces = np.fromfile(args.faces, dtype='<u4').astype(np.int64).reshape(-1, 3)
    if faces.size == 0 or faces.max() >= len(vertices):
        raise SystemExit(f'mesh: {len(faces)} faces over {len(vertices)} vertices do not hold together')
    _, faces, metres = write_source(args.work, vertices, faces, record, mean_radius_m=float(args.mean_radius_m))
    log(f'mesh: {len(faces)} plates, {len(vertices)} vertices, mean radius {metres:.2f} m, {time.time() - started:.1f} s')


# --- a generated rock -----------------------------------------------------------
#
# The driver draws the plan (scripts/asteroid-bake.mjs, rockPlan: every seeded
# choice, as plain numbers) and this half only carries it out, so it needs no
# random numbers of its own and the same plan is the same mesh.
#
# The body and its noise move a vertex only along the line from the centre,
# so the surface stays one closed sheet that any ray from the centre crosses
# once. A crater or a boulder pushes along the surface's own normal instead
# (a bowl must sit square in a leaning facet), and only where the surface
# faces that push, so the sheet is still never folded through itself.


def icosphere(frequency):
    """An icosahedron with each face cut into frequency squared triangles and
    pushed out to the unit sphere: 10 f^2 + 2 directions, 20 f^2 faces."""
    golden = (1 + 5 ** 0.5) / 2
    corners = unit(np.array([[-1, golden, 0], [1, golden, 0], [-1, -golden, 0], [1, -golden, 0], [0, -1, golden], [0, 1, golden], [0, -1, -golden], [0, 1, -golden], [golden, 0, -1], [golden, 0, 1], [-golden, 0, -1], [-golden, 0, 1]], np.float64))
    sides = np.array([[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]])
    n = frequency
    i, j = np.meshgrid(np.arange(n + 1), np.arange(n + 1), indexing='ij')
    inside = (i + j) <= n
    i, j = i[inside], j[inside]
    local = np.full((n + 1, n + 1), -1, np.int64)
    local[i, j] = np.arange(len(i))
    ci, cj = np.meshgrid(np.arange(n), np.arange(n), indexing='ij')
    up = (ci + cj) <= n - 1
    down = (ci + cj) <= n - 2
    cells = np.concatenate([
        np.stack([local[ci[up], cj[up]], local[ci[up] + 1, cj[up]], local[ci[up], cj[up] + 1]], axis=1),
        np.stack([local[ci[down] + 1, cj[down]], local[ci[down] + 1, cj[down] + 1], local[ci[down], cj[down] + 1]], axis=1),
    ])
    weights = np.stack([n - i - j, i, j], axis=1)
    points, keys, faces = [], [], []
    for number, side in enumerate(sides):
        points.append(weights @ corners[side] / n)
        # a point's name: the corners it leans on and by how much, so the
        # same point reached from two faces is one vertex whatever the last
        # bit of its coordinates says. A point inside a face leans on all three.
        named = np.where(weights > 0, side[None, :], 12)
        order = np.argsort(named, axis=1, kind='stable')
        named = np.take_along_axis(named, order, axis=1)
        lean = np.take_along_axis(weights, order, axis=1)
        keys.append(((named[:, 0] * 13 + named[:, 1]) * 13 + named[:, 2]) * (n + 1) ** 2 + lean[:, 0] * (n + 1) + lean[:, 1])
        faces.append(cells + number * len(i))
    points, keys, faces = np.concatenate(points), np.concatenate(keys), np.concatenate(faces)
    _, first, same = np.unique(keys, return_index=True, return_inverse=True)
    return unit(points[first]), same.reshape(-1)[faces]


# the twelve directions of Perlin's improved noise
GRADIENTS = np.array([[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1]], np.float64)


def gradient_noise(points, seed):
    """Perlin's gradient noise at each point, within -1 to 1, its lattice
    hashed from the seed with whole-number arithmetic only."""
    base = np.floor(points)
    part = points - base
    base = base.astype(np.int64)
    fade = part * part * part * (part * (part * 6 - 15) + 10)
    total = np.zeros(len(points))
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                h = ((base[:, 0] + dx) * 374761393 + (base[:, 1] + dy) * 668265263 + (base[:, 2] + dz) * 2147483647 + seed * 1442695041) & 0xFFFFFFFF
                h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
                h = h ^ (h >> 16)
                gradient = GRADIENTS[h % 12]
                offset = part - [dx, dy, dz]
                weight = (fade[:, 0] if dx else 1 - fade[:, 0]) * (fade[:, 1] if dy else 1 - fade[:, 1]) * (fade[:, 2] if dz else 1 - fade[:, 2])
                total += weight * np.einsum('ij,ij->i', gradient, offset)
    return total


# a turn between octaves, so no two lie on the same lattice
TURN = np.array([[0.36, 0.48, -0.8], [-0.8, 0.6, 0.0], [0.48, 0.64, 0.6]])


def ridged(points, seed, octaves):
    """Ridged noise: each octave is 1 - 2 |noise|, sharp crests and round
    hollows, as broken rock has and plain noise does not. `octaves` are
    [frequency, amplitude] pairs."""
    total = np.zeros(len(points))
    for number, (frequency, amplitude) in enumerate(octaves):
        points = points @ TURN.T
        total += amplitude * (1 - 2 * np.abs(gradient_noise(points * frequency + 17.3 * number, seed + number)))
    return total


def fbm(points, seed, octaves):
    """Plain gradient noise summed over octaves, signed: lumps and hollows
    with no crest. Ridged noise drawn this large leaves long sharp creases
    that read on a flat break as the lines of a contour map."""
    total = np.zeros(len(points))
    for number, (frequency, amplitude) in enumerate(octaves):
        points = points @ TURN.T
        total += amplitude * gradient_noise(points * frequency + 17.3 * number, seed + number)
    return total


def crater_profile(x, depth, rim, age):
    """The height of a crater at x radii from its centre: a parabolic bowl
    `depth` deep, a crest `rim` high at the rim, falling away over half a
    radius outside. Age wears the depth and the rim down and rounds the
    crest into a plain dip."""
    depth = depth * (1 - 0.55 * age)
    rim = rim * (1 - 0.85 * age)
    out = np.clip((x - 1) / 0.5, 0, 1)
    fresh = np.where(x <= 1, -depth + (depth + rim) * x * x, rim * (1 - out) ** 2 * (1 + 2 * out))
    worn = -depth * np.exp(-(x / 0.7) ** 2)
    return (1 - age) * fresh + age * worn


def boulder_profile(u, v, height, top, tilt):
    """The height of a boulder over its footprint (u, v: -1 to 1 across it):
    half an ellipsoid, cut by one tilted flat so it has a face and an edge
    rather than a dome."""
    dome = np.sqrt(np.clip(1 - u * u - v * v, 0, None))
    flat = np.clip(top + tilt[0] * u + tilt[1] * v, 0, None)
    return height * np.minimum(dome, flat)


def cmd_generate(args):
    from scipy.spatial import cKDTree

    started = time.time()
    plan = read_json(args.plan)
    directions, faces = icosphere(plan['frequency'])

    # the body, on the unit sphere first: what is left of a ball after each
    # facet's plane has taken its slice. The blend of the planes is a soft
    # minimum, so an edge between two breaks is a worn edge and not a knife.
    sharp = plan['facetSharpness']
    reach = np.ones(len(directions))
    for facet in plan['facets']:
        facing = directions @ np.array(facet['normal'])
        to_plane = np.where(facing > 1e-6, facet['distance'] / np.maximum(facing, 1e-6), np.inf)
        reach += np.where(np.isfinite(to_plane), to_plane ** -sharp, 0)
    radius = reach ** (-1 / sharp)
    # one or two wide shallow hollows, where a piece spalled off without a clean plane
    for hollow in plan['hollows']:
        angle = np.arccos(np.clip(directions @ np.array(hollow['centre']), -1, 1)) / hollow['radius']
        radius -= hollow['depth'] * np.where(angle < 1, (1 - angle * angle) ** 2, 0)
    # then the fragment's proportions: a stretch, which keeps a plane a plane
    positions = directions * radius[:, None] * np.array(plan['axes'])
    volume, _, _ = solid_properties(positions, faces)
    mean_radius = (3 * volume / (4 * np.pi)) ** (1 / 3)
    outward = unit(positions)
    # the body's own roughness: ridged noise read at each point's place in
    # space, not at its direction, so on a facet seen edge-on from the centre
    # the pattern is still round and not drawn out into streaks
    body = fbm if plan['noise'].get('kind') == 'fbm' else ridged
    positions += outward * (mean_radius * body(positions / mean_radius, plan['noise']['seed'], plan['noise']['octaves']))[:, None]
    shaped = time.time()

    by_direction = cKDTree(outward)

    def stamp_direction(normals, near, toward):
        """Which way a stamp pushes: along the surface's mean normal under
        it, so a bowl sits square in a facet however the facet leans from
        the centre; but never more than 40 degrees off the line from the
        centre. And how much each vertex takes of it: nothing where the
        surface already faces away from that push, which is what keeps a
        stamp from folding the sheet over itself."""
        mean = unit(normals[near].sum(0))
        lean = float(np.clip(mean @ toward, -1, 1))
        if lean < np.cos(np.radians(40)):
            across = unit(mean - lean * toward)
            mean = np.cos(np.radians(40)) * toward + np.sin(np.radians(40)) * across
        return mean, np.clip((normals[near] @ mean - 0.2) / 0.3, 0, 1)

    # craters, the largest first, each measured across the surface as it was
    # before any of them (a chord, which at these sizes is the arc)
    craters = plan['craters']
    if craters:
        tree = cKDTree(positions)
        normals, _ = smooth_normals(positions, faces, weld=False)
        centre_directions = np.array([crater['centre'] for crater in craters])
        centres = positions[by_direction.query(centre_directions)[1]]
        radii = np.array([crater['diameter'] for crater in craters]) / 2 * mean_radius
        moved = np.zeros_like(positions)
        for crater, toward, centre, size, near in zip(craters, centre_directions, centres, radii, tree.query_ball_point(centres, 1.5 * radii)):
            near = np.array(near, np.int64)
            push, share = stamp_direction(normals, near, toward)
            x = np.linalg.norm(positions[near] - centre, axis=1) / size
            moved[near] += (share * crater_profile(x, crater['depth'] * 2 * size, crater['rim'] * 2 * size, crater['age']))[:, None] * push
        positions = positions + moved
    cratered = time.time()

    # boulders, on the cratered surface. Where two overlap the taller one
    # shows: they do not stack into towers.
    boulders = plan['boulders']
    if boulders:
        tree = cKDTree(positions)
        normals, _ = smooth_normals(positions, faces, weld=False)
        centre_directions = np.array([boulder['centre'] for boulder in boulders])
        centres = positions[by_direction.query(centre_directions)[1]]
        radii = np.array([boulder['diameter'] for boulder in boulders]) / 2 * mean_radius
        raised = np.zeros(len(positions))
        moved = np.zeros_like(positions)
        for boulder, toward, centre, size, near in zip(boulders, centre_directions, centres, radii, tree.query_ball_point(centres, radii)):
            near = np.array(near, np.int64)
            if not len(near):
                continue
            push, share = stamp_direction(normals, near, toward)
            # two directions across the footprint, turned by the boulder's own angle
            side = unit(np.cross(push, [0.0, 0.0, 1.0] if abs(push[2]) < 0.9 else [1.0, 0.0, 0.0]))
            ahead = np.cross(push, side)
            cos, sin = np.cos(boulder['angle']), np.sin(boulder['angle'])
            offset = positions[near] - centre
            u = offset @ (cos * side + sin * ahead) / size
            v = offset @ (cos * ahead - sin * side) / (size * boulder['aspect'])
            height = share * boulder_profile(u, v, boulder['height'] * size, boulder['top'], boulder['tilt'])
            taller = height > raised[near]
            raised[near[taller]] = height[taller]
            moved[near[taller]] = height[taller, None] * push
        positions = positions + moved
    bouldered = time.time()

    # the grain under everything, down to the mesh's own triangles: pushed
    # along the surface's own normal, which at this size (a third of a per
    # cent of the radius) cannot fold anything, and which keeps the grain
    # even on a face that lies edge-on to the centre
    normals, _ = smooth_normals(positions, faces, weld=False)
    positions += normals * (mean_radius * ridged(positions / mean_radius, plan['fine']['seed'], plan['fine']['octaves']))[:, None]

    # how many faces a ray from the centre would meet from behind: the
    # undersides of boulders and rims pushed off the radial line. A report,
    # not a fault: the bake's rays handle an overhang.
    after = np.cross(positions[faces[:, 1]] - positions[faces[:, 0]], positions[faces[:, 2]] - positions[faces[:, 0]])
    overhung = int((np.einsum('ij,ij->i', after, positions[faces[:, 0]]) <= 0).sum())

    positions, faces, metres = write_source(args.work, positions, faces, {
        'kind': 'generated',
        'seed': plan['seed'],
        'generator': plan['version'],
        'units': 'mean radii',
    }, mean_radius_m=plan['meanRadiusM'])
    # the bytes the rest of the bake reads: the same plan must give the same ones
    record = read_json(os.path.join(args.work, 'source.json'))
    record['sha256'] = hashlib.sha256(positions.tobytes() + faces.tobytes()).hexdigest()
    write_json(os.path.join(args.work, 'source.json'), record)
    log(f'generate: {len(faces)} triangles, {len(positions)} vertices, {len(craters)} craters, {len(boulders)} boulders, {overhung} faces overhung; body {shaped - started:.1f} s, craters {cratered - shaped:.1f} s, boulders {bouldered - cratered:.1f} s, all {time.time() - started:.1f} s')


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


# --- a picture to judge by ------------------------------------------------------


def cmd_render(args):
    """One level drawn as the site would light it, with no renderer: a ray a
    sample from a camera `distance` mean radii off, the baked normal map read
    through the level's own tangents as three.js reads it, one far light at
    `phase` degrees from the camera with a hard shadow, grey rock on black.
    For looking at a bake; nothing ships from here."""
    from PIL import Image

    positions, uvs, indices = load_level(args.level)
    normals = np.fromfile(os.path.join(args.level, 'normals.f32'), '<f4').reshape(-1, 3).astype(np.float64)
    tangents = np.fromfile(os.path.join(args.level, 'tangents.f32'), '<f4').reshape(-1, 4).astype(np.float64)
    picture = Image.open(os.path.join(args.level, 'normal.png'))
    # two samples a pixel a side; a map much finer than that is read from a
    # smaller copy, or it would sparkle
    fine = 2
    grid = args.size * fine
    while picture.size[0] > grid:
        picture = picture.resize((picture.size[0] // 2, picture.size[1] // 2), Image.BOX)
    texels = np.asarray(picture).astype(np.float64) / 255 * 2 - 1

    azimuth, elevation, phase = np.radians([args.azimuth, args.elevation, args.phase])
    to_camera = np.array([np.cos(elevation) * np.sin(azimuth), np.sin(elevation), np.cos(elevation) * np.cos(azimuth)])
    right = unit(np.cross([0.0, 1.0, 0.0], to_camera))
    up = np.cross(to_camera, right)
    # the light stands off to the camera's right by the phase angle
    to_light = np.cos(phase) * to_camera + np.sin(phase) * right
    eye = to_camera * args.distance
    # the same window for every rock: 1.8 mean radii from the centre to the edge
    half = 1.8 / args.distance
    step = (np.arange(grid) + 0.5) / grid * 2 - 1
    across, down = np.meshgrid(step * half, -step * half)
    rays = unit(-to_camera[None, :] + across.reshape(-1, 1) * right[None, :] + down.reshape(-1, 1) * up[None, :])

    scene = scene_of('level', positions, indices)
    origins = np.ascontiguousarray(np.broadcast_to(eye, rays.shape), np.float32)
    hit = scene.run(origins, np.ascontiguousarray(rays, np.float32), output=True)
    seen = np.nonzero(hit['primID'] >= 0)[0]
    corners = indices[hit['primID'][seen]]
    weights = np.stack([1 - hit['u'][seen] - hit['v'][seen], hit['u'][seen], hit['v'][seen]], axis=1).astype(np.float64)

    def blend(values):
        return values[corners[:, 0]] * weights[:, 0:1] + values[corners[:, 1]] * weights[:, 1:2] + values[corners[:, 2]] * weights[:, 2:3]

    where = blend(positions.astype(np.float64))
    normal = unit(blend(normals))
    tangent = unit(blend(tangents[:, :3]))
    bitangent = unit(blend(np.cross(normals, tangents[:, :3]) * tangents[:, 3:4]))
    uv = blend(uvs.astype(np.float64))
    size = texels.shape[0]
    mapped = texels[np.clip((uv[:, 1] * size).astype(int), 0, size - 1), np.clip((uv[:, 0] * size).astype(int), 0, size - 1)]
    shaded = normal if args.no_map else unit(tangent * mapped[:, 0:1] + bitangent * mapped[:, 1:2] + normal * mapped[:, 2:3])

    a, b, c = positions[indices[:, 0]].astype(np.float64), positions[indices[:, 1]].astype(np.float64), positions[indices[:, 2]].astype(np.float64)
    flat = unit(np.cross(b - a, c - a))[hit['primID'][seen]]
    lit = flat @ to_light > 0
    shadow_from = np.ascontiguousarray(where + flat * EPSILON, np.float32)
    lit &= scene.run(shadow_from, np.ascontiguousarray(np.broadcast_to(to_light, where.shape), np.float32), query='OCCLUDED') != 0
    incidence = np.clip(shaded @ to_light, 0, None)
    emission = np.clip(shaded @ to_camera, 1e-3, None)
    if args.shading == 'lambert':
        light = incidence
    else:
        # Lommel-Seeliger, the law of a dark dusty surface: no limb darkening
        light = 2 * incidence / (incidence + emission)
    image = np.zeros(grid * grid)
    image[seen] = np.where(lit, light, 0) * args.albedo
    image = image.reshape(args.size, fine, args.size, fine).mean(axis=(1, 3))
    # (the display's curve, so half as much light looks it)
    out = np.clip(image, 0, 1) ** (1 / 2.2)
    Image.fromarray(np.rint(out * 255).astype(np.uint8), 'L').save(args.out)
    log(f'render {args.out}: {len(seen)} samples on the rock, {int(lit.sum())} lit')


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

    mesh = commands.add_parser('mesh')
    mesh.add_argument('--positions', required=True)
    mesh.add_argument('--faces', required=True)
    mesh.add_argument('--record', required=True)
    mesh.add_argument('--mean-radius-m', required=True)
    mesh.add_argument('--work', required=True)
    mesh.set_defaults(run=cmd_mesh)

    generate = commands.add_parser('generate')
    generate.add_argument('--plan', required=True)
    generate.add_argument('--work', required=True)
    generate.set_defaults(run=cmd_generate)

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

    render = commands.add_parser('render')
    render.add_argument('--level', required=True)
    render.add_argument('--out', required=True)
    render.add_argument('--phase', type=float, default=60)
    render.add_argument('--distance', type=float, default=6)
    render.add_argument('--azimuth', type=float, default=30)
    render.add_argument('--elevation', type=float, default=15)
    render.add_argument('--size', type=int, default=1024)
    render.add_argument('--shading', choices=['ls', 'lambert'], default='ls')
    render.add_argument('--albedo', type=float, default=0.75)
    render.add_argument('--no-map', action='store_true')
    render.set_defaults(run=cmd_render)

    check = commands.add_parser('check')
    check.add_argument('--level', required=True)
    check.set_defaults(run=cmd_check)

    args = parser.parse_args()
    args.run(args)


if __name__ == '__main__':
    main()
