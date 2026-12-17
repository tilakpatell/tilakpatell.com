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
            # -eps where r == r_scale; as r^2 inside it and r^-3 outside, as a bar's quadrupole falls (a 1/r^2 tail
            # still pulled at a tenth of v0^2 at twice the bar and swept the disc's gas out into one ring)
            q = r / self.r_scale
            return -self.eps * q * q / (0.6 + 0.4 * q ** 5)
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

    def gradient(self, x, y, t):
        """The potential's gradient (d/dx, d/dy), in closed form: one evaluation where differences took four."""
        r2 = x * x + y * y
        r = np.sqrt(r2)
        phi = np.arctan2(y, x)
        psi = self.angle(r, phi, t)
        c, s = np.cos(psi), np.sin(psi)
        if self.kind == "bar":
            q = np.sqrt(r2) / self.r_scale
            den = 0.6 + 0.4 * q ** 5
            rs2 = self.r_scale * self.r_scale
            # A = -eps q^2 / den: dA/dr / r and A / r^2, both finite at the middle
            da_r = -self.eps * 1.2 * (1 - q ** 5) / (den * den) / rs2
            a_r2 = -self.eps / (den * rs2)
            dpsi_r_r = 0.0
        else:
            rs = np.maximum(r, 1e-6)
            rise = np.clip((r - self.r_scale) / (0.6 * self.r_scale), 0.0, 1.0)
            fall = np.clip((self.r_out - r) / 0.15, 0.0, 1.0)
            s_rise, s_fall = rise * rise * (3 - 2 * rise), fall * fall * (3 - 2 * fall)
            d_rise = 6 * rise * (1 - rise) / (0.6 * self.r_scale)
            d_fall = -6 * fall * (1 - fall) / 0.15
            amp = -self.eps * s_rise * s_fall
            da_r = -self.eps * (d_rise * s_fall + s_rise * d_fall) / rs
            a_r2 = amp / (rs * rs)
            # dpsi/dr = m / (r tan pitch), over r
            dpsi_r_r = np.where(r > 1e-3, self.m / (math.tan(self.pitch) * rs * rs), 0.0)
        # grad (A cos psi) = A' cos psi r_hat - A sin psi (psi_r r_hat + m / r phi_hat)
        radial = da_r * c - a_r2 * r2 * s * dpsi_r_r  # times (x, y)
        around = -a_r2 * s * self.m  # times (-y, x)
        return radial * x - around * y, radial * y + around * x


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
        g = self.grown(t)
        if self.patterns and g > 0:
            for p in self.patterns:
                px, py = p.gradient(x, y, t)
                ax = ax - g * px
                ay = ay - g * py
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

    def stencil(self, x, y):
        return Stencil(self, x, y)


