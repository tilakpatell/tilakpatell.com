import { Fragment, lazy, Suspense, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RiKeyboardLine, RiRefreshLine, RiSmartphoneLine } from 'react-icons/ri';
import { IconTour } from './icons';
import { CloseButton } from './ui';
import { SheetSkeleton } from './LoadingSkeleton';
import { SHORTCUTS, SITE, guideFor } from './guide/pages';
import { KeyTable, Keys } from './guide/KeyTable';
import { shortcutLabel } from '../lib/palette';
import { local, useMediaQuery } from '../lib/hooks';
import { useDialog } from '../lib/useDialog';
import { AUDIENCES, TOUR_KEY, TOUR_NAMES, TOUR_TIMES, openTour, readProgress, tourFor, unfinished } from '../lib/tour';
import * as steps from './tour/steps';
import { planOf } from './tour/plan';
import { isMapPath } from '../lib/view';
import './guide/tours.css';

// (its own chunk: the catalogue is the biggest thing the guide shows)
const TodoList = lazy(() => import('./guide/TodoList'));

// The guide's panel: the page's controls (keyboard or touch) as a table of
// keys, then its tips; the site as a whole, with its tours; and the
// checklist of things to do. Loaded the first time the guide opens
// (components/Guide.jsx), not before, and mounted each time it opens, so it
// starts on this page's tab (or the one it was opened on).

const coarse = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

