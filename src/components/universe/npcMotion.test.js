/* global process */
// Every ship someone else flies, flown in Node on the frames a visitor's
// screen would draw, and held to what a ship of its size can do
// (src/lib/flight/shipMotion.js). The models are stand-ins (a group each,
// as traffic.test.js's), Math.random seeded, so each run flies the same.
//
// Each case runs the frames three ways: 60 a second, 144 a second, and 60
// with a frame of 100 ms every two seconds (the runtime caps a frame's own
// time at 50 ms, and the scene hands the traffic that time on the ship's
// clock, handling.js's catchUp, as it does in scene.js: everything drawn
// together on one clock). NPC_MOTION_OUT=<file> writes every fault found, for the
// table (scripts/npc-motion.mjs prints it).
import { writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./glbFleet', () => ({ createFleet: () => null }));
vi.mock('./trafficModels', () => ({
  TRAFFIC: {
    starwars: ['tie', 'interceptor', 'xwing', 'shuttle', 'destroyer'],
    rickmorty: ['patrol', 'federation', 'gromflomite', 'meeseeks', 'birdperson'],
  },
}));

const { createTraffic, TYPES } = await import('./traffic');
const { PLACES } = await import('./deep');
const { dockable } = await import('./lanes');
const { MAP_METRE } = await import('../../data/hulls');
const { auditTrack } = await import('../../lib/flight/shipMotion');

const seeded =
  (seed = 7) =>
  () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
let random;
beforeEach(() => {
  random = vi.spyOn(Math, 'random').mockImplementation(seeded(11));
});
afterEach(() => random.mockRestore());

function fakeFleet() {
  const made = [];
  return {
    made,
    has: () => true,
    loaded: () => false,
    want() {},
    make(kind) {
      const m = {
        kind,
        group: new THREE.Group(),
        size: new THREE.Vector3(1, 1, 1),
        update() {},
        dispose() {},
      };
      made.push(m);
      return m;
    },
  };
}

// the frames: `hz` a second for `secs`, with a slow frame of `slow` seconds every `every` seconds
export const PLANS = {
  60: { hz: 60 },
  144: { hz: 144 },
  stutter: { hz: 60, slow: 0.1, every: 2 },
};
const CAP = 0.05; // the runtime's cap on a frame's own time (handling.js's STEP.each)
const { catchUp } = await import('./handling');
function* frames({ hz, slow = 0, every = 0 }, secs) {
  let t = 0;
  let nextSlow = every || Infinity;
  while (t < secs) {
    const dt = slow && t >= nextSlow ? slow : 1 / hz;
    if (dt === slow) nextSlow += every;
    t += dt;
    yield { wall: dt, t };
  }
}

const planet = PLACES.find((p) => p.kind === 'planet' && dockable(p));
const near = {
  x: planet.at[0] + planet.reach + 5,
  y: planet.at[1],
  z: planet.at[2],
  heading: 0,
  speed: 0,
};

// fly the traffic round a ship parked by a planet; every model's frames, by model
function flyTraffic(plan, { crew = 'xwing', fight = false, secs = 120 } = {}) {
  const fleet = fakeFleet();
  const parent = new THREE.Group();
  const traffic = createTraffic(parent, { fleet });
  traffic.setCrew(crew);
  const tracks = new Map(); // model → { kind, samples, clock }
  const nose = new THREE.Vector3();
  const top = new THREE.Vector3();
  for (const { wall, t } of frames(plan, secs)) {
    const dt = Math.min(wall, CAP) * catchUp(Math.min(wall, CAP) * 1000, wall * 1000); // (what the scene hands it: the frame's own time on the ship's clock, scene.js)
    traffic.update(dt, t, near, { fight });
    // what each drawn ship's group is doing this frame, by where its ships are (for the causes)
    const doing = new Map();
    for (const gr of traffic.groups) {
      const phase = gr.peel ? 'peel' : gr.dock ? `dock-${gr.dock}` : gr.veer > 0.01 ? 'veer' : gr.flee > 0.05 ? 'flee' : gr.fade ? 'fade' : 'lane';
      for (const p of gr.ships) doing.set(p.map((v) => v.toFixed(4)).join(), phase);
    }
    for (const m of fleet.made) {
      let tr = tracks.get(m);
      if (!tr) tracks.set(m, (tr = { kind: m.kind, samples: [] }));
      const g = m.group;
      nose.set(0, 0, 1).applyQuaternion(g.quaternion);
      top.set(0, 1, 0).applyQuaternion(g.quaternion);
      tr.samples.push({
        t,
        p: g.position.toArray(),
        nose: nose.toArray(),
        top: top.toArray(),
        s: g.scale.x,
        on: Boolean(g.parent) && g.visible,
        doing: doing.get(
          g.position
            .toArray()
            .map((v) => v.toFixed(4))
            .join(),
        ),
      });
    }
  }
  return [...tracks.values()];
}

// a model is pooled: one track can be several flights; each flight is a run of frames it's drawn in
function flights(tr) {
  const out = [];
  let cur = null;
  for (const s of tr.samples) {
    if (s.on) (cur ??= []).push(s);
    else if (cur) (out.push(cur), (cur = null));
  }
  if (cur) out.push(cur);
  return out;
}

function auditAll(tracks) {
  const rows = [];
  for (const tr of tracks) {
    const metres = TYPES[tr.kind].size / MAP_METRE;
    for (const f of flights(tr)) {
      const r = auditTrack(f, { metres, metre: MAP_METRE });
      rows.push({
        kind: tr.kind,
        metres,
        frames: f.length,
        worst: r.worst,
        faults: r.faults,
        samples: f,
      });
    }
  }
  return rows;
}

const tally = (rows) => {
  const by = {};
  for (const r of rows)
    for (const f of r.faults) {
      const k = `${r.kind}|${f.why}`;
      by[k] ??= {
        kind: r.kind,
        metres: Math.round(r.metres),
        why: f.why,
        frames: 0,
        flights: new Set(),
        worst: 0,
        limit: f.limit,
      };
      by[k].frames++;
      by[k].flights.add(r);
      by[k].worst = Math.max(by[k].worst, f.value);
      const d = r.samples[f.i]?.doing ?? '?';
      by[k].doing ??= {};
      by[k].doing[d] = (by[k].doing[d] ?? 0) + 1;
    }
  return Object.values(by).map((x) => ({ ...x, flights: x.flights.size }));
};

const out = process.env.NPC_MOTION_OUT;
const found = {};
afterAll(() => {
  if (out) writeFileSync(out, JSON.stringify(found, null, 1));
});

describe('everyday traffic flies as ships do', () => {
  for (const [name, plan] of Object.entries(PLANS)) {
    for (const crew of ['xwing', 'cruiser']) {
      for (const fight of [false, true]) {
        it(`${crew}'s traffic at ${name}${fight ? ', running from a fight' : ''}`, () => {
          const rows = auditAll(flyTraffic(plan, { crew, fight, secs: out ? 120 : 15 }));
          const t = tally(rows);
          found[`traffic ${crew} ${name}${fight ? ' fight' : ''}`] = {
            flights: rows.length,
            frames: rows.reduce((n, r) => n + r.frames, 0),
            faults: t,
          };
          expect(rows.length).toBeGreaterThan(0);
          // no step a ship of its size could not make (shipMotion.js says what each is)
          expect(t.map((f) => `${f.kind} ${f.why} ×${f.frames}`)).toEqual([]);
        });
      }
    }
  }
});
