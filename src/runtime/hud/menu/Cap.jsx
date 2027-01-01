// The cap (the game UI's design, §4.4, A14, A28): one SVG, the skin's cut under its legend. A key or a letter is its
// legend; a shape is drawn; a place is the one in use filled, half again as large, the other three hairline rings. By
// touch none (capOf gives null). An outline cap is a refused act's. The hold (§4.7, A28) is drawn on the cap's own
// outline: its path again in the accent, closing round it from the top, clockwise; nothing grows past the cap. Sized
// in the kit's unit: 20 tall, its legend the cap's 12.
//   Cap({ cap, cut = 'square', outline, hold })   cap: cap.js's capOf();  hold: hold.js's share, 0 to 1, or null
import { CAP_H, capWidth, outlineOf } from './cap.js';

const H = CAP_H;

const SHAPE = {
  cross: 'M6.5 6.5L13.5 13.5M13.5 6.5L6.5 13.5',
  circle: 'M10 5a5 5 0 1 0 0.01 0Z',
  triangle: 'M10 5L15 14H5Z',
  square: 'M5.5 5.5H14.5V14.5H5.5Z',
};
const PLACE = { n: [10, 4.5], e: [15.5, 10], s: [10, 15.5], w: [4.5, 10] };
export const DOT = Object.freeze({ on: 3, off: 2 }); // (the place in use half again as large: A28's fourth mend)

export default function Cap({ cap, cut = 'square', outline = false, hold = null }) {
  if (!cap) return null;
  const w = capWidth(cap);
  const d = outlineOf(w, cut);
  return (
    <svg className="hm-cap" viewBox={`0 0 ${w} ${H}`} style={{ width: `calc(var(--hm-u) * ${w})` }} data-outline={outline || undefined} aria-label={cap.text ?? cap.shape ?? cap.place} role="img">
      <path className="hm-c-body" d={d} />
      {hold != null && <path className="hm-c-hold" d={d} pathLength="1" strokeDasharray={`${Math.max(0, Math.min(1, hold)).toFixed(3)} 1`} />}
      {cap.kind === 'text' && (
        <text className="hm-c-text" x={w / 2} y={H / 2} fontSize="12" textAnchor="middle" dominantBaseline="central">
          {cap.text}
        </text>
      )}
      {cap.kind === 'shape' && <path className="hm-c-mark" d={SHAPE[cap.shape]} />}
      {cap.kind === 'place' && Object.entries(PLACE).map(([k, [x, y]]) => (k === cap.place ? <circle key={k} className="hm-c-on" cx={x} cy={y} r={DOT.on} /> : <circle key={k} className="hm-c-ring" cx={x} cy={y} r={DOT.off} />))}
    </svg>
  );
}
