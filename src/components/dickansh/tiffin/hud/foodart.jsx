import { SIDE_SPECS } from '../sides';

// Every ingredient, topping and side as its own little picture, drawn in the
// HUD's cartoon (../tiffin.css: flat fills in a thick chocolate outline), so
// the shelf, the recipe and the tickets say what's what with no words, as a
// counter-service cooking game does: a bottle of oil, a heap of chilli
// powder, a tomato, a drumstick, a katori of chutney. Anything without its
// own is a dab of its colour.
//
// The pictures themselves; ./foodicons.jsx draws one.
// ICONS[id] → its picture (an SVG's insides on a 40 grid); katori(fill,
//   inside), specks(colour, r, points): the shapes, for a side's katori;
// hasFoodIcon(id) → whether it has a picture of its own (or, a side, a katori)

const O = '#3b1d10'; // the outline
const W = 2.2; // its width

// ── the shapes most are made of ──
// a steel katori with something in it, seen from a little above
export const katori = (fill, inside = null) => (
  <>
    <path d="M5 19h30c-1 9-7 14-15 14S6 28 5 19z" fill="#cfd5dc" stroke={O} strokeWidth={W} strokeLinejoin="round" />
    <ellipse cx="20" cy="19" rx="15" ry="5" fill={fill} stroke={O} strokeWidth={W} />
    {inside}
  </>
);
// a heap of it in a katori: a powder, seeds, grains
const heap = (fill, dots = null) =>
  katori(
    fill,
    <>
      <path d="M8 19c3-9 21-9 24 0" fill={fill} stroke={O} strokeWidth={W} strokeLinejoin="round" />
      {dots}
    </>,
  );
// specks over a heap, in a colour
export const specks = (c, r = 1.2, pts = [[14, 15], [19, 12], [24, 15], [17, 17], [22, 18], [27, 18], [12, 18]]) => pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={r} fill={c} />);
// a bottle with a cap
const bottle = (fill, cap) => (
  <>
    <rect x="16" y="3" width="8" height="5" rx="1.5" fill={cap} stroke={O} strokeWidth={W} />
    <path d="M16 8h8v4l4 5v15a3 3 0 0 1-3 3H15a3 3 0 0 1-3-3V17l4-5z" fill={fill} stroke={O} strokeWidth={W} strokeLinejoin="round" />
    <path d="M15 19h3v12h-3z" fill="#fff" opacity="0.45" />
  </>
);
// a jar with a lid
const jar = (fill, lid) => (
  <>
    <rect x="9" y="7" width="22" height="6" rx="2" fill={lid} stroke={O} strokeWidth={W} />
    <rect x="8" y="13" width="24" height="21" rx="5" fill={fill} stroke={O} strokeWidth={W} />
    <path d="M12 17h3v13h-3z" fill="#fff" opacity="0.45" />
  </>
);
// a chilli, in a colour
const chilli = (fill) => (
  <>
    <path d="M10 10c-3 9 2 21 22 24-9-6-13-13-14-22z" fill={fill} stroke={O} strokeWidth={W} strokeLinejoin="round" />
    <path d="M9 11c1-3 4-5 8-4l1 5c-3-1-6-1-9-1z" fill="#3e8a2a" stroke={O} strokeWidth={W} strokeLinejoin="round" />
  </>
);
// a sprig of leaves, in a colour
const sprig = (fill, stem = '#5a7a2a') => (
  <>
    <path d="M8 34C16 24 24 14 32 6" fill="none" stroke={O} strokeWidth={W + 1.4} strokeLinecap="round" />
    <path d="M8 34C16 24 24 14 32 6" fill="none" stroke={stem} strokeWidth={W - 0.6} strokeLinecap="round" />
    {[
      [12, 25, -40],
      [19, 23, 50],
      [18, 16, -40],
      [25, 15, 50],
      [25, 9, -40],
    ].map(([x, y, a], i) => (
      <ellipse key={i} cx={x} cy={y} rx="6" ry="3" fill={fill} stroke={O} strokeWidth={W - 0.4} transform={`rotate(${a} ${x} ${y})`} />
    ))}
  </>
);
// a drumstick of chicken
const drumstick = (
  <>
    <path d="M26 24l6 6" stroke={O} strokeWidth="7" strokeLinecap="round" />
    <path d="M26 24l6 6" stroke="#f6eedd" strokeWidth="3.4" strokeLinecap="round" />
    <circle cx="33" cy="29" r="3" fill="#f6eedd" stroke={O} strokeWidth={W} />
    <circle cx="30" cy="32" r="3" fill="#f6eedd" stroke={O} strokeWidth={W} />
    <path d="M7 15c0-7 8-10 14-7 6 3 8 10 6 15-2 3-6 4-9 3-6-1-11-5-11-11z" fill="#d98a3a" stroke={O} strokeWidth={W} strokeLinejoin="round" />
    <path d="M12 12c2-2 5-2 7-1" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity="0.6" />
  </>
);
const onion = (
  <>
    <path d="M20 5c1 3 2 4 4 5 6 3 9 9 8 15-1 7-6 10-12 10S9 32 8 25c-1-6 2-12 8-15 2-1 3-2 4-5z" fill="#a8466a" stroke={O} strokeWidth={W} strokeLinejoin="round" />
    <path d="M20 12c-3 5-3 15 0 21M20 12c3 5 3 15 0 21" fill="none" stroke="#e7a0bb" strokeWidth="1.5" />
    <path d="M17 35l3 2 3-2" fill="none" stroke={O} strokeWidth="1.6" />
  </>
);

