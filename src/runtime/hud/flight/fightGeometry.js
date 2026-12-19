// Pure diegetic vector geometry builders for the live combat HUD surface (fightDeck.js):
//   - dressPlotStrokes: reshapes plotOf()'s flat circular radar into a sleek tilted elliptical tactical platter
//     (PLOT_TILT = 0.72) flanked by swept 15-degree side brackets styled to the ship's character look, plus 3D
//     elevation stalks for contacts above/below the ship's plane. Never a boxy square rectangle.
//   - sightArcStrokes: draws segmented vector sight arcs flanking the reticle (4-segment left shields arc,
//     optional heavy-ordnance pips + reload arc, and a faint hairline connector from target mark to lead pip).
//   - threatChevronStrokes: draws directional off-screen enemy threat chevrons hugging the outer reticle ring
//     when hostiles are outside the forward cone (0 extra DOM nodes).
//   - hitConfirmStrokes: draws crisp cased hit, critical and kill-confirm vector ticks on the reticle.
// Every stroke conforms to src/runtime/hud/fight/paint.js's schema and colour roles. Pure, zero DOM.

import { LOOK } from '../fight/look.js';
import { PLOT } from '../fight/plot.js';

export const PLOT_TILT = 0.72;
export const BRACKET_DEG = 15;
const TAN_15 = Math.tan((BRACKET_DEG * Math.PI) / 180);
const LINE = LOOK.line;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const signedBearing = (deg) => {
  const b = ((deg % 360) + 360) % 360;
  return b > 180 ? b - 360 : b;
};

// Swept 15-degree side brackets hugging the left and right flanks of the tilted elliptical plot.
// Top tips angle inward by 15 degrees from vertical, bottom tips return along the same slope,
// with character-specific accents for each playable ship.
function sweptBrackets({ rx, ry, skin, role }) {
  const halfH = ry * 0.76;
  const sweep = halfH * TAN_15; // horizontal inset at top/bottom tips for a true 15-degree sweep
  const lip = 6;
  const out = [];
  for (const dir of [-1, 1]) {
    const xMid = dir * (rx + 5.5);
    const xTip = dir * (rx + 5.5 - sweep);
    const xLip = dir * (rx + 5.5 - sweep - lip);
    // Main swept 15-degree bracket (heavier 2 u stroke for unmistakable legibility over black space)
    out.push({
      role,
      w: 2,
      run: [
        [xLip, -halfH],
        [xTip, -halfH],
        [xMid, 0],
        [xTip, halfH],
        [xLip, halfH],
      ],
      tag: 'bracket',
    });
    if (skin === 'destroyer') {
      // Imperial doubled-edge second hairline outside the swept bracket
      const pad = dir * 3.5;
      out.push({
        role: role === 'warn' ? 'warn' : 'ink',
        w: 1,
        run: [
          [xTip + pad, -halfH * 0.78],
          [xMid + pad, 0],
          [xTip + pad, halfH * 0.78],
        ],
        tag: 'bracket-edge',
      });
    } else if (skin === 'xwing') {
      // Targeting-computer mid-flank aiming tick
      out.push({
        role,
        w: LINE,
        run: [
          [xMid, 0],
          [xMid + dir * 4.5, 0],
        ],
        tag: 'bracket-edge',
      });
    } else if (skin === 'falcon') {
      // Chamfered stencil shoulder ticks
      out.push({
        role: 'ink',
        w: LINE,
        run: [
          [xTip + dir * 2.5, -halfH * 0.45],
          [xMid + dir * 2.5, -halfH * 0.15],
        ],
        tag: 'bracket-edge',
      });
      out.push({
        role: 'ink',
        w: LINE,
        run: [
          [xMid + dir * 2.5, halfH * 0.15],
          [xTip + dir * 2.5, halfH * 0.45],
        ],
        tag: 'bracket-edge',
      });
    } else if (skin === 'rv') {
      // Lab calibration notch at bracket apex
      out.push({
        role: 'ink',
        w: 1,
        run: [
          [xMid - dir * 2.5, -3.5],
          [xMid - dir * 2.5, 3.5],
        ],
        tag: 'bracket-edge',
      });
    }
  }
  return out;
}

