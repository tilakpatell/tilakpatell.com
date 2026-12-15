// The developed frame on the classic renderer: ./develop.js's numbers drawn
// in a composer's output pass (the runtime's chain, src/runtime/webgl.js,
// `{ kind: 'output', develop: { level } }`). The pass that maps tone and
// encodes also lays the lens's veil over the frame, opens and closes the
// exposure by the neighbourhood, and grades the mapped picture: one more
// draw is not spent on any of them.
//
// Before it draws, the frame is taken down a chain of mips (lib/three/
// bloomChain's thirteen taps, the first level weighed against lone hot
// pixels) and brought back up by the tent, each level at its weight, to the
// first level's size. The last draw reads that once (or through the tent,
// where the level's row says), and one coarse level as the neighbourhood's
// mean. What a level draws is ./develop.js's ROWS: every level has all of
// it; a weaker chip's chain starts smaller and reaches less far.
//
//   createVeil(level) → { veil, mean, step, setSize(w, h), render(renderer, texture), materials, dispose(),
//     meter() (the frame's cells drawn and read back after the next render, one read at a time),
//     light (the last frame read: its weighted mean light, log2, ./develop.js's frameLight; null till then) }
//   developOutput(pass, { level, veil, local, grade }) → pass: three's OutputPass (or the runtime's
//     dithered one), developing; `veil` the share scattered (0: none), `local` and `grade` false to
//     leave either out (a check's before and after; a world always has both)
//   developShader(fragmentShader) → the output shader with the develop in it, or null where three's
//     is not as expected

import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { DOWN_FRAG, FIRST_FRAG, UP_FRAG, VERT, bloomWeights } from '../bloomChain';
import { DEVELOP_GLSL, METER_GLSL, VEIL, frameLight, rowOf } from './develop';

const target = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
// a cell of the frame meter: the coarsest level's luminance there, in stops, in two bytes
const METER_FRAG = /* glsl */ `
uniform sampler2D tDiffuse;
varying vec2 vUv;
${METER_GLSL}
void main() { gl_FragColor = meterCode(log2(max(dot(texture2D(tDiffuse, vUv).rgb, vec3(0.2126, 0.7152, 0.0722)), 1e-6))); }`;
const cells = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
const material = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false });

export function createVeil(level) {
  const row = rowOf(level);
  const levels = Math.max(row.mips, row.local + 1);
  const weights = bloomWeights(row.mips, 0.5);
  // (the first level takes all of the light: no line to be over, the whole frame's share)
  const first = material(FIRST_FRAG, { tDiffuse: { value: null }, uStep: { value: new THREE.Vector2() }, uThreshold: { value: 0 }, uKnee: { value: 1 }, uStrength: { value: 0 }, uVeil: { value: 1 } });
  const down = material(DOWN_FRAG, { tDiffuse: { value: null }, uStep: { value: new THREE.Vector2() } });
  const up = material(UP_FRAG, { tDiffuse: { value: null }, tLevel: { value: null }, uStep: { value: new THREE.Vector2() }, uWeight: { value: 1 }, uUpWeight: { value: 1 } });
  const downs = Array.from({ length: levels }, target);
  const ups = Array.from({ length: row.mips - 1 }, target);
  const metered = material(METER_FRAG, { tDiffuse: { value: null } });
  const meterTarget = cells();
  let asked = false;
  let reading = false;
  let light = null;
  let read = null;
  const quad = new FullScreenQuad(first);
  const step = new THREE.Vector2();
  const draw = (renderer, mat, to) => {
    quad.material = mat;
    renderer.setRenderTarget(to);
    quad.render(renderer);
  };
  return {
    row,
    step,
    materials: [first, down, up, metered],
    meter() {
      asked = true;
    },
    get light() {
      return light;
    },
    // (the cells last read, for the checks: { bytes, width, height })
    get cells() {
      return read;
    },
    get veil() {
      return ups[0].texture;
    },
    get mean() {
      return downs[row.local].texture;
    },
    // (the drawn size, in pixels)
    setSize(width, height) {
      let w = Math.max(1, Math.ceil(width * row.first));
      let h = Math.max(1, Math.ceil(height * row.first));
      step.set(1 / w, 1 / h);
      for (let i = 0; i < levels; i++) {
        downs[i].setSize(w, h);
        if (i < ups.length) ups[i].setSize(w, h);
        if (i === levels - 1) meterTarget.setSize(w, h);
        w = Math.max(1, Math.ceil(w / 2));
        h = Math.max(1, Math.ceil(h / 2));
      }
    },
    render(renderer, texture) {
      first.uniforms.tDiffuse.value = texture;
      first.uniforms.uStep.value.set(0.5 / downs[0].width, 0.5 / downs[0].height);
      draw(renderer, first, downs[0]);
      for (let i = 1; i < levels; i++) {
        down.uniforms.tDiffuse.value = downs[i - 1].texture;
        down.uniforms.uStep.value.set(0.5 / downs[i].width, 0.5 / downs[i].height);
        draw(renderer, down, downs[i]);
      }
      // (the meter's cells, when asked and nothing is being read: drawn now, read back when the chip has them)
      if (asked && !reading && typeof renderer.readRenderTargetPixelsAsync === 'function') {
        asked = false;
        reading = true;
        metered.uniforms.tDiffuse.value = downs[levels - 1].texture;
        draw(renderer, metered, meterTarget);
        const { width: mw, height: mh } = meterTarget;
        const bytes = new Uint8Array(mw * mh * 4);
        Promise.resolve(renderer.readRenderTargetPixelsAsync(meterTarget, 0, 0, mw, mh, bytes))
          .then(() => {
            read = { bytes, width: mw, height: mh };
            light = frameLight(bytes, mw, mh);
          })
          .catch(() => {})
          .finally(() => (reading = false));
      }
      // (the widest at its weight, brought up level by level, each added at its own: they sum to one)
      const u = up.uniforms;
      let from = downs[row.mips - 1];
      for (let i = row.mips - 2; i >= 0; i--) {
        u.tDiffuse.value = from.texture;
        u.tLevel.value = downs[i].texture;
        u.uStep.value.set(1 / from.width, 1 / from.height);
        u.uUpWeight.value = i === row.mips - 2 ? weights[row.mips - 1] : 1;
        u.uWeight.value = weights[i];
        draw(renderer, up, ups[i]);
        from = ups[i];
      }
    },
    dispose() {
      for (const t of [...downs, ...ups, meterTarget]) t.dispose();
      for (const m of [first, down, up, metered]) m.dispose();
      quad.dispose();
    },
  };
}

