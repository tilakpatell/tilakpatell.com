import { describe, expect, it } from 'vitest';
import { addressesOf, asked, done } from './bake-asks.mjs';
import { ASKS } from '../cloudflare/bakeAsk.js';

const xml = (keys) => `<ListBucketResult>${keys.map((k) => `<Contents><Key>${k}</Key><Size>60</Size></Contents>`).join('')}<IsTruncated>false</IsTruncated></ListBucketResult>`;

describe('the desktop’s list of worlds asked for', () => {
  it('reads each asked address once, and nothing that is not one', () => {
    expect(addressesOf([{ key: ASKS + 'u1:mw:8:0' }, { key: ASKS + 'u1:mw:0:2' }, { key: ASKS + 'junk/../x' }, { key: ASKS + 'u1:mw:0:2' }])).toEqual(['u1:mw:0:2', 'u1:mw:8:0']);
  });

  it('lists the private bucket’s asks, and clears one by its address alone', async () => {
    const calls = [];
    const fetchImpl = async (url, init = {}) => { calls.push([init.method ?? 'GET', url]); return new Response(init.method === 'DELETE' ? null : xml([ASKS + 'u1:mw:0:2']), { status: init.method === 'DELETE' ? 204 : 200 }); };
    expect(await asked(fetchImpl)).toEqual(['u1:mw:0:2']);
    await done(fetchImpl, 'u1:mw:0:2');
    expect(calls[0][1]).toContain('/bf2017-assets?');
    expect(calls[0][1]).toContain('prefix=astra%2Fbake-asks%2F');
    expect(calls[1][0]).toBe('DELETE');
    expect(calls[1][1]).toMatch(/\/bf2017-assets\/astra\/bake-asks\/u1%3Amw%3A0%3A2$/);
    await expect(done(fetchImpl, '../all')).rejects.toThrow();
  });
});
