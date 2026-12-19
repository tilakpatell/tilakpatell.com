import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildLayout } from '../../../lib/rooms/layout';
import { createNav, route } from '../../../lib/rooms/nav';
import { AWAY, CLEAR, DOES, FOLK, LIVE, NEAR, TALK, WAVE, WORLDS, castOf, castRows, createWalk, easeYaw, folkUrl, greetStep, pickLive, pickSpot, stepWalk, talkNear, yieldTo } from './homeCast';
import { homeInteriorOf, homeThingsOf, planOf } from './homePlan';
import { STATIONS } from './home';

const PUBLIC = join(fileURLToPath(new URL('../../../../', import.meta.url)), 'public');
const station = (cast) => ({ id: 'home', hall: { kind: 'atrium', w: 24, d: 16, h: 9 }, things() {}, cast });
const plan = planOf(station([]));
const things = homeThingsOf('home', plan, station([]));

describe('the table of who can turn up', () => {
  it('names a file in the repository for every cut of everyone, and each clip of its own', () => {
    for (const [id, f] of Object.entries(FOLK)) {
      for (const url of [f.url, f.lo, f.hq, ...(f.rig === 'meshy' ? Object.values(f.clips ?? {}) : [])].filter(Boolean)) expect(existsSync(join(PUBLIC, url)), `${id}: ${url}`).toBe(true);
      expect(f.tall, id).toBeGreaterThan(0.2);
      expect(f.tall, id).toBeLessThan(3);
      expect(['meshy', 'own', 'still'], id).toContain(f.rig);
      expect(WORLDS[f.world], id).toBeTruthy();
    }
  });
  it('draws on every world the design names, and has eight of the universe’s own', () => {
    const worlds = new Set(Object.values(FOLK).map((f) => f.world));
    for (const w of Object.keys(WORLDS)) expect(worlds.has(w), w).toBe(true);
    expect(Object.values(FOLK).filter((f) => f.world === 'own')).toHaveLength(8);
  });
  it('gives the low tier a light cut and the high one a fine cut, where there is one', () => {
    expect(folkUrl(FOLK.lumen, 'low')).toMatch(/lumenlo\.glb$/);
    expect(folkUrl(FOLK.lumen, 'mid')).toMatch(/lumen\.glb$/);
    expect(folkUrl(FOLK.lumen, 'ultra')).toMatch(/lumenhq\.glb$/);
    expect(folkUrl(FOLK.han, 'low')).toBe(FOLK.han.url);
  });
});

describe('a station’s cast rows', () => {
  it('reads an array or a function of the boxes, and drops what it does not know', () => {
    const rows = castRows(station(({ H }) => [{ who: 'rick', at: [H.x0 + 3, H.z0 + 3], line: 'One.' }, { who: 'nobody' }, { who: 'morty', does: 'fly' }, { who: 'han', room: 'cellar' }, null]), plan);
    expect(rows.map((r) => r.who)).toEqual(['rick', 'morty']);
    expect(rows[0].lines).toEqual(['One.']);
    expect(rows[1].does).toBe('stand');
    expect(DOES).toContain(rows[0].does);
    expect(castRows(station(undefined), plan)).toEqual([]);
  });
  it('stands every row on every level: a level cuts who is alive, never who is there', () => {
    const dozen = Array.from({ length: 12 }, (_, i) => ({ who: i % 2 ? 'rick' : 'lumen', room: 'hall' }));
    const all = castOf(station(dozen), plan, things, { tier: 'ultra' });
    for (const tier of ['low', 'mid', 'high']) expect(castOf(station(dozen), plan, things, { tier }).map((p) => p.id)).toEqual(all.map((p) => p.id));
  });
});

