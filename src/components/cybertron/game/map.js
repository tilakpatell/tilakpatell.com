// The world's map, drawn into the HUD's disc (runtime/hud's MiniMap, which
// keeps the canvas and the clock): the ground round him as the rules have it,
// turned so that the way the camera looks is up. What stands (towers, rocks,
// crates), the edge of the place, its bridges, who is there to talk to (in
// amber, whoever has a mission to give), what lies about to pick up, the
// beacons still to drive, whoever is shooting at him, the others online,
// and where the mission points: on the disc, or at its rim when further off.
// Nothing here knows three.js; sim.js is what it reads.
//
//   project(out, x, z, px, pz, yaw, scale, half) → out [sx, sy] in the disc
//   rim(out, half, reach) → whether the point was past the rim (pulled onto it)
//   drawMap(ctx, size, sim, yaw, others) → the caption (the place's name)

export const MAP = { robot: 150, vehicle: 240, pad: 5 }; // metres across the disc's radius, on foot and driving

const FACE = {
  iacon: { ground: '#0a1524', wall: '#27405f', low: '#3d5f86', line: '#7fd8ff' },
  kaon: { ground: '#170a16', wall: '#4a2548', low: '#6b3a66', line: '#d27bff' },
  base: { ground: '#0d1a18', wall: '#2c4a45', low: '#47706a', line: '#9ff0d8' },
  jasper: { ground: '#3b2a1b', wall: '#7a5636', low: '#9a7248', line: '#ffd9a0' },
};
const AMBER = '#ffb03a';
const FOE = '#ff5a4a';
const INK = '#e9f1ff';

// A point of the world on the disc: ahead of the camera is up, and (as on
// the screen) +x is to the left when it looks along +z
export function project(out, x, z, px, pz, yaw, scale, half) {
  const dx = x - px;
  const dz = z - pz;
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  out[0] = half - (dx * c - dz * s) * scale;
  out[1] = half - (dx * s + dz * c) * scale;
  return out;
}

// Pull a point past the rim onto it (so what is far off still says which way)
export function rim(out, half, reach) {
  const dx = out[0] - half;
  const dy = out[1] - half;
  const d = Math.hypot(dx, dy);
  if (d <= reach) return false;
  out[0] = half + (dx / d) * reach;
  out[1] = half + (dy / d) * reach;
  return true;
}

const P = [0, 0];
const Q = [0, 0];

function diamond(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
}

