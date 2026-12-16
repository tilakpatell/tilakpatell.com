import { describe, expect, it } from 'vitest';
import { METRE } from '../foot';
import { SETTLE, settleAt, settleOf } from './bayEntry';
import { dockPath, dockShipAt, glideAt, inField } from './dockRun';
import { CLEAR, FIT, HULLS, hangarMouth, hullOf, landsOf, padFor, stageOf, stopOf } from './hangarRun';
import { BERTH } from './home/station/projects/plan';

const yaw = 0.7;
const MAP = { at: [40, -12, 90], face: [Math.sin(yaw), 0, Math.cos(yaw)], r: 3.1 };
const FALCON = HULLS.falcon;
const XWING = HULLS.xwing;

describe('a ship’s true size, and the pad that takes it', () => {
  it('knows the flyable hulls’ lengths in metres, and says nothing of a kind it has no row for', () => {
    expect(hullOf('falcon')).toEqual({ length: 34.75 });
    expect(hullOf('xwing').length).toBeCloseTo(13.4, 9);
    expect(hullOf('nobody')).toBeNull();
    for (const k of Object.keys(HULLS)) expect(HULLS[k], k).toBeGreaterThan(3);
  });
  it('stands each hull on the smallest pad that holds it: pad 01 the freighter’s, a fighter’s behind it', () => {
    expect(padFor(BERTH, FALCON).id).toBe('01');
    expect(['02', '03']).toContain(padFor(BERTH, XWING).id);
    expect(['02', '03']).toContain(padFor(BERTH, HULLS.cruiser).id);
    // (a pad holds a hull whose length its paint’s width covers, with a little over)
    for (const p of BERTH.pads) expect(padFor(BERTH, p.r / FIT).r).toBeLessThanOrEqual(p.r);
  });
  it('admits nothing no pad holds: a Star Destroyer holds off outside', () => {
    expect(padFor(BERTH, HULLS.destroyer)).toBeNull();
    expect(hangarMouth(MAP, BERTH, { ride: 4, length: HULLS.destroyer })).toBeNull();
    expect(padFor(BERTH, 2 * BERTH.pads[0].r)).toBeNull();
  });
});

describe('a station’s own hangar as the dock’s mouth', () => {
  it('keeps the map’s mouth and measures the bay in metres', () => {
    const mouth = hangarMouth(MAP, BERTH, { ride: 4, length: FALCON });
    expect(mouth.at).toEqual(MAP.at);
    expect(mouth.face).toEqual(MAP.face);
    expect(mouth.hangar).toBe(true);
    expect(mouth.pad.id).toBe('01');
    expect(mouth.r).toBeCloseTo(BERTH.reach * METRE, 9);
    // (the ship’s middle comes down from the door’s middle to where it stands on the deck)
    expect(mouth.deck).toBeCloseTo((BERTH.door.y - 4) * METRE, 9);
    expect(mouth.rest).toBeCloseTo(4 * METRE, 9);
    // (the door’s point is on its pad’s line)
    expect(mouth.stage.at).toEqual([mouth.pad.x, BERTH.door.y, BERTH.door.z]);
  });
  it('moves the mouth across the door onto the pad’s own line: a fighter’s to pad 02, the stage the same point', () => {
    const mouth = hangarMouth(MAP, BERTH, { ride: 1.5, length: XWING });
    expect(mouth.pad.id).toBe('02');
    const across = (mouth.pad.x - BERTH.door.x) * METRE;
    const right = [MAP.face[2], 0, -MAP.face[0]];
    for (let i = 0; i < 3; i++) expect(mouth.at[i]).toBeCloseTo(MAP.at[i] + right[i] * across, 9);
    // (carried into the station, the map’s mouth is the door’s middle: the moved one, the fighter pad’s line)
    const door = stageOf(mouth).point(MAP.at);
    expect(door[0]).toBeCloseTo(BERTH.door.x, 6);
    expect(door[2]).toBeCloseTo(BERTH.door.z, 6);
  });
  it('stops each way in by the hull’s own length: on its pad, past it, and on toward the back wall, never into it', () => {
    for (const length of [FALCON, XWING, HULLS.cruiser]) {
      const pad = padFor(BERTH, length);
      const lands = landsOf(BERTH, pad, length);
      expect(lands.slow.stop).toBeCloseTo(BERTH.door.z - pad.z, 9);
      expect(lands.fast.stop).toBeGreaterThan(lands.slow.stop);
      expect(lands.hot.stop).toBeGreaterThan(lands.fast.stop);
      // (its far end clear of the back wall)
      expect(BERTH.door.z - lands.hot.stop - length / 2).toBeGreaterThanOrEqual(BERTH.back + CLEAR - 1e-9);
      // (and a longer hull bounces higher and slides further across)
      expect(lands.hot.drift).toBeCloseTo(0.28 * length, 9);
      const mouth = hangarMouth(MAP, BERTH, { ride: 1.5, length });
      for (const k of ['slow', 'fast', 'hot']) {
        const st = settleOf(k, mouth.door[k], mouth, 1);
        const end = settleAt(st, st.T);
        expect(end.s / METRE, `${length} ${k}`).toBeCloseTo(lands[k].stop, 6);
        expect(end.v).toBeCloseTo(0, 9);
        expect(end.drop).toBeCloseTo(mouth.deck, 9);
        expect(Math.abs(end.across) / METRE).toBeCloseTo(lands[k].drift, 6);
      }
    }
    // (what the berth does not say is the dock’s own: a hard landing still slews as far)
    const mouth = hangarMouth(MAP, BERTH, { ride: 4, length: FALCON });
    expect(settleOf('hot', 3, mouth, 1).S.slew).toBe(SETTLE.hot.slew);
    // (and a bay with no measures of its own stops as it did)
    expect(settleOf('hot', 3, MAP, 1).S).toBeUndefined();
  });
  it('comes up to the door slowing, and crosses it at the door’s speed', () => {
    const mouth = hangarMouth(MAP, BERTH, { ride: 4, length: FALCON });
    for (const [speed, kind] of [[0, 'slow'], [5, 'fast'], [12, 'hot']]) {
      const ship = { x: 40 + 14 * Math.sin(yaw) + 3, y: -10, z: 90 + 14 * Math.cos(yaw), heading: 2, pitch: 0, bank: 0, speed };
      const path = dockPath(ship, mouth, { size: (FALCON / 2) * METRE });
      expect(path.entry).toBe(kind);
      expect(path.deep).toBe(true);
      expect(path.size).toBeCloseTo((FALCON / 2) * METRE, 9);
      expect(path.run.end).toBeCloseTo(mouth.door[kind], 6);
      // (never back the way it came, never a jump at the mouth)
      let last = -1;
      for (let i = 0; i <= 200; i++) {
        const g = glideAt(path.run.glide, i / 200);
        expect(g.s).toBeGreaterThanOrEqual(last - 1e-12);
        last = g.s;
      }
      expect(glideAt(path.run.glide, 1).s).toBeCloseTo(1, 12);
      const before = dockShipAt(path, path.time - 1e-4);
      const after = dockShipAt(path, path.time + 1e-4);
      expect(Math.hypot(after.x - before.x, after.y - before.y, after.z - before.z)).toBeLessThan(1e-3);
      expect(after.speed).toBeCloseTo(before.speed, 2);
      // (in the field for the last three reaches of the way)
      expect(inField(path, path.field)).toBe(true);
      expect(path.distance * (1 - glideAt(path.run.glide, path.field / path.time).s)).toBeLessThanOrEqual(3 * mouth.r + 1e-6);
      // (and stopped on the deck, inside the room)
      const end = dockShipAt(path, path.arrive);
      expect(end.y).toBeCloseTo(mouth.at[1] - mouth.deck, 9);
      expect(end.speed).toBeCloseTo(0, 9);
    }
  });
});

