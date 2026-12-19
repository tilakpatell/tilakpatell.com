// What the walked rooms (the bridge, the corridor, the lift, the hangar) and the fighter’s cockpit
// share for a photoreal surface: a reflection made from the room’s own lamps and glass, paint that
// is paint and metal that is metal, and a cockpit lit only by what is in it.
//
//   roomEnvRadiance({ width, height, probe, strips, windows, floorTone, ceilingTone }) → { width, height, data }   (pure)
//     The room as its metal sees it from `probe` (metres, the room’s own frame), as an
//     equirectangular map of linear RGBA (three’s layout: row 0 looks straight down, u = 0.5 looks
//     down +x, u = 0.75 down +z). `strips`: lamp banks, flat and facing down, { at, size: [x, z],
//     colour, power } (./deckLamps.js’s bank rows will do). `windows`: upright glass, { at, normal,
//     size: [w, h], colour, sky }: what the glass shows is the scene’s own space, `sky(dir)` → linear
//     RGB where the room has one to read (Wave 2: the bridge’s, from what ./outsideState.js says is
//     outside), else the flat `colour`; nothing is invented on it. `floorTone` and `ceilingTone`:
//     the bounce off the deck and the dim roof, linear RGB. Wave 2: it takes the place of
//     ./deckLamps.js’s `lampEnv` in a room that uses it, not a second map beside it.
//   buildRoomEnv(options) → DataTexture (half floats, EquirectangularReflectionMapping) of the above
//   FINISHES: { paint, metal, deck, rubber, burnished, glass }   each { surface, colour, metalness, roughness,
//     range: [lo, hi], clearcoat, clearcoatRoughness }   (pure). Not a second material system: a
//     finish is the physical numbers (dielectric or metal, a clear coat) over one of
//     ./deckSurface.js’s SURFACES (`surface`), whose scan moves the roughness over `range` and
//     wears it where boots and hands go; `colour` is ./deckKit.js’s PALETTE where the kit has it.
//   finishOf(kind) → its row (an unknown kind throws)
//   tuneImperialMaterial(material, kind, { scan, floors, colour }) → material   sets the finish’s
//     numbers (and its colour, when `colour`) and dresses the material with the scan
//     (./deckSurface.js’s dress); one already dressed keeps its dressing
//   cockpitRig({ keyDir, keyColour, keyIntensity, instrumentLights }) → { key, practicals }   (pure)
//     The cockpit lit by a key (the star through the canopy) and the lamps of its own instruments,
//     each a row of ./deckLamps.js’s table (a lit face its size, and its light); no ambient and no
//     hemisphere light. `keyDir` points at the star; Wave 2 takes it from the scene.
//   COCKPIT_RIG: the fighter’s own (cockpit.js’s key and its five instrument lamps)
//   cockpitLightRig(scene, options) → { key, lamps, rig, aim(dir), dispose() }   the key, and the
//     instruments through createLamps; `aim(dir)` turns the key to where the star now is
import * as T from 'three';
import { dress, dressed, surfaceOf } from './deckSurface';
import { PALETTE } from './deckKit';
import { createLamps, unlit } from './deckLamps';

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
function hash(x, y) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const unit = (v) => {
  const l = Math.hypot(...v) || 1;
  return v.map((c) => c / l);
};

// what a ray from the probe sees of one flat, downward-facing bank, as cover 0..1
function stripCover(p, d, s) {
  if (d[1] <= 1e-4) return 0;
  const t = (s.at[1] - p[1]) / d[1];
  if (t <= 0) return 0;
  const x = p[0] + d[0] * t - s.at[0], z = p[2] + d[2] * t - s.at[2];
  // (a soft edge a few millimetres wide a metre off, so the band is crisp without stair-steps)
  const soft = 0.004 * t + 0.01;
  return smooth(-soft, soft, s.size[0] / 2 - Math.abs(x)) * smooth(-soft, soft, s.size[1] / 2 - Math.abs(z));
}
// what a ray sees of an upright pane: { cover, u, v } with u, v in metres on the pane
function windowHit(p, d, w) {
  const n = unit(w.normal);
  const dn = d[0] * n[0] + d[1] * n[1] + d[2] * n[2];
  // (only from the room’s side: the normal faces the room)
  if (dn >= -1e-4) return null;
  const t = ((w.at[0] - p[0]) * n[0] + (w.at[1] - p[1]) * n[1] + (w.at[2] - p[2]) * n[2]) / dn;
  if (t <= 0) return null;
  const h = unit([n[2], 0, -n[0]]);
  const rx = p[0] + d[0] * t - w.at[0], ry = p[1] + d[1] * t - w.at[1], rz = p[2] + d[2] * t - w.at[2];
  const u = rx * h[0] + rz * h[2], v = ry;
  const soft = 0.004 * t + 0.01;
  const cover = smooth(-soft, soft, w.size[0] / 2 - Math.abs(u)) * smooth(-soft, soft, w.size[1] / 2 - Math.abs(v));
  return cover > 0 ? { cover, u, v, t } : null;
}

