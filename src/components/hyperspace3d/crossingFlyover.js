// The galaxy far, far away, flown over: the gate’s crossing (crossing.js’s
// `gate`) after hyperspace. The tunnel’s far end opens (scene.js) onto the
// whole galaxy, seen from high over its disc; the ship dives at it, the
// camera chasing it down to skim the arms, stars and gas streaming by under
// it, sweeps out along an arm round the galaxy’s heart toward the system it
// opens by, lit on the disc (Tatooine, out on the Outer Rim, unless you were
// last somewhere else: galaxy/lastSystem.js), and blasts on at it as the
// light comes up white (the owner’s pick of the blast-offs, 2026-12-10:
// “Flyover”). Under the white the galaxy’s page is made and waiting, and its
// own arrival (the ship dropping out of lightspeed by that system,
// galaxy/systems.js’s arrival) plays as the white goes: the overlay says so
// as the white peaks (lib/emerge.js).
//
// The galaxy is the map’s own miniature of it (galaxy/gateway.js, by
// galaxy/shared/gateway.js): its stars, gas and the systems lit where they
// are, laid flat and held still, its gate left out (the ship has just come
// through it). It is seen through the chase view’s lens from the chase
// view’s place (crossing.js’s CHASE_VIEW): the ship rides where that camera
// has it (rideShip.js), banked into each turn, so the galaxy swings round it.
//
// FLYOVER: { fly, white, fade }, ms (from the way out’s start, T.tunnel)
// markAt(id) → where a system is lit on the disc, [x, y, z]
// wayTo(mark) → the ship’s way there, keyed: [[s, [x, y, z]], …]
// flyoverAt(s, way) → { at, ahead, bank, speed } (pure): the ship’s place,
//   its heading (a unit vector), its bank (rad, + to the right) and speed,
//   `s` seconds in
// crossingFlyover({ view, to }) → { scene, camera, end, below(t), whiteAt(t),
//   emerged(t), shipAt(t), update(t), dispose() }   (`to` a system’s id)

import * as THREE from 'three';
import { SYSTEM_MARKS, buildGateway, openingMark } from '../galaxy/shared/gateway';
import { emergeWhere } from '../../lib/emerge';
import { CHASE_VIEW } from './crossing';
import { buildFlyoverGalaxy } from './flyoverGalaxy';
import { T, clamp, ease } from './timeline';

export const FLYOVER = Object.freeze({ fly: 3950, white: 450, fade: 650 });
const GATE = 60; // the gate’s radius the galaxy is built round (its disc is 4.2 of it)
const DISC = 4.2 * GATE;
const SPACE = [3 / 255, 7 / 255, 18 / 255]; // (scene.js’s deep blue-black)
// where a system is lit on the disc (gateway.js puts each system’s light so)
// (one near the heart put out past its clear middle, as gateway.js puts it)
export function markAt(id) {
  const [x, z] = SYSTEM_MARKS[id] ?? SYSTEM_MARKS.tatooine;
  const k = DISC * 0.92 * Math.max(1, (GATE * 1.5 * 1.08) / (Math.hypot(x, z) * DISC * 0.92 || 1));
  return [x * k, DISC * 0.012, z * k];
}
// the disc is clear of stars and gas this far round its heart (gateway.js’s
// CLEAR: where the map’s gate stands), so the way keeps out past it
export const HEART = 1.5 * GATE;

