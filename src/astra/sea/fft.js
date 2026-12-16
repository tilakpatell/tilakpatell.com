// The fast Fourier transform the sea's tiles are made with: radix-2, in place, on separate real and
// imaginary arrays. The CPU reference for the GPU's butterfly passes, and what the walker's height
// is read from where the picture and collision must agree.
//
//   fft(re, im, sign) → transforms re, im in place: X[k] = Σ x[j] e^(sign 2πi jk / n), no 1/n
//   fft2(re, im, n, sign) → the same over an n × n grid stored row by row (rows, then columns)

export function fft(re, im, sign) {
  const n = re.length;
  if (n & (n - 1)) throw new Error(`fft: length ${n} is not a power of two`);
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (sign * 2 * Math.PI) / len, wr = Math.cos(a), wi = Math.sin(a), half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let j = 0; j < half; j++) {
        const p = i + j, q = p + half;
        const tr = re[q] * cr - im[q] * ci, ti = re[q] * ci + im[q] * cr;
        re[q] = re[p] - tr; im[q] = im[p] - ti;
        re[p] += tr; im[p] += ti;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
}

export function fft2(re, im, n, sign) {
  const rRe = new Float64Array(n), rIm = new Float64Array(n);
  for (let y = 0; y < n; y++) {
    const o = y * n;
    for (let x = 0; x < n; x++) { rRe[x] = re[o + x]; rIm[x] = im[o + x]; }
    fft(rRe, rIm, sign);
    for (let x = 0; x < n; x++) { re[o + x] = rRe[x]; im[o + x] = rIm[x]; }
  }
  for (let x = 0; x < n; x++) {
    for (let y = 0; y < n; y++) { rRe[y] = re[y * n + x]; rIm[y] = im[y * n + x]; }
    fft(rRe, rIm, sign);
    for (let y = 0; y < n; y++) { re[y * n + x] = rRe[y]; im[y * n + x] = rIm[y]; }
  }
}
