// A deck's lamps: every light in a walked room hangs from a fitting the room
// draws, and every fitting it draws lights the room. A room lists its
// fittings once (a `FIXTURES` table); the fitting's lit face, its light and
// its beam in the room's air (lib/three/light/lampAir) are all made from that
// one row, so none of the three can be there without the others.
//
//   kinds: 'bank' a long overhead bank of louvred lamps: an area light the bank's size, facing down
//          'glow' a small lit face (a screen, a marker strip): a point light of short reach
//          'battle' a red battle lamp: dark until the ship's alarm lights it
//   lightsOf(fixtures) → [{ id, kind, type: 'area' | 'point', at, size, colour, power, reach }]   (pure)
//   beamsOf(fixtures, { drop, spread, strength }) → the banks as lampAir's beams   (pure)
//   unlit(fixtures) → [id]   the rows that would draw a fitting and light nothing, or light with no fitting (pure)
//   lampEnv(colour) → a small reflection of a lamp-lit room (a bright roof band, dim walls), for a room's metal
//   createLamps(scene, fixtures, { face }) → { lights, faces: { white, red }, set({ white, red }), dispose() }
//     `faces`: the two lit materials the room builds its lamp faces from, so
//     the alarm dims and reddens the fittings and the light together. `face`:
//     the lit face's own colour where a room was made with one (linear RGB).

import * as T from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';

// A hard, slightly cool white (about 6,800 K), and the battle lamps' red.
export const LAMP_WHITE = Object.freeze([0.93, 0.965, 1]);
export const LAMP_RED = Object.freeze([1, 0.045, 0.03]);

export function lightsOf(fixtures) {
  return fixtures
    .filter((f) => f.power > 0 && f.size?.every((s) => s > 0))
    .map((f) => ({
      id: f.id, kind: f.kind, type: f.kind === 'bank' ? 'area' : 'point', at: f.at, size: f.size,
      colour: f.colour ?? (f.kind === 'battle' ? LAMP_RED : LAMP_WHITE), power: f.power, reach: f.reach ?? 0,
    }));
}

export const beamsOf = (fixtures, { drop, spread = 1.1, strength = 0.5 } = {}) =>
  fixtures.filter((f) => f.kind === 'bank').map((f) => ({ at: f.at, size: f.size, drop: drop ?? f.at[1], spread, colour: f.colour ?? LAMP_WHITE, strength }));

export function unlit(fixtures) {
  const lit = new Set(lightsOf(fixtures).map((l) => l.id));
  const ids = fixtures.map((f) => f.id);
  return [...ids.filter((id) => !lit.has(id)), ...ids.filter((id, i) => ids.indexOf(id) !== i)];
}

// how far over white a lamp's lit face stands (the bloom takes what is over)
const FACE = 2.6;
let ready = false;

export function createLamps(scene, fixtures, { face = LAMP_WHITE.map((c) => c * FACE) } = {}) {
  if (!ready) {
    RectAreaLightUniformsLib.init();
    ready = true;
  }
  const white = new T.MeshBasicMaterial({ color: new T.Color() });
  const red = new T.MeshBasicMaterial({ color: new T.Color() });
  const rows = lightsOf(fixtures).map((row) => {
    const colour = new T.Color(...row.colour);
    let light;
    if (row.type === 'area') {
      light = new T.RectAreaLight(colour, row.power, row.size[0], row.size[1]);
      light.position.fromArray(row.at);
      light.rotation.x = -Math.PI / 2; // (an area light shines along its −z: turned to face the deck)
    } else {
      light = new T.PointLight(colour, row.power, row.reach || 6, 2);
      light.position.fromArray(row.at);
    }
    light.userData.fixture = row.id;
    scene.add(light);
    return { row, light };
  });
  function set({ white: w = 1, red: r = 0 } = {}) {
    white.color.setRGB(face[0] * w, face[1] * w, face[2] * w);
    // (a battle lamp's glass is a dull red when it is out, never black)
    red.color.setRGB(0.12 + 2.6 * r, 0.004 + 0.1 * r, 0.004 + 0.06 * r);
    for (const { row, light } of rows) light.intensity = row.power * (row.kind === 'battle' ? r : row.kind === 'bank' ? w : 0.6 + 0.4 * w);
  }
  set();
  return {
    lights: rows.map((r) => r.light),
    faces: { white, red },
    set,
    dispose() {
      for (const { light } of rows) light.parent?.remove(light);
      white.dispose();
      red.dispose();
    },
  };
}

// What polished metal gives back in a room lit from its roof: a band of
// lamp panels overhead in the lamps' colour, dim walls, a dark deck. Half
// floats, 64 × 32.
export function lampEnv(colour = LAMP_WHITE) {
  const w = 64, h = 32;
  const data = new Uint16Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const l = y > 25 && x % 8 < 2 ? 3.2 : y > 15 ? 0.13 : 0.04;
      const i = (y * w + x) * 4;
      [l * colour[0], l * colour[1], l * colour[2], 1].forEach((v, j) => { data[i + j] = T.DataUtils.toHalfFloat(v); });
    }
  }
  const env = new T.DataTexture(data, w, h, T.RGBAFormat, T.HalfFloatType);
  env.mapping = T.EquirectangularReflectionMapping;
  env.needsUpdate = true;
  return env;
}
