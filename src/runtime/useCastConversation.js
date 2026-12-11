import { useEffect, useRef, useState } from 'react';
import { createSocialFocus } from '../lib/ai/socialFocus';
import { createConversation } from '../lib/ai/conversation';

// Called in the world's own frame loop, before gameplay reads the same pad.
export function useCastConversation(enabled) {
  const [hint, setHint] = useState('');
  const state = useRef(null);
  if (!state.current) {
    const focus = createSocialFocus();
    const blocked = new Set();
    let lastHint = '';
    state.current = {
      enabled,
      respond: createConversation(),
      reset() { focus.reset(); },
      sample(raw, id, available = true, name = null) {
        const eligible = this.enabled && available && !document.hidden && document.hasFocus();
        const choice = focus.step(raw, id, eligible);
        const ps = raw?.family === 'playstation';
        const next = eligible && raw && id != null
          ? choice.target != null ? (ps ? 'Cross Talk / Square Greet / Triangle Challenge' : 'A Talk / X Greet / Y Challenge') : (ps ? 'Hold L2 to focus' : 'Hold LT to focus')
          : '';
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
    window.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', reset);
    return () => {
      reset();
      window.removeEventListener('blur', reset);
      document.removeEventListener('visibilitychange', reset);
    };
  }, [enabled]);
  return [state.current, enabled ? hint : ''];
}
