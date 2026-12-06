import { useEffect, useRef, useState } from 'react';
import { useTravellers } from '../middleearth/shared/travellers';
import { useOnline } from '../universe/shared/online';
import { roomOf } from './hall';
import { joinParty } from './party';

// Walking one of this world's places with everyone else who's there: while
// you're on foot in it and online (the site's own switch and callsign), each
// of you is drawn in the others' world as who you chose, with your name over
// you. The places: the party at Granby Ct (./granbywalk.js), the island and
// the terraces (./hallwalk.js, which draws a room's rows on the floor it's
// for); the picture hall has its own, with its screen and voices
// (./HallHud.jsx), done the same way.
//
// Where each of you stands goes round the site's link for walkable places
// (useTravellers, with height and pace, for the dais, the house's floors and
// the island's terraces), and who each walks as round the world's own room
// (./party.js, at the place's name). Both rooms are named from the museum as
// opened (./hall.js roomOf: a hash of what only the password opens), a room a
// place, so nobody without the password can find them; the relays that carry
// them are public, and nothing passes but names, figures and where you stand.
//
// useWalkOnline({ exhibits, at, up, where, draw, who }) → { on, count, allies, join, available }
//   at: the place's name ('granby', 'island', a terrace's); up: whether you're on foot there
//   where() → your state ({ x, z, y, face, moving, speed }) or null; draw(rows, at) the others
//   (none, as you leave);
//   who() → who you walk as ({ id, look }) or null. (The three asked each beat, so
//   they may change from render to render.)
// What it returns is for a chip (runtime/hud PlayersChip): how many others
// are here, and a way to go online.
const BEAT = 100; // ms: your step sent, and the others drawn

export function useWalkOnline({ exhibits, at, up, where, draw, who }) {
  const online = useOnline();
  const name = online?.name ?? null;
  const [room, setRoom] = useState(null);
  const party = useRef(null);
  const whoRef = useRef(null);
  const fns = useRef(null);
  fns.current = { where, draw, who };

  // the rooms, from the museum as opened: the same for everyone it opens for
  useEffect(() => {
    let gone = false;
    if (!exhibits) return undefined;
    roomOf(JSON.stringify(exhibits))
      .then((r) => !gone && setRoom(r))
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [exhibits]);

  const live = Boolean(up && room && at);
  const trav = useTravellers(room ? `${room.room}-${at}` : (at ?? 'walk'), live, { motion: true });
  const link = trav.ref;

  // each beat: where you are, out; everyone else, drawn as who they've said they walk as
  useEffect(() => {
    if (!live) return undefined;
    const beat = setInterval(() => {
      const f = fns.current;
      const me = f.where();
      if (!me) return;
      link.current?.pose(me);
      const figs = party.current?.people();
      f.draw((link.current?.list() ?? []).map((row) => ({ ...row, ...(figs?.get(row.name) ?? null) })), at);
      const mine = f.who();
      // (a new figure, or a new look: each wear is a new `mine`)
      if (mine && mine !== whoRef.current) {
        whoRef.current = mine;
        party.current?.hail();
      }
    }, BEAT);
    return () => {
      clearInterval(beat);
      fns.current.draw([], at);
    };
  }, [live, link, at]);

  // who you walk as, said round the world's own room
  useEffect(() => {
    if (!trav.on || !live) return undefined;
    let gone = false;
    let mine = null;
    (async () => {
      // (the QA scripts can hand in a room of their own, in development only)
      const join = import.meta.env.DEV && window.__TOWN_RELAY__ ? await window.__TOWN_RELAY__() : (await import('../universe/shared/room')).joinAsVisitor;
      if (gone) return;
      mine = joinParty({ join, room: room.room, key: room.key, name: name ?? 'Friend', at, me: () => fns.current.who() ?? null });
      party.current = mine;
    })().catch(() => {});
    return () => {
      gone = true;
      mine?.leave();
      party.current = null;
      whoRef.current = null;
    };
  }, [trav.on, live, room, name, at]);

  return { on: trav.on, count: trav.count, allies: trav.allies, join: trav.join, available: trav.available };
}
