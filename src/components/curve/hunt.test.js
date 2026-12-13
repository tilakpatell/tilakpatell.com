import { describe, expect, it } from 'vitest';
import { HUNT, createHunt, shownBy, slotOf } from './hunt';
import { placeById } from './places';

const home = placeById('gazorpazorp');
const NOSE = [0, 0, -1];
const near = (dz = 0) => ({ x: home.at[0], y: home.at[1] + home.r + 40, z: home.at[2] + dz, speed: 3 });
const far = { x: -2000, y: 0, z: 0, speed: 3 };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const run = (h, from, to, ship, opts = {}, dt = 1 / 30) => {
  const said = [];
  for (let t = from; t < to; t += dt) {
    const s = h.update(dt, t, typeof ship === 'function' ? ship(t) : ship, NOSE, { home, ...opts });
    if (s.said) said.push(s.said);
  }
  return said;
};

describe('the Gazorpians’ hunt', () => {
  it('never comes far from Gazorpazorp', () => {
    const h = createHunt();
    expect(run(h, 0, 60, far)).toEqual([]);
    expect(h.state.phase).toBe('idle');
  });

  it('comes out of a portal ahead of you near Gazorpazorp, and closes in round you: one ahead, one either side', () => {
    const h = createHunt();
    const said = run(h, 0, 0.05, near());
    expect(said).toEqual(['come']);
    expect(h.state.phase).toBe('come');
    expect(h.state.portal.at[2]).toBeLessThan(near().z - 20); // (ahead: the nose is -z)
    run(h, 0.05, 6, near());
    expect(h.state.phase).toBe('on');
    expect(h.state.ships).toHaveLength(HUNT.pack);
    h.state.ships.forEach((s, i) => expect(dist(s.at, slotOf(near(), NOSE, i, 6))).toBeLessThan(1.5));
    const [lead, a, b] = h.state.ships.map((s) => s.at);
    const me = near();
    expect(lead[2]).toBeLessThan(me.z - 3); // (the lead ahead)
    expect(Math.sign(a[0] - me.x)).toBe(-Math.sign(b[0] - me.x)); // (one either side)
    for (const s of [a, b]) expect(Math.abs(s[0] - me.x)).toBeGreaterThan(2.4); // (clear of the ship)
    for (const s of h.state.ships) expect(s.dir[2]).toBeLessThan(-0.6); // (flying your way)
  });

  it('never flies faster than its best', () => {
    const h = createHunt();
    run(h, 0, 4, near());
    let last = h.state.ships.map((s) => s.at);
    const dt = 1 / 30;
    for (let t = 4; t < 20; t += dt) {
      h.update(dt, t, near(-(t - 4) * 20), NOSE, { home }); // (you flying away at a boost)
      if (h.state.phase !== 'on') break;
      h.state.ships.forEach((s, i) => expect(dist(s.at, last[i])).toBeLessThanOrEqual(HUNT.top * dt + 1e-9));
      last = h.state.ships.map((s) => s.at);
    }
  });

  it('is lost by outflying it, and leaves through a portal ahead of it', () => {
    const h = createHunt();
    run(h, 0, 4, near());
    const said = run(h, 4, 20, (t) => near(-(t - 4) * 20));
    expect(said[0]).toBe('lost');
    expect(h.state.phase).toBe('idle');
  });

  it('gives up after HUNT.chase seconds, then rests before coming again', () => {
    const h = createHunt();
    const said = run(h, 0, HUNT.chase + 6, near());
    expect(said).toEqual(['come', 'gave']);
    expect(h.state.phase).toBe('idle');
    expect(run(h, HUNT.chase + 6, HUNT.chase + 6 + HUNT.rest - 10, near())).toEqual([]);
    expect(run(h, HUNT.chase + 6 + HUNT.rest - 10, HUNT.chase + 6 + HUNT.rest + 10, near())).toEqual(['come']);
  });

  it('is lost at once through a portal or landing', () => {
    const h = createHunt();
    run(h, 0, 5, near());
    const s = h.update(1 / 30, 5, near(), NOSE, { home, away: true });
    expect(s.said).toBe('lost');
    expect(s.ships).toEqual([]);
    expect(s.portal).toBeNull();
  });

  it('shows a hunter as it clears its portal', () => {
    const portal = { at: [0, 0, 0] };
    expect(shownBy({ at: [0, 0, 0] }, portal)).toBe(0);
    expect(shownBy({ at: [0, 0, 3] }, portal)).toBe(1);
    expect(shownBy({ at: [0, 0, 0] }, null)).toBe(1);
  });
});
