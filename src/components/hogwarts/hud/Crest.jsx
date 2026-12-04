import { HOUSES } from '../rules/sorting';

// Your house’s crest, small (docs/superpowers/specs/2026-12-03-hogwarts-
// houses-design.md): a shield in the house’s two colours, parted by a band,
// the first letter of its beast on it in the house’s second colour. The
// site’s own drawing, nothing borrowed. Used on the points chip and in the
// Menu’s line for your house.
//
//   <Crest house size />   (nothing for no house)

export default function Crest({ house, size = 20 }) {
  const h = HOUSES[house];
  if (!h) return null;
  const [main, second] = h.colours;
  return (
    <svg className="hogwarts-crest" width={size * 0.84} height={size} viewBox="0 0 42 50" aria-hidden="true" focusable="false">
      <path d="M3 3 H39 V24 C39 37 30 44 21 48 C12 44 3 37 3 24 Z" fill={main} stroke={second} strokeWidth="2.4" />
      <path d="M3 18 H39" stroke={second} strokeWidth="3" />
      <text x="21" y="38" textAnchor="middle" fontFamily="Georgia, serif" fontWeight="700" fontSize="16" fill={second}>
        {h.animal[0].toUpperCase()}
      </text>
    </svg>
  );
}
