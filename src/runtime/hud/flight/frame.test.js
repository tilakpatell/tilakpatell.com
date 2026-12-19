import { describe, expect, it } from 'vitest';
import { PARTS } from '../../../lib/combat/flight/shipDamage.js';
import { LAMP, LAMPS, TAG_CLEAR, createFrame, fillFlight, lampOf } from './frame.js';

const project = (x, y, z, out) => ((out.x = x), (out.y = y), (out.z = z), out);
const P = (x, y, z) => ({ x, y, z });
const SHIP = { x: 720, y: 450, z: 0, heading: Math.PI / 2, pitch: 0 };
const view = (o = {}) => ({ on: true, gun: true, foot: false, ship: SHIP, hot: false, hit: false, kill: false, static: false, rect: { x: 0, y: 0, w: 1440, h: 900 }, tanHalf: 0.5, h: 900, lock: null, lockName: '', lockText: null, lead: null, life: 0.85, cands: [], mates: null, to: null, goal: null, navMax: 260, ...o });
const fill = (o) => fillFlight(createFrame(), view(o), project);
const r6 = (n) => n.toFixed(6);
const LOCK = { id: 'h1', at: P(700, 400, 50), size: 2, hp: 2, hpMax: 3 };
const LEAD = { x: 720, y: 450, z: 30, t: 0.85 };
// a, b, g off the screen; c on it; d behind; e calm; f the lock
const [A, B, C, D, E, F, G] = [[2000, 450, 10, 1], [-300, 450, 10, 0.5], [720, 450, 100, 1], [720, 450, -50, 1], [3000, 450, 10, 0], [760, 450, -20, 1], [720, 5000, 10, 1]].map(([x, y, z, threat], i) => ({ id: 'abcdefg'[i], at: P(x, y, z), threat }));
const MATES = [[1500, 450, 10], [720, 450, 50], [-100, 450, 10], [720, -500, 10], [720, 1500, 10]].map(([x, y, z], i) => ({ id: `m${i + 1}`, name: `M${i + 1}`, at: P(x, y, z) }));
const GOAL = { at: [720, 450, 100], reach: 10, way: true, name: 'Tatooine', text: null };
const FOOT = { foot: true, gun: false, ship: null, hot: true, lock: { id: 't1', at: P(700, 400, 40), size: 1.8, dist: 12.4 }, lockText: '12 m', bracket: { k: 1.6, min: 26, max: 120 }, goal: { ...GOAL, reach: 0, way: false, text: '35 m', dist: 35.2 }, navMin: 40, navMax: 40 };

