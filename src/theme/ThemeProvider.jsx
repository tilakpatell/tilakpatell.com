import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { DEFAULT_THEME, THEMES, routeCorners, routeTheme } from './themes';
import { CUSTOM_DEFAULT, CUSTOM_KEY, customTokens, isHex } from './custom';
import { handheld } from '../lib/handheld';
import { categoryAt, isFeedMove } from '../components/feed/feed';
import { sectionColour, wearColour } from './scrollTheme';
import { usePageActive } from '../lib/page';
import { MODE_KEY, modeChoice, resolveMode } from './mode';
import { loadThemeFonts } from './themeFonts';
import ErrorBoundary from '../components/ErrorBoundary';

const ThemeTransition = lazy(() => import('../components/ThemeTransition'));

// One active theme re-skins the whole site. It flows on its own — AWS by
// default, the company whose chapter is on screen on the Experience page, and
// each project's own theme on its page — unless the visitor pins a company
// from the dots in the nav. Light or dark mode is remembered; System (no
// pick kept) follows the device, as index.html does before the first paint.

const PIN_KEY = 'tp-theme-pin';
const SEEN_KEY = 'tp-themes-seen';

const session = {
  get(key) {
    try {
      return window.sessionStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      if (value == null) window.sessionStorage.removeItem(key);
      else window.sessionStorage.setItem(key, value);
    } catch {
      /* storage unavailable */
    }
  },
};

const ThemeContext = createContext(null);
// The setter lives in its own context so pages that drive the theme don't
// re-render every time it changes.
const ThemeSetterContext = createContext(() => {});

