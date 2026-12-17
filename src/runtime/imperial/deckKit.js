// What the decks' new rooms are built from (the gunnery room, flight
// control): a batcher that draws every box, bar and plate of a room as one
// instanced mesh a material and a shape, the room's metals dressed with the
// scan (./deckSurface.js) in the tour's own Imperial palette and lamp
// colour, and the furniture both rooms share. Rooms the owner made build
// themselves and take none of this.
//
//   PALETTE, LAMP, FACE: the bridge's own paints, lamp light and lamp face, so a new room belongs beside it
//   createKit({ scan, floors, shade }) → kit
//     kit.m: { black, dark, gun, light, trim, paint, rubber, deck }   dressed standard materials
//     kit.lit(r, g, b) → an unlit, self-lit material (an indicator, a strip), cached by colour
//     kit.box(material, x, y, z, w, h, d, { shape = 'box' | 'soft' | 'round' | 'flat', rx, ry, rz })
//     kit.frame(x, y, z, yaw, fn, tilt)   everything `fn` puts is in that frame
//     kit.panel(x, y, z, w, h, { seed })   a recessed panel of keys and indicators, facing +z of its frame
//     kit.desk(x, y, z, screen, { w })     a console desk with a hooded screen (a material) and a keyboard
//     kit.rack(x, y, z, w, h)              a tall equipment rack of indicator rows and vents
//     kit.seat(x, y, z)                    an operator's seat on a pedestal, facing −z of its frame
//     kit.pipe(from, to, radius, material) a pipe or conduit between two points
//     kit.count() → instances so far;  kit.build(scene) → the meshes (added to the scene)
//   counts are plain numbers a test can hold: a room that loses its furniture loses instances

import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { dress } from './deckSurface';

export const PALETTE = Object.freeze({ black: 0x11151a, dark: 0x282e37, gun: 0x434951, light: 0x939aa4, trim: 0x747a85, paint: 0x69717c, rubber: 0x101014, deck: 0x1c2026 });
export const LAMP = Object.freeze([0.59, 0.8, 1]);
export const FACE = Object.freeze([2.2, 3.3, 5.1]);
// a rail's height over the deck it guards (./shipPlan.js's SIZES.rail holds it)
export const RAIL = 1.1;
const KINDS = Object.freeze({ black: 'dark', dark: 'dark', gun: 'bare', light: 'painted', trim: 'bare', paint: 'painted', rubber: 'rubber', deck: 'bare' });
const FINISH = Object.freeze({ black: [0.46, 0.27], dark: [0.46, 0.27], gun: [0.35, 0.27], light: [0.4, 0.27], trim: [0.29, 0.52], paint: [0.46, 0.27], rubber: [0.88, 0.1], deck: [0.24, 0.62] });

