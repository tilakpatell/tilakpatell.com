import { describe, expect, it } from 'vitest';
import { GONE, MOVED, createCosmos } from './cosmos';
import { NOVA, SUPERNOVA } from './stars';

// suns.js through the cosmos it is part of. A system made by hand, as
// cosmos.test.js makes it: a G star of 200 at the middle, three worlds on the
// generator's law and a moon round the middle one.
const revs = (orbit) => Math.max(1, Math.round(4 * 64 * (1000 / orbit) ** 1.5)) / 64;
const planet = (id, orbit, radius, type = 'rock', moons = []) => ({ id, at: [orbit, 0, 0], centre: [0, 0, 0], revs: revs(orbit), radius, type, moonList: moons });
const moon = (id, orbit, radius) => ({ id, orbit, phase: 0, revs: revs(orbit), tilt: 0, radius, type: 'rocky' });
const make = () => {
  const inner = planet('S:0', 900, 20);
  const mid = planet('S:1', 1500, 40, 'rock', [moon('S:1:0', 160, 9)]);
  const giant = planet('S:2', 2400, 120, 'gas');
  return { id: 'S', at: [0, 0, 0], reach: 3000, seed: 1, star: { size: 200, class: 'G' }, planets: [inner, mid, giant] };
};
const NONE = { companions: () => [] };
const T = 0;
const len = (v) => Math.hypot(v[0], v[1], v[2]);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const run = (c, secs, t = T, step = 1 / 30) => {
  const out = [];
  for (let s = 0; s < secs; s += step) out.push(...(c.step(step, t + s), c.drain()));
  return out;
};

// The star blown by the beam: a G star of 200, so its nova
// boils away the inner world (900 out, inside 6 radii), breaks the middle one
// (1500, inside 11) and throws the giant (2400); a blue giant's supernova
// takes them all.
describe('the cosmos: a star blown', () => {
  const blow = (c, s) => {
    c.heatStar(s, T, 0.6);
    expect(c.drain()).toEqual([]);
    expect(c.sun(s.id)).toMatchObject({ mode: 'on' });
    c.heatStar(s, T, 0.5);
    return c.drain();
  };

  it('heats a star under the beam, cools it let be, and says nothing till it blows', () => {
    const c = createCosmos(NONE);
    const s = make();
    expect(c.star(s)).toBeNull();
    c.heatStar(s, T, 0.5);
    expect(c.star(s)).toMatchObject({ heat: 0.5, gone: false });
    run(c, 10);
    expect(c.star(s).heat).toBeLessThan(0.4);
    expect(c.drain().filter((e) => e.type !== 'loose')).toEqual([]);
  });

  it('blows at full heat: a nova said, the star gone, every world off the law at once', () => {
    const c = createCosmos(NONE);
    const s = make();
    const ev = blow(c, s);
    const nova = ev.find((e) => e.type === 'nova');
    expect(nova).toMatchObject({ id: s.id, r: 200, super: false, at: [0, 0, 0] });
    expect(c.star(s)).toMatchObject({ gone: true });
    // (its record listed, as often as a frame asks: novae.js walks the list for the blasts, then the remnants)
    const list = c.suns();
    expect([...list].map((o) => o.mode)).toEqual(['gone']);
    expect([...list].map((o) => o.mode)).toEqual(['gone']);
    for (const p of s.planets) expect(c.record(p.id).mode).toBe('loose');
    // (its moon rides its planet)
    expect(c.place(s.planets[1].moonList[0], s.planets[1], s, [0, 0, 0], T)).toBe(MOVED);
  });

  it('lets its worlds go on straight, with nothing to go round', () => {
    const c = createCosmos(NONE);
    const s = make();
    blow(c, s);
    run(c, 0.2);
    const r = c.record(s.planets[2].id);
    const v0 = [...r.vel];
    // (the blast's front hasn't reached the giant yet: nothing pulls it, so it keeps its way and speed)
    run(c, 0.5, T);
    expect(len(sub(r.vel, v0))).toBeLessThan(1e-9);
  });

  it('runs its blast out: the inner world boiled away, the middle one broken, the giant scorched and thrown', () => {
    const c = createCosmos(NONE);
    const s = make();
    blow(c, s);
    const giant = c.record(s.planets[2].id);
    const before = len(giant.vel);
    const ev = run(c, 5);
    expect(ev.find((e) => e.type === 'vapour' && e.id === s.planets[0].id)).toBeTruthy();
    expect(ev.find((e) => e.type === 'shatter' && e.id === s.planets[1].id)?.why).toBe('blast');
    expect(c.record(s.planets[0].id).mode).toBe('gone');
    expect(c.record(s.planets[1].id).mode).toBe('gone');
    // (the giant: past the shatter line, scorched on its star's side and thrown out)
    expect(giant.mode).toBe('loose');
    expect(ev.some((e) => e.type === 'impact' && e.on === s.planets[2].id && e.by === 'nova')).toBe(true);
    expect(giant.craters.length).toBe(1);
    const out = (giant.pos[0] * giant.vel[0] + giant.pos[1] * giant.vel[1] + giant.pos[2] * giant.vel[2]) / len(giant.pos);
    expect(out).toBeGreaterThan(before * 0.5);
    expect(giant.heat).toBeGreaterThan(0);
    // (in order: the front reaches the inner world first)
    const order = ev.filter((e) => ['vapour', 'shatter', 'impact'].includes(e.type)).map((e) => e.id ?? e.on);
    expect(order.indexOf(s.planets[0].id)).toBeLessThan(order.indexOf(s.planets[1].id));
    expect(order.indexOf(s.planets[1].id)).toBeLessThan(order.indexOf(s.planets[2].id));
    expect(NOVA.vapour * 200).toBeGreaterThan(900);
  });

  it('takes a blue giant’s whole system in a supernova', () => {
    const c = createCosmos(NONE);
    const s = make();
    s.star = { size: 200, class: 'O' };
    const ev = blow(c, s);
    expect(ev.find((e) => e.type === 'nova').super).toBe(true);
    run(c, 4);
    // (the giant at 12 radii is inside a supernova's shatter line of 16)
    expect(SUPERNOVA.shatter * 200).toBeGreaterThan(2400);
    for (const p of s.planets) expect(c.record(p.id).mode).toBe('gone');
  });

  it('swallows nothing more, and tears nothing by the tides, once its star is gone', () => {
    const c = createCosmos(NONE);
    const s = make();
    s.planets = [s.planets[2]];
    s.planets[0].at = [5000, 0, 0];
    blow(c, s);
    run(c, 6); // (the blast run out: the world, past its reach, untouched by it)
    const r = c.record(s.planets[0].id);
    r.pos = [100, 0, 0];
    r.vel = [-5, 0, 0];
    run(c, 1);
    expect(r.mode).not.toBe('gone');
  });

  it('keeps a star gone across a reload, and its system’s worlds no record names are gone with it', () => {
    const c = createCosmos(NONE);
    const s = make();
    blow(c, s);
    run(c, 1);
    const saved = JSON.parse(JSON.stringify(c.save(T + 1)));
    expect(saved.suns).toEqual([expect.objectContaining({ id: s.id, mode: 'gone', super: false })]);
    const again = createCosmos(NONE);
    again.load(saved);
    expect(again.star(s)).toMatchObject({ gone: true });
    const stray = { ...s.planets[0], id: 'S:9', moonList: [] };
    expect(again.place(stray, null, s, [0, 0, 0], T + 1)).toBe(GONE);
    expect(again.drain()).toEqual([]);
  });
});
