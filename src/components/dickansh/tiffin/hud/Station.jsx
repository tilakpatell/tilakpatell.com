import { RiCloseLine, RiDeleteBin6Line, RiNotification3Line } from 'react-icons/ri';
import { StationIcon } from './icons';

// A station in the free kitchen (../job.js, ../stations/free.js): no step
// row and no buttons for cooking. Everything is out on the worktop in 3D
// (../worksets.js) and done there by hand: poured, spread, dropped, stirred,
// clicked; its gauge stands on the station (../stationmeter.js). Here only
// a small card at the foot, one low row (so the front of the worktop stays
// in sight over it): the station's name, what's under the pointer
// (`hover`, a word), how full your tray is, and the way out (Esc). At the
// plating table, the ticket slot a ticket is dragged into and the bell
// (also in 3D, and Enter) that serves what's plated.
//
// Over the card, the step to do now, in broad words (“Pour the batter”, not
// which), what to look for under it (“once it starts to colour”), and a dot
// for each step, the done ones filled (../stations/guide.js).
//
// <Station j hover act /> — `j`: the job's peek; `hover`: the name under the
// pointer, or null; `act(id, value)`: the kitchen's act.
// Beside the way out, the bin: start the station again (what's on it thrown
// away; at the plating table, the plates off and their food kept), shown
// only when there's something to throw away (Backspace, or View/Share).


export default function Station({ j, hover, act }) {
  const st = j.station;
  const pl = st.plating;
  const slot = pl?.slot != null ? j.tickets.find((t) => t.n === pl.slot) : null;
  return (
    <div className="tf-card tf-station tf-free" aria-label={`The ${st.name}`}>
      {st.guide && <Guide guide={st.guide} />}
      <p className="tf-now">
        <StationIcon kind={st.kind} /> {st.name}
      </p>
      <p className="tf-hover" aria-live="polite">
        {hover ?? ' '}
      </p>
      {pl ? (
        <div className="tf-slot-zone" data-drop="slot" data-full={slot ? true : undefined}>
          <p className="tf-slot-hint">{slot ? `Ticket ${slot.n} · ${slot.name}` : 'Drag a ticket here'}</p>
          <button type="button" className="tf-bell" onClick={() => act('bell')} disabled={!slot || !pl.plates} aria-label="Ring the bell to serve (Enter)">
            <RiNotification3Line aria-hidden="true" />
            <span>Serve</span>
          </button>
        </div>
      ) : (
        <p className="tf-carry" aria-label={`${j.hands.length} of ${j.tray ?? 4} on your tray`}>
          Tray {j.hands.length}/{j.tray ?? 4}
        </p>
      )}
      {st.scrap && (
        <button type="button" className="tf-icon tf-scrap" aria-label={pl ? 'Take the plates off (Backspace)' : 'Throw it away and start again (Backspace)'} title={pl ? 'Take the plates off' : 'Start again'} onClick={() => act('scrap')}>
          <RiDeleteBin6Line aria-hidden="true" />
        </button>
      )}
      <button type="button" className="tf-icon tf-close" aria-label="Step away (Esc)" onClick={() => act('leave')}>
        <RiCloseLine aria-hidden="true" />
      </button>
    </div>
  );
}

function Guide({ guide }) {
  const { steps, cues, done, at } = guide;
  const cue = cues?.[at] ?? '';
  return (
    <div className="tf-guide" aria-live="polite" aria-label={`Step ${at + 1} of ${steps.length}: ${steps[at]}${cue ? `, ${cue}` : ''}`}>
      <span className="tf-guide-n" aria-hidden="true">
        {at + 1}/{steps.length}
      </span>
      <span className="tf-guide-say">
        <span className="tf-guide-word">{steps[at]}</span>
        {cue && <span className="tf-guide-cue">{cue}</span>}
      </span>
      <span className="tf-guide-dots" aria-hidden="true">
        {steps.map((w, i) => (
          <i key={w} title={w} data-done={done?.[i] ? true : undefined} data-now={i === at ? true : undefined} />
        ))}
      </span>
    </div>
  );
}
