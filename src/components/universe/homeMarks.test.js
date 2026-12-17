import { describe, expect, it } from 'vitest';
import { AIM_R, EDGE, flyOffer, homeMarks, homePlaces } from './homeMarks';
import { UNIVERSES } from './universes';

// a camera looking down -z from the origin, 90° wide, square: x/-z and y/-z are the frame's coordinates
// (as three's project() has it: behind the camera the divide turns the point over)
const project = ([x, y, z]) => {
  const w = -z || 1e-6;
  return { x: x / w, y: y / w, behind: z >= 0 };
};
const P = (id, at) => ({ id, name: id[0].toUpperCase() + id.slice(1), at });

describe('the home system’s places for the screen (the arriving design, J3)', () => {
  it('are the six home stations, in the owner’s order, named as the site names them', () => {
    const six = homePlaces(UNIVERSES);
    expect(six.map((p) => p.id)).toEqual(['home', 'experience', 'projects', 'resume', 'contact', 'terminal']);
    expect(six.map((p) => p.name)).toEqual(['Home', 'Experience', 'Projects', 'Résumé', 'Contact', 'Terminal']);
  });

  it('says of each whether it is in the frame, and where', () => {
    const [m] = homeMarks([P('home', [0.2, -0.1, -10])], { project });
    expect(m).toMatchObject({ id: 'home', name: 'Home', inFrame: true, edge: null, docks: true, picked: false });
    expect(m.x).toBeCloseTo(0.02);
    expect(m.y).toBeCloseTo(-0.01);
  });

  it('puts one out of the frame at its edge, on its bearing', () => {
    const [right, left, up] = homeMarks([P('projects', [50, 0, -10]), P('contact', [-50, 1, -10]), P('resume', [0, 40, -10])], { project });
    expect(right).toMatchObject({ inFrame: false, edge: 'right' });
    expect(right.x).toBeCloseTo(EDGE);
    expect(right.bearing).toBeCloseTo(90);
    expect(left).toMatchObject({ inFrame: false, edge: 'left' });
    expect(left.x).toBeCloseTo(-EDGE);
    expect(left.bearing).toBeGreaterThan(260);
    expect(up).toMatchObject({ inFrame: false, edge: 'top' });
    expect(up.y).toBeCloseTo(EDGE);
    expect(up.bearing).toBeCloseTo(0);
  });

  it('puts one behind the camera at the edge it is nearest, never in the middle of the frame', () => {
    const [m] = homeMarks([P('terminal', [3, 0, 10])], { project });
    expect(m.inFrame).toBe(false);
    expect(m.edge).toBe('right');
  });

  it('marks the picked one and the one aimed at (the nearest the middle of the frame, inside AIM_R)', () => {
    const marks = homeMarks([P('home', [0.5, 0, -10]), P('experience', [0.1, 0, -10]), P('projects', [9, 0, -10])], { project, picked: 'projects' });
    expect(marks.find((m) => m.picked).id).toBe('projects');
    expect(marks.filter((m) => m.aimed).map((m) => m.id)).toEqual(['experience']);
    const none = homeMarks([P('home', [AIM_R * 20, 0, -10])], { project });
    expect(none[0].aimed).toBe(false);
  });

  it('never aims at the place the ship is parked at', () => {
    const marks = homeMarks([P('home', [0, 0, -10])], { project, at: 'home' });
    expect(marks[0].aimed).toBe(false);
  });
});

describe('the one prompt in flight at home: “E Fly to …”', () => {
  const marks = (aimed) => [{ id: 'home', aimed: aimed === 'home' }, { id: 'projects', aimed: aimed === 'projects' }];
  it('at the start offers Home', () => {
    expect(flyOffer(marks(null), { at: null, tripped: false })).toBe('home');
  });
  it('offers the name aimed at, wherever you are', () => {
    expect(flyOffer(marks('projects'), { at: null, tripped: true })).toBe('projects');
    expect(flyOffer(marks('projects'), { at: 'home', tripped: true })).toBe('projects');
  });
  it('offers nothing once a trip has been made with nothing aimed, or parked', () => {
    expect(flyOffer(marks(null), { at: null, tripped: true })).toBe(null);
    expect(flyOffer(marks(null), { at: 'home', tripped: false })).toBe(null);
  });
});
