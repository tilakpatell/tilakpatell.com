"""Run python tests/reference.py from the source directory with NumPy, SciPy and Node.

Test controller integration, not the accuracy of the astronomical catalog.
Use the simulator's spherical Earth, inverse-square central force and still
exponential atmosphere. No external gravity, lift, wind or controls.
"""
import json
import subprocess
from pathlib import Path

import numpy as np
import scipy
from scipy.integrate import solve_ivp


RADIUS = 6_371_000.0  # m
MU = 9.81 * RADIUS**2  # m³/s², matching the model's surface gravity
RTOL = 3e-13
ATOL = [1e-7] * 3 + [1e-10] * 3


def reference(times, initial, drag):
    def dynamics(_, state):
        r, v = state[:3], state[3:]
        radius = np.linalg.norm(r)
        accel = -MU * r / radius**3
        if drag:
            # SI quadratic drag, averaged over a spherical sea-level datum.
            rho = 1.22 * np.exp(-(radius - RADIUS) / 9556.5)
            accel -= 0.00043 * rho * np.linalg.norm(v) * v
        return np.concatenate((v, accel))

    solution = solve_ivp(dynamics, (0, times[-1]), initial, method="DOP853",
                         t_eval=times, rtol=RTOL, atol=ATOL)
    if not solution.success:
        raise RuntimeError(solution.message)
    return solution.y.T


def main():
    script = Path(__file__).with_suffix(".mjs")
    cases = json.loads(subprocess.check_output(["node", str(script)]))
    print(f"NumPy {np.__version__}, SciPy {scipy.__version__}, DOP853 "
          f"rtol={RTOL:g}, atol=1e-7 m and 1e-10 m/s")
    previous = {}
    failures = []
    for run in cases:
        name = run["name"]
        drag = name == "descent"
        data = np.asarray(run["samples"], dtype=float)
        if data.shape != (241, 7) or not np.isfinite(data).all():
            raise ValueError(f"Bad samples for {name}")
        times, state = data[:, 0], data[:, 1:] * 1000
        radius, velocity = state[0, :3], state[0, 3:]
        r0 = RADIUS + (20_000 if drag else 700_000)
        e = 0.14 if name == "elliptic" else 0
        np.testing.assert_allclose(np.linalg.norm(radius), r0, rtol=1e-12)
        expected = 380 if drag else np.sqrt(MU * (1 + e) / r0)
        np.testing.assert_allclose(np.linalg.norm(velocity), expected, rtol=1e-12)
        np.testing.assert_allclose(radius @ velocity / r0, -380 if drag else 0,
                                   rtol=1e-12, atol=1e-9)
        period = 12 if drag else 2*np.pi*np.sqrt((r0/(1-e))**3/MU)
        np.testing.assert_allclose(times, np.linspace(0, period, 241), rtol=1e-12)
        residual = state - reference(times, state[0], drag)
        peak = np.array([np.linalg.norm(residual[:, j:j+3], axis=1).max()
                         for j in (0, 3)])
        limit = np.array([.005, .0001] if drag else [.2, .00025])
        print(f"{name:9} {period:8.2f}s dt={run['dt']:.7f}s  "
              f"max |dr|={peak[0]:.7g} m  max |dv|={peak[1]:.7g} m/s")
        if not np.all(peak < limit):
            failures.append(f"{name} exceeds {limit} (m, m/s)")
        if run["refine"] == 2:
            ratio = previous[name] / peak
            print(f"          error reduction at half step: {ratio[0]:.3f}x, {ratio[1]:.3f}x")
            if not np.all(ratio > 3.6):
                failures.append(f"{name} failed step refinement")
        previous[name] = peak
    if failures:
        raise AssertionError(", ".join(failures))
    print("PASS: peak position, velocity, and step refinement at 241 epochs per run.")


if __name__ == "__main__":
    main()
