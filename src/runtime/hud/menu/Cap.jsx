// The cap (the game UI's design, §4.4, A14): one SVG, the skin's cut under its legend. A key or a letter is its
// legend; a shape is drawn; a place is a dot on a diamond of four. By touch none (capOf gives null). An outline cap is
// a refused act's. Sized in the kit's unit: 20 tall, its legend the cap's 12.
//   Cap({ cap, cut = 'square', outline })   cap: cap.js's capOf()
import { CAP_H, capWidth } from './cap.js';

const H = CAP_H;

const body = (w, cut) => {
  if (cut === 'round') return <rect x="0.5" y="0.5" width={w - 1} height={H - 1} rx={H / 2 - 0.5} />;
  if (cut === 'chamfer') return <path d={`M5 0.5H${w - 5}L${w - 0.5} 5V${H - 5}L${w - 5} ${H - 0.5}H5L0.5 ${H - 5}V5Z`} />;
  if (cut === 'wedge') return <path d={`M0.5 0.5H${w - 6}L${w - 0.5} 6V${H - 0.5}H6L0.5 ${H - 6}Z`} />;
  return <rect x="0.5" y="0.5" width={w - 1} height={H - 1} rx="3" />;
};

const SHAPE = {
  cross: 'M6.5 6.5L13.5 13.5M13.5 6.5L6.5 13.5',
  circle: 'M10 5a5 5 0 1 0 0.01 0Z',
  triangle: 'M10 5L15 14H5Z',
  square: 'M5.5 5.5H14.5V14.5H5.5Z',
};
const PLACE = { n: [10, 5], e: [15, 10], s: [10, 15], w: [5, 10] };

export default function Cap({ cap, cut = 'square', outline = false }) {
  if (!cap) return null;
  const w = capWidth(cap);
  return (
    <svg className="hm-cap" viewBox={`0 0 ${w} ${H}`} style={{ width: `calc(var(--hm-u) * ${w})` }} data-outline={outline || undefined} aria-label={cap.text ?? cap.shape ?? cap.place} role="img">
      <g className="hm-c-body">{body(w, cut)}</g>
      {cap.kind === 'text' && (
        <text className="hm-c-text" x={w / 2} y={H / 2} fontSize="12" textAnchor="middle" dominantBaseline="central">
          {cap.text}
        </text>
      )}
      {cap.kind === 'shape' && <path className="hm-c-mark" d={SHAPE[cap.shape]} />}
      {cap.kind === 'place' && Object.entries(PLACE).map(([k, [x, y]]) => <circle key={k} className={k === cap.place ? 'hm-c-mark hm-c-on' : 'hm-c-mark'} cx={x} cy={y} r="2" />)}
    </svg>
  );
}
