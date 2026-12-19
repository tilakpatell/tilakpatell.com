import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { hullFromTriangles, hullOf, segmentHit } from '../../lib/combat/hulls';
import { pieceCapitalPose } from '../../lib/combat/pose';
import { CAPITAL, JUMP, LENGTH, PARTS, ZONE, createCapital, hullContains, hullHalfBeam, jumpSmear } from './capitalRules';
import { SIDES } from './sides';

// a seeded random, so a fight is the same every time
const seeded = (seed = 7) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const DT = 1 / 60;
// a ship arriving by you: you at the origin facing −z, it 28 ahead and 10 to the right, broadside on
const arrive = (kind = 'destroyer', rand = seeded()) => {
  const cap = createCapital({ rand });
  cap.arrive(kind, [10, -0.5, -28], Math.PI / 2 + 0.3);
  return cap;
};
const run = (cap, seconds, you = null) => {
  const got = [];
  for (let t = 0; t < seconds; t += DT) {
    cap.update(DT, you);
    got.push(...cap.events.splice(0));
  }
  return got;
};
const settle = (cap) => run(cap, JUMP + 0.1);
const types = (events) => events.map((e) => e.type);
// a shot straight through a point (from well before it to well past it)
const through = (cap, p, punch = 1) => cap.hit([p[0], p[1] + 30, p[2]], [p[0], p[1] - 30, p[2]], punch);
const part = (cap, id) => cap.parts.find((p) => p.id === id);

describe('the jump', () => {
  it('arriving, the nose never gets ahead of where the ship comes to rest, and comes to rest there', () => {
    const len = 16;
    let lastNose = -Infinity;
    for (let k = 0; k <= 1; k += 0.02) {
      const { stretch, shift } = jumpSmear('in', k, len);
      const nose = shift + (len * stretch) / 2;
      expect(nose).toBeLessThanOrEqual(len / 2 + 1e-9);
      expect(nose).toBeGreaterThanOrEqual(lastNose - 1e-9); // (it only ever comes forward)
      lastNose = nose;
    }
    expect(jumpSmear('in', 1, len)).toEqual({ stretch: 1, shift: 0 });
    expect(jumpSmear('in', 0, len).stretch).toBeGreaterThan(10);
  });

  it('leaving, the stern never slides back from where it was: the nose streaks away and the stern follows', () => {
    const len = 16;
    let lastStern = -Infinity;
    for (let k = 0; k <= 1; k += 0.02) {
      const { stretch, shift } = jumpSmear('out', k, len);
      const stern = shift - (len * stretch) / 2;
      expect(stern).toBeGreaterThanOrEqual(-len / 2 - 1e-9);
      expect(stern).toBeGreaterThanOrEqual(lastStern - 1e-9);
      lastStern = stern;
    }
    expect(jumpSmear('out', 0, len)).toEqual({ stretch: 1, shift: 0 });
    // and well away by the end
    const end = jumpSmear('out', 1, len);
    expect(end.shift - (len * end.stretch) / 2).toBeGreaterThan(len);
  });

  it('draws the ship as it is at rest, and never with a stretch under one', () => {
    for (const state of ['here', 'dying', null]) expect(jumpSmear(state, 0.5, 16)).toEqual({ stretch: 1, shift: 0 });
    for (const state of ['in', 'out']) for (const k of [-1, 0, 0.3, 1, 2]) expect(jumpSmear(state, k, 16).stretch).toBeGreaterThanOrEqual(1);
  });
});

