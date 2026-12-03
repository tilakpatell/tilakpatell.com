import { describe, expect, it } from 'vitest';
import { SECTOR } from '../../../lib/space/address';
import { isPlaceId } from '../places/ids';
import { chartRow, generatedMarks } from './generated';
import { horizonOf } from './camera';
import { project, toFrame } from './projection';
import { stageFrame, stageView } from './stage';
import { spotAt, spotNear, spotPick, spotRow } from './spot';

const frame = stageFrame({ w: 1200, h: 800 });
const view = (over = {}) => stageView({ focus: [5 * SECTOR, 3800, 4 * SECTOR], range: 2000000, ...over });
const px = (v, at) => {
  const p = project(v, at);
  const f = toFrame(frame, [p.u, p.v]);
  return [f.x, f.y];
};
const star = (id, at) => ({ id, generated: true, kind: 'star', at, pickable: true });

describe('a spot on the chart’s open plane', () => {
  it('is the point of the plane under the hand, on the focus’s level, at any zoom, turn and tilt', () => {
    for (const v of [view(), view({ range: 48000000 }), view({ range: 30000, yaw: 0.8, pitch: 1.2 }), view({ pitch: 0 })]) {
      for (const [dx, dz] of [[0, 0], [0.6, 0.3], [-1.1, -0.4], [0.2, 0.9]]) {
        const at = [v.focus[0] + dx * v.range, v.focus[1], v.focus[2] + dz * v.range];
        const got = spotAt(v, frame, px(v, at));
        expect(got[1]).toBe(v.focus[1]);
        expect(Math.hypot(got[0] - at[0], got[2] - at[2]) / v.range).toBeLessThan(1e-9);
      }
    }
  });
  it('is nowhere over the horizon, where there’s no plane under the hand, and for no point', () => {
    const v = view();
    const horizon = frame.cy + horizonOf(v) * frame.r;
    expect(spotAt(v, frame, [frame.cx, horizon - 40])).toBeNull();
    expect(spotAt(v, frame, [frame.cx, horizon + 1])).toBeNull(); // (the sliver right under it too)
    expect(spotAt(v, frame, [frame.cx, horizon + 60])).not.toBeNull();
    expect(spotAt(view({ pitch: 0 }), frame, [frame.cx, 2])).not.toBeNull(); // (looking straight down: no horizon)
    for (const bad of [null, [], [NaN, 4], ['a', 'b']]) expect(spotAt(v, frame, bad)).toBeNull();
    expect(spotAt(null, frame, [1, 2])).toBeNull();
  });
});

describe('the place a spot picks', () => {
  it('is the first system of the sector under it, on the disc’s own layer', () => {
    expect(spotPick([5 * SECTOR + 300, 3800, 4 * SECTOR - 900])).toBe('E:5,4:0');
    expect(spotPick([-212 * SECTOR, -90000, 37 * SECTOR + SECTOR * 0.49])).toBe('E:-212,37:0');
    expect(spotPick([SECTOR * 0.51, 0, 0])).toBe('E:1,0:0');
    expect(isPlaceId(spotPick([9e8, 0, -9e8]))).toBe(true);
  });
  it('is the system on the chart nearest the hand, of those in that sector', () => {
    const marks = [
      star('E:5,4:2', [5 * SECTOR + 20000, 100, 4 * SECTOR]),
      star('E:5,4:7', [5 * SECTOR - 30000, -200, 4 * SECTOR + 10000]),
      star('E:6,4:1', [5.5 * SECTOR + 2000, 0, 4 * SECTOR]), // (the next sector's, nearer than either: not this sector's)
      star('E:5,4:2:1', [5 * SECTOR - 29000, 0, 4 * SECTOR + 10000]), // (a planet, not a system)
      { id: 'marvel', kind: 'world', at: [5 * SECTOR - 28000, 0, 4 * SECTOR + 10000], pickable: true }, // (nor a hand-made place)
      { id: 'E:5,4:9', kind: 'star', at: [5 * SECTOR - 28000, 0, 4 * SECTOR + 10000] }, // (nor a mark that isn't a generated place's)
    ];
    expect(spotPick([5 * SECTOR - 28000, 0, 4 * SECTOR + 9000], marks)).toBe('E:5,4:7');
    expect(spotPick([5 * SECTOR + 50000, 0, 4 * SECTOR], marks)).toBe('E:5,4:2');
    expect(spotPick([7 * SECTOR, 0, 4 * SECTOR], marks)).toBe('E:7,4:0'); // (none of its own on the chart: its first)
  });
  it('is nothing in the Core’s own sector, whose places are hand-made, past what an id can name, or for no point', () => {
    expect(spotPick([0, 0, 0])).toBeNull();
    expect(spotPick([SECTOR * 0.49, 500, -SECTOR * 0.49], [star('E:0,0:3', [100, 0, 100])])).toBeNull();
    expect(spotPick([2 ** 27 * SECTOR, 0, 0])).toBeNull();
    for (const bad of [null, [], [NaN, 0, 4], [1, 2]]) expect(spotPick(bad)).toBeNull();
  });
  it('calls a spot near when it is in the ship’s own sector of the plane, whatever their heights', () => {
    const ship = { x: 5 * SECTOR + 100, y: 9000, z: 4 * SECTOR - 200 };
    expect(spotNear([5 * SECTOR - 30000, 0, 4 * SECTOR + 40000], ship)).toBe(true);
    expect(spotNear([6 * SECTOR, 0, 4 * SECTOR], ship)).toBe(false);
    expect(spotNear([100, 0, -100], { x: 0, y: 0, z: 140 })).toBe(true); // (the Core's sector: no system to pick, the ship's to drive in)
    expect(spotNear([100, 0, -100], null)).toBe(false);
    expect(spotNear(null, ship)).toBe(false);
    expect(spotNear([NaN, 0, 0], ship)).toBe(false);
  });
});

describe('a spot’s light row, till the scene has found its system', () => {
  it('is named for its sector and stands at its middle, a generated system the chart can mark', () => {
    const row = spotRow('e:5,4:0');
    expect(row).toMatchObject({ id: 'E:5,4:0', place: 'system', kind: 'star', name: 'Sector 5, 0, 4', type: 'Star system', at: [5 * SECTOR, 0, 4 * SECTOR], cube: [5, 0, 4], sector: 'main', generated: true });
    expect(chartRow(row)).toMatchObject({ id: 'E:5,4:0', at: row.at, chart: { shape: 'star', priority: 55 } });
    expect(generatedMarks([row])).toEqual([expect.objectContaining({ id: 'E:5,4:0', name: 'Sector 5, 0, 4', pickable: true, generated: true })]);
    expect(spotRow('E:-3,8,2:4').name).toBe('Sector −3, 2, 8');
  });
  it('is nothing for an id that’s no system’s', () => {
    for (const id of ['E:5,4:0:1', 'E:5,4:w12', 'E:5,4', 'marvel', '', null]) expect(spotRow(id)).toBeNull();
  });
});
