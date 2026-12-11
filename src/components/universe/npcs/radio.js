import { createSocialFocus } from '../../../lib/ai/socialFocus';
import { blocked } from '../hunterRules';
import { NPC } from './brains/common';

// The ship's nose points down -Z at heading zero. Only the ships actually
// flown by this registry can answer here (wing/hunt have their own poses).
export function radioContact(ships, you, solids, locked = null) {
  if (!you) return null;
  const pitch = you.pitch ?? 0;
  const heading = you.heading ?? 0;
  const nx = -Math.sin(heading) * Math.cos(pitch);
  const ny = Math.sin(pitch);
  const nz = -Math.cos(heading) * Math.cos(pitch);
  let best = null;
  let nearest = NPC.seen;
  for (const me of ships) {
    if (me.leaving || me.delegated || me.hp <= 0 || (locked !== null && me.n !== locked)) continue;
    const dx = me.pos.x - you.x, dy = me.pos.y - you.y, dz = me.pos.z - you.z;
    const d = Math.hypot(dx, dy, dz);
    if (d >= nearest || dx * nx + dy * ny + dz * nz < d * 0.55 || blocked(you, me.pos, solids)) continue;
    best = me;
    nearest = d;
  }
  return best;
}

function communicate(me, choice) {
  const name = me.npc.name;
  if (me.hostile || me.npc.role === 'enemy' || me.hurt > 0) return name + ' refuses the hail.';
  if (choice === 'challenge') {
    me.memory.radioWary = true;
    me.mind.breakContact = true;
    return name + ' breaks off contact.';
  }
  if (choice === 'greet') {
    me.memory.radioFamiliar = true;
    me.memory.radioWary = false;
    return name + ' acknowledges your greeting.';
  }
  if (!me.memory.radioFamiliar || me.memory.radioWary) return name + ' asks you to identify yourself first.';
  if (me.npc.brain === 'inspector' || me.npc.brain === 'trickster') return name + ' insists you follow their instructions.';
  me.mind.standByUntil = me.clock + 4;
  return name + ' is holding position.';
}

// Fear, active combat and a ship already leaving always take priority.
export function radioIntent(me) {
  if (me.mind.breakContact) return { leave: true };
  if (me.clock < me.mind.standByUntil && !me.hurt && !me.hostile && me.hunters.length === 0) return {};
  return null;
}

export function createPilotRadio() {
  const focus = createSocialFocus();
  let locked = null;
  return {
    reset() { locked = null; focus.reset(); },
    step(pad, ships, you, solids, eligible) {
      const me = pad && eligible ? radioContact(ships, you, solids, locked) : null;
      const { target, owns, action } = focus.step(pad, me?.n, eligible);
      locked = target;
      return {
        owns,
        hint: me && (target !== null
          ? me.npc.name + (pad.family === 'playstation' ? ' · × Request standby · □ Greet · △ Challenge' : ' · A Request standby · X Greet · Y Challenge')
          : me.npc.name + ' · Hold ' + (pad.family === 'playstation' ? 'L2' : 'LT') + ' to hail'),
        message: action && me ? communicate(me, action) : null,
      };
    },
  };
}
