import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { RING_PASS } from './ringPass';
import { RING_SCENE, createRingPasses } from './ringScene';
import { RING_WORDS } from './words';

// a hand-made planet with a ring as planets.js makes one: a disc in its own xy plane, tilted in a
// group that goes round, in a map that's turned and scaled as the scene's is
const world = ({ tilt = [Math.PI / 2, 0, 0], band = 'music', onCross = null } = {}) => {
  const map = new THREE.Group();
  map.rotation.y = 0.7;
  map.scale.setScalar(2);
  const group = new THREE.Group();
  map.add(group);
  const strings = new THREE.Group();
  strings.rotation.set(...tilt);
  group.add(strings);
  const mesh = new THREE.Mesh(new THREE.RingGeometry(12, 20, 8), new THREE.MeshBasicMaterial());
  strings.add(mesh);
  map.updateMatrixWorld(true);
  const planet = { id: 'music', rings: [{ mesh, inner: 12, outer: 20, band, colours: ['#e9c27c'], onCross }] };
  return { map, group, planet };
};

const make = (planet, map, more = {}) => {
  const spray = vi.fn();
  const carry = vi.fn();
  const sound = vi.fn();
  const note = vi.fn();
  const passes = createRingPasses({ map, planets: () => [planet], spray, carry, sound, note, nameOf: () => 'the music planet', ...more });
  return { passes, spray, carry, sound, note };
};

describe('the ring passes', () => {
  it('reads a tilted ring where it is drawn, in the map’s frame', () => {
    const { map, planet } = world();
    const { passes } = make(planet, map);
    passes.step([0, 50, 0], [0, 51, 0]);
    const [r] = passes.rings();
    // (tilted up onto the xz plane: its normal along y, either way)
    expect(Math.abs(r.normal[1])).toBeCloseTo(1, 9);
    expect(r.at).toEqual([0, 0, 0]);
    expect(r.inner).toBeCloseTo(12, 9);
    expect(r.outer).toBeCloseTo(20, 9);
  });

  it('plays a pass through the band: the spray off the far face, the pluck, the rattle and the line', () => {
    const onCross = vi.fn();
    const { map, planet } = world({ onCross });
    const { passes, spray, sound, note } = make(planet, map);
    passes.step([15, 1, 0], [15, 1, 0], { clock: 0 });
    // (u 0.375: the sitar ring's thick of it)
    const hit = passes.step([15, 1, 0], [15, -1, 0], { dt: 1 / 60, clock: 0.02 });
    expect(hit).not.toBeNull();
    expect(hit.band).toBe('music');
    expect(hit.pass.f).toBeGreaterThan(RING_SCENE.least);
    expect(onCross).toHaveBeenCalledOnce();
    expect(sound).toHaveBeenCalledWith(hit.pass.f, { pluck: true });
    expect(note).toHaveBeenCalledWith(RING_WORDS.strings);
    const s = spray.mock.calls[0][0];
    // (it came down from +y, so the spray goes on down, off the face it came out of)
    expect(s.normal[1]).toBeCloseTo(-1, 9);
    expect(s.flavour.solid).toBe('note');
    // (the hull's velocity, two units down in a sixtieth of a second)
    expect(s.velocity[1]).toBeCloseTo(-120, 6);
    expect(passes.last()).toBe(hit);
  });

  it('meets the sitar’s gap faintly, as it’s drawn, and the hole in the middle not at all', () => {
    const { map, planet } = world();
    const { passes, spray } = make(planet, map);
    const thick = passes.step([15, 1, 0], [15, -1, 0], { clock: 0 });
    // (the gap, two-thirds out: u 0.64, painted at a tenth of the band round it)
    const gap = 12 + 0.64 * 8;
    const thin = passes.step([gap, 1, 0], [gap, -1, 0], { clock: 1 });
    expect(thin.pass.f).toBeLessThan(thick.pass.f / 4);
    expect(passes.step([5, 1, 0], [5, -1, 0], { clock: 2 })).toBeNull();
    expect(spray).toHaveBeenCalledTimes(2);
  });

  it('counts a ship sitting in the plane once, and says its line no more than now and then', () => {
    const { map, planet } = world();
    const { passes, note } = make(planet, map);
    expect(passes.step([15, 1, 0], [15, -1, 0], { clock: 0 })).not.toBeNull();
    expect(passes.step([15, -1, 0], [15, 1, 0], { clock: RING_PASS.again / 2 })).toBeNull();
    expect(passes.step([15, 1, 0], [15, -1, 0], { clock: RING_PASS.again * 2 })).not.toBeNull();
    expect(note).toHaveBeenCalledTimes(1);
    expect(passes.step([15, -1, 0], [15, 1, 0], { clock: RING_SCENE.say + 1 })).not.toBeNull();
    expect(note).toHaveBeenCalledTimes(2);
  });

  it('catches the ring going round onto a ship at rest, and carries the spray on with it', () => {
    const { map, group, planet } = world();
    const { passes, carry } = make(planet, map);
    passes.step([15, 0.5, 0], [15, 0.5, 0], { clock: 0 });
    // (the planet comes up past the ship, a unit in the map's frame: its group is the map's child,
    // so its position is already in the map's units; the plane goes from y 0 to y 1, past y 0.5)
    group.position.y = 1;
    map.updateMatrixWorld(true);
    expect(passes.step([15, 0.5, 0], [15, 0.5, 0], { clock: 0.1 })).not.toBeNull();
    group.position.y = 1.5;
    map.updateMatrixWorld(true);
    passes.step([15, 0.5, 0], [15, 0.5, 0], { clock: 0.2 });
    expect(carry).toHaveBeenCalled();
    const d = carry.mock.calls.at(-1)[0];
    expect(d[1]).toBeCloseTo(0.5, 9);
  });

  it('takes the generated rings as they are, a grit or an ice spray by their band', () => {
    const spray = vi.fn();
    const passes = createRingPasses({ generated: () => [{ id: 'ring:p1', at: [100, 0, 0], normal: [0, 0, 1], inner: 10, outer: 30, colours: ['#aabbcc'] }], spray });
    passes.step([120, 0, 1], [120, 0, 1], { clock: 0 });
    const hit = passes.step([120, 0, 1], [120, 0, -1], { clock: 0.1 });
    expect(hit?.band).toBe('generated');
    expect(spray.mock.calls[0][0].flavour.solid).toBe('ice');
  });
});
