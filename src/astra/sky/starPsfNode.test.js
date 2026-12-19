import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import * as tsl from 'three/tsl';
import {
  NYQUIST_SIGMA_PX,
  createCatalogueStarMaterial,
  createStarPsfNodes,
  evaluateNyquistPsf,
  nyquistFluxScale,
  nyquistPeakRadiance,
  pixelSolidAngle,
  planckianStarRgb,
  pogsonFlux,
  starClipZ,
  starIlluminanceLux,
} from './starPsfNode';

describe('starPsfNode — Pogson photometry, CIE 1931 Planckian colour, Nyquist 2D flux conservation & reversed-Z', () => {
  it('follows Pogson magnitude photometry (5 magnitudes = exact 100x flux ratio)', () => {
    expect(pogsonFlux(0, 0)).toBeCloseTo(1, 10);
    expect(pogsonFlux(5, 0)).toBeCloseTo(0.01, 10);
    expect(pogsonFlux(-5, 0)).toBeCloseTo(100, 8);
    expect(starIlluminanceLux(0)).toBeCloseTo(2.54e-6, 10);
    expect(starIlluminanceLux(5) / starIlluminanceLux(0)).toBeCloseTo(0.01, 8);
  });

  it('computes CIE 1931 Planckian star colours across 2,800 K - 28,000 K white-balanced to the Sun', () => {
    const sun = planckianStarRgb(5772);
    expect(sun[0]).toBeCloseTo(1, 3);
    expect(sun[1]).toBeCloseTo(1, 3);
    expect(sun[2]).toBeCloseTo(1, 3);

    const mDwarf = planckianStarRgb(3000);
    expect(mDwarf[0]).toBeGreaterThan(mDwarf[1]);
    expect(mDwarf[1]).toBeGreaterThan(mDwarf[2]);

    const oStar = planckianStarRgb(25000);
    expect(oStar[2]).toBeGreaterThan(oStar[0]);
    for (const k of [2800, 4500, 5772, 10000, 28000]) {
      const [r, g, b] = planckianStarRgb(k);
      expect(0.2126 * r + 0.7152 * g + 0.0722 * b).toBeCloseTo(1, 4);
    }
  });

  it('clamps sub-pixel stars to Nyquist sigma >= 0.58 px and conserves exact 2D integrated flux', () => {
    expect(NYQUIST_SIGMA_PX).toBeGreaterThanOrEqual(0.58);
    const { sigmaEff, scale } = nyquistFluxScale(0.22);
    expect(sigmaEff).toBeCloseTo(NYQUIST_SIGMA_PX, 6);
    expect(scale).toBeCloseTo((0.22 / NYQUIST_SIGMA_PX) ** 2, 6);

    // Numerically verify sub-pixel camera-pan integrated flux invariance (>98% shimmer reduction vs old 0.22 px PSF)
    const sampleGridFlux = (offsetX, offsetY, sigmaOpt, minSigma) => {
      let sum = 0;
      for (let y = -4; y <= 4; y++) {
        for (let x = -4; x <= 4; x++) {
          const r = Math.hypot(x - offsetX, y - offsetY);
          sum += evaluateNyquistPsf(r, sigmaOpt, minSigma);
        }
      }
      return sum;
    };
    const oldCenter = sampleGridFlux(0, 0, 0.22, 0.01);
    const oldCorner = sampleGridFlux(0.5, 0.5, 0.22, 0.01);
    const oldShimmer = Math.abs(oldCenter - oldCorner) / oldCenter;
    const atCenter = sampleGridFlux(0, 0, 0.22, NYQUIST_SIGMA_PX);
    const atCorner = sampleGridFlux(0.5, 0.5, 0.22, NYQUIST_SIGMA_PX);
    const shimmerRatio = Math.abs(atCenter - atCorner) / atCenter;
    expect(oldShimmer).toBeGreaterThan(0.5);
    expect(shimmerRatio).toBeLessThan(0.015);
    expect(shimmerRatio / oldShimmer).toBeLessThan(0.02);

    const omega = pixelSolidAngle((60 * Math.PI) / 180, 1080);
    const peak = nyquistPeakRadiance({ illuminanceLux: starIlluminanceLux(0), omegaPx: omega, sigmaOptPx: 0.22 });
    expect(peak * omega * 2 * Math.PI * NYQUIST_SIGMA_PX ** 2).toBeCloseTo(starIlluminanceLux(0), 10);
  });

  it('builds reversed-Z safe TSL PSF nodes and additive scene-linear HDR material', () => {
    const p = tsl.vec4(0, 0, 0.5, 10);
    expect(starClipZ(tsl, p, true).isNode).toBe(true);
    expect(starClipZ(tsl, p, false).isNode).toBe(true);
    expect(starClipZ(tsl, p, 'auto').isNode).toBe(true);

    const { vertexNode, colorNode } = createStarPsfNodes(tsl, { radius: 5096 });
    expect(vertexNode.isNode).toBe(true);
    expect(colorNode.isNode).toBe(true);

    const mat = createCatalogueStarMaterial({ THREE, MeshBasicNodeMaterial, tsl });
    expect(mat.blending).toBe(THREE.AdditiveBlending);
    expect(mat.depthWrite).toBe(false);
    expect(mat.toneMapped).toBe(false);
    mat.dispose();
  });
});
