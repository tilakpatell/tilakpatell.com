import { describe, expect, it } from 'vitest';
import { buildLayout } from '../../../../lib/rooms/layout';
import { homeInteriorOf, homeThingsOf } from '../homePlan';
import { castOf } from '../homeCast';
import { lampNow, lampsOf, lightProblems } from '../homeLights';
import { roles } from '../../../../data/roles';
import terminal, { AISLES, BREAKERS, CORE, PLANT, UP_TIME, coreLook, coreToward, pulseLamp, roleLog } from './terminal';

const plan = homeInteriorOf('terminal');
const layout = buildLayout(plan);
const things = homeThingsOf('terminal', plan);
const box = (id) => layout.rooms.get(id).box;
const OLD = { w: 16, d: 24 }; // the server room the landing built

describe('the Terminal, a mainframe', () => {
  it('has a hall at least twice the floor it had, no deeper, and three wings off it', () => {
    const { w, d } = terminal.hall;
    expect(w * d).toBeGreaterThanOrEqual(2 * OLD.w * OLD.d);
    // (the walk from the ship to the screen is the hall’s depth: no longer than it was)
    expect(d).toBeLessThanOrEqual(OLD.d);
    expect([...layout.rooms.keys()].slice(4)).toEqual(['core', 'den', 'plant']);
    for (const id of ['core', 'den', 'plant']) expect(layout.rooms.get(id).doors.length, id).toBeGreaterThan(0);
    expect(layout.rooms.get('core').round).toBe(true);
  });

  it('keeps the way from the lobby’s door to the screen’s clear: the middle aisle', () => {
    const H = box('hall');
    const [x0, x1] = AISLES.cold[1];
    expect(x0).toBeLessThan(-2);
    expect(x1).toBeGreaterThan(2);
    for (const s of things.solids.filter((s) => s.room === 'hall')) expect(s.box.x1 <= x0 + 1e-6 || s.box.x0 >= x1 - 1e-6, JSON.stringify(s.box)).toBe(true);
    expect(H.x0).toBeLessThan(x0);
  });

  it('stands its racks face to face over a cold aisle and back to back over a hot one', () => {
    const face = (x) => AISLES.rows.find((r) => r.x === x).face;
    for (const [x0, x1] of AISLES.hot) {
      const [a, b] = AISLES.rows.filter((r) => Math.abs(r.x - x0) < 1 || Math.abs(r.x - x1) < 1).map((r) => r.x);
      // (the row west of a hot aisle looks west, the row east of it east)
      expect([face(a), face(b)]).toEqual([-1, 1]);
      expect(x1 - x0).toBeGreaterThan(2);
    }
    const racks = things.props.filter((p) => p.piece === 'rack');
    expect(racks).toHaveLength(AISLES.rows.length * 10);
    // (each rack turned as its row says: facing (sin yaw, cos yaw))
    for (const r of racks) expect(Math.sign(Math.sin(r.yaw))).toBe(AISLES.rows.find((row) => row.x === r.x).face);
  });

  it('leaves a cross aisle before each wing’s door', () => {
    const H = box('hall');
    const doors = ['hall-core', 'hall-den', 'hall-plant'].map((id) => layout.doors.get(id));
    for (const d of doors) {
      const south = H.z1 - d.z; // metres north of the south wall
      expect(AISLES.cross.some((c) => Math.abs(c - south) < 0.5), d.id).toBe(true);
      // (no rack’s block reaches into the doorway’s width)
      for (const [b0, b1] of AISLES.blocks) expect(b1 <= south - d.w / 2 + 0.3 || b0 >= south + d.w / 2 - 0.3, `${d.id} ${b0}`).toBe(true);
    }
  });

  it('floors the core chamber as a ring round a well, a bridge and a platform, the column standing in the middle', () => {
    const C = layout.rooms.get('core');
    const [cx, cz] = [(C.box.x0 + C.box.x1) / 2, (C.box.z0 + C.box.z1) / 2];
    const floor = (x, z) => layout.floorAt('core', cx + x, cz + z);
    expect(floor(CORE.well + 1, 0)).toBe(0); // the ring, by the door
    expect(floor((CORE.well + CORE.platform) / 2, 0)).toBe(0); // the bridge
    expect(floor((CORE.well + CORE.platform) / 2, CORE.bridge + 0.5)).toBeNull(); // beside it, the well
    expect(floor(CORE.platform - 0.2, CORE.platform - 0.2)).toBe(0); // the platform
    expect(floor(-(CORE.well + CORE.platform) / 2, 0)).toBeNull(); // no bridge from the west
    // (the ring’s corners are wide enough to walk: the well’s corner well inside the wall)
    expect(C.w / 2 - Math.hypot(CORE.well, CORE.well)).toBeGreaterThan(2.4);
    const column = things.solids.find((s) => s.room === 'core');
    expect(column.box.x1 - column.box.x0).toBeCloseTo(CORE.column * 2);
    expect(things.spots.find((s) => s.id === 'core-core')).toMatchObject({ kind: 'read', slot: 'core' });
  });

  it('stands the plant’s chillers clear of its door’s aisle and its walls', () => {
    const P = box('plant');
    const d = layout.doors.get('hall-plant');
    for (const [x, z] of PLANT.chillers) {
      expect(Math.abs(P.z0 + z - d.z)).toBeGreaterThan(d.w / 2 + 0.9);
      expect(x).toBeGreaterThan(2);
      expect(P.x1 - P.x0 - x).toBeGreaterThan(2);
    }
  });

  it('says every panel’s words', async () => {
    const { homeCards } = await import('../homeWords');
    const words = homeCards('terminal');
    for (const p of things.panels) if (!['sign', 'way', 'screen', 'floor'].includes(p.style)) expect(words[p.slot]?.panel, p.id).toBeTruthy();
    for (const s of things.spots) if (s.kind === 'read') expect(words[s.slot]?.card, s.id).toBeTruthy();
  });

  it('stands every breaker clear of the racks: nothing between it and whoever looks over your shoulder', () => {
    const H = box('hall');
    for (const [letter, side, t] of BREAKERS) {
      const z = H.z0 + t;
      const south = H.z1 - z; // (as the blocks are measured)
      // (its box and where you stand, a step along the wall, both in a cross aisle: no run of racks beside them)
      for (const at of [south, south + 0.8]) for (const [b0, b1] of AISLES.blocks) expect(at <= b0 - 0.3 || at >= b1 + 0.3, `${letter} ${at} in ${b0}…${b1}`).toBe(true);
      expect(['w', 'e']).toContain(side);
    }
    // (and not two on one stretch of wall: C is on the far side of the hall from A)
    expect(new Set(BREAKERS.map(([, side, t]) => `${side}${Math.round(t / 8)}`)).size).toBe(BREAKERS.length);
  });

  it('brings the core up in its own time, and never past up or down', () => {
    expect(coreToward(0, true, UP_TIME / 2)).toBeCloseTo(0.5);
    expect(coreToward(0, true, UP_TIME * 3)).toBe(1);
    expect(coreToward(1, false, UP_TIME * 3)).toBe(0);
    expect(coreToward(0.4, true, -1)).toBe(0.4);
    let p = 0;
    for (let i = 0; i < 400; i++) {
      const next = coreToward(p, true, 1 / 60);
      expect(next).toBeGreaterThanOrEqual(p);
      expect(next).toBeLessThanOrEqual(1);
      p = next;
    }
    expect(p).toBe(1);
  });

  it('shows the core dark and its strips red while it is down, alive and green once it is up', () => {
    const down = coreLook(0);
    const up = coreLook(1);
    expect(down.alarm).toBe(1);
    expect(up.alarm).toBe(0);
    expect(down.beat).toBe(0); // (no pulse falls down a core that is down)
    expect(up.beat).toBe(1);
    expect(down.light).toBeGreaterThan(0);
    expect(down.light).toBeLessThan(0.3);
    expect(up.light).toBe(1);
    expect(up.spin).toBe(1);
    let was = coreLook(0);
    for (let p = 0.05; p <= 1.0001; p += 0.05) {
      const now = coreLook(Math.min(1, p));
      for (const k of ['light', 'spin', 'beat']) expect(now[k]).toBeGreaterThanOrEqual(was[k]);
      expect(now.alarm).toBeLessThanOrEqual(was.alarm);
      for (const v of Object.values(now)) expect(v >= 0 && v <= 1).toBe(true);
      was = now;
    }
  });

  it('has its regulars where they can stand: droids, Soundwave by the core, a hacker at the den’s desks', () => {
    const people = castOf(terminal, plan, things, { tier: 'high' });
    const who = people.map((p) => p.who);
    expect(who).toEqual(expect.arrayContaining(['soundwave', 'astromech', 'lobot']));
    expect(people.length).toBeGreaterThanOrEqual(6);
    for (const p of people) {
      // (on a floor: never over the core’s well)
      expect(layout.floorAt(p.room, p.x, p.z), `${p.id} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`).toBe(0);
      for (const l of p.lines ?? []) expect(l.length, p.id).toBeLessThan(140);
    }
    expect(people.find((p) => p.who === 'soundwave').room).toBe('core');
    expect(people.find((p) => p.who === 'lobot').room).toBe('den');
    // (low keeps the core rows and every second of the rest: never the heavy ones, seen from the plant’s door)
    const low = castOf(terminal, plan, things, { tier: 'low' }).map((p) => p.who);
    for (const heavy of ['soundwave', 'ugnaught', 'gonk', 'quill', 'gearhead']) expect(low).not.toContain(heavy);
    expect(low).toEqual(expect.arrayContaining(['astromech', 'lobot', 'tikk']));
  });

  it('is lit as its own: dark, green and amber from the racks, every row sound', () => {
    expect(lightProblems('terminal')).toEqual([]);
    expect(Object.keys(terminal.grade.rooms)).toEqual(expect.arrayContaining(['hall', 'core', 'den', 'plant']));
    expect(terminal.grade.rooms.hall.key).toBeLessThan(1);
  });

  it('keeps the logs from the site’s own data: a start and an end a role, newest first, nothing made up', () => {
    const log = roleLog(roles);
    expect(log).toHaveLength(roles.length + roles.filter((r) => r.end).length);
    for (let i = 1; i < log.length; i++) expect(log[i - 1].ym >= log[i].ym).toBe(true);
    for (const r of roles) {
      expect(log).toContainEqual(expect.objectContaining({ ym: r.start, what: 'start', short: r.short, title: r.shortTitle }));
      if (r.end) expect(log).toContainEqual(expect.objectContaining({ ym: r.end, what: 'end', short: r.short }));
    }
    // (on one month an end is logged before a start, as it was)
    expect(roleLog([{ short: 'A', shortTitle: 'a', start: '2025-01', end: '2025-06' }, { short: 'B', shortTitle: 'b', start: '2025-06', end: null }]).map((e) => `${e.what} ${e.short}`)).toEqual(['start B', 'end A', 'start A']);
  });
});

