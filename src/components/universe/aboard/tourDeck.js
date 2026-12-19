// The page supplies this room on demand so the tour and the third-person
// walk share one set of doors, fittings, floor reflections and lights.
import * as T from 'three';
import { detailLevel } from '../../../lib/detail';
import { teachFinish } from '../../../lib/three/light/finish';
import { liftFor } from '../../../lib/three/light/aoBake';
import { BODY } from '../../../lib/rooms/walker';
import { DECK, HANGAR_DOOR, LIFT_DOOR } from './destroyer';
import { createDeckWalk, deckExit } from './deckWalk';
import { PROBE, shouldRefreshProbe } from './deckProbe';
import { buildShip } from './shipDock';
import { briefingHoloAnchor } from './commandHolo';
import { aboardOf } from './index';

const spot = (name, room, x, z, yaw) => ({
  name, room, position: [x, BODY.eyes, z], target: [x - Math.sin(yaw), BODY.eyes, z - Math.cos(yaw)],
});
const holoSpot = briefingHoloAnchor(DECK);
const spots = [
  spot('Bridge lift', 'lift', LIFT_DOOR.x, DECK.starts.imperial.z - 1.25, 0),
  spot('Junction', 'cross', HANGAR_DOOR.x, 0, Math.PI / 2),
  spot('Tactical hologram', holoSpot.room, holoSpot.standX, holoSpot.standZ, holoSpot.standYaw),
  spot('Hangar lift', 'spur', HANGAR_DOOR.x, HANGAR_DOOR.z + 1.25, Math.PI),
];

export async function deck(_, { renderer, invalidate }) {
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(72, 1, 0.035, 60);
  const ship = buildShip(aboardOf('destroyer'), { tier: detailLevel() });
  const { lamps, inside, layout, holo } = ship;
  let reflection;
  function dispose() {
    scene.environment = null; // owned by the probe
    reflection?.dispose();
    lamps.dispose();
    inside.dispose();
  }
  try {
    await ship.ready;
    inside.root.visible = true;
    scene.add(inside.root, lamps.pool);
    lamps.show(true);
    lamps.adopt([inside.root]);
    inside.root.traverse((o) => {
      if (o.geometry?.attributes._ao) teachFinish(o.material, { ao: true, lift: liftFor(o.geometry.userData.aoMean ?? 1) });
    });
    inside.ao?.then(() => {
      if (!inside.root.userData.gone) invalidate?.();
    });
    // (a face every PROBE.stride frames: the cube's twelve draws and its filtering spread over the walk)
    reflection = ship.reflect({ scene, renderer, stride: PROBE.stride });
  } catch (error) {
    dispose();
    throw error;
  }
  const { body, doors, step, settled, ajar, destinations, guide } = createDeckWalk(layout, inside.solids);
  let remaining = 0;
  let previous;
  let wasSettled = true;
  return {
    scene, camera, spots, dispose, destinations,
    select({ room, position: [x, , z] }) {
      Object.assign(body, { x, z, room });
      // When the lift lets us out its bulkhead is already open.
      step({ x: 0, z: 0 }, false, 0.5);
      previous = null;
      wasSettled = true;
    },
    nearby: () => deckExit(body, camera.rotation.y),
    drawMap: (ctx, size, target) => drawPlan(ctx, size, body, camera.rotation.y, guide(target)),
    advance(dir, run, dt, tactical = null) {
      step(dir, run, dt);
      camera.position.set(body.x, body.y + BODY.eyes, body.z);
      inside.doors(doors);
      inside.stream(body.room, ajar);
      lamps.update(dt, body, inside.shows);
      holo?.update(dt, tactical);
      const room = layout.rooms.get(body.room);
      const mask = room.doors.reduce((value, id, i) => value | (Number(ajar(id)) << i), 0);
      // A cube takes six faces, one every second frame (./deckProbe.js's PROBE). Taken on entering a
      // room, or once a door has finished sliding: never again and again while one slides. A cube part
      // taken is finished first; then the render loop sleeps while standing still.
      const nowSettled = settled();
      if (shouldRefreshProbe({ previous, room, mask, settled: nowSettled, wasSettled })) remaining = PROBE.frames;
      previous = { room, mask };
      wasSettled = nowSettled;
      if (remaining > 0 || reflection?.busy) {
        const texture = reflection?.step({ room: room.id, doors: mask });
        if (texture) scene.environment = texture;
        remaining = Math.max(0, remaining - 1);
      }
      // (and frames while a door slides, the cube waiting for it to stop)
      return remaining > 0 || Boolean(reflection?.busy) || !nowSettled || body.room === 'briefing';
    },
  };
}

// Plan view, fixed to the ship. Open passages are cut through the dividing
// lines and the arrow turns with the visitor. The HUD supplies a live caption.
function drawPlan(ctx, size, body, yaw, path) {
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.scale(size / 38, size / 38);
  ctx.translate(-4.58, 1);
  for (const r of DECK.rooms) {
    ctx.fillStyle = r.id === body.room ? '#367b96' : '#253545';
    ctx.strokeStyle = '#a9c5d6';
    ctx.lineWidth = 0.22;
    ctx.beginPath();
    ctx.rect(r.x - r.w / 2, r.z - r.d / 2, r.w, r.d);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = '#e5edfa';
  for (const d of DECK.doors) {
    const w = d.axis === 'x' ? d.w : 0.54;
    const h = d.axis === 'z' ? d.w : 0.54;
    ctx.fillRect(d.x - w / 2, d.z - h / 2, w, h);
  }
  ctx.fillStyle = '#ffb54c';
  for (const d of [LIFT_DOOR, HANGAR_DOOR]) ctx.fillRect(d.x - 1.1, d.z - 0.37, 2.2, 0.74);
  if (path.length) {
    ctx.lineWidth = 0.48;
    ctx.strokeStyle = '#ffb54c';
    ctx.beginPath();
    ctx.moveTo(body.x, body.z);
    for (const p of path) ctx.lineTo(p.x, p.z);
    ctx.stroke();
    const end = path.at(-1);
    ctx.beginPath();
    ctx.arc(end.x, end.z, 0.83, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.translate(body.x, body.z);
  ctx.rotate(-yaw);
  ctx.beginPath();
  ctx.moveTo(0, -1.64);
  ctx.lineTo(1.05, 1.05);
  ctx.lineTo(0, 0.62);
  ctx.lineTo(-1.05, 1.05);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#05111c';
  ctx.lineWidth = 0.33;
  ctx.stroke();
  ctx.fill();
  ctx.restore();
  return DECK.rooms.find((r) => r.id === body.room)?.name;
}
