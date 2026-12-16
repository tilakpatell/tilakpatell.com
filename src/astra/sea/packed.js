// The sea's eight fields packed for the GPU: per frame one draw turns h0 into two RGBA textures
// (multiple render targets), the Stockham passes (stockham.js) take each back to space, and a texel of
// the pair holds the height, its two slopes, the two sideways pushes and the three terms of their
// Jacobian. Two real fields ride one complex transform: if A and B are the spectra of real fields a
// and b, the inverse transform of A + iB is a + ib.
//
//   h0Texels(h0) → Float32Array(n·n·4): (h0(k), conj(h0(−k))) a texel, the shader's uH0
//   spectrumTexels(h0t, n, tile, t, depth, loop) → [A, B]: what SPECTRUM_FRAGMENT writes, in JavaScript
//     A = (height + i·slopeX, slopeY + i·pushX), B = (pushY + i·∂pushX/∂x, ∂pushY/∂y + i·∂pushX/∂y)
//   unpack(a, b, n, choppy) → { height, slopeX, slopeY, dispX, dispY, jacobian }: after the inverse passes
//   omegaOf(k, depth, loop) → ω, rounded to a whole number of turns in `loop` seconds when loop > 0, so the
//     sea repeats after `loop` and the shader's time can wrap there without losing float precision
//   SPECTRUM_FRAGMENT: GLSL 3 (uniforms uH0, uTime, uTile, uDepth (≤ 0: open ocean), uN, uLoop)

import { G } from './spectrum.js';

export function omegaOf(k, depth, loop = 0) {
  const w = Math.sqrt(G * k * (Number.isFinite(depth) && depth > 0 ? Math.tanh(Math.min(k * depth, 20)) : 1));
  if (!(loop > 0)) return w;
  const w0 = (2 * Math.PI) / loop;
  return Math.round(w / w0) * w0;
}

export function h0Texels({ re, im, n }) {
  const out = new Float32Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const at = y * n + x, neg = ((n - y) % n) * n + ((n - x) % n);
      out.set([re[at], im[at], re[neg], -im[neg]], 4 * at);
    }
  }
  return out;
}

export function spectrumTexels(h0t, n, tile, t, depth = Infinity, loop = 0) {
  const A = new Float64Array(n * n * 4), B = new Float64Array(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const at = y * n + x, p = 4 * at;
      const kx = ((2 * Math.PI) / tile) * (x < n / 2 ? x : x - n), ky = ((2 * Math.PI) / tile) * (y < n / 2 ? y : y - n);
      const k = Math.hypot(kx, ky), r = k > 0 ? 1 / k : 0;
      const w = omegaOf(k, depth, loop), c = Math.cos(w * t), s = Math.sin(w * t);
      // H = (h0(k) e^(iωt) + conj(h0(−k)) e^(−iωt)) / √2
      const hr = (h0t[p] * c - h0t[p + 1] * s + h0t[p + 2] * c + h0t[p + 3] * s) / Math.SQRT2;
      const hi = (h0t[p] * s + h0t[p + 1] * c - h0t[p + 2] * s + h0t[p + 3] * c) / Math.SQRT2;
      const ir = -hi, ii = hr; // i·H
      const sx = [kx * ir, kx * ii], sy = [ky * ir, ky * ii];
      const dx = [-kx * r * ir, -kx * r * ii], dy = [-ky * r * ir, -ky * r * ii];
      const dxx = [kx * kx * r * hr, kx * kx * r * hi], dyy = [ky * ky * r * hr, ky * ky * r * hi], dxy = [kx * ky * r * hr, kx * ky * r * hi];
      // C = A + iB = (Ar − Bi, Ai + Br)
      A.set([hr - sx[1], hi + sx[0], sy[0] - dx[1], sy[1] + dx[0]], p);
      B.set([dy[0] - dxx[1], dy[1] + dxx[0], dyy[0] - dxy[1], dyy[1] + dxy[0]], p);
    }
  }
  return [A, B];
}

export function unpack(a, b, n, choppy = 0) {
  const N = n * n, f = (len = N) => new Float64Array(len);
  const out = { height: f(), slopeX: f(), slopeY: f(), dispX: f(), dispY: f(), jacobian: f() };
  for (let i = 0; i < N; i++) {
    out.height[i] = a[4 * i];
    out.slopeX[i] = a[4 * i + 1];
    out.slopeY[i] = a[4 * i + 2];
    out.dispX[i] = choppy * a[4 * i + 3];
    out.dispY[i] = choppy * b[4 * i];
    out.jacobian[i] = (1 + choppy * b[4 * i + 1]) * (1 + choppy * b[4 * i + 2]) - (choppy * b[4 * i + 3]) ** 2;
  }
  return out;
}

export const SPECTRUM_FRAGMENT = `precision highp float;
uniform highp sampler2D uH0;
uniform float uTime,uTile,uDepth,uN,uLoop;
layout(location=0) out vec4 outA;
layout(location=1) out vec4 outB;
vec2 cmul(vec2 a,vec2 b){return vec2(a.x*b.x-a.y*b.y,a.x*b.y+a.y*b.x);}
void main(){
 ivec2 at=ivec2(gl_FragCoord.xy);
 vec2 idx=vec2(at);
 idx-=uN*step(uN*.5,idx);
 vec2 k=6.283185307179586*idx/uTile;
 float kl=length(k),r=kl>0.?1./kl:0.;
 float w=sqrt(9.81*kl*(uDepth>0.?tanh(min(kl*uDepth,20.)):1.));
 if(uLoop>0.){float w0=6.283185307179586/uLoop;w=floor(w/w0+.5)*w0;}
 vec4 h=texelFetch(uH0,at,0);
 vec2 e=vec2(cos(w*uTime),sin(w*uTime));
 vec2 H=(cmul(h.xy,e)+cmul(h.zw,vec2(e.x,-e.y)))*.7071067811865476;
 vec2 iH=vec2(-H.y,H.x);
 vec2 sx=k.x*iH,sy=k.y*iH,dx=-k.x*r*iH,dy=-k.y*r*iH;
 vec2 dxx=k.x*k.x*r*H,dyy=k.y*k.y*r*H,dxy=k.x*k.y*r*H;
 outA=vec4(H.x-sx.y,H.y+sx.x,sy.x-dx.y,sy.y+dx.x);
 outB=vec4(dy.x-dxx.y,dy.y+dxx.x,dyy.x-dxy.y,dyy.y+dxy.x);
}`;
