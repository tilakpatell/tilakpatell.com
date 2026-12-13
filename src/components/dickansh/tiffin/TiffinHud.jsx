import { useEffect, useRef, useState } from 'react';
import { RiVipCrownFill } from 'react-icons/ri';
import { useFrameLoop } from '../../../lib/hooks';
import { typing } from '../../games/pad';
import { Asks, DayBar, Logo, TipsJar } from './hud/Job';
import { Line, Slip } from './hud/Tickets';
import Seat from './hud/Seat';
import Station from './hud/Station';
import StationPad from './StationPad';
import Summary from './hud/Summary';
import Shop from './hud/Shop';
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
// - on the job (./hud/Job.jsx), each thing only where it's wanted: its name
//   as the day opens (for a few seconds); the day's card at the top left and
//   the tips jar at the order window (and by the manager), the jar popping
//   up a moment wherever you are as a tip lands; the order of the guest at
//   the window in a bubble, once they're stood there; the tickets (./hud/Tickets.jsx):
//   the line of them across the top (first on it, a guest stood at the
//   window to order), one down as the main ticket (cooked from, read in
//   full at a station), dragged into the plating table's slot to plate it, and
//   the slip of what went out; the shelf the tips buy from (./hud/Shop.jsx),
//   at the manager with no day on and on the day's end. The stations have no buttons: each is a sign
//   in 3D (./stationsigns.js), lit with the dish it wants, walked to; at a
//   station everything is done by hand in 3D (./worksets.js), and here only
//   a small card (./hud/Station.jsx): its name, what's under the pointer,
//   your tray, and at the plating table the slot and the bell; the day's
//   end (./hud/Summary.jsx).
// Keys: F (what's in reach, or a bite), 1–9 (a ticket off the line: the
// main one, or at the plating table into its slot), Enter at the plating
// table (the bell), Backspace at a station (start it again). Esc is the party's (../HeroEntry.jsx): up from the
// table, out of the station.
//
// <TiffinHud party onBusy /> — `party`: the scene's party api (its tiffin's
// peek, act, back and thumb); `onBusy(on)`: whether the house has you (on
// the job, sat, at a station): false, true, or 'station' at a station, where
// the party's own rail steps aside too.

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

  const busy = Boolean(p && (p.job || p.mode !== 'walk')) && (p.mode === 'station' ? 'station' : true);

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
      if (!v || typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      const st = v.job?.station;
      if (e.code === 'KeyF' && !e.repeat) {
        if (v.mode === 'walk' && v.near) act('near');
        else if (v.guest?.phase === 'eating') act('bite');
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
  const r = p.mode === 'walk' && p.near ? reach(p.near, p) : null;
  const modal = p.mode === 'seat' && (p.guest?.phase === 'menu' || p.guest?.phase === 'bill');
  const nearKind = p.near?.id === 'window' ? 'window' : p.near?.id?.startsWith('station:') ? p.near.id.slice(8) : null;
  // (where you are, for what's shown: the order window and the manager have
  // the day's card and the tips jar; a station has only its work and the tickets)
  const at = p.mode === 'station' ? 'station' : p.mode === 'walk' && (nearKind === 'window' || p.near?.id === 'manager') ? 'window' : p.mode;
  const day = sign || at === 'window';
  return (
    <div className="tf-hud hud" data-busy={busy || undefined} data-at={at} data-day={(j && !j.summary && day) || undefined} data-job={(j && !j.summary) || undefined} data-sign={(sign && j && !j.summary) || undefined}>
      {p.toast && (
        <p key={p.toast} className="tf-toast" role="status" aria-live="polite">
          {p.toast}
        </p>
      )}

      {j && !j.summary && (
        <>
          {day && (
            <div className="tf-side">
              {sign && <Logo />}
              <DayBar j={j} act={act} pic={pic} />
            </div>
          )}
          <Line j={j} act={act} pic={pic} at={p.mode === 'station' && j.station?.plating ? 'plating' : null} waiting={nearKind === 'window' && p.mode === 'walk' ? null : j.counter} />
          <Slip slip={j.slip} pic={pic} />
          {(at === 'window' || jar) && <TipsJar tips={j.tips} />}
          {nearKind === 'window' && p.mode === 'walk' && <Asks ids={j.asks} pic={pic} usual={j.usual} />}
        </>
      )}

      {modal && <Seat g={p.guest} act={act} pic={pic} />}
      <StationPad party={party} />

      {/* (the foot, one column: what's in reach over the dock, or the seat's or the station's panel) */}
      <div className="tf-foot">
        {/* (at the manager with no day on, the shelf the tips buy from, over the prompt) */}
        {p.mode === 'walk' && p.near?.id === 'manager' && !j && <Shop shop={p.shop} next={p.next} day={p.save.day} act={act} />}
        {r && (
          <div className="tf-reach">
            <button type="button" className="tf-prompt" data-wait={r.wait || undefined} aria-disabled={r.wait || undefined} onClick={() => !r.wait && act('near')}>
              {!r.wait && <kbd>F</kbd>}
              {r.icon && <StationIcon kind={r.icon} />}
              <span>{r.verb}</span>
              {r.thing && <span className="tf-prompt-thing">{r.thing}</span>}
            </button>
            {/* (at the manager: or straight in as the Owner, everything open) */}
            {p.near.id === 'manager' && !j && p.save.rank < LAST_RANK && (
              <button type="button" className="tf-prompt tf-owner" onClick={() => act('owner')} title="Work a day as the Owner: every dish and every piece of decor open">
                <RiVipCrownFill aria-hidden="true" />
                <span>Start as Owner <small>Y/Triangle</small></span>
              </button>
            )}
            {p.near.id === 'manager' && j && !j.summary && <span className="tf-pad-quit">Y/Triangle: hang up apron</span>}
          </div>
        )}
        {p.mode === 'seat' && p.guest && !modal && <Seat g={p.guest} act={act} pic={pic} />}
        {p.mode === 'station' && j?.station && <Station j={j} hover={p.hover ?? null} act={act} />}
      </div>
      {j?.summary && <Summary s={j.summary} act={act} pic={pic} shelf={<Shop shop={p.shop} next={p.next} day={p.save.day} act={act} />} />}
    </div>
  );
}
