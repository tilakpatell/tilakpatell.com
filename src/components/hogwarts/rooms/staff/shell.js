// What the staff’s rooms share (the staff’s design, part two:
// docs/superpowers/specs/2026-12-03-hogwarts-staff-design.md): a square
// room’s shell in the room kit (its walls, floor and ceiling, tall windows
// down one side, panelling, a cornice, candles), and the teacher whose room
// it is: stood there when their day (rules/people.js) has them there, and
// spoken to by a spot in front of them; elsewhere, the spot says where the
// Map would find them. Speaking to one tells the world ('met'), for what
// meeting the staff earns. Each room’s own file says what only it has.
//
//   boxRoom(kit, { W, L, H, wall, floor, ceiling, beams, windows, renderer, panel, panelWalls, east })
//     → { windows (parts/glass.js’s, to dispose), tapers: [[x, y, z]] }
//     W, L: half its width (x) and length (z); windows: [{ z, w, h, sill }] in the east wall (+x)
//   whereNow(who, props) → the spot id the teacher is at now (props.clock(): the world’s hours), or null (no clock)
//   teacher({ rt, who, at, yaw, base, spot, props, tell, toast, talk }) → { figure, door, live }
//     at/yaw: where they stand or sit; spot: rules/paths.js’s spot that means “here”; talk: [x, z] of the spot to speak
//     to them from (in front of them, by default). `live` is the room’s live part (ticks the figure, shows it
//     when they are here); `door` the spot (E: “Speak to · Professor McGonagall”)

import { createWindows } from '../parts/glass';
import { chandelier, dressBox, sconce, windowDress } from '../common/dress';
import { figure } from '../../cast/figures';
import { createCastBudget } from '../../cast/budget';
import { LINES, NAMES } from '../../rules/lines';
import { spotById } from '../../rules/paths';
import { whereIs } from '../../rules/people';

export function boxRoom(kit, { W, L, H, wall = 'ashlar', floor = 'board', ceiling = 'oak', beams = true, windows = [], renderer = null, panel = 1.3, panelWalls = 'nsw', sconces = true }) {
  // the walls north, south and west whole; the east one round its windows (deep reveals, a sill below, the wall over)
  kit.box(wall, -W - 0.5, 0, 0, 1, H, L * 2 + 2);
  kit.box(wall, 0, 0, -L - 0.5, W * 2, H, 1);
  kit.box(wall, 0, 0, L + 0.5, W * 2, H, 1);
  const sill = windows[0]?.sill ?? 1.2;
  const top = Math.max(sill + 0.5, ...windows.map((w) => (w.sill ?? sill) + w.h));
  if (windows.length) {
    kit.box(wall, W + 0.5, 0, 0, 1, sill, L * 2 + 2);
    kit.box(wall, W + 0.5, top, 0, 1, H - top, L * 2 + 2);
    let z0 = -L - 1;
    for (const w of [...windows].sort((a, b) => a.z - b.z)) {
      const a = w.z - w.w / 2 - 0.05;
      if (a > z0) kit.box(wall, W + 0.5, sill, (z0 + a) / 2, 1, top - sill, a - z0);
      z0 = w.z + w.w / 2 + 0.05;
    }
    kit.box(wall, W + 0.5, sill, (z0 + L + 1) / 2, 1, top - sill, L + 1 - z0);
  } else kit.box(wall, W + 0.5, 0, 0, 1, H, L * 2 + 2);
  // the floor and the ceiling, the ceiling’s beams across
  kit.box(floor, 0, -0.3, 0, W * 2, 0.3, L * 2);
  kit.box(ceiling, 0, H, 0, W * 2 + 2, 0.4, L * 2 + 2);
  if (beams) for (let z = -L + 2; z < L - 0.5; z += 3) kit.box('darkoak', 0, H - 0.35, z, W * 2, 0.35, 0.3);
  const glass = windows.length ? createWindows(windows.map((w) => ({ at: [W + 0.02, w.sill ?? sill, w.z], w: w.w, h: w.h, ry: -Math.PI / 2 })), { renderer }) : null;
  glass?.set({ day: 0.7, dusk: 0.12 });
  for (const w of windows) windowDress(kit, { at: [W, w.sill ?? sill, w.z], w: w.w, h: w.h, ry: -Math.PI / 2 });
  dressBox(kit, { W, L, H, walls: panelWalls, panel });
  const tapers = [];
  if (sconces) {
    for (const z of [-L * 0.55, L * 0.55]) tapers.push(sconce(kit, { at: [-W + 0.06, 2.9, z], ry: Math.PI / 2 }));
    tapers.push(...chandelier(kit, { at: [0, H - 2.0, 0], r: Math.min(1.2, W * 0.25), n: 8, drop: 1.6 }));
  }
  return { windows: glass, tapers };
}

export function whereNow(who, props = {}) {
  const t = typeof props.clock === 'function' ? props.clock() : null;
  if (!Number.isFinite(t)) return null;
  return whereIs(who, t, props.week ?? 1)?.place ?? null;
}

