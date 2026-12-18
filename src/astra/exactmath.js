// The ground's own maths: fdlibm's sin, cos, tan, atan, atan2, asin, exp, log, log2 and log10, and V8's
// hypot, ported to JavaScript with + − × ÷, √ and bit operations alone, so they give the same bits in every
// engine and every version (docs/decisions/2026-12-16-one-world-per-seed.md, rule 4). Math's do not:
// Chromium 158 and Node 22 differ in the last bit of 11 of the 12 the ground calls, and a world's discrete
// choices (a river's receiver, a cell, a threshold) taken on those bits differ between players.
//
// These are fdlibm 5.3 (Sun, 1993: "Permission to use, copy, modify, and distribute this software is freely
// granted, provided that this notice is preserved"), as FreeBSD's msun and V8's ieee754.cc carry them. Each
// is under 1 ulp of the true value. Where V8 runs fdlibm itself (atan, exp, log, …: exactmath.test.js says
// which), these are its results bit for bit, so Node's worlds do not move.
//
// Beyond 2^20·π/2 the trigonometric functions reduce their argument exactly with BigInt arithmetic instead of
// fdlibm's table of 2/π (the same reduction, by other means; remPio2Big below).
//
// Pure: runs in Node, a page and a worker.
//
//   sin, cos, tan, atan, atan2, asin, exp, log, log2, log10 (x) → as Math's, with the same NaN, ±0 and ±∞
//   hypot(...values) → as V8's Math.hypot: scaled by the largest, Kahan-summed

const F64 = new Float64Array(1), U32 = new Uint32Array(F64.buffer);
F64[0] = 1;
if (U32[1] !== 0x3ff00000) throw new Error('exactmath: a big-endian platform: the word order needs swapping');
// high and low 32-bit words of a double (high signed, as fdlibm's __HI), and a double from them
const hi = (x) => { F64[0] = x; return U32[1] | 0; };
const lo = (x) => { F64[0] = x; return U32[0]; };
const words = (h, l) => { U32[1] = h; U32[0] = l; return F64[0]; };
const withLow = (x, l) => { F64[0] = x; U32[0] = l; return F64[0]; };
const withHigh = (x, h) => { F64[0] = x; U32[1] = h; return F64[0]; };

// ── atan, atan2 (s_atan.c, e_atan2.c)
const atanhi = [4.63647609000806093515e-01, 7.85398163397448278999e-01, 9.82793723247329054082e-01, 1.57079632679489655800e+00];
const atanlo = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17];
const aT = [3.33333333333329318027e-01, -1.99999999998764832476e-01, 1.42857142725034663711e-01, -1.11111104054623557880e-01,
  9.09088713343650656196e-02, -7.69187620504482999495e-02, 6.66107313738753120669e-02, -5.83357013379057348645e-02,
  4.97687799461593236017e-02, -3.65315727442169155270e-02, 1.62858201153657823623e-02];

export function atan(x) {
  const hx = hi(x), ix = hx & 0x7fffffff;
  let id;
  if (ix >= 0x44100000) {
    if (ix > 0x7ff00000 || (ix === 0x7ff00000 && lo(x) !== 0)) return x + x;
    return hx > 0 ? atanhi[3] + atanlo[3] : -atanhi[3] - atanlo[3];
  }
  if (ix < 0x3fdc0000) {
    if (ix < 0x3e400000) return x;
    id = -1;
  } else {
    x = Math.abs(x);
    if (ix < 0x3ff30000) {
      if (ix < 0x3fe60000) { id = 0; x = (2 * x - 1) / (2 + x); } else { id = 1; x = (x - 1) / (x + 1); }
    } else if (ix < 0x40038000) { id = 2; x = (x - 1.5) / (1 + 1.5 * x); } else { id = 3; x = -1 / x; }
  }
  const z = x * x, w = z * z;
  const s1 = z * (aT[0] + w * (aT[2] + w * (aT[4] + w * (aT[6] + w * (aT[8] + w * aT[10])))));
  const s2 = w * (aT[1] + w * (aT[3] + w * (aT[5] + w * (aT[7] + w * aT[9]))));
  if (id < 0) return x - x * (s1 + s2);
  const r = atanhi[id] - ((x * (s1 + s2) - atanlo[id]) - x);
  return hx < 0 ? -r : r;
}

