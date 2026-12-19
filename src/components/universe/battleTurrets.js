// Live 3D heavy turbolaser articulation for Star Destroyers in front and galaxy
// battles (./battleScene.js, ./battleSceneNodes.js). Each close Star Destroyer
// slot carries the eight octuple gun houses mounted by galaxy/imperialFleet.js
// (lib/three/destroyerTurrets.js). This module binds those eight houses to
// battleCapitals.js's `cap.turrets` rows (seated at the same eight hardpoints
// in wars.js), slews each living house to `tu.dir`, recoils its eight barrels
// whenever `tu.fired` advances, writes the active barrel's world-space mouth
// back into `tu.at` so shots leave the laid barrel and subtarget locks track
// the gun house, and chars + droops any house knocked out in battle.
// Zero GLSL, so classic and WebGPU node battle scenes share it directly.

import { Vector3 } from 'three';
import { HARDPOINTS, aimTurret, gunOf, muzzleOf, recoilTurret, setTurretOut } from '../../lib/three/destroyerTurrets';

export const BATTLE_KICK_DECAY = 2.5;
const IDS = Object.freeze(Object.keys(HARDPOINTS));
const mouth = new Vector3();
const bound = new WeakMap(); // holder → { first, rows: [{ mount, i, kick, barrel, fired }] }

function bindHolder(cap, holder) {
  const first = holder?.getObjectByName?.(`Hardpoint ${IDS[0]}`);
  if (!first) return null;
  const cached = bound.get(holder);
  if (cached?.first === first) return cached.rows;
  const rows = IDS.map((id, i) => ({
    mount: holder.getObjectByName(`Hardpoint ${id}`) ?? null,
    i,
    kick: 0,
    barrel: 0,
    fired: cap.turrets[i]?.fired ?? 0,
  }));
  bound.set(holder, { first, rows });
  return rows;
}

// Convert a battle-frame direction `dir` into the Destroyer hull's yaw/pitch
// angles (`aimTurret`: yaw 0 at bow, + to port; pitch + up).
export function hullAnglesFor(cap, dir) {
  if (!dir) return [0, 0];
  const port = cap.right.x * dir.x + cap.right.y * dir.y + cap.right.z * dir.z;
  const up = cap.up.x * dir.x + cap.up.y * dir.y + cap.up.z * dir.z;
  const bow = cap.fwd.x * dir.x + cap.fwd.y * dir.y + cap.fwd.z * dir.z;
  return [Math.atan2(port, bow), Math.atan2(up, Math.hypot(port, bow))];
}

export function syncBattleTurrets(cap, holder, parent, dt = 0) {
  if (cap?.kind !== 'destroyer' || !cap.turrets?.length || !holder || !parent) return 0;
  const rows = bindHolder(cap, holder);
  if (!rows) return 0;
  parent.updateWorldMatrix(true, false);
  holder.updateWorldMatrix(true, false);
  let worked = 0;
  const step = Math.max(0, Number(dt) || 0);
  for (const r of rows) {
    const tu = cap.turrets[r.i];
    const mount = r.mount;
    const gun = gunOf(mount);
    if (!tu || !gun || !mount.parent) continue;
    worked++;
    if (!tu.alive) {
      setTurretOut(mount, true);
      r.kick = Math.max(0, r.kick - BATTLE_KICK_DECAY * step);
      recoilTurret(mount, r.kick);
      continue;
    }
    setTurretOut(mount, false);
    const [yaw, pitch] = hullAnglesFor(cap, tu.dir);
    aimTurret(mount, yaw, pitch);
    const fired = tu.fired ?? 0;
    if (fired !== r.fired) {
      r.fired = fired;
      r.kick = 1;
      r.barrel = (r.barrel + 1) % Math.max(1, gun.mouth?.length ?? 8);
    } else {
      r.kick = Math.max(0, r.kick - BATTLE_KICK_DECAY * step);
    }
    recoilTurret(mount, r.kick);
    const at = muzzleOf(mount, r.barrel, mouth);
    if (at) {
      mount.parent.updateWorldMatrix(true, false);
      mount.parent.localToWorld(at);
      parent.worldToLocal(at);
      tu.at.x = at.x;
      tu.at.y = at.y;
      tu.at.z = at.z;
    }
  }
  return worked;
}
