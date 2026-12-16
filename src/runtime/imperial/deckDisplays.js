// The decks' consoles: each screen in a walked room prints the ship's real
// state (./shipState.js's readout of the capital lane's ship), painted on a
// canvas that is the screen's own lit face in the room, never an overlay.
// Four boards, in the site's own lettering and layout:
//
//   BOARDS: ['helm', 'systems', 'batteries', 'bay']
//   boardOf(kind, readout) → { title, tone, bars: [{ label, share, state }], dial: { yaw, pitch, throttle } | null, lines: [text] }
//     what a board prints (pure): a bar's state is 'ok' | 'low' | 'out' | 'hot' | 'locked'
//   createDisplays({ size = [768, 576] }) → { materials: [4], step(dt, readout), dispose() }
//     one board is repainted every REFRESH seconds in turn, so four boards cost one canvas upload a tick

import * as T from 'three';

export const BOARDS = Object.freeze(['helm', 'systems', 'batteries', 'bay']);
export const REFRESH = 0.25;
const TONES = Object.freeze({ helm: '#8fe6ff', systems: '#7dffb6', batteries: '#ffc595', bay: '#a8d4ff' });
const ALARM = Object.freeze({ none: 'CONDITION NORMAL', alert: 'CONDITION ALERT', red: 'BATTLE STATIONS' });
const stateOf = (share, out) => (out ? 'out' : share < 0.4 ? 'low' : 'ok');
const pct = (x) => String(Math.round(x * 100)).padStart(3, ' ');

export function boardOf(kind, r) {
  const tone = r.alarm === 'red' ? '#ff5a4a' : TONES[kind] ?? TONES.helm;
  if (kind === 'systems') {
    return { title: 'SHIP SYSTEMS', tone, dial: null, bars: r.systems.map((s) => ({ label: s.label, share: s.share, state: stateOf(s.share, s.out) })), lines: [ALARM[r.alarm], `HULL ${pct(r.hull)}`] };
  }
  if (kind === 'batteries') {
    const bars = r.batteries.slice(0, 12).map((b) => ({ label: String(b.id).toUpperCase().slice(0, 8), share: b.out ? 0 : b.heat, state: b.out ? 'out' : b.locked ? 'locked' : b.heat > 0.7 ? 'hot' : 'ok' }));
    const ready = r.batteries.filter((b) => !b.out && !b.locked).length;
    return { title: 'BATTERIES', tone, dial: null, bars, lines: [`${ready} OF ${r.batteries.length} BEARING`, ALARM[r.alarm]] };
  }
  if (kind === 'bay') {
    const bars = [{ label: 'SQUADRON', share: r.bay.fighters ? r.bay.ready / r.bay.fighters : 0, state: 'ok' }, { label: 'SHIELDS', share: r.shields, state: stateOf(r.shields, r.shields <= 0) }];
    return { title: 'FLIGHT DECK', tone, dial: null, bars, lines: [`BAY ${r.bay.phase.toUpperCase()}`, `${r.bay.ready} OF ${r.bay.fighters} ABOARD`] };
  }
  return {
    title: 'HELM', tone, bars: [{ label: 'THROTTLE', share: r.course.throttle, state: 'ok' }],
    dial: { yaw: r.course.yaw, pitch: r.course.pitch, throttle: r.course.throttle },
    lines: [`WAY ${String(Math.round(r.speed)).padStart(4, ' ')} M/S`, r.order ? `LAST ORDER ${r.order.toUpperCase()}` : 'HOLDING STATION'],
  };
}

const BAR = Object.freeze({ ok: null, low: '#ffb347', out: '#ff3b2f', hot: '#ffb347', locked: '#ff3b2f' });