const tiny = 1.0e-300, pi_o_4 = 7.8539816339744827900e-01, pi_o_2 = 1.5707963267948965580e+00;
const pi = 3.1415926535897931160e+00, pi_lo = 1.2246467991473531772e-16;

export function atan2(y, x) {
  const hx = hi(x), lx = lo(x), ix = hx & 0x7fffffff, hy = hi(y), ly = lo(y), iy = hy & 0x7fffffff;
  if ((ix | ((lx | ((-lx) >>> 0)) >>> 31)) >>> 0 > 0x7ff00000 || (iy | ((ly | ((-ly) >>> 0)) >>> 31)) >>> 0 > 0x7ff00000) return x + y;
  if (((hx - 0x3ff00000) | lx) === 0) return atan(y);
  let m = ((hy >> 31) & 1) | ((hx >> 30) & 2);
  if ((iy | ly) === 0) return m < 2 ? y : m === 2 ? pi + tiny : -pi - tiny;
  if ((ix | lx) === 0) return hy < 0 ? -pi_o_2 - tiny : pi_o_2 + tiny;
  if (ix === 0x7ff00000) {
    if (iy === 0x7ff00000) return [pi_o_4 + tiny, -pi_o_4 - tiny, 3 * pi_o_4 + tiny, -3 * pi_o_4 - tiny][m];
    return [0, -0, pi + tiny, -pi - tiny][m];
  }
  if (iy === 0x7ff00000) return hy < 0 ? -pi_o_2 - tiny : pi_o_2 + tiny;
  const k = (iy - ix) >> 20;
  let z;
  if (k > 60) { z = pi_o_2 + 0.5 * pi_lo; m &= 1; } else if (hx < 0 && k < -60) z = 0; else z = atan(Math.abs(y / x));
  switch (m) {
    case 0: return z;
    case 1: return -z;
    case 2: return pi - (z - pi_lo);
    default: return (z - pi_lo) - pi;
  }
}

// ── asin (e_asin.c)
const pio2_hi = 1.57079632679489655800e+00, pio2_lo = 6.12323399573676603587e-17, pio4_hi = 7.85398163397448278999e-01;
const pS0 = 1.66666666666666657415e-01, pS1 = -3.25565818622400915405e-01, pS2 = 2.01212532134862925881e-01,
  pS3 = -4.00555345006794114027e-02, pS4 = 7.91534994289814532176e-04, pS5 = 3.47933107596021167570e-05;
const qS1 = -2.40339491173441421878e+00, qS2 = 2.02094576023350569471e+00, qS3 = -6.88283971605453293030e-01, qS4 = 7.70381505559019352791e-02;

export function asin(x) {
  const hx = hi(x), ix = hx & 0x7fffffff;
  if (ix >= 0x3ff00000) {
    if (((ix - 0x3ff00000) | lo(x)) === 0) return x * pio2_hi + x * pio2_lo;
    return (x - x) / (x - x);
  }
  if (ix < 0x3fe00000) {
    if (ix < 0x3e400000) return x;
    const t = x * x;
    const p = t * (pS0 + t * (pS1 + t * (pS2 + t * (pS3 + t * (pS4 + t * pS5)))));
    const q = 1 + t * (qS1 + t * (qS2 + t * (qS3 + t * qS4)));
    return x + x * (p / q);
  }
  let w = 1 - Math.abs(x), t = w * 0.5;
  let p = t * (pS0 + t * (pS1 + t * (pS2 + t * (pS3 + t * (pS4 + t * pS5)))));
  let q = 1 + t * (qS1 + t * (qS2 + t * (qS3 + t * qS4)));
  const s = Math.sqrt(t);
  if (ix >= 0x3fef3333) {
    w = p / q;
    t = pio2_hi - (2 * (s + s * w) - pio2_lo);
  } else {
    w = withLow(s, 0);
    const c = (t - w * w) / (s + w), r = p / q;
    p = 2 * s * r - (pio2_lo - 2 * c);
    q = pio4_hi - 2 * w;
    t = pio4_hi - (p - q);
  }
  return hx > 0 ? t : -t;
}

