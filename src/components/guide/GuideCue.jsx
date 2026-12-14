// The end of a world's first hint (the few keys to get going): where the
// rest are. The same words in every world, pointing at the one guide.
// `menu`: where the guide's corner is put away and a menu has it (flying on
// a touch screen: the flight menu's Help tab), the cue says the menu.
export default function GuideCue({ touch = false, menu = false }) {
  return touch ? <span className="guide-cue">{menu ? ' · Menu has the rest' : ' · Tap ? for the guide'}</span> : (
    <span className="guide-cue">
      {' · Press '}
      <kbd className="hud-cap">?</kbd> for the guide
    </span>
  );
}
