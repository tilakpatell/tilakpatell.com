import '../party.css';

// The packs' notices, top centre, where the party's own calls show (a
// summons, the leader on the move: PartyDialog.jsx's PartyCalls): each
// pack's view's `call`, the words and a button for each of its acts.
// PartyHost.jsx puts them in its live region and does what a button asks
// (`onAct(pack id, act)`: an act of the pack's, a place to go to, the Play
// tab opened), so this only draws. One for each pack with something to say,
// in the registry's order: a mate's ping isn't kept back behind how the last
// hunt came out.

export default function PlayCalls({ calls, onAct }) {
  if (!calls?.length) return null;
  return calls.map(({ id, call }) => (
    <div key={`${id}:${call.key}`} className="party-call notice" data-pack={id}>
      <p>{call.text}</p>
      <span className="party-acts">
        {call.acts.map((act) => (
          <button key={act.label} type="button" className={`btn btn-sm ${act.primary ? 'btn-primary' : 'btn-ghost'}`} onClick={() => onAct?.(id, act)}>
            {act.label}
          </button>
        ))}
      </span>
    </div>
  ));
}
