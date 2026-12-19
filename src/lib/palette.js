// Opens the command palette from anywhere (the nav button, the terminal).
export const openPalette = () => window.dispatchEvent(new Event('tp:palette'));

// Opens the guide (the ? button's panel) from anywhere: a page's own Controls
// button, or on a tab ({ tab: 'checklist' }: ⌘K's "Open the checklist"). A
// button's click isn't a tab: openGuide is handed straight to onClick.
export const guideDetail = (opts) => (opts && Object.getPrototypeOf(opts) === Object.prototype && typeof opts.tab === 'string' ? { tab: opts.tab } : null);
export const openGuide = (opts) => {
  const detail = guideDetail(opts);
  window.dispatchEvent(new CustomEvent('tp:guide', detail ? { detail } : undefined));
};
// …or shuts it if it's open: a world's own key for it, as ? does.
export const toggleGuide = () => window.dispatchEvent(new CustomEvent('tp:guide', { detail: { toggle: true } }));

// ⌘K on a Mac, Ctrl K elsewhere (either works anywhere): the palette's key,
// for its host (App.jsx) and the tour, which lets it through where a stop
// asks you to try it.
export const isPaletteKey = (e) => Boolean(e && (e.metaKey || e.ctrlKey) && !e.altKey && typeof e.key === 'string' && e.key.toLowerCase() === 'k');

export const shortcutLabel = () =>
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? '⌘K' : 'Ctrl K';

// Opens the settings panel (components/settings) from anywhere: the gear in
// the nav, ⌘K's "Settings", a world's own panel; or at one of its sections
// ({ at: 'device' }: the graphics note's "How", WorldGate.jsx). A section is
// read as the guide's tab is, so a click handed straight to onClick isn't one.
export const openSettings = (opts) => {
  const at = typeof opts?.at === 'string' ? opts.at : null;
  window.dispatchEvent(at ? new CustomEvent('tp:settings', { detail: { at } }) : new Event('tp:settings'));
};

// The shell offers the request to the active gameplay menu. dispatchEvent
// returns after its listeners finish, including a menu mounted after the shell.
export function settingsForDialog(detail) {
  const request = { at: typeof detail?.at === 'string' ? detail.at : null };
  const unclaimed = window.dispatchEvent(new CustomEvent('tp:menu-settings', { detail: request, cancelable: true }));
  return unclaimed ? request : null;
}

// Opens the party dialog (universe/online/PartyHost.jsx, always up inside
// OnlineProvider) from anywhere: the online corner's Party, a world's players
// chip, ⌘K's "Party", or on a tab ({ tab: 'quick' }: ⌘K's "Quick chat"). A
// tab is read as the guide's is, so a click handed straight to onClick isn't one.
export const openParty = (opts) => {
  const detail = guideDetail(opts);
  window.dispatchEvent(new CustomEvent('tp:party', detail ? { detail } : undefined));
};

// Command palette keyboard index stepping: wraps ArrowDown/ArrowUp and clamps PageUp/PageDown.
export const PALETTE_PAGE = 8;
export function nextPaletteIndex(active, length, key, pageSize = PALETTE_PAGE) {
  if (!length) return 0;
  if (key === 'ArrowDown') return (active + 1) % length;
  if (key === 'ArrowUp') return (active - 1 + length) % length;
  if (key === 'Home') return 0;
  if (key === 'End') return length - 1;
  if (key === 'PageDown') return Math.min(length - 1, active + pageSize);
  if (key === 'PageUp') return Math.max(0, active - pageSize);
  return null;
}
