import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { BIG_SCREEN_EVENT, handheld } from '../../lib/handheld';
import { local } from '../../lib/hooks';
import { INTRO_EVENT } from '../../lib/visit';
import { bigScreenOnly, placeName, routeOf, stayAt } from './rules';

// The site on a phone (lib/handheld): the classic pages, and nothing of the
// universe (the owner's word, 2026-12-04: the worlds are too big for one).
// Around the routes, it keeps a phone off the universe map and the worlds:
//
//   - a link to one, tapped anywhere, goes nowhere and says why instead
//     (BigScreen.jsx: the place needs a laptop, a desktop or an iPad);
//   - an address of one (shared, typed, or a jump from ⌘K) is swapped for
//     the page the visitor was on, or that place's classic page, and says
//     why too;
//   - the front door (/) opens on the home page, and says so once on this
//     device; the view switch's Universe (ViewSwitch.jsx), the tour's
//     player's chapters and ⌘K's cockpit ask through lib/handheld's
//     openBigScreen.
//
// On anything bigger, it is its children and nothing more.

const BigScreen = lazy(() => import('./BigScreen'));
const TOLD = 'tp-big-screen'; // true: the front door has said it on this device

export default function Handheld({ pathname, children }) {
  return handheld() ? <PhoneOnly pathname={pathname}>{children}</PhoneOnly> : children;
}

function PhoneOnly({ pathname, children }) {
  const blocked = bigScreenOnly(pathname);
  const from = useRef(null); // the last page shown, to stay on
  const [asked, setAsked] = useState(null); // { name, path } while the card is up
  const close = useCallback(() => setAsked(null), []);

  useEffect(() => {
    if (!blocked) from.current = pathname;
  }, [pathname, blocked]);

  useEffect(() => {
    if (!blocked) return;
    if (pathname === '/') {
      if (local.get(TOLD)) return;
      local.set(TOLD, true);
    }
    setAsked({ name: placeName(pathname), path: pathname });
  }, [pathname, blocked]);

  useEffect(() => {
    const ask = (e) => setAsked({ name: e.detail?.name ?? null, path: e.detail?.path ?? null });
    // (in the capture phase, before the router's own click: a Link's
    // navigate never runs, so the page under it never moves)
    const click = (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      const to = routeOf(a.href, window.location.href);
      if (!to || !bigScreenOnly(to)) return;
      e.preventDefault();
      e.stopPropagation();
      setAsked({ name: placeName(to), path: to });
    };
    window.addEventListener(BIG_SCREEN_EVENT, ask);
    window.addEventListener('tp:cockpit', ask);
    window.addEventListener(INTRO_EVENT, ask); // (the intro again: it is the universe's)
    document.addEventListener('click', click, true);
    return () => {
      window.removeEventListener(BIG_SCREEN_EVENT, ask);
      window.removeEventListener('tp:cockpit', ask);
      window.removeEventListener(INTRO_EVENT, ask);
      document.removeEventListener('click', click, true);
    };
  }, []);

  return (
    <>
      {blocked ? <Navigate to={stayAt(pathname, from.current)} replace /> : children}
      {asked && (
        <Suspense fallback={null}>
          <BigScreen name={asked.name} path={asked.path} onClose={close} />
        </Suspense>
      )}
    </>
  );
}