class Stencil:
    """A set of points' cloud-in-cell corners and weights on a grid, worked out once and used for every deposit
    and read of the step (the positions move once a step)."""

    def __init__(self, grid, x, y):
        n = grid.n
        i0, j0, fx, fy = grid._weights(x, y)
        self.n = n
        self.corners = []
        for di, wx in ((0, 1 - fx), (1, fx)):
            for dj, wy in ((0, 1 - fy), (1, fy)):
                i, j = i0 + di, j0 + dj
                ok = (i >= 0) & (i < n) & (j >= 0) & (j < n)
                w = wx * wy
                self.corners.append((np.clip(j, 0, n - 1) * n + np.clip(i, 0, n - 1), np.where(ok, w, 0.0), w))

    def deposit(self, w):
        out = np.zeros(self.n * self.n)
        for idx, wk, _ in self.corners:
            out += np.bincount(idx, weights=w * wk, minlength=self.n * self.n)
        return out.reshape(self.n, self.n)

    def read(self, *grids):
        """Each grid read at the points (clamped at the edge, as Grid.read): one gather for them all."""
        # (in single precision: the gather is the step's costliest pass, its time the memory it moves)
        stack = np.stack([g.reshape(-1) for g in grids], axis=1).astype(np.float32)
        out = None
        for idx, _, w in self.corners:
            part = stack[idx] * w[:, None]
            out = part if out is None else out + part
        return [out[:, k] for k in range(len(grids))]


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
    cap: int = 0  # how many clusters are kept (0: 2 a gas particle); past it the oldest give way to the newborn
    substeps: int = 4  # clusters are moved every this many gas steps: they are collisionless, and slower to need it
    # feedback: the young clusters' winds, light and first supernovae push on their gas as a pressure
    # feedback^2 * Sigma_young, while they are younger than feedback_age (0.1 is 7 Myr), so a clump makes a handful
    # of clusters and comes apart, as real ones do, instead of collapsing to a point that makes stars forever
    # (most of a real bubble's push vents out of the plane; this flat disc keeps what stays in it: at 0.35 a tenth of a spiral's gas was blown past its edge)
    feedback: float = 0.2  # v0 (44 km/s at v0 = 220 km/s)
    feedback_age: float = 0.1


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
    # the clusters: a ring, the newborn writing over the oldest once it is full, so the young are always there
    cap = stars.cap or max(1000, int(2 * gas.count))
    cl = {k: np.zeros(cap) for k in ("x", "y", "vx", "vy", "ax", "ay", "born", "mass")}
    n_cl = 0
    head = 0
    sub = max(1, int(stars.substeps))
    log = []
    weight = np.full(x.size, m_each)
    zero = np.zeros((mesh, mesh))
    # the mesh's cells by radius, 96 rings: stars are set off by gas squeezed above its own ring's mean (an arm's
    # shock, a clump), not by the inner disc being denser than the outer (that made 85 % of the gas "dense")
    c = (np.arange(mesh) + 0.5) * grid.cell - extent
    cr = np.hypot(*np.meshgrid(c, c))
    ring_of = np.minimum((cr / extent * 96).astype(np.int64), 95).reshape(-1)
    ring_cells = np.maximum(np.bincount(ring_of, minlength=96), 1)

    def squeezed(sigma):
        ring = np.bincount(ring_of, weights=sigma.reshape(-1), minlength=96) / ring_cells
        return sigma / np.maximum(ring[ring_of].reshape(sigma.shape), 1e-3 * sigma_mean)

    def pushed(sigma, t):
        """The young clusters' push on the gas, -grad(P_fb) / Sigma, on the mesh (zero with no young clusters)."""
        if not n_cl or stars.feedback <= 0:
            return zero, zero
        s = slice(0, n_cl)
        young = np.flatnonzero(t - cl["born"][s] < stars.feedback_age)
        if not young.size:
            return zero, zero
        p = grid.deposit(cl["x"][young], cl["y"][young], cl["mass"][young]) * (stars.feedback ** 2 / grid.cell ** 2)
        # over a cell either side, so the push is a bubble's and not one cell's spike
        p = (4 * p + np.roll(p, 1, 0) + np.roll(p, -1, 0) + np.roll(p, 1, 1) + np.roll(p, -1, 1)) / 8
        gx, gy = grid.gradient(p)
        floor = sigma + 0.1 * sigma_mean
        fx, fy = -gx / floor, -gy / floor
        # no faster than a strong wind's: a void's edge (little gas) must not fling its few particles off the map
        top = 2.0
        size = np.maximum(np.hypot(fx, fy) / top, 1.0)
        return fx / size, fy / size

    def gas_forces(t, st, mass, *also):
        ax, ay = disc.accel(x, y, t)
        sigma = mass / grid.cell ** 2
        # pressure, -c^2 grad(ln Sigma), from a floor so empty cells pull nothing
        gx, gy = grid.gradient(np.log(sigma + 0.02 * sigma_mean))
        pull = grid.gradient(gravity.potential(mass) * gas.gravity) if gravity is not None else (zero, zero)
        fx, fy = pushed(sigma, t)
        px, py, qx, qy, local, *read = st.read(gx - fx / gas.sound ** 2, gy - fy / gas.sound ** 2, pull[0], pull[1],
                                               squeezed(sigma), *also)
        return ax - gas.sound ** 2 * px - qx, ay - gas.sound ** 2 * py - qy, local, pull, read

    def star_forces(t, pull, take):
        cx, cy = cl["x"][take], cl["y"][take]
        ax, ay = disc.accel(cx, cy, t)
        if gravity is not None:
            qx, qy = grid.stencil(cx, cy).read(pull[0], pull[1])
            ax, ay = ax - qx, ay - qy
        cl["ax"][take] = ax
        cl["ay"][take] = ay

    t = 0.0
    steps = int(round(t_end / dt))
    relax = 1.0 - math.exp(-dt / gas.damping)
    st = grid.stencil(x, y)
    ax, ay, local, pull, _ = gas_forces(t, st, st.deposit(weight))
    for step in range(steps):
        vx += 0.5 * dt * ax
        vy += 0.5 * dt * ay
        x += dt * vx
        y += dt * vy
        t += dt
        st = grid.stencil(x, y)
        # collisions: each particle's motion relaxes toward its cell's mean, which is what makes the gas shock (the
        # cells' means read in the same gather as the forces, which do not hang on the velocities)
        mass = st.deposit(weight)
        safe = np.maximum(mass, 1e-30)
        ax, ay, local, pull, (mvx, mvy) = gas_forces(t, st, mass, st.deposit(weight * vx) / safe,
                                                     st.deposit(weight * vy) / safe)
        vx += relax * (mvx - vx)
        vy += relax * (mvy - vy)
        vx += 0.5 * dt * ax
        vy += 0.5 * dt * ay
        # the clusters, every `sub` steps: kick, drift, their new pull, kick
        if n_cl and (step + 1) % sub == 0:
            h = sub * dt
            s = slice(0, n_cl)
            cl["vx"][s] += 0.5 * h * cl["ax"][s]
            cl["vy"][s] += 0.5 * h * cl["ay"][s]
            cl["x"][s] += h * cl["vx"][s]
            cl["y"][s] += h * cl["vy"][s]
            star_forces(t, pull, s)
            cl["vx"][s] += 0.5 * h * cl["ax"][s]
            cl["vy"][s] += 0.5 * h * cl["ay"][s]
        # stars from the densest gas, once the patterns have half grown in
        if t > disc.ramp * 0.5:
            p = np.where(local > stars.threshold, stars.efficiency * np.sqrt(local / stars.threshold) * dt, 0.0)
            born = np.flatnonzero(rng.random(x.size) < p)[-cap:]
            if born.size:
                b = (head + np.arange(born.size)) % cap
                cl["x"][b] = x[born]
                cl["y"][b] = y[born]
                cl["vx"][b] = vx[born] + rng.normal(0, 0.3 * gas.sound, born.size)
                cl["vy"][b] = vy[born] + rng.normal(0, 0.3 * gas.sound, born.size)
                cl["born"][b] = t
                # a cluster's mass: dN/dM ~ M^-2 from 1 to 100 gas particles' worth
                cl["mass"][b] = m_each / (1.0 - rng.random(born.size) * 0.99)
                head = (head + born.size) % cap
                n_cl = min(cap, n_cl + born.size)
                star_forces(t, pull, b)
        if progress and (step % max(1, steps // 20) == 0 or step == steps - 1):
            progress(step + 1, steps, n_cl)
        if step % max(1, steps // 10) == 0:
            dense = float(np.mean(local > stars.threshold))
            log.append({"t": round(t, 3), "clusters": int(n_cl), "dense": round(dense, 4)})

    clusters = {k: cl[k][:n_cl].copy() for k in ("x", "y", "vx", "vy", "born", "mass")}
    clusters["age"] = t - clusters["born"]
    return Result(gas={"x": x, "y": y, "vx": vx, "vy": vy}, clusters=clusters, time=t, disc=disc, extent=extent,
                  gas_mass_each=m_each, log=log)