describe('the core’s light, real', () => {
  const core = lampsOf('terminal').find((l) => l.room === 'core' && l.flag === 'core');
  it('is red and low while the core is down, green and full once it is up', () => {
    const down = lampNow(core, 0, { core: 0 }, true);
    const up = lampNow(core, 0, { core: 1 }, true);
    expect(down.colour[0]).toBeGreaterThan(down.colour[1] * 5);
    expect(up.colour[1]).toBeGreaterThan(up.colour[0] * 5);
    expect(down.shine).toBeLessThan(up.shine / 2);
    // (it breathes, and holds still at its mean while less motion is asked for)
    const seen = new Set(Array.from({ length: 20 }, (_, i) => lampNow(core, i * 0.3, { core: 1 }).shine.toFixed(2)));
    expect(seen.size).toBeGreaterThan(5);
    expect(up.shine).toBeCloseTo(core.strength * 0.65);
  });
  it('goes down the column with each pulse, back to rest as it falls into the well, never jumping', () => {
    const h = 14;
    const rest = pulseLamp(null, 0, 0, h);
    expect(rest.at[1]).toBe(4.5);
    expect(rest.k).toBeCloseTo(0.65);
    expect(pulseLamp({ beat: 0, beatY: 8 }, 0, 0, h).at[1]).toBe(4.5);
    expect(pulseLamp({ beat: 1, beatY: 8 }, 0, 0, h).at[1]).toBe(8);
    expect(pulseLamp({ beat: 1, beatY: 8 }, 0, 0, h).k).toBe(1);
    // (a pulse falling from the top to deep in the well: no step of 5 cm moves the light more than 30 cm)
    let was = pulseLamp({ beat: 1, beatY: h }, 0, 0, h).at[1];
    expect(was).toBe(4.5);
    for (let y = h; y > -26; y -= 0.05) {
      const p = pulseLamp({ beat: 1, beatY: y }, 0, 0, h);
      expect(Math.abs(p.at[1] - was)).toBeLessThan(0.3);
      expect(p.at[1]).toBeGreaterThanOrEqual(0.6);
      expect(p.at[1]).toBeLessThanOrEqual(h - 0.6);
      was = p.at[1];
    }
    expect(was).toBe(4.5);
    expect(lampNow(core, 0, { core: 1, beat: 1, beatY: 6 }).at[1]).toBe(6);
  });
});