function dot(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

export function drawMap(ctx, size, sim, yaw, others = null) {
  const area = sim.area;
  const p = sim.player;
  const face = FACE[area.id] ?? FACE.iacon;
  const half = size / 2;
  const R = half - MAP.pad;
  const reach = p.mode === 'vehicle' ? MAP.vehicle : MAP.robot;
  const k = R / reach;
  const at = (x, z) => project(P, x, z, p.x, p.z, yaw, k, half);
  const g = sim.gauge();

  ctx.save();
  dot(ctx, half, half, half);
  ctx.clip();
  ctx.fillStyle = face.ground;
  ctx.fillRect(0, 0, size, size);

  // what stands: a box by its corners, a rock or a pillar as a circle
  for (const s of sim.world.near(p.x, p.z, reach * 1.05)) {
    const low = s.top <= 3;
    ctx.fillStyle = low ? face.low : face.wall;
    ctx.globalAlpha = low ? 0.55 : 0.95;
    if (s.kind === 'circle') {
      at(s.x, s.z);
      dot(ctx, P[0], P[1], Math.max(1, s.r * k));
    } else {
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const lx = (i === 0 || i === 3 ? -1 : 1) * s.hw;
        const lz = (i < 2 ? -1 : 1) * s.hd;
        // (out of the box's own frame: rules.js's local(), the other way)
        at(s.x + lx * s.c + lz * s.s, s.z - lx * s.s + lz * s.c);
        if (i) ctx.lineTo(P[0], P[1]);
        else ctx.moveTo(P[0], P[1]);
      }
      ctx.closePath();
    }
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // the edge of the place
  const B = sim.world.bounds;
  ctx.strokeStyle = face.line;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  at(B.minX, B.minZ);
  ctx.moveTo(P[0], P[1]);
  at(B.maxX, B.minZ);
  ctx.lineTo(P[0], P[1]);
  at(B.maxX, B.maxZ);
  ctx.lineTo(P[0], P[1]);
  at(B.minX, B.maxZ);
  ctx.lineTo(P[0], P[1]);
  ctx.closePath();
  ctx.stroke();
  ctx.globalAlpha = 1;

  // its bridges: a ring each
  ctx.lineWidth = 2;
  for (const x of area.exits) {
    at(x.x, x.z);
    ctx.strokeStyle = x.to === 'iacon' || area.id === 'iacon' ? '#7fd8ff' : '#5dff9a';
    dot(ctx, P[0], P[1], Math.max(4, x.r * k));
    ctx.stroke();
  }

  // the beacons still to drive: the next one is the pointer's, below
  const step = sim.now();
  if (step?.type === 'drive' && g.target.on && !g.place) {
    ctx.strokeStyle = AMBER;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 1.5;
    for (let i = sim.missions.count + 1; i < step.gates.length; i++) {
      at(step.gates[i].x, step.gates[i].z);
      dot(ctx, P[0], P[1], 3.5);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // what lies about: energon as the place has it, a mission's own thing in gold
  for (const q of sim.pickups) {
    if (q.taken || (q.mission && q.mission !== sim.missions.active)) continue;
    at(q.x, q.z);
    ctx.fillStyle = q.mission ? '#ffe08a' : area.look?.energon ?? '#3fd2ff';
    diamond(ctx, P[0], P[1], q.mission ? 4.5 : 3);
    ctx.fill();
  }

  // who is there: a dot each, ringed in amber if they have a mission to give
  for (const q of area.people) {
    at(q.x, q.z);
    ctx.fillStyle = INK;
    dot(ctx, P[0], P[1], 2.6);
    ctx.fill();
    if (g.giver === q) {
      ctx.strokeStyle = AMBER;
      ctx.lineWidth = 1.5;
      dot(ctx, P[0], P[1], 5.5);
      ctx.stroke();
    }
  }

  // the others online, pale
  if (others)
    for (const o of others) {
      if (!Number.isFinite(o?.x) || !Number.isFinite(o?.z) || (o.area && o.area !== area.id)) continue;
      at(o.x, o.z);
      ctx.fillStyle = 'rgba(233, 241, 255, 0.55)';
      dot(ctx, P[0], P[1], 3);
      ctx.fill();
    }

  // whoever is after him
  ctx.fillStyle = FOE;
  for (const e of sim.enemies) {
    if (e.dead) continue;
    at(e.x, e.z);
    rim(P, half, R - 3);
    dot(ctx, P[0], P[1], e.boss ? 5 : 3.2);
    ctx.fill();
  }

  // where the mission points: on the disc, or at its rim, pointing out
  if (g.target.on) {
    at(g.target.x, g.target.z);
    const out = rim(P, half, R - 6);
    ctx.fillStyle = g.target.foe ? FOE : AMBER;
    ctx.strokeStyle = '#05070c';
    ctx.lineWidth = 1.5;
    if (out) {
      const a = Math.atan2(P[1] - half, P[0] - half);
      ctx.beginPath();
      ctx.moveTo(P[0] + Math.cos(a) * 6, P[1] + Math.sin(a) * 6);
      ctx.lineTo(P[0] + Math.cos(a + 2.5) * 7, P[1] + Math.sin(a + 2.5) * 7);
      ctx.lineTo(P[0] + Math.cos(a - 2.5) * 7, P[1] + Math.sin(a - 2.5) * 7);
      ctx.closePath();
    } else {
      if (g.target.r) {
        ctx.save();
        ctx.strokeStyle = AMBER;
        ctx.globalAlpha = 0.5;
        dot(ctx, P[0], P[1], g.target.r * k);
        ctx.stroke();
        ctx.restore();
      }
      diamond(ctx, P[0], P[1], 6);
    }
    ctx.fill();
    ctx.stroke();
  }

  // him, in the middle: an arrow the way his body faces
  const turn = yaw - p.yaw; // (clockwise on the disc is toward -x: the screen's right)
  ctx.translate(half, half);
  ctx.rotate(turn);
  ctx.fillStyle = INK;
  ctx.strokeStyle = '#05070c';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(7, 8);
  ctx.lineTo(0, 4);
  ctx.lineTo(-7, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // north (the hall's end of Iacon, the fortress's of Kaon: -z), at the rim
  project(Q, p.x, p.z - reach * 2, p.x, p.z, yaw, k, half);
  rim(Q, half, R - 7);
  ctx.fillStyle = face.line;
  ctx.font = '700 10px ui-sans-serif, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', Q[0], Q[1]);
  return area.name;
}
