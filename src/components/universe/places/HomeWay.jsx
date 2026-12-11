import { HOME_WORDS } from '../words';
import { WAYS } from './homeBays';
import './home.css';

// The way in, asked as the ship runs into a home station's bay
// (places/homeBays.js): its two ways side by side, the one you'll take lit
// in the station's colour (the last you took; walking the first time), and
// the key that switches them. E, a controller's X, a click or a tap
// switches; the dock reads it as the ship comes into the mouth. It takes no
// focus from the map (a press on it is the scene's, not the page's).
//
//   <HomeWay way name colour hands onPick />
//     way: 'walk' | 'page'; name: the station's; hands: 'keys' | 'pad' | 'touch'; onPick(way)

export default function HomeWay({ way, name, colour, hands = 'keys', onPick }) {
  return (
    <div className="home-way" role="group" aria-label={HOME_WORDS.ask} style={{ '--look': colour }} data-way={way}>
      <p className="home-way-ask">{HOME_WORDS.landing(name)}</p>
      <div className="home-way-pick">
        {WAYS.map((w) => (
          <button key={w} type="button" aria-pressed={way === w} onPointerDown={(e) => e.preventDefault()} onClick={() => onPick(w)}>
            {HOME_WORDS[w]}
          </button>
        ))}
      </div>
      {hands !== 'touch' && (
        <p className="home-way-keys" aria-hidden="true">
          <kbd className="kbd" data-size="sm">{hands === 'pad' ? 'X' : 'E'}</kbd>
          {HOME_WORDS.switch}
        </p>
      )}
    </div>
  );
}
