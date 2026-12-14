import { describe, expect, it } from 'vitest';
import { METRE } from '../foot';
import { SETTLE, settleAt, settleOf } from './bayEntry';
import { dockPath, dockShipAt, glideAt, inField } from './dockRun';
import { hangarMouth, stageOf, stopOf } from './hangarRun';

const BERTH = { door: [2, 6, 61], yaw: 0, reach: 30, room: 48, pad: { x: 2, z: 33 }, speeds: { slow: 25, fast: 60, hot: 110 }, lands: { slow: { stop: 28 }, fast: { stop: 38, bounce: 0.5, drift: 2 }, hot: { stop: 46, bounce: 1.6, drift: 6 } } };
const yaw = 0.7;
const MAP = { at: [40, -12, 90], face: [Math.sin(yaw), 0, Math.cos(yaw)], r: 3.1 };

describe('a station’s own hangar as the dock’s mouth', () => {
  const mouth = hangarMouth(MAP, BERTH, 1.5);
  it('keeps the map’s mouth and measures the bay in metres', () => {
    expect(mouth.at).toEqual(MAP.at);
    expect(mouth.face).toEqual(MAP.face);
    expect(mouth.hangar).toBe(true);
    expect(mouth.r).toBeCloseTo(30 * METRE, 9);
    expect(mouth.room).toBeCloseTo(48 * METRE, 9);
    // (the ship’s middle comes down from the door’s middle to where it stands on the deck)
    expect(mouth.deck).toBeCloseTo(4.5 * METRE, 9);
    expect(mouth.rest).toBeCloseTo(1.5 * METRE, 9);
  });
  it('stops each way in where the berth says, in metres', () => {
    for (const k of ['slow', 'fast', 'hot']) {
      const st = settleOf(k, mouth.door[k], mouth, 1);
      expect(st.D / METRE).toBeCloseTo(BERTH.lands[k].stop, 6);
      const end = settleAt(st, st.T);
      expect(end.s / METRE).toBeCloseTo(BERTH.lands[k].stop, 6);
      expect(end.v).toBeCloseTo(0, 9);
      expect(end.drop).toBeCloseTo(mouth.deck, 9);
      expect(Math.abs(end.across) / METRE).toBeCloseTo(BERTH.lands[k].drift ?? 0, 6);
    }
    // (what the berth does not say is the dock’s own: a hard landing still slews as far)
    expect(settleOf('hot', 3, mouth, 1).S.slew).toBe(SETTLE.hot.slew);
    // (and a bay with no measures of its own stops as it did)
    expect(settleOf('hot', 3, MAP, 1).S).toBeUndefined();
  });
  it('comes up to the door slowing, and crosses it at the door’s speed', () => {
    for (const [speed, kind] of [[0, 'slow'], [5, 'fast'], [12, 'hot']]) {
      const ship = { x: 40 + 14 * Math.sin(yaw) + 3, y: -10, z: 90 + 14 * Math.cos(yaw), heading: 2, pitch: 0, bank: 0, speed };
      const path = dockPath(ship, mouth);
      expect(path.entry).toBe(kind);
      expect(path.deep).toBe(true);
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
  const mouth = hangarMouth(MAP, BERTH, 1.5);
  const stage = stageOf(mouth, BERTH);
  it('puts the mouth at the door, and the way out of it along the door’s', () => {
    expect(stage.point(MAP.at)).toEqual(BERTH.door);
    const out = stage.point([MAP.at[0] + MAP.face[0] * METRE * 10, MAP.at[1], MAP.at[2] + MAP.face[2] * METRE * 10]);
    expect(out[0]).toBeCloseTo(2, 9);
    expect(out[2]).toBeCloseTo(71, 9);
    const up = stage.point([MAP.at[0], MAP.at[1] + METRE, MAP.at[2]]);
    expect(up[1]).toBeCloseTo(7, 9);
  });
  it('goes with a mouth that has moved', () => {
    const drift = [3, -1, 2];
    expect(stage.point([MAP.at[0] + 3, MAP.at[1] - 1, MAP.at[2] + 2], drift)).toEqual(BERTH.door);
    const v = stage.view({ pos: [43, -13, 92], look: [43, -13, 92], fov: 46, map: true }, drift);
    expect(v.pos).toEqual(BERTH.door);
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
  it('says where a ship on the map stands in the station', () => {
    const path = dockPath({ x: 40 + 20 * Math.sin(yaw), y: -12, z: 90 + 20 * Math.cos(yaw), heading: 0, pitch: 0, bank: 0, speed: 0 }, mouth);
    const stop = stopOf(mouth, BERTH, dockShipAt(path, path.arrive));
    // (a gentle landing: on the pad, 28 metres in from the door)
    expect(stop.x).toBeCloseTo(BERTH.pad.x, 4);
    expect(stop.z).toBeCloseTo(BERTH.pad.z, 4);
  });
});