// ── exp (e_exp.c)
const halF = [0.5, -0.5], o_threshold = 7.09782712893383973096e+02, u_threshold = -7.45133219101941108420e+02;
const ln2HI = [6.93147180369123816490e-01, -6.93147180369123816490e-01], ln2LO = [1.90821492927058770002e-10, -1.90821492927058770002e-10];
const invln2 = 1.44269504088896338700e+00;
const P1 = 1.66666666666666019037e-01, P2 = -2.77777777770155933842e-03, P3 = 6.61375632143793436117e-05,
  P4 = -1.65339022054652515390e-06, P5 = 4.13813679705723846039e-08;
const E = 2.718281828459045, twom1000 = 9.33263618503218878990e-302, two1023 = 8.98846567431157953865e+307;

export function exp(x) {
  let hx = hi(x);
  const xsb = (hx >>> 31) & 1;
  hx &= 0x7fffffff;
  let hiPart = 0, loPart = 0, k = 0;
  if (hx >= 0x40862e42) {
    if (hx >= 0x7ff00000) {
      if (((hx & 0xfffff) | lo(x)) !== 0) return x + x;
      return xsb === 0 ? x : 0;
    }
    if (x > o_threshold) return Infinity;
    if (x < u_threshold) return 0;
  }
  if (hx > 0x3fd62e42) {
    if (hx < 0x3ff0a2b2) {
      if (x === 1) return E;
      hiPart = x - ln2HI[xsb]; loPart = ln2LO[xsb]; k = 1 - xsb - xsb;
    } else {
      k = Math.trunc(invln2 * x + halF[xsb]);
      hiPart = x - k * ln2HI[0];
      loPart = k * ln2LO[0];
    }
    x = hiPart - loPart;
  } else if (hx < 0x3e300000) {
    return 1 + x;
  } else k = 0;
  const t = x * x;
  const twopk = k >= -1021 ? words((0x3ff00000 + (k << 20)) | 0, 0) : words((0x3ff00000 + ((k + 1000) << 20)) | 0, 0);
  const c = x - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
  if (k === 0) return 1 - ((x * c) / (c - 2) - x);
  const y = 1 - ((loPart - (x * c) / (2 - c)) - hiPart);
  if (k >= -1021) return k === 1024 ? y * 2 * two1023 : y * twopk;
  return y * twopk * twom1000;
}

// ── log, log2, log10 (e_log.c, e_log2.c, e_log10.c, k_log.h)
const ln2_hi = 6.93147180369123816490e-01, ln2_lo = 1.90821492927058770002e-10, two54 = 1.80143985094819840000e+16;
const Lg1 = 6.666666666666735130e-01, Lg2 = 3.999999999940941908e-01, Lg3 = 2.857142874366239149e-01, Lg4 = 2.222219843214978396e-01,
  Lg5 = 1.818357216161805012e-01, Lg6 = 1.531383769920937332e-01, Lg7 = 1.479819860511658591e-01;

