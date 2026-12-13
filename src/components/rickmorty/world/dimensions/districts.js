// Traversable districts around the original nine landing sites. The original
// coordinates are also the saved quest/portal coordinates. Only the walking
// bounds grow. World rules, the minimap and the renderer use this same record.
import { TECH_DISTRICTS } from './districtTech';
import { SECTOR_DISTRICTS } from './districtSector';
import { SOUTH_DISTRICTS } from './districtSouth';
import { seeded } from '../../../../lib/seeded';

const DISTRICTS = { ...TECH_DISTRICTS, ...SECTOR_DISTRICTS };
// Four columns alternate between rows so the walking bounds never
// overlap other active rooms. Its row and all local quest coordinates stay fixed.
export const planetShift = (id, row) => DISTRICTS[id] ? -600 - (row % 4) * 440 : 0;

// Roadside vegetation is planted along the two outer verges, clear of the
// side streets. Every tall tree or rock has a matching solid on every tier.
const VERGES = {
  squanch: ['Bush_Common_Flowers', 1.7, 'Fern_2', 0.9],
  birdworld: ['CommonTree_5', 7.2, 'Grass_Wispy_Short', 0.8],
  gearworld: ['Prop_Bollard', 1.3, 'Prop_Planter_Single', 0.7],
  pluto: ['Rock_Medium_4', 2.8, 'Pebble_Round_2', 0.4],
  snakeplanet: ['Rock_Desert_2', 3.2, 'Pebble_Desert', 0.5],
  nuptia: ['Bush_Common_Flowers', 2.2, 'Flower_3_Single', 0.8],
  resort: ['CommonTree_4', 6.7, 'Bush_Common_Flowers', 1.2],
  cronenberg: ['DeadTree_3', 5.8, 'Grass_Wispy_Short', 0.6],
  purge: ['CommonTree_3', 8, 'Bush_Long_1', 1.1],
};

// A stepped, traversable slope between the three routes. Shelves rise by less
// than Morty's normal walking step. Their tops are drawn by districtScene.
const OUTCROPS = {
  squanch: [-35, 57, 20, 13, 0xa24e52], birdworld: [17, 70, 28, 20, 0xc1a276],
  gearworld: [4, 70, 15, 11, 0x937864], pluto: [-7, 72, 30, 22, 0x9fbdd5],
  snakeplanet: [13, 61, 26, 15, 0xae8774], nuptia: [-5, 63, 27, 17, 0xbc98b5],
  resort: [56, 74, 18, 12, 0xa6ac72], cronenberg: [11, 66, 23, 13, 0x917861],
  purge: [19, 69, 23, 16, 0x91915d],
};

// The region's original skyline which can now be reached from the south.
const BUILDINGS = {
  purge: [[-24, 7, 1.3, 1.3], [-27, 5, 1.3, 1.3], [25, -16, 1.3, 1.3], [27, -15, 1.3, 1.3]],
  squanch: [[-11, 13, 1.2, 1.2], [-26, 9, 1.4, 1.4], [25, 12, 1.4, 1.4], [18, -18, 1.2, 1.2]],
  cronenberg: [[31, 11, 2.9, 3.7]],
  gearworld: [[-54, 62, 12, 12], [50, 64, 12, 12]],
  resort: [[-32, 46, 18, 10], [0, 48, 14, 12], [32, 46, 18, 10]],
};

