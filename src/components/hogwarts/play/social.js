import { createDesktopSocial } from '../../../lib/ai/desktopSocial';
import { createSocialFocus } from '../../../lib/ai/socialFocus';
import { LINES, NAMES } from '../rules/lines';
import { readSave, writeSave } from './school';
import { findSpeaker } from './speakers';

const nameOf = (p) => p.name ?? NAMES[p.id] ?? p.id[0].toUpperCase() + p.id.slice(1);

// Keep keyboard input intact and consume only the controller actions whose
// ordinary meanings (use, jump, summon, sprint and cast) the hold replaces.
export function consumeSocialPad(input) {
  const quiet = { a: false, x: false, y: false, lt: false, ltv: 0, rt: false, rtv: 0 };
  return { ...input, pad: { ...input.pad, ...quiet }, tapped: { ...input.tapped, ...quiet } };
}

export function createSchoolSocial({ rt, camera, scene, tell, objective }) {
  const focus = createSocialFocus();
  const desktop = createDesktopSocial();
  const stored = readSave(rt.saves).rapport;
  const memory = new Map(Object.entries(stored && typeof stored === 'object' ? stored : {}).filter(([id, n]) => id.length < 120 && (n === 1 || n === -1)).slice(-512));
  let target = null;
  let actor = null;
  let activeRoom = null;
  let rescan = 0;

  const attitude = (id) => memory.get(id) ?? 0;
  function respond(person, action) {
    const old = attitude(person.id);
    let text;
    if (action === 'talk') {
      if (old < 0) text = 'I have nothing more to say to you.';
      else if (person.talk) return person.talk();
      else text = (old > 0 && objective()?.text) || person.line || LINES[person.id]?.hello || 'The notice board by the lake has the latest school news.';
    } else {
      const next = action === 'challenge' ? -1 : Math.min(1, old + 1);
      if (next !== old) {
        if (next) memory.set(person.id, next);
        else memory.delete(person.id);
        if (memory.size > 512) memory.delete(memory.keys().next().value);
        writeSave(rt.saves, { rapport: Object.fromEntries(memory) });
      }
      if (action === 'greet') person.greet?.();
      text = action === 'challenge' ? 'That will do. Ask somebody else.' : old < 0 ? 'Very well. We can start again.' : old > 0 ? 'Good to see you again.' : 'Hello there. Looking for anything?';
    }
    tell('toast', { text: `${nameOf(person)}: ${person.reply?.(action, old) ?? text}` });
  }
  return {
    attitude,
    attach: win => desktop.attach(win, () => findSpeaker(rt, scene, camera, activeRoom, null)?.token),
    step(dt, input, eligible, room) {
      activeRoom = room;
      const pad = input?.pad;
      rescan -= dt;
      // Cast a short ray only while focusing. A choice always rechecks range,
      // sight and identity against the current actor and room before firing.
      if (!eligible || !(desktop.held || desktop.pending || pad?.lt || pad?.ltv >= 0.5)) { actor = null; rescan = 0; }
      else if (desktop.pending || rescan <= 0 || input?.tapped?.a || input?.tapped?.x || input?.tapped?.y) {
        actor = findSpeaker(rt, scene, camera, room, target);
        rescan = 0.12;
      }
      const physical = focus.step(pad, actor?.token ?? null, eligible);
      const pointer = desktop.step(actor?.token ?? null, eligible);
      const result = physical.owns ? physical : pointer;

      if (result.target !== target) {
        target = result.target;
        tell('social-focus', { name: target && actor ? nameOf(actor.person) : null });
      }
      if (result.action && target && actor?.token === target) respond(actor.person, result.action);
      return physical.owns;
    },
  };
}
