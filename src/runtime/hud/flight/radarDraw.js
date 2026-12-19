// The radar's picture (FlightHud.jsx's canvas, on both maps): rings at a half and the
// whole range, a wedge for what's ahead, the ship in the middle, and a dot
// per contact (radar.js placed them): red dots for hostiles (bigger when they're
// on you), green diamonds for allies, grey rings for neutrals (glyphOf: the side by
// its shape too), gold the way to go, cyan a pickup, the lock in a white ring; a tick above or below a dot for a contact over or under you;
// the range in the lower part, between the rings (the canvas is clipped to
// its round border, which took a corner's number).
//
// Its face is the page's to choose, by tokens on the canvas (a world's sheet,
// or the universe's skin, universe/skins.css):
//   --radar-face   rings (the default) · reticle · compass · hex · grid ·
//                  spiral · globe · petals · clock · astrolabe · reactor ·
//                  molecule · comic (FACES, below)
//   --radar-ring, --radar-wedge, --radar-ship, --radar-ink, --radar-mark
//                  its lines, the wedge ahead, the ship, the range's
//                  number, and the face's own marks (a compass's north)
//   --radar-sweep  1: a beam turns round it (not with reduced motion)
// The contacts' colours are the same in every face: red is a hostile wherever
// you fly.
//
// It's drawn ~20 times a second, so what doesn't change is worked out once
// per canvas: its size (again when it's resized or the pixel ratio changes),
// its font, its face and the range's text (again when <html>'s attributes
// change: a theme, a mode, a skin). Nothing a draw does asks the page to work
// out its style or layout (the HUD's cost, combat UI): the size is read where
// the canvas is told it was resized, when the layout is already clean, and the
// context's font is set only when the look changes or a resize has cleared it,
// since a canvas's font set in a frame resolves the page's style there and then.
import { prefersReducedMotion } from '../../../lib/hooks';

const INK = { hostile: '#ff5a4a', threat: '#ff3b2f', ally: '#6dff9a', neutral: '#c9d2dc', goal: '#ffd36a', pickup: '#6fe7ff' };
// a contact's shape, its side read without its colour: a foe an inward chevron, an ally a diamond, a goal an amber diamond, a neutral a ring
const GLYPH = { hostile: 'chevron', threat: 'chevron', ally: 'diamond', neutral: 'ring', goal: 'goal' };
export const glyphOf = (kind) => GLYPH[kind] ?? 'dot';
const RINGS = [0.5, 1];
const TAU = Math.PI * 2;
const UP = -Math.PI / 2;
export const RADAR_TILT = 0.72;
export const RADAR_BRACKET_DEG = 15;
const TAN_15 = Math.tan((RADAR_BRACKET_DEG * Math.PI) / 180);
const KEEL = 'rgb(3 4 10 / 0.72)';
const LOOK = { face: 'rings', ring: 'rgba(127,214,255,0.28)', wedge: 'rgba(127,214,255,0.08)', ship: '#e8f4ff', ink: 'rgba(217,243,255,0.9)', mark: '#ffd36a', sweep: false };
const looks = new WeakMap(); // canvas → { size, dpr, font, label, range, dirty, epoch, ...LOOK }

// (one watch on <html> for every radar: a change there may be a new face)
let epoch = 0;
let watching = false;
const watch = () => {
  if (watching) return;
  watching = true;
  if (typeof MutationObserver === 'function' && typeof document !== 'undefined') {
    new MutationObserver(() => epoch++).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-hud-skin', 'data-theme', 'data-mode'],
    });
  }
};

const token = (cs, name, or) => cs.getPropertyValue?.(name)?.trim() || or;
const still = () => prefersReducedMotion(); // (the system's setting or the site's)

