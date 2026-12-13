import { useSyncExternalStore } from 'react';

// What a page's earning says (useEarn.js): a moment's "+40" over the HUD (in the ship's money),
// or a level reached with its title. Always there, empty between notes, so a
// screen reader hears each one as it comes. Given `notes` (usePay's store),
// it reads the note itself, so the page above it isn't re-rendered for one;
// `note`, when there is one (the shipyard's, a page's own), is said first.
const NONE = { subscribe: () => () => {}, get: () => null };

export default function EarnNote({ note = null, notes = NONE }) {
  const earned = useSyncExternalStore(notes.subscribe, notes.get, notes.get);
  const said = note ?? earned;
  return (
    <p className="universe-earn" role="status" data-on={said ? '' : undefined} data-level={said?.level ? '' : undefined}>
      {said && <span key={said.n}>{said.text}</span>}
    </p>
  );
}
