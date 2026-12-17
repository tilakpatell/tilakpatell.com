"""The galaxies' simulation: gas and young stars in a disc, worked out ahead of time.

A galaxy is a disc in differential rotation (a cored logarithmic potential, so
a flat rotation curve) with a rigidly turning perturbation: a stellar density
wave (spiral), a bar, or a weak oval (a lenticular's ring). The gas is
particles with pressure, collisional damping and its own gravity, worked on a
mesh (particle-mesh): it shocks where it runs into the pattern, so its dust
lanes form on the arms' inner edges by themselves, and the dense arms break
into clumps and spurs by their own pull. Stars are born from the densest gas
(a Schmidt law) as clusters that leave it and orbit on as stars, so an arm's
young light lies downstream of its dust and ages as it goes.

Units: the disc's radius is 1, the circular speed is 1 (v0), G is 1. One unit
of time is R / v0: for a 15 kpc disc turning at 220 km/s, 67 Myr (MYR).

Pure numpy; small counts run in seconds (test_galaxies.py), a bake's counts in
minutes (galaxy_bake.py). galaxy_maps.py turns the result into the maps.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field

import numpy as np

MYR = 1.0 / 66.7  # one million years, in the simulation's unit of time


@dataclass
class Pattern:
    """A rigidly turning perturbation of the potential."""

    kind: str  # 'spiral' | 'bar'
    m: int = 2
    eps: float = 0.05  # strength, as a share of v0 ** 2
    omega: float = 1.3  # pattern speed
    pitch: float = math.radians(20.0)  # a spiral's pitch angle
    r_scale: float = 0.25  # a bar's radius (where its pull peaks); a spiral's inner edge
    r_out: float = 0.95  # a spiral's outer edge
    phase: float = 0.0

    def amplitude(self, r):
        if self.kind == "bar":
            x2 = (r / self.r_scale) ** 2
            return -self.eps * 4.0 * x2 / (1.0 + x2) ** 2  # -eps where r == r_scale
        rise = np.clip((r - self.r_scale) / (0.6 * self.r_scale), 0.0, 1.0)
        fall = np.clip((self.r_out - r) / 0.15, 0.0, 1.0)
        return -self.eps * (rise * rise * (3 - 2 * rise)) * (fall * fall * (3 - 2 * fall))

    def angle(self, r, phi, t):
        psi = self.m * (phi - self.omega * t - self.phase)
        if self.kind == "spiral":
            # trailing for counter-clockwise rotation: an arm's angle falls outward
            psi = psi + self.m * np.log(np.maximum(r, 1e-3)) / math.tan(self.pitch)
        return psi

    def potential(self, x, y, t):
        r = np.hypot(x, y)
        return self.amplitude(r) * np.cos(self.angle(r, np.arctan2(y, x), t))


@dataclass
class Disc:
    """The axisymmetric galaxy and the patterns turning in it."""

    rc: float = 0.06  # the rotation curve's core
    patterns: list = field(default_factory=list)
    ramp: float = 2.0  # the patterns grow in over this time, so the gas is not shocked all at once

    def vcirc(self, r):
        return r / np.sqrt(r * r + self.rc * self.rc)

    def grown(self, t):
        g = min(1.0, t / self.ramp) if self.ramp > 0 else 1.0
        return g * g * (3 - 2 * g)

    def perturbation(self, x, y, t):
        total = np.zeros_like(x)
        for p in self.patterns:
            total += p.potential(x, y, t)
        return self.grown(t) * total

    def accel(self, x, y, t):
        r2 = x * x + y * y + self.rc * self.rc
        ax = -x / r2
        ay = -y / r2
        if self.patterns:
            h = 1e-4
            ax = ax - (self.perturbation(x + h, y, t) - self.perturbation(x - h, y, t)) / (2 * h)
            ay = ay - (self.perturbation(x, y + h, t) - self.perturbation(x, y - h, t)) / (2 * h)
        return ax, ay


class Grid:
    """A square mesh over [-extent, extent]^2, rows by y and columns by x: deposit (cloud in cell) and read back."""

    def __init__(self, n, extent):
        self.n = n
        self.extent = extent
        self.cell = 2 * extent / n

    def _weights(self, x, y):
        gx = (x + self.extent) / self.cell - 0.5
        gy = (y + self.extent) / self.cell - 0.5
        i0 = np.floor(gx).astype(np.int64)
        j0 = np.floor(gy).astype(np.int64)
        return i0, j0, gx - i0, gy - j0

    def deposit(self, x, y, w):
        n = self.n
        i0, j0, fx, fy = self._weights(x, y)
        out = np.zeros(n * n)
        for di, wx in ((0, 1 - fx), (1, fx)):
            for dj, wy in ((0, 1 - fy), (1, fy)):
                i = i0 + di
                j = j0 + dj
                ok = (i >= 0) & (i < n) & (j >= 0) & (j < n)
                out += np.bincount(j[ok] * n + i[ok], weights=(w * wx * wy)[ok], minlength=n * n)
        return out.reshape(n, n)

    def read(self, grid, x, y):
        n = self.n
        i0, j0, fx, fy = self._weights(x, y)
        i0c, i1c = np.clip(i0, 0, n - 1), np.clip(i0 + 1, 0, n - 1)
        j0c, j1c = np.clip(j0, 0, n - 1), np.clip(j0 + 1, 0, n - 1)
        return (grid[j0c, i0c] * (1 - fx) * (1 - fy) + grid[j0c, i1c] * fx * (1 - fy)
                + grid[j1c, i0c] * (1 - fx) * fy + grid[j1c, i1c] * fx * fy)

    def gradient(self, f):
        gy, gx = np.gradient(f, self.cell)
        return gx, gy


class Gravity:
    """The gas's own pull: a softened point-mass kernel convolved by FFT on a doubled (isolated) mesh."""

    def __init__(self, grid, soft):
        n = grid.n
        k = np.arange(2 * n)
        k = np.where(k < n, k, k - 2 * n) * grid.cell
        dx, dy = np.meshgrid(k, k)
        self.kernel_f = np.fft.rfft2(-1.0 / np.sqrt(dx * dx + dy * dy + soft * soft))
        self.grid = grid

    def potential(self, mass):
        n = self.grid.n
        pad = np.zeros((2 * n, 2 * n))
        pad[:n, :n] = mass
        return np.fft.irfft2(np.fft.rfft2(pad) * self.kernel_f, s=pad.shape)[:n, :n]


