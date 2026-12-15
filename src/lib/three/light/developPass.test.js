import { describe, expect, it } from 'vitest';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { OutputShader } from 'three/examples/jsm/shaders/OutputShader.js';
import { ROWS, VEIL } from './develop';
import { createVeil, developOutput, developShader } from './developPass';

// a renderer that records where each full-screen draw went
function recorder() {
  const drawn = [];
  let target = null;
  return {
    drawn,
    toneMapping: 0,
    toneMappingExposure: 1,
    outputColorSpace: 'srgb',
    setRenderTarget: (t) => (target = t),
    render: (mesh) => drawn.push({ to: target, material: mesh.material }),
    clear() {},
  };
}

describe('three’s output shader, developing', () => {
  it('finds its three anchors in the shader three ships: the read, the varying and the encode', () => {
    const fs = developShader(OutputShader.fragmentShader);
    expect(fs).not.toBe(null);
    // the lens and the eye before the tone map, the grade after it and before the encode
    const at = (s) => fs.indexOf(s);
    expect(at('developVeil()')).toBeGreaterThan(0);
    expect(at('developLocal( gl_FragColor.rgb, dvMean, toneMappingExposure )')).toBeGreaterThan(at('gl_FragColor = texture2D( tDiffuse, vUv );'));
    expect(at('developLocal( gl_FragColor.rgb, dvMean, toneMappingExposure )')).toBeLessThan(at('#ifdef LINEAR_TONE_MAPPING'));
    expect(at('developGrade( gl_FragColor.rgb )')).toBeGreaterThan(at('CustomToneMapping( gl_FragColor.rgb )'));
    expect(at('developGrade( gl_FragColor.rgb )')).toBeLessThan(at('sRGBTransferOETF'));
  });

  it('leaves a shader it does not know alone', () => {
    expect(developShader('void main() { gl_FragColor = vec4(1.0); }')).toBe(null);
    expect(developShader(undefined)).toBe(null);
    const pass = { material: { fragmentShader: 'void main() {}' }, uniforms: {} };
    expect(developOutput(pass, { level: 'low' })).toBe(pass);
    expect(pass.develop).toBeUndefined();
  });
});

describe('the veil’s chain', () => {
  it('starts at the level’s share of the drawn size and halves down to the neighbourhood’s level', () => {
    for (const level of ['ultra', 'high', 'mid', 'low']) {
      const chain = createVeil(level);
      chain.setSize(1920, 1080);
      const row = ROWS[level];
      expect([chain.veil.image.width, chain.veil.image.height]).toEqual([1920 * row.first, 1080 * row.first]);
      expect(chain.mean.image.height).toBe(Math.ceil(1080 / 32));
      expect(chain.step.x).toBeCloseTo(1 / (1920 * row.first), 12);
      chain.dispose();
    }
  });

  it('draws down every level and up to the first, and never to the screen', () => {
    for (const level of ['ultra', 'low']) {
      const row = ROWS[level];
      const chain = createVeil(level);
      chain.setSize(640, 360);
      const r = recorder();
      chain.render(r, {});
      const levels = Math.max(row.mips, row.local + 1);
      expect(r.drawn.length).toBe(levels + row.mips - 1);
      expect(r.drawn.every((d) => d.to !== null)).toBe(true);
      // (the last draw is the veil the output reads)
      expect(r.drawn.at(-1).to.texture).toBe(chain.veil);
      chain.dispose();
    }
  });
});

describe('an output pass asked to develop', () => {
  it('draws its chain, then itself with the veil and the mean in hand', () => {
    const pass = developOutput(new OutputPass(), { level: 'low' });
    pass.setSize(640, 360);
    pass.renderToScreen = true;
    const r = recorder();
    const read = { texture: {} };
    pass.render(r, null, read);
    expect(r.drawn.at(-1).to).toBe(null);
    expect(r.drawn.at(-1).material).toBe(pass.material);
    expect(pass.uniforms.tVeil.value).toBe(pass.develop.veil);
    expect(pass.uniforms.tMean.value).toBe(pass.develop.mean);
    expect(pass.uniforms.tDiffuse.value).toBe(read.texture);
    expect(pass.uniforms.uDevelop.value.toArray()).toEqual([VEIL, 0, 1, 1]);
    expect(pass.developMaterials.length).toBe(3);
    pass.dispose();
  });

  it('reads the veil through the tent where the level’s row says, and leaves a part out only when a check asks', () => {
    const high = developOutput(new OutputPass(), { level: 'high' });
    expect(high.uniforms.uDevelop.value.y).toBe(1);
    const bare = developOutput(new OutputPass(), { level: 'high', veil: 0, local: false, grade: false });
    expect(bare.uniforms.uDevelop.value.toArray()).toEqual([0, 1, 0, 0]);
    high.dispose();
    bare.dispose();
  });
});
