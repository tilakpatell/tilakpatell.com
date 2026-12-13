// The brief beside the map's loading page, with a ship (LoadingVeil's `brief`): the ship
// you fly, pictured (the flight menu's portrait, on black: universe.css), who
// flies it, and the keys for the first minute, read while there's nothing
// else to do; on a touch screen, the words for the thumbs instead. Every map
// a ship flies wears it (the galaxy's and the Curve's veils too), each with
// its own keys after the throttle and the stick (`keys`: [[caps], what], the
// map's by default) and its own words for the thumbs (`touch`). A file of its
// own, so a page that shows the brief alone (the galaxy's, the Curve's)
// loads neither the chart nor the generator it is drawn from; its look is
// loadingChart.css's.
//
// <ShipBrief ship="xwing" flier={crewById('xwing')} />

import './loadingChart.css';

const MAP_KEYS = [
  [['M'], 'Nav map'],
  [['Esc'], 'Menu'],
];
const MAP_TOUCH = 'Drag to fly · the map and the rest are in the menu, top left';
export default function ShipBrief({ ship, flier, keys = MAP_KEYS, touch = MAP_TOUCH }) {
  return (
    <>
      <p className="universe-brief-kicker">Your ship</p>
      <img className="universe-loading-ship" src={`/menu/ships/${ship}.webp`} alt="" width="480" height="260" decoding="async" />
      <p className="universe-brief-name">{flier.ship}</p>
      <p className="universe-brief-crew">{flier.label}</p>
      <ul className="universe-loading-keys">
        <li>
          <span><kbd className="hud-cap">W</kbd><kbd className="hud-cap">S</kbd></span>Throttle
        </li>
        <li>
          <span><kbd className="hud-cap">←</kbd><kbd className="hud-cap">→</kbd><kbd className="hud-cap">↑</kbd><kbd className="hud-cap">↓</kbd></span>Steer
        </li>
        {keys.map(([caps, what]) => (
          <li key={what}>
            <span>
              {caps.map((c) => (
                <kbd key={c} className="hud-cap">{c}</kbd>
              ))}
            </span>
            {what}
          </li>
        ))}
      </ul>
      <p className="universe-loading-touch">{touch}</p>
    </>
  );
}
