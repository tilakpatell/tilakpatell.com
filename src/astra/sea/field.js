// A tile of sea by inverse FFT (Tessendorf, "Simulating Ocean Water", 2001): a random draw of the
// spectrum at t = 0 on the tile's wavenumbers, turned forward in time by each wave's own dispersion.
// The tile wraps exactly: every wavenumber is a whole number of cycles across it. One seed gives one
// sea on every machine (a hash of the seed and the wavenumber's address, never an order of calls).
//
//   initialSpectrum(sea, { n, size, seed }) → { re, im, omega, kx, ky, n, size }: h0(k), with
//     E|h0(k)|² = Ψ(k) Δk², Ψ(k) = S(ω) D(θ) (dω/dk) / k, so Σ|h0|² is the sea's variance within the tile's band
//   seaField(h0, t, { choppy }) → { height, slopeX, slopeY, dispX, dispY, jacobian, maxImaginary }, n × n
//     row by row (x across, y down the rows), metres: the height, its gradient, the sideways push that
//     sharpens crests (λ = choppy) and the Jacobian of that push, below zero where the surface folds (foam)
//
// sea: { windMs, fetchM, heading (rad, the way the wind blows, 0 = +x), depth (m, Infinity open) }

import { fft2 } from './fft.js';
import { dispersion, groupSpeed, jonswap, jonswapPeak, spreading } from './spectrum.js';

// a uniform in (0, 1) from integers alone (murmur3's finaliser)
function unit(seed, a, b, c) {
  let h = (Math.imul(seed | 0, 0x9e3779b1) ^ Math.imul(a | 0, 0x85ebca6b) ^ Math.imul(b | 0, 0xc2b2ae35) ^ Math.imul(c | 0, 0x27d4eb2f)) >>> 0;
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return ((h >>> 0) + 0.5) / 4294967296;
}

export function initialSpectrum(sea, { n, size, seed = 0 }) {
  const { heading = 0, depth = Infinity } = sea;
  const re = new Float64Array(n * n), im = new Float64Array(n * n), omega = new Float64Array(n * n);
  const kxs = new Float64Array(n * n), kys = new Float64Array(n * n);
  const dk = (2 * Math.PI) / size, wp = jonswapPeak(sea);
  for (let y = 0; y < n; y++) {
    const j = y < n / 2 ? y : y - n;
    for (let x = 0; x < n; x++) {
      const i = x < n / 2 ? x : x - n, at = y * n + x;
      const kx = i * dk, ky = j * dk, k = Math.hypot(kx, ky);
      kxs[at] = kx;
      kys[at] = ky;
      // no mean level, and no wave on the Nyquist row or column (its -k is itself, so it could not be real)
      if (k === 0 || x === n / 2 || y === n / 2) continue;
      const w = dispersion(k, depth);
      omega[at] = w;
      const psi = (jonswap(w, sea) * spreading(Math.atan2(ky, kx), heading, w / wp) * groupSpeed(k, depth)) / k;
      const amp = Math.sqrt((psi * dk * dk) / 2);
      // Box–Muller from the wavenumber's own address
      const u1 = unit(seed, i, j, 1), u2 = unit(seed, i, j, 2), r = Math.sqrt(-2 * Math.log(u1));
      re[at] = amp * r * Math.cos(2 * Math.PI * u2);
      im[at] = amp * r * Math.sin(2 * Math.PI * u2);
    }
  }
  return { re, im, omega, kx: kxs, ky: kys, n, size };
}

export function seaField(h0, t, { choppy = 0 } = {}) {
  const { n, re, im, omega, kx, ky } = h0;
  const N = n * n;
  // H(k, t) = (h0(k) e^(iωt) + conj(h0(-k)) e^(-iωt)) / √2: real in space, and E|H|² = E|h0|²
  const hRe = new Float64Array(N), hIm = new Float64Array(N);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const at = y * n + x, neg = ((n - y) % n) * n + ((n - x) % n);
      const c = Math.cos(omega[at] * t), s = Math.sin(omega[at] * t);
      const aRe = re[at] * c - im[at] * s, aIm = re[at] * s + im[at] * c;
      const bRe = re[neg] * c - im[neg] * s, bIm = -(re[neg] * s + im[neg] * c); // conj(h0(-k)) e^(-iωt)
      hRe[at] = (aRe + bRe) / Math.SQRT2;
      hIm[at] = (aIm + bIm) / Math.SQRT2;
    }
  }
  // each field is H times a factor of k, transformed back: factor (fr + i fi)
  const transform = (factor) => {
    const oRe = new Float64Array(N), oIm = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const [fr, fi] = factor(kx[i], ky[i], Math.hypot(kx[i], ky[i]));
      oRe[i] = hRe[i] * fr - hIm[i] * fi;
      oIm[i] = hRe[i] * fi + hIm[i] * fr;
    }
    fft2(oRe, oIm, n, 1);
    return [oRe, oIm];
  };
  const [height, heightIm] = transform(() => [1, 0]);
  let maxImaginary = 0;
  for (let i = 0; i < N; i++) maxImaginary = Math.max(maxImaginary, Math.abs(heightIm[i]));
  const [slopeX] = transform((x) => [0, x]);
  const [slopeY] = transform((_, y) => [0, y]);
  const dispX = new Float64Array(N), dispY = new Float64Array(N), jacobian = new Float64Array(N).fill(1);
  if (choppy) {
    const [dx] = transform((x, _, k) => [0, k ? -x / k : 0]);
    const [dy] = transform((_, y, k) => [0, k ? -y / k : 0]);
    const [dxx] = transform((x, _, k) => [k ? (x * x) / k : 0, 0]);
    const [dyy] = transform((_, y, k) => [k ? (y * y) / k : 0, 0]);
    const [dxy] = transform((x, y, k) => [k ? (x * y) / k : 0, 0]);
    for (let i = 0; i < N; i++) {
      dispX[i] = choppy * dx[i];
      dispY[i] = choppy * dy[i];
      jacobian[i] = (1 + choppy * dxx[i]) * (1 + choppy * dyy[i]) - (choppy * dxy[i]) ** 2;
    }
  }
  return { height, slopeX, slopeY, dispX, dispY, jacobian, maxImaginary };
}
