// The sea's FFT as the GPU runs it: a Stockham radix-2 transform, one pass a fragment shader draw,
// each output texel reading two input texels and needing no bit reversal. A texel holds two complex
// numbers (RGBA = re₀, im₀, re₁, im₁), so one transform turns two fields at once. The JavaScript here
// is the reference the shader text is held to (stockham.test.js against fft.js's fft2).
//
//   passes(n) → [{ axis, size }]: log2 n passes along x, then log2 n along y
//   stockhamTexel(read, x, y, n, pass, sign) → [re₀, im₀, re₁, im₁]: what one texel of one pass writes
//   stockham2(texels, n, sign) → Float64Array(n·n·4): every pass, ping-ponged, as the GPU would
//   STOCKHAM_FRAGMENT: the pass as GLSL 3 (uniforms uInput, uSize, uSubtransform, uAxis, uSign)

export function passes(n) {
  const out = [];
  for (const axis of [0, 1]) for (let size = 2; size <= n; size *= 2) out.push({ axis, size });
  return out;
}

export function stockhamTexel(read, x, y, n, { axis, size }, sign) {
  const index = axis === 0 ? x : y;
  const even = Math.floor(index / size) * (size / 2) + (index % (size / 2)), odd = even + n / 2;
  const a = axis === 0 ? read(even, y) : read(x, even);
  const b = axis === 0 ? read(odd, y) : read(x, odd);
  const t = (sign * 2 * Math.PI * index) / size, c = Math.cos(t), s = Math.sin(t);
  return [a[0] + c * b[0] - s * b[1], a[1] + s * b[0] + c * b[1], a[2] + c * b[2] - s * b[3], a[3] + s * b[2] + c * b[3]];
}

export function stockham2(texels, n, sign) {
  let src = Float64Array.from(texels), dst = new Float64Array(texels.length);
  for (const pass of passes(n)) {
    const read = (x, y) => { const i = 4 * (y * n + x); return [src[i], src[i + 1], src[i + 2], src[i + 3]]; };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) dst.set(stockhamTexel(read, x, y, n, pass, sign), 4 * (y * n + x));
    [src, dst] = [dst, src];
  }
  return src;
}

export const STOCKHAM_FRAGMENT = `precision highp float;
uniform highp sampler2D uInput;
uniform float uSize,uSubtransform,uSign;
uniform int uAxis;
out vec4 result;
void main(){
 vec2 at=floor(gl_FragCoord.xy);
 float index=uAxis==0?at.x:at.y;
 float even=floor(index/uSubtransform)*(uSubtransform*.5)+mod(index,uSubtransform*.5);
 ivec2 e=uAxis==0?ivec2(int(even),int(at.y)):ivec2(int(at.x),int(even));
 ivec2 o=uAxis==0?ivec2(int(even+uSize*.5),int(at.y)):ivec2(int(at.x),int(even+uSize*.5));
 vec4 a=texelFetch(uInput,e,0),b=texelFetch(uInput,o,0);
 float t=uSign*6.283185307179586*index/uSubtransform;
 vec2 w=vec2(cos(t),sin(t));
 result=a+vec4(w.x*b.x-w.y*b.y,w.y*b.x+w.x*b.y,w.x*b.z-w.y*b.w,w.y*b.z+w.x*b.w);
}`;