const tiltPoint = ([x, y]) => [x, +(y * PLOT_TILT).toFixed(2)];

export function dressPlotStrokes(plotStrokes, { skin = 'xwing', state = 'fight', seat = false, contacts = null } = {}) {
  if (!plotStrokes?.length) return [];
  const rx = PLOT.radar + 2;
  const ry = +(PLOT.radar * PLOT_TILT).toFixed(2);
  const bracketRole = state === 'critical' ? 'warn' : state === 'fight' ? 'accent' : state === 'alert' ? 'ink' : 'faint';
  const rimRole = state === 'critical' || state === 'fight' ? 'ink' : 'faint';
  const out = [];
  let hasRadar = false;

  for (const s of plotStrokes) {
    if (s.tag === 'radar') {
      hasRadar = true;
      if (s.arc) {
        // Outer tilted ellipse + inner 50 % range ellipse + subtle perspective axes (never a boxy square)
        out.push({ role: rimRole, w: 1.75, ellipse: [0, 0, rx, ry], tag: 'radar' });
        out.push({ role: 'faint', w: 1, ellipse: [0, 0, +(rx * 0.56).toFixed(2), +(ry * 0.56).toFixed(2)], tag: 'radar' });
        out.push({
          role: 'track',
          w: 1,
          runs: [
            [[-rx, 0], [rx, 0]],
            [[0, -ry], [0, ry]],
          ],
          tag: 'radar-axis',
        });
      } else if (s.run) {
        out.push({ ...s, role: rimRole, run: s.run.map(([x, y]) => [+(x * (rx / PLOT.radar)).toFixed(2), +(y * PLOT_TILT).toFixed(2)]) });
      }
      continue;
    }
    if (s.tag === 'contact') {
      if (s.runs) out.push({ ...s, runs: s.runs.map((r) => r.map(tiltPoint)) });
      else if (s.run) out.push({ ...s, run: s.run.map(tiltPoint) });
      else if (s.arc) out.push({ ...s, arc: [s.arc[0], +(s.arc[1] * PLOT_TILT).toFixed(2), s.arc[2], s.arc[3], s.arc[4]] });
      else out.push(s);
      continue;
    }
    out.push(s);
  }

  // 3D elevation stalks connecting tilted platter plane to elevated contacts above/below the ship
  if (hasRadar && Array.isArray(contacts)) {
    for (const c of contacts) {
      if (!c?.up) continue;
      const rad = (c.b * Math.PI) / 180;
      const dist = PLOT.shields + 4 + (PLOT.radar - PLOT.shields - 6) * clamp(c.r ?? 0, 0, 1);
      const px = +(dist * Math.sin(rad)).toFixed(2);
      const py = +(-dist * Math.cos(rad) * PLOT_TILT).toFixed(2);
      const stalk = clamp(c.up * 7, -9, 9);
      out.push({
        role: c.side === 'friend' ? 'friend' : c.side === 'foe' ? 'warn' : 'faint',
        w: 1,
        runs: [
          [[px - 2, py], [px + 2, py]],
          [[px, py], [px, +(py - stalk).toFixed(2)]],
        ],
        tag: 'contact-stalk',
      });
    }
  }

  if (hasRadar) {
    out.push(...sweptBrackets({ rx, ry, skin, role: bracketRole }));
  } else if (seat) {
    out.push(...sweptBrackets({ rx: PLOT.shields + 4, ry: PLOT.shields + 4, skin, role: bracketRole }));
  }
  return out;
}

