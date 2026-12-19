import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { openPalette, shortcutLabel } from '../../../lib/palette';
import { restartSite } from '../../../lib/restart';
import { useMediaQuery } from '../../../lib/hooks';
import { onPadInUse, padInUse } from '../../../lib/padInUse';
import { WORDS } from '../../../lib/words';
import { Bar, Cap, Chev, coverCaps, detectPadFamily, handFor, sheetLook, useHold } from '../../../runtime/hud/menu/index.js';
import ModelCredits from '../../ModelCredits';
import { byId } from '../universes';

// The Cover Menu's Site tab (game UI design §4.7, §6.6): the site's pages as
// flat hairline rows (no nested cards), plus Résumé, Search, Credits and
// Start over guarded by a 0.6 s hold-to-confirm ring (hold.js + useHold + Cap)
// so a single accidental click never wipes a visitor's ship or place. Holding
// pointer, touch or Enter/Space closes the accent outline clockwise; releasing
// early cancels cleanly with polite feedback and reveals an accessible two-step
// fallback for visitors who cannot physically hold a control.

const sign = (id) => byId(id)?.sign?.[1] ?? null;
const PAGES = [
  ['/home', 'Home', sign('home')],
  ['/experience', 'Experience', sign('experience')],
  ['/projects', 'Projects', sign('projects')],
  ['/travel', 'Travel', 'Places and photographs'],
  ['/contact', 'Contact', sign('contact')],
  ['/music', 'Music', byId('music')?.label ?? null],
  ['/terminal', 'Terminal', sign('terminal')],
];