function Tips({ tips }) {
  return (
    <dl className="guide-list">
      {tips.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

// the page's controls and tips; keyboard or touch, whichever this device is,
// with a switch when the page has both
function PageGuide({ page }) {
  const both = Boolean(page.keys && page.touch);
  const [input, setInput] = useState(() => (page.touch && (coarse() || !page.keys) ? 'touch' : 'keys'));
  const groups = input === 'touch' ? page.touch : page.keys;
  return (
    <>
      <h2 className="dialog-title">{page.title}</h2>
      {page.about && <p className="guide-about">{page.about}</p>}
      {groups && (
        <section className="mt-5" aria-label="Controls">
          <div className="flex items-center justify-between gap-3">
            <p className="label">Controls</p>
            {both && (
              <div className="guide-input switch" data-size="sm" role="group" aria-label="Controls for">
                <button type="button" aria-pressed={input === 'keys'} onClick={() => setInput('keys')}>
                  <RiKeyboardLine className="h-3.5 w-3.5" aria-hidden="true" /> Keyboard
                </button>
                <button type="button" aria-pressed={input === 'touch'} onClick={() => setInput('touch')}>
                  <RiSmartphoneLine className="h-3.5 w-3.5" aria-hidden="true" /> Touch
                </button>
              </div>
            )}
          </div>
          <div className="mt-2">
            {groups.map((g, i) => (
              <Fragment key={g.label ?? i}>
                {g.label && <p className="guide-group eyebrow">{g.label}</p>}
                <KeyTable rows={g.rows} />
              </Fragment>
            ))}
          </div>
        </section>
      )}
      {page.tips?.length > 0 && (
        <section className="mt-6" aria-label="Tips">
          {groups && <p className="label mb-3">Tips</p>}
          <Tips tips={page.tips} />
        </section>
      )}
    </>
  );
}

// The tours: the three audiences', each with its chapters to take on
// their own, and "Carry on…" when one was left part way; and the quick
// look round the view you're in. An audience whose chapters aren't written
// yet isn't offered.
function Tours({ pathname, onGo }) {
  const take = (detail) => () => {
    onGo();
    openTour(detail);
  };
  const view = tourFor(pathname);
  const kept = readProgress(local.get(TOUR_KEY, null));
  const left = unfinished(kept);
  const plan = (a) => planOf(steps, a, view, pathname);
  const shown = AUDIENCES.filter((a) => steps.TOURS[a]?.length);
  const at = left && steps.TOURS[left.audience]?.length ? plan(left.audience) : null;
  const n = at ? at.findIndex((c) => c.id === left.chapter) + 1 : 0;
  return (
    <section className="mt-3" aria-label="Tours">
      {n > 0 && (
        <button type="button" className="btn btn-primary btn-sm" onClick={take({ ...left, stop: kept.stop })}>
          <RiRefreshLine className="h-4 w-4" aria-hidden="true" /> Carry on {TOUR_NAMES[left.audience].replace(/^The/, 'the')} (chapter {n} of {at.length})
        </button>
      )}
      {shown.length > 0 && (
        <ul className="guide-tours">
          {shown.map((a) => (
            <li key={a}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={take({ audience: a })}>
                <IconTour className="h-4 w-4" aria-hidden="true" /> {TOUR_NAMES[a]}
              </button>
              <span className="guide-tour-time">{TOUR_TIMES[a]}</span>
              <details className="guide-chapters">
                <summary>Its chapters</summary>
                <ol>
                  {plan(a).map((c) => (
                    <li key={c.id}>
                      <button type="button" className="guide-chapter" onClick={take({ audience: a, chapter: c.id, only: true })}>
                        {c.title}
                      </button>
                    </li>
                  ))}
                </ol>
              </details>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={take()}>
        <IconTour className="h-4 w-4" aria-hidden="true" /> A quick look round
      </button>
    </section>
  );
}

function SiteGuide({ pathname, onGo }) {
  return (
    <>
      <h2 className="dialog-title">The site</h2>
      <Tours pathname={pathname} onGo={onGo} />
      <section className="mt-4" aria-label="Shortcuts">
        {/* the shortcut as the keyboard says it: one cap a key, Ctrl and K */}
        <KeyTable rows={[[shortcutLabel(), 'Search and go anywhere (the command palette)'], ...SHORTCUTS]} />
      </section>
      <section className="mt-6">
        <Tips tips={SITE} />
      </section>
    </>
  );
}

export default function GuidePanel({ pathname, initialTab, close, onLeave }) {
  const page = guideFor(pathname);
  const [tab, setTab] = useState(initialTab === 'checklist' || initialTab === 'site' ? initialTab : page ? 'page' : 'site');
  const panel = useRef(null);
  const initialControl = useRef(null);
  const ids = useId();
  const narrow = useMediaQuery('(max-width: 639px)');

  // On a phone (< 640px) the sheet acts as a modal: trap focus, lock page
  // scroll and yield Escape to the dialog stack. On wider screens it stays
  // non-modal so the visitor can read or play the page beside it.
  useDialog({ open: narrow, onClose: close, modal: true, ref: panel, focus: initialControl });

  useEffect(() => {
    if (narrow) return undefined;
    const id = requestAnimationFrame(() => {
      const target = initialControl.current ?? panel.current?.querySelector('.close-btn') ?? panel.current;
      target?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(id);
  }, [narrow]);

  // Over the map it wears the map's dark glass in either mode (the owner's
  // yes, the UX audit's question 1), and under 1440px stops short of what
  // the flight cluster draws, not over its jump chip: measured, since the
  // band's edges (--hud-cluster-right) are set on the map's page, not here.
  const onMap = isMapPath(pathname);
  const [room, setRoom] = useState(null);
  // (before the first paint, so it never shows at its full width first)
  useLayoutEffect(() => {
    if (!onMap) return undefined;
    let frame = 0;
    const fit = () => {
      frame = 0;
      // (what's drawn in the band, bottom centre: its row of blocks and the jump over it)
      const drawn = [...document.querySelectorAll('.universe-page :is(.hud-cluster-row, .universe-jump)')].map((el) => el.getBoundingClientRect()).filter((r) => r.width > 0);
      const edge = drawn.length ? Math.max(...drawn.map((r) => r.right)) : null;
      const left = edge == null ? null : window.innerWidth - edge - 16 - 8; // (the guide's own 16px from the edge, and a gap)
      setRoom(window.innerWidth < 1440 && left >= 288 ? Math.floor(left) : null); // (never narrower than 18rem)
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(fit);
    };
    fit();
    window.addEventListener('resize', schedule);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    const observed = new Set();
    const watch = () => {
      if (!ro) return;
      for (const el of document.querySelectorAll('.universe-page :is(.hud-cluster-row, .universe-jump)')) {
        if (observed.has(el)) continue;
        observed.add(el);
        ro.observe(el);
      }
    };
    watch();
    const root = document.querySelector('.universe-page');
    const mo = root && typeof MutationObserver !== 'undefined'
      ? new MutationObserver(() => {
        watch();
        schedule();
      })
      : null;
    mo?.observe(root, { childList: true, subtree: true });
    const quietMo = root && typeof MutationObserver !== 'undefined' ? new MutationObserver(schedule) : null;
    quietMo?.observe(root, { attributes: true, attributeFilter: ['data-quiet'] });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', schedule);
      ro?.disconnect();
      mo?.disconnect();
      quietMo?.disconnect();
    };
  }, [onMap]);

  // A phone's sheet covers up to 78% of the screen: a press outside it closes
  // it there (the owner's yes, question 5). Wider, it stays, so the page can
  // be read and played beside it.
  useEffect(() => {
    if (!narrow) return undefined;
    const down = (e) => {
      if (panel.current?.contains(e.target) || e.target.closest?.('.guide-btn')) return;
      close();
    };
    document.addEventListener('pointerdown', down);
    return () => document.removeEventListener('pointerdown', down);
  }, [narrow, close]);

  // tabs: arrow keys move between them, as tabs do
  const tabs = page ? ['page', 'site', 'checklist'] : ['site', 'checklist'];
  const onTabKey = (e) => {
    const at = tabs.indexOf(tab);
    const next = e.key === 'ArrowRight' ? tabs[(at + 1) % tabs.length] : e.key === 'ArrowLeft' ? tabs[(at - 1 + tabs.length) % tabs.length] : null;
    if (!next) return;
    e.preventDefault();
    setTab(next);
    requestAnimationFrame(() => document.getElementById(`${ids}-${next}`)?.focus());
  };
  const tabProps = (id, label) => ({
    id: `${ids}-${id}`,
    ref: tab === id ? initialControl : undefined,
    role: 'tab',
    type: 'button',
    'aria-selected': tab === id,
    'aria-controls': `${ids}-panel`,
    tabIndex: tab === id ? 0 : -1,
    onClick: () => setTab(id),
    onKeyDown: onTabKey,
    children: label,
  });

  return createPortal(
    <div
      id="guide-panel"
      ref={panel}
      className={`guide-panel card dialog${onMap ? ' dark-scope' : ''}`}
      data-map={onMap ? '' : undefined}
      style={room ? { width: room } : undefined}
      data-narrow={room && room < 440 ? '' : undefined}
      role="dialog"
      aria-modal={narrow ? 'true' : 'false'}
      aria-labelledby={`${ids}-name`}
      tabIndex={-1}
    >
      <div className="guide-head">
        {/* the panel says what it is, beside the tabs that say where in it you are */}
        <div className="guide-head-tabs flex min-w-0 items-center gap-3">
          <p id={`${ids}-name`} className="guide-name label">
            Guide
          </p>
          <div className="guide-tabs switch" data-size="md" role="tablist" aria-label="Guide">
            {page && <button {...tabProps('page', 'On this page')} />}
            <button {...tabProps('site', 'The site')} />
            <button {...tabProps('checklist', 'The checklist')} />
          </div>
        </div>
        <CloseButton label="Close the guide" onClick={close} />
      </div>
      <div id={`${ids}-panel`} role="tabpanel" aria-labelledby={`${ids}-${tab}`} className="guide-body">
        {tab === 'checklist' ? (
          <Suspense fallback={<SheetSkeleton kind="list" label="Loading checklist" />}>
            <TodoList pathname={pathname} onGo={onLeave} />
          </Suspense>
        ) : tab === 'page' && page ? <PageGuide page={page} /> : <SiteGuide pathname={pathname} onGo={onLeave} />}
      </div>
      <p className="guide-foot">
        <Keys keys="?" /> opens and closes the guide · <Keys keys="Esc" /> closes it
      </p>
    </div>,
    document.body,
  );
}
