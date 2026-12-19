import GuideCue from '../guide/GuideCue';
import { isFirst, pressWords } from '../../lib/viewMode';

// The line on foot, for a while after stepping out (UniverseMap's footHint): the keys, or a
// controller's buttons while one's in use (lib/padInUse.js; footInput.js says what each does),
// and the touch screen's words, which universe.css shows on a coarse pointer in the keys' place.
// In a station there's no gun and no ability: walking, your own eyes and the way back in.
// Aboard your own ship (`aboard`: scene.js's foot 'out' says so) the way back is the turbolift's, or, walking a ship
// from its seat (the Falcon's decks, the RV's coach: aboard/walks.js's `back`), that ship's own seat's (`back`), and P
// says where it goes from the view the walk is on (`back.view`: over the shoulder, P first person; out of the eyes, P
// third person).
// How long it stays (UniverseMap's timer): in a station a short while, the two acts it names being few (the
// journey's J1 and J15: what is over the picture on foot comes and goes; comment 7800143205 on #3001); elsewhere,
// with a gun and abilities to learn, longer.
export const HINT_MS = Object.freeze({ station: 4000, elsewhere: 16000 });

export default function FootHint({ inStation = false, pad = false, aboard = false, back: seat = null }) {
  const back = aboard ? (seat?.keys ?? 'at the turbolift, back to the bridge') : 'at the ship, back in';
  const p = pressWords(seat?.view);
  // (a station's own, not your ship's decks: walking and the way back, nothing else; the guide has the rest)
  const short = inStation && !aboard;
  const keys = pad ? (
    short ? (
      <>
        <kbd className="hud-cap map-key">LS</kbd> walk, <kbd className="hud-cap map-key">X</kbd> {back}
      </>
    ) : inStation ? (
      <>
        <kbd className="hud-cap map-key">LS</kbd> walk, <kbd className="hud-cap map-key">RS</kbd> turn, <kbd className="hud-cap map-key">LT</kbd> run, <kbd className="hud-cap map-key">Y</kbd> {p}, <kbd className="hud-cap map-key">X</kbd> {back}
      </>
    ) : (
      <>
        <kbd className="hud-cap map-key">LS</kbd> walk, <kbd className="hud-cap map-key">RS</kbd> turn, <kbd className="hud-cap map-key">A</kbd> jump, <kbd className="hud-cap map-key">Y</kbd> the other one, <kbd className="hud-cap map-key">X</kbd> at the ship, back in
      </>
    )
  ) : short ? (
    <>
      <kbd className="hud-cap map-key">W</kbd> <kbd className="hud-cap map-key">A</kbd> <kbd className="hud-cap map-key">S</kbd> <kbd className="hud-cap map-key">D</kbd> walk, <kbd className="hud-cap map-key">E</kbd> {back}
    </>
  ) : inStation ? (
    <>
      <kbd className="hud-cap map-key">W</kbd> <kbd className="hud-cap map-key">A</kbd> <kbd className="hud-cap map-key">S</kbd> <kbd className="hud-cap map-key">D</kbd> walk, <kbd className="hud-cap map-key">Shift</kbd> run, <kbd className="hud-cap map-key">P</kbd> {p}, <kbd className="hud-cap map-key">E</kbd> {back}
    </>
  ) : (
    // (the four that matter on foot; the guide has the rest)
    <>
      <kbd className="hud-cap map-key">W</kbd> <kbd className="hud-cap map-key">A</kbd> <kbd className="hud-cap map-key">S</kbd> <kbd className="hud-cap map-key">D</kbd> walk, <kbd className="hud-cap map-key">F</kbd> fire, <kbd className="hud-cap map-key">G</kbd> <kbd className="hud-cap map-key">V</kbd> your abilities (<kbd className="hud-cap map-key">G</kbd> at the ship, back in), <kbd className="hud-cap map-key">Enter</kbd> into the world
    </>
  );
  return (
    <p className="universe-hint">
      <span className="universe-hint-keys">
        {keys}
        <GuideCue />
      </span>
      <span className="universe-hint-touch">
        {aboard ? `Drag to walk, View for ${isFirst(seat?.view) ? 'over the shoulder' : 'your own eyes'}, ${seat?.touch ?? 'Board at the turbolift to go back up'}` : inStation ? 'Drag to walk, Board by the ship to get back in' : 'Drag to walk, Fire to shoot, the two round buttons your abilities, Board to get back in, Enter to go into the world'}
        <GuideCue touch />
      </span>
    </p>
  );
}
