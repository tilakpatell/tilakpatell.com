// kit.js on the node renderer: the same kit, every export with its
// signature, its materials node materials with the same settings and flags.
// Pure CPU/canvas/geometry helpers live in ./kitCore.js (no GLSL or TSL), so
// both kits share them and freeKit() frees all textures either one painted.
//
// What differs on the node renderer, and why:
// - The blinkers’ chunk swap (each light’s on or off from its phase and the
//   time) is the material’s colourNode, line for line; uTime is a uniform
//   node on `material.uniforms` (the GLSL’s reached it through
//   userData.shader once compiled), and tick() writes it as before.
// - The glass’s swap (the dirt mixing in the light, the alpha thickening at
//   grazing angles) is its colourNode and opacityNode; uDirt and uLight are
//   on `material.uniforms`, and userData.setLight writes uLight as before.
//
// What the cockpits are built from: seeded randomness, textures painted on
// canvases at load (panel plates and their seams, consoles of buttons and
// labels, wear), the shared materials, glass that reads as glass from the
// inside, little screens that redraw themselves, and status lights that
// blink. Nothing here is downloaded: a cockpit’s surfaces are drawn by its
// own code, so they stay sharp up close and cost no bandwidth.

import * as THREE from 'three';
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial, SpriteNodeMaterial } from 'three/webgpu';
import { abs, attribute, dot, float, fract, materialColor, mix, positionViewDirection, pow, step, texture, transformNormalToView, normalLocal, uniform, uv } from 'three/tsl';
import {
  consoleMaps,
  freeKit,
  glowTexture,
  makeBlinkersMesh,
  makeConsoleMat,
  makeGlowSprite,
  makePlated,
  makeScreen,
  paintGlassDirt,
  painted,
  planarUV,
  platingMaps,
  rng,
  roundedBox,
  shade,
  tubeAlong,
} from './kitCore';

export { consoleMaps, freeKit, glowTexture, painted, planarUV, platingMaps, rng, roundedBox, shade, tubeAlong };

// A plated material from platingMaps, repeated `rx` × `ry` times.
export function plated(maps, options) {
  return makePlated(MeshStandardNodeMaterial, maps, options);
}

// A console's material from consoleMaps; `glow` scales its lit buttons.
export function consoleMat(maps, options) {
  return makeConsoleMat(MeshStandardNodeMaterial, maps, options);
}

// A small screen that redraws itself: `draw(ctx, w, h, t)` about `fps` times a
// second while its cockpit is shown. Emissive, so it lights up the dark.
export function screen(w, h, draw, options) {
  return makeScreen(MeshBasicNodeMaterial, w, h, draw, options);
}

// Status lights: small emissive dots that blink each at its own pace, all
// one draw. `spots` are [x, y, z] in the parent's space; `colors` cycle.
export function blinkers(spots, options = {}) {
  const mat = new MeshBasicNodeMaterial({ toneMapped: false });
  const uTime = uniform(0);
  mat.uniforms = { uTime };
  // (begin_vertex's line: on or off, worked out a vertex, as the GLSL did)
  const aBlink = attribute('aBlink', 'vec2');
  const vOn = step(aBlink.y, fract(uTime.mul(aBlink.x.mul(1.4).add(0.25)).add(aBlink.x.mul(9.1)))).toVarying('vOn');
  // (color_fragment's: the instance's colour, lit or dimmed)
  mat.colorNode = materialColor.mul(mix(0.08, 2.4, vOn));
  const mesh = makeBlinkersMesh(mat, spots, options);
  return {
    mesh,
    tick(t) {
      uTime.value = t;
    },
  };
}

// Glass seen from inside: nearly clear face on, a faint tint and reflection
// thickening towards grazing angles, smudges and fine scratches that catch
// the light. Cheap (no transmission pass). Draw it last.
export function glassMat({ tint = '#b9d2e6', opacity = 0.035, rim = 0.14, smudge = 0.5, seed = 9 } = {}) {
  const dirt = paintGlassDirt(seed);
  const mat = new MeshBasicNodeMaterial({ color: tint, transparent: true, opacity: 1, depthWrite: false, side: THREE.DoubleSide, toneMapped: true });
  const uDirt = texture(dirt);
  const uLight = uniform(new THREE.Color(1, 1, 1));
  mat.uniforms = { uDirt, uLight };
  // (the GLSL's vGN: the geometry's normal in view space, unflipped on the back face; abs() makes it either way)
  const vGN = transformNormalToView(normalLocal).toVarying('vGN');
  const facing = abs(dot(vGN.normalize(), positionViewDirection));
  const fres = pow(float(1).sub(facing), 3);
  const d = uDirt.sample(uv().mul(2)).r;
  mat.colorNode = mix(materialColor.rgb, uLight, d.mul(0.6));
  // (to three places, as the GLSL wrote them in)
  const fixed = (x) => Number(x.toFixed(3));
  mat.opacityNode = float(fixed(opacity)).add(fres.mul(fixed(rim))).add(d.mul(fixed(smudge * 0.12)));
  // how the light outside catches the smudges (the tunnel's blue, the portal's green)
  mat.userData.setLight = (c) => uLight.value.copy(c);
  return mat;
}

export function glowSprite(color, size, opacity = 1) {
  return makeGlowSprite(SpriteNodeMaterial, color, size, opacity);
}
