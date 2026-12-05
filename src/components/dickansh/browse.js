// What the net centre's browser knows: how to read what was typed in its
// address bar, where it has been, and the few places on its first page.
// The window itself is ./Browser.jsx.

import { videoOf } from './watch';

// Words that are no address are looked up, and the window draws what was
// found itself: every big search page refuses to be shown inside another
// page, so the trail keeps the words under a name of its own.
export const SEARCH = 'find:';

// the first page's shortcuts: each one a site that shows inside the window
export const PLACES = [
  { name: 'Telugu cinema', about: 'Where to begin', href: 'https://en.wikipedia.org/wiki/Telugu_cinema' },
  { name: 'Wikipedia', about: 'Look anything up', href: 'https://en.wikipedia.org/wiki/Main_Page' },
  { name: 'వికీపీడియా', about: 'Wikipedia in Telugu', href: 'https://te.wikipedia.org/', lang: 'te' },
  { name: 'Internet Archive', about: 'Old films, books and sites', href: 'https://archive.org/' },
];

// Sites known to refuse a frame: the window says so and offers a tab,
// where it would otherwise show a blank page and no reason.
const REFUSE = ['google.com', 'bing.com', 'duckduckgo.com', 'youtube.com', 'youtu.be', 'reddit.com', 'justwatch.com', 'netflix.com', 'primevideo.com', 'hotstar.com', 'amazon.com', 'amazon.in', 'imdb.com', 'facebook.com', 'instagram.com', 'x.com', 'twitter.com', 'linkedin.com', 'github.com', 'whatsapp.com', 'spotify.com'];
// sites that frame as they are: shown straight, signed in and all
const DIRECT = ['wikipedia.org', 'wikimedia.org', 'wiktionary.org', 'archive.org'];
// the site's own fetcher, for the rest (cloudflare/browse.js: only this site's pages may ask it)
export const VIA = '/dk-browse';
export const viaOf = (href) => `${VIA}?u=${encodeURIComponent(href)}`;
const under = (host, site) => host === site || host.endsWith(`.${site}`);

// A page that refuses a frame can still be seen in the window two ways.
// Read: its words and links as they are now, fetched as text by a reader
// (r.jina.ai, which answers any page that asks) and drawn here; the trail
// keeps it under a name of its own. Archived: the Wayback Machine's last
// saved copy, which is a page of the archive's and frames like one.
export const READ = 'read:';
const READER = 'https://r.jina.ai/';
export const readOf = (href) => READ + href;
export const readerOf = (href) => READER + href;
export const archiveOf = (href) => `https://web.archive.org/web/2/${href}`;

// What the window does with a place on the trail: draws what a search
// found, plays a video in the player that lets itself be framed, draws a
// page's words, says a site refuses, or frames the page.
// (`via`: the site's own fetcher is there to ask, cloudflare/browse.js. With
// it, every page but the few known to frame as they are is asked for
// through it: 'via'. Without it, a known refuser is said to refuse.)
export function page(href, { via = false } = {}) {
  if (!href) return { kind: 'first' };
  if (href.startsWith(SEARCH)) return { kind: 'found', words: decodeURIComponent(href.slice(SEARCH.length)) };
  if (href.startsWith(READ)) return address(href.slice(READ.length))?.startsWith('https://') ? { kind: 'read', of: href.slice(READ.length) } : { kind: 'first' };
  const video = videoOf(href);
  if (video) return { kind: 'video', video };
  let host = '';
  try {
    host = new URL(href).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return { kind: 'first' };
  }
  if (via && !DIRECT.some((s) => under(host, s))) return { kind: 'via', host };
  return REFUSE.some((s) => under(host, s)) ? { kind: 'refused', host } : { kind: 'frame' };
}

// what the address bar reads on a place
export const shown = (href) => (href?.startsWith(SEARCH) ? decodeURIComponent(href.slice(SEARCH.length)) : href?.startsWith(READ) ? href.slice(READ.length) : (href ?? ''));

// Where the words are looked up: Wikipedia answers a page on any site.
export const lookUp = (words) => `https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&origin=*&srlimit=8&srsearch=${encodeURIComponent(words)}`;
// the same words on the whole web, for a tab of its own
export const WIDER = [
  { name: 'The whole web', href: (w) => `https://duckduckgo.com/?q=${encodeURIComponent(w)}` },
  { name: 'YouTube', href: (w) => `https://www.youtube.com/results?search_query=${encodeURIComponent(w)}` },
];

const plain = (html) =>
  String(html ?? '')
    .replace(/<[^>]*>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, '’')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();

// what the lookup sent back, as rows to draw; nothing when it is not that
export function found(json) {
  const rows = json?.query?.search;
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((r) => r && typeof r.title === 'string' && r.title)
    .map((r) => ({ title: r.title, about: plain(r.snippet), href: `https://en.wikipedia.org/wiki/${encodeURIComponent(r.title.replace(/ /g, '_'))}` }));
}