describe('the capital ship', () => {
  it('has parts for every side’s capital ship: shields over a bridge, a hull, batteries', () => {
    for (const side of Object.values(SIDES)) {
      const def = PARTS[side.capitalShip];
      expect(def, side.id).toBeTruthy();
      expect(def.shields.length).toBeGreaterThanOrEqual(2);
      expect(def.bridge.id).toBe('bridge');
      expect(def.hull.length).toBeGreaterThanOrEqual(3);
      expect(def.batteries.length).toBeGreaterThanOrEqual(4);
      expect(LENGTH[side.capitalShip]).toBeGreaterThan(0);
      for (const p of [...def.shields, def.bridge]) for (const v of p.at) expect(Math.abs(v)).toBeLessThanOrEqual(0.5);
    }
  });

  it('streaks in, is here, launches its fighters from its belly, and jumps away in time', () => {
    const cap = arrive();
    expect(cap.state).toBe('in');
    expect(cap.here).toBe(true);
    let events = settle(cap);
    expect(cap.state).toBe('here');
    expect(types(events)).not.toContain('launch');
    events = run(cap, CAPITAL.launchAt);
    const launch = events.find((e) => e.type === 'launch');
    expect(launch?.wave).toBe(1);
    expect(launch.from[1]).toBeLessThan(cap.at[1]); // (the hangar's under it)
    events = run(cap, CAPITAL.stay - CAPITAL.launchAt + 0.2);
    expect(types(events)).toContain('leaving');
    expect(events.find((e) => e.type === 'leaving').reason).toBe('left');
    expect(cap.state).toBe('out');
    events = run(cap, JUMP + 0.1);
    expect(types(events)).toContain('gone');
    expect(cap.state).toBeNull();
    expect(cap.here).toBe(false);
  });

  it('drifts across your way along its nose while it is here, its parts carried with it', () => {
    const cap = arrive();
    settle(cap);
    const was = [...cap.at];
    const dome = [...part(cap, 'dome0').at];
    run(cap, 2);
    const moved = Math.hypot(cap.at[0] - was[0], cap.at[2] - was[2]);
    expect(moved).toBeCloseTo(CAPITAL.drift * 2, 0);
    // along forward(heading)
    const fx = -Math.sin(cap.heading);
    const fz = -Math.cos(cap.heading);
    expect((cap.at[0] - was[0]) * fz - (cap.at[2] - was[2]) * fx).toBeCloseTo(0, 5);
    const now = part(cap, 'dome0').at;
    expect(Math.hypot(now[0] - dome[0], now[2] - dome[2])).toBeCloseTo(moved, 5);
  });

  it('puts its parts above the hull, the domes astern on a Star Destroyer, and its hangar under it', () => {
    const cap = arrive();
    settle(cap);
    for (const p of cap.parts) {
      if (p.kind === 'hangar' || p.kind === 'reactor') expect(p.at[1]).toBeLessThan(cap.at[1]);
      else if (p.kind === 'shield' || p.kind === 'bridge') expect(p.at[1]).toBeGreaterThan(cap.at[1]);
    }
    // astern: against its nose
    const fx = -Math.sin(cap.heading);
    const fz = -Math.cos(cap.heading);
    const d = part(cap, 'dome0');
    expect((d.at[0] - cap.at[0]) * fx + (d.at[2] - cap.at[2]) * fz).toBeLessThan(0);
    expect(cap.hangar[1]).toBeLessThan(cap.at[1]);
  });

  it('cannot be hit while it is a streak', () => {
    const cap = arrive();
    const d = part(cap, 'dome0');
    expect(through(cap, d.at)).toBeNull();
    expect(cap.targets).toHaveLength(0);
    settle(cap);
    expect(through(cap, d.at)).toBeTruthy();
  });

  it('shields its hull and its bridge while a dome stands, and a shot into the hull splashes off', () => {
    const cap = arrive();
    settle(cap);
    const bridge = part(cap, 'bridge');
    expect(cap.targets.map((t) => t.name)).toEqual(['Shield dome', 'Shield dome']);
    // the hull, under the shield
    const hull = through(cap, cap.at);
    expect(hull?.type).toBe('shielded');
    expect(hull.down).toBe(false);
    // the bridge is under it too: a shot there is the shield's
    const b = through(cap, bridge.at);
    expect(b?.type).toBe('shielded');
    expect(bridge.hp).toBe(CAPITAL.bridgeHp);
    // nothing well away from it
    expect(cap.hit([100, 100, 100], [101, 101, 101])).toBeNull();
  });

  it('loses a dome to enough hits, then the other, and then its bridge is open and it starts to run', () => {
    const cap = arrive();
    settle(cap);
    const [d0, d1] = [part(cap, 'dome0'), part(cap, 'dome1')];
    for (let i = 0; i < CAPITAL.shieldHp - 1; i++) expect(through(cap, d0.at)).toMatchObject({ type: 'part', part: 'dome0', down: false });
    expect(through(cap, d0.at)).toMatchObject({ type: 'part', part: 'dome0', down: true, left: 1 });
    expect(d0.alive).toBe(false);
    expect(through(cap, d0.at)?.type ?? 'nothing').not.toBe('part'); // (gone: nothing there to hit but the hull, shielded still)
    let events = cap.events.splice(0);
    expect(events).toContainEqual({ type: 'part', part: 'dome0', left: 1 });
    expect(types(events)).not.toContain('open');
    // two heavy rounds for the other
    expect(through(cap, d1.at, 8).down).toBe(false);
    expect(through(cap, d1.at, 8).down).toBe(true);
    events = cap.events.splice(0);
    expect(types(events)).toContain('open');
    expect(cap.shielded).toBe(false);
    expect(cap.targets.map((t) => t.name)).toEqual(['Bridge', 'Hangar bay', 'Ion engines', 'Ventral reactor']);
    // the hull sparks now, no shield (attack holds flee clock for combatHold s)
    expect(through(cap, cap.at)?.type).toBe('hull');
    // once combat goes quiet, it runs FLEE seconds on
    events = run(cap, CAPITAL.combatHold + CAPITAL.flee - 1);
    expect(types(events)).not.toContain('leaving');
    events = run(cap, 1.2);
    expect(events.find((e) => e.type === 'leaving')?.reason).toBe('fled');
  });

  it('dies when its bridge goes with the shields down: it lists, goes up along its length and is gone', () => {
    const cap = arrive();
    settle(cap);
    for (const id of ['dome0', 'dome1']) for (let i = 0; i < CAPITAL.shieldHp; i++) through(cap, part(cap, id).at);
    cap.events.length = 0;
    const bridge = part(cap, 'bridge');
    const bridgeHits = Math.ceil(CAPITAL.bridgeHp / CAPITAL.weakMult);
    for (let i = 0; i < bridgeHits - 1; i++) expect(through(cap, bridge.at)).toMatchObject({ type: 'bridge', down: false, crit: true, mult: CAPITAL.weakMult });
    expect(through(cap, bridge.at)).toMatchObject({ type: 'bridge', down: true, crit: true, mult: CAPITAL.weakMult });
    expect(cap.state).toBe('dying');
    expect(cap.here).toBe(true);
    expect(types(cap.events.splice(0))).toContain('dying');
    expect(through(cap, cap.at)).toBeNull(); // (nothing more to shoot)
    expect(cap.targets).toHaveLength(0);
    const events = run(cap, CAPITAL.die + 0.1);
    const blasts = events.filter((e) => e.type === 'blast');
    expect(blasts.length).toBeGreaterThan(8);
    for (const b of blasts) expect(Math.hypot(b.at[0] - cap.at[0], b.at[2] - cap.at[2])).toBeLessThan(cap.len * 0.6);
    expect(cap.roll).toBeGreaterThan(0.5);
    expect(types(events)).toContain('dead');
    expect(types(events)).not.toContain('leaving');
    expect(cap.state).toBeNull();
  });

  it('fires its turbolasers at you when you are in range, and a bolt that passes near enough lands', () => {
    const cap = arrive();
    settle(cap);
    run(cap, CAPITAL.launchAt);
    const you = { x: 0, y: 0, z: 0, heading: 0, speed: 0 };
    const events = run(cap, 12, you);
    const volleys = events.filter((e) => e.type === 'volley');
    expect(volleys.length).toBeGreaterThan(4);
    expect(volleys.length).toBeLessThan((12 / CAPITAL.volley[0] + 1) * 2); // staggered 2-bolt salvos
    for (const v of volleys) expect(Math.hypot(v.to[0] - you.x, v.to[1] - you.y, v.to[2] - you.z)).toBeLessThan(CAPITAL.bolt.spread * 1.5);
    const hits = events.filter((e) => e.type === 'hit');
    expect(hits.length).toBeGreaterThan(0);
    for (const h of hits) expect(h.damage).toBe(CAPITAL.bolt.damage);
    // (and where it met you, for the HUD's arc: near you, the capital's side of you)
    for (const h of hits) expect(Math.hypot(h.from.x - you.x, h.from.y - you.y, h.from.z - you.z)).toBeLessThan(CAPITAL.bolt.r + 3);
    // (sitting still right in front of it, most land; a bolt lands once)
    expect(hits.length).toBeLessThanOrEqual(volleys.length);
    // out of range, nothing
    const far = createCapital({ rand: seeded() });
    far.arrive('destroyer', [10, -0.5, -28], Math.PI / 2);
    settle(far);
    run(far, CAPITAL.launchAt);
    expect(types(run(far, 10, { x: 0, y: 0, z: 200, heading: 0, speed: 0 }))).not.toContain('volley');
  });

  it('bolts fly on past you and die of old age', () => {
    const cap = arrive();
    settle(cap);
    run(cap, CAPITAL.launchAt);
    // you off to one side, in range: the bolts fly, and some miss
    let most = 0;
    const you = { x: 40, y: 0, z: 0, heading: 0, speed: 0 };
    for (let t = 0; t < 6; t += DT) {
      cap.update(DT, you);
      most = Math.max(most, cap.bolts.length);
    }
    expect(most).toBeGreaterThan(0);
    expect(cap.events.some((e) => e.type === 'volley')).toBe(true);
    cap.events.length = 0;
    // (gone: nothing for them to hit, and they die of old age)
    run(cap, CAPITAL.bolt.life + 0.5, null);
    expect(cap.bolts).toHaveLength(0);
  });

  it('launches a second wave when the first is seen off with its shields up, and goes once that one is too', () => {
    const cap = arrive();
    settle(cap);
    run(cap, CAPITAL.launchAt);
    cap.cleared();
    const events = run(cap, CAPITAL.relaunch + 0.1);
    expect(events.find((e) => e.type === 'launch')?.wave).toBe(2);
    cap.cleared();
    expect(cap.events.splice(0).find((e) => e.type === 'leaving')?.reason).toBe('done');
  });

  it('goes at once when its fighters are seen off with its shields down', () => {
    const cap = arrive();
    settle(cap);
    run(cap, CAPITAL.launchAt);
    for (const id of ['dome0', 'dome1']) for (let i = 0; i < CAPITAL.shieldHp; i++) through(cap, part(cap, id).at);
    cap.cleared();
    expect(cap.state).toBe('out');
  });

  it('can be told to leave, once, and not while it is a streak out', () => {
    const cap = arrive();
    settle(cap);
    cap.leave();
    expect(cap.state).toBe('out');
    cap.leave();
    expect(cap.events.filter((e) => e.type === 'leaving')).toHaveLength(1);
    expect(cap.arrive('destroyer', [0, 0, 0], 0)).toBeNull(); // (one at a time)
  });

  it('is each side’s own ship, at its own length', () => {
    for (const side of Object.values(SIDES)) {
      const cap = arrive(side.capitalShip);
      expect(cap.len).toBe(LENGTH[side.capitalShip]);
      settle(cap);
      expect(cap.targets.length).toBe(PARTS[side.capitalShip].shields.length);
      for (const t of cap.targets) expect(t.id.startsWith('cap:')).toBe(true);
    }
  });
});

