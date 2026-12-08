import { RiCloseLine, RiNotification3Line } from 'react-icons/ri';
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
// <Station j hover act /> — `j`: the job's peek; `hover`: the name under the
// pointer, or null; `act(id, value)`: the kitchen's act.

export default function Station({ j, hover, act }) {
  const st = j.station;
  const pl = st.plating;
  const slot = pl?.slot != null ? j.tickets.find((t) => t.n === pl.slot) : null;
  return (
    <div className="tf-card tf-station tf-free" aria-label={`The ${st.name}`}>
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
        <p className="tf-carry" aria-label={`${j.hands.length} of 4 on your tray`}>
          Tray {j.hands.length}/4
        </p>
      )}
      <button type="button" className="tf-icon tf-close" aria-label="Step away (Esc)" onClick={() => act('leave')}>
        <RiCloseLine aria-hidden="true" />
      </button>
    </div>
  );
}
