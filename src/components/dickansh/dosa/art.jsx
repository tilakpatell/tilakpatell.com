// The dosa stall's pictures, small SVGs drawn from the state of the dosa
// (./DosaShift.jsx lays them out; ./rules.js keeps the numbers): the tawa
// seen from above with the batter spreading and browning on it, the dosa
// folded with its fillings, the steel bowls of the sides on a banana leaf,
// and the stars. Nothing here keeps state.

import { dosaColor } from './colour';
import { FILLINGS, SIDES, SPREAD } from './rules';

// ── shapes ──
// a pour, round as far as it was swirled: r in viewBox units
function blob(r, even, salt = 1) {
  const wob = (1 - even) * 0.16;
  const pts = [];
  for (let k = 0; k < 64; k++) {
    const a = (k / 64) * Math.PI * 2;
    const q = r * (1 + wob * (Math.sin(a * 3 + salt) * 0.6 + Math.sin(a * 7 + salt * 2) * 0.4));
    pts.push(`${(Math.cos(a) * q).toFixed(1)},${(Math.sin(a) * q).toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
}

// the brown spots, the same every time: [x, y, size] in a unit disc
const SPOTS = Array.from({ length: 34 }, (_, i) => {
  const a = i * 2.39996;
  const d = Math.sqrt((i + 0.5) / 34) * 0.88;
  return [Math.cos(a) * d, Math.sin(a) * d, 0.035 + ((i * 37) % 10) / 260];
});

const spotsFor = (r, cook, color = '#6b3510') => {
  const show = Math.max(0, Math.min(0.75, (cook - 0.22) * 1.6));
  if (!show) return null;
  return SPOTS.map(([x, y, s], i) => <ellipse key={i} cx={x * r} cy={y * r} rx={s * r * 1.4} ry={s * r} fill={color} opacity={show * (0.5 + (i % 3) * 0.2)} transform={`rotate(${(i * 47) % 180} ${x * r} ${y * r})`} />);
};

// the fillings, heaped in the middle: a few pieces of each
function heap(fillings, w, h) {
  const out = [];
  fillings.forEach((f, j) => {
    const c = FILLINGS[f]?.color ?? '#fff';
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4 + j * 1.3;
      const d = ((i * 13 + j * 7) % 10) / 10;
      out.push(<circle key={`${f}${i}`} cx={Math.cos(a) * d * w} cy={Math.sin(a) * d * h} r={f === 'karam' || f === 'podi' ? 2.2 : 3.6} fill={c} stroke="rgb(0 0 0 / 0.18)" strokeWidth="0.6" />);
    }
  });
  return out;
}

// ── the tawa, from above ──
export function Tawa({ made, size = 'regular', cooking = false }) {
  const R = 90;
  const r = made.spread.size * R;
  const color = dosaColor(made.batter, made.cook);
  return (
    <svg className="dosa-tawa-art" viewBox="-100 -100 200 200" aria-hidden="true">
      <defs>
        <radialGradient id="dosa-iron" cx="45%" cy="40%" r="65%">
          <stop offset="0" stopColor="#4a403a" />
          <stop offset="0.7" stopColor="#221b18" />
          <stop offset="1" stopColor="#0e0a09" />
        </radialGradient>
        <radialGradient id="dosa-ghee" cx="40%" cy="35%" r="60%">
          <stop offset="0" stopColor="#fff6c8" stopOpacity="0.9" />
          <stop offset="1" stopColor="#ffd75a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle r="98" fill="#0b0807" />
      <circle r="95" fill="url(#dosa-iron)" stroke="#5b4e46" strokeWidth="1.5" />
      <circle r={SPREAD[size] * R} fill="none" stroke="#ffd98a" strokeOpacity="0.55" strokeWidth="1.4" strokeDasharray="4 5" />
      {r > 0.5 && (
        <g>
          <path d={blob(r, made.spread.even)} fill={color} stroke={dosaColor(made.batter, made.cook + 0.15)} strokeWidth="2.2" />
          {made.batter === 'rava' && SPOTS.map(([x, y, s], i) => <circle key={`h${i}`} cx={x * r * 0.95} cy={y * r * 0.95} r={s * r * 0.55} fill="#1d1512" opacity="0.55" />)}
          {made.batter === 'pesara' && SPOTS.filter((_, i) => i % 2).map(([x, y], i) => <circle key={`g${i}`} cx={y * r * 0.8} cy={x * r * 0.8} r="1.3" fill="#4f7a24" opacity="0.7" />)}
          {spotsFor(r, made.cook)}
          {made.ghee > 0 && <circle r={r * 0.92} fill="url(#dosa-ghee)" opacity={Math.min(0.75, made.ghee * 0.25)} />}
        </g>
      )}
      {cooking && r > 0.5 && (
        <g className="dosa-steam" stroke="#fff" strokeOpacity="0.35" strokeWidth="3" fill="none" strokeLinecap="round">
          <path d="M-20 10 q -8 -14 0 -26 q 8 -12 0 -26" />
          <path d="M6 4 q -8 -14 0 -26 q 8 -12 0 -26" />
          <path d="M30 14 q -8 -14 0 -26 q 8 -12 0 -26" />
        </g>
      )}
    </svg>
  );
}

// ── a dosa, folded ──
// in a box of w × h centred on 0, 0
function folded(fold, color, edge, fillings, cook, w, h) {
  if (fold === 'roll') {
    const rw = w * 0.92;
    const rh = h * 0.3;
    return (
      <g>
        <rect x={-rw / 2} y={-rh / 2} width={rw} height={rh} rx={rh / 2} fill={color} stroke={edge} strokeWidth="2" />
        <g transform={`scale(0.92 ${((rh / rw) * 0.85).toFixed(3)})`}>{spotsFor(rw / 2, cook)}</g>
        <ellipse cx={rw / 2 - rh * 0.35} cy="0" rx={rh * 0.3} ry={rh / 2 - 1} fill={edge} />
        {fillings.length > 0 && (
          <g transform={`translate(${rw / 2 - rh * 0.35} 0) scale(0.32)`}>
            {heap(fillings, rh * 0.8, rh * 1.2)}
          </g>
        )}
      </g>
    );
  }
  if (fold === 'cone') {
    const cw = w * 0.5;
    const ch = h * 0.92;
    return (
      <g>
        {fillings.length > 0 && <g transform={`translate(0 ${ch / 2 - 10})`}>{heap(fillings, cw * 0.4, 8)}</g>}
        <path d={`M0 ${-ch / 2} L${cw / 2} ${ch / 2 - 6} Q0 ${ch / 2 + 8} ${-cw / 2} ${ch / 2 - 6} Z`} fill={color} stroke={edge} strokeWidth="2" strokeLinejoin="round" />
        <g transform={`translate(0 ${ch * 0.18}) scale(0.26 0.5)`}>{spotsFor(cw * 0.9, cook)}</g>
        <path d={`M0 ${-ch / 2} L${cw * 0.12} ${ch / 2}`} stroke={edge} strokeWidth="1.5" opacity="0.7" />
      </g>
    );
  }
  if (fold === 'half') {
    const r = Math.min(w / 2, h * 0.9) * 0.95;
    return (
      <g transform={`translate(0 ${-r * 0.35})`}>
        {fillings.length > 0 && <g transform={`translate(0 ${r * 0.02})`}>{heap(fillings, r * 0.7, 6)}</g>}
        <path d={`M${-r} 0 A${r} ${r} 0 0 0 ${r} 0 Z`} fill={color} stroke={edge} strokeWidth="2" />
        <g transform={`translate(0 ${r * 0.4}) scale(1 0.55)`}>{spotsFor(r * 0.7, cook)}</g>
      </g>
    );
  }
  // open: flat, the fillings on top
  const r = Math.min(w, h) * 0.46;
  return (
    <g>
      <circle r={r} fill={color} stroke={edge} strokeWidth="2" />
      {spotsFor(r, cook)}
      {heap(fillings, r * 0.45, r * 0.45)}
    </g>
  );
}

export function Dosa({ made, fold = null, className = 'dosa-folded-art' }) {
  const color = dosaColor(made.batter, made.cook);
  const edge = dosaColor(made.batter, made.cook + 0.15);
  return (
    <svg className={className} viewBox="-80 -60 160 120" aria-hidden="true">
      {folded(fold ?? 'open', color, edge, made.fillings, made.cook, 160, 120)}
    </svg>
  );
}

// the fold buttons' pictures: a golden dosa in each shape, nothing on it
const ICON = { batter: 'rice', cook: 0.5, fillings: [] };
export function FoldIcon({ fold }) {
  return (
    <svg className="dosa-fold-icon" viewBox="-40 -30 80 60" aria-hidden="true">
      {folded(fold, dosaColor('rice', 0.5), dosaColor('rice', 0.65), ICON.fillings, 0, 80, 60)}
    </svg>
  );
}

// ── the sides ──
const FLECKS = {
  coconut: ['#2a1a10', '#3f8a2a'], // mustard seeds, a curry leaf
  gongura: ['#1b2e10', '#5e7a32'],
  tomato: ['#e8664a', '#7d1a0e'],
  avakaya: ['#f0b24a', '#5e140a'], // the mango, the chilli
  sambar: ['#f2c27a', '#7b9a3a'], // the dal, a drumstick
  peanut: ['#a8371c', '#7d5a30'],
};

export function Bowl({ side, portion, x = 0, y = 0, r = 22 }) {
  const fill = SIDES[side].color;
  const level = [0, 0.55, 0.74, 0.9][portion] ?? 0;
  const [a, b] = FLECKS[side];
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cy="3" rx={r + 2} ry={r * 0.92 + 2} fill="rgb(0 0 0 / 0.28)" />
      <circle r={r} fill="#aeb3b8" />
      <circle r={r * 0.88} fill="#d7dade" />
      <circle r={r * 0.8} fill="#9aa0a6" />
      {level > 0 && (
        <g>
          <circle r={r * 0.8 * level} fill={fill} />
          {[0, 1, 2, 3, 4].map((i) => (
            <circle key={i} cx={Math.cos(i * 2.5) * r * 0.4 * level} cy={Math.sin(i * 2.5) * r * 0.4 * level} r={i % 2 ? 1.6 : 1.1} fill={i % 2 ? b : a} />
          ))}
          <ellipse cx={-r * 0.25 * level} cy={-r * 0.3 * level} rx={r * 0.22 * level} ry={r * 0.1 * level} fill="#fff" opacity="0.28" />
        </g>
      )}
    </g>
  );
}

// the plate: a banana leaf, the dosa on it and the sides round it
export function Plate({ made, fold, sides }) {
  const ids = Object.keys(SIDES);
  return (
    <svg className="dosa-plate-art" viewBox="0 0 320 200" aria-hidden="true">
      <path d="M10 112 Q40 18 170 20 Q296 22 312 96 Q300 186 160 188 Q26 186 10 112 Z" fill="#2f7d32" stroke="#1f5a22" strokeWidth="2" />
      <path d="M18 108 Q160 96 306 98" stroke="#a8d27a" strokeWidth="2.4" fill="none" opacity="0.8" />
      {Array.from({ length: 9 }, (_, i) => (
        <path key={i} d={`M${46 + i * 30} ${103 - i * 0.6} q 10 -36 26 -66 M${46 + i * 30} ${103 - i * 0.6} q 10 36 24 70`} stroke="#5aa64a" strokeWidth="1" fill="none" opacity="0.45" />
      ))}
      <g transform="translate(118 104) scale(1.05)">{folded(fold ?? 'open', dosaColor(made.batter, made.cook), dosaColor(made.batter, made.cook + 0.15), made.fillings, made.cook, 160, 120)}</g>
      {ids.map((s, i) => (
        <Bowl key={s} side={s} portion={sides[s] ?? 0} x={238 + (i % 2) * 44} y={46 + Math.floor(i / 2) * 52} r={19} />
      ))}
    </svg>
  );
}

// ── the stars ──
export function Stars({ n, of = 5 }) {
  return (
    <span className="dosa-stars" role="img" aria-label={`${n} of ${of} stars`}>
      {Array.from({ length: of }, (_, i) => (
        <span key={i} aria-hidden="true" data-on={i < n || undefined}>
          ★
        </span>
      ))}
    </span>
  );
}