// three's OutputShader, with the develop round its tone map (the anchors a test pins)
const READ = 'gl_FragColor = texture2D( tDiffuse, vUv );';
const ENCODE = '// color space';
const VARYING = 'varying vec2 vUv;';
const PARS = /* glsl */ `
		uniform sampler2D tVeil;
		uniform sampler2D tMean;
		uniform vec2 uVeilStep;
		// the veil's share, whether it is read through the tent, the local exposure, the grade
		uniform vec4 uDevelop;
		${DEVELOP_GLSL}
		vec3 developVeil() {
			if ( uDevelop.y < 0.5 ) return texture2D( tVeil, vUv ).rgb;
			vec3 s = texture2D( tVeil, vUv ).rgb * 4.0;
			s += ( texture2D( tVeil, vUv + vec2( -1.0, 0.0 ) * uVeilStep ).rgb + texture2D( tVeil, vUv + vec2( 1.0, 0.0 ) * uVeilStep ).rgb + texture2D( tVeil, vUv + vec2( 0.0, -1.0 ) * uVeilStep ).rgb + texture2D( tVeil, vUv + vec2( 0.0, 1.0 ) * uVeilStep ).rgb ) * 2.0;
			s += texture2D( tVeil, vUv + vec2( -1.0, -1.0 ) * uVeilStep ).rgb + texture2D( tVeil, vUv + vec2( 1.0, -1.0 ) * uVeilStep ).rgb + texture2D( tVeil, vUv + vec2( -1.0, 1.0 ) * uVeilStep ).rgb + texture2D( tVeil, vUv + vec2( 1.0, 1.0 ) * uVeilStep ).rgb;
			return s / 16.0;
		}`;
const LENS = /* glsl */ `
			gl_FragColor.rgb = mix( gl_FragColor.rgb, developVeil(), uDevelop.x );
			float dvMean = dot( texture2D( tMean, vUv ).rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
			gl_FragColor.rgb = mix( gl_FragColor.rgb, developLocal( gl_FragColor.rgb, dvMean, toneMappingExposure ), uDevelop.z );`;
const PRINT = /* glsl */ `gl_FragColor.rgb = mix( gl_FragColor.rgb, developGrade( gl_FragColor.rgb ), uDevelop.w );

			`;
export function developShader(fragmentShader) {
  if (typeof fragmentShader !== 'string' || ![READ, ENCODE, VARYING].every((s) => fragmentShader.includes(s))) return null;
  return fragmentShader.replace(VARYING, `${VARYING}\n${PARS}`).replace(READ, `${READ}${LENS}`).replace(ENCODE, `${PRINT}${ENCODE}`);
}

export function developOutput(pass, { level = 'high', veil = VEIL, local = true, grade = true } = {}) {
  const fs = developShader(pass.material.fragmentShader);
  // (another three: the pass is left as it was, mapping and encoding)
  if (!fs) return pass;
  const chain = createVeil(level);
  Object.assign(pass.uniforms, {
    tVeil: { value: null },
    tMean: { value: null },
    uVeilStep: { value: chain.step },
    uDevelop: { value: new THREE.Vector4(veil, chain.row.tent ? 1 : 0, local ? 1 : 0, grade ? 1 : 0) },
  });
  pass.material.fragmentShader = fs;
  pass.material.uniforms = pass.uniforms;
  pass.material.needsUpdate = true;
  pass.develop = chain;
  // (where lib/three/renderer's precompilePasses finds a pass's materials: a list on it)
  pass.developMaterials = chain.materials;
  const { render, setSize, dispose } = pass;
  pass.setSize = function (w, h) {
    setSize.call(this, w, h);
    chain.setSize(w, h);
  };
  pass.render = function (renderer, writeBuffer, readBuffer, ...rest) {
    chain.render(renderer, readBuffer.texture);
    this.uniforms.tVeil.value = chain.veil;
    this.uniforms.tMean.value = chain.mean;
    render.call(this, renderer, writeBuffer, readBuffer, ...rest);
  };
  pass.dispose = function () {
    chain.dispose();
    dispose.call(this);
  };
  return pass;
}