// The ship’s way round the disc’s heart, its angles from the way the system
// lies (so every system is come at the same way): a spiral, in round the
// heart from far over the disc’s rim to the system, its radius shrinking the
// same share for every degree swept (a log spiral: its heading keeps one
// angle to the heart all along, so it turns one way only and its bank never
// flips), and on past the system (for its heading there); but bent in over
// the arms half way round, nearer the heart than the system and its bright
// middle in view, and out again along them to it (`dip`: nothing at either
// end, its slope nothing there too, and never in past the heart's clear
// middle). It comes down in a
// dive, steep at first, the whole galaxy below and ahead, levelling out low
// over the arms half way round, and lifts to the system’s height at it. It
// is flown at a speed of its own: each share of it reached at its time (see
// wayTo), down the dive fast, slow and low over the arms, quickening into a
// blast at the system, there as the white peaks. Between those the distance
// flown is a smooth curve in time that never turns back (Fritsch and
// Carlson’s): no jolt in its speed.
const SWEEP = [150, -18]; // degrees round from the system’s way, start to end
const FAR = 300; // its radius at the start
const HIGH = 330; // its height at the start
const SKIM = 10; // and over the arms
const DOWN = 0.45; // the share of the way at which it is down on them
const ON_MARK = SWEEP[0] / (SWEEP[0] - SWEEP[1]); // the share at the system
const SHARES = [0, 0.22, DOWN, 0.6, ON_MARK, 1];
const WHEN = [0, 0.85, 1.8, 2.95, FLYOVER.fly / 1000]; // (the last share’s, after, it works out)
const BLAST = 1.6; // how much faster past the system than up to it
const IN_TO = 0.55; // how near the heart the way comes over the arms, a share of the disc's radius
const DIP_MOST = 0.25; // and the most it bends in, a share of its radius
// the bend in: nothing at either end of the way to the system, its slope nothing there, all of it half way
export const dip = (x) => (x <= 0 || x >= 1 ? 0 : 16 * x * x * (1 - x) * (1 - x));
// how far it bends in on the way to a system `out` from the heart: to IN_TO of the disc half way
// round, but never so far that it could come in past the heart's clear middle
export function dipTo(out) {
  const half = FAR * (out / FAR) ** 0.5;
  return clamp(Math.min(1 - (IN_TO * DISC) / half, 1 - (HEART + 5) / out, DIP_MOST));
}
const smooth = (a, b, x) => {
  const k = clamp((x - a) / (b - a));
  return k * k * (3 - 2 * k);
};

// the slopes of a smooth curve through (x, y) that never turns back where they don’t
function monotone(x, y) {
  const n = x.length;
  const d = x.slice(1).map((v, i) => (y[i + 1] - y[i]) / (v - x[i]));
  const m = x.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2));
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const h = Math.hypot(a, b);
    if (h > 3) {
      m[i] = (3 * a * d[i]) / h;
      m[i + 1] = (3 * b * d[i]) / h;
    }
  }
  return m;
}

export function wayTo(mark) {
  const at = Math.atan2(mark[2], mark[0]);
  const out = Math.max(Math.hypot(mark[0], mark[2]), HEART + 5);
  const bend = dipTo(out);
  const place = (w) => {
    const a = at + ((SWEEP[0] + (SWEEP[1] - SWEEP[0]) * w) * Math.PI) / 180;
    const r = FAR * (out / FAR) ** (w / ON_MARK) * (1 - bend * dip(w / ON_MARK));
    const fall = Math.max(0, 1 - w / DOWN);
    const y = SKIM + (HIGH - SKIM) * fall * fall + (mark[1] + 1.5 - SKIM) * smooth(0.7, ON_MARK, w);
    return new THREE.Vector3(r * Math.cos(a), y, r * Math.sin(a));
  };
  // (as many points as puts one on the system, its share being 150 / 168)
  const N = 252;
  const curve = new THREE.CatmullRomCurve3(
    Array.from({ length: N + 1 }, (_, i) => place(i / N)),
    false,
    'centripetal',
  );
  // the table three.js turns a share of the length into a place on the curve by: the one the shares are read from
  curve.arcLengthDivisions = N * 4;
  const lengths = curve.getLengths();
  // how far along the curve each share of it is
  const L = SHARES.map((w) => lengths[Math.round(w * N * 4)]);
  // past the system it goes on faster than its blast up to it
  const n = WHEN.length;
  const last = (L[n - 1] - L[n - 2]) / (WHEN[n - 1] - WHEN[n - 2]);
  const when = [...WHEN, WHEN[n - 1] + (L[n] - L[n - 1]) / (BLAST * last)];
  return { curve, total: lengths[N * 4], L, when, m: monotone(when, L) };
}