export function ThemeProvider({ children }) {
  const location = useLocation();
  const { pathname } = location;
  const navType = useNavigationType();
  const [scrollTheme, setScrollTheme] = useState(null);
  const [pinned, setPinned] = useState(() => {
    const saved = session.get(PIN_KEY);
    return saved && THEMES[saved] ? saved : null;
  });
  const [mode, setModeState] = useState(() => (document.documentElement.dataset.mode === 'dark' ? 'dark' : 'light'));
  const [modeChoiceNow, setModeChoice] = useState(() => {
    try {
      return modeChoice(window.localStorage.getItem(MODE_KEY));
    } catch {
      return 'system';
    }
  });
  const [seen, setSeen] = useState(() => {
    try {
      return new Set(JSON.parse(session.get(SEEN_KEY) || '[]'));
    } catch {
      return new Set();
    }
  });

  const active = pinned || scrollTheme || routeTheme(pathname) || DEFAULT_THEME;
  const byScroll = !pinned && Boolean(scrollTheme);

  // The colours seen this visit, the one on now among them: added as the
  // theme changes, during this render (React runs this function again before
  // any child renders), so a first sight of a colour is one render of the
  // tree, not a second one set off by an effect.
  if (!seen.has(active)) setSeen(new Set(seen).add(active));

  // A new page starts from its own theme until one of its sections takes over.
  // (Both this and the attribute below before the page is painted: after it,
  // a new page's first frame wore the last page's colours.)
  // A long flick through the feed can also change the address. Keep the
  // pending section across those page boundaries. A click clears it now.
  const phoneFeed = handheld() && Boolean(categoryAt(pathname));
  const colours = useRef(null);
  const follow = useCallback((id) => colours.current?.show(id), []);
  useLayoutEffect(() => {
    colours.current = sectionColour(setScrollTheme, phoneFeed);
    return () => colours.current.dispose();
  }, [phoneFeed]);
  const previous = useRef(pathname);
  useLayoutEffect(() => {
    if (pathname === previous.current) return;
    previous.current = pathname;
    if (isFeedMove(location, navType)) follow(null);
    else colours.current.reset();
  }, [follow, pathname, location, navType]);

  // A game's corners are its character's, whatever the colour (themes.js's
  // ROUTE_CORNERS), on before the page is painted as its colours are.
  useLayoutEffect(() => {
    const root = document.documentElement;
    const corners = routeCorners(pathname);
    if (corners) root.dataset.corners = corners;
    else delete root.dataset.corners;
  }, [pathname]);

  useEffect(() => {
    loadThemeFonts(active);
  }, [active]);

  // A phone never fades a colour (index.css's html[data-handheld]), so a
  // section's colour is one restyle with no guard to put on and take off.
  useLayoutEffect(() => {
    if (handheld()) document.documentElement.dataset.handheld = '';
  }, []);

  useLayoutEffect(() => wearColour(document.documentElement, active), [active]);
  // A colour the scroll reached changes colours, not type (index.css's
  // html[data-theme-scroll]); in the same commit as the colour, so the
  // two are one restyle.
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (byScroll) root.dataset.themeScroll = '';
    else delete root.dataset.themeScroll;
  }, [byScroll]);

  // (kept for the tab's visit; a new Set only when a colour is new to it)
  useEffect(() => session.set(SEEN_KEY, JSON.stringify([...seen])), [seen]);

  // The browser’s bar wears the page’s colour, read from <html> once the new
  // colours have landed (after the two switching frames above); the house
  // paper or night if a colour gives no --bg.
  useEffect(() => {
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => {
        const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
        document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg || (mode === 'dark' ? '#09090b' : '#fdfdfc'));
      });
    });
    return () => cancelAnimationFrame(raf);
  }, [active, mode]);

  // Until the visitor picks a mode, follow the system's light or dark setting.
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return undefined;
    const onChange = (e) => {
      try {
        if (window.localStorage.getItem(MODE_KEY)) return;
      } catch {
        /* storage unavailable */
      }
      const next = e.matches ? 'dark' : 'light';
      document.documentElement.dataset.mode = next;
      setModeState(next);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // A theme picked by hand gets its moment: a short scene, a line and a sound.
  const [switching, setSwitching] = useState(null);
  const pinnedRef = useRef(pinned);
  pinnedRef.current = pinned;
  const pin = useCallback((id) => {
    const next = id && THEMES[id] ? id : null;
    if (next && next !== pinnedRef.current) setSwitching({ id: next, key: Date.now() });
    setPinned(next);
    session.set(PIN_KEY, next);
  }, []);

  // Light, Dark or System (the settings panel's three; the nav's sun and
  // moon pick one of the first two). System forgets the pick, so the page
  // follows the device again, now and before the next first paint.
  const setMode = useCallback((choice) => {
    const kept = modeChoice(choice);
    try {
      if (kept === 'system') window.localStorage.removeItem(MODE_KEY);
      else window.localStorage.setItem(MODE_KEY, kept);
    } catch {
      /* storage unavailable */
    }
    const next = resolveMode(kept, Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches));
    document.documentElement.dataset.mode = next;
    setModeChoice(kept);
    setModeState(next);
  }, []);
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const toggleMode = useCallback(() => setMode(modeRef.current === 'dark' ? 'light' : 'dark'), [setMode]);

  // The visitor's own colour: kept across visits, applied as CSS variables.
  const [customColor, setCustomColorState] = useState(() => {
    try {
      const saved = window.localStorage.getItem(CUSTOM_KEY);
      return isHex(saved) ? saved : CUSTOM_DEFAULT;
    } catch {
      return CUSTOM_DEFAULT;
    }
  });
  useLayoutEffect(() => {
    const root = document.documentElement;
    Object.entries(customTokens(customColor)).forEach(([k, v]) => root.style.setProperty(k, v));
  }, [customColor]);
  const setCustomColor = useCallback(
    (hex) => {
      if (!isHex(hex)) return;
      setCustomColorState(hex);
      try {
        window.localStorage.setItem(CUSTOM_KEY, hex);
      } catch {
        /* storage unavailable */
      }
      pin('custom');
    },
    [pin],
  );

  const value = useMemo(
    () => ({ active, theme: THEMES[active], pinned, pin, setScrollTheme, seen, mode, modeChoice: modeChoiceNow, setMode, toggleMode, customColor, setCustomColor }),
    [active, pinned, pin, seen, mode, modeChoiceNow, setMode, toggleMode, customColor, setCustomColor],
  );
  return (
    <ThemeSetterContext.Provider value={follow}>
      <ThemeContext.Provider value={value}>
        {children}
        {switching && (
          <ErrorBoundary key={switching.key} fallback={null}>
            <Suspense fallback={null}>
              <ThemeTransition key={switching.key} id={switching.id} custom={customColor} onDone={() => setSwitching(null)} />
            </Suspense>
          </ErrorBoundary>
        )}
      </ThemeContext.Provider>
    </ThemeSetterContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useTheme = () => useContext(ThemeContext);

// Auto theming for a page: whichever [data-theme-section] crosses the middle of
// the screen sets the site's colours. Given the page's root, it watches only
// that page's sections; in the feed (components/feed), where several pages are
// mounted at once, only the page on the address watches.
// eslint-disable-next-line react-refresh/only-export-components
export function useSectionThemes(containerRef) {
  const setScrollTheme = useContext(ThemeSetterContext);
  const { pathname } = useLocation();
  const active = usePageActive();
  useEffect(() => {
    if (!active) return undefined;
    const root = containerRef?.current ?? document;
    const sections = [...root.querySelectorAll('[data-theme-section]')];
    if (!sections.length || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setScrollTheme(e.target.dataset.themeSection || null);
      },
      { rootMargin: '-50% 0px -50% 0px' },
    );
    sections.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [setScrollTheme, pathname, active, containerRef]);
}
