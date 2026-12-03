import { useEffect, useRef, useState } from 'react';
import { audioContext } from '../../../lib/audio';
import { homeOffer } from './home';

// The nav map's one press for Home, under the ship's status (its own row
// of the side panel, so a phone's chart keeps the status whole): shown to a
// pilot far out who can fly (the rule is chart/home.js's), and always the
// jump. Pressed with the jump ready, it asks for it inside the press, so
// the jump can sound (the page's audioContext()); pressed while the jump
// charges or is jammed, the press waits, saying so, and asks the moment
// it's ready. Either way the press unlocks the sound itself, since a jump
// asked from the effect is outside it. The map closes as the ship goes (the page's travel), and a
// map closed first drops a waiting press: a press again does it again.
// While it waits it's aria-disabled, not disabled, so it keeps the focus
// in the dialog (ChartTools' way). The house .btn, with no rule of its own.
export default function HomeOffer({ ship, canFly, hyper, onHome }) {
  const [asked, setAsked] = useState(false);
  const offer = homeOffer({ ship, canFly, hyper, asked });
  const home = useRef(onHome);
  home.current = onHome;
  // (a waiting press: the jump once it's ready, or dropped once there's no offer)
  useEffect(() => {
    if (offer.go) {
      setAsked(false);
      home.current();
    } else if (!offer.show) setAsked(false);
  }, [offer.go, offer.show]);
  if (!offer.show) return null;
  const press = () => {
    if (offer.disabled) return;
    audioContext(); // inside the press, so a jump that waits can still sound
    if (homeOffer({ ship, canFly, hyper, asked: true }).go) home.current();
    else setAsked(true);
  };
  return (
    <button type="button" className="btn btn-ghost navmap-home h-auto w-full whitespace-normal py-2 text-center leading-snug aria-disabled:cursor-default aria-disabled:opacity-70" title={offer.title} aria-disabled={offer.disabled || undefined} onClick={press}>
      {offer.label}
    </button>
  );
}
