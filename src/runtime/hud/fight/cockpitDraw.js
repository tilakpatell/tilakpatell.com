// The cockpits' own screens (docs/superpowers/specs/2026-12-17-combat-ux-and-ui-design.md, §4.9): from the seat the
// cockpit's screens carry the fight, so the overlay draws no flanks there. drawPlot and drawPowers fit a
// `draw(ctx, w, h, t)` for src/components/cockpit/kit.js's screen(): the kit's own plot and powers (plot.js,
// powers.js) painted by its one painter in a single tint, the screen's phosphor, fitted to the screen's shape and
// legible at 256 px. A screen has one colour, so state is told by shape and brightness (the faint rest of a share, a
// worn stroke at half its length, a cross for what is out), as the design asks of every state. No words, no font, no
// shadow. Pure but for the context it is handed.
import { paint } from './paint.js';
import { plotOf, PLOT } from './plot.js';
import { powersOf, POWERS } from './powers.js';

const hexRgb = (hex) => {
  const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
};

// every role in the screen's tint; the faint and the track its dimmer shares; the casing the screen's own dark
export const tintLook = (tint, u) => {
  const rgb = hexRgb(tint);
  return {
    u,
    ink: tint,
    full: tint,
    accent: tint,
    warn: tint,
    amber: tint,
    friend: tint,
    faint: `rgb(${rgb} / 0.35)`,
    track: `rgb(${rgb} / 0.25)`,
    casing: 'rgb(0 0 0 / 0.85)',
  };
};

// the unit that makes a drawing of radius `r` units fill the screen's shorter side, and its middle
export const fitOf = (w, h, r) => ({ u: Math.min(w, h) / 2 / r, at: [w / 2, h / 2] });

const clear = (ctx, w, h) => {
  ctx.fillStyle = 'rgb(0 0 0 / 1)';
  ctx.fillRect(0, 0, w, h);
};

// the plot on a screen: state is plotOf's ({ hull, damage, lost, shields, contacts, state })
export const drawPlot = (ctx, w, h, state, tint) => {
  clear(ctx, w, h);
  const { u, at } = fitOf(w, h, PLOT.radar + 2);
  paint(ctx, plotOf(state), tintLook(tint, u), { at, u });
};

// the powers on a screen, a row across it: state is { list, uses, now } for powersOf
export const drawPowers = (ctx, w, h, { list, uses = {}, now = 0 }, tint) => {
  clear(ctx, w, h);
  const row = powersOf(list, { uses, now, hand: 'touch' });
  const across = list.length * POWERS.pitch;
  const u = Math.min(w / across, h / (POWERS.ring * 2 + 6));
  const look = tintLook(tint, u);
  for (const p of row) paint(ctx, p.strokes, look, { at: [w / 2 + p.x * u, h / 2], u });
};
