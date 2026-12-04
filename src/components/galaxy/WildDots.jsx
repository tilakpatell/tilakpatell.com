import { memo, useCallback, useLayoutEffect, useRef } from 'react';
import { HIDDEN, hangOf, sideOf } from './labelPlace';
import { FRAME, onSquare } from './mapView';
import { isWild, wildById } from './wilds';
import { wildPaths } from './wildMap';

// The uncharted systems on the galaxy map (wildMap.js; HoloMap.jsx places them). WildDots, in MapSvg's SVG under the
// lanes and the course: every one a dot, one path a colour a block, a size on the screen whatever the zoom (a stroke's width
// is in the SVG's units, which the stage scales by k: --u undoes that, as galaxy.css's lines have it) and a little
// bigger zoomed in. A memo: it's drawn again only with the map's size, its zoom past a step or the eras' dimming.
// WildNames, over the films' worlds: a button and a name for each one named where labelPlace.js found it room, and
// for the one picked and where you are (its ring, its YOU tag), as a film's world has, each a memo (the map's drawn
// again every second, and with every pan: a name that's where it was isn't); the rest are pressed through the stage
// (wildMap.js's wildHands).
const DOT_PX = { far: 1.6, near: 2.6 }; // (a dot's width on the screen: the whole galaxy's, and zoomed in, wildMap.js's WILD_NEAR_AT)

export const WildDots = memo(function WildDots({ boxPx, near, dim }) {
  const w = ((near ? DOT_PX.near : DOT_PX.far) * FRAME.size) / Math.max(1, boxPx);
  return (
    <g className="holomap-wilds" style={{ '--wild-w': w }} data-dim={dim || undefined}>
      {wildPaths().map(({ key, color, d }) => (
        <path key={key} d={d} stroke={color} />
      ))}
    </g>
  );
});

const stageAt = (p) => {
  const [u, w] = onSquare(p);
  return { left: `${u * 100}%`, top: `${w * 100}%` };
};

const WildName = memo(function WildName({ id, place, picked, here, dim, onChoose, onHover }) {
  const s = wildById(id);
  if (!s) return null;
  const quiet = !place || place === HIDDEN;
  return (
    <li style={{ ...stageAt(s.pos), '--c': s.accent }} data-dim={dim || undefined} data-quiet={quiet || undefined} data-place={quiet ? undefined : sideOf(place)} data-hang={quiet ? undefined : hangOf(place)}>
      <button type="button" className="holomap-system" aria-pressed={picked} aria-current={here ? 'location' : undefined} onClick={() => onChoose(id)} onPointerEnter={(e) => e.pointerType === 'mouse' && onHover(id)} onPointerLeave={() => onHover(null)}>
        <span className="holomap-dot" aria-hidden="true" />
        <span className="holomap-name">
          {here && (
            <b className="holomap-youtag" aria-hidden="true">
              YOU
            </b>
          )}
          {s.name}
        </span>
      </button>
    </li>
  );
});

export function WildNames({ places, pick, current, dim, onChoose, onHover }) {
  // (the page's handlers change every render: the names are handed ones that don't, calling the latest)
  const latest = useRef({ onChoose, onHover });
  useLayoutEffect(() => {
    latest.current = { onChoose, onHover };
  });
  const choose = useCallback((id) => latest.current.onChoose(id), []);
  const hover = useCallback((id) => latest.current.onHover(id), []);
  const ids = Object.keys(places).filter((id) => isWild(id) && ((places[id] && places[id] !== HIDDEN) || id === pick || id === current));
  return (
    <ul className="holomap-systems holomap-wild-names" aria-label="The galaxy’s other systems">
      {ids.map((id) => (
        <WildName key={id} id={id} place={places[id]} picked={id === pick} here={id === current} dim={dim} onChoose={choose} onHover={hover} />
      ))}
    </ul>
  );
}
