"""Physical first hits on the pinned W4 polygon shell, using camera-plane bins."""

import hashlib
import math
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
from numba import njit, prange
from pxr import Usd, UsdGeom, UsdShade


CENTER = np.array([0.0, -5232500.0, 0.0])
ROOT = "/World/W001Globe"
SHELL_SHA = "70154703e954dea15c4d6024c4d8010ed38a9437f09c910b426a40700d2e55b1"
FACE_QUADS = 1024**2
TILE = 4
EDGE_SUPPORT = 2.75  # radial pixel cap for representative edge rays
EDGE_OFFSETS = np.asarray([
    (radius * math.cos(i * math.tau / 16), radius * math.sin(i * math.tau / 16))
    for radius in np.arange(0.25, EDGE_SUPPORT + 0.25, 0.25) for i in range(16)
])


@dataclass
class OrbitSurface:
    points: np.ndarray
    quads: np.ndarray
    normals: np.ndarray
    assets: tuple = ()
    surface_sha256: str = ""
    _camera_key: tuple = field(default=(), init=False, repr=False)
    _screen: tuple = field(default=(), init=False, repr=False)


def _terrain_assets(mesh, time, stage):
    binding = UsdShade.MaterialBindingAPI(mesh)
    subsets = sorted(binding.GetMaterialBindSubsets(), key=lambda sub: str(sub.GetPath()))
    if len(subsets) != 6 or UsdGeom.Subset.GetFamilyType(mesh, "materialBind") != "partition":
        raise ValueError("Expected six partitioned W4 terrain bindings")
    images = set()
    for i, subset in enumerate(subsets):
        ids = np.asarray(subset.GetIndicesAttr().Get(time))
        if (subset.GetElementTypeAttr().Get(time) != "face"
                or not np.array_equal(ids, np.arange(i * FACE_QUADS, (i + 1) * FACE_QUADS))):
            raise ValueError("Unexpected W4 terrain binding face indices")
        mat, _ = UsdShade.MaterialBindingAPI(subset.GetPrim()).ComputeBoundMaterial()
        surf, _, _ = mat.ComputeSurfaceSource("mtlx")
        if not surf or surf.GetIdAttr().Get(time) != "ND_standard_surface_surfaceshader":
            raise ValueError("Expected W4 MaterialX standard surface")
        inputs = {str(inp.GetBaseName()): inp for inp in surf.GetInputs()}
        if set(inputs) != {"base", "base_color", "specular"} or any(
                inputs[name].HasConnectedSource() or inputs[name].Get(time) != value
                for name, value in (("base", 1.0), ("specular", 0.0))):
            raise ValueError("Expected W4 opaque diffuse material")
        source = inputs["base_color"].GetConnectedSource()
        asset = source[0].GetInput("file").Get(time) if source else None
        if not asset or not asset.resolvedPath:
            raise ValueError("Expected resolved W4 terrain texture")
        images.add(Path(asset.resolvedPath).resolve())
    if len(images) != 6:
        raise ValueError("Expected six distinct W4 terrain textures")
    return tuple(sorted(images | {Path(layer.realPath).resolve()
                                  for layer in stage.GetUsedLayers() if layer.realPath}))


def read_orbit_surface(stage_path, frame_number):
    """Open the W4 render stage, loading only the orbital payload."""
    stage = Usd.Stage.Open(str(stage_path), Usd.Stage.LoadNone)
    stage.Load(ROOT)
    t = Usd.TimeCode(frame_number)
    if UsdGeom.GetStageMetersPerUnit(stage) != 1 or UsdGeom.GetStageUpAxis(stage) != "Y":
        raise ValueError("Expected the W4 metre/Y-up chart")
    meshes = [p for p in stage.Traverse() if p.IsA(UsdGeom.Mesh)
              and UsdGeom.Imageable(p).ComputeVisibility(t) != "invisible"]
    if len(meshes) != 1 or str(meshes[0].GetPath()) != ROOT + "/terrain":
        raise ValueError("Expected one visible W4 orbit mesh")
    mesh = UsdGeom.Mesh(meshes[0])
    if (mesh.GetSubdivisionSchemeAttr().Get(t) != "none"
            or mesh.GetOrientationAttr().Get(t) != "rightHanded"
            or mesh.GetNormalsInterpolation() != "vertex"
            or not np.array_equal(np.asarray(mesh.ComputeLocalToWorldTransform(t)), np.eye(4))):
        raise ValueError("Expected unchanged W4 polygon and normal chart")
    attrs = [mesh.GetPointsAttr(), mesh.GetFaceVertexCountsAttr(),
             mesh.GetFaceVertexIndicesAttr(), mesh.GetNormalsAttr()]
    if any(attr.GetNumTimeSamples() for attr in attrs):
        raise ValueError("Expected the static W4 terrain shell")
    layer_paths = {Path(spec.layer.realPath).resolve() for attr in attrs
                   for spec in attr.GetPropertyStack(t) if spec.HasInfo("default")}
    if len(layer_paths) != 1:
        raise ValueError("W4 points, topology and normals must share one authored layer")
    with next(iter(layer_paths)).open("rb") as stream:
        sha = hashlib.file_digest(stream, "sha256").hexdigest()
    if sha != SHELL_SHA:
        raise ValueError("Geometry differs from the exact W4 shell pin")
    points, counts, indices, normals = [np.asarray(attr.Get(t)) for attr in attrs]
    if (counts.shape != (6 * FACE_QUADS,) or np.any(counts != 4)
            or indices.size != 4 * counts.size or not np.isfinite(points).all()
            or not np.isfinite(normals).all() or normals.shape != points.shape):
        raise ValueError("Invalid W4 polygon arrays")
    return OrbitSurface(points.astype(np.float64) - CENTER, indices.reshape(-1, 4), normals,
                        _terrain_assets(mesh, t, stage), sha)