@dataclass
class GasSetup:
    count: int = 200_000
    mass: float = 0.08  # all the gas, in units of v0^2 R / G
    profile: str = "exp"  # 'exp' | 'ring'
    scale: float = 0.45  # an exponential's scale length
    inner: float = 0.04
    outer: float = 1.0
    ring: tuple = (0.62, 0.09)  # a ring's radius and width
    sound: float = 0.035  # isothermal sound speed (7.7 km/s at v0 = 220 km/s)
    damping: float = 0.08  # the time over which a particle's motion relaxes to its cell's mean
    gravity: float = 1.0  # 0 turns the gas's own pull off
    soft: float = 0.012  # the gas layer's thickness, softening its pull


@dataclass
class StarSetup:
    efficiency: float = 0.6  # stars formed per unit time, at the threshold density
    threshold: float = 2.5  # times the mean gas surface density
    cap: int = 400_000


@dataclass
class Result:
    gas: dict
    clusters: dict
    time: float
    disc: Disc
    extent: float
    gas_mass_each: float
    log: list


def sample_gas(setup, disc, rng):
    n = setup.count
    if setup.profile == "ring":
        r = np.clip(np.abs(rng.normal(setup.ring[0], setup.ring[1], n)), setup.inner, setup.outer)
    else:
        # Sigma ~ exp(-r / scale): r drawn from r exp(-r / scale), a gamma of shape 2, kept between inner and outer
        r = np.empty(0)
        while r.size < n:
            c = rng.gamma(2.0, setup.scale, 2 * n)
            r = np.concatenate([r, c[(c > setup.inner) & (c < setup.outer)]])
        r = r[:n]
    phi = rng.uniform(0, 2 * math.pi, n)
    v = disc.vcirc(r)
    return (r * np.cos(phi), r * np.sin(phi),
            -v * np.sin(phi) + rng.normal(0, setup.sound, n), v * np.cos(phi) + rng.normal(0, setup.sound, n))