const lookOf = (canvas, dpr) => {
  let k = looks.get(canvas);
  if (!k) {
    watch();
    // (its size read once here, the first draw, and after that only as it's told of a resize)
    k = { size: canvas.clientWidth || 132, dpr: 0, font: '', fontSet: false, label: '', range: NaN, dirty: true, epoch: -1, ...LOOK };
    looks.set(canvas, k);
    if (typeof ResizeObserver === 'function')
      new ResizeObserver(() => {
        k.size = canvas.clientWidth || 132;
        k.dirty = true;
      }).observe(canvas);
  }
  if (k.epoch !== epoch) {
    k.epoch = epoch;
    const cs = getComputedStyle(canvas);
    // (12 px: nothing a player reads is under 0.7 rem)
    k.font = `600 12px ${cs.fontFamily || 'monospace'}`;
    k.fontSet = false;
    k.face = FACES[token(cs, '--radar-face', '')] ? token(cs, '--radar-face', '') : LOOK.face;
    k.ring = token(cs, '--radar-ring', LOOK.ring);
    k.wedge = token(cs, '--radar-wedge', LOOK.wedge);
    k.ship = token(cs, '--radar-ship', LOOK.ship);
    k.ink = token(cs, '--radar-ink', LOOK.ink);
    k.mark = token(cs, '--radar-mark', LOOK.mark);
    k.sweep = token(cs, '--radar-sweep', '') === '1' && !still();
  }
  if (k.dirty || k.dpr !== dpr) {
    k.dirty = false;
    k.dpr = dpr;
    const px = Math.round(k.size * dpr);
    if (canvas.width !== px) {
      canvas.width = px;
      canvas.height = px;
      k.fontSet = false; // (a canvas resized has its context's state cleared, the font with it)
    }
  }
  return k;
};

// a ring, or a polygon of `sides` (a hexagon's point up)
const ring = (g, c, r, sides = 0) => {
  g.beginPath();
  if (!sides) g.arc(c, c, r, 0, TAU);
  else {
    for (let i = 0; i <= sides; i++) {
      const a = UP + (i * TAU) / sides;
      if (i) g.lineTo(c + r * Math.cos(a), c + r * Math.sin(a));
      else g.moveTo(c + r * Math.cos(a), c + r * Math.sin(a));
    }
  }
  g.stroke();
};
// a tick on the rim at angle `a`, `len` long, inward
const tick = (g, c, r, a, len) => {
  g.beginPath();
  g.moveTo(c + r * Math.cos(a), c + r * Math.sin(a));
  g.lineTo(c + (r - len) * Math.cos(a), c + (r - len) * Math.sin(a));
  g.stroke();
};
const rings = (g, c, r, sides = 0) => {
  for (let i = 0; i < RINGS.length; i++) ring(g, c, r * RINGS[i], sides);
};

