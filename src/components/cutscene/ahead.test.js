import { describe, expect, it, vi } from 'vitest';
import script from './worlds/hogwarts/script';
import { createAhead, filmFiles } from './ahead';

function rig({ ask = false, small = false } = {}) {
  const order = [];
  const fetch = vi.fn(async (url, init) => {
    order.push(`${url} ${init.priority}`);
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(1) };
  });
  const pageAhead = vi.fn(async (to) => order.push(`page ${to}`));
  const ahead = createAhead({ scriptFor: async (to) => (to === '/hogwarts' ? script : null), pageAhead, fetch, ask: () => ask, small: () => small });
  return { ...ahead, order, fetch, pageAhead };
}

describe('what a world with a cutscene fetches ahead', () => {
  it('names a clip’s index, its film at the size played and its sky', () => {
    expect(filmFiles(script, 'dive-in', false)).toEqual(['/films/cutscenes/hogwarts/dive-in.json', '/films/cutscenes/hogwarts/dive-in.h264', '/films/cutscenes/hogwarts/dive-in-sky.webp']);
    expect(filmFiles(script, 'dive-in', true)[1]).toBe('/films/cutscenes/hogwarts/dive-in-sm.h264');
  });

  it('fetches the first clip alone when asked for it', async () => {
    const r = rig({ small: true });
    await r.fetchAhead('/hogwarts', { first: true });
    expect(r.pageAhead).not.toHaveBeenCalled();
    expect(r.order).toEqual(['/films/cutscenes/hogwarts/dive-in.json high', '/films/cutscenes/hogwarts/dive-in-sm.h264 high', '/films/cutscenes/hogwarts/dive-in-sky.webp high']);
  });

  it('fetches the page, then the clips in the order they play, the visit’s outro alone', async () => {
    const r = rig();
    await r.fetchAhead('/hogwarts', { first: false, firstVisit: true });
    expect(r.order[0]).toBe('page /hogwarts');
    const films = r.order.filter((l) => l.includes('.h264')).map((l) => l.split('/').pop().split('.')[0]);
    expect(films).toEqual(['dive-in', 'dive-towers', 'dive-water', 'dive-hold', 'dive-station']);
    expect(r.order.slice(1).every((l) => l.endsWith(' low'))).toBe(true);
  });

  it('fetches the lawn’s outro for a later visit', async () => {
    const r = rig();
    await r.fetchAhead('/hogwarts', { firstVisit: false });
    expect(r.order.some((l) => l.includes('dive-lawn.h264'))).toBe(true);
    expect(r.order.some((l) => l.includes('dive-station'))).toBe(false);
  });

  it('fetches nothing where the gate would ask', async () => {
    const r = rig({ ask: true });
    await r.fetchAhead('/hogwarts', { first: true });
    await r.fetchAhead('/hogwarts', { first: false });
    expect(r.fetch).not.toHaveBeenCalled();
    expect(r.pageAhead).not.toHaveBeenCalled();
  });

  it('fetches nothing for a place with no cutscene', async () => {
    const r = rig();
    await r.fetchAhead('/scranton', { first: false });
    expect(r.fetch).not.toHaveBeenCalled();
  });

  it('fetches each once', async () => {
    const r = rig();
    await r.fetchAhead('/hogwarts', { first: true });
    await r.fetchAhead('/hogwarts', { first: true });
    await r.fetchAhead('/hogwarts', { first: false, firstVisit: true });
    await r.fetchAhead('/hogwarts', { first: false, firstVisit: true });
    expect(r.pageAhead).toHaveBeenCalledTimes(1);
    const urls = r.fetch.mock.calls.map(([u]) => u);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it('asks again for a file that failed', async () => {
    const r = rig();
    r.fetch.mockImplementationOnce(async () => ({ ok: false, status: 503 }));
    await r.fetchAhead('/hogwarts', { first: true });
    await r.fetchAhead('/hogwarts', { first: true });
    expect(r.fetch.mock.calls.filter(([u]) => u.endsWith('dive-in.json'))).toHaveLength(2);
  });
});