def simulate(disc, gas, stars, *, seed, t_end, dt=0.004, mesh=256, extent=1.1, progress=None):
    """Run the gas and its stars from a smooth disc to t_end; returns a Result."""
    rng = np.random.default_rng(seed)
    x, y, vx, vy = sample_gas(gas, disc, rng)
    m_each = gas.mass / gas.count
    grid = Grid(mesh, extent)
    gravity = Gravity(grid, max(gas.soft, grid.cell)) if gas.gravity > 0 else None
    if gas.profile == "ring":
        area = 2 * math.pi * gas.ring[0] * 2.5 * gas.ring[1]
    else:
        area = math.pi * (gas.outer ** 2 - gas.inner ** 2)
    sigma_mean = gas.mass / area
    cap = stars.cap
    cl = {k: np.zeros(cap) for k in ("x", "y", "vx", "vy", "born", "mass")}
    n_cl = 0
    log = []
    weight = np.full(x.size, m_each)

    def gas_forces(t):
        ax, ay = disc.accel(x, y, t)
        mass = grid.deposit(x, y, weight)
        sigma = mass / grid.cell ** 2
        # pressure, -c^2 grad(ln Sigma), from a floor so empty cells pull nothing
        gx, gy = grid.gradient(np.log(sigma + 0.02 * sigma_mean))
        ax = ax - gas.sound ** 2 * grid.read(gx, x, y)
        ay = ay - gas.sound ** 2 * grid.read(gy, x, y)
        pull = None
        if gravity is not None:
            pull = grid.gradient(gravity.potential(mass) * gas.gravity)
            ax = ax - grid.read(pull[0], x, y)
            ay = ay - grid.read(pull[1], x, y)
        return ax, ay, sigma, pull

    def star_forces(t, pull):
        cx, cy = cl["x"][:n_cl], cl["y"][:n_cl]
        ax, ay = disc.accel(cx, cy, t)
        if pull is not None:
            ax = ax - grid.read(pull[0], cx, cy)
            ay = ay - grid.read(pull[1], cx, cy)
        return ax, ay

    t = 0.0
    steps = int(round(t_end / dt))
    relax = 1.0 - math.exp(-dt / gas.damping)
    ax, ay, sigma, pull = gas_forces(t)
    cax = cay = np.zeros(0)
    for step in range(steps):
        vx += 0.5 * dt * ax
        vy += 0.5 * dt * ay
        x += dt * vx
        y += dt * vy
        s = slice(0, n_cl)
        if n_cl:
            cl["vx"][s] += 0.5 * dt * cax
            cl["vy"][s] += 0.5 * dt * cay
            cl["x"][s] += dt * cl["vx"][s]
            cl["y"][s] += dt * cl["vy"][s]
        t += dt
        # collisions: each particle's motion relaxes toward its cell's mean, which is what makes the gas shock
        mass = np.maximum(grid.deposit(x, y, weight), 1e-30)
        mvx = grid.deposit(x, y, weight * vx) / mass
        mvy = grid.deposit(x, y, weight * vy) / mass
        vx += relax * (grid.read(mvx, x, y) - vx)
        vy += relax * (grid.read(mvy, x, y) - vy)
        ax, ay, sigma, pull = gas_forces(t)
        vx += 0.5 * dt * ax
        vy += 0.5 * dt * ay
        if n_cl:
            cax, cay = star_forces(t, pull)
            cl["vx"][s] += 0.5 * dt * cax
            cl["vy"][s] += 0.5 * dt * cay
        # stars from the densest gas, once the patterns have half grown in
        if t > disc.ramp * 0.5 and n_cl < cap:
            local = grid.read(sigma, x, y) / sigma_mean
            p = np.where(local > stars.threshold, stars.efficiency * np.sqrt(local / stars.threshold) * dt, 0.0)
            born = np.flatnonzero(rng.random(x.size) < p)[: cap - n_cl]
            if born.size:
                b = slice(n_cl, n_cl + born.size)
                cl["x"][b] = x[born]
                cl["y"][b] = y[born]
                cl["vx"][b] = vx[born] + rng.normal(0, 0.3 * gas.sound, born.size)
                cl["vy"][b] = vy[born] + rng.normal(0, 0.3 * gas.sound, born.size)
                cl["born"][b] = t
                # a cluster's mass: dN/dM ~ M^-2 from 1 to 100 gas particles' worth
                cl["mass"][b] = m_each / (1.0 - rng.random(born.size) * 0.99)
                n_cl += born.size
                cax, cay = star_forces(t, pull)
        if progress and (step % max(1, steps // 20) == 0 or step == steps - 1):
            progress(step + 1, steps, n_cl)
        if step % max(1, steps // 10) == 0:
            dense = float(np.mean(grid.read(sigma, x, y) > stars.threshold * sigma_mean))
            log.append({"t": round(t, 3), "clusters": int(n_cl), "dense": round(dense, 4)})

    clusters = {k: v[:n_cl].copy() for k, v in cl.items()}
    clusters["age"] = t - clusters["born"]
    return Result(gas={"x": x, "y": y, "vx": vx, "vy": vy}, clusters=clusters, time=t, disc=disc, extent=extent,
                  gas_mass_each=m_each, log=log)
