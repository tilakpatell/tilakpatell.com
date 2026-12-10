// The arcade's high-score board, on the rail right of Roy's chair (drawn
// onto a canvas by ./arcade.js's setBoard): Roy's ages on the left, Morty's
// 55 and the visitor's best, and the visitor's bests at the town's games on
// the right (tp-c137-arcade, ./arcadeBests.js), each with its medal, a disc
// of bronze, silver or gold in the board's flat neon.
//
//   boardRows(best, bests) → { roy: [[name, age, colour]], games: [{ id, name, shown, medal }] }
//   drawBoard(g, w, h, best, bests)

import { logoText } from './kit';
import { BESTS, medalOf, shownOf } from './arcadeBests';

export const MEDAL_INK = Object.freeze({ bronze: '#d98a4a', silver: '#d6dbe8', gold: '#ffd21a' });
const MONO = `'Courier New', 'DejaVu Sans Mono', monospace`;

export function boardRows(best, bests = {}) {
  const you = Number.isFinite(best) && best > 0 ? Math.floor(best) : null;
  const roy = [
    ['MORTY', 55, '#ffd21a'],
    ['YOU', you, '#ffffff'],
  ].sort((a, b) => (b[1] ?? -1) - (a[1] ?? -1));
  const games = Object.entries(BESTS).map(([id, g]) => {
    const v = bests?.[id] ?? null;
    return { id, name: g.name, shown: v == null ? '—' : shownOf(id, v).replace(' of 10', '/10').replace(' left', '').toUpperCase(), medal: medalOf(id, v) };
  });
  return { roy, games };
}

export function drawBoard(g, w, h, best, bests = {}) {
  const { roy, games } = boardRows(best, bests);
  g.fillStyle = '#0b0620';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#ff3fd0';
  g.lineWidth = h * 0.02;
  g.strokeRect(h * 0.03, h * 0.03, w - h * 0.06, h - h * 0.06);
  g.strokeStyle = '#2ff5e0';
  g.lineWidth = h * 0.008;
  g.strokeRect(h * 0.062, h * 0.062, w - h * 0.124, h - h * 0.124);
  logoText(g, 'HIGH SCORES', w / 2, h * 0.16, h * 0.11, { maxW: w * 0.7 });
  // the rule between the halves
  g.fillStyle = 'rgba(185,166,255,0.35)';
  g.fillRect(w * 0.5 - 2, h * 0.28, 4, h * 0.54);
  g.textBaseline = 'middle';
  // left: Roy's ages
  g.fillStyle = '#2ff5e0';
  g.font = `700 ${h * 0.055}px ${MONO}`;
  g.textAlign = 'center';
  g.fillText('ROY: A LIFE WELL LIVED', w * 0.27, h * 0.32, w * 0.4);
  roy.forEach(([name, age, col], i) => {
    const y = h * (0.47 + i * 0.17);
    g.fillStyle = col;
    g.font = `700 ${h * 0.08}px ${MONO}`;
    g.textAlign = 'left';
    g.fillText(`${i + 1}. ${name}`, w * 0.09, y);
    g.textAlign = 'right';
    g.fillText(age == null ? '—' : String(age), w * 0.45, y);
    g.fillStyle = 'rgba(185,166,255,0.35)';
    g.fillRect(w * 0.09, y + h * 0.055, w * 0.36, 3);
  });
  // right: the town's games, a medal each
  g.fillStyle = '#2ff5e0';
  g.font = `700 ${h * 0.055}px ${MONO}`;
  g.textAlign = 'center';
  g.fillText('YOUR BESTS', w * 0.73, h * 0.32);
  games.forEach(({ name, shown, medal }, i) => {
    const y = h * (0.39 + i * 0.072);
    const r = h * 0.024;
    const cx = w * 0.57;
    g.beginPath();
    g.arc(cx, y, r, 0, Math.PI * 2);
    if (medal) {
      g.fillStyle = MEDAL_INK[medal];
      g.fill();
      g.lineWidth = h * 0.008;
      g.strokeStyle = '#2a0f4a';
      g.stroke();
    } else {
      g.lineWidth = h * 0.006;
      g.strokeStyle = 'rgba(185,166,255,0.5)';
      g.stroke();
    }
    g.fillStyle = medal ? '#ffffff' : '#b9a6ff';
    g.font = `700 ${h * 0.046}px ${MONO}`;
    g.textAlign = 'left';
    g.fillText(name, w * 0.6, y);
    g.textAlign = 'right';
    g.fillText(shown, w * 0.92, y);
  });
  g.fillStyle = '#ff7ad9';
  g.font = `700 ${h * 0.05}px ${MONO}`;
  g.textAlign = 'center';
  g.fillText('PUT THE HEADSET ON', w / 2, h * 0.9);
}
