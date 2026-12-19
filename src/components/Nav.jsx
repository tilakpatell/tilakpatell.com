import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, NavLink, useLocation, useNavigationType } from 'react-router-dom';
import { RiCloseLine, RiGithubFill, RiLinkedinBoxFill, RiMenuLine, RiMoonClearLine, RiSearchLine, RiSettings3Line, RiSunLine, RiTerminalBoxLine } from 'react-icons/ri';
import { openPalette, openSettings, shortcutLabel } from '../lib/palette';
import { jumpTo } from '../lib/anchors';
import { profile } from '../data/profile';
import { useTheme } from '../theme/ThemeProvider';
import { useFun } from '../fun/FunProvider';
import Wordmark from './Wordmark';
import { ThemeOptions, ThemePicker } from './theme';
import { DROPS, dropped, nextFit, refitFrom } from './navFit';
import { isFeedMove } from './feed/feed';
import ViewSwitch, { useView } from './ViewSwitch';
import { BIG_SCREEN_EVENT, handheld } from '../lib/handheld';

// The universe isn't one of them: the view switch next to the name goes
// there (and back), from wherever you are.
const LINKS = [
  { to: '/experience', label: 'Experience' },
  { to: '/projects', label: 'Projects' },
  { to: '/travel', label: 'Travel' },
  { to: '/contact', label: 'Contact' },
];

