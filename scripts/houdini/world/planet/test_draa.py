"""draa.py: megadunes as phasor noise on the sphere. Run with the houdini-terrain venv: python -m pytest test_draa.py"""
import math
import sys
from pathlib import Path

import numpy as np
import pytest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import cube  # noqa: E402
import draa as DR  # noqa: E402
from backdrop import Chart  # noqa: E402

S = DR.settings()
R = 5232500.0
DUNE_SEA = (35.28912, 8.38646)


def lattice(lat, lon, cell, i0, i1, j0, j1):
    X, Z = np.meshgrid(np.arange(i0, i1) * cell, np.arange(j0, j1) * cell)
    return Chart(lat, lon, R).dirs(X, Z)


def read(d, cell, kind, toward=95.0, supply=1.0):
    n = d.reshape(-1, 3).shape[0]
    w = {k: np.full(n, 1.0 if k == kind else 0.0) for k in DR.KINDS}
    D = DR.field(d.reshape(-1, 3), cell, np.full(n, toward), w, np.full(n, supply), R, S)
    return {k: v.reshape(d.shape[:-1]) for k, v in D.items()}


@pytest.mark.parametrize("kind", DR.KINDS)
def test_a_function_of_position(kind):
    """Two windows of one lattice hold the same draa at the same points (no window, chart or batch in it)."""
    A = read(lattice(*DUNE_SEA, 50.0, -100, 100, -80, 80), 50.0, kind)
    B = read(lattice(*DUNE_SEA, 50.0, -37, 163, -11, 149), 50.0, kind)
    sa, sb = (slice(-11 + 80, 160), slice(-37 + 100, 200)), (slice(0, 91), slice(0, 137))
    for k in A:
        assert np.abs(A[k][sa] - B[k][sb]).max() < 1e-6, (kind, k)


@pytest.mark.parametrize("kind", DR.KINDS)
def test_spacing_heights_and_slopes(kind):
    """Crests wavelengthM apart (x spacingFromSupply at full supply, +- the wobble), heights under heightM, flanks
    gentler than the angle of repose (the dunes riding on them carry the slip faces)."""
    K = S["kinds"][kind]
    cell, n = 50.0, 640
    D = read(lattice(*DUNE_SEA, cell, -n // 2, n // 2, -n // 2, n // 2), cell, kind)
    h = D["h"]
    assert h.min() >= 0 and h.max() <= K["heightM"] * 1.0001
    gz, gx = np.gradient(h, cell)
    assert np.percentile(np.degrees(np.arctan(np.hypot(gx, gz))), 99) < 32.0
    spec = np.abs(np.fft.fftshift(np.fft.fft2(h - h.mean()))) ** 2
    f = np.fft.fftshift(np.fft.fftfreq(n, cell))
    FX, FZ = np.meshgrid(f, f)
    fr = np.hypot(FX, FZ)
    peak = fr.ravel()[np.argmax(np.where(fr.ravel() > 1 / 20000, spec.ravel(), 0))]
    lam = K["wavelengthM"] * K["spacingFromSupply"][1]
    assert 0.6 * lam < 1 / peak < 1.6 * lam, (kind, 1 / peak, lam)


def test_linear_ridges_run_along_the_drift():
    """Linear draa: the height's correlation runs much further along the drift (east here) than across it."""
    cell, n = 100.0, 512
    h = read(lattice(*DUNE_SEA, cell, -n // 2, n // 2, -n // 2, n // 2), cell, "linear_draa", toward=90.0)["h"]
    h = h - h.mean()
    lag = 10   # 1 km
    along = np.mean(h[:, lag:] * h[:, :-lag]) / np.mean(h * h)
    across = np.mean(h[lag:, :] * h[:-lag, :]) / np.mean(h * h)
    assert along > 0.6 and along > across + 0.5, (along, across)


def test_far_reads_are_the_mean_not_a_moire():
    """Read coarser than aliasTo of a wavelength, the draa are their mean height and corridor share everywhere."""
    K = S["kinds"]["linear_draa"]
    cell = K["wavelengthM"] * K["spacingFromSupply"][1] * (1 + S["spacingWobble"]) * S["aliasTo"] * 1.01
    D = read(lattice(*DUNE_SEA, cell, -50, 50, -50, 50), cell, "linear_draa")
    H = K["heightM"] * DR.ss(*S["heightFromSupply"], 1.0)
    assert np.allclose(D["h"], H * K["profileMean"], atol=1e-6)
    assert np.allclose(D["bare"], K["bareMean"], atol=1e-6)


def test_no_draa_without_their_weight():
    d = lattice(*DUNE_SEA, 100.0, -50, 50, -50, 50).reshape(-1, 3)
    n = d.shape[0]
    D = DR.field(d, 100.0, np.full(n, 90.0), {k: np.zeros(n) for k in DR.KINDS}, np.ones(n), R, S)
    assert np.all(D["h"] == 0) and np.all(D["weight"] == 0)
