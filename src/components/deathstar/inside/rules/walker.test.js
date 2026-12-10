import { describe, expect, it } from 'vitest';
import { buildLayout } from '../../../../lib/rooms/layout';
import { createBody, stepBody } from '../../../../lib/rooms/walker';
import { DS1 } from './stations/ds1';

// The walker (src/lib/rooms/walker.js) aboard the first Death Star: its own tests, on tiny stations, are beside it.
const TICK = 1 / 30;
const R = 0.35;
const shut = () => false;
const types = (events) => events.map((e) => e.type);

// Steps a body for so many seconds holding one input.
function walk(body, input, seconds, w) {
  const events = [];
  for (let k = 0; k < Math.round(seconds / TICK); k++) events.push(...stepBody(body, input, TICK, w));
  return events;
}
describe('aboard the first Death Star', () => {
  const layout = buildLayout(DS1);
  const start = DS1.starts.rebel;

  it('walks from the Falcon’s hold down the ramp onto the deck of Bay 327', () => {
    const body = createBody({ x: start.x, y: 1.6, z: start.z, room: start.room });
    const events = walk(body, { dir: { x: 0, z: 1 } }, 8, { layout, open: (id) => id === 'hold-hatch', solids: [] });
    expect(types(events)).toEqual(['room']);
    expect(events[0]).toMatchObject({ from: 'hold', to: 'bay327' });
    expect(body).toMatchObject({ room: 'bay327', y: 0, ground: true, falls: 0 });
    expect(body.z).toBeGreaterThan(0.6);
  });

  it('stays in the hold while the hatch is shut', () => {
    const body = createBody({ x: start.x, y: 1.6, z: start.z, room: start.room });
    walk(body, { dir: { x: 0, z: 1 } }, 4, { layout, open: shut, solids: [] });
    expect(body.room).toBe('hold');
    expect(body.z).toBeCloseTo(-6 - R, 6);
  });

  it('climbs the stair to the landing and goes in to Docking Control 327', () => {
    const spot = DS1.spots.stairs327;
    const body = createBody({ x: spot.x, y: 0, z: spot.z, room: spot.room });
    const w = { layout, open: (id) => id === 'bay327-ctl', solids: [] };
    const events = [];
    for (let k = 0; k < 300 && body.x < 22; k++) events.push(...stepBody(body, { dir: { x: 1, z: 0 } }, TICK, w));
    expect(body.y).toBeCloseTo(6, 6);
    events.push(...walk(body, { dir: { x: 0, z: -1 } }, 3, w));
    expect(types(events)).toEqual(['room']);
    expect(body).toMatchObject({ room: 'ctl327', ground: true, falls: 0 });
    expect(body.y).toBeCloseTo(6, 6);
  });
});