// Each face draws what's under the wedge: its rings and its marks, in
// --radar-ring and --radar-mark (g.strokeStyle is the ring's as it starts).
const FACES = {
  rings: (g, c, r) => rings(g, c, r),
  // a targeting computer's: the cross through the middle, a tick each 15°, longer each 45°
  reticle: (g, c, r, k) => {
    rings(g, c, r);
    g.beginPath();
    g.moveTo(c - r, c);
    g.lineTo(c - 8, c);
    g.moveTo(c + 8, c);
    g.lineTo(c + r, c);
    g.moveTo(c, c - r);
    g.lineTo(c, c - 8);
    g.moveTo(c, c + 8);
    g.lineTo(c, c + r);
    g.stroke();
    for (let i = 0; i < 24; i++) tick(g, c, r, (i * TAU) / 24, i % 6 === 0 ? 7 : 3);
    g.strokeStyle = k.mark;
    g.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.arc(c, c, r - 1, UP + (i * TAU) / 4 - 0.18, UP + (i * TAU) / 4 + 0.18);
      g.stroke();
    }
  },
  // a compass rose: four long points and four short under the rings, north in the mark's colour
  compass: (g, c, r, k) => {
    rings(g, c, r);
    g.save();
    g.globalAlpha = 0.45;
    g.fillStyle = g.strokeStyle;
    g.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = UP + (i * TAU) / 16;
      const len = i % 4 === 0 ? r * 0.92 : i % 2 === 0 ? r * 0.55 : r * 0.14;
      if (i) g.lineTo(c + len * Math.cos(a), c + len * Math.sin(a));
      else g.moveTo(c + len * Math.cos(a), c + len * Math.sin(a));
    }
    g.closePath();
    g.fill();
    g.restore();
    g.fillStyle = k.mark;
    g.beginPath();
    g.moveTo(c, c - r + 1);
    g.lineTo(c - 4, c - r + 9);
    g.lineTo(c + 4, c - r + 9);
    g.closePath();
    g.fill();
  },
  // hexagons for rings, and three spokes through the middle
  hex: (g, c, r, k) => {
    rings(g, c, r, 6);
    g.beginPath();
    for (let i = 0; i < 3; i++) {
      const a = UP + (i * TAU) / 6;
      g.moveTo(c + r * Math.cos(a), c + r * Math.sin(a));
      g.lineTo(c - r * Math.cos(a), c - r * Math.sin(a));
    }
    g.globalAlpha = 0.5;
    g.stroke();
    g.globalAlpha = 1;
    g.strokeStyle = k.mark;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(c + (r - 1) * Math.cos(UP - TAU / 12), c + (r - 1) * Math.sin(UP - TAU / 12));
    g.lineTo(c, c - r + 1);
    g.lineTo(c + (r - 1) * Math.cos(UP + TAU / 12), c + (r - 1) * Math.sin(UP + TAU / 12));
    g.stroke();
  },
  // a handheld's screen: inscribed perspective chords inside the elliptical rim (never a boxy square)
  grid: (g, c, r) => {
    ring(g, c, r);
    g.beginPath();
    for (let i = -1; i <= 1; i++) {
      const off = (i * r) / 2;
      const chord = Math.sqrt(Math.max(0, r * r - off * off));
      g.moveTo(c + off, c - chord);
      g.lineTo(c + off, c + chord);
      g.moveTo(c - chord, c + off);
      g.lineTo(c + chord, c + off);
    }
    g.globalAlpha = 0.45;
    g.stroke();
    g.globalAlpha = 1;
  },
  // a portal's swirl: three arms out from the middle
  spiral: (g, c, r, k) => {
    ring(g, c, r);
    g.strokeStyle = k.mark;
    g.globalAlpha = 0.55;
    for (let arm = 0; arm < 3; arm++) {
      g.beginPath();
      for (let s = 0; s <= 24; s++) {
        const t = s / 24;
        const a = (arm * TAU) / 3 + t * 4.2;
        const d = r * (0.12 + 0.86 * t);
        if (s) g.lineTo(c + d * Math.cos(a), c + d * Math.sin(a));
        else g.moveTo(c + d * Math.cos(a), c + d * Math.sin(a));
      }
      g.stroke();
    }
    g.globalAlpha = 1;
  },
  // a globe: its rim, the equator and two meridians, a tropic each side
  globe: (g, c, r) => {
    ring(g, c, r);
    g.beginPath();
    g.moveTo(c - r, c);
    g.lineTo(c + r, c);
    g.moveTo(c, c - r);
    g.lineTo(c, c + r);
    g.stroke();
    g.beginPath();
    g.ellipse(c, c, r * 0.5, r, 0, 0, TAU);
    g.stroke();
    g.globalAlpha = 0.6;
    g.beginPath();
    g.ellipse(c, c - r * 0.5, r * 0.86, r * 0.12, 0, 0, TAU);
    g.moveTo(c + r * 0.86, c + r * 0.5);
    g.ellipse(c, c + r * 0.5, r * 0.86, r * 0.12, 0, 0, TAU);
    g.stroke();
    g.globalAlpha = 1;
  },
  // a mandala's: dotted rings, eight petals round the inner one
  petals: (g, c, r, k) => {
    g.setLineDash([1.5, 3]);
    rings(g, c, r);
    g.setLineDash([]);
    g.strokeStyle = k.mark;
    g.globalAlpha = 0.6;
    for (let i = 0; i < 8; i++) {
      const a = UP + (i * TAU) / 8;
      g.beginPath();
      g.arc(c + r * 0.72 * Math.cos(a), c + r * 0.72 * Math.sin(a), r * 0.2, a + Math.PI * 0.55, a + Math.PI * 1.45);
      g.stroke();
    }
    g.globalAlpha = 1;
  },
  // a wall clock's: twelve hours round the rim, the quarters long
  clock: (g, c, r) => {
    ring(g, c, r);
    g.setLineDash([2, 3]);
    ring(g, c, r * 0.5);
    g.setLineDash([]);
    g.lineWidth = 1.5;
    for (let i = 0; i < 12; i++) tick(g, c, r, (i * TAU) / 12, i % 3 === 0 ? 8 : 4);
  },
  // an astrolabe's: three rings, a degree scale round the rim (each 10°, the thirties long), a star in the mark's colour
  astrolabe: (g, c, r, k) => {
    for (const f of [1 / 3, 2 / 3, 1]) ring(g, c, r * f);
    for (let i = 0; i < 36; i++) tick(g, c, r, (i * TAU) / 36, i % 3 === 0 ? 6 : 3);
    g.fillStyle = k.mark;
    g.globalAlpha = 0.7;
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = UP + (i * TAU) / 8;
      const len = i % 2 ? r * 0.08 : r * 0.3;
      if (i) g.lineTo(c + len * Math.cos(a), c + len * Math.sin(a));
      else g.moveTo(c + len * Math.cos(a), c + len * Math.sin(a));
    }
    g.closePath();
    g.fill();
    g.globalAlpha = 1;
  },
  // an arc reactor's: two rings, and ten coils between them in the mark's colour
  reactor: (g, c, r, k) => {
    rings(g, c, r);
    g.strokeStyle = k.mark;
    g.lineWidth = 3;
    g.globalAlpha = 0.5;
    for (let i = 0; i < 10; i++) {
      const a = UP + (i * TAU) / 10;
      g.beginPath();
      g.arc(c, c, r * 0.75, a - 0.2, a + 0.2);
      g.stroke();
    }
    g.globalAlpha = 1;
  },
  // a chemist's: the rim, and a benzene ring in the middle, its double bonds drawn in
  molecule: (g, c, r, k) => {
    ring(g, c, r);
    ring(g, c, r * 0.5, 6);
    g.strokeStyle = k.mark;
    g.globalAlpha = 0.6;
    for (let i = 0; i < 6; i += 2) {
      const a = UP + (i * TAU) / 6;
      const b = UP + ((i + 1) * TAU) / 6;
      const d = r * 0.4;
      g.beginPath();
      g.moveTo(c + d * Math.cos(a), c + d * Math.sin(a));
      g.lineTo(c + d * Math.cos(b), c + d * Math.sin(b));
      g.stroke();
    }
    g.globalAlpha = 1;
  },
  // a comic's: the rings inked thick, and speed lines off the rim
  comic: (g, c, r, k) => {
    g.lineWidth = 2.5;
    rings(g, c, r);
    g.strokeStyle = k.mark;
    g.lineWidth = 1.5;
    for (let i = 0; i < 8; i++) tick(g, c, r - 3, UP + TAU / 16 + (i * TAU) / 8, 5);
  },
};
// (the faces whose contacts are squares)
const SQUARE = new Set(['grid']);