export function log(x) {
  let hx = hi(x);
  const lx = lo(x);
  let k = 0;
  if (hx < 0x00100000) {
    if (((hx & 0x7fffffff) | lx) === 0) return -Infinity;
    if (hx < 0) return NaN;
    k -= 54; x *= two54; hx = hi(x);
  }
  if (hx >= 0x7ff00000) return x + x;
  k += (hx >> 20) - 1023;
  hx &= 0x000fffff;
  const i = (hx + 0x95f64) & 0x100000;
  x = withHigh(x, hx | (i ^ 0x3ff00000));
  k += i >> 20;
  const f = x - 1;
  if ((0x000fffff & (2 + hx)) < 3) {
    if (f === 0) return k === 0 ? 0 : k * ln2_hi + k * ln2_lo;
    const R = f * f * (0.5 - 0.33333333333333333 * f);
    return k === 0 ? f - R : k * ln2_hi - ((R - k * ln2_lo) - f);
  }
  const s = f / (2 + f), z = s * s, w = z * z;
  let ii = hx - 0x6147a;
  const j = 0x6b851 - hx;
  const t1 = w * (Lg2 + w * (Lg4 + w * Lg6)), t2 = z * (Lg1 + w * (Lg3 + w * (Lg5 + w * Lg7)));
  ii |= j;
  const R = t2 + t1;
  if (ii > 0) {
    const hfsq = 0.5 * f * f;
    return k === 0 ? f - (hfsq - s * (hfsq + R)) : k * ln2_hi - ((hfsq - (s * (hfsq + R) + k * ln2_lo)) - f);
  }
  return k === 0 ? f - s * (f - R) : k * ln2_hi - ((s * (f - R) - k * ln2_lo) - f);
}

function k_log1p(f) {
  const s = f / (2 + f), z = s * s, w = z * z;
  const t1 = w * (Lg2 + w * (Lg4 + w * Lg6)), t2 = z * (Lg1 + w * (Lg3 + w * (Lg5 + w * Lg7)));
  const R = t2 + t1, hfsq = 0.5 * f * f;
  return s * (hfsq + R);
}

// log2 and log10 share their reduction: x = 2^k (1 + f), then f's logarithm in two parts
function reduce(x, out) {
  let hx = hi(x);
  const lx = lo(x);
  let k = 0;
  if (hx < 0x00100000) {
    if (((hx & 0x7fffffff) | lx) === 0) return -Infinity;
    if (hx < 0) return NaN;
    k -= 54; x *= two54; hx = hi(x);
  }
  if (hx >= 0x7ff00000) return x + x;
  if (hx === 0x3ff00000 && lx === 0) return 0;
  k += (hx >> 20) - 1023;
  hx &= 0x000fffff;
  const i = (hx + 0x95f64) & 0x100000;
  x = withHigh(x, hx | (i ^ 0x3ff00000));
  k += i >> 20;
  const f = x - 1, hfsq = 0.5 * f * f, r = k_log1p(f);
  const h = withLow(f - hfsq, 0);
  out[0] = k; out[1] = h; out[2] = (f - h) - hfsq + r;
  return null;
}
const parts = [0, 0, 0];
const ivln2hi = 1.44269504072144627571e+00, ivln2lo = 1.67517131648865118353e-10;
const log10_2hi = 3.01029995663611771306e-01, log10_2lo = 3.69423907715893078616e-13;

export function log2(x) {
  const special = reduce(x, parts);
  if (special !== null) return special;
  const [y, h, l] = parts;
  let valHi = h * ivln2hi, valLo = (l + h) * ivln2lo + l * ivln2hi;
  const w = y + valHi;
  valLo += (y - w) + valHi;
  valHi = w;
  return valLo + valHi;
}

// (log10 is fdlibm 5.3's e_log10.c, through log, as V8 runs it; FreeBSD's later form differs by an ulp)
const ivln10 = 4.34294481903251816668e-01;
export function log10(x) {
  let hx = hi(x);
  const lx = lo(x);
  let k = 0;
  if (hx < 0x00100000) {
    if (((hx & 0x7fffffff) | lx) === 0) return -Infinity;
    if (hx < 0) return NaN;
    k -= 54; x *= two54; hx = hi(x);
  }
  if (hx >= 0x7ff00000) return x + x;
  k += (hx >> 20) - 1023;
  const i = (k >>> 31) & 1;
  hx = (hx & 0x000fffff) | ((0x3ff - i) << 20);
  const y = k + i;
  x = withHigh(x, hx);
  const z = y * log10_2lo + ivln10 * log(x);
  return z + y * log10_2hi;
}

