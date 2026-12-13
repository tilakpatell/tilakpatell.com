import GuideCue from '../guide/GuideCue';

// The line on foot, for a while after stepping out (UniverseMap's footHint): the keys, or a
// controller's buttons while one's in use (lib/padInUse.js; footInput.js says what each does),
// and the touch screen's words, which universe.css shows on a coarse pointer in the keys' place.
// In a station there's no gun and no ability: walking, your own eyes and the way back in.
export default function FootHint({ inStation = false, pad = false }) {
  const keys = pad ? (
    inStation ? (
      <>
        <kbd>LS</kbd> walk, <kbd>RS</kbd> turn, <kbd>LT</kbd> run, <kbd>Y</kbd> first person, <kbd>X</kbd> at the ship, back in
      </>
    ) : (
      <>
        <kbd>LS</kbd> walk, <kbd>RS</kbd> turn, <kbd>A</kbd> jump, <kbd>Y</kbd> the other one, <kbd>X</kbd> at the ship, back in
      </>
    )
  ) : inStation ? (
    <>
      <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> walk, <kbd>Shift</kbd> run, <kbd>P</kbd> first person, <kbd>E</kbd> at the ship, back in
    </>
  ) : (
    // (the four that matter on foot; the guide has the rest)
    <>
      <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> walk, <kbd>F</kbd> fire, <kbd>G</kbd> <kbd>V</kbd> your abilities (<kbd>G</kbd> at the ship, back in), <kbd>Enter</kbd> into the world
    </>
  );
  return (
    <p className="universe-hint">
      <span className="universe-hint-keys">
        {keys}
        <GuideCue />
      </span>
      <span className="universe-hint-touch">
        {inStation ? 'Drag to walk, View for your own eyes, Board by the ship to get back in' : 'Drag to walk, Fire to shoot, the two round buttons your abilities, Board to get back in, Enter to go into the world'}
        <GuideCue touch />
      </span>
    </p>
  );
}