// How the machine's owner says a word, offered back under a search for it
// the way a search page offers a spelling.
const SAID = [
  [/\bcomb\b/i, 'Koomb'],
  [/\bquesadillas?\b/i, 'Quesadiya'],
  [/\bspinach\b/i, 'SpinNACH'],
  [/\bdeluxe\b/i, 'DelUX'],
  [/\bgalaxy\b/i, 'GaLAXy'],
  [/\bragnarok\b/i, 'RagnorAk'],
];
export function meant(words) {
  const w = String(words ?? '');
  const out = SAID.reduce((t, [re, as]) => t.replace(re, as), w);
  return out === w ? null : out;
}

// a name ending as a site's does: letters last, so a bare number or a
// machine on someone's own network is never taken for one
const SITE = /\.[a-z][a-z0-9-]+$/i;

// What was typed, as somewhere to go: an address as it is, a bare site
// name with https before it, anything else as a search. Only https ever
// comes out: the page around the window is https, and a browser shows
// nothing else inside it.
export function address(text) {
  const t = String(text ?? '').trim();
  if (!t) return null;
  const typed = /^https?:\/\//i.test(t) ? t.replace(/^http:/i, 'https:') : /^[^\s/?#]+\.\S+$/.test(t) ? `https://${t}` : null;
  if (typed) {
    try {
      const u = new URL(typed);
      if (u.protocol === 'https:' && SITE.test(u.hostname) && !u.username && !u.password) return u.href;
    } catch {
      // not an address after all: it is searched for, below
    }
  }
  return SEARCH + encodeURIComponent(t);
}

// Where the window has been. `at` is -1 on the first page, before any of it.
const KEEP = 40;
export const start = () => ({ list: [], at: -1 });
export const here = (trail) => trail.list[trail.at] ?? null;

export function go(trail, href) {
  if (!href || href === here(trail)) return trail;
  const list = [...trail.list.slice(0, trail.at + 1), href].slice(-KEEP);
  return { list, at: list.length - 1 };
}

// back (-1) or on (1), as far as there is anywhere to go
export function step(trail, by) {
  const at = trail.at + by;
  return at < -1 || at >= trail.list.length ? trail : { list: trail.list, at };
}

export const home = (trail) => ({ list: trail.list, at: -1 });

// What the reader sent back (a title line, then the page as markdown), as
// blocks to draw: headings and paragraphs, each a run of words and links.
// Pictures are left out; a link is kept only where it leads somewhere https.
const LINK = /!?\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
function parts(whole) {
  // (a picture inside a link first: what's left of the link is its words)
  const line = whole.replace(/!\[[^\]]*\]\([^)]*\)/g, '');
  const out = [];
  let at = 0;
  for (const m of line.matchAll(LINK)) {
    if (m.index > at) out.push({ t: line.slice(at, m.index) });
    at = m.index + m[0].length;
    if (m[0].startsWith('!')) continue;
    const href = /^https:\/\//i.test(m[2]) ? m[2] : null;
    if (m[1].trim()) out.push(href ? { t: m[1], href } : { t: m[1] });
  }
  if (at < line.length) out.push({ t: line.slice(at) });
  return out.map((p) => ({ ...p, t: p.t.replace(/[*_`]{1,3}/g, '') })).filter((p) => p.t.trim());
}
const MOST = 400; // blocks: a page's worth, and no more for the window to draw
export function reading(text) {
  const all = String(text ?? '');
  const title = /^Title:[ \t]*(\S.*)$/m.exec(all)?.[1].trim() ?? '';
  const body = all.includes('Markdown Content:') ? all.slice(all.indexOf('Markdown Content:') + 17) : all;
  const blocks = [];
  for (const raw of body.split(/\n+/)) {
    const line = raw.trim();
    if (!line || /^[-=*_]{3,}$/.test(line)) continue;
    const head = /^(#{1,6})\s+(.*)$/.exec(line);
    const item = /^(?:[-*+]|\d+\.)\s+(.*)$/.exec(line);
    const p = parts(head ? head[2] : item ? item[1] : line);
    if (p.length) blocks.push({ kind: head ? 'h' : item ? 'li' : 'p', parts: p });
    if (blocks.length >= MOST) break;
  }
  return { title, blocks };
}

// What this machine was last asked, on its first page: each a search to run again.
export const RECENT = [
  'is Kolkata a city',
  'did Kung Fu Panda copy RRR',
  'IMAX or Dolby or 4DX which screen to watch a film on',
  'why is a cinema ticket $20',
  'GTA 6 deluxe edition',
  'ROG Ally or PS5',
  'Kohl’s Black Friday opening time 4 am',
  'what are Box Tops',
  'milk first or cereal first',
  'best Capri-Sun flavour',
  'shooter games hold the trigger or tap',
  'Sampoornesh Babu heart transplant scene',
  'A Minecraft Movie reviews',
  'Deadpool & Wolverine cast interviews',
  'Dhurandhar showtimes 2 am',
  'never played Agar.io or Diep.io',
  'Tommy Hilfiger brand ambassador',
  'trackpad clicks by itself how to fix',
];