describe('where everyone is', () => {
  const dozen = ['rick', 'han', 'gandalf', 'hermione', 'lumen', 'brakk', 'michael', 'saul', 'allen', 'finn', 'twilek', 'quill'].map((who) => ({ who, line: 'Hello.' }));
  it('is the same twice, clear of walls, furniture, doors, the aisle and one another', () => {
    const a = castOf(station(dozen), plan, things);
    const b = castOf(station(dozen), plan, things);
    expect(a.map((p) => [p.id, p.x, p.z, p.yaw])).toEqual(b.map((p) => [p.id, p.x, p.z, p.yaw]));
    expect(a).toHaveLength(12);
    const hall = plan.rooms.find((r) => r.id === 'hall');
    for (const p of a) {
      expect(Math.abs(p.x - hall.x)).toBeLessThan(hall.w / 2 - 1.2);
      expect(Math.abs(p.z - hall.z)).toBeLessThan(hall.d / 2 - 1.2);
      expect(Math.abs(p.x)).toBeGreaterThan(1.5);
      for (const s of things.solids.filter((x) => x.room === 'hall')) expect(p.x > s.box.x0 - 0.5 && p.x < s.box.x1 + 0.5 && p.z > s.box.z0 - 0.5 && p.z < s.box.z1 + 0.5, `${p.id} in a prop`).toBe(false);
      for (const q of a) if (q !== p) expect(Math.hypot(p.x - q.x, p.z - q.z), `${p.id} and ${q.id}`).toBeGreaterThan(1.1);
    }
  });
  it('keeps clear of round furniture too', () => {
    const round = { ...things, solids: [{ room: 'lobby', circle: { x: 3.5, z: -4, r: 2.2 } }] };
    const a = castOf(station(Array.from({ length: 6 }, () => ({ who: 'tikk', room: 'lobby' }))), plan, round);
    expect(a.length).toBeGreaterThan(0);
    for (const p of a) expect(Math.hypot(p.x - 3.5, p.z + 4)).toBeGreaterThan(2.2 + 0.7);
  });
  it('stands some face to face, talking', () => {
    const a = castOf(station(dozen), plan, things);
    const pair = a.find((p) => p.mate);
    expect(pair).toBeTruthy();
    const mate = a.find((p) => p.id === pair.mate);
    expect(mate.mate).toBe(pair.id);
    // (each faces the other)
    const d = Math.hypot(mate.x - pair.x, mate.z - pair.z);
    expect((Math.sin(pair.yaw) * (mate.x - pair.x) + Math.cos(pair.yaw) * (mate.z - pair.z)) / d).toBeGreaterThan(0.95);
  });
  it('sits a sitter on a sofa, works a worker beside a panel, and stands them where there is neither', () => {
    const real = homeThingsOf('home');
    const realPlan = homeInteriorOf('home');
    const a = castOf({ ...STATIONS.home, cast: [{ who: 'pam', does: 'sit' }, { who: 'quill', does: 'work' }] }, realPlan, real);
    const sofa = real.props.find((p) => p.piece === 'sofa' && p.room === 'hall');
    if (sofa) {
      expect(a[0].seat).toBe(true);
      expect(Math.hypot(a[0].x - sofa.x, a[0].z - sofa.z)).toBeLessThan(1.2);
    }
    if (real.panels.some((p) => p.room === 'hall' && p.style === 'plaque')) expect(a[1].does).toBe('work');
    const bare = castOf(station([{ who: 'pam', does: 'sit' }]), plan, { props: [], panels: [], spots: [], solids: [] });
    expect(bare[0].does).toBe('stand');
  });
  it('gives a walker a round through the rooms it names, each stop reached by the library’s ways', () => {
    const [w] = castOf(station([{ who: 'tikk', does: 'walk', to: ['lobby', 'hall'] }]), plan, things);
    expect(w.stops.map((s) => s.room)).toEqual(['hall', 'lobby', 'hall']);
    const nav = createNav(buildLayout(plan));
    for (let i = 1; i < w.stops.length; i++) expect(route(nav, w.stops[i - 1], w.stops[i])?.length).toBeGreaterThan(0);
  });
  it('keeps out of the bay’s pad and leaves out whoever there is no room for', () => {
    const many = Array.from({ length: 60 }, () => ({ who: 'meeseeks', room: 'lobby' }));
    const a = castOf(station(many), plan, things);
    expect(a.length).toBeLessThan(60);
    const bay = castOf(station(Array.from({ length: 8 }, () => ({ who: 'brakk', room: 'bay' }))), plan, things);
    for (const p of bay) expect(Math.hypot(p.x - plan.starts.rebel.x, p.z - plan.starts.rebel.z)).toBeGreaterThan(10);
  });
});

describe('who is alive', () => {
  const people = [0, 2, 4, 6, 8].map((x, i) => ({ id: `p${i}`, x, z: 0, room: 'hall', spec: { rig: 'meshy' } }));
  it('is the nearest few in rooms that are drawn, never a still one', () => {
    expect([...pickLive(people, { x: 0, z: 0 }, 2)]).toEqual(['p0', 'p1']);
    expect([...pickLive(people, { x: 0, z: 0 }, 2, new Set(), (r) => r !== 'hall')]).toEqual([]);
    expect([...pickLive([{ ...people[0], spec: { rig: 'still' } }, people[1]], { x: 0, z: 0 }, 1)]).toEqual(['p1']);
    expect(pickLive(people, null, 3).size).toBe(0);
    for (const n of Object.values(LIVE)) expect(n).toBeGreaterThan(0);
    expect(LIVE.low).toBeLessThan(LIVE.mid);
  });
  it('has whoever walks alive first, however far off', () => {
    const far = { id: 'w', x: 30, z: 0, room: 'hall', does: 'walk', spec: { rig: 'meshy' } };
    expect([...pickLive([...people, far], { x: 0, z: 0 }, 2)]).toEqual(['w', 'p0']);
  });
  it('keeps whoever is alive until another is clearly nearer', () => {
    const held = new Set(['p1']);
    expect([...pickLive(people, { x: 1.4, z: 0 }, 1, held)]).toEqual(['p1']);
    expect([...pickLive(people, { x: 0.1, z: 0 }, 1, held)]).toEqual(['p0']);
  });
});