describe('the flight HUD’s record', () => {
  it('puts the gun line’s mark `reach` out along the nose (six by default), the flight path’s with it', () => {
    // (SHIP heads π/2: its nose is −x)
    expect(fill().reticle).toMatchObject({ on: true, x: 714, y: 450 });
    expect(fill({ reach: 40 }).reticle).toMatchObject({ on: true, x: 680, y: 450 });
    const slid = fill({ reach: 40, course: { direction: [0, 1, 1], danger: false } }).path;
    expect([slid.on, slid.x, slid.y]).toEqual([true, 720, 490]);
  });
  it('marks the lock at its own size on the screen, no wider than 0.84 of the view’s height, and leads it', () => {
    const { lock } = fill({ lock: LOCK, lockName: 'TIE', hot: true });
    expect(lock).toMatchObject({ on: true, x: 700, y: 400, z: 50, hot: true, name: 'TIE', text: null, tough: true });
    expect([lock.r, lock.dist, lock.hp].map(r6)).toEqual(['36.000000', r6(Math.sqrt(5400)), '0.666667']);
    expect([500, 5, -5].map((z) => fill({ lock: { ...LOCK, at: P(700, 400, z) } }).lock.r).map(r6)).toEqual(['3.600000', '360.000000', '0.000000']);
    expect(fill({ lock: { ...LOCK, at: P(700, 400, 1) } }).lock.r).toBe(756); // (a hull that fills the view: 0.84 of 900)
    expect(fill({ lock: { ...LOCK, hpMax: undefined } }).lock.tough).toBe(false);
    expect([{}, { t: 0.86 }, { x: 5 }, { x: 10 }].map((d) => fill({ lock: LOCK, lead: { ...LEAD, ...d } }).lead.on)).toEqual([true, false, false, true]);
    expect(fill({ lead: LEAD }).lead.on).toBe(false);
    // (how far it is trusted, for the pip's halves: the rules' own, held to 0…1; whole where a map says none)
    expect([{}, { quality: 0.3 }, { quality: 1.4 }, { quality: -1 }, { quality: 0.5, reduced: true }].map((o) => fill({ lock: LOCK, lead: LEAD, ...o }).lead).map((l) => [l.q, l.cut])).toEqual([[1, false], [0.3, false], [1, false], [0, false], [0.5, true]]);
  });
  it('arrows the threats off the screen, nearest first, at most 3, leaving out the lock and the calm', () => {
    const f = fill({ lock: { ...F, size: 1 }, cands: [A, B, C, E, D, F, G] });
    expect([f.threats.n, f.threats.at.map(({ x, y, z }) => [x, y, z])]).toEqual([3, [[720, 450, -50], [-300, 450, 10], [2000, 450, 10]]]);
  });
  it('arrows the mates off the screen, the pilot flown to among them, at most 4', () => {
    const names = (id) => fill({ mates: MATES, to: { id, name: 'W', at: P(720, 450, -5) } }).mates.at.map((m) => m.name);
    expect([names('p'), names('m1')]).toEqual([['W', 'M1', 'M3', 'M4'], ['M1', 'M3', 'M4', 'M5']]);
  });
  it('sizes the nav at reach × 2.2, clamped per map', () => {
    const { nav } = fill({ goal: GOAL });
    expect([nav, r6(nav.r)]).toMatchObject([{ on: true, x: 720, z: 100, way: true, name: 'Tatooine', dist: 100, text: null }, '198.000000']);
    expect([[20, 260], [20, 225], [0, 260]].map(([reach, navMax]) => fill({ goal: { ...GOAL, reach }, navMax }).nav.r)).toEqual([260, 225, 34]);
  });
  it('on foot: the lock ×1.6 in the map’s words, threats and mates left alone', () => {
    const f = fill(FOOT);
    expect([f.lock, r6(f.lock.r), f.reticle.on, f.lead.on, f.threats, f.mates]).toMatchObject([{ on: true, hot: true, dist: 12.4, text: '12 m', tough: null }, '64.800000', false, false, null, null]);
    expect([f.nav.r, f.nav.dist, f.nav.text]).toEqual([40, 35.2, '35 m']);
  });
  it('shows nothing while on is false', () => {
    const f = fill({ on: false, lock: LOCK, lead: LEAD, goal: GOAL, cands: [A], mates: MATES });
    expect([f.reticle.on, f.lock.on, f.lead.on, f.threats.n, f.mates.n, f.nav.on]).toEqual([false, false, false, 0, 0, false]);
  });
  it('fills the same records every frame, and hands the arrows’ back after a walk', () => {
    const f = createFrame();
    const parts = () => [f.reticle, f.lock, f.lead, f.nav, f.threats, f.mates, f.threats.at[0], f.mates.at[3]];
    const kept = parts();
    for (let i = 0; i < 100; i++) fillFlight(f, view({ lock: LOCK, lead: LEAD, goal: GOAL, cands: [A, B, D], mates: MATES }), project);
    [FOOT, {}].forEach((o) => fillFlight(f, view(o), project));
    parts().forEach((r, i) => expect(r).toBe(kept[i]));
  });
});

describe('the flight path marker', () => {
  // A centred nose and a camera looking down −z. Projection writes pixels
  // and signed depth as it does in the scenes.
  const projectPath = (x, y, z, out) => Object.assign(out, { x: 720 + x * 30, y: 450 - y * 30, z: -z });
  const path = (direction, danger = false, extra = {}) => fillFlight(createFrame(), view({
    ship: { x: 0, y: 0, z: 0, heading: 0 }, course: { direction, danger }, ...extra,
  }), projectPath).path;

  it('keeps the nose clear when travelling straight and shows the direction of a slide', () => {
    expect(path([0, 0, -1]).on).toBe(false);
    expect(path([0.6, 0, -0.8])).toMatchObject({ on: true, x: 828, y: 450, danger: false });
  });
  it('shows a collision on the nose and keeps the brake cue visible for a reverse collision', () => {
    expect(path([0, 0, -1], true)).toMatchObject({ on: true, x: 720, y: 450, danger: true });
    expect(path([0, 0, 1], true)).toMatchObject({ on: true, x: 720, y: 450, danger: true });
    expect(path([0, 0, 1]).on).toBe(false);
  });
  it('only draws during manual flight on a map that supplies a course', () => {
    for (const extra of [{ gun: false }, { on: false }, { foot: true }, { course: null }]) {
      expect(path([0.6, 0, -0.8], true, extra).on).toBe(false);
    }
  });
});

