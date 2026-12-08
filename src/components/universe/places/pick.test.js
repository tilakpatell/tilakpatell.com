import { describe, expect, it } from 'vitest';
import { NAME_CONE } from '../aim';
import { pickPlace, tagsFor } from './pick';

// a camera at z = 1000 looking down -z, a unit to a pixel
const project = (x, y, z, out) => Object.assign(out, { x: 640 + x, y: 360 - y, z: 1000 - z });
const view = { tanHalf: 1, height: 720 };
const R = (id, at, reach = 10) => ({ id, at, reach, place: 'thing', dist: 0 });

describe('picking a generated place', () => {
  it('takes the nearest under the point, at least 24 px round a small one, at most 160 round a big one', () => {
    const rows = [R('far', [0, 0, 0]), R('near', [5, 0, 500]), R('behind', [300, 0, 1200]), R('huge', [-400, 0, 900], 1000)];
    expect(pickPlace(rows, project, 643, 360, view)).toBe('near');
    expect(pickPlace(rows, project, 640 + 30, 360, view)).toBeNull();
    expect(pickPlace(rows, project, 940, 360, view)).toBeNull();
    expect(pickPlace(rows, project, 240 + 150, 360, view)).toBe('huge');
    expect(pickPlace(rows, project, 240 + 170, 360, view)).toBeNull();
    expect(pickPlace([], project, 640, 360, view)).toBeNull();
  });
});

describe('which places are named', () => {
  const ship = { x: 0, y: 0, z: 0 };
  const nose = [0, 0, -1];
  const rows = [
    { id: 'ahead', at: [0, 0, -1000], dist: 1000 },
    { id: 'aheadFar', at: [100, 0, -5000], dist: 5000 },
    { id: 'side', at: [3000, 0, 0], dist: 3000 },
    { id: 'behind', at: [0, 0, 4000], dist: 4000 },
    { id: 'picked', at: [20000, 0, 0], dist: 20000 },
  ];
  it('picks a row by its `also` points too, as its own (a system’s companions)', () => {
    const sys = { ...R('sys', [0, 0, 0], 5), also: [{ at: [300, 0, 0], reach: 5 }] };
    expect(pickPlace([sys], project, 640 + 300, 360, view)).toBe('sys');
    expect(pickPlace([sys], project, 640 + 300 + 2 * 160, 360, view)).toBeNull();
    expect(pickPlace([R('plain', [0, 0, 0], 5)], project, 640 + 300, 360, view)).toBeNull();
  });
  it('names a place on the nose only within `far` (past its reach); what’s asked for at any distance', () => {
    const cone = NAME_CONE;
    expect(tagsFor(rows, { ship, nose, max: 6, cone, far: 3000 }).map((r) => r.id)).toEqual(['ahead']);
    expect(tagsFor(rows, { ship, nose, focus: ['picked'], here: 'behind', max: 6, cone, far: 3000 }).map((r) => r.id)).toEqual(['picked', 'behind', 'ahead']);
    expect(tagsFor([{ id: 'big', at: [0, 0, -5000], reach: 2500 }], { ship, nose, max: 6, cone, far: 3000 }).map((r) => r.id)).toEqual(['big']);
  });
  it('names what you picked, then where you are, then what’s on the nose, nearest first', () => {
    const cone = NAME_CONE;
    expect(tagsFor(rows, { ship, nose, focus: ['picked'], max: 6, cone }).map((r) => r.id)).toEqual(['picked', 'ahead', 'aheadFar']);
    expect(tagsFor(rows, { ship, nose, focus: ['picked'], here: 'side', max: 6, cone }).map((r) => r.id)).toEqual(['picked', 'side', 'ahead', 'aheadFar']);
    expect(tagsFor(rows, { ship, nose, focus: ['picked'], max: 2, cone }).map((r) => r.id)).toEqual(['picked', 'ahead']);
    expect(tagsFor(rows, { ship, nose: [1, 0, 0], max: 6, cone }).map((r) => r.id)).toEqual(['side', 'picked']);
    expect(tagsFor(rows, { ship, nose, focus: [null, 'gone', 'picked', 'picked'], here: 'picked', max: 6, cone }).map((r) => r.id)).toEqual(['picked', 'ahead', 'aheadFar']);
  });
  it('names the scene’s own (a wonder, a star of the sky) as a place: found for what’s asked for, then after where you are, before the nose’s', () => {
    const cone = NAME_CONE;
    const wonder = { id: 'wanderer', name: 'The Wanderer', at: [0, 0, -90000], reach: 120 };
    const star = { id: 'E:4,1:7', name: 'Sieselul', at: [50000, 0, 0], reach: 0 };
    // (the aim on a star of the sky: named first, as a row would be)
    expect(tagsFor(rows, { ship, nose, focus: ['E:4,1:7'], also: [star], max: 6, cone, far: 3000 }).map((r) => r.id)).toEqual(['E:4,1:7', 'ahead']);
    // (a wonder the scene names: after the place you're at, before the nearest on the nose, at any distance)
    expect(tagsFor(rows, { ship, nose, focus: ['picked'], here: 'behind', also: [wonder], max: 6, cone, far: 3000 }).map((r) => r.id)).toEqual(['picked', 'behind', 'wanderer', 'ahead']);
    // (each once, however it is asked for, and never past the room)
    expect(tagsFor(rows, { ship, nose, focus: ['wanderer'], also: [wonder, wonder], max: 6, cone, far: 3000 }).map((r) => r.id)).toEqual(['wanderer', 'ahead']);
    expect(tagsFor(rows, { ship, nose, focus: ['picked'], also: [wonder, star], max: 2, cone }).map((r) => r.id)).toEqual(['picked', 'wanderer']);
    // (a row of the places' own keeps its place over the scene's of the same id)
    expect(tagsFor(rows, { ship, nose, focus: ['ahead'], also: [{ id: 'ahead', at: [9, 9, 9] }], max: 6, cone, far: 3000 })[0]).toBe(rows[0]);
  });
});
