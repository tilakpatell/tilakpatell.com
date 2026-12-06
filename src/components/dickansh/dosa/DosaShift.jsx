import { useEffect, useMemo, useRef, useState } from 'react';
import { RiAddLine, RiArrowRightLine, RiCheckLine, RiCloseLine, RiDropLine, RiFireLine, RiRestartLine, RiSubtractLine, RiVipCrownLine } from 'react-icons/ri';
import { local } from '../../../lib/hooks';
import { EARNED, earn } from '../achievements';
import { canTelugu, teluguReady } from '../signs';
import { Dosa, FoldIcon, Plate, Stars, Tawa } from './art';
import { nameOf } from '../names';
import { BATTERS, DONENESS, DOSAS, FILLINGS, FOLDS, GHEE, MAX_GHEE, PORTIONS, SIDES, SPREAD, band, cookStep, grade, keepBest, line, score, shift, spreadStep } from './rules';
import '../party.css';
import './dosa.css';

// Live dosa: a shift at the party's dosa stall, as a game (./rules.js has
// the rules). A start card; then, guest by guest, the four stations in
// turn: the ticket (who, what, how patient), the tawa (pick the batter,
// hold to pour and swirl to spread it, take it off at the right colour, a
// spoon or two of ghee), fill and fold, and the plate (each side's portion,
// then serve). Each guest says how it went; after the King, the shift's
// report. The best shift is kept on this device (BEST); an S or an A earns
// the world's 'dosa' achievement, through `onEarn` when the world passes
// it, else straight into its list on this device.
//
// <DosaShift onClose seed? onEarn? />: a modal dialog. Esc is the
// parent's (./HeroEntry.jsx); every other key pressed in here stays in
// here, so holding Space on the tawa doesn't make you jump on the lawn.

export const BEST = 'tp-dickansh-dosa';
const TICK = 0.1; // s: the stall's clock
const STEPS = [
  { id: 'ticket', te: 'చీటీ', en: 'Ticket' },
  { id: 'tawa', te: 'పెనం', en: 'Tawa' },
  { id: 'fill', te: 'కూర, మడత', en: 'Fill and fold' },
  { id: 'plate', te: 'ప్లేట్', en: 'Plate' },
];
const TITLE = { te: 'లైవ్ దోశ', en: 'Live dosa' };
const blank = () => ({ batter: null, spread: { size: 0, even: 0.5 }, cook: 0, on: false, off: false, ghee: 0, fillings: [], fold: null, sides: {} });
const fresh = () => 1 + Math.floor(Math.random() * 1e9);
const rupees = (n) => `₹${n}`;

// a name in Telugu over its English, or the English alone where Telugu can't be drawn
function Name({ item, te, className = '' }) {
  return (
    <span className={`dosa-name ${className}`}>
      {te && (
        <span lang="te" className="dosa-te">
          {item.te}
        </span>
      )}
      <span className="dosa-en">{item.en}</span>
    </span>
  );
}

// the patience left, as a bar
function Patience({ waited, patience }) {
  const left = Math.max(0, Math.min(1, 1 - waited / patience));
  const mood = left > 0.5 ? 'calm' : left > 0.2 ? 'restless' : 'cross';
  return (
    <div className="dosa-patience" data-mood={mood}>
      <span>{left > 0 ? 'Patience' : 'Out of patience'}</span>
      <div className="dosa-patience-bar" role="progressbar" aria-label="Patience" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(left * 100)}>
        <span style={{ width: `${left * 100}%` }} />
      </div>
    </div>
  );
}

