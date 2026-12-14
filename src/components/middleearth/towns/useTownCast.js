import { useEffect, useRef } from 'react';
import { createWorldCast } from '../../../lib/npc/world';
import { WORLD, idOf, notesOf, townLines } from './remember';

// The living cast in a town of Middle-earth (./remember.js): the world cast for
// the town’s life, written as it is left or the page goes, and what the town’s
// world asks of it as you walk up to someone.
//
//   useTownCast(cast) → { line(c, rounds) → text }   cast: the town’s CAST; c: the row walked up to;
//     rounds: the town’s { [id]: turn } it keeps; a greeting first to someone met before, once a
//     visit a person (the round left where it was), else the round’s next line; the walk-up noted
export function useTownCast(cast) {
  const ref = useRef(null);
  if (!ref.current) {
    const world = createWorldCast({ world: WORLD });
    const lines = townLines(cast);
    const memory = {};
    ref.current = {
      world,
      line(c, rounds) {
        for (const [id, n] of notesOf(c)) world.note(id, { authored: true }, n);
        let line = lines.greet(c, world.recall(idOf(c.id)), memory);
        if (!line) {
          const n = rounds[c.id] ?? 0;
          rounds[c.id] = n + 1;
          line = lines.line(c, n);
        }
        // (what was said, for the browser checks)
        if (import.meta.env.DEV) (window.__TOWN_SAID__ ??= []).push({ id: c.id, line });
        return line;
      },
    };
  }
  useEffect(() => {
    const over = () => ref.current.world.flush();
    window.addEventListener('pagehide', over);
    return () => {
      window.removeEventListener('pagehide', over);
      over();
    };
  }, []);
  return ref.current;
}
