import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RiArrowLeftSLine, RiArrowRightSLine, RiCloseLine } from 'react-icons/ri';
import { useScene } from '../../lib/three/useScene';
import { local } from '../../lib/hooks';
import { typing } from '../games/pad';
import Tribute from './Tribute';
import Computer from './Computer';
import HallHud from './HallHud';
import HeroEntry from './HeroEntry';
import { ACHIEVEMENTS, EARNED, count, earn } from './achievements';

// The world over the page: the 3D (./scene.js, through useScene) and what's
// over it. At the gate, the way through; in the universe, the exhibits'
// arrows, the plaque of the one you're at, the way to the list (the docx,
// hung beside the island: its lines lead to their exhibits), the ways down
// to the three terraces (the towel area, the picture hall, the net centre
// and its computer: ./Computer.jsx), what's been earned so far
// (./achievements.js), and the way back. The white-out
// as you go through is here too. Without 3D, nothing: the catalogue under it
// is the whole museum.

const load = () => import('./scene');
// the terraces under the island's rim: the tour calls at them after the exhibits
const PLACES = {
  towels: {
    name: 'The towel area',
    line: 'టవల్ సెంటర్. Every hero wears one on one shoulder, and never drops it.',
  },
  talkies: {
    name: 'The picture hall',
    line: 'నేడే విడుదల. Pushpa 2, first day, first show, and the house is full.',
  },
  net: {
    name: 'The net centre',
    line: 'ఇంటర్నెట్ సెంటర్. ₹20 an hour, and every Telugu film worth the hour.',
  },
};
// where the tour is: an exhibit's index, then the places after them, -1 elsewhere
const stopOf = (f, n, after) => (typeof f === 'number' ? f : after.includes(f) ? n + after.indexOf(f) : -1);
const label = (i) => (i === 0 ? 'Exhibit Zero' : `Exhibit ${String(i).padStart(2, '0')}`);

