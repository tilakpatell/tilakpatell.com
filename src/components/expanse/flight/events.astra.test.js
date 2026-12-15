// (the switched-on state: Astra's worlds, lib/space/astraWorlds.js, mocked on for this file)
import { vi } from 'vitest';
vi.mock('../../../lib/space/astraWorlds.js', () => ({ ASTRA_WORLDS: true }));
import { describe, expect, it } from 'vitest';
import { createOccurrences } from './events';
import { createFlightDirector } from '../../../lib/land/flight/director';
import { expanseRow, planetSpecOf } from './planets';
import { worldOf } from '../../../lib/space/world';

const T0 = 1_790_000_000_000;
const flat = { heightAt: () => 10, biomeAt: () => 0 };
const ship = (x, z, y = 60) => ({ x, y, z, pitch: 0, yaw: 0, roll: 0, speed: 200 });

// a scene that only writes down what it was asked to draw
function fakeDraw() {
  const d = { placed: [], fired: [], begun: [], ended: [], steps: 0, cleared: 0 };
  return Object.assign(d, {
    occurrences: (list) => (d.placed = list),
    fire: (h) => d.fired.push(h),
    begin: (ev) => d.begun.push(ev.id),
    end: (ev) => d.ended.push(ev.id),
    step: () => d.steps++,
    clear: () => d.cleared++,
  });
}

function rig(id = 'tatooine', more = {}) {
  const spec = planetSpecOf(id);
  const clock = { t: T0 };
  const draw = fakeDraw();
  const said = [];
  const layer = createOccurrences({ spec, field: flat, draw, director: createFlightDirector({ spec, now: () => clock.t }), say: (s) => said.push(s), ...more });
  const fly = (secs, s = ship(1024, 1024)) => {
    for (let i = 0; i < secs; i++) {
      clock.t += 1000;
      layer.step(s, [0, 0, 0], 1);
    }
  };
  return { spec, clock, draw, said, layer, fly };
}

describe('occurrences round the ship', () => {
  it('the cold methane deck has frozen storms and no local traffic', () => {
    // An ice giant by Astra's own word, its deck methane ice at 115 K, in a system the Federation holds, its lanes
    // busy and pirates working it: none of that comes over the deck.
    const ID = 'e:1,0:10:4';
    const world = worldOf(ID);
    expect(world.k).toBe(4);
    expect(world.world.condensate).toBe('Methane ice');
    expect(world.temp).toBeLessThan(150);
    expect(expanseRow(ID).system).toMatchObject({ faction: { id: 'federation' }, hazard: 'pirates' });
    expect(expanseRow(ID).system.traffic).toBeGreaterThan(0.5);
    const { layer, draw, fly, spec } = rig(ID);
    expect(spec.address).toBe(world.id);
    expect(spec.soft).toBe(true);
    fly(1);
    expect(draw.placed).toEqual([]);
    expect(layer.force('raid')).toBe(null);
    expect(layer.force('ambush')).toBe(null);
    expect(layer.force('convoy')).toBe(null);
    expect(planetSpecOf(ID).astra.condensate).toBe('Methane ice');
    expect(layer.force('storm')).toBeNull();
    expect(layer.force('rain')).toBeNull();
    expect(layer.force('blizzard')).toBeTruthy();
  });
});
