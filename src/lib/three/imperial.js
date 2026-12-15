// A ship is fitted on its hull alone. Add the engine light afterwards in
// the original metre frame. Nothing here changes a game archive or a hit box.
import { HAZE, MOUTH } from '../flight/nozzle';
import * as THREE from 'three';
import { detailLevel } from '../detail';
import { prefersReducedMotion } from '../hooks';
import { exhaustOf, flicker, linearOf } from '../flight/exhaustSpec';
import { makeBank } from './bankHook';

const models = {
  destroyer: 'star-destroyer', tie: 'tie-fighter', interceptor: 'tie-interceptor',
  tieadvanced: 'tie-advanced', tiebomber: 'tie-bomber', tiestriker: 'tie-striker',
  tiedefender: 'tie-defender',
};

// At close range, fighters and the Destroyer use their own lighter cut on
// Mid. Low keeps each fighter's lighter cut but uses the distant Destroyer.
// Name the master so the shared loader can substitute .lo.glb (lighter.js).
// Distant glints always use the single mesh without maps.
export function imperialHull(kind, range = 'near', level = detailLevel()) {
  if (!Object.hasOwn(models, kind)) return null;
  const capital = kind === 'destroyer';
  const light = capital && level === 'low';
  const cut = range === 'far' || light ? '.far' : '';
  return { url: '/models/imperial/' + models[kind] + cut + '.glb', nose: capital ? Math.PI : 0 };
}

// The first three drives are on the centreline. The smaller four are
// paired above and below it. Coordinates measured at the exported rims.
const stern = [[0, 0, 800, 50], [-211, 0, 731, 50], [211, 0, 731, 50],
  [-106, 39, 737, 29], [106, 39, 737, 29], [-106, -39, 737, 29], [106, -39, 737, 29]];
const twin = (z) => [[-0.678, 0, z, 0.101], [0.678, 0, z, 0.101]];
const fighter = twin(-0.985), deep = twin(-1.95);
// The TIE fighter's two ports, read from its emissive map: smaller and wider apart.
const ln = [[-0.751, 0, -0.795, 0.06], [0.751, 0, -0.795, 0.06]];
// The other remade hulls' ports, each measured on its rear face (the first
// fleet's centres sat inside these hulls): beside the interceptor's and the
// defender's hatch, on the Advanced's twin rear block, at the middle of each
// of the bomber's pods.
const PORTS = {
  interceptor: [[-0.55, 0, -2.5, 0.08], [0.55, 0, -2.5, 0.08]],
  tiedefender: [[-0.34, 0.1, -2.25, 0.09], [0.34, 0.1, -2.25, 0.09]],
  tieadvanced: [[-0.22, 0, -2.38, 0.1], [0.22, 0, -2.38, 0.1]],
  tiebomber: [[-1, 0, -1.544, 0.16], [1, 0, -1.544, 0.16]],
};

export function imperialEngines(kind) {
  if (kind === 'destroyer') return stern;
  if (!Object.hasOwn(models, kind)) return [];
  if (kind === 'tie') return ln;
  if (PORTS[kind]) return PORTS[kind];
  return kind === 'tieadvanced' || kind === 'tiebomber' || kind === 'tiestriker' ? deep : fighter;
}

// A repeating band of turbulent plasma. The image moves along the jet,
// while the core, falloff and warm or cool fringe stay fixed to the bell.
function stream() {
  const side = 128, pixels = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const a = x * 2 * Math.PI / side, t = y * 2 * Math.PI / side;
      const f = 185 + 29 * Math.cos(3 * t + Math.cos(a * 3)) +
        18 * Math.cos(a * 13 + t * 4) + 16 * Math.cos(a * 23 - t + Math.sin(a * 4 + t * 5));
      pixels.set([f, f, f, 255], 4 * (x + y * side));
    }
  }
  const tex = new THREE.DataTexture(pixels, side, side);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

// Concentric layers keep a bright centre from behind and a soft edge
// from the side. All the engines of a ship share a single transparent draw.
// Their colours are the exhaust spec's (lib/flight/exhaustSpec.js): the rim
// the kind shows on screen, as light, and the hottest gas in the middle,
// that colour taken most of the way to white. HOT and RIM are how bright each
// burns over the bloom's threshold, as the hand-set colours here were.
const HOT = 2.3, RIM = 1.4;
export function exhaustColours(kind) {
  const spec = exhaustOf(kind);
  const rim = linearOf(spec.rim);
  const top = Math.max(...rim);
  return {
    cold: rim.map((c) => (c / top) * RIM),
    hot: rim.map((c) => (0.45 + 0.55 * (c / top)) * HOT),
    turbulence: spec.turbulence,
  };
}

