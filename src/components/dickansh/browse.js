// What the net centre's browser knows: how to read what was typed in its
// address bar, where it has been, and the few places on its first page.
// The window itself is ./Browser.jsx.

// (words that are no address are looked up here: of the big search pages,
// this one lets itself be shown inside another page)
export const SEARCH = 'https://www.bing.com/search?q=';

// the first page's shortcuts: each one a site that shows inside the window
export const PLACES = [
  { name: 'Search', about: 'The whole web', href: 'https://www.bing.com/' },
  { name: 'Wikipedia', about: 'Look anything up', href: 'https://en.wikipedia.org/wiki/Telugu_cinema' },
  { name: 'వికీపీడియా', about: 'Wikipedia in Telugu', href: 'https://te.wikipedia.org/', lang: 'te' },
  { name: 'Internet Archive', about: 'Old films, books and sites', href: 'https://archive.org/' },
];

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