export function createKit({ scan, floors = [0], shade = '' } = {}) {
  const m = {};
  for (const [name, colour] of Object.entries(PALETTE)) {
    const [roughness, metalness] = FINISH[name];
    m[name] = dress(new T.MeshStandardMaterial({ color: colour, roughness, metalness }), KINDS[name], { scan, floors, shade });
  }
  const shapes = {
    box: new T.BoxGeometry(),
    soft: new RoundedBoxGeometry(1, 1, 1, 1, 0.075),
    round: new T.CylinderGeometry(0.5, 0.5, 1, 18),
    flat: new T.PlaneGeometry(),
  };
  const lits = new Map();
  const lit = (r, g, b) => {
    const key = `${r},${g},${b}`;
    if (!lits.has(key)) lits.set(key, new T.MeshBasicMaterial({ color: new T.Color(r, g, b) }));
    return lits.get(key);
  };
  const tells = { white: lit(...FACE), red: lit(1.94, 0.005, 0.044), amber: lit(2.7, 1, 0.25), blue: lit(0.16, 1.3, 3.7), ivory: lit(3.5, 3.1, 2.65) };
  const batches = new Map();
  let base = new T.Matrix4();
  let placed = 0;
  let seed = 4099;
  const rng = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);

  function frame(x, y, z, yaw, fn, tilt = 0) {
    const old = base;
    base = base.clone().multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(tilt, yaw, 0, 'YXZ')).setPosition(x, y, z));
    fn();
    base = old;
  }
  function box(material, x, y, z, w, h, d, { shape = 'box', rx = 0, ry = 0, rz = 0 } = {}) {
    const key = material.uuid + ':' + shape;
    if (!batches.has(key)) batches.set(key, { material, geometry: shapes[shape], transforms: [] });
    const t = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz, 'YXZ')).scale(new T.Vector3(w, h, d)).setPosition(x, y, z);
    batches.get(key).transforms.push(t.premultiply(base));
    placed++;
  }
  function indicator(x, y, z, w = 0.055, h = 0.022, tell = null) {
    const pick = tell ?? [tells.red, tells.amber, tells.ivory, tells.white, tells.white, tells.blue, m.gun, m.black, m.black][Math.floor(rng() * 9)];
    box(m.black, x, y, z, w + 0.015, h + 0.015, 0.016);
    box(pick, x, y, z + 0.011, w, h, 0.012);
  }
  function panel(x, y, z, w, h) {
    box(m.black, x, y, z, w, h, 0.055);
    box(m.dark, x, y, z + 0.028, w - 0.024, h - 0.028, 0.028);
    const cols = Math.max(1, Math.floor(w / 0.103)), rows = Math.max(2, Math.floor(h / 0.1));
    for (let i = 0; i < cols; i++) {
      const tc = x + w * ((i + 0.5) / cols - 0.5);
      for (let j = 0; j < rows; j++) {
        const ty = y + h * ((j + 0.5) / rows - 0.5);
        const r = rng();
        if (r > 0.72) box(m.black, tc, ty, z + 0.05, 0.039, 0.039, 0.029, { shape: 'round', rx: Math.PI / 2 });
        else if (r > 0.17) indicator(tc, ty, z + 0.05, 0.059, rng() > 0.55 ? 0.04 : 0.018);
        else for (let k = -1; k < 2; k++) box(rng() > 0.4 ? tells.white : m.black, tc, ty + k * 0.018, z + 0.05, 0.05, 0.007, 0.008);
      }
    }
  }
  // A console desk: plinth, worktop, a hooded screen tilted to the operator, a keyboard, side keys.
  function desk(x, y, z, screen, { w = 1.15 } = {}) {
    frame(x, y, z, 0, () => {
      box(m.dark, 0, 0.36, 0, w - 0.06, 0.72, 0.6, { shape: 'soft' });
      box(m.black, 0, 0.3, 0.3, w - 0.2, 0.5, 0.05);
      for (let k = 0; k < 5; k++) box(m.gun, 0, 0.16 + k * 0.06, 0.33, w - 0.5, 0.022, 0.02);
      box(m.paint, 0, 0.78, 0.02, w, 0.14, 0.86, { shape: 'soft' });
      box(m.trim, 0, 0.855, 0.02, w - 0.02, 0.012, 0.84);
      frame(0, 1.06, -0.18, 0, () => {
        box(m.gun, 0, 0, 0, w * 0.56, 0.44, 0.12, { shape: 'soft' });
        box(m.black, 0, 0, 0.045, w * 0.5, 0.38, 0.06, { shape: 'soft' });
        box(screen, 0, 0, 0.08, w * 0.45, 0.33, 1, { shape: 'flat' });
        box(m.gun, 0, 0.25, 0.1, w * 0.58, 0.05, 0.26, { shape: 'soft' });
        panel(w * 0.39, 0, 0.02, w * 0.2, 0.38);
        for (let i = 0; i < 4; i++) indicator(-w * 0.34, 0.12 - i * 0.07, 0.07, 0.05, 0.024, i === 0 ? tells.red : null);
      }, -0.28);
      frame(0, 0.87, 0.22, 0, () => {
        box(m.black, 0, 0, 0, w * 0.82, 0.03, 0.27);
        for (let k = -6; k <= 6; k++) for (let j = -1; j <= 1; j++) box(rng() > 0.1 ? m.gun : k < 3 ? tells.white : tells.red, (k * w * 0.82) / 14, 0.024, j * 0.07, 0.05, 0.022, 0.05);
      }, 0.12);
    });
  }
  function rack(x, y, z, w, h) {
    frame(x, y, z, 0, () => {
      box(m.paint, 0, h / 2, -0.04, w, h, 0.4);
      box(m.black, 0, h / 2, 0.17, w - 0.1, h - 0.16, 0.08);
      const rows = Math.max(2, Math.round((h - 0.5) / 0.5));
      for (let i = 0; i < rows; i++) {
        const cy = 0.34 + (i + 0.5) * ((h - 0.5) / rows);
        if (i % 3 === 1) {
          box(m.gun, 0, cy, 0.215, w - 0.2, 0.36, 0.02);
          for (let k = 0; k < 6; k++) box(m.black, 0, cy - 0.13 + k * 0.05, 0.23, w - 0.34, 0.018, 0.012);
        } else panel(0, cy, 0.215, w - 0.2, 0.38);
      }
      box(tells.white, 0, 0.16, 0.2, w - 0.34, 0.026, 0.03);
    });
  }
  function seat(x, y, z) {
    frame(x, y, z, 0, () => {
      box(m.black, 0, 0.03, 0, 0.5, 0.06, 0.5, { shape: 'round' });
      box(m.trim, 0, 0.25, 0, 0.11, 0.42, 0.11, { shape: 'round' });
      box(m.gun, 0, 0.5, 0, 0.56, 0.1, 0.55, { shape: 'soft' });
      box(m.rubber, 0, 0.575, 0, 0.54, 0.1, 0.53, { shape: 'soft' });
      box(m.gun, 0, 0.86, 0.24, 0.54, 0.66, 0.1, { shape: 'soft', rx: 0.12 });
      box(m.rubber, 0, 0.88, 0.19, 0.48, 0.55, 0.09, { shape: 'soft', rx: 0.12 });
      for (const s of [-1, 1]) {
        box(m.gun, s * 0.28, 0.66, 0, 0.05, 0.3, 0.06);
        box(m.black, s * 0.28, 0.82, 0, 0.08, 0.07, 0.4, { shape: 'soft' });
      }
    });
  }
  const a = new T.Vector3(), b = new T.Vector3(), q = new T.Quaternion(), e = new T.Euler(), up = new T.Vector3(0, 1, 0);
  function pipe(from, to, radius = 0.06, material = m.gun) {
    a.fromArray(from);
    b.fromArray(to);
    const length = a.distanceTo(b);
    q.setFromUnitVectors(up, b.clone().sub(a).normalize());
    e.setFromQuaternion(q, 'YXZ');
    box(material, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, radius * 2, length, radius * 2, { shape: 'round', rx: e.x, ry: e.y, rz: e.z });
  }
  return {
    m, lit, tells, box, frame, panel, desk, rack, seat, pipe, indicator, rng,
    count: () => placed,
    build(scene) {
      const meshes = [];
      for (const { material, geometry, transforms } of batches.values()) {
        const mesh = new T.InstancedMesh(geometry, material, transforms.length);
        transforms.forEach((t, i) => mesh.setMatrixAt(i, t));
        scene.add(mesh);
        meshes.push(mesh);
      }
      return meshes;
    },
    dispose() {
      Object.values(m).forEach((x) => x.dispose());
      lits.forEach((x) => x.dispose());
      Object.values(shapes).forEach((x) => x.dispose());
    },
  };
}