@njit
def _bin(projected, quads, bins_x, bins_y):
    # Two passes form compact tile lists without per-face Python objects.
    counts = np.zeros(bins_x * bins_y, dtype=np.int32)
    starts = np.zeros(counts.size + 1, dtype=np.int64)
    entries = np.empty(0, dtype=np.int32)
    for stage in range(2):
        for k in range(len(quads)):
            a, b, c, d = quads[k]
            xa, ya, _ = projected[a]
            xb, yb, _ = projected[b]
            xc, yc, _ = projected[c]
            xd, yd, _ = projected[d]
            # In a y-down image, front triangles of the right-handed mesh are clockwise.
            if ((xb-xa) * (yc-ya) - (yb-ya) * (xc-xa) >= 0
                    and (xc-xa) * (yd-ya) - (yc-ya) * (xd-xa) >= 0):
                continue
            lo_x = max(0, math.floor((min(xa, xb, xc, xd) - EDGE_SUPPORT) / TILE))
            hi_x = min(bins_x - 1, math.floor((max(xa, xb, xc, xd) + EDGE_SUPPORT) / TILE))
            lo_y = max(0, math.floor((min(ya, yb, yc, yd) - EDGE_SUPPORT) / TILE))
            hi_y = min(bins_y - 1, math.floor((max(ya, yb, yc, yd) + EDGE_SUPPORT) / TILE))
            for j in range(lo_y, hi_y + 1):
                for i in range(lo_x, hi_x + 1):
                    tile = j * bins_x + i
                    if stage == 1:
                        entries[starts[tile] + counts[tile]] = k
                    counts[tile] += 1
        if stage == 0:
            starts[1:] = np.cumsum(counts)
            entries = np.empty(starts[-1], dtype=np.int32)
            counts[:] = 0
    return starts, entries


@njit(inline="always")
def _triangle(x, y, a, b, c):
    u0, v0 = b[0] - a[0], b[1] - a[1]
    u1, v1 = c[0] - a[0], c[1] - a[1]
    det = u0 * v1 - v0 * u1
    if det >= -1e-14:
        return 0.0, 0.0, 0.0
    dx, dy = x - a[0], y - a[1]
    wb, wc = (dx * v1 - dy * u1) / det, (dy * u0 - dx * v0) / det
    wa = 1.0 - wb - wc
    if min(wa, wb, wc) < -1e-9:
        return 0.0, 0.0, 0.0
    # Axial depth and normal interpolation are perspective-correct.
    pb, pc = wb * b[2], wc * c[2]
    return wa * a[2] + pb + pc, pb, pc


@njit
def _first(x, y, candidates, projected, quads):
    best = 0.0
    ia, ib, ic, wb, wc = 0, 0, 0, 0.0, 0.0
    for k in candidates:
        a, b, c, d = quads[k]
        inv, u, v = _triangle(x, y, projected[a], projected[b], projected[c])
        if inv > best:
            best, ia, ib, ic, wb, wc = inv, a, b, c, u/inv, v/inv
        inv, u, v = _triangle(x, y, projected[a], projected[c], projected[d])
        if inv > best:
            best, ia, ib, ic, wb, wc = inv, a, c, d, u/inv, v/inv
    return best, ia, ib, ic, wb, wc


