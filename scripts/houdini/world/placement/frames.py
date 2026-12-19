"""Turning stones, and the frames they are written in. Pure numpy.

Three frames meet here:

- the region's: x east, z north (the land's data);
- Houdini's and USD's: x east, y up, z = -north (PLAN.md, "the frame");
- the site's instance list: x east, y north, z up (src/tatooine/land/instances.js).

A stone's turn is a quaternion (x, y, z, w) in Houdini's frame. Its model
has +Y as its top and +Z as its front.
"""
import numpy as np


def quat_axis_angle(axis, ang):
    axis = np.asarray(axis, float)
    axis = axis / np.linalg.norm(axis, axis=-1, keepdims=True)
    h = 0.5 * np.asarray(ang, float)
    s = np.sin(h)[..., None]
    return np.concatenate([axis * s, np.cos(h)[..., None]], -1)


def quat_mul(a, b):
    """a then b applied to a vector as a * v * a^-1 with a = a * b: the
    rotation b first, then a."""
    ax, ay, az, aw = np.moveaxis(a, -1, 0)
    bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack([aw * bx + ax * bw + ay * bz - az * by,
                     aw * by - ax * bz + ay * bw + az * bx,
                     aw * bz + ax * by - ay * bx + az * bw,
                     aw * bw - ax * bx - ay * by - az * bz], -1)


def quat_rotate(q, v):
    """v turned by q."""
    u = q[..., :3]
    w = q[..., 3:4]
    t = 2.0 * np.cross(u, v)
    return v + w * t + np.cross(u, t)


def quat_to_matrix(q):
    """3x3 matrices, columns the turned x, y, z axes."""
    e = np.eye(3)
    return np.stack([quat_rotate(q, np.broadcast_to(e[i], q.shape[:-1] + (3,))) for i in range(3)], -1)


def tumble(rng, n, tilt_sd_deg, flip_share=0.0):
    """Turns for n stones: any heading, a tilt about a level axis with the
    given spread, and for a share of them a quarter-turn onto a side (a block
    that landed on its edge)."""
    yaw = quat_axis_angle(np.broadcast_to([0, 1, 0], (n, 3)), rng.uniform(0, 2 * np.pi, n))
    a = rng.uniform(0, 2 * np.pi, n)
    axis = np.stack([np.cos(a), np.zeros(n), np.sin(a)], -1)
    tilt = np.radians(rng.normal(0, tilt_sd_deg, n))
    flip = rng.random(n) < flip_share
    tilt = np.where(flip, tilt + np.pi / 2 * np.sign(rng.normal(size=n)), tilt)
    return quat_mul(quat_axis_angle(axis, tilt), yaw)


def align_up(normal_h, rng, yaw=None):
    """Turns that stand each stone's +Y on the given normal (Houdini frame),
    with a heading about it."""
    n = normal_h.shape[0]
    yaw = rng.uniform(0, 2 * np.pi, n) if yaw is None else yaw
    qy = quat_axis_angle(np.broadcast_to([0, 1, 0], (n, 3)), yaw)
    up = np.broadcast_to([0.0, 1.0, 0.0], (n, 3))
    axis = np.cross(up, normal_h)
    s = np.linalg.norm(axis, axis=-1)
    ang = np.arctan2(s, np.einsum('ij,ij->i', up, normal_h))
    axis = np.where(s[:, None] > 1e-9, axis / np.maximum(s, 1e-9)[:, None], [1.0, 0.0, 0.0])
    return quat_mul(quat_axis_angle(axis, ang), qy)


def region_to_houdini(x, up, z):
    return np.stack([x, up, -np.asarray(z)], -1)


def houdini_to_site(v):
    """A vector or point in Houdini's frame as the instance list writes it:
    (east, north, up)."""
    v = np.asarray(v)
    return np.stack([v[..., 0], -v[..., 2], v[..., 1]], -1)


def instance_records(model, P_h, R_h, scale, lift):
    """The site's records (instances.js): eleven float32 a stone.

    P_h: where the model's origin is, Houdini frame (region coordinates).
    R_h: 3x3, columns the model's x, y, z axes turned (Houdini frame).
    lift: metres of the origin above the ground the scene draws.
    """
    pos = houdini_to_site(P_h)
    front = houdini_to_site(R_h[..., :, 2])
    top = houdini_to_site(R_h[..., :, 1])
    rec = np.zeros((P_h.shape[0], 11), np.float32)
    rec[:, 0] = model
    rec[:, 1] = pos[:, 0]
    rec[:, 2] = pos[:, 1]
    rec[:, 3] = lift
    rec[:, 4:7] = front
    rec[:, 7:10] = top
    rec[:, 10] = scale
    return rec