function trailGap(x, z, route) {
  let near = Infinity;
  for (let i = 1; i < route.length; i++) {
    const [ax, az] = route[i - 1];
    const [bx, bz] = route[i];
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    near = Math.min(near, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return near;
}

function plantVerges(d, south, lookout) {
  const rand = seeded(d.i + 39);
  const [large, tall, cover, low] = VERGES[d.id];
  const plants = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 14; i++) {
      const dx = side * (40 + i * 7.4 + rand() * 2);
      const dz = i % 3 === 0 ? -21 + rand() * 1.4 : 38 + rand() * 3;
      if (trailGap(dx, dz, south.trail) < 7) continue;
      plants.push({ node: large, dx, dz, h: tall * (0.76 + rand() * 0.4), turn: rand() * 6.28 });
      for (let k = 0; k < 2; k++) {
        plants.push({ node: cover, dx: dx - 2.5 + 5 * rand(), dz: dz - 2 + 4 * rand(), h: low * (0.7 + 0.5 * rand()), turn: rand() * 6.28, cover: true });
      }
    }
  }
  // Clusters along the outer valley share one draw per model part. Leave
  // the trails, the vista, cuts in the rock and the actors' paths open.
  for (let patch = 0; patch < 20; patch++) {
    const px = -132 + rand() * 264;
    const pz = 52 + rand() * 107;
    if (Math.hypot(px - lookout.dx, pz - lookout.dz) < lookout.radius + 8) continue;
    if (Math.hypot(px - south.at[0], pz - south.at[1]) < 33 || trailGap(px, pz, south.trail) < 12) continue;
    if ((BUILDINGS[d.id] ?? []).some(([x, z, w, depth]) => Math.abs(px - x) < w / 2 + 8 && Math.abs(pz - z) < depth / 2 + 8)) continue;
    for (let i = 0; i < 3; i++) {
      plants.push({ node: large, dx: px + rand() * 6 - 3, dz: pz + rand() * 6 - 3, h: tall * (0.7 + 0.6 * rand()), turn: rand() * 6.28 });
      plants.push({ node: cover, dx: px + rand() * 9 - 4.5, dz: pz + rand() * 9 - 4.5, h: low * (0.9 + rand()), turn: rand() * 6.28, cover: true });
    }
  }
  return plants;
}

export function expandPlanet(d) {
  if (!DISTRICTS[d.id]) return d;
  const plan = { ...DISTRICTS[d.id], south: SOUTH_DISTRICTS[d.id] };
  const { x: cx, z: cz } = d.centre;
  const area = { x0: cx - 150, x1: cx + 150, z0: d.area.z0, z1: cz + 172 };
  const solids = [...d.solids];
  const hotspots = [...d.hotspots];
  const say = { ...d.say };
  const extras = [...d.extras];
  const [dx, dz, radius, steps, color] = OUTCROPS[d.id];
  const lookout = { dx, dz, radius, color, rings: [] };
  for (let i = 0; i < steps; i++) {
    const ring = { r: radius * (1 - 0.72 * i / steps), top: (i + 1) * 0.24 };
    lookout.rings.push(ring);
    solids.push({ id: `${d.id}-lookout-${i}`, x: cx + dx, z: cz + dz, ...ring, ledge: true });
  }
  for (const [i, [x, z, w, depth]] of (BUILDINGS[d.id] ?? []).entries()) {
    solids.push({ id: `${d.id}-outer-building-${i}`, x: cx + x, z: cz + z, w, d: depth });
  }
  const plants = plantVerges(d, plan.south, lookout);
  for (const side of ['west', 'east', 'south']) {
    const district = plan[side];
    const id = `${d.id}-${side}`;
    const [dx, dz] = district.at;
    hotspots.push({ id, area: d.id, label: district.name, verb: 'Look', dx, dz, x: cx + dx, z: cz + dz, r: 2.3 });
    say[id] = { who: null, text: district.info };
    for (const [i, l] of district.landmarks.entries()) {
      solids.push({ id: `${id}-${i}`, x: cx + l.dx, z: cz + l.dz, w: l.w, d: l.d, ...(l.h < 4 && { h: l.h }) });
    }
    plants.push(...(district.plants ?? []));
    if (district.resident) {
      const { kind, route } = district.resident;
      const wander = route.map(([x, z]) => [cx + x, cz + z]);
      extras.push({ kind, x: wander[0][0], z: wander[0][1], face: 0, roams: true, ai: { wander, speed: 0.95, pause: 2.5 } });
    }
  }
  for (const [i, p] of plants.entries()) {
    if (p.cover || p.h < 1.2) continue;
    const rock = p.node.startsWith('Rock_');
    solids.push({ id: `${d.id}-verge-${i}`, x: cx + p.dx, z: cz + p.dz, r: p.h * (rock ? 0.62 : 0.1), ...(p.h < 4 && { h: p.h }) });
  }
  return { ...d, area, settlement: d.area, districts: plan, lookout, plants, solids, hotspots, say, extras };
}