// ── sin, cos, tan (s_sin.c, s_cos.c, s_tan.c, k_sin.c, k_cos.c, k_tan.c, e_rem_pio2.c)
const S1 = -1.66666666666666324348e-01, S2 = 8.33333333332248946124e-03, S3 = -1.98412698298579493134e-04,
  S4 = 2.75573137070700676789e-06, S5 = -2.50507602534068634195e-08, S6 = 1.58969099521155010221e-10;
function kSin(x, y, iy) {
  const z = x * x, v = z * x, r = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)));
  return iy === 0 ? x + v * (S1 + z * r) : x - ((z * (0.5 * y - v * r) - y) - v * S1);
}
const C1 = 4.16666666666666019037e-02, C2 = -1.38888888888741095749e-03, C3 = 2.48015872894767294178e-05,
  C4 = -2.75573143513906633035e-07, C5 = 2.08757232129817482790e-09, C6 = -1.13596475577881948265e-11;
function kCos(x, y) {
  const z = x * x, w = z * z;
  const r = z * (C1 + z * (C2 + z * C3)) + w * w * (C4 + z * (C5 + z * C6));
  const hz = 0.5 * z, a = 1 - hz;
  return a + (((1 - a) - hz) + (z * r - x * y));
}
const T = [3.33333333333334091986e-01, 1.33333333333201242699e-01, 5.39682539762260521377e-02, 2.18694882948595424599e-02,
  8.86323982359930005737e-03, 3.59207910759131235356e-03, 1.45620945432529025516e-03, 5.88041240820264096874e-04,
  2.46463134818469906812e-04, 7.81794442939557092300e-05, 7.14072491382608190305e-05, -1.85586374855275456654e-05,
  2.59073051863633712884e-05];
const pio4 = 7.85398163397448278999e-01, pio4lo = 3.06161699786838301793e-17;
function kTan(x, y, iy) {
  const hx = hi(x), ix = hx & 0x7fffffff;
  if (ix < 0x3e300000 && Math.trunc(x) === 0) {
    if (((ix | lo(x)) | (iy + 1)) === 0) return 1 / Math.abs(x);
    if (iy === 1) return x;
    const w = x + y, z = withLow(w, 0), v = y - (z - x), a = -1 / w, t = withLow(a, 0), s = 1 + t * z;
    return t + a * (s + t * v);
  }
  const big = ix >= 0x3fe59428;
  if (big) {
    if (hx < 0) { x = -x; y = -y; }
    const z = pio4 - x, w = pio4lo - y;
    x = z + w; y = 0;
  }
  const z = x * x, w = z * z;
  let r = T[1] + w * (T[3] + w * (T[5] + w * (T[7] + w * (T[9] + w * T[11]))));
  let v = z * (T[2] + w * (T[4] + w * (T[6] + w * (T[8] + w * (T[10] + w * T[12])))));
  const s = z * x;
  r = y + z * (s * (r + v) + y);
  r += T[0] * s;
  const ww = x + r;
  if (big) {
    v = iy;
    return (1 - ((hx >> 30) & 2)) * (v - 2 * (x - (ww * ww / (ww + v) - r)));
  }
  if (iy === 1) return ww;
  const zz = withLow(ww, 0);
  v = r - (zz - x);
  const a = -1 / ww, t = withLow(a, 0), ss = 1 + t * zz;
  return t + a * (ss + t * v);
}

const invpio2 = 6.36619772367581382433e-01, pio2_1 = 1.57079632673412561417e+00, pio2_1t = 6.07710050650619224932e-11,
  pio2_2 = 6.07710050630396597660e-11, pio2_2t = 2.02226624879595063154e-21, pio2_3 = 2.02226624871116645580e-21,
  pio2_3t = 8.47842766036889956997e-32;
