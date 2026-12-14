import { useCallback, useEffect, useRef, useState } from 'react';
import { useFrameLoop } from '../../../lib/hooks';
import { typing } from '../../games/pad';
import { Asks, DayBar, Logo, TipsJar } from './hud/Job';
import { Line, Slip } from './hud/Tickets';
import Seat from './hud/Seat';
import Station from './hud/Station';
import StationPad from './StationPad';
import Summary from './hud/Summary';
import Shop from './hud/Shop';
import Manager from './hud/Manager';
import { StationIcon } from './hud/icons';
import { LAST_RANK } from './menu';
import '../../../lib/faces/luckiest-guy.css';
import './tiffin.css';

// What goes over the 3D at the Tiffin Room (./run.js runs it; this reads
// its peek() every frame and sends what you do to its act()), drawn as a
// counter-service cooking game guides a cook, in the Tiffin Room's painted
// style (./tiffin.css): pictures, marks and gauges, a word where a word is
// needed and no sentences (./cues.js says what each mark means).
// Each thing keeps a region of its own (./tiffin.css, “the regions”), so
// nothing overlaps at any supported size:
// - on foot, what's within reach and its key (F), at the foot;
// - sat at a table (./hud/Seat.jsx): the order's way and the plate going
//   down at the foot; the menu and the bill as cards in the middle;
// - on the job: the day's card at the top left whenever you're on foot
//   (./hud/Job.jsx), the line of tickets across the top past it
//   (./hud/Tickets.jsx: first on it a guest stood at the window to order; one
//   down as the main ticket, read in full at a station in the column down the
//   right; dragged into the plating table's slot to plate it), the notes at
//   the top of the middle (the Tiffin Room's sign as a day opens, the order
//   of the guest at the window in a bubble, a word, the slip of what went
//   out; at a station they stand on the work strip), the tips jar at the
//   window and the manager (popping up a moment on foot as a tip lands);
// - by the manager, his card down the right (./hud/Manager.jsx: start, start
//   as the Owner, the shelf the tips buy from; the apron with a day on);
// - at a station: the work strip low in the middle (./hud/Station.jsx), what's
//   under the pointer beside it, and the station's view fitted to the part
//   of the screen all this leaves free (.tf-free-area, measured and told to
//   the house: ./framing.js); everything else is done by hand in 3D
//   (./worksets.js), each station's sign and gauge in 3D (./stationsigns.js,
//   ./stationmeter.js);
// - the day's end (./hud/Summary.jsx), a card in the middle.
// Keys: F (what's in reach, or a bite), Y by the manager (start as the
// Owner, or hang up the apron), 1–9 (a ticket off the line: the main one, or
// at the plating table into its slot), Enter at the plating table (the
// bell), Backspace at a station (start it again). Esc is the party's (../HeroEntry.jsx): up from the
// table, out of the station.
//
// <TiffinHud party onBusy /> — `party`: the scene's party api (its tiffin's
// peek, act, back and thumb); `onBusy(on)`: whether the house has you (on
// the job, sat, at a station, by the manager): false, true on foot, or
// 'station', 'seat' or 'card' where it holds you still (the party's stick and jump step aside too).

const SIGN_MS = 4500; // (how long the Tiffin Room's sign stays up as a day opens)
const JAR_MS = 3500; // (how long the tips jar pops up as a tip lands, away from the window)
// (a station's verb, and what it's called)
const STATION_REACH = {
  tawa: ['Cook', 'Tawa'],
  steamer: ['Steam', 'Idli'],
  fryer: ['Fry', 'Fryer'],
  stove: ['Cook', 'Stove'],
  plating: ['Plate up', null],
  coffee: ['Brew', 'Coffee'],
};

// what's within reach, as the kit's prompt says it: a verb, and a thing
function reach(near, p) {
  const id = near.id;
  if (id.startsWith('seat:')) return { verb: 'Sit', icon: null };
  if (id === 'manager')
    return p.job
      ? { verb: 'Talk', thing: 'Manager' }
      : {
          verb: p.save.day > 1 ? `Work day ${p.save.day}` : 'Ask for a job',
          thing: 'Manager',
        };
  if (id === 'window') {
    // (an order is taken only from a guest stood at the counter)
    const j = p.job;
    if (!j || j.counter) return { verb: 'Take the order', icon: 'window' };
    return { verb: j.line.length ? `${j.line[0]} is on the way` : 'Nobody at the window', icon: 'window', wait: true };
  }
  if (id.startsWith('station:')) {
    const k = id.slice(8);
    const [verb, thing] = STATION_REACH[k] ?? ['Cook', k];
    return { verb, thing: thing ?? undefined, icon: k };
  }
  return { verb: near.label };
}