export default function SiteTab({ where = 'universe', only = null, skin = 'house', edge: edgeProp = null, onLeave, onRestart = restartSite, holdClock }) {
  const pad = useSyncExternalStore(onPadInUse, padInUse, () => false);
  const touch = useMediaQuery('(pointer: coarse)');
  const family = pad ? detectPadFamily() : 'xbox';
  const hand = handFor({ pad, touch, family });
  const look = useMemo(() => sheetLook({ skin, hand }), [skin, hand]);
  const edge = edgeProp ?? look.edge;
  const { cut } = look;
  const confirmCap = useMemo(() => coverCaps(hand).confirm, [hand]);

  const [focusKey, setFocusKey] = useState(null);
  const [fallbackReady, setFallbackReady] = useState(false);
  const [askingTwoStep, setAskingTwoStep] = useState(false);
  const keepRef = useRef(null);
  const startRef = useRef(null);
  const wasAsking = useRef(false);

  const leave = (fn) => () => {
    onLeave?.();
    fn();
  };

  const hold = useHold({
    onConfirm: () => {
      onLeave?.();
      onRestart();
    },
    onCancel: () => {
      setFallbackReady(true);
    },
    clock: holdClock,
  });

  useEffect(() => {
    if (askingTwoStep) keepRef.current?.focus();
    else if (wasAsking.current) startRef.current?.focus();
    wasAsking.current = askingTwoStep;
  }, [askingTwoStep]);

  const startNote = hold.holding
    ? 'Keep holding to start over…'
    : hold.cancelled
      ? 'Released early. Hold for 0.6 s to confirm.'
      : 'Hold for 0.6 s to forget your ship, place and visit.';

  const startFocused = focusKey === 'start-over' || hold.holding;
  const ringShare = hold.holding ? hold.share : hold.confirmed ? 1 : null;

  return (
    <div className="fm-site">
      <section className="fm-site-pages" aria-label="The site’s pages">
        <h3 className="fm-h">Pages</h3>
        <nav className="hm-list fm-pages" aria-label="The site’s pages">
          <a
            href="/astra/explorer/index.html"
            className="hm-row fm-page"
            data-focus={focusKey === 'astra' || undefined}
            onFocus={() => setFocusKey('astra')}
            onPointerEnter={() => setFocusKey('astra')}
          >
            {focusKey === 'astra' && <Bar edge={edge} />}
            <span className="hm-name">Astra</span>
            <span className="hm-note">Explore the night sky and photograph planets</span>
            <span className="hm-end">
              <Chev />
            </span>
          </a>
          {PAGES.map(([to, label, line]) => (
            <Link
              key={to}
              to={to}
              className="hm-row fm-page"
              data-focus={focusKey === to || undefined}
              onFocus={() => setFocusKey(to)}
              onPointerEnter={() => setFocusKey(to)}
              onClick={() => onLeave?.()}
            >
              {focusKey === to && <Bar edge={edge} />}
              <span className="hm-name">{label}</span>
              {line && <span className="hm-note">{line}</span>}
              <span className="hm-end">
                <Chev />
              </span>
            </Link>
          ))}
        </nav>
      </section>

      <div className="fm-site-side">
        <section className="fm-site-acts" aria-label="Quick actions">
          <h3 className="fm-h">Actions</h3>
          <div className="hm-list fm-site-list">
            <Link
              to="/resume"
              className="hm-row hm-act fm-site-act"
              data-primary=""
              data-focus={focusKey === 'resume' || undefined}
              onFocus={() => setFocusKey('resume')}
              onPointerEnter={() => setFocusKey('resume')}
              onClick={() => onLeave?.()}
            >
              {focusKey === 'resume' && <Bar edge={edge} />}
              <span className="hm-name">Résumé</span>
              {sign('resume') && <span className="hm-note">{sign('resume')}</span>}
              <span className="hm-end">
                <Chev />
              </span>
            </Link>

            <button
              type="button"
              className="hm-row hm-act fm-site-act"
              data-focus={focusKey === 'search' || undefined}
              onFocus={() => setFocusKey('search')}
              onPointerEnter={() => setFocusKey('search')}
              onClick={leave(openPalette)}
            >
              {focusKey === 'search' && <Bar edge={edge} />}
              <span className="hm-name">Search</span>
              <span className="hm-note">Find any page, project or world</span>
              <span className="hm-end">
                <kbd className="hud-cap">{shortcutLabel()}</kbd>
              </span>
            </button>

            <button
              ref={startRef}
              type="button"
              className="hm-row hm-act fm-hold-row"
              data-warn=""
              data-holding={hold.holding || undefined}
              data-cancelled={hold.cancelled || undefined}
              data-focus={startFocused || undefined}
              aria-describedby="fm-start-over-note"
              title="Hold for 0.6 s to start over"
              onFocus={() => setFocusKey('start-over')}
              onPointerEnter={() => setFocusKey('start-over')}
              onClick={(e) => {
                // Prevent accidental single-click resets; reveal accessible fallback for non-pointer activations
                e.preventDefault();
                if (!hold.holding && !hold.confirmed) setFallbackReady(true);
              }}
              {...hold.bind}
            >
              {startFocused && <Bar edge={edge} />}
              <span className="hm-name">{WORDS.startOver}</span>
              <span id="fm-start-over-note" className={`hm-note${hold.cancelled ? ' hm-why' : ''}`} role="status" aria-live="polite">
                {startNote}
              </span>
              <span className="hm-end fm-hold-end">
                <span className="fm-hold-label">{hold.holding ? `${Math.round((hold.share ?? 0) * 100)}%` : 'Hold'}</span>
                {confirmCap ? (
                  <Cap cap={confirmCap} cut={cut} hold={ringShare} />
                ) : (
                  <svg className="fm-touch-hold" viewBox="0 0 20 20" aria-hidden="true">
                    <circle className="fm-touch-hold-track" cx="10" cy="10" r="8" />
                    {ringShare != null && (
                      <circle
                        className="fm-touch-hold-fill"
                        cx="10"
                        cy="10"
                        r="8"
                        pathLength="1"
                        strokeDasharray={`${Math.max(0, Math.min(1, ringShare)).toFixed(3)} 1`}
                        transform="rotate(-90 10 10)"
                      />
                    )}
                  </svg>
                )}
              </span>
            </button>
          </div>

          {fallbackReady && !askingTwoStep && (
            <div className="fm-hold-fallback">
              <button
                type="button"
                className="fm-hold-fallback-btn"
                onClick={() => setAskingTwoStep(true)}
              >
                Can’t hold? Confirm in two steps
              </button>
            </div>
          )}

          {askingTwoStep && (
            <div className="fm-confirm" role="group" aria-label={WORDS.startOver}>
              <p className="fm-confirm-text" role="status">
                Forget this visit? Your ship and place go.
              </p>
              <div className="fm-confirm-acts">
                <button type="button" ref={keepRef} className="fm-btn" onClick={() => setAskingTwoStep(false)}>
                  Keep it
                </button>
                <button type="button" className="fm-btn fm-danger" onClick={leave(onRestart)}>
                  Confirm start over
                </button>
              </div>
            </div>
          )}
        </section>

        <details className="fm-credits">
          <summary
            className="hm-row fm-credits-sum"
            data-focus={focusKey === 'credits' || undefined}
            onFocus={() => setFocusKey('credits')}
            onPointerEnter={() => setFocusKey('credits')}
          >
            {focusKey === 'credits' && <Bar edge={edge} />}
            <span className="hm-name">Credits</span>
            <span className="hm-note">3D models and attributions</span>
            <span className="hm-end">
              <Chev />
            </span>
          </summary>
          <div className="fm-credits-body">
            <ModelCredits where={where} only={only} className="fm-text" />
          </div>
        </details>
      </div>
    </div>
  );
}
