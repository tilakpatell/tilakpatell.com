import { describe, expect, it } from 'vitest';
import { PATH, allowed, browse, dress, wanted } from './browse';

const ask = (q, headers = { 'sec-fetch-site': 'same-origin', 'sec-fetch-dest': 'iframe' }, init = {}) => new Request(`https://tilakpatell.com${PATH}?${q}`, { headers, ...init });
const u = (href) => `u=${encodeURIComponent(href)}`;
const page = (body, headers = {}, url = 'https://example.org/a/') => {
  const r = new Response(body, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'x-frame-options': 'DENY', 'content-security-policy': "frame-ancestors 'none'", 'set-cookie': 'a=1', ...headers } });
  Object.defineProperty(r, 'url', { value: url });
  return r;
};

describe('who may ask', () => {
  it('is the site’s own page, in a frame or by fetch, and no one else', async () => {
    expect(allowed(ask(''))).toBe(true);
    expect(allowed(ask('', { 'sec-fetch-site': 'same-origin', 'sec-fetch-dest': 'empty' }))).toBe(true);
    for (const h of [{}, { 'sec-fetch-site': 'cross-site', 'sec-fetch-dest': 'iframe' }, { 'sec-fetch-site': 'same-origin', 'sec-fetch-dest': 'document' }, { 'sec-fetch-site': 'none', 'sec-fetch-dest': 'document' }]) {
      expect(allowed(ask('', h))).toBe(false);
      const res = await browse(ask(u('https://example.org/'), h), () => {
        throw new Error('asked for');
      });
      expect(res.status).toBe(404);
    }
    expect(allowed(ask('', undefined, { method: 'POST' }))).toBe(false);
  });

  it('says it is here when the window asks', async () => {
    const res = await browse(ask('ping=1', { 'sec-fetch-site': 'same-origin', 'sec-fetch-dest': 'empty' }));
    expect(res.status).toBe(204);
    expect(res.headers.get('x-dk-browse')).toBe('1');
  });
});

describe('where it may go', () => {
  it('is an https page on a named host, and nowhere else', () => {
    expect(wanted('https://www.reddit.com/r/tollywood/')?.hostname).toBe('www.reddit.com');
    for (const bad of ['http://example.org/', 'https://127.0.0.1/', 'https://localhost/', 'https://10.0.0.1/x', 'https://[::1]/', 'https://router.local/', 'https://a:b@example.org/', 'https://example.org:8443/', 'ftp://example.org/', 'javascript:alert(1)', '', null]) expect(wanted(bad), String(bad)).toBe(null);
  });

  it('asks for nothing it may not', async () => {
    let n = 0;
    const res = await browse(ask(u('https://192.168.1.1/')), () => (n += 1));
    expect(res.status).toBe(400);
    expect(n).toBe(0);
  });
});

describe('what comes back', () => {
  it('is the page, shut in a sandbox, without its frame rules or its cookies', async () => {
    let sent;
    const res = await browse(ask(u('https://example.org/a/'), { 'sec-fetch-site': 'same-origin', 'sec-fetch-dest': 'iframe', cookie: 'mine=1' }), (href, init) => {
      sent = { href, init };
      return page('<html><head><title>T</title></head><body><a href="b">b</a></body></html>');
    });
    expect(sent.href).toBe('https://example.org/a/');
    expect(JSON.stringify(sent.init.headers).toLowerCase()).not.toContain('cookie');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-security-policy')).toMatch(/^sandbox /);
    expect(res.headers.get('content-security-policy')).not.toContain('allow-same-origin');
    expect(res.headers.get('x-frame-options')).toBe(null);
    expect(res.headers.get('set-cookie')).toBe(null);
    const html = await res.text();
    expect(html).toContain('<head><base href="https://example.org/a/">');
    expect(html).toContain("postMessage({dk:'go'");
  });

  it('gives way to nothing in the page: its own base and its own word on framing go', () => {
    const out = dress('<head><base href="https://evil.example/"><meta http-equiv="Content-Security-Policy" content="script-src \'none\'"></head><p>x', 'https://example.org/"><script>');
    expect(out.match(/<base/g)).toHaveLength(1);
    expect(out).not.toContain('evil.example');
    expect(out).not.toMatch(/http-equiv/i);
    expect(out).toContain('<base href="https://example.org/&quot;>&lt;script>">');
    expect(dress('<p>no head', 'https://example.org/')).toMatch(/^<base /);
  });

  it('turns away a file, a page too big, and a page that leads off somewhere it may not go', async () => {
    expect((await browse(ask(u('https://example.org/x.zip')), () => page('PK', { 'content-type': 'application/zip' }))).status).toBe(415);
    expect((await browse(ask(u('https://example.org/')), () => page('x', { 'content-length': String(50 * 1024 * 1024) }))).status).toBe(413);
    expect((await browse(ask(u('https://example.org/')), () => page('x', {}, 'http://10.0.0.1/'))).status).toBe(502);
    expect(
      (
        await browse(ask(u('https://example.org/')), () => {
          throw new Error('down');
        })
      ).status,
    ).toBe(502);
    // (a page that doesn't say what it is: known by how it begins)
    const bare = (body) => browse(ask(u('https://example.org/')), () => page(body, { 'content-type': 'text/plain' }));
    expect((await bare('<!DOCTYPE html><p>x')).status).toBe(200);
    expect((await bare('just words')).status).toBe(415);
    const pic = await browse(ask(u('https://example.org/p.png')), () => page(new Uint8Array([1, 2, 3]), { 'content-type': 'image/png' }, 'https://example.org/p.png'));
    expect(pic.headers.get('content-type')).toBe('image/png');
  });
});