// Segmented vector sight arcs around the reticle (about [0, 0] in sight units):
//   - Left flank (230°..310°, r = 32): 4 segmented shield arcs, filling bottom-to-top, warn under 35 %, dashed at 0
//   - Right flank (50°..130°, r = 32): subtle segmented track when live throttle arc is quiet in fight/critical
//   - Lower flank (154°..206°, r = 36): heavy ordnance round ticks and reload arc when max > 0
//   - Optional hairline connector from locked target to lead pip when separated by > 24 u
export function sightArcStrokes({
  shields = 1,
  throttleActive = false,
  arms = null,
  lock = null,
  lead = null,
  reticle = null,
  u = 1,
  state = 'fight',
} = {}) {
  if (state === 'calm' || state === 'down') return [];
  const out = [];
  const r = 32;
  const s = clamp(shields, 0, 1);

  // 1) Left-side 4-segment shield vector arc (230° bottom-left to 310° top-left; 4 × 17° arcs with 4° gaps)
  const segs = 4;
  const span = 17;
  const gap = 4;
  const start = 230;
  if (s <= 0) {
    out.push({ role: 'warn', w: LINE, arc: [0, 0, r, 230, 310], dash: [3, 3], tag: 'sight-shields' });
  } else {
    const fillRole = s < 0.35 ? 'warn' : 'ink';
    for (let i = 0; i < segs; i++) {
      const a0 = start + i * (span + gap);
      const a1 = a0 + span;
      const segShare = clamp(s * segs - i, 0, 1);
      if (segShare <= 0) {
        out.push({ role: 'track', w: LINE, arc: [0, 0, r, a0, a1], tag: 'sight-shields' });
      } else if (segShare >= 1) {
        out.push({ role: fillRole, w: 2, arc: [0, 0, r, a0, a1], tag: 'sight-shields' });
      } else {
        const mid = +(a0 + span * segShare).toFixed(1);
        out.push({ role: fillRole, w: 2, arc: [0, 0, r, a0, mid], tag: 'sight-shields' });
        out.push({ role: 'track', w: LINE, arc: [0, 0, r, mid, a1], tag: 'sight-shields' });
      }
    }
  }

  // 2) Right-side subtle 4-segment speed balance track when active throttle arc is idle during fight/critical
  if (!throttleActive && (state === 'fight' || state === 'critical')) {
    const rStart = 50;
    for (let i = 0; i < segs; i++) {
      const a0 = rStart + i * (span + gap);
      out.push({ role: 'track', w: 1, arc: [0, 0, r, a0, a0 + span], tag: 'sight-track' });
    }
  }

  // 3) Lower heavy-ordnance pips & reload arc (combat spec §4.5)
  if (arms && arms.max > 0) {
    const maxPips = Math.min(8, Math.round(arms.max));
    const loaded = Math.max(0, Math.min(maxPips, Math.round((arms.ammo / arms.max) * maxPips)));
    const arcSpan = Math.min(52, maxPips * 7);
    const step = maxPips > 1 ? arcSpan / (maxPips - 1) : 0;
    const base = 180 - arcSpan / 2;
    for (let i = 0; i < maxPips; i++) {
      const deg = base + i * step;
      const rad = (deg * Math.PI) / 180;
      const p0 = [+(35 * Math.sin(rad)).toFixed(2), +(-35 * Math.cos(rad)).toFixed(2)];
      const p1 = [+(39 * Math.sin(rad)).toFixed(2), +(-39 * Math.cos(rad)).toFixed(2)];
      out.push({ role: i < loaded ? 'ink' : 'track', w: LINE, run: [p0, p1], tag: 'ordnance-pip' });
    }
    if (arms.filling > 0 && arms.filling < 1) {
      const f = clamp(arms.filling, 0, 1);
      out.push({ role: 'amber', w: LINE, arc: [0, 0, 42, 180 - 24 * f, 180 + 24 * f], tag: 'ordnance-reload' });
    }
  }

  // 4) Faint dashed hairline connector from locked target to lead pip when > 24 u apart (combat spec §4.1)
  if (lock?.on && lead?.on && reticle?.on && u > 0) {
    const lx = (lock.x - reticle.x) / u;
    const ly = (lock.y - reticle.y) / u;
    const px = (lead.x - reticle.x) / u;
    const py = (lead.y - reticle.y) / u;
    const dist = Math.hypot(px - lx, py - ly);
    if (dist > 24 && dist < 420) {
      const ux = (px - lx) / dist;
      const uy = (py - ly) / dist;
      const padStart = Math.min(dist * 0.35, Math.max(12, ((lock.r ?? 20) / u) * 0.55));
      const padEnd = 8;
      if (dist - padStart - padEnd > 6) {
        out.push({
          role: 'faint',
          w: 1,
          run: [
            [+(lx + ux * padStart).toFixed(1), +(ly + uy * padStart).toFixed(1)],
            [+(px - ux * padEnd).toFixed(1), +(py - uy * padEnd).toFixed(1)],
          ],
          dash: [3, 4],
          tag: 'lead-line',
        });
      }
    }
  }

  return out;
}

