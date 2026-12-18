"""The planet's cube-sphere grid, the same faces as Astra's engine (src/astra/planet/cubeface.js).

Faces (normal, u, v), u x v = normal:
  0 +X: u -Z, v +Y    1 -X: u +Z, v +Y    2 +Y: u +X, v -Z
  3 -Y: u +X, v +Z    4 +Z: u +X, v +Y    5 -Z: u -X, v +Y
A face's (s, t) run -1..1 along u and v; the cube point is n + tan(s pi/4) u + tan(t pi/4) v (equi-angular).

A face of N samples is cell-centred: sample (j, i) sits at s = -1 + (2i + 1)/N, t = -1 + (2j + 1)/N.
Arrays are [face, j, i]: row 0 is t = -1 (the -v edge), column 0 is s = -1. A sample's global index is
face * N * N + j * N + i.

Latitude and longitude are the site's (src/lib/land/flight/sphere.js): +Y is north, longitude 0 is +X,
longitude 90 E is -Z.
"""
import numpy as np

FACES = np.array([
    [[1, 0, 0], [0, 0, -1], [0, 1, 0]],
    [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
    [[0, 1, 0], [1, 0, 0], [0, 0, -1]],
    [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
    [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
    [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
], dtype=np.float64)


def centres(N):
    return -1.0 + (2.0 * np.arange(N) + 1.0) / N


def dirs_of(face, s, t):
    """Unit directions for arrays s, t on one face (s, t may run past +-1: the direction is still right)."""
    n, u, v = FACES[face]
    a = np.tan(s * np.pi / 4)[..., None]
    b = np.tan(t * np.pi / 4)[..., None]
    p = n + a * u + b * v
    return p / np.linalg.norm(p, axis=-1, keepdims=True)


def grid_dirs(N, dtype=np.float32):
    """(6, N, N, 3) unit directions of every sample."""
    c = centres(N)
    S, T = np.meshgrid(c, c)  # S varies along columns (i), T along rows (j)
    out = np.empty((6, N, N, 3), dtype=dtype)
    for f in range(6):
        out[f] = dirs_of(f, S, T)
    return out


def face_of(d):
    """For unit directions d (..., 3): the face, s and t (the face is the largest axis, ties to the lower face)."""
    x, y, z = d[..., 0], d[..., 1], d[..., 2]
    ax, ay, az = np.abs(x), np.abs(y), np.abs(z)
    face = np.where((ax >= ay) & (ax >= az), np.where(x >= 0, 0, 1),
                    np.where(ay >= az, np.where(y >= 0, 2, 3), np.where(z >= 0, 4, 5)))
    n = FACES[face, 0]
    u = FACES[face, 1]
    v = FACES[face, 2]
    dn = np.sum(d * n, axis=-1)
    a = np.sum(d * u, axis=-1) / dn
    b = np.sum(d * v, axis=-1) / dn
    return face, np.arctan(a) * 4 / np.pi, np.arctan(b) * 4 / np.pi


def index_of(d, N):
    """The global index of the sample nearest each direction."""
    f, s, t = face_of(d)
    i = np.clip(np.floor((s + 1) * 0.5 * N), 0, N - 1).astype(np.int64)
    j = np.clip(np.floor((t + 1) * 0.5 * N), 0, N - 1).astype(np.int64)
    return f * N * N + j * N + i


def neighbours(N):
    """(6*N*N, 8) global indices of each sample's eight neighbours, across face edges too.
    Order: +s, -s, +t, -t, then the diagonals (+s+t, -s+t, +s-t, -s-t). Found by stepping one
    cell in (s, t) and asking which sample that direction falls in, so a face edge needs no table."""
    c = centres(N)
    S, T = np.meshgrid(c, c)
    h = 2.0 / N
    steps = [(1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, 1), (1, -1), (-1, -1)]
    out = np.empty((6, N, N, 8), dtype=np.int64)
    for f in range(6):
        for k, (ds, dt) in enumerate(steps):
            out[f, :, :, k] = index_of(dirs_of(f, S + ds * h, T + dt * h), N)
    out = out.reshape(-1, 8)
    # at the cube's eight corners a diagonal step lands back on the sample itself: drop those
    me = np.arange(out.shape[0])[:, None]
    out[out == me] = -1
    return out


def latlon_of_dirs(d):
    """The site's latitude and longitude (degrees) of unit directions."""
    lat = np.degrees(np.arcsin(np.clip(d[..., 1], -1, 1)))
    phi = np.arctan2(d[..., 2], -d[..., 0])
    phi = np.where(phi < 0, phi + 2 * np.pi, phi)
    return lat, phi / (2 * np.pi) * 360.0 - 180.0


def dir_of_latlon(lat, lon):
    """The site's direction for latitude and longitude (degrees): sphere.js dirOfLatLon."""
    lat = np.radians(np.asarray(lat, dtype=np.float64))
    phi = (np.asarray(lon, dtype=np.float64) + 180.0) / 360.0 * 2 * np.pi
    c = np.cos(lat)
    return np.stack([-np.cos(phi) * c, np.sin(lat), np.sin(phi) * c], axis=-1)


def east_north(d):
    """Unit east and north on the tangent plane at unit directions d (north is +Y laid on the plane)."""
    up = d
    y = np.zeros_like(d)
    y[..., 1] = 1.0
    north = y - np.sum(y * up, axis=-1, keepdims=True) * up
    nl = np.linalg.norm(north, axis=-1, keepdims=True)
    north = np.where(nl > 1e-9, north / np.maximum(nl, 1e-12), np.array([-1.0, 0, 0]))
    east = np.cross(north, up)
    return east, north
