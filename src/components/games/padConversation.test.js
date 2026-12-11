import { describe, expect, it } from 'vitest';
import { createControlConversation, PAD_CONVERSATION } from './padConversation';

function control() {
  const actor = new EventTarget();
  actor.isConnected = true;
  actor.messages = [];
  actor.addEventListener(PAD_CONVERSATION, e => actor.messages.push(e.detail));
  return actor;
}

describe('a focused character control shares one poll with shell navigation', () => {
  it.each([['playstation', 'Hold L2 to focus'], ['xbox', 'Hold LT to focus']])('shows %s controls and owns a conversation press until release', (family, hint) => {
    const actor = control(), social = createControlConversation();
    const step = extra => social.step({ index: 0, family, ...extra }, actor);
    expect(step({})).toBe(false);
    expect(actor.messages[0].hint).toBe(hint);
    expect(step({ lt: true })).toBe(true);
    expect(step({ lt: true, a: true })).toBe(true);
    expect(step({ lt: true, a: true })).toBe(true);
    expect(step({ a: true })).toBe(true);
    expect(step({})).toBe(false);
    expect(actor.messages.filter(m => m.action).map(m => m.action)).toEqual(['talk']);
  });

  it('cannot retarget a hold when focus changes or a modal opens', () => {
    const first = control(), next = control(), social = createControlConversation();
    social.step({}, first);
    social.step({ lt: true }, first);
    expect(social.step({ lt: true, y: true }, next)).toBe(true);
    expect(next.messages.some(m => m.action)).toBe(false);
    expect(first.messages.at(-1).hint).toBe('');
    social.step({ lt: true }, null);
    social.step({}, null);
    social.step({ lt: true }, next);
    social.step({ lt: true, y: true }, next);
    expect(next.messages.at(-1).action).toBe('challenge');
  });
});