// Off-screen enemy threat chevrons hugging the outer reticle ring (r = 52 u) for up to 3 closest
// hostiles outside the forward view cone (|bearing| > coneDeg). Cased vector strokes, zero extra DOM.
export function threatChevronStrokes({ contacts = [], state = 'fight', r = 52, coneDeg = 38, max = 3 } = {}) {
  if (state === 'calm' || state === 'down' || !contacts?.length) return [];
  const offCone = [];
  for (const c of contacts) {
    if (c?.side !== 'foe') continue;
    const sb = signedBearing(c.b ?? 0);
    if (Math.abs(sb) <= coneDeg) continue;
    offCone.push({ b: c.b ?? 0, sb, r: clamp(c.r ?? 1, 0, 1) });
  }
  if (!offCone.length) return [];
  offCone.sort((a, b) => a.r - b.r);

  const picked = [];
  for (const cand of offCone) {
    if (picked.length >= max) break;
    if (picked.some((p) => Math.abs(signedBearing(cand.b - p.b)) < 20)) continue;
    picked.push(cand);
  }

  const out = [];
  for (const p of picked) {
    const rad = (p.b * Math.PI) / 180;
    const sin = Math.sin(rad);
    const cos = Math.cos(rad);
    // Outward-pointing directional chevron tip at r + 5, wings at r - 2 spread +/- 5.5 u tangentially
    const tip = [+((r + 5) * sin).toFixed(2), +(-(r + 5) * cos).toFixed(2)];
    const tx = cos;
    const ty = sin;
    const bx = (r - 2) * sin;
    const by = -(r - 2) * cos;
    const left = [+(bx - tx * 5.5).toFixed(2), +(by - ty * 5.5).toFixed(2)];
    const right = [+(bx + tx * 5.5).toFixed(2), +(by + ty * 5.5).toFixed(2)];
    out.push({
      role: p.r < 0.55 || state === 'critical' ? 'warn' : 'amber',
      w: 2,
      run: [left, tip, right],
      tag: 'threat-chevron',
    });
  }
  return out;
}

// Crisp hit-confirm, critical-hit and kill-confirm vector ticks around the reticle (about [0, 0]).
const DIAG = [45, 135, 225, 315];
const CARD = [0, 90, 180, 270];
const radialSeg = (deg, r0, r1) => {
  const rad = (deg * Math.PI) / 180;
  const s = Math.sin(rad);
  const c = -Math.cos(rad);
  return [
    [+(r0 * s).toFixed(2), +(r0 * c).toFixed(2)],
    [+(r1 * s).toFixed(2), +(r1 * c).toFixed(2)],
  ];
};

export function hitConfirmStrokes({ kind = null, state = 'fight' } = {}) {
  if (!kind || state === 'down') return [];
  if (kind === 'kill') {
    return [
      { role: 'warn', w: 2.4, runs: DIAG.map((d) => radialSeg(d, 10, 21)), tag: 'hit-confirm' },
      { role: 'accent', w: 1.8, runs: CARD.map((d) => radialSeg(d, 14, 22)), tag: 'hit-confirm' },
    ];
  }
  if (kind === 'crit') {
    const runs = [];
    for (const d of DIAG) {
      runs.push(radialSeg(d - 5, 10, 17));
      runs.push(radialSeg(d + 5, 10, 17));
    }
    return [{ role: 'accent', w: 2.2, runs, tag: 'hit-confirm' }];
  }
  return [{ role: 'ink', w: 2, runs: DIAG.map((d) => radialSeg(d, 10, 16)), tag: 'hit-confirm' }];
}
