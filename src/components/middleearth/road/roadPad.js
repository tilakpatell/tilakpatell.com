import { createDesktopSocial } from '../../../lib/ai/desktopSocial';
import { createSocialFocus } from '../../../lib/ai/socialFocus';
import { createConversation } from '../../../lib/ai/conversation';
import { nameOf } from './talk';

export function createRoadPad(respond = createConversation(), desktop = createDesktopSocial()) {
  const focus = createSocialFocus();
  let selected = null;
  return (input, stage, present, available, time) => {
    const pad = input?.pad, edge = input?.tapped ?? {};
    // Cycle while the trigger is up. The person held in focus cannot change
    // under a button press when somebody joins or leaves the fellowship.
    let index = Math.max(0, present.indexOf(selected));
    const held = desktop.held || pad?.lt || pad?.ltv >= 0.5;
    const previous = edge.lb || input?.pressed?.has('BracketLeft');
    const next = edge.rb || input?.pressed?.has('BracketRight');
    if (available && !held && present.length && (previous || next)) index = (index + (next ? 1 : -1) + present.length) % present.length;
    selected = present[index] ?? null;
    const physical = focus.step(pad, selected, available);
    const pointer = desktop.step(selected, available);
    const social = physical.owns ? physical : pointer;
    const name = nameOf(selected, stage);
    const reply = social.action ? respond(social.target, social.action, time) : null;
    return {
      owned: social.owns,
      talk: social.action === 'talk' && reply === null ? social.target : null,
      reply, who: selected,
      hint: !available || !selected ? '' : pointer.owns || !pad
        ? name + (pointer.target ? ' / 1 Talk / 2 Greet / 3 Challenge' : ' / [ ] Select / Hold Left Alt or right mouse')
        : social.target != null
        ? name + (pad.family === 'playstation' ? ' · × Talk · □ Greet · △ Challenge' : ' · A Talk · X Greet · Y Challenge')
        : name + (pad.family === 'playstation' ? ' · L1/R1 Select · Hold L2' : ' · LB/RB Select · Hold LT'),
    };
  };
}