// how far along it is `s` seconds in, as a share of the whole curve
function along(s, way) {
  const { when } = way;
  const n = when.length;
  if (s >= when[n - 1]) return Math.min(1, (way.L[n - 1] + way.m[n - 1] * (s - when[n - 1])) / way.total);
  let i = 0;
  while (i < n - 2 && s > when[i + 1]) i++;
  const h = when[i + 1] - when[i];
  const u = clamp((s - when[i]) / h);
  const u2 = u * u;
  const u3 = u2 * u;
  const d = (2 * u3 - 3 * u2 + 1) * way.L[i] + (u3 - 2 * u2 + u) * h * way.m[i] + (-2 * u3 + 3 * u2) * way.L[i + 1] + (u3 - u2) * h * way.m[i + 1];
  return d / way.total;
}

// its speed `s` seconds in, from how far it goes in a moment
const speedOf = (s, way) => ((along(s + 0.005, way) - along(Math.max(0, s - 0.005), way)) * way.total) / (s + 0.005 - Math.max(0, s - 0.005));

const UP = new THREE.Vector3(0, 1, 0);
const BANK_MOST = 0.62;
const p = new THREE.Vector3();
const f = new THREE.Vector3();
const f2 = new THREE.Vector3();


export function flyoverAt(s, way) {
  const t = Math.max(0, s);
  const u = along(t, way);
  way.curve.getPointAt(u, p);
  way.curve.getTangentAt(u, f);
  // banked into the turn: as hard as it turns (its heading’s change a second), the way it turns
  const dt = 0.05;
  way.curve.getTangentAt(along(t + dt, way), f2);
  const a = Math.atan2(f.x, f.z);
  const b = Math.atan2(f2.x, f2.z);
  const turn = Math.atan2(Math.sin(b - a), Math.cos(b - a)) / dt;
  const bank = Math.max(-BANK_MOST, Math.min(BANK_MOST, -turn * 0.8));
  const speed = speedOf(t, way);
  return { at: p.toArray(), ahead: f.toArray(), bank, speed };
}

// from when till when, s, the camera comes round from the galaxy’s heart to the chase view
const LOOK_IN = [0.5, 1.9];
// and its painted gas turned down, from all of it to FLAT.low, as the ship comes down among the clouds (no sheet close to)
const FLAT = Object.freeze({ from: 0.8, till: 2, low: 0.3 });