export default function Nav({ world = false }) {
  const location = useLocation();
  const navType = useNavigationType();
  const { pathname } = location;
  const [open, setOpen] = useState(false);
  // The hide on a scroll moves only the header, with no need to render
  // all its links again at the start of a flick.
  const header = useRef(null);
  const setHidden = useCallback((hide) => {
    const el = header.current;
    const value = String(hide && !open);
    if (el && el.dataset.hidden !== value) el.dataset.hidden = value;
  }, [open]);
  useLayoutEffect(() => {
    if (open) setHidden(false);
  }, [open, setHidden]);
  const bar = useRef(null);
  const menuButton = useRef(null);
  const { mode, toggleMode, active, pinned } = useTheme();
  const { script } = useFun();
  const { view, start, front } = useView();
  // the name goes to the front of the view you're in; in a world, of the
  // view its way out leads to; on a phone, always home (lib/view's frontOf, read by useView)


  // The bar never lets its contents spill past its ends (the Résumé button
  // used to stick out of the right end): while they're wider than the bar it
  // lets go of one more thing (navFit.js) and measures again, before the
  // browser paints. Whatever changes the room (the window's width, the fonts
  // arriving, a script mode, the view) starts it over from all. A new colour
  // changes little but its name's width, and a scroll passes through many: it
  // goes straight to the fit that held for that colour at this width, or else
  // measures again only if the bar's contents are a new width (refitFrom), so
  // a colour costs the bar one render, not one for each thing it lets go of.
  const [fit, setFit] = useState(0);
  const [round, setRound] = useState(0); // a new round measures again even when fit is already 0
  const fitNow = useRef(0);
  fitNow.current = fit;
  const held = useRef(new Map()); // `${bar width}:${colour}` → the fit that held
  const content = useRef(0); // the width of what is in the bar, as last measured
  const colour = useRef(active);
  colour.current = active;
  const contentWidth = () => [...(bar.current?.children ?? [])].reduce((w, c) => w + c.offsetWidth, 0);
  const refit = useCallback(() => {
    held.current.clear();
    setFit(0);
    setRound((r) => r + 1);
  }, []);
  const gone = (item) => dropped(fit, item);
  const collapsed = gone('links');
  // the menu, wherever something in the bar isn't: below lg the bar has no
  // room for Music, Terminal or the colours, and above it the bar may still
  // have let go of Terminal or Music to fit (on a tablet, before, Music and
  // the colours could only be found by searching)
  const menu = collapsed || gone('terminal') || gone('music');
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    const next = nextFit(fit, el.scrollWidth > el.clientWidth + 1);
    if (next !== fit) {
      setFit(next);
      return;
    }
    // settled: kept for this width and this name, and a menu left open with
    // its button gone (the links came back) closes
    content.current = contentWidth();
    held.current.set(`${el.clientWidth}:${colour.current}`, fit);
    if (open && menuButton.current && getComputedStyle(menuButton.current).display === 'none') setOpen(false);
  }, [fit, round, open]);
  useLayoutEffect(refit, [pinned, script, view, start, refit]);
  useLayoutEffect(() => {
    const el = bar.current;
    // Only the colour’s name changes width. Below lg the picker is hidden.
    if (!el || !window.matchMedia('(min-width: 1024px)').matches) return;
    const now = contentWidth();
    const from = refitFrom(fitNow.current, { before: content.current, now, held: held.current.get(`${el.clientWidth}:${active}`) });
    content.current = now;
    if (from === null) return;
    setFit(from);
    setRound((r) => r + 1);
  }, [active]);
  useEffect(() => {
    let frame = 0;
    // (a phone's bar sliding in and out changes the window's height only)
    let width = window.innerWidth;
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(refit);
    };
    const onResize = () => {
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      later();
    };
    window.addEventListener('resize', onResize);
    document.fonts?.addEventListener?.('loadingdone', later);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
      document.fonts?.removeEventListener?.('loadingdone', later);
    };
  }, [refit]);

  // (and shut by its links as they're pressed: the page they name may be the one you're on, its
  // address unchanged, or one still on its way, which kept the menu up over the page till it came)
  useEffect(() => setOpen(false), [pathname]);
  // (a phone's Universe in the menu opens the card that says it needs a
  // bigger screen: the menu makes way for it, components/handheld)
  useEffect(() => {
    const shut = () => setOpen(false);
    window.addEventListener(BIG_SCREEN_EVENT, shut);
    return () => window.removeEventListener(BIG_SCREEN_EVENT, shut);
  }, []);

  // Hide while reading (scrolling down); come back on scroll up, near the top,
  // when the pointer reaches for it, or when focus moves into it.
  useEffect(() => {
    let lastY = window.scrollY;
    let frame = 0;
    let near = false;
    const hide = setHidden;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      const dy = y - lastY;
      if (Math.abs(dy) > 6) {
        hide(y > 140 && dy > 0 && !near);
        lastY = y;
      }
      if (y < 140) hide(false);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const onMove = (e) => {
      const n = e.clientY < 90;
      if (n !== near) {
        near = n;
        if (n) hide(false);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pointermove', onMove);
    };
  }, [setHidden]);

  // a new page brings it back; the feed moving the address as you read does not
  useEffect(() => {
    if (!isFeedMove(location, navType)) setHidden(false);
  }, [location, navType, setHidden]);

  // The phone menu covers the page: Escape closes it, and the page under it
  // stays put. Focus goes into the menu, the page behind can't be reached
  // (inert: a keyboard or a screen reader stays in the menu and the bar),
  // and closing it puts focus back on the button that opened it.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    const html = document.documentElement;
    const overflow = html.style.overflow;
    html.style.overflow = 'hidden';
    html.dataset.menu = 'open';
    const button = menuButton.current;
    const behind = [document.getElementById('main'), ...document.querySelectorAll('footer')].filter((el) => el && !el.closest('#mobile-menu'));
    for (const el of behind) el.inert = true;
    const into = requestAnimationFrame(() => document.querySelector('#mobile-menu a, #mobile-menu button')?.focus({ preventScroll: true }));
    return () => {
      cancelAnimationFrame(into);
      document.removeEventListener('keydown', onKey);
      html.style.overflow = overflow;
      delete html.dataset.menu;
      for (const el of behind) el.inert = false;
      // (back to the button, unless something else has been picked: a link
      // that went to a new page puts focus on that page)
      const at = document.activeElement;
      if (!at || at === document.body || document.getElementById('mobile-menu')?.contains(at)) button?.focus({ preventScroll: true });
    };
  }, [open]);

  // (in a world: where the switch ends, for a world's own row along the top
  // to start clear of it, the Middle-earth chapters' bar: --world-switch-r)
  const worldSwitch = useRef(null);
  useLayoutEffect(() => {
    const el = worldSwitch.current;
    if (!world || !el) return undefined;
    const html = document.documentElement;
    const mark = () => html.style.setProperty('--world-switch-r', `${Math.ceil(el.getBoundingClientRect().right)}px`);
    mark();
    const seen = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(mark);
    seen?.observe(el);
    return () => {
      seen?.disconnect();
      html.style.removeProperty('--world-switch-r');
    };
  }, [world]);

  const linkClass = ({ isActive }) =>
    `nav-link whitespace-nowrap rounded-full px-2 py-1.5 text-ui font-medium transition-colors lg:px-3.5 ${isActive ? 'is-active' : ''}`;
  const iconBtn = 'nav-icon grid h-9 w-9 place-items-center rounded-full transition-colors';

  // In a world (App.jsx's html[data-world]) the bar is put away and the world
  // has the whole screen: what is left of it is the view switch, on the HUD's
  // glass in the corner as on the map (ViewSwitch's 'hud', extras.css). The
  // pages, the résumé and search are the world's Menu's (its Site tab) and
  // ⌘K's. It goes as you read down a world's page and comes back, as the bar does.
  if (world)
    return (
      <header ref={header} className="site-nav world-nav fixed inset-x-0 top-0 z-[var(--z-nav)]" onFocusCapture={() => setHidden(false)}>
        <a href="#main" className="skip-link" onClick={(e) => jumpTo(e, 'main', { focus: true })}>
          Skip to content
        </a>
        <div ref={worldSwitch} className="world-switch">
          <ViewSwitch size="hud" />
        </div>
      </header>
    );

  return (
    <header
      ref={header}
      className="site-nav fixed inset-x-0 top-0 z-[var(--z-nav)]"
      onFocusCapture={() => setHidden(false)}
    >
      <a href="#main" className="skip-link" onClick={(e) => jumpTo(e, 'main', { focus: true })}>
        Skip to content
      </a>
      <div className="nav-shell">
      {/* rounded as the colour is: a pill where its buttons are, square where they square (the UX audit, question 3) */}
      <nav
        ref={bar}
        className="nav-bar flex h-[var(--bar-h)] items-center justify-between gap-2 rounded-[max(var(--r-card),var(--r-btn))] pl-5 pr-2 md:pl-6 lg:gap-3"
        aria-label="Main"
        data-fit={fit ? DROPS.slice(0, fit).join(' ') : undefined}
      >
        <div className="flex min-w-0 flex-none items-center gap-2 lg:gap-3">
          <Link to={front} className="wordmark flex-none rounded-[var(--r-row)]" aria-label="Tilak Patel, home">
            <Wordmark />
          </Link>
          <ViewSwitch labels={gone('viewActive') ? 'none' : gone('viewLabel') ? 'active' : 'all'} arrow={!gone('viewBack')} />
        </div>

        {!collapsed && (
        <div className="hidden flex-none items-center gap-0.5 md:flex" data-tour="pages">
          {LINKS.map((l) => (
            <NavLink key={l.to} to={l.to} className={linkClass}>
              {l.label}
            </NavLink>
          ))}
          {!gone('music') && (
            <NavLink to="/music" className={({ isActive }) => `${linkClass({ isActive })} hidden lg:inline-block`}>
              Music
            </NavLink>
          )}
          {!gone('terminal') && (
            <NavLink to="/terminal" className={({ isActive }) => `${linkClass({ isActive })} hidden lg:inline-block`}>
              <span className="flex items-center gap-1.5">
                <RiTerminalBoxLine className="h-4 w-4" aria-hidden="true" />
                Terminal
              </span>
            </NavLink>
          )}
        </div>
        )}

        <div className="flex flex-none items-center gap-1">
          <button type="button" onClick={openPalette} className="nav-search hidden md:flex" data-tour="search" aria-label={`Search and shortcuts (${shortcutLabel()})`} data-tip={`Search and shortcuts (${shortcutLabel()})`}>
            <RiSearchLine className="h-[18px] w-[18px]" aria-hidden="true" />
            {!gone('kbd') && <kbd className="kbd hidden lg:inline-grid" data-size="sm">{shortcutLabel()}</kbd>}
          </button>
          <div className="hidden items-center gap-1 lg:flex">
            <ThemePicker nameless={gone('colorName')} />
            <button type="button" className={`${iconBtn} settings-gear`} onClick={openSettings} aria-label="Settings" data-tip="Settings">
              <RiSettings3Line className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
          </div>
          {!gone('social') && (
            <>
              <a href={profile.linkedin.url} target="_blank" rel="noopener noreferrer" className={`${iconBtn} hidden xl:grid`} aria-label="LinkedIn" data-tip="LinkedIn">
                <RiLinkedinBoxFill className="h-[18px] w-[18px]" aria-hidden="true" />
              </a>
              <a href={profile.github.url} target="_blank" rel="noopener noreferrer" className={`${iconBtn} hidden xl:grid`} aria-label="GitHub" data-tip="GitHub">
                <RiGithubFill className="h-[18px] w-[18px]" aria-hidden="true" />
              </a>
            </>
          )}
          <button type="button" className={iconBtn} onClick={toggleMode} aria-label={mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} data-tip={mode === 'dark' ? 'Light mode' : 'Dark mode'}>
            {mode === 'dark' ? <RiSunLine className="h-[18px] w-[18px]" aria-hidden="true" /> : <RiMoonClearLine className="h-[18px] w-[18px]" aria-hidden="true" />}
          </button>
          <Link to="/resume" className="btn btn-primary btn-sm ml-1 hidden flex-none sm:inline-flex">
            Résumé
          </Link>
          <button
            ref={menuButton}
            type="button"
            data-tour="menu"
            className={`${iconBtn} ${menu ? '' : 'lg:hidden'}`}
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <RiCloseLine className="h-5 w-5" aria-hidden="true" /> : <RiMenuLine className="h-5 w-5" aria-hidden="true" />}
          </button>
        </div>
      </nav>

      {open &&
        createPortal(
        <div id="mobile-menu" role="dialog" aria-modal="true" aria-label="Site menu" className={`mobile-menu ${menu ? '' : 'lg:hidden'}`}>
          <p className="eyebrow">{view === 'world' ? 'Back to the site' : 'View the site as'}</p>
          <ViewSwitch size="menu" className="mt-3" />
          {handheld() && <p className="mt-2 text-sm text-muted">The universe opens on a laptop, a desktop or an iPad.</p>}
          <ul className="mt-5 divide-y divide-[var(--border)]">
            {/* (the music room is a world: not on a phone, components/handheld) */}
            {[{ to: '/home', label: 'Home' }, ...LINKS, ...(handheld() ? [] : [{ to: '/music', label: 'Music' }]), { to: '/terminal', label: 'Terminal' }].map((l) => (
              <li key={l.to}>
                <NavLink to={l.to} end onClick={() => setOpen(false)} className={({ isActive }) => `stretch-semi flex items-center justify-between py-4 text-lg font-semibold ${isActive ? 'text-ink' : 'text-body'}`}>
                  {l.label}
                  <span aria-hidden="true" className="text-accent">
                    →
                  </span>
                </NavLink>
              </li>
            ))}
          </ul>
          <div className="mt-7">
            <p className="eyebrow">Site colours</p>
            <p className="mt-1 text-sm text-muted">From companies I’ve worked at. Auto follows the page you’re on.</p>
            <div className="mt-3">
              <ThemeOptions compact onPick={() => setOpen(false)} />
            </div>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/resume" className="btn btn-primary" onClick={() => setOpen(false)}>
              Résumé
            </Link>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setOpen(false);
                openPalette();
              }}
            >
              <RiSearchLine className="h-4 w-4" aria-hidden="true" /> Search
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setOpen(false);
                openSettings();
              }}
            >
              <RiSettings3Line className="h-4 w-4" aria-hidden="true" /> Settings
            </button>
            <a href={profile.linkedin.url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost w-11 px-0" aria-label="LinkedIn">
              <RiLinkedinBoxFill className="h-5 w-5" aria-hidden="true" />
            </a>
            <a href={profile.github.url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost w-11 px-0" aria-label="GitHub">
              <RiGithubFill className="h-5 w-5" aria-hidden="true" />
            </a>
          </div>
        </div>,
          document.body,
        )}
      </div>
    </header>
  );
}
