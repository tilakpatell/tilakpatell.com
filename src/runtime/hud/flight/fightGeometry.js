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
import { PLOT, contactRadius } from '../fight/plot.js';

export const PLOT_TILT = 0.72;
export const BRACKET_DEG = 15;
const TAN_15 = Math.tan((BRACKET_DEG * Math.PI) / 180);
const LINE = LOOK.line;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const signedBearing = (deg) => {
  const b = ((deg % 360) + 360) % 360;
  return b > 180 ? b - 360 : b;
};

// Whisper-thin swept 15-degree side accents hugging the tilted elliptical plot (ship skin identity without visual noise).
function sweptBrackets({ rx, ry, skin, role }) {
  const halfH = ry * 0.62;
  const sweep = halfH * TAN_15; // horizontal inset at top/bottom tips for a true 15-degree sweep
  const lip = 4;
  const out = [];
  for (const dir of [-1, 1]) {
    const xMid = dir * (rx + 4.5);
    const xTip = dir * (rx + 4.5 - sweep);
    const xLip = dir * (rx + 4.5 - sweep - lip);
    out.push({
      role: role === 'warn' ? 'warn' : 'faint',
      w: 1.4,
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
      const pad = dir * 2.8;
      out.push({
        role: role === 'warn' ? 'warn' : 'faint',
        w: 1,
        run: [
          [xTip + pad, -halfH * 0.7],
          [xMid + pad, 0],
          [xTip + pad, halfH * 0.7],
        ],
        tag: 'bracket-edge',
      });
    } else if (skin === 'xwing') {
      out.push({
        role: 'faint',
        w: 1,
        run: [
          [xMid, 0],
          [xMid + dir * 3.5, 0],
        ],
        tag: 'bracket-edge',
      });
    } else if (skin === 'falcon') {
      out.push({
        role: 'faint',
        w: 1,
        run: [
          [xTip + dir * 2, -halfH * 0.42],
          [xMid + dir * 2, -halfH * 0.14],
        ],
        tag: 'bracket-edge',
      });
      out.push({
        role: 'faint',
        w: 1,
        run: [
          [xMid + dir * 2, halfH * 0.14],
          [xTip + dir * 2, halfH * 0.42],
        ],
        tag: 'bracket-edge',
      });
    } else if (skin === 'rv') {
      out.push({
        role: 'faint',
        w: 1,
        run: [
          [xMid - dir * 2, -3],
          [xMid - dir * 2, 3],
        ],
        tag: 'bracket-edge',
      });
    }
  }
  return out;
}

const tiltLift = ([x, y], stalk = 0) => [x, +(y * PLOT_TILT - stalk).toFixed(2)];
export const contactStalk = (up) => (up ? clamp(up * 9, -11, 11) : 0);

export function dressPlotStrokes(plotStrokes, { skin = 'xwing', state = 'fight', seat = false, contacts = null } = {}) {
  if (!plotStrokes?.length) return [];
  const rx = PLOT.radar + 2;
  const ry = +(PLOT.radar * PLOT_TILT).toFixed(2);
  const rHalf = contactRadius(0.5);
  const bracketRole = state === 'critical' ? 'warn' : state === 'fight' ? 'accent' : state === 'alert' ? 'ink' : 'faint';
  const rimRole = state === 'critical' ? 'warn' : 'faint';
  const radarOut = [];
  const bodyOut = [];
  const contactOut = [];
  const lockOut = [];
  let hasRadar = false;

  for (const s of plotStrokes) {
    if (s.tag === 'radar') {
      hasRadar = true;
      if (s.arc) {
        // Dark translucent tilted elliptical platter backing + outer 100% rim + accurate 50% range ring + bow caret + ±26° cone
        radarOut.push({ role: rimRole, w: 1.5, ellipse: [0, 0, rx, ry], fill: 'rgb(5 9 16 / 0.54)', tag: 'radar' });
        radarOut.push({ role: 'faint', w: 1, ellipse: [0, 0, rHalf, +(rHalf * PLOT_TILT).toFixed(2)], tag: 'radar' });
        const coneRad = (26 * Math.PI) / 180;
        const rIn = PLOT.shields + 1;
        const cx0L = +(-rIn * Math.sin(coneRad)).toFixed(2);
        const cx0R = +(rIn * Math.sin(coneRad)).toFixed(2);
        const cy0 = +(-rIn * Math.cos(coneRad) * PLOT_TILT).toFixed(2);
        const cx1L = +(-rx * Math.sin(coneRad)).toFixed(2);
        const cx1R = +(rx * Math.sin(coneRad)).toFixed(2);
        const cy1 = +(-ry * Math.cos(coneRad)).toFixed(2);
        radarOut.push({
          role: 'faint',
          w: 1,
          runs: [
            [[cx0L, cy0], [cx1L, cy1]],
            [[cx0R, cy0], [cx1R, cy1]],
          ],
          tag: 'radar-cone',
        });
        radarOut.push({
          role: state === 'critical' ? 'warn' : 'full',
          w: 1.6,
          run: [
            [-3.6, +(3.2 - ry).toFixed(2)],
            [0, +(-2.8 - ry).toFixed(2)],
            [3.6, +(3.2 - ry).toFixed(2)],
          ],
          tag: 'radar-bow',
        });
      } else if (s.run) {
        // Skip the faint 0-degree tick superseded by the bright bow forward caret
        const isBowTick = s.run[0][0] === 0 && s.run[0][1] < 0;
        if (!isBowTick) {
          radarOut.push({ ...s, role: rimRole, run: s.run.map(([x, y]) => [+(x * (rx / PLOT.radar)).toFixed(2), +(y * PLOT_TILT).toFixed(2)]) });
        }
      }
      continue;
    }
    if (s.tag === 'contact' || s.tag === 'contact-lock') {
      const c = Number.isInteger(s.ci) ? contacts?.[s.ci] : null;
      const stalk = c?.up ? contactStalk(c.up) : 0;
      const target = s.tag === 'contact-lock' ? lockOut : contactOut;
      if (s.runs) target.push({ ...s, runs: s.runs.map((r) => r.map((p) => tiltLift(p, stalk))) });
      else if (s.run) target.push({ ...s, run: s.run.map((p) => tiltLift(p, stalk)) });
      else if (s.arc) target.push({ ...s, arc: [s.arc[0], +(s.arc[1] * PLOT_TILT - stalk).toFixed(2), s.arc[2], s.arc[3], s.arc[4]] });
      else if (s.dot) target.push({ ...s, dot: [s.dot[0], +(s.dot[1] * PLOT_TILT - stalk).toFixed(2), s.dot[2]] });
      else target.push(s);
      continue;
    }
    bodyOut.push(s);
  }

  // 3D elevation stalks connecting platter footprint ticks pixel-exact to the lifted contact centres
  const stalkOut = [];
  if (hasRadar && Array.isArray(contacts)) {
    for (const c of contacts) {
      if (!c?.up) continue;
      const rad = (c.b * Math.PI) / 180;
      const dist = contactRadius(c.r ?? 0);
      const px = +(dist * Math.sin(rad)).toFixed(2);
      const py = +(-dist * Math.cos(rad) * PLOT_TILT).toFixed(2);
      const stalk = contactStalk(c.up);
      stalkOut.push({
        role: c.side === 'friend' ? 'friend' : c.side === 'goal' ? 'amber' : c.side === 'foe' ? 'warn' : 'faint',
        w: 1.2,
        runs: [
          [[+(px - 2.4).toFixed(2), py], [+(px + 2.4).toFixed(2), py]],
          [[px, py], [px, +(py - stalk).toFixed(2)]],
        ],
        tag: 'contact-stalk',
      });
    }
  }

  const out = [...radarOut, ...bodyOut, ...stalkOut, ...contactOut, ...lockOut];
  if (hasRadar) {
    out.push(...sweptBrackets({ rx, ry, skin, role: bracketRole }));
  } else if (seat) {
    out.push(...sweptBrackets({ rx: PLOT.shields + 4, ry: PLOT.shields + 4, skin, role: bracketRole }));
  }
  return out;
}

// Right flank stays completely frameless so the circular power rings float cleanly with zero extra brackets or bars.
export function rightFlankStrokes() {
  return [];
}

// Minimalist AAA curved dual-arc cockpit sight around [0, 0]:
//   - Left whisper-thin shield arc (234°..306°, r = arcR): subtle track + smooth continuous fill
//     (accent -> amber < 55 % -> warn < 35 %, dashed warn at 0 %)
//   - Right whisper-thin energy/throttle/ordnance arc (54°..126°, r = arcR): subtle track + smooth continuous fill
//   - Zero outer scale rings, zero double tracks, zero graduation ticks, zero text soup around the crosshair
//   - Lower heavy-ordnance pips + reload arc only when finite ordnance (arms.max > 0) is armed, plus hairline lead connector
export function sightArcStrokes({
  shields = 1,
  throttleActive = false,
  speedShare = 0.55,
  boost = false,
  arcR = 70,
  arms = null,
  lock = null,
  lead = null,
  reticle = null,
  u = 1,
  state = 'fight',
} = {}) {
  if (state === 'calm' || state === 'down') return [];
  const out = [];
  const r = clamp(arcR, 46, 92);
  const s = clamp(shields, 0, 1);

  // 1) Left whisper-thin continuous shield arc (234° bottom-left to 306° top-left)
  const lStart = 234;
  const lEnd = 306;
  const span = lEnd - lStart;
  if (s <= 0) {
    out.push({ role: 'warn', w: 2, arc: [0, 0, r, lStart, lEnd], dash: [3, 3], tag: 'sight-shields' });
  } else {
    const fillRole = s < 0.35 ? 'warn' : s < 0.55 ? 'amber' : 'accent';
    out.push({ role: 'track', w: 1.2, arc: [0, 0, r, lStart, lEnd], tag: 'sight-shields-track' });
    const mid = +(lStart + span * s).toFixed(1);
    out.push({ role: fillRole, w: 2.2, arc: [0, 0, r, lStart, mid], tag: 'sight-shields' });
  }

  // 2) Right whisper-thin continuous energy / throttle / ordnance arc (126° bottom-right up toward 54° top-right)
  const rStart = 54;
  const rEnd = 126;
  const energy = arms && arms.max > 0 ? clamp(arms.ammo / arms.max, 0, 1) : clamp(speedShare, 0.12, 1);
  const rRole = boost ? 'warn' : 'amber';
  out.push({ role: 'track', w: 1.2, arc: [0, 0, r, rStart, rEnd], tag: 'sight-track' });
  if (energy > 0 && (throttleActive || energy > 0)) {
    const top = +(rEnd - span * energy).toFixed(1);
    out.push({ role: rRole, w: 2.2, arc: [0, 0, r, top, rEnd], tag: 'sight-energy' });
  }

  // 3) Lower heavy-ordnance pips & reload arc only when finite ordnance is selected
  if (arms && arms.max > 0) {
    const maxPips = Math.min(8, Math.round(arms.max));
    const loaded = Math.max(0, Math.min(maxPips, Math.round((arms.ammo / arms.max) * maxPips)));
    const arcSpan = Math.min(48, maxPips * 6.5);
    const step = maxPips > 1 ? arcSpan / (maxPips - 1) : 0;
    const base = 180 - arcSpan / 2;
    const pipR0 = r - 12;
    const pipR1 = r - 7;
    for (let i = 0; i < maxPips; i++) {
      const deg = base + i * step;
      const rad = (deg * Math.PI) / 180;
      const p0 = [+(pipR0 * Math.sin(rad)).toFixed(2), +(-pipR0 * Math.cos(rad)).toFixed(2)];
      const p1 = [+(pipR1 * Math.sin(rad)).toFixed(2), +(-pipR1 * Math.cos(rad)).toFixed(2)];
      out.push({ role: i < loaded ? 'ink' : 'track', w: LINE, run: [p0, p1], tag: 'ordnance-pip' });
    }
    if (arms.filling > 0 && arms.filling < 1) {
      const f = clamp(arms.filling, 0, 1);
      out.push({ role: 'amber', w: LINE, arc: [0, 0, r - 3, 180 - 20 * f, 180 + 20 * f], tag: 'ordnance-reload' });
    }
  }

  // 4) Faint dashed hairline connector from locked target to lead pip when > 24 u apart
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

// Off-screen enemy threat chevrons hugging outside the thin sight arcs (r = 78 u default) for up to 3 closest
// hostiles outside the forward view cone (|bearing| > coneDeg). Cased vector strokes, zero extra DOM.
export function threatChevronStrokes({ contacts = [], state = 'fight', r = 78, coneDeg = 38, max = 3 } = {}) {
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