@njit(parallel=True)
def _stripes(aperture, width, height, y_start, mask, projected, quads, normals, starts, entries, want_sky):
    rows = len(mask)
    bins_x = (width + TILE - 1) // TILE
    distance = np.zeros((rows, width))
    normal = np.zeros((rows, width, 3))
    offsets = np.zeros((rows, width, 2))
    sky_offsets = np.zeros_like(offsets)
    sky = np.zeros((rows, width), dtype=np.bool_)
    for j in prange(rows):
        yy = y_start + j
        for i in range(width):
            alpha = mask[j, i]
            if alpha == 0 and not want_sky:
                continue
            x, y = i + 0.5, yy + 0.5
            tile = (yy // TILE) * bins_x + i // TILE
            candidates = entries[starts[tile]:starts[tile+1]]
            hit = _first(x, y, candidates, projected, quads)
            dx, dy = 0.0, 0.0
            if alpha < 1:
                center_ground = hit[0] > 0
                sky[j, i] = not center_ground
                if (not center_ground and alpha > 0) or (center_ground and want_sky):
                    for sx, sy in EDGE_OFFSETS:
                        other = _first(x + sx, y + sy, candidates, projected, quads)
                        if (other[0] > 0) == center_ground:
                            continue
                        if center_ground:
                            sky[j, i] = True
                            sky_offsets[j, i, 0], sky_offsets[j, i, 1] = sx, sy
                        else:
                            hit, dx, dy = other, sx, sy
                        break
            inv, a, b, c, wb, wc = hit
            if alpha == 0 or inv == 0:
                continue
            u = ((x + dx) / width * 2.0 - 1.0) * aperture[0]
            v = (1.0 - (y + dy) / height * 2.0) * aperture[1]
            distance[j, i] = math.sqrt(1.0 + u*u + v*v) / inv
            offsets[j, i, 0], offsets[j, i, 1] = dx, dy
            n = (1.0 - wb - wc) * normals[a] + wb * normals[b] + wc * normals[c]
            normal[j, i] = n / math.sqrt(np.dot(n, n))
    return distance, normal, offsets, sky_offsets, sky


def surface_hits(eye, frame, aperture, width, height, y_start, rows, geometry, alpha=None,
                 *, return_offsets=False, return_sky=False):
    """Ray distance, authored smooth normal, hit mask, optionally covered/sky xy offsets.

    The first hit comes from the center ray, or for partial coverage the nearest
    tested covered offset. The first verified sky sample is separate; this samples
    geometry without reintegrating Karma's stochastic pixel filter. Zero-alpha
    pixels never return ground hits. Sky availability concerns pixels with alpha < 1.
    """
    eye, frame, aperture = [np.asarray(value, dtype=np.float64) for value in (eye, frame, aperture)]
    if width <= 0 or height <= 0 or y_start < 0 or rows <= 0 or y_start + rows > height:
        raise ValueError("Invalid W4 image stripe")
    if (eye.shape != (3,) or frame.shape != (3, 3) or aperture.shape != (2,)
            or not np.isfinite(eye).all()
            or not np.allclose(frame @ frame.T, np.eye(3), rtol=0, atol=1e-10)
            or np.linalg.det(frame) <= 0 or not np.isfinite(aperture).all() or (aperture <= 0).any()):
        raise ValueError("Expected rigid camera and finite positive centered apertures")
    mask = np.ones((rows, width), dtype=np.float32) if alpha is None else np.asarray(alpha)
    if mask.shape != (rows, width) or not np.isfinite(mask).all() or (mask < 0).any() or (mask > 1).any():
        raise ValueError("Expected per-stripe alpha in [0,1]")
    key = (eye.tobytes(), frame.tobytes(), aperture.tobytes(), width, height)
    if key != geometry._camera_key:
        projected = (geometry.points - eye) @ frame.T
        if (projected[:, 2] >= 0).any():
            raise ValueError("W4 shell must be entirely in front of the orbit camera")
        projected[:, 2] = -1.0 / projected[:, 2]
        projected[:, 0] = (projected[:, 0] * projected[:, 2] / aperture[0] + 1.0) * width / 2.0
        projected[:, 1] = (1.0 - projected[:, 1] * projected[:, 2] / aperture[1]) * height / 2.0
        starts, entries = _bin(projected, geometry.quads, (width + TILE - 1)//TILE, (height + TILE - 1)//TILE)
        geometry._screen = projected, starts, entries
        geometry._camera_key = key
    projected, starts, entries = geometry._screen
    distance, normal, covered, sky_offsets, sky = _stripes(
        aperture, width, height, y_start, mask, projected, geometry.quads, geometry.normals,
        starts, entries, return_sky)
    result = (distance, normal, distance > 0)
    if return_offsets:
        result += (covered,)
    if return_sky:
        result += (sky_offsets, sky)
    return result
