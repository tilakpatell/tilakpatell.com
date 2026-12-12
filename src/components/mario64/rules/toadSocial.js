import { desktopSocialHint } from '../../../lib/ai/desktopSocial';
import { createSocialFocus } from '../../../lib/ai/socialFocus';
import { flatDist, inFront, TYPES } from './actors/index';

export function createToadFocus(desktop) {
  const focus = createSocialFocus();
  return (g, snap, available) => {
    const m = g.mario;
    const toad = available && !m.airborne ? g.actors.find(a => a.type === 'toad' && a.alive
      && flatDist(m, a) <= 200 && Math.abs(a.pos.y - m.pos.y) <= 200 && inFront(m, a)) : null;
    const keyboard = desktop?.step(toad?.id, available);
    const controller = focus.step(snap.pad, toad?.id, available && !keyboard?.owns);
    const result = keyboard?.owns ? keyboard : controller;
    if (result.action) TYPES.toad.talk(toad, g, result.action);
    const ps = snap.pad?.family === 'playstation';
    const hint = !toad ? '' : !snap.pad || keyboard?.owns ? 'Toad · ' + desktopSocialHint(keyboard?.target != null) : result.target != null
      ? (ps ? 'Toad · × Talk · □ Greet · △ Challenge' : 'Toad · A Talk · X Greet · Y Challenge')
      : (ps ? 'Toad · Hold L2' : 'Toad · Hold LT');
    return { owns: result.owns, spoke: Boolean(result.action), hint };
  };
}