function paint(c, [w, h], board, seconds) {
  c.fillStyle = '#04090d';
  c.fillRect(0, 0, w, h);
  c.strokeStyle = c.fillStyle = c.shadowColor = board.tone;
  c.shadowBlur = 5;
  c.lineWidth = 3;
  c.globalAlpha = 0.16;
  for (let i = 0; i < w; i += 48) c.fillRect(i, 0, 2, h);
  for (let i = 0; i < h; i += 48) c.fillRect(0, i, w, 2);
  c.globalAlpha = 0.9;
  c.strokeRect(12, 12, w - 24, h - 24);
  c.font = 'bold 34px monospace';
  c.fillText(board.title, 34, 60);
  c.fillRect(34, 74, w - 68, 3);
  const left = board.dial ? w * 0.52 : 34;
  const rowH = Math.min(54, (h - 190) / Math.max(1, board.bars.length));
  board.bars.forEach((bar, i) => {
    const y = 104 + i * rowH;
    const colour = BAR[bar.state] ?? board.tone;
    // (a knocked-out system's row blinks: the one thing on a board that moves by itself)
    c.globalAlpha = bar.state === 'out' || bar.state === 'locked' ? (seconds % 1 < 0.5 ? 0.95 : 0.3) : 0.9;
    c.fillStyle = c.strokeStyle = c.shadowColor = colour;
    c.font = 'bold 22px monospace';
    c.fillText(bar.label, left, y + 20);
    const x = left + 150, span = w - x - 110;
    c.strokeRect(x, y + 2, span, rowH * 0.5);
    c.fillRect(x + 4, y + 6, Math.max(0, (span - 8) * bar.share), rowH * 0.5 - 8);
    c.fillText(bar.state === 'out' ? 'OUT' : pct(bar.share), x + span + 14, y + 20);
  });
  c.globalAlpha = 0.9;
  c.fillStyle = c.strokeStyle = c.shadowColor = board.tone;
  if (board.dial) {
    const cx = w * 0.27, cy = h * 0.5, R = Math.min(w, h) * 0.3;
    for (let i = 1; i <= 3; i++) {
      c.beginPath();
      c.arc(cx, cy, (R * i) / 3, 0, Math.PI * 2);
      c.stroke();
    }
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      c.fillRect(cx + Math.sin(a) * R - 2, cy - Math.cos(a) * R - 2, i % 3 ? 4 : 8, i % 3 ? 4 : 8);
    }
    // the course the helm steers toward: the needle by its yaw, the pip by its pitch
    const a = board.dial.yaw * Math.PI * 0.5;
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(cx, cy);
    c.lineTo(cx + Math.sin(a) * R * 0.92, cy - Math.cos(a) * R * 0.92);
    c.stroke();
    c.fillRect(cx - 9, cy - board.dial.pitch * R * 0.9 - 9, 18, 18);
  }
  c.font = 'bold 24px monospace';
  board.lines.forEach((line, i) => c.fillText(line, 34, h - 62 + i * 30));
  // the tube's scan lines
  c.shadowBlur = 0;
  c.globalAlpha = 1;
  c.fillStyle = 'rgba(0,0,0,.36)';
  for (let y = 0; y < h; y += 5) c.fillRect(0, y, w, 2);
}

export function createDisplays({ size = [768, 576] } = {}) {
  const boards = BOARDS.map((kind) => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = size;
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    return { kind, canvas, ctx: canvas.getContext('2d'), map, material: new T.MeshBasicMaterial({ map, color: new T.Color(1.7, 1.7, 1.7) }) };
  });
  let clock = 0, due = 0, turn = 0, painted = 0;
  function one(board, r) {
    paint(board.ctx, size, boardOf(board.kind, r), clock);
    board.map.needsUpdate = true;
  }
  return {
    materials: boards.map((b) => b.material),
    // every board once, before the room is shown
    prime(r) {
      for (const b of boards) one(b, r);
      painted = boards.length;
    },
    step(dt, r) {
      clock += dt;
      due -= dt;
      if (due > 0) return false;
      due = REFRESH;
      one(boards[turn++ % boards.length], r);
      painted++;
      return true;
    },
    get painted() {
      return painted;
    },
    dispose() {
      for (const b of boards) {
        b.map.dispose();
        b.material.dispose();
      }
    },
  };
}