export function crossingFlyover({ view, to = null } = {}) {
  // (to the system the galaxy says it opens on, once it is up under the tunnel: lib/emerge.js; else the
  // one it will open on by its own rule, or the one it was given. Fixed as the flight begins.)
  let way = null;
  const wayNow = () => (way ??= wayTo(markAt(to ?? emergeWhere('gate') ?? openingMark())));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color().setRGB(...SPACE, THREE.SRGBColorSpace);
  const galaxy = buildGateway(GATE);
  // laid flat and held still, its gate out of it
  const [disc] = galaxy.group.children;
  disc.rotation.set(0, 0, 0);
  const gate = galaxy.group.getObjectByName('gate-face');
  if (gate) gate.visible = false;
  galaxy.update(0, null, 0);
  // the stars let grow as they go by (the map hangs it far off, its points kept small)
  const points = [];
  galaxy.group.traverse((o) => o.isPoints && o.material.uniforms?.uMost && points.push(o.material.uniforms));
  for (const u of points) u.uMost.value *= 2.2;
  // and its gas whole to the middle: the map keeps it clear there for its gate, which is left out here
  let gas = null;
  galaxy.group.traverse((o) => o.isMesh && o.material.uniforms?.uHole && ((o.material.uniforms.uHole.value = 0), (gas = o.material.uniforms)));
  // and in depth: clouds and stars the ship flies in among (flyoverGalaxy.js), in the disc's own turn of it
  const depth = buildFlyoverGalaxy(DISC);
  disc.children[0].add(depth.group);
  scene.add(galaxy.group);

  const camera = new THREE.PerspectiveCamera(CHASE_VIEW.fov, 1, 0.3, 4000);
  const tilt = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -CHASE_VIEW.tilt);
  const roll = new THREE.Quaternion();
  const basis = new THREE.Matrix4();
  const fw = new THREE.Vector3();
  const r = new THREE.Vector3();
  const u = new THREE.Vector3();
  const back = new THREE.Vector3();
  const inward = new THREE.Vector3();
  const side = new THREE.Vector3();
  const top = new THREE.Vector3();
  const look = new THREE.Quaternion();
  const Z = new THREE.Vector3(0, 0, 1);
  const secs = (t) => (t - T.tunnel) / 1000;
  const fly = FLYOVER.fly / 1000;
  const end = T.tunnel + FLYOVER.fly + FLYOVER.fade;

  return {
    scene,
    camera,
    end,
    // drawn under the tunnel as its far end opens, till the white has it
    below: (t) => (t >= T.tunnel - 50 && secs(t) < fly ? { scene, camera } : null),
    whiteAt(t) {
      const s = secs(t) * 1000;
      if (s < FLYOVER.fly - FLYOVER.white) return 0;
      if (s < FLYOVER.fly) return ease(clamp((s - (FLYOVER.fly - FLYOVER.white)) / FLYOVER.white));
      return 1 - ease(clamp((s - FLYOVER.fly) / FLYOVER.fade));
    },
    emerged: (t) => secs(t) >= fly,
    // the ride ship’s own bank (the camera takes a little of it), and as much of it as shows under the white
    shipAt(t) {
      if (t < T.tunnel) return null;
      const s = secs(t);
      // (a bank to the right is a roll the other way about its nose, which points away)
      return { roll: -flyoverAt(s, wayNow()).bank * 0.65, fade: 1 - clamp((s - (fly - 0.12)) / 0.12) };
    },
    update(t) {
      if (t < T.tunnel - 50) return;
      const s = Math.max(0, secs(t));
      const { at, ahead, bank } = flyoverAt(s, wayNow());
      // the chase view’s place behind and above it, looking along its way, tilted down at it
      fw.set(...ahead);
      r.crossVectors(fw, UP).normalize();
      u.crossVectors(r, fw);
      basis.makeBasis(r, u, back.copy(fw).negate());
      camera.quaternion.setFromRotationMatrix(basis).multiply(roll.setFromAxisAngle(Z, -bank * 0.35)).multiply(tilt);
      // but high over the disc its way runs round the galaxy, not at it: so the camera looks at the
      // galaxy’s heart there, the whole of it before the ship, and comes round to the chase view as
      // the ship comes down over the arms
      const heart = 1 - ease(clamp((s - LOOK_IN[0]) / (LOOK_IN[1] - LOOK_IN[0])));
      if (heart > 0) {
        inward.set(...at).negate().normalize();
        side.crossVectors(inward, UP).normalize();
        top.crossVectors(side, inward);
        basis.makeBasis(side, top, back.copy(inward).negate());
        look.setFromRotationMatrix(basis);
        camera.quaternion.slerp(look, heart);
      }
      // (the point it looks at, ahead of the ship and above it; the camera back from that, as flightRig.js has it)
      back.set(0, 0, 1).applyQuaternion(camera.quaternion);
      camera.position.set(...at).addScaledVector(fw, CHASE_VIEW.ahead).addScaledVector(u, CHASE_VIEW.up).addScaledVector(back, CHASE_VIEW.dist);
      if (view) for (const star of points) if (star.uScale) star.uScale.value = 0.85 * view.y;
      depth.update(camera, view);
      if (gas?.uGain) gas.uGain.value = 1 - (1 - FLAT.low) * ease(clamp((s - FLAT.from) / (FLAT.till - FLAT.from)));
    },
    dispose() {
      depth.dispose();
      galaxy.dispose();
    },
  };
}
