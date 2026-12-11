import { useEffect, useRef, useState } from 'react';
import { pageHasPad } from '../components/games/pad';
import { createSocialFocus, socialHint } from '../lib/ai/socialFocus';
import { createDesktopSocial, desktopSocialHint } from '../lib/ai/desktopSocial';
import { createConversation } from '../lib/ai/conversation';

// Called in the world's own frame loop, before gameplay reads the same pad.
export function useCastConversation(enabled) {
  const [hint, setHint] = useState('');
  const state = useRef(null);
  if (!state.current) {
    const focus = createSocialFocus();
    const blocked = new Set();
    const desktop = createDesktopSocial();
    let lastHint = '';
    state.current = {
      enabled,
      respond: createConversation(),
      desktop,
      reset() { focus.reset(); desktop.reset(); },
      sample(raw, id, available = true, name = null) {
        const eligible = this.enabled && available && !pageHasPad() && !document.hidden && document.hasFocus();
        const keyboard = desktop.step(id, eligible);
        const controller = focus.step(raw, id, eligible && !keyboard.owns);
        const choice = keyboard.owns ? keyboard : controller;
        let next = '';
        if (eligible && id != null) next = raw && !keyboard.owns ? socialHint(raw, controller.target != null) : desktopSocialHint(keyboard.target != null);
        const label = name && next ? name + ' · ' + next : next;
        if (label !== lastHint) { lastHint = label; setHint(label); }
        // On release, keep a held face button from becoming a jump or a shot.
        let pad = raw;
        for (const key of ['lt', 'a', 'x', 'y', 'rt']) {
          if (!raw?.[key]) blocked.delete(key);
          else if (choice.owns) blocked.add(key);
        }
        if (raw && (blocked.size || choice.owns)) {
          pad = { ...raw };
          for (const key of blocked) pad[key] = false;
          if (choice.owns || blocked.has('lt')) pad.ltv = 0;
          if (choice.owns || blocked.has('rt')) pad.rtv = 0;
        }
        return { pad, action: choice.action, target: choice.target };
      },
    };
  }
  state.current.enabled = enabled;
  useEffect(() => {
    const cast = state.current;
    const reset = () => cast.reset();
    if (!enabled) reset();
    const detach = enabled ? cast.desktop.attach(window) : null;
    window.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', reset);
    return () => {
      detach?.();
      reset();
      window.removeEventListener('blur', reset);
      document.removeEventListener('visibilitychange', reset);
    };
  }, [enabled]);
  return [state.current, enabled ? hint : ''];
}