export const ICONS = {
  oil: bottle('#f6c632', '#d8301e'),
  ghee: jar('#f5c542', '#cfd5dc'),
  milk: bottle('#ffffff', '#3d7fe0'),
  water: <path d="M20 4C14 13 9 19 9 25a11 11 0 0 0 22 0c0-6-5-12-11-21z" fill="#6cc4ff" stroke={O} strokeWidth={W} strokeLinejoin="round" />,
  saffron_milk: (
    <>
      <path d="M10 7h20l-3 27H13z" fill="#fff" stroke={O} strokeWidth={W} strokeLinejoin="round" />
      <path d="M11 14h18l-2 19H13z" fill="#f4a338" />
      <path d="M10 7h20l-3 27H13z" fill="none" stroke={O} strokeWidth={W} strokeLinejoin="round" />
      {specks('#d8301e', 1, [[16, 18], [22, 22], [19, 27]])}
    </>
  ),
  mustard: heap('#3a2216', specks('#6b4a2a', 1.1)),
  pepper: heap('#262020', specks('#4a4040', 1.3)),
  cumin: heap('#8a6034', specks('#5a3c22', 1)),
  rava: heap('#f0dfa8', specks('#d8c080', 0.9)),
  pesara: heap('#9cc95a', specks('#5f8f2a', 1)), // (green gram, the pesarattu's batter)
  sugar: heap('#ffffff', specks('#bfe6ff', 1)),
  turmeric: heap('#f2b51b'),
  chilli_powder: heap('#d8301e', specks('#8a1a10', 0.9)),
  karam: heap('#d8301e', specks('#8a1a10', 0.9)),
  podi: heap('#b8652a', specks('#7a3c14', 1)),
  rice: heap('#fbf8ef', specks('#d9d3c0', 0.8)),
  toor_dal: heap('#f2c430', specks('#d89a10', 1.3)),
  fried_onion: heap('#8a4a1a', specks('#c88a3a', 1.2)),
  upma: heap('#f3e3b0', specks('#3e8a2a', 1)),
  peanuts: (
    <>
      {[
        [14, 18, -30],
        [26, 22, 25],
      ].map(([x, y, a], i) => (
        <path key={i} transform={`rotate(${a} ${x} ${y})`} d={`M${x - 4} ${y - 9}c5-3 9 1 7 5-1 2-1 3 0 5 2 4-2 8-7 5-5-3-5-12 0-15z`} fill="#d8a868" stroke={O} strokeWidth={W} strokeLinejoin="round" />
      ))}
    </>
  ),
  rice_dal: katori('#f2ead0', specks('#e0d4b0', 1.1, [[15, 19], [22, 18], [27, 20]])),
  curd: katori('#ffffff'),
  coconut: (
    <>
      <path d="M5 20a15 15 0 0 0 30 0z" fill="#7a4a26" stroke={O} strokeWidth={W} strokeLinejoin="round" />
      <path d="M9 20a11 10 0 0 0 22 0z" fill="#fffaf0" />
      <ellipse cx="20" cy="20" rx="15" ry="4" fill="#fffaf0" stroke={O} strokeWidth={W} />
    </>
  ),
  jaggery: (
    <>
      <path d="M8 16l12-6 12 6v12l-12 6-12-6z" fill="#b8742a" stroke={O} strokeWidth={W} strokeLinejoin="round" />
      <path d="M8 16l12 6 12-6M20 22v12" fill="none" stroke={O} strokeWidth={W - 0.6} strokeLinejoin="round" />
    </>
  ),
  tamarind: (
    <path d="M6 28c2-9 8-17 18-20 4-1 8 1 9 4 1 4-2 6-5 7-7 2-12 7-14 13-1 3-4 4-6 2-1-1-2-3-2-6z" fill="#8a5428" stroke={O} strokeWidth={W} strokeLinejoin="round" />
  ),
  tempering: (
    <>
      <path d="M30 18l7-9" stroke={O} strokeWidth="5" strokeLinecap="round" />
      <path d="M30 18l7-9" stroke="#cfd5dc" strokeWidth="2" strokeLinecap="round" />
      <circle cx="18" cy="22" r="13" fill="#cfd5dc" stroke={O} strokeWidth={W} />
      <circle cx="18" cy="22" r="9" fill="#e8b84a" />
      {specks('#2a1810', 1.2, [[14, 20], [19, 18], [22, 24], [16, 26], [13, 24]])}
      <ellipse cx="20" cy="21" rx="4" ry="2" fill="#3e8a2a" stroke={O} strokeWidth="1.2" transform="rotate(-30 20 21)" />
    </>
  ),
  onion,
  tomato: (
    <>
      <circle cx="20" cy="22" r="13" fill="#e2412f" stroke={O} strokeWidth={W} />
      <path d="M20 11l3-4 1 5 5-1-4 4M20 11l-3-4-1 5-5-1 4 4" fill="#3e8a2a" stroke={O} strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M12 18c1-2 3-3 5-3" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" opacity="0.6" />
    </>
  ),
  green_chilli: chilli('#3f9a2a'),
  chilli: chilli('#3f9a2a'),
  curry_leaves: sprig('#2f7a22'),
  coriander: sprig('#5ab83a', '#7a9a3a'),
  gongura: sprig('#2a5a1a', '#b3122e'),
  brinjal: (
    <>
      <path d="M14 12c-6 4-9 13-5 19 4 5 12 5 18 0 5-5 7-11 4-15-3-3-8-1-11-3-2-1-3-3-6-1z" fill="#5a2a6a" stroke={O} strokeWidth={W} strokeLinejoin="round" />
      <path d="M13 13c3-4 9-5 12-2-3 0-5 1-6 3-2-1-4-1-6-1zM20 10l2-6" fill="#3e8a2a" stroke={O} strokeWidth={W - 0.4} strokeLinejoin="round" strokeLinecap="round" />
      <path d="M12 22c0-3 2-6 4-7" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity="0.5" />
    </>
  ),
  okra: (
    <>
      <path d="M8 31C10 22 18 12 30 6c2 0 3 1 3 3-4 12-12 20-22 24-2 1-3 0-3-2z" fill="#4f9a2a" stroke={O} strokeWidth={W} strokeLinejoin="round" />
      <path d="M11 30c6-7 13-14 20-21" fill="none" stroke="#2f6a1a" strokeWidth="1.6" />
      <path d="M30 6l4-3" stroke={O} strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  ginger_garlic: (
    <>
      <path d="M5 30c1-5 6-7 10-6 3-3 7-2 8 1 3 0 5 2 4 5-1 3-5 4-8 3-4 1-9 1-14-3z" fill="#d8a868" stroke={O} strokeWidth={W} strokeLinejoin="round" />
      <path d="M26 6c1 3 3 4 5 6 3 3 3 9-1 12-3 2-8 2-11 0-4-3-4-9-1-12 2-2 4-3 5-6z" fill="#fbf6ea" stroke={O} strokeWidth={W} strokeLinejoin="round" />
      <path d="M25 11c-2 4-2 9 0 13M27 11c2 4 2 9 0 13" fill="none" stroke="#c9bfa8" strokeWidth="1.4" />
    </>
  ),
  chicken: drumstick,
  kodi: drumstick,
  mutton: (
    <>
      <path d="M6 20c0-8 8-13 17-12 8 1 12 7 11 13-1 7-9 11-17 10S6 27 6 20z" fill="#b8323a" stroke={O} strokeWidth={W} strokeLinejoin="round" />
      <path d="M10 18c3-4 9-6 15-4" fill="none" stroke="#f3d4c8" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="24" cy="22" r="4" fill="#f6eedd" stroke={O} strokeWidth={W} />
    </>
  ),
  fish: (
    <>
      <path d="M4 20c6-8 16-10 24-4l7-6v20l-7-6c-8 6-18 4-24-4z" fill="#7fa8c8" stroke={O} strokeWidth={W} strokeLinejoin="round" />
      <circle cx="11" cy="18" r="1.8" fill={O} />
      <path d="M17 15c2 3 2 7 0 10" fill="none" stroke="#4a7a9a" strokeWidth="1.6" />
    </>
  ),
  prawns: (
    <>
      <path d="M30 12c-6-7-18-6-22 3-4 8 1 17 10 18 5 0 8-3 8-6-4 1-8 0-10-3-2-4 0-9 5-10 4-1 7 1 9-2z" fill="#ff8a5a" stroke={O} strokeWidth={W} strokeLinejoin="round" />
      <path d="M13 13c1 3 0 6-2 8M18 11c1 3 1 6-1 9M23 11c0 3 0 5-2 7" fill="none" stroke="#c84a2a" strokeWidth="1.5" />
      <path d="M30 12l6-5M30 12l6-1" stroke={O} strokeWidth="1.6" strokeLinecap="round" />
    </>
  ),
  masala: katori('#f2b51b', specks('#3e8a2a', 1.3, [[14, 18], [24, 19], [19, 20]])),
  cheese: (
    <>
      <path d="M5 26l26-15 4 4v15H5z" fill="#ffd23a" stroke={O} strokeWidth={W} strokeLinejoin="round" />
      <path d="M5 26h30" stroke={O} strokeWidth={W - 0.6} />
      <circle cx="14" cy="29" r="2" fill="#f2a51b" />
      <circle cx="26" cy="23" r="1.6" fill="#f2a51b" />
      <circle cx="29" cy="30" r="1.4" fill="#f2a51b" />
    </>
  ),
  appadam: (
    <>
      <circle cx="20" cy="20" r="15" fill="#f2d79a" stroke={O} strokeWidth={W} />
      {specks('#d8b06a', 1.8, [[14, 14], [24, 13], [27, 22], [18, 25], [12, 21], [21, 19]])}
    </>
  ),
};

// whether it has a picture of its own (or, a side, a katori of it)
export const hasFoodIcon = (id) => Boolean(ICONS[id] || SIDE_SPECS[id]?.c);

