// The party's own music: a friend's playlist for Dickansh (its name and
// whose it is are ./names.js's `playlist` and `playlistBy`), as YouTube ids
// (./tracks.json, found from the playlist by scripts/dickansh-beats; 93 of
// its 94), played in YouTube's own player like every song in the world, and
// his speech at graduation, which comes in over the music a while after it
// starts (the music ducks under it, never stops), and again later on.
//
// OURS: { name, by, tracks: [{ id, title, who, secs }] } (name and by read
//   at the time, from ./names.js)
// embedOurs({ origin, player, from }) → the player's address: the song at
//   `from`, then the rest of the list, round again
// songOf(news, last, from) → the id playing, from the player's word
//   (./watch.js newsOf: its `video`, or its `index` in the list as played)
// SPEECH: { id, title (./names.js's `speech`), after (s of music before he speaks), again (s from
//   the end of it to the next time), duck (the music's volume under him) }

import TRACKS from './tracks.json';
import { nameOf } from './names';
import { PLAYER } from './watch';

export const OURS = {
  get name() {
    return nameOf('playlist');
  },
  get by() {
    return nameOf('playlistBy');
  },
  tracks: TRACKS.tracks,
};

export const SPEECH = {
  id: 'saQ8tPK61o8',
  get title() {
    return nameOf('speech');
  },
  after: 95,
  again: 900,
  duck: 35,
};

// the list as played from `from`: that song, the rest after it, the ones before
const order = (from) => {
  const ids = OURS.tracks.map((t) => t.id);
  const k = ((from % ids.length) + ids.length) % ids.length;
  return [...ids.slice(k), ...ids.slice(0, k)];
};

export function embedOurs({ origin, player = PLAYER, from = 0 } = {}) {
  const [first, ...rest] = order(from);
  const q = new URLSearchParams({ autoplay: '1', playsinline: '1', rel: '0', enablejsapi: '1', origin: String(origin ?? ''), playlist: rest.join(','), loop: '1' });
  return `${player}/embed/${first}?${q}`;
}

export function songOf(news, last, from = 0) {
  if (news?.video) return news.video;
  if (Number.isInteger(news?.index)) return order(from)[news.index] ?? last;
  return last;
}
