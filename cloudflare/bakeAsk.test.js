import { describe, expect, it } from 'vitest';
import { askBake, ASKS, isAddress } from './bakeAsk.js';
import worker from './worker.js';

// A bucket that holds what it is given, and counts its writes.
function bucket() {
  const held = new Map();
  return {
    held, writes: 0,
    async head(key) { return held.has(key) ? { key } : null; },
    async put(key, body) { this.writes++; held.set(key, String(body)); },
  };
}
const ask = (body, headers = { 'sec-fetch-site': 'same-origin', 'content-type': 'application/json' }, method = 'POST') =>
  new Request('https://tilakpatell.com/bake/ask', { method, headers, body: method === 'POST' ? body : undefined });

describe('/bake/ask: which worlds people visit, for the desktop to bake in full', () => {
  it('records a world asked for from the site’s own page, once', async () => {
    const PLAY = bucket();
    const first = await askBake(ask(JSON.stringify({ address: 'u1:mw:0:2' })), { PLAY });
    expect(first.status).toBe(202);
    expect([...PLAY.held.keys()]).toEqual([ASKS + 'u1:mw:0:2']);
    const again = await askBake(ask(JSON.stringify({ address: 'u1:mw:0:2' })), { PLAY });
    expect(again.status).toBe(204);
    expect(PLAY.writes).toBe(1);
  });

  it('takes a world’s address and nothing else', () => {
    for (const a of ['u1:mw:0:2', 'u1:mw:4772:4:0', 'u1:mw:2049:3']) expect(isAddress(a)).toBe(true);
    for (const a of ['', 'u1:mw', 'u1:mw:0:2/../x', '../../etc', 'u1:mw:0:2 ', 'x'.repeat(80), 'u1:mw:-1:2']) expect(isAddress(a)).toBe(false);
  });

  it('refuses another site, another method, a body too long or not an address, and writes nothing', async () => {
    const PLAY = bucket();
    const cases = [
      ask(JSON.stringify({ address: 'u1:mw:0:2' }), { 'sec-fetch-site': 'cross-site', 'content-type': 'application/json' }),
      ask(JSON.stringify({ address: 'u1:mw:0:2' }), { 'content-type': 'application/json' }),
      ask(null, { 'sec-fetch-site': 'same-origin' }, 'GET'),
      ask(JSON.stringify({ address: 'u1:mw:0:2', pad: 'x'.repeat(400) })),
      ask(JSON.stringify({ address: '../secret' })),
      ask('not json'),
    ];
    const codes = [];
    for (const r of cases) codes.push((await askBake(r, { PLAY })).status);
    expect(codes).toEqual([403, 403, 405, 413, 400, 400]);
    expect(PLAY.writes).toBe(0);
  });

  it('is reached through the Worker at its path, and nowhere else', async () => {
    const PLAY = bucket();
    const env = { PLAY, ASSETS: { fetch: async () => new Response('file', { status: 200 }) } };
    const res = await worker.fetch(ask(JSON.stringify({ address: 'u1:mw:8:0' })), env, { waitUntil() {} });
    expect(res.status).toBe(202);
    expect(PLAY.held.has(ASKS + 'u1:mw:8:0')).toBe(true);
  });
});
