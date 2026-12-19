// The pause menu's rules (PauseMenu.jsx draws it): what a key does while
// it's shut or open, and where a step along the tabs lands. Pure, tested.
// Escape on a shut menu is the page's: it backs out of what it has first (a
// tour, the autopilot, the scene's own view) and opens the menu after.
//
//   menuKey(e, { open, tab, typing, otherDialog, onTabs, keys }) → action | null
//     e: a keydown's { key, metaKey, ctrlKey, altKey }
//     keys: { [key]: tab id }, a world's keys that open it on a tab (the maps' I and O)
//     onTabs: the focus is on a tab (the arrows step along them; anywhere else a slider keeps them)
//     action: { do: 'close' } | { do: 'open', tab } | { do: 'tab', id } | { do: 'index', index } | { do: 'step', by }
//   stepTab(ids, id, by) → the id `by` along, round the ends
//   readTab(raw, ids) → raw if it's one of ids, else the first
// And the body's scroll, one box for every tab: where each was left is kept
// while the menu's open (a tab starts at its top, never where the last one
// was), and the body says whether there's more of it above and below.
//   scrollSpot(tab, view) → the key a tab's scroll is kept by (`view`: its own page, where it has pages)
//   scrollEdges({ top, height, view }) → { less, more }: more of it over the top edge, under the bottom one
//   createScrollMemory() → { read(spot) → px (0 for one not seen), save(spot, px), clear() }
// The way through (2026-12-17): Escape backs one level, as a controller's B
// does (an open question, then a page, then the menu itself), Backspace the
// same outside a field, Escape held HOLD seconds shuts it from any depth; the
// arrows on a page strip inside a tab turn its page; Tab goes round the
// controls Tab reaches (not the tabs not shown); the focus is kept for a visit.
//   menuKey(…, { level, onPages }): level 'question' | 'page' | null (the menu's own); onPages: the focus is on a page strip's tab
//     → also { do: 'back', from: level } | { do: 'page', by }
//   levelOf({ inOpenQuestion, hasBack }) → the level the focus is at (hasBack: a way back is marked, data-pad-back)
//   escHeld(downAt, now) → Escape held long enough to shut everything (seconds)
//   tabRing(items) → the controls Tab goes round (those with tabindex −1 left out)
//   createFocusMemory() → { keep(tab, view, index), find(tab, view) → index | null }

export function menuKey(e, { open = false, tab = null, typing = false, otherDialog = false, onTabs = false, onPages = false, level = null, keys = {} } = {}) {
  if (!e || e.metaKey || e.ctrlKey || e.altKey) return null;
  const k = typeof e.key === 'string' ? e.key : '';
  const back = () => (level ? { do: 'back', from: level } : { do: 'close' });
  if (k === 'Escape') return open ? back() : null;
  if (typing || otherDialog) return null;
  if (k === 'Backspace') return open ? back() : null;
  if (open && onPages && (k === 'ArrowRight' || k === 'ArrowLeft')) return { do: 'page', by: k === 'ArrowRight' ? 1 : -1 };
  const lower = k.toLowerCase();
  const to = keys[lower] ?? null;
  if (!open) return to ? { do: 'open', tab: to } : null;
  if (to) return to === tab ? { do: 'close' } : { do: 'tab', id: to };
  if (lower === 'q') return { do: 'step', by: -1 };
  if (lower === 't') return { do: 'step', by: 1 };
  if (/^[1-9]$/.test(k)) return { do: 'index', index: Number(k) - 1 };
  if (onTabs && (k === 'ArrowRight' || k === 'ArrowLeft')) return { do: 'step', by: k === 'ArrowRight' ? 1 : -1 };
  return null;
}

export function stepTab(ids, id, by) {
  const i = Math.max(0, ids.indexOf(id));
  return ids[(((i + by) % ids.length) + ids.length) % ids.length];
}

export const readTab = (raw, ids) => (ids.includes(raw) ? raw : ids[0]);

export const scrollSpot = (tab, view = null) => `${tab ?? ''}${view ? `:${view}` : ''}`;

const SLACK = 2; // px: a rounded height isn't more to read

export function scrollEdges({ top = 0, height = 0, view = 0 } = {}) {
  const t = Number.isFinite(top) ? top : 0;
  return { less: t > SLACK, more: t + view < height - SLACK };
}

export function createScrollMemory() {
  const tops = new Map();
  return {
    read: (spot) => tops.get(spot) ?? 0,
    save: (spot, px) => void tops.set(spot, Number.isFinite(px) && px > 0 ? px : 0),
    clear: () => tops.clear(),
  };
}

export const HOLD = 0.5; // s: Escape held this long shuts the menu from any depth

export const levelOf = ({ inOpenQuestion = false, hasBack = false } = {}) => (inOpenQuestion ? 'question' : hasBack ? 'page' : null);

export const escHeld = (downAt, now) => Number.isFinite(downAt) && now - downAt >= HOLD;

export const tabRing = (items) => items.filter((el) => el.getAttribute('tabindex') !== '-1');

export function createFocusMemory() {
  let kept = null;
  return {
    keep: (tab, view, index) => void (kept = index >= 0 ? { tab, view: view ?? null, index } : null),
    find: (tab, view) => (kept && kept.tab === tab && kept.view === (view ?? null) ? kept.index : null),
  };
}
