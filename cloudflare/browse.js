// The net centre's browser, for the sites that refuse a frame: the page is
// asked for here and sent back as one the window may show
// (src/components/dickansh/Browser.jsx). Kept small and shut on purpose:
//
// - only the site's own pages may ask (the browser's own Sec-Fetch headers,
//   which no other site's page can forge): it can't be linked to, opened in
//   a tab or framed from anywhere else, so it is no one's open proxy;
// - only https pages on a named host, asked for with GET, with no cookie
//   sent and none kept: nobody is signed in through it;
// - only pages (HTML) and pictures, a few megabytes at most;
// - what comes back is shut in a sandbox with no origin of its own (the
//   Content-Security-Policy below), so nothing in it can read this site's
//   storage; its own frame rules are dropped, a <base> points its pictures
//   and styles back at where they live, and a few lines tell the window of a
//   link pressed, so the next page is asked for here too.
//
//   PATH: where it answers
//   wanted(u) → the address asked for as a URL, or null where it may not be
//   allowed(request) → whether the site's own page is asking
//   dress(html, at) → the page as sent back
//   browse(request, fetcher?) → Promise<Response>

export const PATH = '/dk-browse';
const MOST = 4 * 1024 * 1024;
const SITE = /\.[a-z][a-z0-9-]+$/i;

export function wanted(u) {
  let url;
  try {
    url = new URL(String(u ?? ''));
  } catch {
    return null;
  }
  // (https on its usual port, and nobody's name before the host)
  if (url.origin !== `https://${url.hostname}` || /^https:\/\/[^/?#]*@/.test(url.href)) return null;
  // (a name, never a number: nothing on anyone's own network)
  if (!SITE.test(url.hostname) || /^(localhost|.*\.(local|internal|lan|home|corp))$/i.test(url.hostname)) return null;
  return url;
}

export function allowed(request) {
  const h = request.headers;
  return request.method === 'GET' && h.get('sec-fetch-site') === 'same-origin' && ['iframe', 'empty'].includes(h.get('sec-fetch-dest'));
}

// told to the window: a link pressed, a form sent, where the page is
const TELL = `<script>(function(){var say=function(h){try{parent.postMessage({dk:'go',href:String(h)},'*')}catch(e){}};
document.addEventListener('click',function(e){var a=e.target&&e.target.closest?e.target.closest('a[href]'):null;if(!a||e.defaultPrevented)return;var h=a.href;if(!/^https?:/i.test(h))return;if(a.hash&&h.split('#')[0]===document.baseURI.split('#')[0])return;e.preventDefault();say(h)},false);
document.addEventListener('submit',function(e){var f=e.target;if(!f||(f.method||'get').toLowerCase()!=='get')return;e.preventDefault();try{var u=new URL(f.action||document.baseURI,document.baseURI);u.search=new URLSearchParams(new FormData(f)).toString();say(u.href)}catch(x){}},true);
})();</script>`;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

export function dress(html, at) {
  const head = `<base href="${esc(at)}"><meta name="referrer" content="no-referrer">${TELL}`;
  // (its own word on framing and scripts, and its own base, give way to ours)
  const page = String(html)
    .replace(/<meta[^>]+http-equiv\s*=\s*["']?(content-security-policy|x-frame-options)[^>]*>/gi, '')
    .replace(/<base\b[^>]*>/gi, '');
  const m = /<head\b[^>]*>/i.exec(page);
  return m ? page.slice(0, m.index + m[0].length) + head + page.slice(m.index + m[0].length) : head + page;
}

const SHUT = {
  'content-security-policy': 'sandbox allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox',
  'cache-control': 'no-store',
  'referrer-policy': 'no-referrer',
  'x-robots-tag': 'noindex, nofollow',
  'x-content-type-options': 'nosniff',
};
const said = (status, words) => new Response(`<!doctype html><meta charset="utf-8"><body style="font:16px system-ui;padding:2rem;color:#222"><p>${esc(words)}</p>`, { status, headers: { ...SHUT, 'content-type': 'text/html; charset=utf-8' } });

export async function browse(request, fetcher = fetch) {
  if (!allowed(request)) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  const asked = new URL(request.url).searchParams;
  // (the window asks once whether this is here at all)
  if (asked.has('ping')) return new Response(null, { status: 204, headers: { 'x-dk-browse': '1', 'cache-control': 'no-store' } });
  const to = wanted(asked.get('u'));
  if (!to) return said(400, 'That is not an address this window can fetch.');
  let got;
  try {
    got = await fetcher(to.href, {
      redirect: 'follow',
      headers: { 'user-agent': request.headers.get('user-agent') ?? 'Mozilla/5.0', accept: 'text/html,application/xhtml+xml,image/*;q=0.8,*/*;q=0.5', 'accept-language': request.headers.get('accept-language') ?? 'en' },
    });
  } catch {
    return said(502, 'The page did not answer.');
  }
  const at = wanted(got.url || to.href);
  if (!at) return said(502, 'The page sent the window somewhere it may not go.');
  const type = (got.headers.get('content-type') ?? '').toLowerCase();
  const html = type.includes('text/html') || type.includes('application/xhtml');
  const picture = type.startsWith('image/');
  // (a page sent with no word on what it is, or as plain text, is known by how it begins)
  const unsaid = !type || type.startsWith('text/plain');
  if (!html && !picture && !unsaid) return said(415, 'That is a file, not a page: open it in a tab.');
  if (Number(got.headers.get('content-length')) > MOST) return said(413, 'That page is too big for this window: open it in a tab.');
  const bytes = await got.arrayBuffer();
  if (bytes.byteLength > MOST) return said(413, 'That page is too big for this window: open it in a tab.');
  if (picture) return new Response(bytes, { status: 200, headers: { ...SHUT, 'content-type': type } });
  if (unsaid && !/^\s*<(!doctype html|html)\b/i.test(new TextDecoder().decode(bytes.slice(0, 256)))) return said(415, 'That is a file, not a page: open it in a tab.');
  let text;
  try {
    text = new TextDecoder(/charset=([\w-]+)/.exec(type)?.[1] ?? 'utf-8').decode(bytes);
  } catch {
    text = new TextDecoder().decode(bytes);
  }
  return new Response(dress(text, at.href), { status: got.ok ? 200 : got.status, headers: { ...SHUT, 'content-type': 'text/html; charset=utf-8', 'x-dk-at': at.href } });
}
