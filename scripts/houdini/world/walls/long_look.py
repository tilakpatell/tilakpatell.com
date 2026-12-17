"""Quick look: splat a scan's textured triangles' centroids from the front and from above."""
import sys
import numpy as np
from PIL import Image
sys.path.insert(0, __import__("os").path.dirname(__file__))
import long_gltf as gltfnp
Image.MAX_IMAGE_PIXELS = None


def splat(xy, depth, col, W, H, lo, hi):
    img = np.full((H, W, 3), 40, np.uint8)
    zb = np.full((H, W), -1e9)
    s = min((W - 1) / (hi[0] - lo[0]), (H - 1) / (hi[1] - lo[1]))
    px = ((xy[:, 0] - lo[0]) * s).astype(int)
    py = (H - 1 - (xy[:, 1] - lo[1]) * s).astype(int)
    o = np.argsort(depth)
    for dx in (0, 1):
        for dy in (0, 1):
            X = np.clip(px[o] + dx, 0, W - 1); Y = np.clip(py[o] + dy, 0, H - 1)
            img[Y, X] = col[o]
    return img


def main(path, out, axes="xy"):
    m = gltfnp.load(path)
    P, UV, T = m["P"], m["UV"], m["T"]
    tex = np.asarray(Image.open(m["image"]).convert("RGB").reduce(4))
    h, w = tex.shape[:2]
    # many samples per triangle: centroid plus 3 points
    bary = np.array([[1/3, 1/3, 1/3], [.6, .2, .2], [.2, .6, .2], [.2, .2, .6]])
    pts = np.concatenate([np.einsum("k,mkd->md", b, P[T]) for b in bary])
    uvs = np.concatenate([np.einsum("k,mkd->md", b, UV[T]) for b in bary])
    col = tex[np.clip(((uvs[:, 1]) % 1) * h, 0, h - 1).astype(int), np.clip((uvs[:, 0] % 1) * w, 0, w - 1).astype(int)]
    lo, hi = P.min(0), P.max(0)
    print("bounds", lo.round(2), hi.round(2), "tris", len(T))
    a = {"x": 0, "y": 1, "z": 2}
    i, j = a[axes[0]], a[axes[1]]
    k = 3 - i - j
    img = splat(pts[:, [i, j]], pts[:, k], col, 1600, 900, lo[[i, j]], hi[[i, j]])
    Image.fromarray(img).save(out)


if __name__ == "__main__":
    main(*sys.argv[1:])