// the order, read off the guest: whole on the ticket, the station's part beside each station
export function Ticket({ entry, te, only = null }) {
  const { order } = entry;
  const dish = DOSAS[order.dish];
  const show = (part) => !only || only === part;
  const sides = Object.entries(order.sides);
  return (
    <dl className="dosa-ticket" data-only={only ?? undefined}>
      <div className="dosa-ticket-dish">
        <dt>Dosa</dt>
        <dd>
          <Name item={dish} te={te} />
          {order.size === 'family' && <span className="dosa-tag">Family size</span>}
        </dd>
      </div>
      {show('tawa') && (
        <>
          <div>
            <dt>Batter</dt>
            <dd>
              <Name item={BATTERS[order.batter]} te={te} />
            </dd>
          </div>
          <div>
            <dt>Cooked</dt>
            <dd>
              <Name item={DONENESS[order.doneness]} te={te} />
            </dd>
          </div>
          <div>
            <dt>
              <Name item={GHEE} te={te} />
            </dt>
            <dd>{order.ghee ? `${order.ghee} spoon${order.ghee > 1 ? 's' : ''}` : 'None'}</dd>
          </div>
        </>
      )}
      {show('fill') && (
        <>
          <div>
            <dt>Inside</dt>
            <dd className="dosa-ticket-list">{order.fillings.length ? order.fillings.map((f) => <Name key={f} item={FILLINGS[f]} te={te} />) : 'Nothing: plain'}</dd>
          </div>
          <div>
            <dt>Fold</dt>
            <dd>
              <Name item={FOLDS[order.fold]} te={te} />
            </dd>
          </div>
        </>
      )}
      {show('plate') && (
        <div>
          <dt>Sides</dt>
          <dd className="dosa-ticket-list">
            {sides.map(([s, n]) => (
              <span key={s} className="dosa-ticket-side">
                <Name item={SIDES[s]} te={te} />
                <small>{PORTIONS[n].en}</small>
              </span>
            ))}
          </dd>
        </div>
      )}
    </dl>
  );
}

// what the guest made of it
const MARKS = [
  ['order', 'On time'],
  ['tawa', 'Tawa'],
  ['fill', 'Fill and fold'],
  ['plate', 'Plate'],
];
export function Served({ entry, result, made = null, line: said, last, onNext }) {
  return (
    <div className="dosa-served">
      {made && <Plate made={made} fold={made.fold} sides={made.sides} />}
      <p className="px-kicker">{entry.guest.name}</p>
      <Stars n={result.stars} />
      <blockquote className="dosa-said">“{said}”</blockquote>
      <p className="dosa-tip">{result.tip ? `Tip: ${rupees(result.tip)}` : 'No tip'}</p>
      <ul className="dosa-bars">
        {MARKS.map(([id, label]) => {
          const v = result.stations[id];
          return (
            <li key={id}>
              <span>{label}</span>
              <span className="dosa-bar" aria-hidden="true">
                <span style={{ width: `${v}%` }} />
              </span>
              <b>{v}</b>
            </li>
          );
        })}
      </ul>
      <button type="button" className="px-cta" onClick={onNext}>
        {last ? 'See the shift report' : 'Next guest'} <RiArrowRightLine aria-hidden="true" />
      </button>
    </div>
  );
}

// the shift, added up
export function Report({ plan, results, best, earned, onAgain, onClose }) {
  const g = grade(results);
  const top = results[g.best];
  return (
    <div className="dosa-report">
      <p className="px-kicker">The shift report</p>
      <p className="dosa-grade" data-grade={g.grade}>
        <span>{g.grade}</span>
        <small>grade</small>
      </p>
      <ul className="dosa-totals">
        <li>
          <Stars n={Math.round((g.stars / Math.max(1, g.of)) * 5)} />
          <span>
            {g.stars} of {g.of} stars
          </span>
        </li>
        <li>
          <b>{rupees(g.tips)}</b> <span>in tips</span>
        </li>
        <li>
          <b>{g.served}</b> <span>guests served</span>
        </li>
      </ul>
      {top && (
        <p className="dosa-best">
          Best dosa: the {DOSAS[plan.guests[g.best].order.dish].en.toLowerCase()} for {plan.guests[g.best].guest.name}, {top.stars} star{top.stars === 1 ? '' : 's'}.
        </p>
      )}
      {best && (
        <p className="dosa-record">
          Your best shift: {best.best}, {best.stars} stars
        </p>
      )}
      {earned && <p className="dosa-earned">Achievement earned · Tawa master</p>}
      <div className="dosa-acts">
        <button type="button" className="px-cta" onClick={onAgain}>
          <RiRestartLine aria-hidden="true" /> Play again
        </button>
        <button type="button" className="px-cta px-cta-ghost" onClick={onClose}>
          Back to the party
        </button>
      </div>
    </div>
  );
}