function exhaustGeometry(kind) {
  const positions = [], colours = [], indices = [], uvs = [];
  const capital = kind === 'destroyer', direction = capital ? 1 : -1;
  const { cold, hot } = exhaustColours(kind);
  const segments = capital ? 40 : 20;
  function shell(engine, phase, rows) {
    const [x, y, z, r] = engine;
    for (const [j, [radius, depth, alpha, colour]] of rows.entries()) {
      for (let i = 0; i <= segments; i++) {
        const u = i / segments, a = Math.PI * 2 * u;
        const n = positions.length / 3;
        positions.push(x + r * radius * Math.cos(a), y + r * radius * Math.sin(a), z + r * depth * direction);
        colours.push(...colour, alpha);
        uvs.push(u, phase + depth * 0.56 + radius * 0.08);
        if (i && j) indices.push(n - segments - 2, n - 1, n, n - segments - 2, n, n - segments - 1);
      }
    }
  }
  // The glow is the mouth's own: hottest at the throat, falling along the bell's inner wall to nothing at its
  // lip, never wider than the nozzle (lib/flight/nozzle.js's MOUTH). Till 2026-12-15 it spread to nearly three
  // radii, a round light over the stern, and five shells reached out behind each bell, the blue cones; a capital
  // ship now has none (the owner: “a star destroyer does not have a tail”, the films' engines glow in their
  // bells), a fighter a short haze, its drive's in vacuum.
  for (const [i, engine] of imperialEngines(kind).entries()) {
    const phase = i * 0.391, tail = HAZE.ion.vacuum;
    shell(engine, phase, [[0, 0.016, 0.96, hot], [0.45, 0.018, 0.7, hot],
      [0.75, 0.022, 0.38, cold], [MOUTH, 0.026, 0, cold]]);
    if (capital) continue;
    for (let j = 0; j < 5; j++) {
      const start = (0.15 + 0.18 * j) * MOUTH;
      const reach = tail * (1 - j * 0.117);
      shell(engine, phase + j * 0.13, [[start, 0.015, 0.29, j < 3 ? hot : cold],
        [start * 1.08, reach * 0.08, 0.167, cold], [start * 1.1, reach * 0.24, 0.069, cold],
        [start * 1.1, reach * 0.57, 0.021, cold], [start * 1.1, reach, 0, cold]]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(indices);
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 4));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.computeBoundingBox();
  return g;
}

// Object3D.clone copies the mesh but not an assigned callback. A prototype
// method survives instantiation on both the node and WebGL renderers.
// Its brightness flickers as the spec's turbulence does: noise over time
// that never repeats, its seed each copy's own id, so no two ships flicker together.
class EngineLight extends THREE.Mesh {
  flicker(t) {
    const turbulence = this.userData.turbulence ?? 0.05;
    this.material.map.offset.y = -(t * 0.82 % 1);
    this.material.opacity = (this.material.userData.rideFade ?? 1) * 0.9 * flicker(t, this.id * 0.731, turbulence * 1.6);
  }

  onBeforeRender(renderer) {
    const frame = renderer.info.render.frame ?? renderer.info.frame;
    if (frame != null && this.material.userData.litFrame === frame) return;
    this.material.userData.litFrame = frame;
    this.flicker(prefersReducedMotion() ? 0 : performance.now() * 0.001);
  }
}

// Light the hull carries with it (`fill`, true unless asked: the Star Destroyer you fly on the universe map
// takes none, lit as everything on the one picture is by its star and its sky alone: the Photoreal rule).
// The viewer stands the ship under a strong
// sun with a rim, a bounce and a sky. A flight scene has one key and a faint
// ambient, so every face turned from the key went black. The paint map
// modulates the fill, so panel seams stay dark on the unlit flank. `studio`
// keeps the viewer's own small amount: its lights do the rest.
const FILL = {
  'Painted alloy': [0.079, 0.096, 0.12, 0.009, 0.012, 0.017],
  'Service galleries': [0.13, 0.155, 0.195, 0.041, 0.054, 0.078],
  'Drive casings': [0.079, 0.096, 0.12, 0, 0, 0],
  hull: [0.03, 0.036, 0.045, 0, 0, 0],
  solar: [0.03, 0.036, 0.045, 0, 0, 0],
};
function hullFill(root, studio) {
  root.traverse((o) => {
    const m = o.material;
    // (a hull that lights itself, cannon glow or lamps on its own emissive map, keeps that light)
    const fill = m?.map && m.emissive && !(m.emissiveMap && m.emissiveMap !== m.map) && FILL[m.name || 'hull'];
    if (!fill) return;
    m.emissive.setRGB(...(studio ? fill.slice(3) : fill.slice(0, 3)));
    m.emissiveMap = m.map;
    m.needsUpdate = true;
  });
}

// A capital ship's engines are a bank on its own model (./engineBank.js): the glow on the bells' own inner faces,
// a light a nozzle, no shell and nothing behind it. What comes back is the bank's driver, the engines' part of the
// hull as the shells were (`userData.imperialExhaust`), with nothing to draw. The fighters keep their shells until
// they are moved onto the bank too (docs/superpowers/left/universe-flight/every-engine-onto-one-system.md).
export const imperialNozzles = (kind) => imperialEngines(kind).map(([x, y, z, r]) => ({ at: [x, y, z], aft: [0, 0, kind === 'destroyer' ? 1 : -1], r }));
const BANKED = new Set(['destroyer']);

export function lightImperial(kind, root, { studio = false, fill = true } = {}) {
  if (!Object.hasOwn(models, kind) || !root || ![root, ...root.children].some(o => /^Imperial/.test(o.name))) return null;
  const found = root.children.find(o => o.userData.imperialExhaust);
  if (found) return found;
  // (no fill where asked, #2701; never on the close Imperial II, which takes the sky and its own lamps, #2699)
  if (fill && !root.userData.destroyer) hullFill(root, studio);
  // (where no bank is loaded, a scene on the node renderer, it keeps its shell)
  const bank = BANKED.has(kind) ? makeBank(root, { kind, nozzles: imperialNozzles(kind) }) : null;
  if (bank) return bank.driver;
  const mat = new THREE.MeshBasicMaterial({
    map: stream(), vertexColors: true, side: THREE.DoubleSide,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  mat.forceSinglePass = true;
  const light = new EngineLight(exhaustGeometry(kind), mat);
  light.name = 'Ion exhaust';
  light.userData.imperialExhaust = true;
  light.userData.turbulence = exhaustColours(kind).turbulence;
  light.renderOrder = 2;
  root.add(light);
  return light;
}
