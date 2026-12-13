import { useEffect, useRef, useState } from 'react';
import { activePadModal } from '../../games/padModal';
import { readPad } from '../../games/pad';
import { createPadRest } from '../../../lib/padRest';

// The game takes movement and face buttons during play. Its surrounding
// Place dialog keeps the title, settings, result and pause buttons navigable.
export function useEpisodeControls() {
  const root = useRef(null);
  const [input] = useState(() => {
    const gate = createPadRest();
    let phaseOwner;
    const reset = () => { gate(null, true); phaseOwner = undefined; };
    const covered = () => {
      if (!root.current || document.hidden || !document.hasFocus()) return true;
      const place = root.current.closest('.rm-place');
      const modal = activePadModal();
      return place ? modal !== place : Boolean(modal || !root.current.contains(document.activeElement));
    };
    return {
      root, covered, reset,
      read(owns) {
        if (owns !== phaseOwner) gate(null, true);
        phaseOwner = owns;
        const raw = readPad();
        const pad = gate(raw, !raw || covered());
        return !pad || owns ? pad : { index: pad.index, start: pad.start };
      },
    };
  });
  useEffect(() => {
    window.addEventListener('blur', input.reset);
    document.addEventListener('visibilitychange', input.reset);
    return () => {
      window.removeEventListener('blur', input.reset);
      document.removeEventListener('visibilitychange', input.reset);
    };
  }, [input]);
  return input;
}