export function roomEnvRadiance({
  width = 256, height = 128, probe = [0, 1.6, 0], strips = [], windows = [],
  floorTone = [0.03, 0.034, 0.04], ceilingTone = [0.05, 0.06, 0.075],
} = {}) {
  const data = new Float32Array(width * height * 4);
  // two by two rays a texel, so a strip’s edge falls between texels as it would in a lens
  const taps = [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const rgb = [0, 0, 0];
      for (const [ox, oy] of taps) {
        const phi = ((x + ox) / width - 0.5) * Math.PI * 2;
        const theta = ((y + oy) / height - 0.5) * Math.PI;
        const d = [Math.cos(theta) * Math.cos(phi), Math.sin(theta), Math.cos(theta) * Math.sin(phi)];
        // the shell: the deck’s bounce below, brightest toward the walls’ feet; the dim roof above;
        // the walls between, a mix of the two with a panel-to-panel drift so no band is flat
        const up = d[1];
        const drift = 0.85 + 0.3 * hash(Math.floor((phi + 4) * 6), Math.floor((theta + 2) * 5));
        const below = smooth(0.05, -0.6, up), above = smooth(-0.05, 0.6, up);
        const wall = 1 - below - above;
        const lift = 1 + 0.6 * smooth(-0.9, -0.15, up) * below;
        const c = [0, 1, 2].map((i) => (floorTone[i] * below * lift + ceilingTone[i] * above + (floorTone[i] + ceilingTone[i]) * 0.6 * wall) * drift);
        for (const w of windows) {
          const hit = windowHit(probe, d, w);
          if (!hit) continue;
          const seen = w.sky ? w.sky(d) : (w.colour ?? [0.002, 0.003, 0.006]);
          for (let i = 0; i < 3; i++) c[i] = c[i] * (1 - hit.cover) + seen[i] * hit.cover;
        }
        for (const s of strips) {
          const cover = stripCover(probe, d, s);
          if (!cover) continue;
          const colour = s.colour ?? [0.93, 0.965, 1];
          for (let i = 0; i < 3; i++) c[i] += colour[i] * (s.power ?? 3) * cover;
        }
        for (let i = 0; i < 3; i++) rgb[i] += c[i] / taps.length;
      }
      data.set([rgb[0], rgb[1], rgb[2], 1], (y * width + x) * 4);
    }
  }
  return { width, height, data };
}

export function buildRoomEnv(options = {}) {
  const { width, height, data } = roomEnvRadiance(options);
  const half = new Uint16Array(data.length);
  for (let i = 0; i < data.length; i++) half[i] = T.DataUtils.toHalfFloat(Math.min(data[i], 65000));
  const env = new T.DataTexture(half, width, height, T.RGBAFormat, T.HalfFloatType);
  env.mapping = T.EquirectangularReflectionMapping;
  env.minFilter = env.magFilter = T.LinearFilter;
  env.needsUpdate = true;
  return env;
}

// Paint is a dielectric (metalness 0), bare metal is metal; no finish is one roughness. The
// decking is black lacquer: a matte-ish paint under a hard clear coat, so it mirrors the lamps.
// (the roughness the scan reaches: dress adds (height − 0.3) × the surface’s `rough`, the height
// 0 … 1, and holds it within 0.16 … 1)
const over = (roughness, surface) => {
  const k = surfaceOf(surface).rough;
  return Object.freeze([Math.max(0.16, roughness - 0.3 * k), Math.min(1, roughness + 0.7 * k)].map((v) => +v.toFixed(3)));
};
const finish = (surface, colour, metalness, roughness, clearcoat = 0, clearcoatRoughness = 0) =>
  Object.freeze({ surface, colour, metalness, roughness, range: over(roughness, surface), clearcoat, clearcoatRoughness });