describe('its hull as solids (ship.js’s), for flying into it', () => {
  it('is one sphere a hull sphere, where the hull is, once it’s here, and follows it as it drifts', () => {
    const cap = arrive();
    expect(cap.solids).toEqual([]); // (jumping in: a smear, not solid)
    settle(cap);
    const s = cap.solids;
    expect(s).toHaveLength(PARTS.destroyer.hull.length);
    s.forEach((o, i) => {
      expect(o.id).toBe(`cap:hull:${i}`);
      expect(o.ship).toBe(true);
      expect(o.r).toBeCloseTo(PARTS.destroyer.hull[i][3] * LENGTH.destroyer, 6);
      expect(o.reach).toBe(o.r);
    });
    const was = [...s[0].at];
    run(cap, 1);
    expect(cap.solids[0].at).not.toEqual(was); // (it drifts, and its hull with it)
    expect(Math.hypot(cap.solids[0].at[0] - cap.at[0], cap.solids[0].at[2] - cap.at[2])).toBeLessThan(LENGTH.destroyer);
  });

  it('is nothing once it’s jumping away', () => {
    const cap = arrive();
    settle(cap);
    cap.leave();
    run(cap, DT);
    expect(cap.state).toBe('out');
    expect(cap.solids).toEqual([]);
  });
});