export default function DosaShift({ onClose, seed: given, onEarn }) {
  const [seed, setSeed] = useState(() => given ?? fresh());
  const plan = useMemo(() => shift(seed), [seed]);
  const [phase, setPhase] = useState('start'); // start | play | served | report
  const [at, setAt] = useState(0);
  const [step, setStep] = useState(0);
  const [reached, setReached] = useState(0);
  const [made, setMade] = useState(blank);
  const [waited, setWaited] = useState(0);
  const [results, setResults] = useState([]);
  const [te, setTe] = useState(false);
  const [best, setBest] = useState(() => local.get(BEST, null));
  const [earned, setEarned] = useState(false);
  const [pouring, setPouring] = useState(false);
  const spreading = useRef(null); // null | 'pointer' | 'key'
  const turn = useRef(0);
  const angle = useRef(0);
  const tawa = useRef(null);
  const card = useRef(null);
  const screen = useRef(null);
  const saved = useRef(false);

  const entry = plan.guests[at];
  const { order } = entry;
  const last = at === plan.guests.length - 1;

  // Telugu, once the face is here (./signs.js)
  useEffect(() => {
    let alive = true;
    setTe(canTelugu());
    teluguReady().then(() => alive && setTe(canTelugu()));
    return () => {
      alive = false;
    };
  }, []);

  // the stall's clock: the guest waits; the batter spreads while held and cooks once poured
  useEffect(() => {
    if (phase !== 'play') return undefined;
    const t = setInterval(() => {
      const how = spreading.current;
      const swirl = turn.current;
      turn.current = 0;
      setWaited((w) => w + TICK);
      setMade((m) => {
        if (m.off) return m;
        let next = m;
        if (how && m.batter) next = { ...next, on: true, spread: spreadStep(m.spread, TICK, swirl, how === 'key') };
        if (next.on) next = { ...next, cook: cookStep(next.cook, TICK, order.size) };
        return next;
      });
    }, TICK * 1000);
    return () => clearInterval(t);
  }, [phase, order.size]);

  // a new screen or station: say so to the screen reader, and start there
  useEffect(() => {
    screen.current?.focus({ preventScroll: true });
  }, [phase, step, at]);

  // the shift's end: keep the best, earn the achievement for an S or an A
  useEffect(() => {
    if (phase !== 'report' || saved.current) return;
    saved.current = true;
    const g = grade(results);
    const kept = keepBest(local.get(BEST, null), g);
    local.set(BEST, kept);
    setBest(kept);
    if (g.grade === 'S' || g.grade === 'A') {
      setEarned(true);
      if (onEarn) onEarn('dosa');
      else local.set(EARNED, earn(local.get(EARNED, []) ?? [], 'dosa'));
    }
  }, [phase, results, onEarn]);

  const go = (n) => {
    setStep(n);
    setReached((r) => Math.max(r, n));
  };
  const nextGuest = (i) => {
    setAt(i);
    setStep(0);
    setReached(0);
    setMade(blank());
    setWaited(0);
    spreading.current = null;
    setPhase('play');
  };
  const again = () => {
    setSeed(fresh());
    setResults([]);
    saved.current = false;
    setEarned(false);
    nextGuest(0);
  };
  const serve = () => {
    const r = score(order, made, waited);
    setResults((rs) => [...rs, r]);
    setPhase('served');
  };
  const set = (patch) => setMade((m) => ({ ...m, ...patch }));

  // ── pouring: hold on the tawa and swirl, or hold Space or Enter ──
  const canPour = Boolean(made.batter) && !made.off;
  const angleOf = (e) => {
    const b = tawa.current?.getBoundingClientRect();
    return b ? Math.atan2(e.clientY - (b.top + b.height / 2), e.clientX - (b.left + b.width / 2)) : 0;
  };
  const pour = (how) => {
    spreading.current = how;
    setPouring(Boolean(how));
  };
  const onPourDown = (e) => {
    if (!canPour) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    angle.current = angleOf(e);
    pour('pointer');
  };
  const onPourMove = (e) => {
    if (spreading.current !== 'pointer') return;
    const a = angleOf(e);
    let d = a - angle.current;
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    turn.current += d;
    angle.current = a;
  };
  const onPourUp = () => {
    if (spreading.current === 'pointer') pour(null);
  };
  const isHold = (e) => e.key === ' ' || e.key === 'Enter';

  // ── the dialog's keys: Tab stays inside; Esc is the parent's; nothing else leaves ──
  const onKeys = (e) => {
    if (e.key === 'Escape') return;
    e.stopPropagation();
    if (e.type !== 'keydown' || e.key !== 'Tab') return;
    const all = [...(card.current?.querySelectorAll('button:not([disabled]), [tabindex="0"]') ?? [])];
    if (!all.length) return;
    const [first, end] = [all[0], all.at(-1)];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      end.focus();
    } else if (!e.shiftKey && document.activeElement === end) {
      e.preventDefault();
      first.focus();
    }
  };

  const cookBand = band(made.cook);
  const target = SPREAD[order.size];
  const wide = made.spread.size;
  const sizeSay = !made.on ? 'Nothing poured yet' : wide < target - 0.05 ? 'Spread it wider' : wide > target + 0.05 ? 'Too wide' : 'Just the right size';
  const tips = results.reduce((a, r) => a + r.tip, 0);

  const header = (
    <header className="dosa-top">
      <div>
        <p className="px-kicker">Granby Ct · the party’s stall</p>
        <h2 id="dosa-title" className="dosa-title">
          <Name item={TITLE} te={te} />
        </h2>
      </div>
      {phase !== 'start' && phase !== 'report' && (
        <p className="dosa-count">
          <span>
            Guest {at + 1} of {plan.guests.length}
          </span>
          <span>{rupees(tips)} in tips</span>
        </p>
      )}
      <button type="button" className="px-icon dosa-close" aria-label="Close Live dosa and go back to the party" onClick={onClose}>
        <RiCloseLine aria-hidden="true" />
      </button>
    </header>
  );

  let body;
  if (phase === 'start') {
    body = (
      <div className="dosa-start">
        <Tawa made={{ ...blank(), batter: 'rice', spread: { size: 0.7, even: 1 }, cook: 0.5, on: true, ghee: 1 }} />
        <div>
          <p className="dosa-lead">
            Live dosa · Your shift: {plan.guests.length} guests
          </p>
          <ol className="dosa-how">
            <li>Read the guest’s ticket.</li>
            <li>Pick the batter, then hold on the tawa (or hold Space) and swirl to spread it. Take it off at the colour they asked for, with their ghee.</li>
            <li>Fill it and fold it.</li>
            <li>Plate the sides, each in its portion, and serve before their patience runs out.</li>
          </ol>
          <p className="dosa-vip">
            <RiVipCrownLine aria-hidden="true" /> The last guest is {nameOf('king')} himself.
          </p>
          {best && (
            <p className="dosa-record">
              Your best shift: {best.best}, {best.stars} stars
            </p>
          )}
          <div className="dosa-acts">
            <button type="button" className="px-cta" onClick={() => nextGuest(0)}>
              Start the shift
            </button>
            <button type="button" className="px-cta px-cta-ghost" onClick={onClose}>
              Back to the party
            </button>
          </div>
        </div>
      </div>
    );
  } else if (phase === 'served') {
    const r = results.at(-1);
    body = <Served entry={entry} result={r} made={made} line={line(entry.guest, r.stars, seed + at)} last={last} onNext={() => (last ? setPhase('report') : nextGuest(at + 1))} />;
  } else if (phase === 'report') {
    body = <Report plan={plan} results={results} best={best} earned={earned} onAgain={again} onClose={onClose} />;
  } else {
    const stationId = STEPS[step].id;
    body = (
      <>
        <ol className="dosa-steps" aria-label="Stations">
          {STEPS.map((s, i) => (
            <li key={s.id}>
              <button type="button" aria-current={i === step ? 'step' : undefined} data-done={i < reached || undefined} disabled={i > reached} onClick={() => go(i)}>
                <b>{i + 1}</b>
                <Name item={s} te={te} />
              </button>
            </li>
          ))}
        </ol>

        <div className="dosa-guest">
          <p className="dosa-who">
            {entry.order.vip && <RiVipCrownLine aria-hidden="true" />}
            <span>{entry.guest.name}</span>
          </p>
          <Patience waited={waited} patience={order.patience} />
        </div>

        <section className="dosa-station" data-station={stationId} aria-labelledby="dosa-station-title">
          <h3 id="dosa-station-title" ref={screen} tabIndex={-1} className="dosa-station-title">
            {STEPS[step].en}
          </h3>

          {stationId === 'ticket' && (
            <div className="dosa-pair">
              <div className="dosa-art-box">
                <Dosa made={{ ...made, batter: order.batter, cook: (DONENESS[order.doneness].from + DONENESS[order.doneness].to) / 2, fillings: order.fillings }} fold={order.fold} />
                <p className="dosa-caption">What they want</p>
              </div>
              <div className="dosa-controls">
                <Ticket entry={entry} te={te} />
                <button type="button" className="px-cta" onClick={() => go(1)}>
                  Take the order <RiArrowRightLine aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {stationId === 'tawa' && (
            <div className="dosa-pair">
              <div className="dosa-art-box">
                <button
                  ref={tawa}
                  type="button"
                  className="dosa-tawa"
                  data-pouring={pouring || undefined}
                  disabled={!canPour}
                  aria-label={made.batter ? 'Hold to pour and spread the batter; swirl to spread it evenly' : 'Pick a batter first'}
                  aria-describedby="dosa-tawa-say"
                  onPointerDown={onPourDown}
                  onPointerMove={onPourMove}
                  onPointerUp={onPourUp}
                  onPointerCancel={onPourUp}
                  onLostPointerCapture={onPourUp}
                  onKeyDown={(e) => {
                    if (!isHold(e)) return;
                    e.preventDefault();
                    if (canPour && !e.repeat) pour('key');
                  }}
                  onKeyUp={(e) => {
                    if (!isHold(e)) return;
                    e.preventDefault();
                    if (spreading.current === 'key') pour(null);
                  }}
                  onBlur={() => pour(null)}
                  onContextMenu={(e) => e.preventDefault()}
                >
                  <Tawa made={made} size={order.size} cooking={made.on && !made.off} />
                </button>
                <p id="dosa-tawa-say" className="dosa-caption" aria-live="polite">
                  {made.batter ? (made.on ? sizeSay : 'Hold on the tawa, or hold Space, to pour') : 'Pick a batter to start'}
                </p>
              </div>
              <div className="dosa-controls">
                <Ticket entry={entry} te={te} only="tawa" />
                <fieldset className="dosa-choice">
                  <legend>Batter</legend>
                  <div className="dosa-chips">
                    {Object.entries(BATTERS).map(([id, b]) => (
                      <button key={id} type="button" className="dosa-chip" aria-pressed={made.batter === id} disabled={made.on} style={{ '--c': b.color }} onClick={() => set({ batter: id })}>
                        <span className="dosa-dot" aria-hidden="true" />
                        <Name item={b} te={te} />
                      </button>
                    ))}
                  </div>
                </fieldset>
                <div className="dosa-heat">
                  <p>
                    <RiFireLine aria-hidden="true" /> <Name item={DONENESS[cookBand]} te={te} />
                  </p>
                  <div className="dosa-heat-bar" role="meter" aria-label="How cooked" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(1, made.cook) * 100)} aria-valuetext={DONENESS[cookBand].en}>
                    {Object.entries(DONENESS).map(([id, d]) => (
                      <span key={id} data-band={id} data-want={id === order.doneness || undefined} style={{ left: `${d.from * 100}%`, width: `${(Math.min(1, d.to) - d.from) * 100}%` }} />
                    ))}
                    <i style={{ left: `${Math.min(1, made.cook) * 100}%` }} />
                  </div>
                </div>
                <div className="dosa-row">
                  <button type="button" className="dosa-chip" disabled={!made.on || made.off || made.ghee >= MAX_GHEE} onClick={() => set({ ghee: made.ghee + 1 })} aria-label={`Add a spoon of ghee (${made.ghee} so far)`}>
                    <RiDropLine aria-hidden="true" /> Ghee <b>{made.ghee}</b>
                  </button>
                  <button
                    type="button"
                    className="px-cta"
                    disabled={!made.on}
                    onClick={() => {
                      pour(null);
                      set({ off: true });
                      go(2);
                    }}
                  >
                    Take it off the tawa <RiArrowRightLine aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {stationId === 'fill' && (
            <div className="dosa-pair">
              <div className="dosa-art-box">
                <Dosa made={made} fold={made.fold} />
              </div>
              <div className="dosa-controls">
                <Ticket entry={entry} te={te} only="fill" />
                <fieldset className="dosa-choice">
                  <legend>Fillings</legend>
                  <div className="dosa-chips">
                    {Object.entries(FILLINGS).map(([id, f]) => {
                      const on = made.fillings.includes(id);
                      return (
                        <button key={id} type="button" className="dosa-chip" aria-pressed={on} style={{ '--c': f.color }} onClick={() => set({ fillings: on ? made.fillings.filter((x) => x !== id) : [...made.fillings, id] })}>
                          <span className="dosa-dot" aria-hidden="true" />
                          <Name item={f} te={te} />
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
                <fieldset className="dosa-choice">
                  <legend>Fold</legend>
                  <div className="dosa-folds">
                    {Object.entries(FOLDS).map(([id, f]) => (
                      <button key={id} type="button" className="dosa-fold" aria-pressed={made.fold === id} onClick={() => set({ fold: id })}>
                        <FoldIcon fold={id} />
                        <Name item={f} te={te} />
                      </button>
                    ))}
                  </div>
                </fieldset>
                <button type="button" className="px-cta" disabled={!made.fold} onClick={() => go(3)}>
                  To the plate <RiArrowRightLine aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {stationId === 'plate' && (
            <div className="dosa-pair">
              <div className="dosa-art-box">
                <Plate made={made} fold={made.fold} sides={made.sides} />
              </div>
              <div className="dosa-controls">
                <Ticket entry={entry} te={te} only="plate" />
                <ul className="dosa-sides">
                  {Object.entries(SIDES).map(([id, s]) => {
                    const n = made.sides[id] ?? 0;
                    const to = (v) => set({ sides: { ...made.sides, [id]: Math.max(0, Math.min(3, v)) } });
                    return (
                      <li key={id} style={{ '--c': s.color }}>
                        <span className="dosa-dot" aria-hidden="true" />
                        <Name item={s} te={te} />
                        <span className="dosa-portion">
                          <button type="button" className="dosa-step" disabled={n === 0} aria-label={`Less ${s.en.toLowerCase()}`} onClick={() => to(n - 1)}>
                            <RiSubtractLine aria-hidden="true" />
                          </button>
                          <output aria-live="polite" aria-label={`${s.en}: ${PORTIONS[n].en.toLowerCase()}`}>{PORTIONS[n].en}</output>
                          <button type="button" className="dosa-step" disabled={n === 3} aria-label={`More ${s.en.toLowerCase()}`} onClick={() => to(n + 1)}>
                            <RiAddLine aria-hidden="true" />
                          </button>
                        </span>
                      </li>
                    );
                  })}
                </ul>
                <button type="button" className="px-cta" onClick={serve}>
                  <RiCheckLine aria-hidden="true" /> Serve {entry.guest.name}
                </button>
              </div>
            </div>
          )}
        </section>
      </>
    );
  }

  return (
    <div className="dosa" role="dialog" aria-modal="true" aria-labelledby="dosa-title" onKeyDown={onKeys} onKeyUp={onKeys}>
      <div ref={card} className="dosa-card" data-phase={phase}>
        {header}
        {phase === 'play' ? (
          body
        ) : (
          <div ref={screen} tabIndex={-1} className="dosa-screen">
            {body}
          </div>
        )}
      </div>
    </div>
  );
}