const PLATTER = 'rgb(8 14 26 / 0.34)';

// Swept 15-degree side brackets flanking the tilted elliptical radar (casing under, crisp vector line over).
const drawBrackets = (g, c, rx, ry, colour) => {
  const halfH = ry * 0.76;
  const sweep = halfH * TAN_15;
  const lip = Math.max(4, rx * 0.13);
  const gap = Math.max(3, rx * 0.08);
  const trace = () => {
    g.beginPath();
    for (let dir = -1; dir <= 1; dir += 2) {
      const xMid = c + dir * (rx + gap);
      const xTip = c + dir * (rx + gap - sweep);
      const xLip = c + dir * (rx + gap - sweep - lip);
      g.moveTo(xLip, c - halfH);
      g.lineTo(xTip, c - halfH);
      g.lineTo(xMid, c);
      g.lineTo(xTip, c + halfH);
      g.lineTo(xLip, c + halfH);
    }
  };
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = KEEL;
  g.lineWidth = 3.8;
  trace();
  g.stroke();
  g.strokeStyle = colour;
  g.lineWidth = 1.8;
  trace();
  g.stroke();
};

// `points`: radar.js's (a list it keeps, longer than what's in use: `points.n` of them are)
export function drawRadar(canvas, points, { range, dpr = 1, n = points.n ?? points.length } = {}) {
  const g = canvas.getContext('2d');
  if (!g) return;
  const look = lookOf(canvas, dpr);
  const size = look.size;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, size, size);
  const c = size / 2;
  const r = Math.max(12, c - Math.max(8, size * 0.1));
  const ry = r * RADAR_TILT;

  // Tilted elliptical radar plane (0.72 vertical foreshortening for sleek 3D perspective)
  g.save();
  g.translate(c, c);
  g.scale(1, RADAR_TILT);
  g.translate(-c, -c);
  // Subtle dark elliptical platter disc + cased outer rim so the 3D radar reads cleanly over deep black space
  g.fillStyle = PLATTER;
  g.beginPath();
  g.arc(c, c, r, 0, TAU);
  g.fill();
  g.strokeStyle = KEEL;
  g.lineWidth = 3.2;
  g.stroke();
  g.strokeStyle = look.ring;
  g.lineWidth = 1.5;
  FACES[look.face](g, c, r, look);
  // Crisp outer elliptical rim pass
  g.strokeStyle = look.ring;
  g.lineWidth = 1.5;
  g.beginPath();
  g.arc(c, c, r, 0, TAU);
  g.stroke();
  g.lineWidth = 1;
  if (look.sweep) {
    const a = ((typeof performance === 'object' ? performance.now() : Date.now()) / 1400) % TAU;
    g.fillStyle = look.wedge;
    g.beginPath();
    g.moveTo(c, c);
    g.arc(c, c, r, a - 0.6, a);
    g.closePath();
    g.fill();
    g.strokeStyle = look.mark;
    g.globalAlpha = 0.78;
    g.beginPath();
    g.moveTo(c, c);
    g.lineTo(c + r * Math.cos(a), c + r * Math.sin(a));
    g.stroke();
    g.globalAlpha = 1;
  }
  g.fillStyle = look.wedge;
  g.beginPath();
  g.moveTo(c, c);
  g.arc(c, c, r, UP - 0.46, UP + 0.46);
  g.closePath();
  g.fill();
  g.strokeStyle = look.mark;
  g.globalAlpha = 0.56;
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(c, c);
  g.lineTo(c + r * Math.cos(UP - 0.46), c + r * Math.sin(UP - 0.46));
  g.moveTo(c, c);
  g.lineTo(c + r * Math.cos(UP + 0.46), c + r * Math.sin(UP + 0.46));
  g.stroke();
  g.globalAlpha = 1;
  g.restore();

  // Crisp bow 0-degree forward caret at the tilted rim apex
  g.beginPath();
  g.moveTo(c - 3.6, c - ry + 2.8);
  g.lineTo(c, c - ry - 3.0);
  g.lineTo(c + 3.6, c - ry + 2.8);
  g.strokeStyle = KEEL;
  g.lineWidth = 2.8;
  g.stroke();
  g.strokeStyle = look.ship;
  g.lineWidth = 1.5;
  g.stroke();

  // Swept 15-degree cased side brackets flanking the tilted ellipse
  drawBrackets(g, c, r, ry, look.mark);

  // Player ship chevron at platter centre, cased for legibility over bright planets
  g.beginPath();
  g.moveTo(c, c - 4.5);
  g.lineTo(c - 3.5, c + 3.5);
  g.lineTo(c + 3.5, c + 3.5);
  g.closePath();
  g.strokeStyle = KEEL;
  g.lineWidth = 2.6;
  g.stroke();
  g.fillStyle = look.ship;
  g.fill();

  const square = SQUARE.has(look.face);
  for (let i = 0; i < n; i++) {
    const p = points[i];
    const x = c + p.x * r;
    const baseY = c - p.y * ry;
    const stalk = p.up ? Math.max(-11, Math.min(11, p.up * 10)) : 0;
    const y = baseY - stalk;
    const isThreat = p.kind === 'threat';
    const big = isThreat ? 3.8 : 2.8;
    const ink = INK[p.kind] ?? '#fff';
    g.fillStyle = ink;
    g.globalAlpha = p.rim ? 0.78 : p.kind === 'neutral' ? 0.72 : 1;
    // Continuous 3D elevation stalk connecting the tilted elliptical plane footprint directly to the elevated contact
    if (stalk) {
      g.fillRect(x - 2, baseY - 0.5, 4, 1);
      g.fillRect(x - 0.65, Math.min(baseY, y), 1.3, Math.abs(stalk));
    }
    g.beginPath();
    const glyph = glyphOf(p.kind);
    if (glyph === 'chevron' && !square) {
      const vx = c - x;
      const vy = c - y;
      const len = Math.hypot(vx, vy) || 1;
      const ux = vx / len;
      const uy = vy / len;
      const px = -uy;
      const py = ux;
      const s = isThreat ? 5.0 : 4.0;
      g.moveTo(x + ux * s, y + uy * s);
      g.lineTo(x - ux * s * 0.78 + px * s * 0.85, y - uy * s * 0.78 + py * s * 0.85);
      g.lineTo(x - ux * s * 0.25, y - uy * s * 0.25);
      g.lineTo(x - ux * s * 0.78 - px * s * 0.85, y - uy * s * 0.78 - py * s * 0.85);
      g.closePath();
      g.strokeStyle = KEEL;
      g.lineWidth = 2.0;
      g.stroke();
      g.fill();
      if (isThreat) {
        g.strokeStyle = INK.threat;
        g.lineWidth = 1.3;
        g.beginPath();
        g.arc(x, y, s + 2.1, 0, TAU);
        g.stroke();
      }
    } else if (glyph === 'diamond') {
      const d = big + 0.9;
      g.moveTo(x, y - d);
      g.lineTo(x + d, y);
      g.lineTo(x, y + d);
      g.lineTo(x - d, y);
      g.closePath();
      g.fill();
    } else if (glyph === 'goal') {
      const d = 4.2;
      g.moveTo(x, y - d);
      g.lineTo(x + d, y);
      g.lineTo(x, y + d);
      g.lineTo(x - d, y);
      g.closePath();
      g.strokeStyle = KEEL;
      g.lineWidth = 2.8;
      g.stroke();
      g.strokeStyle = INK.goal;
      g.lineWidth = 1.6;
      g.stroke();
      g.beginPath();
      g.arc(x, y, 1.3, 0, TAU);
      g.fill();
    } else if (glyph === 'ring') {
      g.strokeStyle = INK.neutral;
      g.lineWidth = 1.5;
      g.arc(x, y, big, 0, TAU);
      g.stroke();
    } else {
      if (square) g.rect(Math.round(x - big), Math.round(y - big), big * 2, big * 2);
      else g.arc(x, y, big, 0, TAU);
      g.fill();
    }
    if (p.rim) {
      const rx0 = x - c;
      const ry0 = baseY - c;
      const rlen = Math.hypot(rx0, ry0) || 1;
      const ox = rx0 / rlen;
      const oy = ry0 / rlen;
      const tx = -oy;
      const ty = ox;
      const cx0 = x + ox * 4.5;
      const cy0 = y + oy * 4.5;
      g.beginPath();
      g.moveTo(cx0 - ox * 2 + tx * 2.2, cy0 - oy * 2 + ty * 2.2);
      g.lineTo(cx0 + ox * 1.4, cy0 + oy * 1.4);
      g.lineTo(cx0 - ox * 2 - tx * 2.2, cy0 - oy * 2 - ty * 2.2);
      g.strokeStyle = ink;
      g.lineWidth = 1.3;
      g.stroke();
    }
    if (p.lock) {
      const br = big + 4.8;
      const arm = 3.4;
      const traceLock = () => {
        g.beginPath();
        for (const sx of [-1, 1]) {
          for (const sy of [-1, 1]) {
            g.moveTo(x + sx * (br - arm), y + sy * br);
            g.lineTo(x + sx * br, y + sy * br);
            g.lineTo(x + sx * br, y + sy * (br - arm));
          }
        }
      };
      g.globalAlpha = 1;
      g.lineCap = 'square';
      g.strokeStyle = KEEL;
      g.lineWidth = 3.4;
      traceLock();
      g.stroke();
      g.strokeStyle = '#ffb347';
      g.lineWidth = 1.8;
      traceLock();
      g.stroke();
      g.lineCap = 'round';
    }
  }
  g.globalAlpha = 1;
  g.fillStyle = look.ink;
  if (!look.fontSet) {
    g.font = look.font;
    look.fontSet = true;
  }
  if (size >= 96) {
    g.textAlign = 'center';
    g.textBaseline = 'top';
    if (look.range !== range) {
      look.range = range;
      look.label = String(range);
    }
    g.fillText(look.label, c, Math.min(size - 13, Math.round(c + ry + Math.max(7, size * 0.055))));
  }
}

// (for the tests: the faces there are, by name)
export const RADAR_FACES = Object.keys(FACES);
