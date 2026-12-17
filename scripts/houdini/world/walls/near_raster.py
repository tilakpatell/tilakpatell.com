"""An orthographic z-buffer for looking at a scan without a renderer: for each
pixel the triangle, its barycentrics and its depth. numba, one thread is plenty."""
import numba
import numpy as np


@numba.njit(cache=True)
def _raster(X, Y, Z, T, W, H, tri, b1, b2, zb):
    for t in range(T.shape[0]):
        i0, i1, i2 = T[t, 0], T[t, 1], T[t, 2]
        x0, y0, x1, y1, x2, y2 = X[i0], Y[i0], X[i1], Y[i1], X[i2], Y[i2]
        den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(den) < 1e-14:
            continue
        xmin = max(int(np.floor(min(x0, x1, x2))), 0)
        xmax = min(int(np.ceil(max(x0, x1, x2))), W - 1)
        ymin = max(int(np.floor(min(y0, y1, y2))), 0)
        ymax = min(int(np.ceil(max(y0, y1, y2))), H - 1)
        for py in range(ymin, ymax + 1):
            for px in range(xmin, xmax + 1):
                cx, cy = px + 0.5, py + 0.5
                l0 = ((y1 - y2) * (cx - x2) + (x2 - x1) * (cy - y2)) / den
                l1 = ((y2 - y0) * (cx - x2) + (x0 - x2) * (cy - y2)) / den
                l2 = 1 - l0 - l1
                if l0 < 0 or l1 < 0 or l2 < 0:
                    continue
                z = l0 * Z[i0] + l1 * Z[i1] + l2 * Z[i2]
                if z > zb[py, px]:
                    zb[py, px] = z
                    tri[py, px] = t
                    b1[py, px] = l1
                    b2[py, px] = l2


def ortho(P, T, right, up, toward, px, origin=None, size=None):
    """View along -toward (the camera sits on +toward). Returns dict with tri, b1, b2,
    depth (larger = nearer), and the frame: pixel (col,row) -> world origin + col*px*right - row*px*up."""
    right, up, toward = (np.asarray(v, float) for v in (right, up, toward))
    u = P @ right; v = P @ up; w = P @ toward
    if origin is None:
        u0, v1 = u.min(), v.max()
        W = int(np.ceil((u.max() - u0) / px)) + 1
        H = int(np.ceil((v1 - v.min()) / px)) + 1
    else:
        u0, v1 = origin
        W, H = size
    X = (u - u0) / px
    Y = (v1 - v) / px
    tri = np.full((H, W), -1, np.int64)
    b1 = np.zeros((H, W)); b2 = np.zeros((H, W)); zb = np.full((H, W), -1e30)
    _raster(X, Y, w, np.ascontiguousarray(T), W, H, tri, b1, b2, zb)
    return dict(tri=tri, b1=b1, b2=b2, depth=np.where(tri >= 0, zb, np.nan), u0=u0, v1=v1, px=px, W=W, H=H)


def interp(r, T, A):
    """Per-pixel interpolation of a per-point array A."""
    t = np.where(r['tri'] >= 0, r['tri'], 0)
    b1, b2 = r['b1'][..., None], r['b2'][..., None]
    a0, a1, a2 = A[T[t, 0]], A[T[t, 1]], A[T[t, 2]]
    if a0.ndim == 2:
        b1, b2 = b1[..., 0], b2[..., 0]
    out = (1 - b1 - b2) * a0 + b1 * a1 + b2 * a2
    return out


def sample(img, uv):
    """Nearest texel of img (H, W, C) at glTF uv (v down)."""
    H, W = img.shape[:2]
    x = np.clip((uv[..., 0] % 1.0) * W, 0, W - 1).astype(np.int64)
    y = np.clip((uv[..., 1] % 1.0) * H, 0, H - 1).astype(np.int64)
    return img[y, x]
