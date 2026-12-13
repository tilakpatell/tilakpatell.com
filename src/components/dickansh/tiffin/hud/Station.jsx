import { useEffect, useState } from 'react';
import { RiCloseLine, RiDeleteBin6Line, RiHand, RiNotification3Line } from 'react-icons/ri';
import { local } from '../../../../lib/hooks';
import { howTo, seenAfter } from '../firsts';
import { StationIcon } from './icons';

// A station in the free kitchen (../job.js, ../stations/free.js): no buttons
// for cooking. Everything is out on the worktop in 3D (../worksets.js) and
// done there by hand; its gauge stands on the station (../stationmeter.js).
// Here only the work strip, low in the middle of the part of the screen the
// HUD leaves free (../tiffin.css, “the regions”), one card of two rows, the
// same size at every station so nothing in it moves as you go from one to
// the next:
// - the step to do now in broad words (“Pour the batter”, not which), what
//   to look for under it (“once it starts to colour”) and a dot for each
//   step, the done ones filled (../stations/guide.js);
// - the station's name, your tray (or at the plating table the ticket slot
//   a ticket is dragged into, and the bell that serves what's plated, also
//   in 3D and Enter), the bin that starts the station again (shown only
//   when there's something to throw away, Backspace or View/Share; its
//   place kept, so the way out doesn't move) and the way out (Esc).
// What's under the pointer is named beside the pointer (../TiffinHud.jsx).
// The first time at each station, a hand and one line under the step say how
// the hands start there (../firsts.js), until its first step is done once.
//
// <Station j act /> — `j`: the job's peek; `act(id, value)`: the kitchen's act.

export default function Station({ j, act }) {
  const st = j.station;
  const pl = st.plating;
  // (the stations you've started once: the first-time line is theirs no more)
  const [seen, setSeen] = useState(() => local.get(SEEN, []));
  const next = seenAfter(seen, st.kind, st.guide);
  useEffect(() => {
    if (next === seen) return;
    local.set(SEEN, next);
    setSeen(next);
  }, [next, seen]);
  const how = howTo(st.kind, st.guide, seen);
  const slot = pl?.slot != null ? j.tickets.find((t) => t.n === pl.slot) : null;
  return (
    <div className="tf-card tf-work" data-kind={st.kind} aria-label={`The ${st.name}`}>
      <Guide guide={st.guide} how={how} />
      <div className="tf-work-row">
        <p className="tf-now">
          <StationIcon kind={st.kind} /> <span>{st.name}</span>
        </p>
        {pl ? (
          <>
            <div className="tf-slot-zone" data-drop="slot" data-full={slot ? true : undefined}>
              <span className="tf-slot-hint">{slot ? `Ticket ${slot.n} · ${slot.name}` : 'Drag a ticket here'}</span>
            </div>
            <button type="button" className="tf-bell" onClick={() => act('bell')} disabled={!slot || !pl.plates} aria-label="Ring the bell to serve (Enter)">
              <RiNotification3Line aria-hidden="true" />
              <span>Serve</span>
            </button>
          </>
        ) : (
          <p className="tf-carry" aria-label={`${j.hands.length} of ${j.tray ?? 4} on your tray`}>
            <span className="tf-carry-word">Tray</span>
            <span className="tf-carry-dots" aria-hidden="true">
              {Array.from({ length: j.tray ?? 4 }, (_, k) => (
                <i key={k} data-full={k < j.hands.length || undefined} />
              ))}
            </span>
          </p>
        )}
        <button type="button" className="tf-icon tf-scrap" data-off={!st.scrap || undefined} disabled={!st.scrap} aria-hidden={!st.scrap || undefined} tabIndex={st.scrap ? undefined : -1} aria-label={pl ? 'Take the plates off (Backspace)' : 'Throw it away and start again (Backspace)'} title={pl ? 'Take the plates off' : 'Start again'} onClick={() => act('scrap')}>
          <RiDeleteBin6Line aria-hidden="true" />
        </button>
        <button type="button" className="tf-icon tf-close" aria-label="Step away (Esc)" title="Step away (Esc)" onClick={() => act('leave')}>
          <RiCloseLine aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

const SEEN = 'tp-dickansh-tiffin-seen';

function Guide({ guide, how }) {
  if (!guide) return <div className="tf-guide" aria-hidden="true" />;
  const { steps, cues, done, at } = guide;
  const cue = how ?? cues?.[at] ?? '';
  return (
    <div className="tf-guide" data-how={how ? true : undefined} aria-live="polite" aria-label={`Step ${at + 1} of ${steps.length}: ${steps[at]}${cue ? `, ${cue}` : ''}`}>
      <span className="tf-guide-n" aria-hidden="true">
        {how ? <RiHand /> : `${at + 1}/${steps.length}`}
      </span>
      <span className="tf-guide-say">
        <span className="tf-guide-word">{steps[at]}</span>
        <span className="tf-guide-cue">{cue}</span>
      </span>
      <span className="tf-guide-dots" aria-hidden="true">
        {steps.map((w, i) => (
          <i key={w} title={w} data-done={done?.[i] ? true : undefined} data-now={i === at || undefined} />
        ))}
      </span>
    </div>
  );
}
