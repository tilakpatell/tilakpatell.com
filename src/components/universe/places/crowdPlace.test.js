import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildLayout } from '../../../lib/rooms/layout';
import { BODIES, MIX, bodiesOf, pickBody } from './crowdFolk';
import { APART_SAME, CAP, DOES, DOORWAY, SMALL, TALLER, WAY, capAt, radiusOf, placeCrowd } from './crowdPlace';
import { LEVEL, WALK, crowdOf } from './crowdShare';
import { FOLK } from './homeCast';
import { homeInteriorOf, homeThingsOf } from './homePlan';
import { SIZES, interiorOf } from './interior';
import { kitOf } from './insideKit';
import { spotsOf } from './spots';
import { seeded } from '../../../lib/seeded';

const PUBLIC = join(fileURLToPath(new URL('../../../../', import.meta.url)), 'public');
// (a GLB's skeleton, read from its JSON chunk: its joints' names)
function jointsOf(url) {
  const b = readFileSync(join(PUBLIC, url));
  const json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
  const skin = json.skins?.[0];
  return skin ? skin.joints.map((i) => json.nodes[i].name) : [];
}

describe('who a crowd is drawn from', () => {
  it('names a body in the repository, on Meshy’s skeleton, for everyone, and its far cut and walk where it has them', () => {
    for (const [id, b] of Object.entries(BODIES)) {
      for (const url of [b.url, b.lo, b.walk].filter(Boolean)) expect(existsSync(join(PUBLIC, url)), `${id}: ${url}`).toBe(true);
      const joints = jointsOf(b.url);
      expect(joints.length, id).toBe(24);
      expect(joints, id).toContain('Hips');
      expect(b.tall, id).toBeGreaterThan(0.2);
      expect(b.from, id).toBeTruthy();
    }
  });

  it('has no one in it with a name: a named person is a cast row, never an extra', () => {
    // (Mr. Meeseeks is the one name that is a kind: a box makes as many as are asked for)
    const named = Object.values(FOLK).filter((f) => !/^(A|An|The) /.test(f.name) && f !== FOLK.meeseeks).map((f) => f.url);
    for (const [id, b] of Object.entries(BODIES)) expect(named, id).not.toContain(b.url);
  });

  it('has each family’s own, and mixes them by the place', () => {
    for (const f of ['own', 'sw', 'rm']) expect(bodiesOf(f).length, f).toBeGreaterThanOrEqual(6);
    for (const m of Object.values(MIX)) expect(Object.values(m).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    const rand = seeded(5);
    const n = { own: 0, sw: 0, rm: 0 };
    for (let i = 0; i < 4000; i++) n[BODIES[pickBody(rand, 'sw')].family]++;
    expect(n.sw / 4000).toBeGreaterThan(0.75);
    expect(n.own).toBeGreaterThan(0);
    expect(n.rm).toBeGreaterThan(0);
  });

  it('is not one height', () => {
    const t = Object.values(BODIES).map((b) => b.tall);
    expect(Math.max(...t) - Math.min(...t)).toBeGreaterThan(0.8);
  });
});

// ── what a crowd must keep clear of, checked here on its own ──
const inBox = (b, x, z, grow = 0) => x > b.x0 - grow && x < b.x1 + grow && z > b.z0 - grow && z < b.z1 + grow;
function illegal(p, plan, ctx, everyone) {
  const r = plan.rooms.find((q) => q.id === p.room);
  const box = { x0: r.x - r.w / 2, x1: r.x + r.w / 2, z0: r.z - r.d / 2, z1: r.z + r.d / 2 };
  const rad = radiusOf(p.tall);
  if (!inBox(box, p.x, p.z, -rad)) return 'in a wall';
  if (p.does !== 'sit')
    for (const s of ctx.solids ?? []) {
      if (s.room !== p.room) continue;
      if (s.box && inBox(s.box, p.x, p.z, rad * 0.5)) return 'in a prop';
      if (s.circle && Math.hypot(p.x - s.circle.x, p.z - s.circle.z) < s.circle.r + rad * 0.5) return 'in a prop';
    }
  for (const d of plan.doors) if ((d.a === p.room || d.b === p.room) && Math.hypot(p.x - d.x, p.z - d.z) < DOORWAY) return 'in a doorway';
  for (const pad of ctx.pads ?? []) if (pad.room === p.room && Math.abs(p.x - pad.x) < pad.r) return 'on a pad’s line';
  for (const q of everyone) if (q !== p && q.room === p.room && Math.hypot(p.x - q.x, p.z - q.z) < radiusOf(p.tall) + radiusOf(q.tall) - 1e-6) return `in ${q.id}`;
  return null;
}

const homeCtx = (id) => {
  const plan = homeInteriorOf(id);
  const things = homeThingsOf(id, plan);
  const pad = plan.starts.rebel;
  return { plan, ctx: { place: 'home', solids: things.solids, spots: things.spots, pads: [{ room: 'bay', x: pad.x, z: pad.z, r: id === 'home' || id === 'projects' ? 21 : 9 }], aisle: { bay: 1.6, lobby: 1.6, hall: 1.6, screen: 1.6 } } };
};
const genCtx = (family, size, type, seed = 7) => {
  const plan = interiorOf({ seed, type, family, size });
  const layout = buildLayout(plan);
  const kit = kitOf(layout, { family, seed });
  const spots = spotsOf(kit.items, { sells: ['ore', 'food'], seed, family, layout, solids: kit.solids });
  const pad = plan.spots.pad;
  return { plan, ctx: { place: family, solids: kit.solids, spots, pads: [{ room: 'bay', x: pad.x, z: pad.z, r: 9 }] } };
};

describe('where a crowd stands', () => {
  it('says, for the crowd’s face, each room’s clear ways, who sits on which seat, and where a body may stand', () => {
    const { plan, ctx } = homeCtx('home');
    const seats = [{ room: 'cantina', x: plan.rooms.find((r) => r.id === 'cantina').x, z: plan.rooms.find((r) => r.id === 'cantina').z, yaw: 0, id: 'stool-1' }];
    const people = placeCrowd(plan, { ...ctx, seats, counts: crowdOf(plan, {}) });
    expect(Object.keys(people.ways)).toContain('hall');
    expect(people.ways.hall.length).toBeGreaterThan(0);
    const sat = people.find((p) => p.does === 'sit');
    if (sat) expect(sat.seat).toBe('stool-1');
    // (on a way, or on someone, never; a stand-in's own place, by the rules it was placed by)
    const [a, b] = people.ways.hall[0];
    expect(people.legal('hall', (a.x + b.x) / 2, (a.z + b.z) / 2, 0.38)).toBe(false);
    const p = people.find((q) => q.room === 'hall' && q.does !== 'sit');
    expect(people.legal('hall', p.x, p.z, 0.38)).toBe(false);
    expect(people.legal('nowhere', 0, 0, 0.38)).toBe(false);
  });
  const cases = [...['home', 'experience', 'resume', 'contact', 'terminal'].map((id) => [id, () => homeCtx(id)]), ...['own', 'rm', 'sw'].flatMap((f) => SIZES.map((s) => [`${f} ${s}`, () => genCtx(f, s, 'frontier')]))];

  it.each(cases)('%s: stands everyone the share says, every one of them somewhere legal', (_, make) => {
    const { plan, ctx } = make();
    const counts = crowdOf(plan, { counters: { bar: 6 } });
    const people = placeCrowd(plan, { ...ctx, counts });
    for (const p of people) expect(illegal(p, plan, ctx, people), `${p.id} ${p.does} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`).toBeNull();
    // (each room its count, or within a tenth of it where the room is too full of things to stand more; or, where
    // its family has too few bodies to fill it four of a body, what they can: its own at least half of it)
    const own = ctx.place === 'home' ? Object.keys(BODIES).length : bodiesOf(ctx.place).length;
    const most = ctx.place === 'home' ? CAP * own : 2 * CAP * own;
    for (const r of plan.rooms) {
      const n = people.filter((p) => p.room === r.id).length;
      expect(n, `${r.id}`).toBeLessThanOrEqual(counts[r.id]);
      // (and a small room loses more to the 6 m between two of one body: never under three fifths)
      expect(n, `${r.id}`).toBeGreaterThanOrEqual(Math.floor(Math.min(counts[r.id], most) * 0.6));
    }
  });

  it('is the same crowd for the same station, whoever comes, and another for another', () => {
    const { plan, ctx } = genCtx('own', 'middle', 'frontier', 11);
    const counts = crowdOf(plan);
    const a = placeCrowd(plan, { ...ctx, counts });
    const b = placeCrowd(plan, { ...ctx, counts });
    expect(b).toEqual(a);
    const other = genCtx('own', 'middle', 'frontier', 12);
    expect(placeCrowd(other.plan, { ...other.ctx, counts: crowdOf(other.plan) })).not.toEqual(a);
  });

  it('draws each within 4% of its body’s height, and in a tone of its own, by the seed', () => {
    const { plan, ctx } = homeCtx('home');
    const people = placeCrowd(plan, { ...ctx, counts: crowdOf(plan) });
    for (const p of people) {
      expect(Math.abs(p.tall / BODIES[p.body].tall - 1)).toBeLessThanOrEqual(TALLER + 1e-9);
      expect(p.scale).toBeCloseTo(p.tall / BODIES[p.body].tall);
      expect(p.tone).toHaveLength(3);
      for (const c of p.tone) expect(Math.abs(c - 1)).toBeLessThan(0.12);
    }
    expect(new Set(people.map((p) => p.scale.toFixed(4))).size).toBeGreaterThan(people.length / 2);
  });

  it('is no clone army: four of a body a room at most on Ultra, never two of one in a group, nor within 6 m', () => {
    expect(CAP).toBe(4);
    for (const level of Object.keys(LEVEL)) expect(capAt(level)).toBeGreaterThanOrEqual(2);
    expect(capAt('ultra')).toBe(4);
    for (const [plan, ctx, level] of [[...Object.values(homeCtx('home')), 'ultra'], [...Object.values(genCtx('own', 'middle', 'frontier')), 'ultra'], [...Object.values(genCtx('sw', 'big', 'frontier')), 'low']]) {
      const people = placeCrowd(plan, { ...ctx, level, counts: crowdOf(plan, { level }) });
      for (const r of plan.rooms) {
        const here = people.filter((p) => p.room === r.id);
        const by = {};
        for (const p of here) by[p.body] = (by[p.body] ?? 0) + 1;
        for (const [b, n] of Object.entries(by)) expect(n, `${r.id} ${b}`).toBeLessThanOrEqual(capAt(level));
        for (const p of here) for (const q of here) if (p !== q && p.body === q.body) expect(Math.hypot(p.x - q.x, p.z - q.z), `${p.id} ${q.id}`).toBeGreaterThanOrEqual(APART_SAME);
      }
      const groups = {};
      for (const p of people) if (p.group) (groups[p.group] ??= []).push(p.body);
      for (const [g, b] of Object.entries(groups)) expect(new Set(b).size, g).toBe(b.length);
    }
  });

  it('keeps a generated station its own family’s, at least half of every room', () => {
    const { plan, ctx } = genCtx('rm', 'big', 'frontier');
    const people = placeCrowd(plan, { ...ctx, counts: crowdOf(plan) });
    for (const r of plan.rooms) {
      const here = people.filter((p) => p.room === r.id);
      if (here.length < 2) continue;
      expect(here.filter((p) => BODIES[p.body].family === 'rm').length / here.length, r.id).toBeGreaterThanOrEqual(0.5);
    }
  });

  it('walks a fifth of a hall, a tenth of a quiet hall, and the hangar’s travellers', () => {
    expect(WALK).toEqual({ hall: 1 / 5, quiet: 1 / 10, bar: 0, hangar: 3 });
    const { plan, ctx } = homeCtx('home');
    const counts = crowdOf(plan, { pads: { bay: ctx.pads } });
    const people = placeCrowd(plan, { ...ctx, counts });
    const walking = (room) => people.filter((p) => p.room === room && p.does === 'walk').length;
    expect(walking('hall')).toBe(Math.round(counts.hall * WALK.hall));
    expect(walking('garden')).toBe(Math.round(counts.garden * WALK.quiet));
    expect(walking('cantina')).toBe(0);
    expect(walking('bay')).toBe(3);
  });

  it('has them talking in twos and threes, sitting, queueing two to five deep, working and walking', () => {
    const { plan, ctx } = genCtx('sw', 'middle', 'frontier');
    const people = placeCrowd(plan, { ...ctx, counts: crowdOf(plan, { counters: { bar: 6 } }) });
    const does = new Set(people.map((p) => p.does));
    for (const d of ['talk', 'queue', 'work', 'walk']) expect(does, d).toContain(d);
    for (const p of people) expect(DOES).toContain(p.does);
    const groups = new Map();
    for (const p of people) if (p.group) groups.set(p.group, [...(groups.get(p.group) ?? []), p]);
    for (const [g, members] of groups) {
      const queue = members[0].does === 'queue';
      expect(members.length, g).toBeGreaterThanOrEqual(2);
      expect(members.length, g).toBeLessThanOrEqual(queue ? 5 : 3);
    }
    // (a walker has somewhere to go)
    for (const p of people.filter((q) => q.does === 'walk')) expect(p.stops.length).toBeGreaterThanOrEqual(2);
  });

  it('keeps a way clear from the door a visitor comes in by to every stall and counter', () => {
    for (const family of ['own', 'rm', 'sw']) {
      const { plan, ctx } = genCtx(family, 'middle', 'mining', 4242);
      const people = placeCrowd(plan, { ...ctx, counts: crowdOf(plan) });
      const door = plan.doors.find((d) => d.id === 'lobby-concourse');
      for (const s of ctx.spots.filter((x) => x.room === 'concourse' && ['stall', 'board', 'jobs'].includes(x.kind)))
        for (const p of people.filter((q) => q.room === 'concourse')) {
          const dx = s.x - door.x;
          const dz = s.z - door.z;
          const t = Math.max(0, Math.min(1, ((p.x - door.x) * dx + (p.z - door.z) * dz) / (dx * dx + dz * dz)));
          expect(Math.hypot(p.x - door.x - dx * t, p.z - door.z - dz * t), `${family} ${p.id} by the way to ${s.id}`).toBeGreaterThanOrEqual(WAY + radiusOf(p.tall) - 1e-9);
        }
    }
  });

  it('fills a small room with visitors before it doubles a body, and stands two of one 3 m apart only if still short', () => {
    expect(SMALL).toEqual({ floor: 150, apart: 3 });
    const { plan, ctx } = genCtx('own', 'middle', 'frontier');
    const people = placeCrowd(plan, { ...ctx, counts: crowdOf(plan, { counters: { bar: 6 } }) });
    const bar = people.filter((p) => p.room === 'bar');
    const by = {};
    for (const p of bar) by[p.body] = (by[p.body] ?? 0) + 1;
    // (its eight own and seven visitors: fifteen, none of them twice)
    expect(bar.length).toBe(15);
    expect(Object.keys(by).length).toBe(15);
  });

  it('sits people on the seats it is given, one each', () => {
    const { plan, ctx } = homeCtx('experience');
    const seats = [
      { room: 'hall', x: -5, z: -30, yaw: 0 },
      { room: 'hall', x: -4, z: -30, yaw: 0 },
    ];
    const people = placeCrowd(plan, { ...ctx, seats, counts: { hall: 5 } });
    const sat = people.filter((p) => p.does === 'sit');
    expect(sat.length).toBe(2);
    expect(sat.map((p) => [p.x, p.z])).toEqual(seats.map((s) => [s.x, s.z]));
  });

  it('keeps clear of whoever the station’s cast already stands', () => {
    const { plan, ctx } = homeCtx('home');
    const taken = [{ room: 'hall', x: 4, z: -20, tall: 1.8 }];
    for (const p of placeCrowd(plan, { ...ctx, taken, counts: { hall: 40 } })) if (p.room === 'hall') expect(Math.hypot(p.x - 4, p.z + 20)).toBeGreaterThanOrEqual(radiusOf(p.tall) + radiusOf(1.8));
  });
});
