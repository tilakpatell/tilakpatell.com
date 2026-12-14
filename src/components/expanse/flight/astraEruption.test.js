import { describe, expect, it, vi } from 'vitest';
import { Group } from 'three';
import { createFlightDirector } from '../../../lib/land/flight/director';
import { eventsFor } from '../../../lib/land/flight/eventTables';
import { eruptionVent } from '../../../lib/land/flight/astraVolcano';
import { eruptionState } from './astraEruption';
import { makePlay } from './eventPlays';

const spec = {
  id: 'e:1,0:1:0', type: 'lava', seed: 751,
  astra: { seed: 29.75, k: 2, air: 0.012, pressure: 0.14, gravity: 11, radiusKm: 5500 },
  round: { at: [-Math.sqrt(0.75), 0, 0.5], radius: 54000 },
  water: { kind: 'lava', level: 5 },
};
const event = { kind: 'eruption', play: 'vent', at: [0, 0], ttl: 54, seed: 122 };
const draw = (world = spec) => {
  const root = new Group();
  const play = makePlay(event, { root, spec: world, field: { heightAt: () => -2 } });
  const step = (age, at = [0, 0, 0]) => play.step({}, at, 0.1, age, 1);
  return { root, play, step };
};

describe('Astra volcanic activity', () => {
  it('marks the actual vent under the origin and keeps it across network rounding', () => {
    const list = eventsFor(spec);
    const row = list.find(e => e.kind === 'eruption');
    expect(row).toMatchObject({ play: 'vent', ttl: 54 });
    expect(eventsFor({ ...spec, round: null }).some(e => e.play === 'vent')).toBe(false);
    const a = createFlightDirector({ spec, list });
    const b = createFlightDirector({ spec, list });
    const ev = a.force('eruption', [1024, 1024]);
    expect(Math.hypot(...ev.at)).toBeLessThan(1e-6);
    expect(b.receive(a.wire(ev))).toBe(true);
    expect(eruptionVent(spec, b.active().at).at).toEqual(ev.at);
    expect(a.force('eruption', [0, 54000 * Math.PI / 2])).toBeNull();
  });

  it('follows the original seven pulses, with jets ending before the ash', () => {
    expect(eruptionState(0).intensity).toBe(0);
    for (const t of [3.12, 6.46, 10.84, 14.53, 19.63, 23.91]) expect(eruptionState(t).blast).toBeGreaterThan(eruptionState(t - 0.01).blast);
    expect(eruptionState(32)).toMatchObject({ jet: 0, intensity: 1 });
    expect(eruptionState(54).intensity).toBe(0);
  });

  it('throws glowing parcels above the lava, cools, and frees both draws', () => {
    const { root, play, step } = draw();
    const [melt, ash] = root.children;
    step(7);
    const xyz = melt.geometry.attributes.position.array;
    const snapshot = xyz.slice();
    expect(xyz.every(Number.isFinite)).toBe(true);
    expect(xyz.some((v, i) => i % 3 === 1 && v > 25)).toBe(true);
    expect(ash.visible).toBe(true);
    step(10);
    expect(xyz).not.toEqual(snapshot);
    step(7, [410, 12, -43]);
    expect(xyz).toEqual(snapshot);
    expect(melt.position.toArray()).toEqual([-410, -7, 43]);
    step(48);
    expect(melt.visible).toBe(false);
    expect(ash.visible).toBe(true);
    const dispose = vi.spyOn(melt.material.map, 'dispose');
    play.dispose();
    expect(root.children).toHaveLength(0);
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it('keeps the fountain without atmospheric ash in vacuum', () => {
    const { root, play, step } = draw({ ...spec, astra: { ...spec.astra, air: 0 } });
    step(4);
    expect(root.children).toHaveLength(1);
    expect(root.children[0].visible).toBe(true);
    expect(play.look.vis).toBeUndefined();
    play.dispose();
  });
});
