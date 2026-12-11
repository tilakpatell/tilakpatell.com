import { lookOf } from '../market/looks';

// A good's icon: its shape (market/looks.js's SHAPES) drawn in its own
// colour on a 24-unit box, a pure grade with a ring round it. Decorative
// beside the good's name, so hidden from a screen reader.
const SHAPE = {
  ore: <path d="M5 15 8 7l6-2 5 5-1 7-7 3z" />,
  crystal: <path d="M12 2 17 9l-5 13L7 9z" />,
  drop: <path d="M12 3c4 6 6 9 6 12a6 6 0 0 1-12 0c0-3 2-6 6-12z" />,
  cloud: <path d="M7 18a4 4 0 0 1 0-8 5 5 0 0 1 9.5-1.5A4.5 4.5 0 0 1 17 18z" />,
  leaf: <path d="M5 19C5 10 10 5 19 5c0 9-5 14-14 14zm0 0 8-8" />,
  gear: <path d="M10 3h4l.6 2.4 2.2 1.2 2.3-.9 2 3.4-1.8 1.7v2.4l1.8 1.7-2 3.4-2.3-.9-2.2 1.2L14 21h-4l-.6-2.4-2.2-1.2-2.3.9-2-3.4 1.8-1.7v-2.4L2.9 9.1l2-3.4 2.3.9 2.2-1.2zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" />,
  chip: <path d="M7 7h10v10H7zM9 3v4m3-4v4m3-4v4M9 17v4m3-4v4m3-4v4M3 9h4m-4 3h4m-4 3h4m10-6h4m-4 3h4m-4 3h4" />,
  bar: <path d="M3 16 7 9h14l-4 7zM7 9l-1-2h12l1 2" />,
  cell: <path d="M8 5h8v16H8zm2-3h4v3h-4zm3 7-3 5h3l-2 4" />,
  cross: <path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z" />,
  crate: <path d="M4 7l8-4 8 4v10l-8 4-8-4zm0 0 8 4 8-4m-8 4v10" />,
  gem: <path d="M6 4h12l4 5-10 12L2 9zM2 9h20M9 4l3 17 3-17" />,
  shell: <path d="M9 21V10c0-4 3-7 3-7s3 3 3 7v11zm0-4h6" />,
  disc: <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 7a2 2 0 1 0 0 4 2 2 0 0 0 0-4z" />,
  scroll: <path d="M6 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M9 9h7m-7 3h7m-7 3h5" />,
  flame: <path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-3-1-6 1-9z" />,
  swirl: <path d="M12 12a2 2 0 1 1 2-2 4 4 0 1 1-4-4 6 6 0 1 1-6 6" />,
  patch: <path d="M4 8h16v8H4zm4 0v8m8-8v8M11 11h2v2h-2z" />,
  // (a stoppered vial, a jug with its handle, a stick with its smoke)
  vial: <path d="M10 2h4v3h-4zm-1 3h6v4l2 3v8a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-8l2-3zm-2 9h10" />,
  jug: <path d="M8 3h6v3l3 3v11a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V9l2-3zm9 8h2a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-2M6 12h11" />,
  stick: <path d="M5 20 16 9l2 2L7 22zm11-11 1-1m2-3c0-1 1-2 2-2m-4 1c0-1.5 1-2.5 2.5-2.5" />,
};
const LINED = new Set(['chip', 'leaf', 'scroll', 'swirl', 'crate', 'gem', 'cell', 'bar', 'patch', 'shell', 'vial', 'jug', 'stick']);

export default function GoodIcon({ good, size = 22, className = '' }) {
  const look = lookOf(good);
  if (!look) return null;
  const lined = LINED.has(look.shape);
  return (
    <svg className={`good-icon ${className}`.trim()} data-shape={look.shape} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">
      <g fill={lined ? `${look.colour}33` : look.colour} stroke={look.colour} strokeWidth={lined ? 1.6 : 0.8} strokeLinejoin="round" strokeLinecap="round">
        {SHAPE[look.shape]}
      </g>
      {look.grade === 'Pure' && <circle cx="12" cy="12" r="11" fill="none" stroke="#fff" strokeOpacity="0.85" strokeWidth="1" strokeDasharray="2 2" />}
    </svg>
  );
}
