// The party's own music: Sai's playlist for Dickansh, as YouTube ids
// (./tracks.json, found from the playlist by scripts/dickansh-beats; 86 of
// its 94), played in YouTube's own player like every song in the world, and
// his speech at graduation, which comes in over the music a while after it
// starts (the music ducks under it, never stops), and again later on.
//
// SAI: { name, tracks: [{ id, title, who, secs }] }
// embedSai({ origin, player, from }) → the player's address: the song at
//   `from`, then the rest of the list, round again
// songOf(news, last, from) → the id playing, from the player's word
//   (./watch.js newsOf: its `video`, or its `index` in the list as played)
// SPEECH: { id, title, after (s of music before he speaks), again (s from
//   the end of it to the next time), duck (the music's volume under him) }

import TRACKS from './tracks.json';
import { PLAYER } from './watch';

export const SAI = { name: 'Sai’s playlist', by: 'Sai Muppasani', tracks: TRACKS.tracks };

export const SPEECH = { id: 'saQ8tPK61o8', title: 'Eekansh’s speech at graduation, GMHS class of 2023', after: 95, again: 900, duck: 35 };

// the list as played from `from`: that song, the rest after it, the ones before
const order = (from) => {
  const ids = SAI.tracks.map((t) => t.id);
  const k = ((from % ids.length) + ids.length) % ids.length;
  return [...ids.slice(k), ...ids.slice(0, k)];
};

export function embedSai({ origin, player = PLAYER, from = 0 } = {}) {
  const [first, ...rest] = order(from);
  const q = new URLSearchParams({ autoplay: '1', playsinline: '1', rel: '0', enablejsapi: '1', origin: String(origin ?? ''), playlist: rest.join(','), loop: '1' });
  return `${player}/embed/${first}?${q}`;
}

export function songOf(news, last, from = 0) {
  if (news?.video) return news.video;
  if (Number.isInteger(news?.index)) return order(from)[news.index] ?? last;
  return last;
}