export function teacher({ rt, who, cast = who, at, yaw = 0, base = null, spot, props = {}, tell = () => {}, toast = () => {}, talk = null, group }) {
  const f = figure(cast, { rt, speaker: { id: who, talk: () => door.act() }, seed: who.length * 3 + 1 });
  f.group.position.set(...at);
  f.group.rotation.y = yaw;
  f.set({ base, speed: 0 });
  group.add(f.group);
  // here: where their day says they are, or here always where no clock is told (a check, a test)
  const here = () => {
    const now = whereNow(who, props);
    return now == null || now === spot;
  };
  let shown = here();
  f.group.visible = shown;
  const lines = [LINES[who]?.hello, ...Object.entries(LINES[who] ?? {}).filter(([k]) => k !== 'hello').map(([, v]) => v)].filter(Boolean);
  let said = 0;
  let wait = 0;
  const name = NAMES[who] ?? who;
  const stand = talk ?? [at[0] + Math.sin(yaw) * 1.6, at[2] + Math.cos(yaw) * 1.6];
  const door = {
    id: `talk:${who}`,
    at: stand,
    r: 1.1,
    verb: 'Speak to',
    name,
    act: () => {
      if (!here()) {
        const now = whereNow(who, props);
        const s = now && spotById(now);
        toast(`${name} isn’t here just now.${s ? ` The Map has ${s.name.replace(/^The /, 'the ')}.` : ''}`);
        return;
      }
      if (props.attitude?.(who) < 0) return toast(`${name} declines to speak with you.`);
      tell('line', { who, name, text: lines[said % lines.length] });
      said++;
      tell('met', { who, room: props.room ?? null });
    },
  };
  // (posed only on screen: cast/budget.js)
  const budget = createCastBudget({ tier: rt?.quality?.tier });
  const live = {
    step(dt, c) {
      // (whether they are here, looked at every couple of seconds: their day moves on while you stand there)
      wait -= dt;
      if (wait <= 0) {
        wait = 2;
        shown = here();
        f.group.visible = shown;
      }
      if (!shown) return;
      budget.frame(c?.camera);
      f.tick(dt, budget);
    },
    dispose() {
      f.dispose();
    },
  };
  return { figure: f, door, live, here };
}

// A limewashed wall, the stone under it showing through the wash in patches (the plaster scan read strongly,
// at a small repeat), for a room that is plastered rather than bare stone; and a stone plinth round its foot,
// the coursed blocks the castle is built of, so a plastered wall has stone to it at the height the eye passes
// (its own coats light over the scan's patches: a ward or a classroom is kept, not a tavern)
export const limewash = (kit, hex = '#cfc4ad') => kit.paint(hex, { rough: 0.95, scan: 'adobe', metres: 1.6, strength: 1.0, wash: { top: 4, amp: 0.4 } });
export function plinth(kit, { W, L, h = 0.9, walls = 'nsew', skip = {} }) {
  const run = (k, from, to) => {
    const mid = (from + to) / 2;
    const len = to - from;
    if (len < 0.3) return;
    if (k === 'n') kit.box('masonry', mid, 0, -L + 0.06, len, h, 0.12);
    if (k === 's') kit.box('masonry', mid, 0, L - 0.06, len, h, 0.12);
    if (k === 'w') kit.box('masonry', -W + 0.06, 0, mid, 0.12, h, len);
    if (k === 'e') kit.box('masonry', W - 0.06, 0, mid, 0.12, h, len);
  };
  for (const k of walls) {
    const half = k === 'n' || k === 's' ? W : L;
    let from = -half;
    for (const [a, b] of [...(skip[k] ?? [])].sort((p, q) => p[0] - q[0])) {
      run(k, from, a);
      from = b;
    }
    run(k, from, half);
  }
  kit.box('freestone', 0, h, -L + 0.08, W * 2, 0.06, 0.16);
  kit.box('freestone', 0, h, L - 0.08, W * 2, 0.06, 0.16);
  kit.box('freestone', -W + 0.08, h, 0, 0.16, 0.06, L * 2);
  if (walls.includes('e')) kit.box('freestone', W - 0.08, h, 0, 0.16, 0.06, L * 2);
}

// a tartan: bands of the colours both ways over a ground, a fine twill over all (an office rug, a biscuit tin)
export function paintTartan(colours, { size = 256 } = {}) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  const [ground, ...bands] = colours;
  g.fillStyle = ground;
  g.fillRect(0, 0, size, size);
  const sett = [[0, 0.22], [0.3, 0.06], [0.42, 0.14], [0.62, 0.03], [0.7, 0.18], [0.92, 0.04]];
  g.globalAlpha = 0.55;
  for (const [i, [at, w]] of sett.entries()) {
    g.fillStyle = bands[i % bands.length];
    g.fillRect(at * size, 0, w * size, size);
    g.fillRect(0, at * size, size, w * size);
  }
  g.globalAlpha = 0.12;
  g.fillStyle = '#000';
  for (let i = -size; i < size; i += 3) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + size, size);
    g.lineTo(i + size + 1, size);
    g.lineTo(i + 1, 0);
    g.fill();
  }
  g.globalAlpha = 1;
  return c;
}
