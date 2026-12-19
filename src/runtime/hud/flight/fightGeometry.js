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
  const rimRole = state === 'critical' || state === 'fight' ? 'accent' : 'faint';
  const out = [];
  let hasRadar = false;

  for (const s of plotStrokes) {
    if (s.tag === 'radar') {
      hasRadar = true;
      if (s.arc) {
        // Outer tilted ellipse + 66% & 33% concentric range rings + perspective spokes (never a boxy square)
        out.push({ role: rimRole, w: 1.75, ellipse: [0, 0, rx, ry], tag: 'radar' });
        out.push({ role: 'faint', w: 1, ellipse: [0, 0, +(rx * 0.64).toFixed(2), +(ry * 0.64).toFixed(2)], tag: 'radar' });
        out.push({ role: 'track', w: 1, ellipse: [0, 0, +(rx * 0.34).toFixed(2), +(ry * 0.34).toFixed(2)], tag: 'radar-inner' });
        const d45x = +(rx * 0.707).toFixed(2);
        const d45y = +(ry * 0.707).toFixed(2);
        out.push({
          role: 'track',
          w: 1,
          runs: [
            [[-rx, 0], [rx, 0]],
            [[0, -ry], [0, ry]],
            [[-d45x, -d45y], [d45x, d45y]],
            [[d45x, -d45y], [-d45x, d45y]],
          ],
          tag: 'radar-axis',
        });
        // Forward ±26° sensor scan cone wedge projecting ahead from own ship centre
        const coneRad = (26 * Math.PI) / 180;
        const cxL = +(-rx * Math.sin(coneRad)).toFixed(2);
        const cxR = +(rx * Math.sin(coneRad)).toFixed(2);
        const cyF = +(-ry * Math.cos(coneRad)).toFixed(2);
        out.push({
          role: 'amber',
          w: 1.4,
          runs: [
            [[0, 0], [cxL, cyF]],
            [[0, 0], [cxR, cyF]],
            [[cxL, cyF], [0, -ry], [cxR, cyF]],
          ],
          tag: 'radar-cone',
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
      const stalk = clamp(c.up * 8, -11, 11);
      out.push({
        role: c.side === 'friend' ? 'friend' : c.side === 'foe' ? 'warn' : 'faint',
        w: 1.2,
        runs: [
          [[px - 2.5, py], [px + 2.5, py]],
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

// Matching right-flank AAA outer 15-degree wing bracket and weapon energy pip array (zero HTML boxes).
export function rightFlankStrokes({ skin = 'xwing', state = 'fight', arms = null, count = 1 } = {}) {
  if (state === 'calm' || state === 'down') return [];
  const bracketRole = state === 'critical' ? 'warn' : state === 'fight' ? 'accent' : 'ink';
  const halfW = Math.max(44, count * 22 + 16);
  const halfH = 38;
  const sweep = halfH * TAN_15;
  const xMid = halfW + 8;
  const xTip = xMid - sweep;
  const xLip = xTip - 6;
  const out = [
    {
      role: bracketRole,
      w: 2,
      run: [
        [xLip, -halfH],
        [xTip, -halfH],
        [xMid, 0],
        [xTip, halfH],
        [xLip, halfH],
      ],
      tag: 'right-bracket',
    },
  ];
  if (skin === 'destroyer') {
    out.push({
      role: state === 'critical' ? 'warn' : 'ink',
      w: 1,
      run: [
        [xTip + 3.5, -halfH * 0.78],
        [xMid + 3.5, 0],
        [xTip + 3.5, halfH * 0.78],
      ],
      tag: 'right-bracket-edge',
    });
  } else {
    out.push({
      role: bracketRole,
      w: LINE,
      run: [
        [xMid, 0],
        [xMid + 4.5, 0],
      ],
      tag: 'right-bracket-edge',
    });
  }
  // Segmented vertical weapon energy / ordnance capacitor pips (`||||||||||`) right above power rings
  const totalPips = arms && arms.max > 0 ? Math.min(10, Math.max(4, Math.round(arms.max))) : 10;
  const filledPips = arms && arms.max > 0 ? clamp(Math.round((arms.ammo / arms.max) * totalPips), 0, totalPips) : totalPips;
  const pitch = 5.5;
  const startX = -((totalPips - 1) * pitch) / 2;
  const y0 = -24;
  const y1 = -16;
  const litRuns = [];
  const dimRuns = [];
  for (let i = 0; i < totalPips; i++) {
    const px = +(startX + i * pitch).toFixed(1);
    const seg = [[px, y0], [px, y1]];
    if (i < filledPips) litRuns.push(seg);
    else dimRuns.push(seg);
  }
  if (litRuns.length) out.push({ role: arms && arms.max > 0 && filledPips <= 1 ? 'warn' : 'accent', w: 1.8, runs: litRuns, tag: 'weapon-pips' });
  if (dimRuns.length) out.push({ role: 'track', w: 1.2, runs: dimRuns, tag: 'weapon-pips' });
  return out;
}

const polar = (r, deg) => {
  const rad = (deg * Math.PI) / 180;
  return [+(r * Math.sin(rad)).toFixed(2), +(-r * Math.cos(rad)).toFixed(2)];
};

// AAA Squadrons / Battlefront 2 curved dual-arc cockpit sight around [0, 0]:
//   - Left sweeping shield arc (224°..316°, r = arcR): luminous cyan-accent 4-segment shield bar
//     (amber < 50 %, warn < 35 %, dashed warn at 0), outer calibrated graduation ticks and mid notch
//   - Right sweeping weapon/throttle arc (44°..136°, r = arcR): luminous amber-gold energy/throttle bar
//     (warn on boost), symmetrical outer graduation ticks and mid notch
//   - Inner aim-aperture brackets hugging the centre sight ring ([ ( + ) ])
//   - Lower heavy-ordnance pips, reload arc and hairline target-to-lead connector
export function sightArcStrokes({
  shields = 1,
  throttleActive = false,
  speedShare = 0.55,
  boost = false,
  arcR = 122,
  arms = null,
  lock = null,
  lead = null,
  reticle = null,
  u = 1,
  state = 'fight',
} = {}) {
  if (state === 'calm' || state === 'down') return [];
  const out = [];
  const r = clamp(arcR, 52, 148);
  const rOuter = r + 7;
  const rInner = r - 6;
  const s = clamp(shields, 0, 1);

  // 0) Sleek inner aim-aperture flanking brackets hugging the centre reticle
  const rAp = Math.min(30, r * 0.34);
  out.push(
    { role: 'accent', w: 1.5, arc: [0, 0, rAp, 244, 296], tag: 'sight-bracket' },
    { role: 'accent', w: 1.5, arc: [0, 0, rAp, 64, 116], tag: 'sight-bracket' },
  );

  // 1) Left sweeping shield arc (224° bottom-left to 316° top-left; 4 segments + outer scale ticks + inner hairline)
  out.push({ role: 'faint', w: 1, arc: [0, 0, rOuter, 224, 316], tag: 'sight-scale' });
  out.push({ role: 'track', w: 1, arc: [0, 0, rInner, 232, 308], tag: 'sight-scale' });
  const leftTicks = [];
  for (let d = 224; d <= 316; d += 11.5) {
    const major = Math.abs(d - 270) < 1;
    leftTicks.push([polar(rOuter, d), polar(rOuter + (major ? 7 : 3.5), d)]);
  }
  out.push({ role: 'faint', w: 1.2, runs: leftTicks, tag: 'sight-ticks' });

  const segs = 4;
  const span = 20;
  const gap = 4;
  const start = 224;
  if (s <= 0) {
    out.push({ role: 'warn', w: 2.2, arc: [0, 0, r, 224, 316], dash: [3, 3], tag: 'sight-shields' });
  } else {
    const fillRole = s < 0.35 ? 'warn' : s < 0.55 ? 'amber' : 'accent';
    for (let i = 0; i < segs; i++) {
      const a0 = start + i * (span + gap);
      const a1 = a0 + span;
      const segShare = clamp(s * segs - i, 0, 1);
      if (segShare <= 0) {
        out.push({ role: 'track', w: 2, arc: [0, 0, r, a0, a1], tag: 'sight-shields' });
      } else if (segShare >= 1) {
        out.push({ role: fillRole, w: 3.2, arc: [0, 0, r, a0, a1], tag: 'sight-shields' });
      } else {
        const mid = +(a0 + span * segShare).toFixed(1);
        out.push({ role: fillRole, w: 3.2, arc: [0, 0, r, a0, mid], tag: 'sight-shields' });
        out.push({ role: 'track', w: 2, arc: [0, 0, r, mid, a1], tag: 'sight-shields' });
      }
    }
  }

  // 2) Right sweeping weapons / throttle energy arc (136° bottom-right to 44° top-right, luminous amber-gold)
  out.push({ role: 'faint', w: 1, arc: [0, 0, rOuter, 44, 136], tag: 'sight-scale' });
  out.push({ role: 'track', w: 1, arc: [0, 0, rInner, 52, 128], tag: 'sight-scale' });
  const rightTicks = [];
  for (let d = 44; d <= 136; d += 11.5) {
    const major = Math.abs(d - 90) < 1;
    rightTicks.push([polar(rOuter, d), polar(rOuter + (major ? 7 : 3.5), d)]);
  }
  out.push({ role: 'faint', w: 1.2, runs: rightTicks, tag: 'sight-ticks' });

  const energy = arms && arms.max > 0 ? clamp(arms.ammo / arms.max, 0, 1) : clamp(speedShare, 0.15, 1);
  const rRole = boost ? 'warn' : 'amber';
  const rStart = 44;
  for (let i = 0; i < segs; i++) {
    // Bottom-to-top fill along right arc (index 0 at bottom 116..136°, index 3 at top 44..64°)
    const idxFromBottom = segs - 1 - i;
    const a0 = rStart + i * (span + gap);
    const a1 = a0 + span;
    const segShare = clamp(energy * segs - idxFromBottom, 0, 1);
    if (!throttleActive && segShare <= 0) {
      out.push({ role: 'track', w: 1.8, arc: [0, 0, r, a0, a1], tag: 'sight-track' });
    } else if (segShare >= 1) {
      out.push({ role: rRole, w: 3.2, arc: [0, 0, r, a0, a1], tag: 'sight-track' });
    } else if (segShare > 0) {
      const mid = +(a1 - span * segShare).toFixed(1);
      out.push({ role: 'track', w: 1.8, arc: [0, 0, r, a0, mid], tag: 'sight-track' });
      out.push({ role: rRole, w: 3.2, arc: [0, 0, r, mid, a1], tag: 'sight-track' });
    } else {
      out.push({ role: 'track', w: 1.8, arc: [0, 0, r, a0, a1], tag: 'sight-track' });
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
      const p0 = [+(40 * Math.sin(rad)).toFixed(2), +(-40 * Math.cos(rad)).toFixed(2)];
      const p1 = [+(45 * Math.sin(rad)).toFixed(2), +(-45 * Math.cos(rad)).toFixed(2)];
      out.push({ role: i < loaded ? 'ink' : 'track', w: LINE, run: [p0, p1], tag: 'ordnance-pip' });
    }
    if (arms.filling > 0 && arms.filling < 1) {
      const f = clamp(arms.filling, 0, 1);
      out.push({ role: 'amber', w: LINE, arc: [0, 0, 48, 180 - 24 * f, 180 + 24 * f], tag: 'ordnance-reload' });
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
