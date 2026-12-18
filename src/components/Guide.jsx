import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { IconGuide } from './icons';
import ErrorBoundary from './ErrorBoundary';
import { SheetSkeleton } from './LoadingSkeleton';
import { guideMeta } from './guide/routes';
import { covered } from '../lib/useDialog';

// A guide to the site, and to whatever the page you're on lets you play. The
// "?" button in the corner (or the ? key, or a page's own Controls button,
// by 'tp:guide') opens it. The panel and everything it says load the first
// time it opens (or the button is pointed at). A world's own first hint ends
// by pointing at it (guide/GuideCue.jsx).
const loadPanel = () => import('./GuidePanel');
const warmPanel = () => {
  loadPanel().catch(() => {});
};
const GuidePanel = lazy(loadPanel);

function Shut({ onClose }) {
  useEffect(() => onClose(), [onClose]);
  return null;
}

const typing = (t) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

export default function Guide() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState(null); // the tab it was asked to open on, if any
  const button = useRef(null);
  const meta = guideMeta(pathname);

  // focus goes back to whatever opened the guide (a panel's own "?" where the
  // corner button is hidden), else to the corner button if it's showing
  const returnTo = useRef(null);
  const refocus = useCallback(() => {
    const shown = (el) => el?.isConnected && el.getClientRects().length > 0;
    const to = shown(returnTo.current) ? returnTo.current : shown(button.current) ? button.current : null;
    to?.focus({ preventScroll: true });
  }, []);
  const refocusRef = useRef(refocus);
  useEffect(() => {
    refocusRef.current = refocus;
  }, [refocus]);
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
    if (!open) return;
    const at = document.activeElement;
    returnTo.current = at instanceof HTMLElement && at !== document.body && !at.closest('#guide-panel') ? at : null;
  }, [open]);
  const close = useCallback(() => {
    setOpen(false);
    refocus();
  }, [refocus]);

  useEffect(() => {
    const onKey = (e) => {
      // (the tour, running, has the keys: components/tour; but a stop that
      // says "press ?" lets it through, and ends itself as it does)
      const touring = document.documentElement.dataset.touring;
      if (typing(e.target) || (touring != null && touring !== 'release')) return;
      // (a modal dialog or the phone menu up: ? opens nothing over it, and
      // Escape is the dialog's, the topmost: lib/useDialog)
      if (covered()) return;
      if (e.key === '?') {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === 'Escape' && openRef.current) {
        // the guide's Escape: not the page's too (the map would back out)
        e.preventDefault();
        e.stopImmediatePropagation();
        setOpen(false);
        refocusRef.current();
      }
    };
    const onOpen = (e) => {
      if (e.detail?.toggle) return setOpen((o) => !o);
      setTab(e.detail?.tab ?? null);
      setOpen(true);
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('tp:guide', onOpen);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('tp:guide', onOpen);
    };
  }, []);
  useEffect(() => setOpen(false), [pathname]);
  // (asked for a tab once; the next opening is on this page's)
  useEffect(() => {
    if (!open) setTab(null);
  }, [open]);

  // On a phone the button tucks away while you scroll down the page (so it
  // never sits over a game's controls) and comes back when you scroll up.
  // (once a frame at most, and only when it changes)
  const [tucked, setTucked] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    let now = false;
    let frame = 0;
    const set = (v) => {
      if (v === now) return;
      now = v;
      setTucked(v);
    };
    const check = () => {
      frame = 0;
      const y = window.scrollY;
      if (y < 160) set(false);
      else if (y > last + 8) set(true);
      else if (y < last - 8) set(false);
      if (Math.abs(y - last) > 8) last = y;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  return (
    <>
      <button
        ref={button}
        type="button"
        className="guide-btn"
        data-tour="guide"
        data-tucked={(tucked && !open) || undefined}
        onClick={() => setOpen((o) => !o)}
        onPointerEnter={warmPanel}
        onFocus={warmPanel}
        aria-expanded={open}
        aria-controls={open ? 'guide-panel' : undefined}
        aria-keyshortcuts="?"
        aria-label={meta ? `Guide: controls and tips for ${meta.title}` : 'Guide: how this site works'}
        data-tip="Guide (?)"
        data-tip-side="left"
      >
        <IconGuide className="h-5 w-5" aria-hidden="true" />
      </button>
      {open && (
        <ErrorBoundary fallback={<Shut onClose={close} />}>
          <Suspense fallback={<SheetSkeleton kind="guide" label="Loading guide" />}>
            <GuidePanel key={tab ?? 'page'} pathname={pathname} initialTab={tab} close={close} onLeave={() => setOpen(false)} />
          </Suspense>
        </ErrorBoundary>
      )}
    </>
  );
}
