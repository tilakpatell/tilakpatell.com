// The fan themes' sheets, fetched as they're wanted (scripts/theme-sheets.mjs
// takes their rules out of the stylesheet every page waits on, at build, and
// writes their names into index.html as `window.__themeSheets`; with none,
// the development server, every rule is in the page's CSS and all of this
// does nothing).
//
//   loadThemeSheet(id) → Promise<boolean>   its sheet in the page (true at once for a theme with none)
//   themeSheetReady(id) → boolean
//   holdThemes(root)                        the gate (src/main.jsx, before the first render)
//   fetchUnlocked(themeIds)                 the unlocked fan themes' sheets, fetched ahead at idle
//
// The gate: html[data-theme] set to a fan theme whose sheet isn't in yet
// (ThemeProvider.jsx sets it, for a pin, a page's own theme or a section's)
// is put back to the colours on now, in the same task, before a paint, and
// set again once the sheet has come (or failed: the theme then wears the
// house's colours, as it would have with no sheet), so a theme is never
// seen half-dressed. The one a page opens in comes with the page itself:
// index.html writes its sheet as a blocking link before the first paint.

const files = () => (typeof window !== 'undefined' && window.__themeSheets) || null;
const loads = new Map();
const ready = new Set();

export const themeSheetReady = (id) => !files()?.[id] || ready.has(id);

export function loadThemeSheet(id) {
  const file = files()?.[id];
  if (!file || ready.has(id)) return Promise.resolve(true);
  if (loads.has(id)) return loads.get(id);
  const coming = new Promise((resolve) => {
    let link = document.querySelector(`link[data-theme-sheet="${id}"]`);
    if (link?.sheet) {
      ready.add(id);
      return resolve(true);
    }
    // (a blocking link from index.html that failed before JS ran stays in the DOM
    // with no sheet and will never fire load/error again: replace it so retry works)
    if (link && document.readyState !== 'loading') {
      link.remove();
      link = null;
    }
    if (!link) {
      link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = `/${file}`;
      link.dataset.themeSheet = id;
      document.head.append(link);
    }
    link.addEventListener(
      'load',
      () => {
        ready.add(id);
        resolve(true);
      },
      { once: true },
    );
    link.addEventListener(
      'error',
      () => {
        loads.delete(id); // (a dropped connection: asked again next time)
        link.remove();
        resolve(false);
      },
      { once: true },
    );
  });
  loads.set(id, coming);
  return coming;
}

export function holdThemes(root = document.documentElement) {
  if (!files() || typeof MutationObserver === 'undefined') return () => {};
  // the sheets written into the page before it was parsed are in
  for (const link of document.querySelectorAll('link[data-theme-sheet]')) if (link.sheet) ready.add(link.dataset.themeSheet);
  let shown = root.dataset.theme ?? null;
  let wanted = shown;
  let frame1 = 0;
  let frame2 = 0;
  const cancelFrames = () => {
    if (frame1) cancelAnimationFrame(frame1);
    if (frame2) cancelAnimationFrame(frame2);
    frame1 = 0;
    frame2 = 0;
  };
  const put = (id) => {
    shown = id;
    if (id == null) delete root.dataset.theme;
    else root.dataset.theme = id;
  };
  const watch = new MutationObserver(() => {
    const now = root.dataset.theme ?? null;
    if (now === shown) return; // (the gate's own, or no change)
    wanted = now;
    if (themeSheetReady(now)) {
      shown = now;
      return;
    }
    put(shown); // (the colours on now, till its sheet is in)
    loadThemeSheet(now).then(() => {
      if (wanted !== now) return;
      // one restyle, not every colour's transition (as ThemeProvider.jsx switches)
      cancelFrames();
      root.classList.add('theme-switching');
      put(now);
      frame1 = requestAnimationFrame(() => {
        frame1 = 0;
        frame2 = requestAnimationFrame(() => {
          frame2 = 0;
          root.classList.remove('theme-switching');
        });
      });
    });
  });
  watch.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  return () => {
    cancelFrames();
    watch.disconnect();
  };
}

export function fetchUnlocked(themeIds) {
  const want = themeIds.filter((id) => files()?.[id] && !ready.has(id) && !loads.has(id));
  if (!want.length) return () => {};
  const idle = window.requestIdleCallback || ((cb) => setTimeout(cb, 1500));
  const cancel = window.cancelIdleCallback || clearTimeout;
  const id = idle(() => want.forEach(loadThemeSheet));
  return () => cancel(id);
}
