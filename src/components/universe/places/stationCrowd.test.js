import { describe, expect, it } from 'vitest';
import { buildLayout } from '../../../lib/rooms/layout';
import { LEVEL, crowdOf } from './crowdShare';
import { MOVES } from './homeMoves';
import { interiorOf } from './interior';
import { kitOf } from './insideKit';
import { spotsOf } from './spots';
import { CLIPS, NEAR, REACH, clipOf, crowdInside, phaseOf } from './stationCrowd';

describe('a station’s crowd, drawn', () => {
  it('has a far cut’s distance on every level, nearer on the lower ones', () => {
    expect(Object.keys(NEAR).sort()).toEqual(Object.keys(LEVEL).sort());
    expect(NEAR.low).toBeLessThan(NEAR.mid);
    expect(NEAR.mid).toBeLessThan(NEAR.high);
    expect(NEAR.high).toBeLessThan(NEAR.ultra);
  });

  it('draws a body with no far cut out to a reach on Low and Mid only, past its near cut, and every one on High and Ultra', () => {
    expect(Object.keys(REACH).sort()).toEqual(Object.keys(LEVEL).sort());
    expect(REACH.low).toBeGreaterThan(NEAR.low);
    expect(REACH.low).toBeLessThanOrEqual(REACH.mid);
    expect(REACH.mid).toBeGreaterThan(NEAR.mid);
    expect(REACH.high).toBe(Infinity);
    expect(REACH.ultra).toBe(Infinity);
  });
  it('plays a clip for what each is doing, from the ones it bakes: one of a group talks, the rest listen', () => {
    const p = (does) => ({ id: `x:${does}`, does });
    expect(clipOf(p('sit'))).toBe(MOVES.sit);
    expect(clipOf(p('walk'))).toBe(MOVES.walk);
    expect(clipOf(p('work'))).toBe(MOVES.reach);
    expect(clipOf(p('talk'), 0)).toBe(MOVES.talk);
    expect(clipOf(p('talk'), 1)).toBe(MOVES.listen);
    for (const d of ['stand', 'queue', 'lean']) expect([MOVES.idle, MOVES.idle2]).toContain(clipOf(p(d)));
    for (const d of ['sit', 'walk', 'work', 'talk', 'stand']) expect(CLIPS).toContain(clipOf(p(d)));
    expect(phaseOf({ id: 'a' })).not.toBe(phaseOf({ id: 'b' }));
  });

  it('stands a generated inside’s whole share, its bar seated along its counter, on every level', () => {
    for (const family of ['own', 'rm', 'sw']) {
      const plan = interiorOf({ seed: 3, type: 'frontier', family, size: 'middle' });
      const layout = buildLayout(plan);
      const kit = kitOf(layout, { family, seed: 3 });
      const spots = spotsOf(kit.items, { sells: ['food'], seed: 3, family, layout, solids: kit.solids });
      for (const tier of ['low', 'ultra']) {
        const crowd = crowdInside({ plan, family, tier, solids: kit.solids, spots });
        const bar = spots.find((s) => s.kind === 'bar');
        const want = Object.values(crowdOf(plan, { level: tier, counters: bar ? { [bar.room]: bar.w } : {}, pads: { bay: [{ r: 9 }] } })).reduce((a, b) => a + b, 0);
        // (less where a family has too few bodies to fill a concourse four of a body: crowdPlace.js's CAP)
        expect(crowd.count, `${family} ${tier}`).toBeGreaterThanOrEqual(Math.floor(want * 0.75));
        expect(crowd.count, `${family} ${tier}`).toBeLessThanOrEqual(want);
        crowd.dispose();
      }
    }
  });
});

describe('what the crowd gives the characters lane, and takes back', () => {
  const make = () => {
    const plan = interiorOf({ seed: 3, type: 'frontier', family: 'own', size: 'small' });
    const layout = buildLayout(plan);
    const kit = kitOf(layout, { family: 'own', seed: 3 });
    const spots = spotsOf(kit.items, { sells: ['food'], seed: 3, family: 'own', layout, solids: kit.solids });
    // (a straight way, for the test: the rooms library's is the dock's)
    const way = (from, to) => [{ x: from.x, z: from.z, room: from.room }, { x: to.x, z: to.z, room: to.room }];
    return crowdInside({ plan, family: 'own', tier: 'low', solids: kit.solids, spots, way });
  };

  it('says where everyone is: place, facing, height, radius, body and what each is doing', () => {
    const crowd = make();
    const people = crowd.people();
    expect(people.length).toBe(crowd.count);
    for (const p of people) {
      for (const k of ['id', 'body', 'room', 'x', 'y', 'z', 'yaw', 'tall', 'r', 'does']) expect(p[k], `${p.id} ${k}`).not.toBeUndefined();
      expect(p.held).toBe(false);
    }
    crowd.dispose();
  });

  it('gives up a body, drawing it no more and leaving it out of the walker’s solids, and takes it back', () => {
    const crowd = make();
    const one = crowd.people().find((p) => p.does !== 'walk');
    const solid = () => crowd.solids().some((s) => s.circle.x === one.x && s.circle.z === one.z);
    expect(solid()).toBe(true);
    const got = crowd.release(one.id);
    expect(got).toMatchObject({ id: one.id, body: one.body, x: one.x, z: one.z, tall: one.tall });
    expect(crowd.release(one.id)).toBe(null);
    expect(crowd.people().find((p) => p.id === one.id).held).toBe(true);
    expect(solid()).toBe(false);
    expect(crowd.restore(one.id, { x: one.x + 1, z: one.z, yaw: 0 })).toBe(true);
    expect(crowd.restore(one.id)).toBe(false);
    const back = crowd.people().find((p) => p.id === one.id);
    expect(back).toMatchObject({ held: false, x: one.x + 1, does: 'stand' });
    crowd.dispose();
  });

  it('scatters whoever is near a point to the nearest place it is given, where they stand', () => {
    const crowd = make();
    const one = crowd.people().find((p) => p.does !== 'walk');
    const to = [{ room: one.room, x: one.x + 3, z: one.z }];
    const n = crowd.scatter({ x: one.x, z: one.z }, to, { r: 1 });
    expect(n).toBeGreaterThanOrEqual(1);
    for (let i = 0; i < 400; i++) crowd.update(1 / 20, null);
    const there = crowd.people().find((p) => p.id === one.id);
    expect(Math.hypot(there.x - to[0].x, there.z - to[0].z), JSON.stringify({ there, to, n })).toBeLessThan(0.6);
    expect(there.does).toBe('stand');
    crowd.dispose();
  });
});
