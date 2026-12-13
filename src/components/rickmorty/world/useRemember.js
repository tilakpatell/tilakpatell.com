// The living cast's hook for Dimension C-137 (lane F): the world cast that the
// places' hunters and duellists remember Morty by (./remember.js), held for a
// visit and written as the page goes. RmWorld.jsx calls it once.
//
// retold(name, e): a board event's line retold from what its speaker remembers
// of earlier visits ('caught', 'spotted', 'bark'), the meeting noted to the one
// in it, and the event handed back with its line. remember(name, e) notes a
// meeting that is not a board event (a duel won).
import { useCallback, useEffect, useRef } from 'react';
import { createWorldCast } from '../../../lib/npc/world';
import { WORLD, barkLine, caughtLine, idOf, newVisit, notesOf, spottedLine } from './remember';

export function useRemember() {
  const cast = useRef(null);
  const visit = useRef(null);
  if (!cast.current) {
    cast.current = createWorldCast({ world: WORLD });
    visit.current = { ...newVisit(), memory: {} };
  }
  useEffect(() => {
    const over = () => cast.current?.flush();
    window.addEventListener('pagehide', over);
    return () => {
      window.removeEventListener('pagehide', over);
      over();
    };
  }, []);
  const remember = useCallback((name, e) => {
    for (const [id, note] of notesOf(visit.current, name, e)) cast.current?.note(id, { authored: true }, note);
  }, []);
  const retold = useCallback(
    (name, e) => {
      const recalled = e?.area && e.who ? (cast.current?.recall(idOf(e.area, e.who)) ?? {}) : {};
      const memory = visit.current.memory;
      if (name === 'caught') e = { ...e, text: caughtLine(e, recalled, memory) };
      else if (name === 'spotted') e = { ...e, text: spottedLine(e, recalled, memory) };
      else if (name === 'bark') e = { ...e, text: barkLine(e, recalled, memory) ?? e.text };
      remember(name, e);
      // (what the places' people said, for the browser checks: one line shows at a time)
      if (import.meta.env.DEV && e.text && ['caught', 'spotted', 'bark'].includes(name)) (window.__C137_SAID__ ??= []).push({ name, area: e.area, who: e.who, text: e.text });
      return e;
    },
    [remember],
  );
  return { retold, remember };
}
