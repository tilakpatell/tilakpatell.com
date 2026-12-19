// The study’s materials on the node renderer, and the Ring’s wraith-world
// in them (the Road’s pattern, road/hooks.js, copied: one uniform,
// uVision, drains every lit colour toward a cold grey-blue, so the vision
// reads on every tier with no pass of its own). A ghost is a card that
// shows only as the vision rises; the moon-letters likewise, unlit.
//
//   createMats() → { uVision, drain, card(map, opts), lit(opts), brass(opts), flame(seed), tooled(opts), ghost(map), moon(map), glow(colour), dispose() }

import * as THREE from 'three';
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial, SpriteNodeMaterial } from 'three/webgpu';
import { dot, float, mix, texture, uniform, vec3, vec4 } from 'three/tsl';
import { glowMap } from '../../../lib/three/glowMaps';
import { applyOakGrain } from '../nodes/fx/oakGrainNode';
import { applyParchmentFibre } from '../nodes/fx/parchmentFibreNode';
import { brassMaterial, flameMaterial } from './finish';

const COLD = vec3(0.55, 0.6, 0.7);
const LUMA = vec3(0.2126, 0.7152, 0.0722);
const PAPER_GLOW = 0.3;

export function canvasMap(canvas, { repeat = false, aniso = 4 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function createMats() {
  const uVision = uniform(0);
  const made = [];
  const keep = (m) => (made.push(m), m);
  const drain = (rgb) => mix(rgb, COLD.mul(dot(rgb, LUMA).mul(1.5)), uVision.mul(0.92));
  // (a glare's falloff in half floats, no rim and no steps: lib/three/glowMaps.js)
  const soft = glowMap();

  return {
    uVision,
    drain,
    soft,
    // a cut-out on card: its picture, its margin, nothing beyond. `soft`:
    // a see-through one (rain, snow, birds) blended rather than cut;
    // `shine`: a uniform that lifts it toward light, for a toy that glows
    card(map, { soft: blend = false, shine = null } = {}) {
      const m = new MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.92, metalness: 0 });
      const t = texture(map);
      m.colorNode = vec4(drain(t.rgb), t.a);
      // (paper holds the candlelight: a card facing away from every flame
      // still reads as painted, not as a black cut-out)
      const paper = drain(t.rgb).mul(PAPER_GLOW);
      m.emissiveNode = shine ? paper.add(t.rgb.mul(shine)) : paper;
      applyParchmentFibre(m, { fibre: 700, relief: 0.28 }); // (the rag paper's tooth in the candle's glare)
      if (blend) {
        m.transparent = true;
        m.depthWrite = false;
      } else m.alphaTest = 0.5;
      return keep(m);
    },
    // a thing under the Ring: shows as the vision rises, pale and lit from within
    ghost(map) {
      const m = new MeshBasicNodeMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false });
      const t = texture(map);
      m.colorNode = vec4(t.rgb.mul(1.2), 1);
      m.opacityNode = t.a.mul(uVision).mul(0.9);
      return keep(m);
    },
    // the moon-letters in a page’s margins: silver, unlit, only under the Ring
    moon(map) {
      const m = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
      const t = texture(map);
      m.colorNode = vec4(vec3(0.85, 0.92, 1).mul(1.4), 1);
      m.opacityNode = t.a.mul(uVision);
      return keep(m);
    },
    // a solid in the study: oak, wax, stone, leather (`oak`: the grain's options, for wood; `paper`: with a paper's tooth)
    lit({ color = 0xffffff, map = null, roughness = 0.8, metalness = 0, emissive = null, side = THREE.FrontSide, oak = null, paper = false } = {}) {
      const m = new MeshStandardNodeMaterial({ roughness, metalness, side });
      const c = vec3(...new THREE.Color(color).toArray());
      m.colorNode = vec4(drain(map ? texture(map).rgb.mul(c) : c), 1);
      if (emissive) m.emissiveNode = vec3(...new THREE.Color(emissive).toArray());
      if (oak) applyOakGrain(m, oak);
      if (paper) applyParchmentFibre(m, paper === true ? {} : paper);
      return keep(m);
    },
    // brass gone green in its pores, rubbed bright on the high spots
    brass(opts) {
      return keep(brassMaterial(drain, opts));
    },
    // a candle's flame: a turbulent teardrop of fire, white-hot at its core
    flame(seed = 0) {
      return keep(flameMaterial(seed));
    },
    // leather tooled in gold, as a binder does it: the leather's colour
    // (`map`), the tooling pressed into it (`normal`), and the gold leaf laid
    // in the tooling (`gilt`, white where it lies), which is metal, smooth
    // and mirrors the room (`env`): candle and fire light catch it as gilt,
    // where gold paint on leather would only be yellow. A little of the
    // gold's own colour is kept as light, so it never reads black with
    // nothing bright behind the eye.
    tooled({ map, normal = null, gilt = null, env = null, roughness = 0.62, normalScale = 1 } = {}) {
      const m = new MeshStandardNodeMaterial({ metalness: 0, roughness });
      const t = texture(map);
      const g = gilt ? texture(gilt).r : float(0);
      m.colorNode = vec4(drain(t.rgb), 1);
      m.metalnessNode = g.mul(0.92);
      m.roughnessNode = mix(float(roughness), float(0.26), g);
      m.emissiveNode = drain(t.rgb).mul(g).mul(0.06);
      if (normal) {
        m.normalMap = normal;
        m.normalScale = new THREE.Vector2(normalScale, normalScale);
      }
      if (env) m.envMap = env;
      return keep(m);
    },
    // the soft shadow a standing card lays on its page (its opacity set as it stands)
    shade(map) {
      return keep(new MeshBasicNodeMaterial({ map, color: new THREE.Color(0x1a0e06), transparent: true, depthWrite: false, opacity: 0 }));
    },
    // a light seen: its glare, facing the eye, added to what is behind (the
    // light itself is a real light beside it: the candles', the pop-up's pool)
    glow(colour, opacity = 1) {
      const m = new SpriteNodeMaterial({ map: soft, color: new THREE.Color(colour), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity });
      return keep(m);
    },
    dispose() {
      for (const m of made) m.dispose();
      soft.dispose();
    },
  };
}
