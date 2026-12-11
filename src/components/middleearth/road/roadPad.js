import { createSocialFocus } from '../../../lib/ai/socialFocus';
import { createConversation } from '../../../lib/ai/conversation';
import { nameOf } from './talk';

export function createRoadPad() {
  const focus = createSocialFocus(), respond = createConversation();
  let selected = null;
  return (input, stage, present, available, time) => {
    const pad = input?.pad, edge = input?.tapped ?? {};
    // Cycle while the trigger is up. The person held in focus cannot change
    // under a button press when somebody joins or leaves the fellowship.
    let index = Math.max(0, present.indexOf(selected));
    const held = pad?.lt || pad?.ltv >= 0.5;
    if (available && !held && present.length && (edge.lb || edge.rb)) index = (index + (edge.rb ? 1 : -1) + present.length) % present.length;
    selected = present[index] ?? null;
    const social = focus.step(pad, selected, available);
    const name = nameOf(selected, stage);
    const reply = social.action ? respond(social.target, social.action, time) : null;
    return {
      owned: social.owns,
      talk: social.action === 'talk' && reply === null ? social.target : null,
      reply, who: selected,
      hint: !available || !selected || !pad ? '' : social.target != null
        ? name + (pad.family === 'playstation' ? ' · × Talk · □ Greet · △ Challenge' : ' · A Talk · X Greet · Y Challenge')
        : name + (pad.family === 'playstation' ? ' · L1/R1 Select · Hold L2' : ' · LB/RB Select · Hold LT'),
    };
  };
}