export default function DickanshWorld({ museum, photos = [] }) {
  const [mode, setMode] = useState('gate');
  const [focus, setFocus] = useState(-1);
  const [hover, setHover] = useState({
    index: -1,
    line: null,
    friend: false,
    stop: null,
  });
  const [flash, setFlash] = useState(0);
  // the hero's entry, as far as it's got (./herostage.js), and the party's overlay (./HeroEntry.jsx)
  const [cue, setCue] = useState(null);
  const [partyWalk, setPartyWalk] = useState(false); // on foot round the party
  const hero = useRef(null);
  // what's open over the world: the net centre's computer ('pc'), the achievements ('earned'), or nothing
  const [sheet, setSheet] = useState(null);
  const [walking, setWalking] = useState(false);
  const [earned, setEarned] = useState(() => local.get(EARNED, []) ?? []);
  const exhibits = museum.exhibits;
  const mark = useCallback(
    (what) =>
      setEarned((have) => {
        const next = earn(have, what, exhibits.length);
        if (next !== have) local.set(EARNED, next);
        return next;
      }),
    [exhibits.length],
  );
  const onEvent = useCallback(
    (e) => {
      if (e.type === 'mode') {
        setMode(e.mode);
        if (e.mode === 'warp') setFlash((n) => n + 1);
        if (e.mode === 'universe') mark('universe');
        setSheet(null);
      } else if (e.type === 'focus') {
        setFocus(e.index);
        mark(e.index);
        // (the computer stays on its own terrace)
        setSheet((open) => (open === 'pc' && e.index !== 'net' ? null : open));
      } else if (e.type === 'cue') setCue({ phase: e.phase, n: e.n, title: e.title, clip: e.clip });
      else if (e.type === 'walk') setWalking(e.on);
      else if (e.type === 'partywalk') setPartyWalk(e.on);
      else if (e.type === 'hover')
        setHover({
          index: e.index,
          line: e.line ?? null,
          friend: Boolean(e.friend),
          stop: e.stop ?? null,
        });
    },
    [mark],
  );
  const props = useMemo(
    () => ({
      exhibits,
      doc: museum.doc,
      tribute: museum.tribute,
      photos,
      onEvent,
    }),
    [exhibits, museum.doc, museum.tribute, photos, onEvent],
  );
  const { wrap, view, meant, status } = useScene(load, {
    id: 'dickansh',
    props,
    near: '0px',
  });
  const panel = useRef(null);

  // the tour: every exhibit in turn, then the terraces, and the friendship wall last
  const after = useMemo(() => [...Object.keys(PLACES), ...(museum.tribute ? ['friends'] : [])], [museum.tribute]);
  const stops = exhibits.length + after.length;
  const go = useCallback(
    (i) => {
      const v = view.current;
      if (!v) return;
      if (v.mode !== 'universe') return;
      const k = ((i % stops) + stops) % stops;
      v.focus(k >= exhibits.length ? after[k - exhibits.length] : k);
    },
    [after, exhibits.length, stops, view],
  );

  useEffect(() => {
    const onKey = (e) => {
      if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      const v = view.current;
      if (!v) return;
      if (v.mode === 'gate' && e.key === 'Enter') v.enter();
      else if (v.mode === 'universe') {
        const at = stopOf(v.focused, exhibits.length, after);
        // (on foot in the hall the arrows are your feet's: ./hallwalk.js)
        if (v.walking) {
          if (e.key !== 'Escape') return;
          v.walk(false);
        } else if (e.key === 'ArrowRight') go((at < 0 ? -1 : at) + 1);
        else if (e.key === 'ArrowLeft') go((at < 0 ? 1 : at) - 1);
        else if (e.key === 'Escape') sheet ? setSheet(null) : v.focused !== -1 ? v.focus(-1) : v.leave();
        else return;
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [after, exhibits.length, go, sheet, view]);

  useEffect(() => {
    if (focus !== -1) panel.current?.scrollTo?.({ top: 0 });
  }, [focus]);

  const ex = typeof focus === 'number' && focus >= 0 ? exhibits[focus] : null;
  const at = stopOf(focus, exhibits.length, after);
  const place = PLACES[focus] ?? null;
  const lineHint = hover.line ? (hover.line.link ? `${hover.line.t}: opens the video` : `“${hover.line.t}” → ${label(hover.line.x)}: ${exhibits[hover.line.x]?.title}`) : null;
  const hint =
    lineHint ??
    (hover.friend && focus !== 'friends' ? 'Why you’re here' : null) ??
    (hover.stop && hover.stop !== focus ? PLACES[hover.stop]?.name : null) ??
    (place ? place.line : null) ??
    (hover.index >= 0 && !ex ? `${label(hover.index)}: ${exhibits[hover.index].title}` : focus === 'doc' ? 'The list, as written. Click a line to go to its exhibit.' : 'Drag to circle the island. Click a case or a line of the list, or use ← →. Esc to step back.');
  const loading = meant && status !== 'on';
  const tally = count(earned);
  const useComputer = () => {
    setSheet('pc');
    mark('pc');
  };

  return (
    <section className="dk-world" aria-label="The Dickansh and Deekbeggers Universe">
      <div ref={wrap} className="dk-canvas" />
      {!meant && (
        <div className="dk-flat">
          <div className="dk-kolam" aria-hidden="true" />
          <div className="dk-flat-card">
            <p className="dk-eyebrow">Dickansh &amp; Deekbeggers Universe</p>
            <h1 className="dk-title">The museum is open</h1>
            <p className="dk-lead">This browser isn’t drawing in 3D, so the gateway and the island stay closed. The whole collection is in the catalogue below.</p>
          </div>
        </div>
      )}
      {loading && (
        <div className="dk-loading" role="status">
          <span className="dk-spinner" aria-hidden="true" />
          Lighting the lamps…
        </div>
      )}
      {meant && !loading && <HeroEntry ref={hero} view={view} mode={mode} cue={cue} walking={partyWalk} />}
      {meant && !loading && mode !== 'hero' && mode !== 'party' && (
        <div className="dk-hud" data-walking={walking ? '' : undefined}>
          {mode === 'universe' && focus === 'talkies' && <HallHud view={view} exhibits={exhibits} walking={walking} />}
          <header className="dk-hud-top">
            <p className="dk-eyebrow">
              {mode === 'gate' ? (
                'The Gateway'
              ) : mode === 'warp' ? (
                'Crossing over'
              ) : place ? (
                place.name
              ) : (
                <>
                  Pushpa’s Universe ·{' '}
                  <span lang="te" className="dk-te">
                    తగ్గేదే లే
                  </span>
                </>
              )}
            </p>
            <h1 className="dk-hud-title">
              Dickansh <span>&amp;</span> Deekbeggers Universe
            </h1>
          </header>

          {mode === 'gate' && (
            <div className="dk-hud-bottom">
              <p className="dk-hint">Hit Hero entry for Dickansh’s 16th at Granby Ct. Or step straight through the portal to the island.</p>
              <button type="button" className="dk-btn dk-btn-hero" onClick={() => hero.current?.start(false)}>
                Hero entry
              </button>
              <button type="button" className="dk-btn dk-btn-ghost" onClick={() => view.current?.enter()}>
                Step through the portal
              </button>
            </div>
          )}

          {mode === 'universe' && (
            <>
              <div className="dk-hud-bottom">
                {!ex && focus !== 'friends' && !sheet && <p className="dk-hint">{walking ? 'W and S walk, A and D turn, Q and E step aside. Shift runs, Space jumps, V is your own eyes. Drag to look, tap for a handful. Esc to step out.' : hint}</p>}
                {focus === 'net' && sheet !== 'pc' && (
                  <button type="button" className="dk-btn" onClick={useComputer}>
                    Use the computer
                  </button>
                )}
                {focus === 'talkies' && (
                  <button type="button" className={walking ? 'dk-btn dk-btn-ghost' : 'dk-btn'} onClick={() => view.current?.walk(!walking)}>
                    {walking ? 'Step out' : 'Walk in'}
                  </button>
                )}
                <div className="dk-hud-tour">
                  <div className="dk-nav">
                    <button type="button" className="dk-icon" aria-label="Previous exhibit" onClick={() => go((at < 0 ? 1 : at) - 1)}>
                      <RiArrowLeftSLine aria-hidden="true" />
                    </button>
                    <button type="button" className="dk-btn dk-btn-ghost" onClick={() => (focus !== -1 ? view.current?.focus(-1) : go(0))}>
                      {focus !== -1 ? 'The whole island' : 'Start the tour'}
                    </button>
                    <button type="button" className="dk-icon" aria-label="Next exhibit" onClick={() => go((at < 0 ? -1 : at) + 1)}>
                      <RiArrowRightSLine aria-hidden="true" />
                    </button>
                  </div>
                  <div className="dk-row">
                    {museum.tribute && focus !== 'friends' && (
                      <button type="button" className="dk-back-btn" onClick={() => view.current?.friends()}>
                        Why you’re here
                      </button>
                    )}
                    {focus !== 'doc' && (
                      <button type="button" className="dk-back-btn" onClick={() => view.current?.readList()}>
                        Read the list
                      </button>
                    )}
                    {Object.entries(PLACES).map(
                      ([id, p]) =>
                        focus !== id && (
                          <button key={id} type="button" className="dk-back-btn" onClick={() => view.current?.stop(id)}>
                            {p.name}
                          </button>
                        ),
                    )}
                    <button type="button" className="dk-back-btn" aria-expanded={sheet === 'earned'} onClick={() => setSheet((open) => (open === 'earned' ? null : 'earned'))}>
                      Achievements {tally.got}/{tally.of}
                    </button>
                    <button type="button" className="dk-back-btn" onClick={() => hero.current?.start(true)}>
                      Back to the party
                    </button>
                    <button type="button" className="dk-back-btn" onClick={() => view.current?.leave()}>
                      Back to the gateway
                    </button>
                  </div>
                </div>
              </div>
              {sheet === 'pc' && <Computer onClose={() => setSheet(null)} />}
              {sheet === 'earned' && (
                <aside className="dk-panel dk-panel-earned" aria-labelledby="dk-earned-title">
                  <button type="button" className="dk-icon dk-panel-close" aria-label="Close the achievements" onClick={() => setSheet(null)}>
                    <RiCloseLine aria-hidden="true" />
                  </button>
                  <p className="dk-card-no">
                    {tally.got} of {tally.of} earned
                  </p>
                  <h2 id="dk-earned-title" className="dk-card-title">
                    Achievements
                  </h2>
                  <ul className="dk-earned">
                    {ACHIEVEMENTS.map((a) => {
                      const got = earned.includes(a.id);
                      return (
                        <li key={a.id} className="dk-earned-row" data-got={got ? '' : undefined} data-his={a.his ? '' : undefined}>
                          <span className="dk-earned-mark" aria-hidden="true">
                            {a.his ? '👀' : got ? '★' : '☆'}
                          </span>
                          <span>
                            <strong>
                              {a.name}
                              {a.his ? '?' : ''}
                            </strong>
                            <small>{a.his ? 'Still locked. Only he can earn it.' : got ? 'Earned.' : a.how}</small>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </aside>
              )}
              {focus === 'friends' && museum.tribute && !sheet && (
                <aside ref={panel} className="dk-panel dk-panel-friends" aria-live="polite">
                  <button type="button" className="dk-icon dk-panel-close" aria-label="Close" onClick={() => view.current?.focus(-1)}>
                    <RiCloseLine aria-hidden="true" />
                  </button>
                  <Tribute tribute={museum.tribute} photos={photos} id="dk-tribute-panel-title" />
                </aside>
              )}
              {ex && !sheet && (
                <aside ref={panel} className="dk-panel" aria-live="polite" aria-labelledby="dk-panel-title">
                  <button type="button" className="dk-icon dk-panel-close" aria-label="Close the plaque" onClick={() => view.current?.focus(-1)}>
                    <RiCloseLine aria-hidden="true" />
                  </button>
                  <p className="dk-card-no">
                    {label(focus)} · {ex.wing}
                  </p>
                  <h2 id="dk-panel-title" className="dk-card-title">
                    {ex.title}
                  </h2>
                  <p className="dk-card-blurb">{ex.blurb}</p>
                  <ul className="dk-card-items">
                    {ex.items.map((it) => (
                      <li key={it}>{it}</li>
                    ))}
                  </ul>
                  {ex.link && (
                    <a className="dk-card-link" href={ex.link.href} target="_blank" rel="noopener noreferrer">
                      {ex.link.label}
                    </a>
                  )}
                </aside>
              )}
            </>
          )}
        </div>
      )}
      {flash > 0 && <div key={flash} className="dk-flash" aria-hidden="true" />}
    </section>
  );
}
