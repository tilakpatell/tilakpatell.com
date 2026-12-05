// The pages that are pages: the classic site, and the two plain pages beside
// it (/worlds, /changes). Their type is set in rem and their column in
// --shell-w, so on a wide screen both take a step up (src/index.css) and by
// touch their small buttons are a thumb's 44px. The map and every world lay
// their HUDs out in sizes of their own and are left as they are, so the mark
// is by the address, not by what has mounted: html[data-pages], set by
// index.html's first script before anything paints (pages.test.js holds its
// copy of the list to this one) and kept by App.jsx as the address changes.
//
//   isPagesPath(pathname) → boolean (pure)
//   markPages(pathname, root) → sets or clears root.dataset.pages

export const PAGES = 'home|experience|projects|resume|contact|travel|terminal|worlds|changes';
const RE = new RegExp(`^/(${PAGES})(/|$)`);

export const isPagesPath = (pathname = '') => RE.test(pathname);

export function markPages(pathname, root = typeof document === 'undefined' ? null : document.documentElement) {
  if (!root) return;
  if (isPagesPath(pathname)) root.dataset.pages = '';
  else delete root.dataset.pages;
}