const npio2_hw = [0x3ff921fb, 0x400921fb, 0x4012d97c, 0x401921fb, 0x401f6a7a, 0x4022d97c, 0x4025fdbb, 0x402921fb,
  0x402c463a, 0x402f6a7a, 0x4031475c, 0x4032d97c, 0x40346b9c, 0x4035fdbb, 0x40378fdb, 0x403921fb,
  0x403ab41b, 0x403c463a, 0x403dd85a, 0x403f6a7a, 0x40407e4c, 0x4041475c, 0x4042106c, 0x4042d97c,
  0x4043a28c, 0x40446b9c, 0x404534ac, 0x4045fdbb, 0x4046c6cb, 0x40478fdb, 0x404858eb, 0x404921fb];
const Y = [0, 0];
// x − n·π/2 as Y[0] + Y[1], returning n (fdlibm 5.3's __ieee754_rem_pio2, as V8 runs it, below 2^20·π/2)
function remPio2(x) {
  const hx = hi(x), ix = hx & 0x7fffffff;
  if (ix <= 0x3fe921fb) { Y[0] = x; Y[1] = 0; return 0; }
  if (ix < 0x4002d97c) {
    let z;
    if (hx > 0) {
      z = x - pio2_1;
      if (ix !== 0x3ff921fb) { Y[0] = z - pio2_1t; Y[1] = (z - Y[0]) - pio2_1t; } else { z -= pio2_2; Y[0] = z - pio2_2t; Y[1] = (z - Y[0]) - pio2_2t; }
      return 1;
    }
    z = x + pio2_1;
    if (ix !== 0x3ff921fb) { Y[0] = z + pio2_1t; Y[1] = (z - Y[0]) + pio2_1t; } else { z += pio2_2; Y[0] = z + pio2_2t; Y[1] = (z - Y[0]) + pio2_2t; }
    return -1;
  }
  if (ix <= 0x413921fb) {
    const t = Math.abs(x);
    const n = Math.trunc(t * invpio2 + 0.5), fn = n;
    let r = t - fn * pio2_1, w = fn * pio2_1t;
    if (n < 32 && ix !== npio2_hw[n - 1]) {
      Y[0] = r - w;
    } else {
      const j = ix >> 20;
      Y[0] = r - w;
      let i = j - ((hi(Y[0]) >> 20) & 0x7ff);
      if (i > 16) {
        let tt = r;
        w = fn * pio2_2; r = tt - w; w = fn * pio2_2t - ((tt - r) - w); Y[0] = r - w;
        i = j - ((hi(Y[0]) >> 20) & 0x7ff);
        if (i > 49) { tt = r; w = fn * pio2_3; r = tt - w; w = fn * pio2_3t - ((tt - r) - w); Y[0] = r - w; }
      }
    }
    Y[1] = (r - Y[0]) - w;
    if (hx < 0) { Y[0] = -Y[0]; Y[1] = -Y[1]; return -n; }
    return n;
  }
  if (ix >= 0x7ff00000) { Y[0] = Y[1] = x - x; return 0; }
  return remPio2Big(x);
}

