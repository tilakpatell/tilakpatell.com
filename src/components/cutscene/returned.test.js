import { describe, expect, it } from 'vitest';
import { returned } from './returned';

// the addresses the host sees, in order, for one scene: what it says at each
const walk = (id, paths) => {
  let track = null;
  return paths.map((pathname) => {
    const r = returned(track, { id, pathname });
    track = r.track;
    return r.end;
  });
};

describe('a scene come back to where it started', () => {
  it('ends once the address is back on the map after leaving it: Back before the world is up', () => {
    expect(walk(1, ['/universe', '/middle-earth/shire', '/universe'])).toEqual([false, false, true]);
  });

  it('never ends while the address stays put, or only goes on into the world', () => {
    expect(walk(1, ['/universe', '/universe', '/universe'])).toEqual([false, false, false]);
    expect(walk(1, ['/universe', '/middle-earth/shire', '/middle-earth/shire'])).toEqual([false, false, false]);
  });

  it('starts again with each scene, on the page it is played from', () => {
    let track = null;
    track = returned(track, { id: 1, pathname: '/universe' }).track;
    track = returned(track, { id: 1, pathname: '/hogwarts' }).track;
    // (a second scene, played from the world's page: that is where it began)
    const r = returned(track, { id: 2, pathname: '/hogwarts' });
    expect(r.end).toBe(false);
    expect(r.track).toEqual({ id: 2, from: '/hogwarts', left: false });
  });

  it('knows the page it was played from, though the address had moved on before it was first seen', () => {
    let track = null;
    // (the scene and the world's address come in one render: the store says where it was played)
    let r = returned(track, { id: 3, from: '/universe', pathname: '/middle-earth/shire' });
    expect(r).toEqual({ track: { id: 3, from: '/universe', left: true }, end: false });
    track = r.track;
    r = returned(track, { id: 3, from: '/universe', pathname: '/universe' });
    expect(r.end).toBe(true);
  });

  it('keeps nothing with no scene playing', () => {
    expect(returned({ id: 1, from: '/universe', left: true }, { id: null, pathname: '/universe' })).toEqual({ track: null, end: false });
  });

  it('ends on a step back onto the page it was played from, though the world’s address was never seen', () => {
    // (the router's change to a lazy world is a transition: React's location stayed on the map throughout)
    let track = null;
    let r = returned(track, { id: 4, from: '/universe', pathname: '/universe' });
    expect(r.end).toBe(false);
    track = r.track;
    r = returned(track, { id: 4, from: '/universe', pathname: '/universe', popped: true });
    expect(r.end).toBe(true);
    // (a step that lands anywhere else is no return)
    expect(returned(track, { id: 4, from: '/universe', pathname: '/middle-earth/shire', popped: true }).end).toBe(false);
  });
});

