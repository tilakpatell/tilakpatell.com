import { createSocialFocus, socialHint } from '../../lib/ai/socialFocus';

// The same shell tick owns activation, directional navigation and conversations.
// A page opts in only on individual, focusable character controls.
export const PAD_CONVERSATION = 'pad-conversation';
export function createControlConversation() {
  const focus = createSocialFocus();
  let last = null;
  let lastHint = '';
  const tell = (control, hint, action = null) => control.dispatchEvent(new CustomEvent(PAD_CONVERSATION, { bubbles: true, detail: { hint, action } }));
  function clear() {
    if (last?.isConnected) tell(last, '');
    last = null;
    lastHint = '';
  }
  return {
    reset() { clear(); focus.reset(); },
    step(pad, control) {
      if (last !== control) clear();
      const choice = focus.step(pad, control);
      if (control) {
        const hint = socialHint(pad, choice.target === control);
        if (hint !== lastHint || choice.action) tell(control, hint, choice.action);
        last = control;
        lastHint = hint;
      }
      return choice.owns || Boolean(control && (pad.lt || pad.ltv >= 0.5));
    },
  };
}
