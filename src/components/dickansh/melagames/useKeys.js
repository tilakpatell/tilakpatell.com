// A game's keys while its card is open over the party: heard at the window
// before anything else hears them, so the walk under the card doesn't take
// them for strides. Space and the letters are the game's; a key let go
// reaches everyone (a stride held as the card opened ends as it should).
//
// useKeys({ down(code, e), up(code, e) }, on)

import { useEffect, useRef } from 'react';

export function useKeys(keys, on = true) {
  const now = useRef(keys);
  now.current = keys;
  useEffect(() => {
    if (!on) return undefined;
    const down = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === 'Space') e.preventDefault(); // (the page doesn't scroll, a button in focus isn't pressed as well)
      if (!e.repeat) now.current.down?.(e.code, e);
    };
    const up = (e) => {
      if (e.code === 'Space') e.preventDefault();
      now.current.up?.(e.code, e);
    };
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    return () => {
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
    };
  }, [on]);
}
