import { useEffect, useRef } from 'react';
import { createWorldCast } from '../../../lib/npc/world';
import { WORLD, copId, copLine, greetLine, idOf, notesOf, talkLine } from './remember';

// The living cast in the Citadel (./remember.js): the world cast for the page's
// life, written as the page goes, and what CitadelWorld.jsx asks of it, so the
// world's own file stays its size.
//
//   useCitadelCast() → { cop(n) → a SHOUTS line, seen(n), caught(n),
//     talk(written, turn) → the person's line, greeting first to someone met before, said(id, line) }
//     turn(): called for the round's next turn only when no greeting is said
export function useCitadelCast() {
  const ref = useRef(null);
  if (!ref.current) {
    const cast = createWorldCast({ world: WORLD });
    const memory = {};
    const note = (e) => {
      for (const [id, n] of notesOf(e)) cast.note(id, { authored: true }, n);
    };
    ref.current = {
      cast,
      // (the three shouts by the same pick, through the cast: a cop who grabbed him before says so)
      cop: (n) => copLine(n, cast.recall(copId(n)), memory),
      seen: (n) => note({ type: 'seen', cop: n }),
      caught: (n) => note({ type: 'caught', cop: n }),
      // someone met before greets him first, a beat of its own; then the round, through the cast
      talk(written, turn) {
        note({ type: 'talk', id: written.id });
        return greetLine(written, cast.recall(idOf(written.id)), memory) ?? talkLine(written, turn());
      },
      // (what was said, for the browser checks)
      said: (id, line) => import.meta.env.DEV && (window.__CITADEL_SAID__ ??= []).push({ id, line }),
    };
  }
  useEffect(() => {
    const over = () => ref.current.cast.flush();
    window.addEventListener('pagehide', over);
    return () => {
      window.removeEventListener('pagehide', over);
      over();
    };
  }, []);
  return ref.current;
}