describe('the map’s space carried into the station’s', () => {
  const mouth = hangarMouth(MAP, BERTH, { ride: 4, length: FALCON });
  const stage = stageOf(mouth);
  const door = mouth.stage.at;
  it('puts the mouth at the door, and the way out of it along the door’s', () => {
    expect(stage.point(MAP.at)).toEqual(door);
    const out = stage.point([MAP.at[0] + MAP.face[0] * METRE * 10, MAP.at[1], MAP.at[2] + MAP.face[2] * METRE * 10]);
    expect(out[0]).toBeCloseTo(door[0], 9);
    expect(out[2]).toBeCloseTo(door[2] + 10, 9);
    const up = stage.point([MAP.at[0], MAP.at[1] + METRE, MAP.at[2]]);
    expect(up[1]).toBeCloseTo(door[1] + 1, 9);
  });
  it('goes with a mouth that has moved', () => {
    const drift = [3, -1, 2];
    expect(stage.point([MAP.at[0] + 3, MAP.at[1] - 1, MAP.at[2] + 2], drift)).toEqual(door);
    const v = stage.view({ pos: [43, -13, 92], look: [43, -13, 92], fov: 46, map: true }, drift);
    expect(v.pos).toEqual(door);
    expect(v.map).toBe(false);
    expect(v.fov).toBe(46);
  });
  it('is the group that holds what the map poses: a turn, a move and a scale', () => {
    // (three.js’s own sum for a child of a group at `place`, turned `turn` about y, scaled `scale`)
    const p = [41.3, -11.2, 88.4];
    const [px, py, pz] = stage.place();
    const c = Math.cos(stage.turn);
    const s = Math.sin(stage.turn);
    const got = [px + (p[0] * c + p[2] * s) * stage.scale, py + p[1] * stage.scale, pz + (-p[0] * s + p[2] * c) * stage.scale];
    const want = stage.point(p);
    for (let i = 0; i < 3; i++) expect(got[i]).toBeCloseTo(want[i], 6);
  });
  it('says where a ship on the map stands in the station: a gentle landing on its own pad', () => {
    for (const length of [FALCON, XWING]) {
      const m = hangarMouth(MAP, BERTH, { ride: 2, length });
      const path = dockPath({ x: 40 + 20 * Math.sin(yaw), y: -12, z: 90 + 20 * Math.cos(yaw), heading: 0, pitch: 0, bank: 0, speed: 0 }, m);
      const stop = stopOf(m, dockShipAt(path, path.arrive));
      expect(stop.x).toBeCloseTo(m.pad.x, 4);
      expect(stop.z).toBeCloseTo(m.pad.z, 4);
    }
  });
});
