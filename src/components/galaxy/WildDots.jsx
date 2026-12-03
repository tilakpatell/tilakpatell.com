import { memo } from 'react';
import { HIDDEN, hangOf, sideOf } from './labelPlace';
import { FRAME, onSquare } from './mapView';
import { isWild, wildById } from './wilds';
import { wildPaths } from './wildMap';

// The uncharted systems on the galaxy map (wildMap.js; HoloMap.jsx places them). WildDots, in MapSvg's SVG under the
// lanes and the course: every one a dot, one path a colour, a size on the screen whatever the zoom (a stroke's width
// is in the SVG's units, which the stage scales by k: --u undoes that, as galaxy.css's lines have it) and a little
// bigger zoomed in. A memo: it's drawn again only with the map's size, its zoom past a step or the eras' dimming.
// WildNames, over the films' worlds: a button and a name for each one named where labelPlace.js found it room, and
// for the one picked and where you are (its ring, its YOU tag), as a film's world has; the rest are pressed through
// the stage (wildMap.js's wildHands).
const DOT_PX = { far: 1.6, near: 2.6 }; // (a dot's width on the screen: the whole galaxy's, and zoomed in, wildMap.js's WILD_NEAR_AT)

export const WildDots = memo(function WildDots({ boxPx, near, dim }) {
  const w = ((near ? DOT_PX.near : DOT_PX.far) * FRAME.size) / Math.max(1, boxPx);
  return (
    <g className="holomap-wilds" style={{ '--wild-w': w }} data-dim={dim || undefined}>
      {wildPaths().map(({ color, d }) => (
        <path key={color} d={d} stroke={color} />
      ))}
    </g>
  );
});

const stageAt = (p) => {
  const [u, w] = onSquare(p);
  return { left: `${u * 100}%`, top: `${w * 100}%` };
};

export function WildNames({ places, pick, current, dim, onChoose, onHover }) {
  const ids = Object.keys(places).filter((id) => isWild(id) && ((places[id] && places[id] !== HIDDEN) || id === pick || id === current));
  return (
    <ul className="holomap-systems holomap-wild-names" aria-label="Uncharted systems">
      {ids.map((id) => {
        const s = wildById(id);
        if (!s) return null;
        const place = places[id];
        const quiet = !place || place === HIDDEN;
        return (
          <li key={id} style={{ ...stageAt(s.pos), '--c': s.accent }} data-dim={dim || undefined} data-quiet={quiet || undefined} data-place={quiet ? undefined : sideOf(place)} data-hang={quiet ? undefined : hangOf(place)}>
            <button type="button" className="holomap-system" aria-pressed={pick === id} aria-current={id === current ? 'location' : undefined} onClick={() => onChoose(id)} onPointerEnter={(e) => e.pointerType === 'mouse' && onHover(id)} onPointerLeave={() => onHover(null)}>
              <span className="holomap-dot" aria-hidden="true" />
              <span className="holomap-name">
                {id === current && (
                  <b className="holomap-youtag" aria-hidden="true">
                    YOU
                  </b>
                )}
                {s.name}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
