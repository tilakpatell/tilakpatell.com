import { useEffect, useRef, useState } from 'react';
import { RiVipCrownFill } from 'react-icons/ri';
import { useFrameLoop } from '../../../lib/hooks';
import { typing } from '../../games/pad';
import { Asks, DayBar, Logo, TipsJar } from './hud/Job';
import { Line, PlateSlot, Slip } from './hud/Tickets';
import Seat from './hud/Seat';
import Station, { Over } from './hud/Station';
import Summary from './hud/Summary';
import { StationIcon } from './hud/icons';
import { LAST_RANK } from './menu';
import '../../../lib/faces/luckiest-guy.css';
import './tiffin.css';

// What goes over the 3D at the Tiffin Room (./run.js runs it; this reads
// its peek() every frame and sends what you do to its act()), drawn as a
// counter-service cooking game guides a cook, in the Tiffin Room's painted
// style (./tiffin.css): pictures, marks and gauges, a word where a word is
// needed and no sentences (./cues.js says what each mark means).
// - on foot, what's within reach and its key (F);
// - sat at a table (./hud/Seat.jsx): the menu, the order on its way, the
//   plate going down, the bill;
// - on the job (./hud/Job.jsx): its name as the day opens (for a few
//   seconds) and the day's card at the top left, the tips jar, the order of
//   the guest at the window in a bubble; the tickets (./hud/Tickets.jsx):
//   the line of them across the top, one dragged down to be the main ticket
//   (cooked from), dragged into the plating table's slot to plate it, and
//   the slip of what went out. The stations have no buttons: each is a sign
//   in 3D (./stationsigns.js), lit with the dish it wants, walked to; at a
//   station (./hud/Station.jsx) the step to do now and its one control (its
//   gauge is on the station, ./stationmeter.js); the day's end
//   (./hud/Summary.jsx).
// Keys: F (what's in reach, or a bite), Space (hold, stir or cut), Enter (the
// step's end), 1–9 (an option; off a station, a ticket off the line). Esc is the party's (../HeroEntry.jsx): up
// from the table, out of the station.
//
// <TiffinHud party onBusy /> — `party`: the scene's party api (its tiffin's
// peek, act, back and thumb); `onBusy(on)`: whether the house has you (on
// the job, sat, at a station), so the party's own plate can step aside.