describe('the threat arrows', () => {
  it('gives every candidate with a threat an arrow: a front fighter behind with threat 1', () => {
    const front = { id: 'f1', at: P(720, 450, -20), kind: 'tie', threat: 1 };
    const f = fill({ cands: [{ id: 'r1', at: P(720, 450, -10) }, { id: 's1', at: P(720, 450, -15), threat: 0 }, front] });
    expect(f.threats.n).toBe(1);
    expect(f.threats.at[0]).toEqual({ x: 720, y: 450, z: -20 });
  });
});

describe('the target card', () => {
  it('fills the target card from the lock it brackets', () => {
    const f = createFrame();
    f.cluster = { on: true };
    const tie = { lock: { id: 't', at: P(720, 450, 14.2), size: 1, hp: 1, hpMax: 2 }, lockName: 'TIE Interceptor' };
    fillFlight(f, view(tie), project);
    const card = f.target;
    expect(card).toEqual({ name: 'TIE Interceptor', dist: 14.2, tough: true, hp: 0.5, side: 'foe', law: false, onYou: false });
    fillFlight(f, view(tie), project);
    expect(f.target).toBe(card);
    fillFlight(f, view({ ...tie, lock: { ...tie.lock, hpMax: 1 } }), project);
    expect([f.target.tough, f.target.hp]).toEqual([false, 0]);
    f.cluster.on = false;
    fillFlight(f, view(tie), project);
    expect(f.target).toBe(null);
  });
});

// (lane 2, slice 3: the target's side on its bracket and its card, so friend and foe read apart)
describe('a target’s side', () => {
  const withCard = (lock, more = {}) => {
    const f = createFrame();
    f.cluster = { on: true };
    fillFlight(f, view({ lock, lockName: 'X', lead: LEAD, ...more }), project);
    return f;
  };

  it('is on the bracket and the card: foe as it comes, friend and neutral as marked', () => {
    for (const [side, want] of [[undefined, 'foe'], ['friend', 'friend'], ['neutral', 'neutral']]) {
      const f = withCard({ ...LOCK, side });
      expect([f.lock.side, f.target.side]).toEqual([want, want]);
    }
  });

  it('says on the card when it is after you, and never of a friend', () => {
    expect(withCard({ ...LOCK, threat: 1 }).target.onYou).toBe(true);
    expect(withCard({ ...LOCK, threat: 0 }).target.onYou).toBe(false);
    expect(withCard({ ...LOCK, threat: 1, side: 'friend' }).target.onYou).toBe(false);
  });

  it('says on the card when it is the law’s own', () => {
    expect(withCard({ ...LOCK, law: true }).target.law).toBe(true);
    expect(withCard(LOCK).target.law).toBe(false);
  });

  it('draws no lead pip for a friend: nowhere to aim', () => {
    expect(withCard(LOCK).lead.on).toBe(true);
    expect(withCard({ ...LOCK, side: 'friend' }).lead.on).toBe(false);
  });
});


describe('the missile lock’s ring', () => {
  const acquiring = (fill) => ({ id: 'h1', state: 'acquiring', fill });
  it('fills as it acquires, whole once locked, nothing for another target or none', () => {
    expect(fill({ lock: LOCK, missile: acquiring(0.37) }).lock).toMatchObject({ missile: 'acquiring', acq: 0.37 });
    expect(fill({ lock: LOCK, missile: { id: 'h1', state: 'locked', fill: 1 } }).lock).toMatchObject({ missile: 'locked', acq: 1 });
    expect(fill({ lock: LOCK, missile: { ...acquiring(0.5), id: 'h2' } }).lock).toMatchObject({ missile: 'none', acq: 0 });
    expect(fill({ lock: LOCK, missile: null }).lock).toMatchObject({ missile: 'none', acq: 0 });
  });
  it('goes in quarters with motion reduced, read without watching it move', () => {
    expect([0.1, 0.3, 0.62, 0.99].map((k) => fill({ lock: LOCK, missile: acquiring(k), reduced: true }).lock.acq)).toEqual([0, 0.25, 0.5, 0.75]);
  });
});

describe('a missile on you', () => {
  it('marks the nearest where it is, with its range; none with none, or with the HUD off', () => {
    const inc = { at: P(700, 400, 30), dist: 12.5 };
    expect(fill({ incoming: inc }).incoming).toMatchObject({ on: true, x: 700, y: 400, z: 30, dist: 12.5 });
    expect(fill({ incoming: null }).incoming.on).toBe(false);
    expect(fill({ incoming: inc, on: false }).incoming.on).toBe(false);
  });
  it('says one was shaken off only while none is on you', () => {
    expect(fill({ incoming: null, shaken: true }).incoming).toMatchObject({ on: false, shaken: true });
    expect(fill({ incoming: { at: P(700, 400, 30), dist: 9 }, shaken: true }).incoming).toMatchObject({ on: true, shaken: false });
    expect(fill({ incoming: null, shaken: true, on: false }).incoming.shaken).toBe(false);
  });
});

