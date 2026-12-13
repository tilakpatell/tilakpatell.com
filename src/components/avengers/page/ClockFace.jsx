import { handAngle, spoken } from '../clock/rules';

// The clock's face: a dial of sixty, its last quarter lit, and one hand that
// stands as far from midnight as the fronts held put it
// (../clock/rules.js). Drawn in SVG, a plain dial and no one's mark.

const TICKS = Array.from({ length: 60 }, (_, i) => i);

export default function ClockFace({ state, className = '' }) {
  const angle = handAngle(state);
  return (
    <svg className={`dd-clock ${className}`} viewBox="-100 -100 200 200" role="img" aria-label={`The clock: ${spoken(state).toLowerCase()}`}>
      <circle className="dd-clock-rim" r="94" />
      <circle className="dd-clock-rim dd-clock-rim-in" r="86" />
      {/* the last quarter, where the hand lives */}
      <path className="dd-clock-quarter" d="M 0 -86 A 86 86 0 0 0 -86 0" />
      {TICKS.map((i) => {
        const hour = i % 5 === 0;
        const late = i >= 45 || i === 0;
        return <line key={i} className="dd-clock-tick" data-hour={hour ? '' : undefined} data-late={late ? '' : undefined} x1="0" y1="-86" x2="0" y2={hour ? -72 : -79} transform={`rotate(${i * 6})`} />;
      })}
      <path className="dd-clock-midnight" d="M 0 -99 L 5 -91 L 0 -83 L -5 -91 Z" />
      <line className="dd-clock-hour" x1="0" y1="6" x2="0" y2="-46" transform={`rotate(${angle / 12})`} />
      <g className="dd-clock-hand" style={{ transform: `rotate(${angle}deg)` }}>
        <line x1="0" y1="12" x2="0" y2="-76" />
        <circle cx="0" cy="-76" r="2.4" />
      </g>
      <circle className="dd-clock-boss" r="4.5" />
    </svg>
  );
}