export default function TiffinHud({ party, onBusy }) {
  const [p, setP] = useState(null);
  const last = useRef('');
  const latest = useRef(null);
  latest.current = p;
  const act = (id, value) => party?.tiffin?.act(id, value);
  // (the first day's pointer, told what the step wants: ../pointer.js; one function, so the strip's effect runs on a change only)
  const point = useCallback((want) => party?.tiffin?.point?.(want), [party]);
  const pic = (id) => party?.tiffin?.thumb?.(id) ?? '';

  // its view, each frame (only a change is drawn)
  useFrameLoop(() => {
    const v = party?.tiffin?.peek() ?? null;
    const key = v ? JSON.stringify(v, (k, x) => (k === 'rev' ? undefined : typeof x === 'number' ? Math.round(x * 100) / 100 : x)) : '';
    if (key !== last.current) {
      last.current = key;
      setP(v);
    }
  }, Boolean(party));

  // (the house has you on the job, sat, at a station, or stood by the manager with his card up)
  // ('station' or 'seat' when it holds the camera too, 'card' while the day's end is up: the party's
  // stick and jump step aside then, there being nowhere to walk; true on foot)
  const busy = Boolean(p && (p.job || p.mode !== 'walk' || p.near?.id === 'manager')) && (p.mode === 'station' || p.mode === 'seat' ? p.mode : p.job?.summary ? 'card' : true);

  // the free part of the screen, measured as it changes and told to the house (./framing.js)
  const freeRef = useRef(null);
  useEffect(() => {
    const el = freeRef.current;
    const tiffin = party?.tiffin;
    if (!el || !tiffin?.frame || typeof ResizeObserver === 'undefined') return undefined;
    const tell = () => {
      const hud = el.parentElement.getBoundingClientRect();
      const b = el.getBoundingClientRect();
      if (!hud.width || !hud.height) return;
      tiffin.frame({ l: (b.left - hud.left) / hud.width, t: (b.top - hud.top) / hud.height, r: (b.right - hud.left) / hud.width, b: (b.bottom - hud.top) / hud.height });
    };
    const ro = new ResizeObserver(tell);
    ro.observe(el);
    ro.observe(el.parentElement);
    tell();
    return () => {
      ro.disconnect();
      tiffin.frame(null);
    };
  }, [party, p?.mode, p?.job?.station?.kind]);

  // what's under the pointer at a station, named beside it (written through its ref, not React state)
  const tagRef = useRef(null);
  useEffect(() => {
    const move = (e) => {
      const el = tagRef.current;
      if (!el || e.pointerType === 'touch') return;
      el.style.transform = `translate(${e.clientX + 18}px, ${e.clientY + 14}px)`;
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => window.removeEventListener('pointermove', move);
  }, []);

  // the Tiffin Room's sign: up as a day opens, gone after a few seconds
  const dayOn = p?.job && !p.job.summary ? p.job.day : null;
  const [sign, setSign] = useState(false);
  useEffect(() => {
    if (dayOn == null) return undefined;
    setSign(true);
    const off = setTimeout(() => setSign(false), SIGN_MS);
    return () => clearTimeout(off);
  }, [dayOn]);
  // the tips jar: up a moment as a tip lands
  const tips = p?.job?.tips ?? 0;
  const lastTips = useRef(tips);
  const [jar, setJar] = useState(false);
  useEffect(() => {
    const more = tips > lastTips.current;
    lastTips.current = tips;
    if (!more) return undefined;
    setJar(true);
    const off = setTimeout(() => setJar(false), JAR_MS);
    return () => clearTimeout(off);
  }, [tips]);
  useEffect(() => {
    onBusy?.(busy);
  }, [busy, onBusy]);
  useEffect(() => () => onBusy?.(false), [onBusy]);

  // the keys: F, Enter at the plating table and the numbers
  useEffect(() => {
    const down = (e) => {
      const v = latest.current;
      if (!v) return;
      const st = v.job?.station;
      // (Esc, or B through ../../games/PadNavigation.jsx, closes the day's end or the shelf first)
      if (e.key === 'Escape' && (v.job?.summary || v.shelf)) {
        if (v.shelf) act('shelf', false);
        else act('summary');
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'KeyF' && !e.repeat) {
        if (v.mode === 'walk' && v.near) act('near');
        else if (v.guest?.phase === 'eating') act('bite');
        else return;
      } else if (e.code === 'KeyY' && !e.repeat && v.mode === 'walk' && v.near?.id === 'manager') {
        // (by the manager: as the Owner with no day on, the apron hung up with one)
        if (v.job && !v.job.summary) act('quit');
        else if (!v.job && v.save.rank < LAST_RANK) act('owner');
        else return;
      } else if (e.code === 'Enter' && !e.repeat && st?.plating && !e.target?.closest?.('button')) act('bell');
      else if (e.code === 'Backspace' && !e.repeat && st?.scrap) act('scrap');
      else if (/^Digit[1-9]$/.test(e.code) && v.job && !v.job.summary) {
        // (a ticket off the line by its number: the main one, or into the plating table's slot)
        const t = v.job.tickets[Number(e.code.slice(5)) - 1];
        if (!t) return;
        act(st?.plating ? 'plate' : 'main', t.n);
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', down, true);
    return () => window.removeEventListener('keydown', down, true);
  });

  if (!p) return null;
  const j = p.job;
  const day0 = j && !j.summary ? j : null;
  const r = p.mode === 'walk' && p.near ? reach(p.near, p) : null;
  const modal = p.mode === 'seat' && (p.guest?.phase === 'menu' || p.guest?.phase === 'bill');
  const nearKind = p.near?.id === 'window' ? 'window' : p.near?.id?.startsWith('station:') ? p.near.id.slice(8) : null;
  const byManager = p.mode === 'walk' && p.near?.id === 'manager' && !j?.summary;
  // (where you are, for what's shown: the order window and the manager have
  // the tips jar; a station has only its work and the tickets)
  const at = p.mode === 'station' ? 'station' : p.mode === 'walk' && (nearKind === 'window' || p.near?.id === 'manager') ? 'window' : p.mode;
  // (the day's card stands at the top left whenever you're on foot on the job, so the line beside it never moves)
  const day = Boolean(day0) && p.mode === 'walk';
  return (
    <div className="tf-hud hud" data-busy={busy || undefined} data-at={at} data-day={day || undefined} data-job={Boolean(day0) || undefined} data-side={byManager || undefined}>
      {/* (the part of the screen the HUD leaves free: measured, and a station's view fitted into it, ./framing.js) */}
      <div ref={freeRef} className="tf-free-area" aria-hidden="true" />

      {day && (
        <div className="tf-side">
          <DayBar j={day0} act={act} pic={pic} />
        </div>
      )}
      {day0 && <Line j={day0} act={act} pic={pic} at={p.mode === 'station' && day0.station?.plating ? 'plating' : null} waiting={nearKind === 'window' && p.mode === 'walk' ? null : day0.counter} />}

      {/* (the notes, top middle of the free part: the sign as a day opens, the guest's order at the window, a word, what went out;
          none while a card is up in the middle, which they'd stand over) */}
      <div className="tf-notes" hidden={modal || Boolean(j?.summary)}>
        {sign && day0 && <Logo />}
        {day0 && nearKind === 'window' && p.mode === 'walk' && <Asks ids={day0.asks} pic={pic} usual={day0.usual} />}
        {p.toast && (
          <p key={p.toast} className="tf-toast" role="status" aria-live="polite">
            {p.toast}
          </p>
        )}
        {day0 && <Slip slip={day0.slip} pic={pic} />}
      </div>
      {day0 && p.mode === 'walk' && (at === 'window' || jar) && <TipsJar tips={day0.tips} />}

      {/* (down the right by the manager, where the main ticket goes at a station) */}
      {byManager && <Manager p={p} act={act} owner={p.save.rank < LAST_RANK} />}

      {modal && (
        <div className="tf-centre">
          <Seat g={p.guest} act={act} pic={pic} />
        </div>
      )}

      {/* (at a station: the work strip, low in the middle of the free part) */}
      {p.mode === 'station' && day0?.station && (
        <div className="tf-strip">
          <Station key={day0.station.kind} j={day0} act={act} point={point} />
          <StationPad party={party} />
        </div>
      )}
      {p.mode === 'station' && <span ref={tagRef} className="tf-hovertag" aria-hidden="true" data-on={p.hover ? true : undefined}>{p.hover ?? ''}</span>}

      {/* (the foot, one column: what's in reach, or the seat's panel) */}
      {!j?.summary && (
        <div className="tf-foot">
          {r && !byManager && (
            <button type="button" className="tf-prompt" data-wait={r.wait || undefined} aria-disabled={r.wait || undefined} onClick={() => !r.wait && act('near')}>
              {!r.wait && <kbd className="hud-cap tf-key">F</kbd>}
              {r.icon && <StationIcon kind={r.icon} />}
              <span>{r.verb}</span>
              {r.thing && <span className="tf-prompt-thing">{r.thing}</span>}
            </button>
          )}
          {p.mode === 'seat' && p.guest && !modal && <Seat g={p.guest} act={act} pic={pic} />}
        </div>
      )}
      {j?.summary && (
        <div className="tf-centre">
          <Summary s={j.summary} act={act} pic={pic} shelf={<Shop shop={p.shop} next={p.next} day={p.save.day} act={act} bare />} />
        </div>
      )}
    </div>
  );
}