// Beyond 2^20·π/2, x is reduced exactly in BigInt arithmetic (exact in every engine), with 2/π and π/2 to
// 1,200 bits from Machin's formula, made once as the module loads (fdlibm uses a table of 2/π's bits,
// __kernel_rem_pio2: the same reduction, by other means). n is returned mod 8, the remainder as Y[0] + Y[1].
const BITS = 1200n, UNIT = 1n << BITS;
function arctanInverse(k) {
  const k2 = k * k;
  let term = UNIT / k, sum = term, n = 1n, sign = -1n;
  while (term !== 0n) { term /= k2; n += 2n; sum += sign * (term / n); sign = -sign; }
  return sum;
}
const PI_BIG = 16n * arctanInverse(5n) - 4n * arctanInverse(239n);
const TWO_OVER_PI = (2n * UNIT * UNIT) / PI_BIG, PI_OVER_2 = PI_BIG / 2n;
const pow2 = (k) => (k >= -1022 ? words((k + 1023) << 20, 0) : words((k + 1023 + 54) << 20, 0) * words((1023 - 54) << 20, 0));
// a BigInt q times 2^-s, as the nearest double, and what is left over (q − that), both BigInt-exact
function toDouble(q, s) {
  if (q === 0n) return [0, 0n];
  const neg = q < 0n, a = neg ? -q : q, len = BigInt(a.toString(2).length);
  const cut = len > 60n ? len - 60n : 0n;
  const top = Number(a >> cut);
  const v = (neg ? -top : top) * pow2(Number(cut - s));
  // the part of q that v stands for, exactly: top is a whole number (at most 2^60), so v = top·2^(cut − s)
  const back = (neg ? -BigInt(top) : BigInt(top)) << cut;
  return [v, q - back];
}
function remPio2Big(x) {
  const neg = x < 0, ax = Math.abs(x), hx = hi(ax), lx = lo(ax);
  const e = ((hx >>> 20) & 0x7ff) - 1075;
  const mant = (BigInt((hx & 0xfffff) | 0x100000) << 32n) | BigInt(lx);
  // ax·2/π = mant·2^e·TWO_OVER_PI·2^-BITS; its integer part n and fraction f
  const prod = mant * TWO_OVER_PI, shift = BITS - BigInt(e);
  let n = prod >> shift, f = prod - (n << shift);
  if (f >= (1n << (shift - 1n))) { n += 1n; f -= 1n << shift; }
  // the remainder ax − n·π/2 = f·2^-shift · π/2
  const rr = f * PI_OVER_2, s = shift + BITS;
  const [h, rest] = toDouble(rr, s);
  const [l] = toDouble(rest, s);
  const k = Number(n & 7n);
  if (neg) { Y[0] = -h; Y[1] = -l; return -k; }
  Y[0] = h; Y[1] = l;
  return k;
}

export function sin(x) {
  const ix = hi(x) & 0x7fffffff;
  if (ix < 0x3e400000) return x;
  if (ix <= 0x3fe921fb) return kSin(x, 0, 0);
  if (ix >= 0x7ff00000) return x - x;
  const n = remPio2(x);
  switch (n & 3) {
    case 0: return kSin(Y[0], Y[1], 1);
    case 1: return kCos(Y[0], Y[1]);
    case 2: return -kSin(Y[0], Y[1], 1);
    default: return -kCos(Y[0], Y[1]);
  }
}

export function cos(x) {
  const ix = hi(x) & 0x7fffffff;
  if (ix <= 0x3fe921fb) return kCos(x, 0);
  if (ix >= 0x7ff00000) return x - x;
  const n = remPio2(x);
  switch (n & 3) {
    case 0: return kCos(Y[0], Y[1]);
    case 1: return -kSin(Y[0], Y[1], 1);
    case 2: return -kCos(Y[0], Y[1]);
    default: return kSin(Y[0], Y[1], 1);
  }
}

export function tan(x) {
  const ix = hi(x) & 0x7fffffff;
  if (ix <= 0x3fe921fb) return kTan(x, 0, 1);
  if (ix >= 0x7ff00000) return x - x;
  const n = remPio2(x);
  return kTan(Y[0], Y[1], 1 - ((n & 1) << 1));
}

// ── hypot (V8's builtin: the largest first, then a Kahan sum of the squares scaled by it)
export function hypot(...values) {
  let max = 0, nan = false;
  const abs = values.map((v) => {
    const a = Math.abs(+v);
    if (a !== a) nan = true; else if (a > max) max = a;
    return a;
  });
  if (max === Infinity) return Infinity;
  if (nan) return NaN;
  if (max === 0) return 0;
  let sum = 0, compensation = 0;
  for (const a of abs) {
    const n = a / max, summand = n * n - compensation, preliminary = sum + summand;
    compensation = (preliminary - sum) - summand;
    sum = preliminary;
  }
  return Math.sqrt(sum) * max;
}