describe('coming up to someone', () => {
  const p = { id: 'a', x: 0, z: -2, lines: ['Hi.'] };
  it('hears whoever you are at and facing', () => {
    expect(talkNear([p], { x: 0, z: 0, yaw: 0 })).toBe(p);
    expect(talkNear([p], { x: 0, z: 0, yaw: Math.PI })).toBe(null);
    expect(talkNear([p], { x: 0, z: TALK + 0.5, yaw: 0 })).toBe(null);
    expect(talkNear([{ ...p, lines: [] }], { x: 0, z: 0, yaw: 0 })).toBe(null);
  });
  it('answers E with whoever is nearer, the exhibit or the person, and always with the screen', () => {
    const me = { x: 0, z: 0 };
    const read = { kind: 'read', px: 0, pz: -3 };
    const who = { kind: 'talk', px: 0, pz: -1.5 };
    expect(pickSpot(read, who, me)).toBe(who);
    expect(pickSpot(read, { ...who, pz: -4 }, me)).toBe(read);
    expect(pickSpot({ kind: 'page', px: 0, pz: -6 }, who, me).kind).toBe('page');
    expect(pickSpot(null, who, me)).toBe(who);
    expect(pickSpot(read, null, me)).toBe(read);
    expect(pickSpot(null, null, me)).toBe(null);
  });
  it('is turned to within a few metres and waved at once a visit', () => {
    const st = {};
    expect(greetStep(st, 6)).toEqual({ turn: false, wave: false });
    expect(greetStep(st, WAVE - 0.1)).toEqual({ turn: true, wave: true });
    expect(greetStep(st, 1).wave).toBe(false);
    greetStep(st, AWAY + 1);
    expect(greetStep(st, 1).wave).toBe(true);
  });
  it('turns the shorter way round and never past', () => {
    expect(easeYaw(3, -3, 1)).toBeCloseTo(-3 + 2 * Math.PI, 6);
    expect(easeYaw(0, 1, 0.5)).toBeCloseTo(0.5, 6);
    expect(easeYaw(0, 1, 7)).toBeCloseTo(1, 6);
  });
});

describe('a walker', () => {
  const stops = [{ x: 0, z: 0, room: 'hall' }, { x: 6, z: 0, room: 'hall' }];
  const way = (from, to) => [from, to];
  const walker = () => ({ ...createWalk({ id: 'w', x: 0, z: 0, yaw: 0, room: 'hall', stops }), wait: 0 });
  it('goes to its next stop at its pace, waits, and comes back', () => {
    const w = walker();
    let far = 0;
    for (let i = 0; i < 60 * 12 && !(w.i === 1 && !w.path); i++) {
      const x = w.x;
      stepWalk(w, 1 / 60, { way });
      far = Math.max(far, Math.abs(w.x - x) * 60);
    }
    expect(w.x).toBeCloseTo(6, 0);
    expect(far).toBeLessThan(1.3);
    expect(w.wait).toBeGreaterThan(0);
    for (let i = 0; i < 60 * 40 && !(w.i === 0 && !w.path); i++) stepWalk(w, 1 / 60, { way });
    expect(w.x).toBeCloseTo(0, 0);
  });
  it('slows and stops for someone in its way, and steps round them', () => {
    expect(yieldTo(NEAR)).toBe(0);
    expect(yieldTo(CLEAR)).toBe(1);
    expect(yieldTo(1.5)).toBeGreaterThan(yieldTo(1.2));
    const w = walker();
    const bodies = [{ x: 3, z: 0.05 }];
    let nearest = Infinity;
    for (let i = 0; i < 60 * 30 && !(w.i === 1 && !w.path); i++) {
      stepWalk(w, 1 / 60, { way, bodies });
      nearest = Math.min(nearest, Math.hypot(w.x - 3, w.z - 0.05));
    }
    expect(nearest).toBeGreaterThan(0.6);
    expect(w.x).toBeGreaterThan(5);
  });
  it('waits where no way is left, and holds while it is talked to', () => {
    const w = walker();
    stepWalk(w, 0.1, { way: () => null });
    expect(w.wait).toBeGreaterThan(0);
    const v = walker();
    stepWalk(v, 0.1, { way, hold: true });
    expect(v.path).toBe(null);
  });
});