const TURN = Math.PI * 2;
const SIGN_MS = 4500; // (how long the Tiffin Room's sign stays up as a day opens)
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
  if (id === 'window') return { verb: 'Take the order', icon: 'window' };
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
  const space = useRef(false);
  const latest = useRef(null);
  latest.current = p;
  const act = (id, value) => party?.tiffin?.act(id, value);
  const pic = (id) => party?.tiffin?.thumb?.(id) ?? '';

  // its view, each frame (only a change is drawn); held Space stirs
  useFrameLoop((ms) => {
    const v = party?.tiffin?.peek() ?? null;
    const c = v?.job?.station?.controls;
    if (space.current && c?.type === 'circle') party.tiffin.act('circle', TURN * 1.2 * (ms / 1000));
    const key = v ? JSON.stringify(v, (k, x) => (k === 'rev' ? undefined : typeof x === 'number' ? Math.round(x * 100) / 100 : x)) : '';
    if (key !== last.current) {
      last.current = key;
      setP(v);
    }
  }, Boolean(party));

  const busy = Boolean(p && (p.job || p.mode !== 'walk'));

  // the Tiffin Room's sign: up as a day opens, gone after a few seconds
  const dayOn = p?.job && !p.job.summary ? p.job.day : null;
  const [sign, setSign] = useState(false);
  useEffect(() => {
    if (dayOn == null) return undefined;
    setSign(true);
    const off = setTimeout(() => setSign(false), SIGN_MS);
    return () => clearTimeout(off);
  }, [dayOn]);
  useEffect(() => {
    onBusy?.(busy);
  }, [busy, onBusy]);
  useEffect(() => () => onBusy?.(false), [onBusy]);

  // the keys: F, Space, Enter and the numbers
  useEffect(() => {
    const down = (e) => {
      const v = latest.current;
      if (!v || typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      const st = v.job?.station;
      const c = st && !st.result ? st.controls : null;
      if (e.code === 'KeyF' && !e.repeat) {
        if (v.mode === 'walk' && v.near) act('near');
        else if (v.guest?.phase === 'eating') act('bite');
        else return;
      } else if (e.code === 'Space' && c) {
        if (!e.repeat) {
          if (c.type === 'hold') act('hold-start');
          if (c.type === 'cut') act('cut');
          if (c.type === 'beat') act('tap', 'pull');
          if (c.moment && !c.moment.done) act('tap', c.moment.id);
          space.current = true;
        }
      } else if (e.code === 'Enter' && c?.next) act('next');
      else if (/^Digit[1-9]$/.test(e.code) && c?.options) {
        const o = c.options[Number(e.code.slice(5)) - 1];
        if (!o) return;
        act('tap', o.id);
      } else if (/^Digit[1-9]$/.test(e.code) && v.job && !v.job.summary && !c) {
        // (a ticket off the line by its number: the main one, or into the plating table's slot)
        const t = v.job.tickets[Number(e.code.slice(5)) - 1];
        if (!t) return;
        act(st?.empty ? 'plate' : 'main', t.n);
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    const up = (e) => {
      if (e.code !== 'Space' || !space.current) return;
      space.current = false;
      const c = latest.current?.job?.station?.controls;
      if (c?.type === 'hold') act('hold-end');
      e.preventDefault();
    };
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
    };
  });

  if (!p) return null;
  const j = p.job;
  const r = p.mode === 'walk' && p.near ? reach(p.near, p) : null;
  const modal = p.mode === 'seat' && (p.guest?.phase === 'menu' || p.guest?.phase === 'bill');
  const nearKind = p.near?.id === 'window' ? 'window' : p.near?.id?.startsWith('station:') ? p.near.id.slice(8) : null;
  return (
    <div className="tf-hud hud" data-busy={busy || undefined} data-job={(j && !j.summary) || undefined} data-sign={(sign && j && !j.summary) || undefined}>
      {p.toast && (
        <p key={p.toast} className="tf-toast" role="status" aria-live="polite">
          {p.toast}
        </p>
      )}

      {j && !j.summary && (
        <>
          <div className="tf-side">
            {sign && <Logo />}
            <DayBar j={j} act={act} />
          </div>
          <Line j={j} act={act} pic={pic} at={p.mode === 'station' && j.station?.empty ? 'plating' : null} />
          <Slip slip={j.slip} pic={pic} />
          <TipsJar tips={j.tips} />
          {nearKind === 'window' && p.mode === 'walk' && <Asks ids={j.asks} pic={pic} />}
        </>
      )}

      {p.mode === 'station' && j?.station && <Over st={j.station} />}
      {modal && <Seat g={p.guest} act={act} pic={pic} />}

      {/* (the foot, one column: what's in reach over the dock, or the seat's or the station's panel) */}
      <div className="tf-foot">
        {r && (
          <div className="tf-reach">
            <button type="button" className="tf-prompt" onClick={() => act('near')}>
              <kbd>F</kbd>
              {r.icon && <StationIcon kind={r.icon} />}
              <span>{r.verb}</span>
              {r.thing && <span className="tf-prompt-thing">{r.thing}</span>}
            </button>
            {/* (at the manager: or straight in as the Owner, everything open) */}
            {p.near.id === 'manager' && !j && p.save.rank < LAST_RANK && (
              <button type="button" className="tf-prompt tf-owner" onClick={() => act('owner')} title="Work a day as the Owner: every dish and every piece of decor open">
                <RiVipCrownFill aria-hidden="true" />
                <span>Start as Owner</span>
              </button>
            )}
          </div>
        )}
        {p.mode === 'seat' && p.guest && !modal && <Seat g={p.guest} act={act} pic={pic} />}
        {p.mode === 'station' && j?.station && (j.station.empty ? <PlateSlot j={j} act={act} /> : <Station st={j.station} act={act} />)}
      </div>
      {j?.summary && <Summary s={j.summary} act={act} pic={pic} />}
    </div>
  );
}
