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
const under = (host, site) => host === site || host.endsWith(`.${site}`);

// What the window does with a place on the trail: draws what a search
// found, plays a video in the player that lets itself be framed, says a
// site refuses, or frames the page.
export function page(href) {
  if (!href) return { kind: 'first' };
  if (href.startsWith(SEARCH)) return { kind: 'found', words: decodeURIComponent(href.slice(SEARCH.length)) };
  const video = videoOf(href);
  if (video) return { kind: 'video', video };
  let host = '';
  try {
    host = new URL(href).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return { kind: 'first' };
  }
  return REFUSE.some((s) => under(host, s)) ? { kind: 'refused', host } : { kind: 'frame' };
}

// what the address bar reads on a place
export const shown = (href) => (href?.startsWith(SEARCH) ? decodeURIComponent(href.slice(SEARCH.length)) : (href ?? ''));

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
