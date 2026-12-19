import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// A page stood in for: html with its dataset, the links in its head, and a
// MutationObserver that reports a change to data-theme as the browser does,
// after the task that made it (a microtask), before any paint.
function page({ theme = null, written = [], dead = [], readyState = 'complete' } = {}) {
  const links = [];
  const head = { append: (l) => links.push(l) };
  const link = (attrs) => {
    const on = {};
    const l = { ...attrs, dataset: { ...(attrs.dataset ?? {}) }, sheet: attrs.sheet ?? null, addEventListener: (t, f) => (on[t] = f), remove: () => links.splice(links.indexOf(l), 1), fire: (t) => on[t]?.() };
    return l;
  };
  for (const id of written) links.push(link({ dataset: { themeSheet: id }, sheet: {} }));
  for (const id of dead) links.push(link({ dataset: { themeSheet: id }, sheet: null }));
  const observers = [];
  const dataset = {};
  const root = { dataset: new Proxy(dataset, { set: (o, k, v) => ((o[k] = v), observers.forEach((f) => queueMicrotask(f)), true), deleteProperty: (o, k) => (delete o[k], observers.forEach((f) => queueMicrotask(f)), true) }), classList: { add() {}, remove() {} } };
  if (theme) dataset.theme = theme;
  vi.stubGlobal('window', { __themeSheets: { jedi: 'assets/theme-jedi-1.css', sith: 'assets/theme-sith-2.css' } });
  vi.stubGlobal('requestAnimationFrame', (f) => f());
  vi.stubGlobal('MutationObserver', class { constructor(f) { this.f = f; } observe() { observers.push(this.f); } disconnect() {} });
  vi.stubGlobal('document', { readyState, head, documentElement: root, createElement: () => link({}), querySelector: (q) => links.find((l) => q.includes(`"${l.dataset.themeSheet}"`)) ?? null, querySelectorAll: () => links.filter((l) => l.dataset.themeSheet) });
  return { root, links };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('a fan theme’s sheet', () => {
  let mod;
  beforeEach(async () => {
    vi.resetModules();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('holds the colours on now till the sheet has come, then wears the theme', async () => {
    const { root, links } = page({ theme: 'aws' });
    mod = await import('./themeSheets');
    mod.holdThemes(root);
    root.dataset.theme = 'jedi';
    await tick();
    expect(root.dataset.theme).toBe('aws');
    expect(links.map((l) => l.href)).toEqual(['/assets/theme-jedi-1.css']);
    links[0].fire('load');
    await tick();
    expect(root.dataset.theme).toBe('jedi');
    expect(mod.themeSheetReady('jedi')).toBe(true);
  });

  it('lets a theme with no sheet of its own, or one already in, on at once', async () => {
    const { root } = page({ theme: 'aws', written: ['sith'] });
    mod = await import('./themeSheets');
    mod.holdThemes(root);
    root.dataset.theme = 'bose';
    await tick();
    expect(root.dataset.theme).toBe('bose');
    root.dataset.theme = 'sith';
    await tick();
    expect(root.dataset.theme).toBe('sith');
  });

  it('wears the latest theme asked for, not one whose sheet came late', async () => {
    const { root, links } = page({ theme: 'aws' });
    mod = await import('./themeSheets');
    mod.holdThemes(root);
    root.dataset.theme = 'jedi';
    await tick();
    root.dataset.theme = 'rtx';
    await tick();
    expect(root.dataset.theme).toBe('rtx');
    links[0].fire('load');
    await tick();
    expect(root.dataset.theme).toBe('rtx');
  });

  it('wears the theme anyway if its sheet won’t come, and asks again next time', async () => {
    const { root, links } = page({ theme: 'aws' });
    mod = await import('./themeSheets');
    mod.holdThemes(root);
    root.dataset.theme = 'jedi';
    await tick();
    links[0].fire('error');
    await tick();
    expect(root.dataset.theme).toBe('jedi');
    expect(mod.themeSheetReady('jedi')).toBe(false);
    expect(links).toEqual([]);
  });

  it('replaces a pre-inserted link whose sheet never arrived once the document has loaded', async () => {
    const { root, links } = page({ theme: 'aws', dead: ['jedi'], readyState: 'complete' });
    mod = await import('./themeSheets');
    mod.holdThemes(root);
    root.dataset.theme = 'jedi';
    await tick();
    expect(links).toHaveLength(1);
    expect(links[0].href).toBe('/assets/theme-jedi-1.css');
    links[0].fire('load');
    await tick();
    expect(root.dataset.theme).toBe('jedi');
    expect(mod.themeSheetReady('jedi')).toBe(true);
  });
});