describe('where a hit came from', () => {
  // (SHIP's heading is π/2: its nose along −x, its right −z)
  it('an arc on the side the hit came from, in the ship’s own frame, while it’s fresh', () => {
    const ahead = fill({ hitSide: { from: P(700, 450, 0), age: 0.1 } }).arc;
    expect(ahead.on).toBe(true);
    expect(ahead.angle).toBeCloseTo(0);
    expect(fill({ hitSide: { from: P(720, 450, -20), age: 0.1 } }).arc.angle).toBeCloseTo(Math.PI / 2); // (its right)
    expect(fill({ hitSide: { from: P(720, 450, 20), age: 0.1 } }).arc.angle).toBeCloseTo(-Math.PI / 2); // (its left)
  });
  it('none once it’s old, with no hit, on foot, or with the HUD off', () => {
    expect(fill({ hitSide: { from: P(700, 450, 0), age: 2 } }).arc.on).toBe(false);
    expect(fill({ hitSide: null }).arc.on).toBe(false);
    expect(fill({ hitSide: { from: P(700, 450, 0), age: 0.1 }, ship: null }).arc.on).toBe(false);
    expect(fill({ hitSide: { from: P(700, 450, 0), age: 0.1 }, on: false }).arc.on).toBe(false);
  });
});

describe('the system lamps', () => {
  it('names the four systems the rules damage, in the row’s order', () => {
    expect(LAMPS.map(([part]) => part)).toEqual(PARTS);
    expect(createFrame().damage).toBe(null);
  });
  it('is amber under 0.6 and red under 0.25', () => {
    expect(LAMP).toEqual({ amber: 0.6, red: 0.25 });
    expect([1, 0.6, 0.599, 0.25, 0.249, 0].map(lampOf)).toEqual([0, 0, 1, 1, 2, 2]);
  });
});

// (the combat UI's design, §4.1: while the pick's tag is out, no other label stands within 80 of the sight's units of
// the reticle; the flight screen, piece 2)
describe('one tag at the sight', () => {
  const near = P(760, 470, 40); // (about 45 px from the reticle at 720, 450)
  const far = P(1200, 200, 40);
  it('hushes the way’s name by the reticle while the pick’s tag is out, and not a far one', () => {
    const at = (p) => ({ at: [p.x, p.y, p.z], reach: 1, way: false, name: 'Selix', dist: 5 });
    expect([fill({ lock: LOCK, lockName: 'TIE', goal: at(near) }).nav.hush, fill({ lock: LOCK, lockName: 'TIE', goal: at(far) }).nav.hush]).toEqual([true, false]);
    // (a mate's name is only ever at the edge, an arrow's: never by the reticle)
    const f = fill({ lock: LOCK, lockName: 'TIE', mates: [{ id: 'm1', at: P(3000, 450, 40), name: 'Red 2' }] });
    expect([f.mates.n, f.mates.at[0].hush]).toEqual([1, false]);
  });
  it('hushes nothing with no pick, or with the pick off the screen', () => {
    const goal = { at: [near.x, near.y, near.z], reach: 1, way: false, name: 'Selix', dist: 5 };
    expect(fill({ goal }).nav.hush).toBe(false);
    expect(fill({ goal, lock: { ...LOCK, at: P(3000, 400, 50) }, lockName: 'TIE' }).nav.hush).toBe(false);
  });
  it('measures in the sight’s units: twice as far at a 2160p view', () => {
    const goal = { at: [840, 450, 40], reach: 1, way: false, name: 'Selix', dist: 5 }; // (120 px off)
    expect(fill({ lock: LOCK, lockName: 'TIE', goal }).nav.hush).toBe(false);
    expect(fill({ lock: LOCK, lockName: 'TIE', goal, sightU: 2 }).nav.hush).toBe(true);
    expect(TAG_CLEAR).toBe(80);
  });
});

// (the fight's down, presence.js: the record carries your ship lost, as the scene hands it over)
describe('your ship lost', () => {
  it('is carried as the scene says, and false when it says nothing', () => {
    expect([fill({ lost: true }).lost, fill({}).lost]).toEqual([true, false]);
  });
});