describe('the hull as the game’s shapes (the galaxy’s hulls design)', () => {
  const bin = readFileSync(new URL('../../../scripts/fixtures/bf2017/physics/destroyer-hull.bin', import.meta.url));
  const SD = hullOf(bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
  const hulls = { get: (kind) => (kind === 'destroyer' ? SD : null) };
  // a point in the ship's own frame (shares of its length: right, up, forward) where it's drawn
  const on = (cap, [r, u, f]) => {
    const p = pieceCapitalPose(cap);
    const m = p.basis;
    return [cap.at[0] + (m[0] * r + m[3] * u + m[6] * f) * cap.len, cap.at[1] + (m[1] * r + m[4] * u + m[7] * f) * cap.len, cap.at[2] + (m[2] * r + m[5] * u + m[8] * f) * cap.len];
  };

  it('a shot at its wing’s edge meets the hull, where the chain of spheres missed; the space beside it stays open', () => {
    const spheres = arrive();
    settle(spheres);
    const cap = createCapital({ rand: seeded(), hulls });
    cap.arrive('destroyer', [10, -0.5, -28], Math.PI / 2 + 0.3);
    settle(cap);
    expect(through(spheres, on(spheres, [0.25, 0, -0.35]))).toBeNull();
    const hit = through(cap, on(cap, [0.25, 0, -0.35]));
    expect(hit).toMatchObject({ type: 'shielded', down: false });
    expect(hit.property).toBe(132);
    expect(through(cap, on(cap, [0.5, 0, -0.35]))).toBeNull();
    // the shield domes are still the chain's own spheres over the hull
    expect(through(cap, part(cap, 'dome0').at)?.type).toBe('part');
  });

  // ── the fight on the hull: the parts are places on it, not balls standing off it ──
  const onHull = (top = SD.rays.box[4]) => {
    const cap = createCapital({ rand: seeded(), hulls });
    cap.arrive('destroyer', [10, -0.5, -28], Math.PI / 2 + 0.3, { top });
    settle(cap);
    return cap;
  };
  // how far a point is from the hull’s surface straight under (or over) it
  const offHull = (cap, p) => {
    const r = segmentHit(SD, pieceCapitalPose(cap), [p[0], p[1] + 5, p[2]], [p[0], p[1] - 5, p[2]]);
    return r ? Math.abs(r.point[1] - p[1]) : Infinity;
  };

  it('seats every part on the hull, the domes on the top of the tower', () => {
    const cap = onHull();
    for (const p of cap.parts) expect(p.seated).toBe(true);
    for (const id of ['dome0', 'dome1']) expect(offHull(cap, part(cap, id).at)).toBeLessThan(0.05);
    // (the bridge is on the tower’s front: met looking back at it from ahead)
    const bridge = part(cap, 'bridge');
    const m0 = pieceCapitalPose(cap).basis;
    const front = segmentHit(SD, pieceCapitalPose(cap), [bridge.at[0] + m0[6] * 3, bridge.at[1], bridge.at[2] + m0[8] * 3], [bridge.at[0] - m0[6], bridge.at[1], bridge.at[2] - m0[8]]);
    expect(Math.hypot(front.point[0] - bridge.at[0], front.point[2] - bridge.at[2])).toBeLessThan(0.05);
    // the tower’s top is the top of the ship: a dome sits within a twentieth of its length of it
    const top = cap.at[1] + SD.rays.box[4] * cap.len;
    expect(top - part(cap, 'dome0').at[1]).toBeLessThan(0.05 * cap.len);
    expect(top - part(cap, 'dome0').at[1]).toBeGreaterThanOrEqual(0);
    // each on its own side of the ship’s middle
    const side = (p) => {
      const m = pieceCapitalPose(cap).basis;
      return (p.at[0] - cap.at[0]) * m[0] + (p.at[1] - cap.at[1]) * m[1] + (p.at[2] - cap.at[2]) * m[2];
    };
    expect(side(part(cap, 'dome0')) * side(part(cap, 'dome1'))).toBeLessThan(0);
    // and the rules’ own table is left as it was written
    expect(PARTS.destroyer.shields[0].at).toEqual([0.065, 0.02, -0.44]);
  });

  it('a shot that meets the hull on a dome is the dome’s, and says which way the hull faces there', () => {
    const cap = onHull();
    const dome = part(cap, 'dome0');
    const hit = through(cap, dome.at, 3);
    expect(hit).toMatchObject({ type: 'part', part: 'dome0', down: false });
    expect(dome.hp).toBe(CAPITAL.shieldHp - 3);
    expect(hit.normal[1]).toBeGreaterThan(0.3); // (from above: the face looks up)
    expect(Math.hypot(...hit.normal)).toBeCloseTo(1, 5);
    for (let k = 0; k < 3; k++) expect(hit.at[k]).toBeCloseTo(dome.at[k], 0);
  });

  it('a shot through where a dome’s ball stood, past the hull, hits nothing', () => {
    const cap = onHull();
    const dome = part(cap, 'dome0');
    // level with the dome’s seat, across the ship a little above the top of everything: inside its old ball, over the hull
    const y = cap.at[1] + SD.rays.box[4] * cap.len + 0.2;
    expect(Math.abs(y - dome.at[1])).toBeLessThan(dome.r * cap.len);
    expect(cap.hit([dome.at[0] - 30, y, dome.at[2]], [dome.at[0] + 30, y, dome.at[2]])).toBeNull();
    expect(dome.hp).toBe(CAPITAL.shieldHp);
  });

  it('a shot that meets the hull outside every part’s zone is the hull’s', () => {
    const cap = onHull();
    const p = on(cap, [0.1, 0, 0.1]); // (out on the wedge, far forward of the tower)
    for (const q of cap.parts) expect(Math.hypot(p[0] - q.at[0], p[2] - q.at[2])).toBeGreaterThan(q.r * cap.len * ZONE);
    const hit = through(cap, p);
    expect(hit.type).toBe('shielded');
    expect(hit.normal).toBeDefined();
    expect(hit.part).toBeTypeOf('number');
  });

  it('the bridge is the hull’s until the shields are down, then a shot on its seat is the bridge’s', () => {
    const cap = onHull();
    const bridge = part(cap, 'bridge');
    // from ahead of the tower, looking back at its front: where the bridge is seated
    const m = pieceCapitalPose(cap).basis;
    const ahead = [bridge.at[0] + m[6] * 4, bridge.at[1], bridge.at[2] + m[8] * 4];
    const into = [bridge.at[0] - m[6] * 1, bridge.at[1], bridge.at[2] - m[8] * 1];
    expect(cap.hit(ahead, into)?.type).not.toBe('bridge');
    expect(bridge.hp).toBe(CAPITAL.bridgeHp);
    for (const id of ['dome0', 'dome1']) through(cap, part(cap, id).at, CAPITAL.shieldHp);
    expect(cap.shielded).toBe(false);
    expect(cap.hit(ahead, into, 1)).toMatchObject({ type: 'bridge', part: 'bridge', crit: true, mult: CAPITAL.weakMult });
    expect(bridge.hp).toBeCloseTo(CAPITAL.bridgeHp - CAPITAL.weakMult, 6);
  });

  it('the turbolasers fire from the hull’s skin', () => {
    const cap = onHull();
    const you = { x: cap.at[0] + 6, y: cap.at[1] + 12, z: cap.at[2] + 6, heading: 0, speed: 0 };
    // (it drifts as it fires: each volley is checked against the hull where it is then)
    let volleys = 0;
    for (let t = 0; t < CAPITAL.launchAt + 8; t += DT) {
      cap.update(DT, you);
      for (const e of cap.events.splice(0)) {
        if (e.type !== 'volley') continue;
        volleys++;
        expect(offHull(cap, e.from)).toBeLessThan(0.05);
      }
    }
    expect(volleys).toBeGreaterThan(0);
  });

  it('a part the hull has nothing under keeps its ball', () => {
    // a ship whose top is set far above its hull: every mark hangs over it, past the seat’s reach
    const cap = onHull(SD.rays.box[4] + 0.6);
    for (const p of cap.parts) expect(p.seated).toBeFalsy();
    expect(through(cap, part(cap, 'dome0').at)?.type).toBe('part');
  });

  it('seats its parts again when the hull under it changes: the model’s in place of the stand-in’s', () => {
    // the stand-in: a slab, its top a twentieth of its length over its middle, far under the model's tower
    const g = new THREE.BoxGeometry(0.3, 0.1, 1);
    const slab = hullFromTriangles(g.attributes.position.array, g.index.array);
    let shapes = slab;
    const cap = createCapital({ rand: seeded(), hulls: { get: () => shapes } });
    cap.arrive('destroyer', [10, -0.5, -28], Math.PI / 2 + 0.3, { top: SD.rays.box[4] });
    settle(cap);
    expect(part(cap, 'dome0').seated).toBe(true);
    const onSlab = part(cap, 'dome0').at[1];
    expect(onSlab - cap.at[1]).toBeCloseTo(0.05 * cap.len, 1);
    // the model lands: its hull in the stand-in's place
    shapes = SD;
    run(cap, DT);
    for (const id of ['dome0', 'dome1']) expect(offHull(cap, part(cap, id).at)).toBeLessThan(0.05);
    expect(part(cap, 'dome0').at[1]).toBeGreaterThan(onSlab + 0.5); // (up on the tower)
    expect(through(cap, part(cap, 'dome0').at)).toMatchObject({ type: 'part', part: 'dome0' });
  });

  it('refit: the model drawn changed and its top with it, the parts sit on the new top', () => {
    const cap = createCapital({ rand: seeded() }); // (no shapes: each part's ball, at its mark under the top)
    cap.arrive('destroyer', [10, -0.5, -28], Math.PI / 2 + 0.3, { top: 0.2 });
    settle(cap);
    const was = part(cap, 'dome0').at[1];
    cap.refit({ top: 0.1 });
    expect(part(cap, 'dome0').at[1]).toBeCloseTo(was - 0.1 * cap.len, 6);
    expect(through(cap, part(cap, 'dome0').at)).toMatchObject({ type: 'part', part: 'dome0' });
  });

  it('seats its parts when its shapes come after it has arrived', () => {
    let here = false;
    const cap = createCapital({ rand: seeded(), hulls: { get: () => (here ? SD : null) } });
    cap.arrive('destroyer', [10, -0.5, -28], Math.PI / 2 + 0.3, { top: SD.rays.box[4] });
    settle(cap);
    expect(part(cap, 'dome0').seated).toBeFalsy();
    here = true;
    run(cap, DT);
    expect(part(cap, 'dome0').seated).toBe(true);
  });
});

describe('3-stage Star Destroyer assault and oriented wedge hull checks', () => {
  it('uses physical bolt radii, halves shield cap/regen per dome, and deflects 88% of hull hits while shielded', () => {
    expect(CAPITAL.bolt.r).toBeLessThanOrEqual(0.14);
    const cap = arrive();
    settle(cap);
    const startHull = cap.hullHp;
    const hit = through(cap, cap.at, 10);
    expect(hit).toMatchObject({ type: 'shielded', deflected: CAPITAL.shieldDeflect });
    expect(cap.hullHp).toBeCloseTo(startHull - 10 * (1 - CAPITAL.shieldDeflect), 5);
    through(cap, part(cap, 'dome0').at, CAPITAL.shieldHp);
    expect(cap.shieldMax).toBeCloseTo(CAPITAL.shieldMax * 0.5, 5);
  });

  it('halts TIE launches when hangar is crippled, prevents fleeing when engines are down or player attacks, and dies on ventral reactor kill', () => {
    const cap = arrive();
    settle(cap);
    for (const id of ['dome0', 'dome1']) through(cap, part(cap, id).at, CAPITAL.shieldHp);
    expect(cap.stage).toBe(2);
    // active combat holds flee clock paused past CAPITAL.flee
    for (let i = 0; i < 6; i++) {
      run(cap, 4);
      through(cap, cap.at, 0.5);
    }
    expect(cap.state).toBe('here');
    // disabling ventral hangar (attacked from below) blocks relaunch; stern engines (attacked from astern) prevent flee
    const fromBelow = (p, punch) => cap.hit([p[0], p[1] - 30, p[2]], [p[0], p[1] + 30, p[2]], punch);
    fromBelow(part(cap, 'hangar').at, CAPITAL.hangarHp);
    expect(cap.hangarDown).toBe(true);
    const eng = part(cap, 'engines').at;
    const fx = -Math.sin(cap.heading), fz = -Math.cos(cap.heading);
    cap.hit([eng[0] - fx * 30, eng[1], eng[2] - fz * 30], [eng[0] + fx * 2, eng[1], eng[2] + fz * 2], CAPITAL.engineHp);
    expect(cap.enginesDown).toBe(true);
    expect(cap.stage).toBe(3);
    cap.cleared();
    run(cap, CAPITAL.relaunch + CAPITAL.combatHold + CAPITAL.flee + 10);
    expect(cap.state).toBe('here');
    // ventral reactor takes 2.5x critical damage and kills ship
    const r = fromBelow(part(cap, 'reactor').at, 1);
    expect(r).toMatchObject({ type: 'bridge', part: 'reactor', crit: true, mult: CAPITAL.weakMult });
    fromBelow(part(cap, 'reactor').at, CAPITAL.reactorHp);
    expect(cap.state).toBe('dying');
  });

  it('rejects phantom hits 678 m above a Star Destroyer midline while accepting hits on deck and tower', () => {
    const len = LENGTH.destroyer; // 43.2 u (1,600 m)
    const ship = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, bank: 0 };
    expect(hullHalfBeam('destroyer', len)).toBeCloseTo(len * 0.28, 4);
    expect(hullContains('destroyer', len, ship, { x: 0, y: 0, z: 0 })).toBe(true);
    // aft bridge tower (u ~ 0.18 -> z ~ +13.8 u in nose -Z frame)
    expect(hullContains('destroyer', len, ship, { x: 0, y: len * 0.13, z: len * 0.32 })).toBe(true);
    // empty space 18.3 u (~678 m) above midship inside old 24.9 u sphere
    expect(hullContains('destroyer', len, ship, { x: 0, y: 18.3, z: 0 })).toBe(false);
    // outside narrow bow taper
    expect(hullContains('destroyer', len, ship, { x: len * 0.22, y: 0, z: -len * 0.42 })).toBe(false);
  });
});
