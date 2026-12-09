// What pulls the ship each frame, drawn: the Maw's gravity (maw.js), a
// generated black hole's by the same rules (`wells`), a star's flown too
// near (starHeat.js: its heat is the scene's to take off the shields), and
// the two great portals' pulls (pull.js: the Maelstrom's tractor beam, the Curve
// Rift's grab). The scene hands it the stepped ship and takes back where
// it's been pulled to; this draws the beam (a pale cone from the gate to the
// ship, pulsing) and squashes the ship in the Rift's grab, and says so in
// the HUD's note. Into the gate, it's the gate's own way through (the
// scene's 'portal', the page's jump into /galaxy); into the Rift, the Rick
// portal's crossing (the scene's cross, then portalThrough).
//
// createPulls(parent, { model() (the ship's: its pivot squashed), note(text), emit(event), through(portalId), reduced, tide(ship), wells(), stars(), companions() })
//   → { step(ship, { boost, dt, now, off }) → ship (and drawn), k (a black hole's pull, else the tide's, 0 … 1), maw (the
//       pullAt there of the black hole that has it, the Maw or a well, held or not: its `well` says whose), heat (the
//       heatAt there of the star that has it, or null), state (pull.js's), dispose() }
//   stars(), companions() → the lights near (the expanse's: lighting.js's and the generated ones) and the solids near,
//     of which those marked hot (a generated system's companions) are stars too: the one that has the ship hardest
//     draws it in, on top of any other pull
//   wells() → [well]: the black holes out in the generated universe near enough to pull (maw.js's wellOf: the scene's,
//     of those drawn near), asked where the Maw's pull isn't; the hardest of them has the ship
//   off: nothing pulls (held at a pose, on foot, mid-jump, crossing), and where the ship is after it, it was put
//   trip: where the autopilot's taking it, or null (pull.js: a pull takes a ship on a trip only to itself)
//   tide(ship) → { v, k } | null: an event's pull (a black hole's tide, events/playSweeps.js), asked only where the Maw's
//     isn't (its own reach: the tide is none there), and moving the ship as the Maw's does

import * as THREE from 'three';
import { pullAt } from './maw';
import { PULLS, PULL_WORDS, freshPull, pullStep, squashOf } from './pull';
import { driftOf, hottest } from './starHeat';

const UP = new THREE.Vector3(0, 1, 0);

const NONE = [];

export function createPulls(parent, { model = () => null, note = () => {}, emit = () => {}, through = () => {}, reduced = false, tide = () => null, wells = () => NONE, stars = () => NONE, companions = () => NONE } = {}) {
  let st = freshPull();
  let k = 0;
  let maw = null; // (maw.js's pullAt where the ship is: { k, v }, or null)
  let heat = null; // (starHeat.js's heatAt where the ship is, or null)
  // the beam: a cone, narrow at the ship and wide at the gate, open, added light
  // (unit high, its top, +y, at the ship: a twentieth as wide there as at the gate)
  const geo = new THREE.CylinderGeometry(0.05, 1, 1, 24, 1, true);
  const mat = new THREE.MeshBasicMaterial({ color: '#8fd0ff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const beam = new THREE.Mesh(geo, mat);
  beam.name = 'tractor-beam';
  beam.visible = false;
  beam.frustumCulled = false;
  parent.add(beam);
  let base = null; // (the ship's own scale, kept while it's squashed)
  let last = null;

  const step = (ship, { boost = false, dt = 1 / 60, now = 0, off = false, trip = null } = {}) => {
    // the Maw's gravity: drawn in, and carried round with its disk
    let g = ship ? pullAt(ship.x, ship.y, ship.z) : null;
    if (ship && !g)
      for (const w of wells()) {
        const p = pullAt(ship.x, ship.y, ship.z, w);
        if (p && (!g || p.k > g.k)) g = p;
      }
    maw = g;
    if (!ship || off) {
      // The ship may reappear in another sector. Leave the old gate and its
      // effects here, keeping any cooldown earned by breaking free.
      // (and wherever it's flown from next, it was put there: pull.js spares it what it's inside)
      st = { ...(st.phase !== 'free' ? freshPull() : st), restUntil: st.restUntil, seen: null };
      last = null;
      k = 0;
      heat = null;
      draw(model());
      return ship;
    }
    const w = g ?? tide(ship); // (a black hole's, else an event's tide)
    k = w?.k ?? 0;
    let s = w ? { ...ship, x: ship.x + w.v[0] * dt, y: ship.y + w.v[1] * dt, z: ship.z + w.v[2] * dt } : ship;
    // (and a star's, flown too near)
    heat = hottest(ship.x, ship.y, ship.z, stars(), companions());
    if (heat) {
      const [dx, dy, dz] = driftOf(heat, dt);
      s = { ...s, x: s.x + dx, y: s.y + dy, z: s.z + dz };
    }
    const r = pullStep(st, s, { boost, dt, now, trip });
    st = r.st;
    s = r.ship;
    for (const e of r.events) {
      const words = PULL_WORDS[e.id]?.[e.type];
      if (words) note(words);
      if (e.type !== 'through') emit({ type: 'event', id: e.id === 'starwars' ? 'beam' : 'rift', sub: e.type });
      else if (e.id === 'starwars') emit({ type: 'portal', id: 'starwars', beam: true }); // (the gate's way through: the page's jump, joined at its flash)
      else through(e.id);
    }
    // (once through, free again: the far side's its own)
    if (st.phase === 'through') st = { ...freshPull(), restUntil: now + 3 };
    last = s;
    draw(model());
    return s;
  };

  function draw(ship) {
    const p = PULLS.find((q) => q.id === st.id);
    const caught = st.phase !== 'free' && p && last;
    // the beam, from the gate to the ship
    beam.visible = Boolean(caught && p.kind === 'beam');
    if (beam.visible) {
      const a = new THREE.Vector3(...p.at);
      const b = new THREE.Vector3(last.x, last.y, last.z);
      const d = b.clone().sub(a);
      const l = d.length();
      beam.position.copy(a).addScaledVector(d, 0.5);
      beam.quaternion.setFromUnitVectors(UP, d.normalize());
      beam.scale.set(p.gate, l, p.gate); // (as wide as the gate's mouth at the gate)
      const pulse = reduced ? 1 : 0.8 + 0.2 * Math.sin(st.t * 9);
      mat.opacity = 0.06 * st.k * pulse; // (barely there, as the films' are: felt in the haul more than seen)
    }
    // the ship, squashed and stretched in the Rift's grab
    const pivot = ship?.pivot;
    if (!pivot) return;
    const [across, along] = reduced ? [1, 1] : squashOf(st);
    if (across === 1 && along === 1) {
      if (base !== null) pivot.scale.setScalar(base);
      base = null;
      return;
    }
    base ??= pivot.scale.x;
    pivot.scale.set(base * across, base * across, base * along);
  }

  return {
    step,
    get k() {
      return k;
    },
    get maw() {
      return maw;
    },
    get heat() {
      return heat;
    },
    get state() {
      return st;
    },
    dispose() {
      beam.removeFromParent();
      geo.dispose();
      mat.dispose();
    },
  };
}
