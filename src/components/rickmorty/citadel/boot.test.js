import { describe, expect, it } from 'vitest';
import { POOL, loadCitadel } from './boot';

// a step that resolves when told to, and says when it started
const step = (log, name, value = name) => {
  let go;
  const p = new Promise((r) => (go = r));
  const fn = (...args) => {
    log.push(`${name} started${args.length ? ` with ${args.map(String).join(',')}` : ''}`);
    return p;
  };
  return { fn, go: () => go(value) };
};
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('the Citadel’s load', () => {
  it('fetches the rooms, the crowd and the saucer alongside the font wait, and paints the concourse only after it', async () => {
    const log = [];
    const [font, concourse, rooms, crowd, people, saucer] = ['font', 'concourse', 'rooms', 'crowd', 'people', 'saucer'].map((n) => step(log, n));
    const made = [];
    const all = loadCitadel({ font: font.fn, concourse: concourse.fn, rooms: rooms.fn, crowd: crowd.fn, people: people.fn, saucer: saucer.fn }, made);
    await tick();
    expect(log).toEqual(['font started', 'rooms started', 'crowd started', 'saucer started']);
    font.go();
    await tick();
    expect(log).toContain('concourse started');
    expect(log.some((l) => l.startsWith('people'))).toBe(false);
    rooms.go();
    await tick();
    expect(log).toContain('people started with rooms');
    for (const s of [concourse, crowd, people, saucer]) s.go();
    expect(await all).toEqual({ concourse: 'concourse', rooms: 'rooms', people: 'people', crowd: 'crowd', saucer: 'saucer' });
    expect(made).toEqual(['concourse', 'rooms', 'people', 'crowd', 'saucer']);
  });

  it('fails as a whole, once everything has finished, with what was made noted for undoing', async () => {
    const made = [];
    const boom = new Error('no crowd');
    const ok = (v) => () => Promise.resolve(v);
    await expect(loadCitadel({ font: ok(), concourse: ok('c'), rooms: ok('r'), crowd: () => Promise.reject(boom), people: ok('p'), saucer: ok('s') }, made)).rejects.toBe(boom);
    expect(made).toEqual(['c', 'r', 'p', 's']);
  });

  it('lends two lamps on mid, three on low and six on high', () => {
    expect(POOL).toEqual({ low: 3, mid: 2, high: 6 });
  });
});