export const FINISHES = Object.freeze({
  paint: finish('painted', PALETTE.paint, 0, 0.52),
  metal: finish('bare', PALETTE.trim, 1, 0.32),
  deck: finish('dark', PALETTE.deck, 0, 0.42, 1, 0.08),
  rubber: finish('rubber', PALETTE.rubber, 0, 0.86),
  // (the holocomm dais: brushed gunmetal under a thin lacquer, ./bridgeArch.js. Not metal over the
  // kit’s black #11151a, which reflects 1% and has no diffuse: it read as a cut-out)
  burnished: finish('bare', 0x2c323b, 1, 0.34, 0.08, 0.3),
  // (the scan’s least roughness is 0.16: a lens with dust on it)
  glass: finish('dark', PALETTE.black, 0, 0.2, 1, 0.03),
});
export function finishOf(kind) {
  const row = FINISHES[kind];
  if (!row) throw new Error(`interiorPbr: no finish called ${kind}`);
  return row;
}

export function tuneImperialMaterial(material, kind, { scan, floors = [0], colour = false } = {}) {
  const f = finishOf(kind);
  material.metalness = f.metalness;
  material.roughness = f.roughness;
  if (colour) material.color?.setHex(f.colour);
  if ('clearcoat' in material) {
    material.clearcoat = f.clearcoat;
    material.clearcoatRoughness = f.clearcoatRoughness;
  }
  material.userData.imperialFinish = kind;
  if (dressed(material)) return material;
  if (!scan) throw new Error(`interiorPbr: a ${kind} finish is dressed with the room’s scan, and none was given`);
  return dress(material, f.surface, { scan, floors });
}

// cockpit.js’s own: its key from up and forward of port, and its lamps by what gives them, each
// lit face the size of the thing that glows (its colours as three reads cockpit.js’s hex)
const lin = (hex) => Object.freeze(new T.Color(hex).toArray());
const lamp = (id, at, size, hex, power, reach) => Object.freeze({ id: `cockpit-${id}`, kind: 'glow', at: Object.freeze(at), size: Object.freeze(size), colour: lin(hex), power, reach });
export const COCKPIT_RIG = Object.freeze({
  keyDir: Object.freeze([-1.8, 2, -3.7]),
  keyColour: 0xbad7ff,
  keyIntensity: 0.81,
  instrumentLights: Object.freeze([
    lamp('forward-console-screens', [0, 0.16, -0.657], [0.5, 0.2], 0xa0c7ff, 1.47, 1.96),
    lamp('overhead-hatch-lamp', [0, 0.65, 0.171], [0.12, 0.12], 0xc5dcff, 0.65, 1.52),
    lamp('port-console-tells', [-0.55, 0.002, -0.157], [0.08, 0.03], 0xff1422, 0.246, 0.98),
    lamp('starboard-console-tells', [0.55, 0.002, -0.157], [0.08, 0.03], 0xff1422, 0.246, 0.98),
    lamp('throttle-readout', [0, -0.115, -0.078], [0.04, 0.02], 0x39ffd0, 0.038, 0.36),
  ]),
});

export function cockpitRig({ keyDir, keyColour, keyIntensity, instrumentLights } = COCKPIT_RIG) {
  if (!keyDir || Math.hypot(...keyDir) === 0) throw new Error('interiorPbr: a cockpit needs a key, from its star');
  const practicals = [...(instrumentLights ?? [])];
  const loose = unlit(practicals);
  if (loose.length) throw new Error(`interiorPbr: instrument lamp ${loose[0] ?? '(no id)'} has no lit face or gives no light`);
  if (practicals.some((l) => l.kind !== 'glow')) throw new Error('interiorPbr: a cockpit’s instrument lamps are glows');
  return { key: { dir: unit(keyDir), colour: keyColour ?? 0xffffff, intensity: keyIntensity ?? 1 }, practicals };
}

export function cockpitLightRig(scene, options = COCKPIT_RIG) {
  const rig = cockpitRig(options);
  const key = new T.DirectionalLight(rig.key.colour, rig.key.intensity);
  key.name = 'cockpit-key';
  // (a directional light shines from its position toward its target, the cockpit’s origin)
  const aim = (dir) => key.position.set(...unit(dir)).multiplyScalar(4);
  aim(rig.key.dir);
  scene.add(key, key.target);
  const lamps = createLamps(scene, rig.practicals);
  return {
    key, lamps, rig, aim,
    dispose() {
      key.parent?.remove(key);
      key.target.parent?.remove(key.target);
      key.dispose();
      lamps.dispose();
    },
  };
}
