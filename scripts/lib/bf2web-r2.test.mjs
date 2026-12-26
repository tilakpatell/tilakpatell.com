import { describe, expect, it } from 'vitest';
import { DELETE_BATCH, TRANSPORT_TRIES, deleteBody, isTransport, open, publicPathOf, undeleted, verifiedAtEdge } from './bf2web-r2.mjs';

// (dummy keys: the fakes below never check a signature)
const env = { R2_ACCESS_KEY_ID: 'test-id', R2_SECRET_ACCESS_KEY: 'test-secret' };
const terminated = () => Object.assign(new TypeError('terminated'), { cause: Object.assign(new Error('other side closed'), { code: 'UND_ERR_SOCKET' }) });
const answer = (status, body = '', headers = {}) => new Response(status === 304 ? null : body, { status, headers: { etag: '"e1"', ...headers } });
// a response whose status came but whose body ends in transport, as undici's 'terminated' (r1075-b88a2bd5's adopt smoke)
const cut = () => ({ status: 200, ok: true, headers: new Headers({ etag: '"e1"' }), arrayBuffer: async () => { throw terminated(); }, text: async () => { throw terminated(); } });

describe('the R2 shim: a transport end is asked again on a fresh connection, an S3 status is not', () => {
  it('names transport ends and only them', () => {
    expect(isTransport(terminated())).toBe(true);
    for (const e of [Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' }), new Error('socket hang up')]) expect(isTransport(e)).toBe(true);
    for (const e of [new Error('get k: HTTP 503'), new Error('get k: HTTP 403'), new SyntaxError('Unexpected token')]) expect(isTransport(e)).toBe(false);
  });

  it('a read cut in its body is answered from a fresh connection, the whole body, and says so', async () => {
    const kept = [], fresh = [], logs = [];
    const r2 = open(env, { fetchImpl: async (url) => (kept.push(url), cut()), fresh: async (url) => (fresh.push(url), answer(200, '<svg/>')), log: (l) => logs.push(l) });
    const o = await r2.binding.get('web/svg/UI/SVG/Classes/Class_Vehicle_Speeder.svg');
    expect(new TextDecoder().decode(o.body)).toBe('<svg/>');
    expect(o.httpEtag).toBe('"e1"');
    expect([kept.length, fresh.length]).toEqual([1, 1]);
    expect(logs[0]).toMatch(/Class_Vehicle_Speeder\.svg: terminated on its connection; fresh connection, try 1 of 3: answered/);
  });

  it('an S3 status fails at once, as before: no fresh connection', async () => {
    const fresh = [];
    const r2 = open(env, { fetchImpl: async () => answer(503, 'slow down'), fresh: async (url) => (fresh.push(url), answer(200)) });
    const error = await r2.binding.get('web/x.svg').catch((e) => e);
    expect(error.message).toBe('get web/x.svg: HTTP 503');
    // (never marked transport: only a transport end may reach the smoke's edge check, an S3 status never)
    expect(error.transport).toBeFalsy();
    expect(fresh).toEqual([]);
  });

  it('a transport end on every try fails, marked as transport, after the fresh tries', async () => {
    let kept = 0, fresh = 0;
    const r2 = open(env, { fetchImpl: async () => (kept++, cut()), fresh: async () => (fresh++, cut()), log: () => {} });
    const error = await r2.binding.get('web/x.svg').catch((e) => e);
    expect(error.transport).toBe(true);
    expect(error.message).toMatch(/transport, 4 tries, 3 on fresh connections/);
    expect([kept, fresh]).toEqual([1, TRANSPORT_TRIES]);
  });

  it('a 304, a 404 and text() read as before', async () => {
    const r2 = open(env, { fetchImpl: async (url) => (String(url).endsWith('/gone') ? answer(404) : String(url).endsWith('/same') ? answer(304) : answer(200, '{"a":1}')) });
    expect(await r2.binding.get('gone')).toBeNull();
    expect(await r2.binding.get('same', { onlyIf: new Headers({ 'if-none-match': '"e1"' }) })).toEqual({ size: 0, httpEtag: '"e1"' });
    expect(await r2.json('doc')).toEqual({ a: 1 });
  });
});

describe("the smoke's last resort: the file at the build's public address, passed only with the stored ETag", () => {
  const config = { build: 'r1075-b88a2bd5', site: 'sites/r1075-b88a2bd5/', uiData: 'sites/r1075-b88a2bd5/ui-data/', export: 'web/' };
  const key = 'web/svg/UI/SVG/Classes/Class_Vehicle_Speeder.svg';
  it("maps a key to the build's public path by the config's own prefixes", () => {
    expect(publicPathOf(key, config)).toBe('/battlefront/engine/r1075-b88a2bd5/export/svg/UI/SVG/Classes/Class_Vehicle_Speeder.svg');
    expect(publicPathOf('sites/r1075-b88a2bd5/ui-data/screens.json', config)).toBe('/battlefront/engine/r1075-b88a2bd5/ui-data/screens.json');
    expect(publicPathOf('sites/r1075-b88a2bd5/runtime/world-play.mjs', config)).toBe('/battlefront/engine/r1075-b88a2bd5/runtime/world-play.mjs');
    expect(publicPathOf('elsewhere/x', config)).toBeNull();
  });
  it('passes a 200 with the stored ETag; a different ETag, a non-200 or no stored ETag do not', async () => {
    const edge = (status, etag) => async (url) => (expect(url).toBe('https://tilakpatell.com' + publicPathOf(key, config)), new Response(status === 200 ? '<svg/>' : 'no', { status, headers: { etag } }));
    const ok = await verifiedAtEdge(key, { config, build: config.build, etagOf: async () => '"d75e"', fetchEdge: edge(200, '"d75e"') });
    expect(new TextDecoder().decode(ok.body)).toBe('<svg/>');
    expect(ok.httpEtag).toBe('"d75e"');
    expect(await verifiedAtEdge(key, { config, build: config.build, etagOf: async () => '"d75e"', fetchEdge: edge(200, '"other"') })).toBeNull();
    expect(await verifiedAtEdge(key, { config, build: config.build, etagOf: async () => '"d75e"', fetchEdge: edge(503, '"d75e"') })).toBeNull();
    expect(await verifiedAtEdge(key, { config, build: config.build, etagOf: async () => null, fetchEdge: edge(200, '"d75e"') })).toBeNull();
  });
});

describe('deleting many keys', () => {
  const asked = [];
  const r2 = (answers) => { asked.length = 0; return open(env, { wait: async () => {}, fetchImpl: async (url, init) => { asked.push({ url: String(url), init }); return answers(asked.length); } }); };
  const keysIn = (body) => [...body.matchAll(/<Key>/g)].length;

  it('sends a thousand a request, signed, to the bucket’s delete address', async () => {
    const keys = Array.from({ length: DELETE_BATCH + 1 }, (_, i) => `sites/old/${i}`);
    expect(await r2(() => answer(200, '<DeleteResult/>')).removeAll(keys)).toEqual([]);
    expect(asked.map((a) => keysIn(a.init.body)).sort((a, b) => a - b)).toEqual([1, DELETE_BATCH]);
    for (const { url, init } of asked) {
      expect(url).toMatch(/\/bf2017-assets\?delete=$/);
      expect(init.method).toBe('POST');
      expect(init.headers['content-md5']).toMatch(/^[A-Za-z0-9+/]{22}==$/);
      expect(init.headers.authorization).toMatch(/^AWS4-HMAC-SHA256 /);
    }
  });

  it('keeps a key’s marks through the XML and names the ones the bucket kept', async () => {
    expect(deleteBody(["a&b<c>'\".x"])).toContain('<Key>a&#38;b&#60;c&#62;&#39;&#34;.x</Key>');
    expect(undeleted('<DeleteResult><Error><Key>a&amp;b&#39;c</Key><Code>InternalError</Code></Error></DeleteResult>')).toEqual(["a&b'c"]);
    expect(await r2(() => answer(200, '<DeleteResult><Error><Code>InternalError</Code><Key>k</Key></Error></DeleteResult>')).removeAll(['k', 'l'])).toEqual(['k']);
  });

  it('asks again after a 5xx, not after a refusal, and asks nothing for no keys', async () => {
    expect(await r2((n) => (n === 1 ? answer(503) : answer(200))).removeAll(['k'])).toEqual([]);
    expect(asked).toHaveLength(2);
    await expect(r2(() => answer(403)).removeAll(['k'])).rejects.toThrow('HTTP 403');
    expect(asked).toHaveLength(1);
    await r2(() => answer(200)).removeAll([]);
    expect(asked).toHaveLength(0);
  });
});
