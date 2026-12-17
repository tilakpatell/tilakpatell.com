import { describe, expect, it } from 'vitest';
import { NAME_NEAR } from './aim';
import { AIM_R, flyOffer, homeMarks, homePlaces } from './homeMarks';
import { UNIVERSES } from './universes';

// (as three's project() has it: a camera at the origin looking down -z, 90° wide; behind it the divide turns the point over)
const project = ([x, y, z]) => {
  const w = -z || 1e-6;
  return { x: x / w, y: y / w, behind: z >= 0 };
};
const R = 10; // (each place's reach, in these tests)
// a place `dist` off along the way it is put
const P = (id, at, o = {}) => ({ id, name: id, at, reach: R, dist: Math.hypot(...at), noseDot: -at[2] / Math.hypot(...at), ...o });
const near = (id, x = 0) => P(id, [x, 0, -NAME_NEAR * R * 0.5]);
const far = (id, x = 0) => P(id, [x, 0, -NAME_NEAR * R * 3]);

describe('the home stations’ names for the screen, by the owner’s rule (aim.js’s nameShows; the correction 7800880413)', () => {
  it('are the six home stations, in the owner’s order, named as the site names them', () => {
    expect(homePlaces(UNIVERSES).map((p) => p.name)).toEqual(['Home', 'Experience', 'Projects', 'Résumé', 'Contact', 'Terminal']);
  });

  it('name a station on approach, and not one far off: nothing is drawn to be found', () => {
    const marks = homeMarks([near('home', 2), far('projects', 40)], { project });
    expect(marks.map((m) => m.id)).toEqual(['home']);
    expect(marks[0]).toMatchObject({ name: 'home', docks: true, picked: false, bearing: null });
    expect(marks[0].at).toEqual([expect.any(Number), expect.any(Number)]);
    expect(marks[0].range).toBeCloseTo(NAME_NEAR * R * 0.5, 0);
  });

  it('name a far station the ship is going to, at the frame’s edge on its bearing when it is out of the frame', () => {
    const [m] = homeMarks([far('projects', 50 * NAME_NEAR * R)], { project, picked: 'projects' });
    expect(m).toMatchObject({ id: 'projects', picked: true, at: null });
    expect(m.bearing).toBeCloseTo(90);
  });

  it('never mark at the edge a station that is only near: out of the frame and not picked, it is not drawn', () => {
    expect(homeMarks([P('home', [0, 0, NAME_NEAR * R * 0.5])], { project })).toEqual([]);
  });

  it('name the station aimed at (the nearest the frame’s middle, inside AIM_R), however far: aiming names it', () => {
    const marks = homeMarks([far('projects', 0.05 * NAME_NEAR * R * 3), far('contact', 0.9 * NAME_NEAR * R * 3)], { project });
    expect(marks.map((m) => [m.id, m.aimed])).toEqual([['projects', true]]);
    expect(AIM_R).toBeGreaterThan(0.05);
  });

  it('name none on foot, and never aim at the place the ship is parked at', () => {
    expect(homeMarks([near('home')], { project, onFoot: true })).toEqual([]);
    expect(homeMarks([near('home')], { project, at: 'home' })[0].aimed).toBe(false);
  });
});

describe('the one prompt in flight at home: “E Fly to …”', () => {
  it('at the start offers Home, when Home is named (near)', () => {
    expect(flyOffer([{ id: 'home', aimed: false }], { at: null, tripped: false })).toBe('home');
    expect(flyOffer([], { at: null, tripped: false })).toBe(null);
  });
  it('offers the name aimed at, wherever you are', () => {
    expect(flyOffer([{ id: 'home', aimed: false }, { id: 'projects', aimed: true }], { at: null, tripped: true })).toBe('projects');
  });
  it('offers nothing once a trip has been made with nothing aimed, or parked', () => {
    expect(flyOffer([{ id: 'home', aimed: false }], { at: null, tripped: true })).toBe(null);
    expect(flyOffer([{ id: 'home', aimed: false }], { at: 'home', tripped: false })).toBe(null);
  });
});
