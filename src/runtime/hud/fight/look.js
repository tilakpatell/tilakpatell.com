// The fight's look, one table (docs/superpowers/specs/2026-12-17-combat-ux-and-ui-design.md, §3.4 to §3.6, and its
// first amendment): four colour roles and the warning's lesser, one line, the casing under it, a meter's weights on a
// track, two sizes of type. lookOf() turns it into strings once, when a skin or a setting changes, never inside a draw.
// The sheet (fight.css) carries the same numbers as custom properties; fight.test.js holds the two equal. Pure.

export const LOOK = Object.freeze({
  colour: Object.freeze({
    ink: '255 255 255',
    accent: '#ff6a52',
    warn: '#ff4632',
    amber: '#ffb347',
    friend: '#6dff9a',
  }),
  inkAlpha: 0.86, // (the ink at rest; a name at full ink, a figure at the ink's)
  keel: '3 4 10',
  keelAlpha: 0.7,
  line: 1.5, // (the sight's one stroke, in units)
  casing: 3.5, // (the line and a unit each side: a dark under-stroke, round-ended)
  meter: Object.freeze({ thin: 2, mid: 3, heavy: 4, hair: 1.5 }),
  track: 0.25, // (a meter's track: ink at a quarter)
  faint: 0.3, // (what is shown but not live: the radar's ring, the rest of a share)
  type: Object.freeze({ label: 12, prompt: 16 }),
});

// Each skin's accent and text face, as src/components/universe/skins.css has them on main (--skin-accent, --skin-face);
// never the skin's title or number face. A skin in a fight is four things: these two, its sight's cut and its hull.
const UNIVERS = "'BF Univers', 'Archivo Variable', var(--font-sans)";
export const SKIN_LOOK = Object.freeze({
  xwing: Object.freeze({
    accent: '#7fb2ff',
    face: UNIVERS,
    cut: 'ring',
    hull: 'xwing',
  }),
  falcon: Object.freeze({
    accent: '#ffb347',
    face: UNIVERS,
    cut: 'quad',
    hull: 'falcon',
  }),
  cruiser: Object.freeze({
    accent: '#97ce4c',
    face: 'var(--font-sans)',
    cut: 'round',
    hull: 'cruiser',
  }),
  rv: Object.freeze({
    accent: '#7fd6ff',
    face: "'Courier Prime', var(--font-mono)",
    cut: 'notch',
    hull: 'rv',
  }),
  destroyer: Object.freeze({
    accent: '#ff3b3b',
    face: UNIVERS,
    cut: 'wedge',
    hull: 'destroyer',
  }),
});

// Palettes safe for each kind of colour blindness (the design, §10): the warning, its lesser and the friend moved to
// hues each kind still tells apart; state is told by shape first in every one, as the sight does.
const PALETTES = Object.freeze({
  protan: Object.freeze({
    warn: '#ffd400',
    amber: '#ff8f00',
    friend: '#3ea6ff',
  }),
  deutan: Object.freeze({
    warn: '#ff8f00',
    amber: '#ffd400',
    friend: '#3ea6ff',
  }),
  tritan: Object.freeze({
    warn: '#ff2e63',
    amber: '#ff9f9f',
    friend: '#00c2b2',
  }),
});

const rgba = (rgb, a) => `rgb(${rgb} / ${a})`;

export const lookOf = ({ skin = null, contrast = false, palette = null, scale = 1 } = {}) => {
  if (palette && !PALETTES[palette]) throw new Error(`no palette ${palette}`);
  const s = SKIN_LOOK[skin] ?? null;
  const p = palette ? PALETTES[palette] : LOOK.colour;
  return {
    u: scale,
    ink: rgba(LOOK.colour.ink, contrast ? 1 : LOOK.inkAlpha),
    full: rgba(LOOK.colour.ink, 1),
    faint: rgba(LOOK.colour.ink, LOOK.faint),
    track: rgba(LOOK.colour.ink, LOOK.track),
    casing: rgba(LOOK.keel, contrast ? 1 : LOOK.keelAlpha),
    accent: s?.accent ?? LOOK.colour.accent,
    warn: p.warn,
    amber: p.amber,
    friend: p.friend,
    face: s?.face ?? 'var(--font-sans)',
    cut: s?.cut ?? 'ring',
    hull: s?.hull ?? 'xwing',
    type: { label: LOOK.type.label * scale, prompt: LOOK.type.prompt * scale },
  };
};
