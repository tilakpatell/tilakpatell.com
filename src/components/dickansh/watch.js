// Watching something together in the picture hall: one video, the same
// second of it on everyone's screen. The show is a few plain numbers that go
// round the room (./party.js), and each browser plays its own copy of the
// video to match: nothing is streamed from one visitor to another, so there
// is nothing to lag. The video is a YouTube one, by its link.
//
// videoOf(text) → the video's id from a link (or a bare id), or null
// showOf(v, t, on, now, by) → a show: video v at t seconds, as of `now` (ms
//   on the wall clock), playing or held, set by `by`; v null is the screen
//   given back to the reel
// whereAt(show, now) → the second it should be at now
// fresher(a, b) → is show a the later word than b
// valid(msg, now) → is this, off the wire, a show
// jumped(prev, next) → did the player move by the viewer's own hand between
//   two reads ({ t, at }): back, or on by more than the clock explains
// embedOf(show, now, origin, player?) → the player's address (PLAYERS: the
//   one that sets no cookie, then YouTube's own; faultOf says when to turn
//   to the second and what to say when neither plays it)
// quadCss(w, h, q) → the CSS transform that lays a w × h box on the four
//   corners q = [x, y] × 4 (top left, top right, bottom right, bottom left)
// wallAfter(shows, news) → what the party's wall shows once a player's news
//   (newsOf) is in: 'still' (the still, till it plays), 'playing' (YouTube's
//   player from then on, paused or not) or 'refused' (it won't play here)
// stillOf(pick) → a still of a video ({ kind, id }) to show till it plays
// wallAt(mode, w, h, q) → where the party's wall is laid (quadCss), or null
//   for hidden: only at the party ('hero' or 'party'), never once you've
//   gone, by the gazebo, Esc or the menu, and never with no screen in sight

export const DRIFT = 1.5; // seconds a player may be out before it's put right
const ID = /^[\w-]{11}$/;
const HOSTS = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com'];
export const PLAYER = 'https://www.youtube-nocookie.com';
// Where a video is asked for, in turn: the site that sets no cookie, then
// YouTube's own, which now and then plays what the first says is unavailable.
export const PLAYERS = [PLAYER, 'https://www.youtube.com'];

// What the player's own error means for whoever is watching (its codes:
// 2 a bad id, 5 a player that can't, 100 gone or private, 101 and 150 its
// owner lets it play on YouTube alone, 153 a page that didn't say who it is).
// 'again': worth asking the other player; then what to say of it.
export function faultOf(code, tried = 0) {
  if (code === 100 || code === 2) return 'gone';
  if (tried + 1 < PLAYERS.length) return 'again';
  return code === 101 || code === 150 ? 'owner' : 'fault';
}
export const FAULTS = {
  gone: 'That video is gone, or private. Put another on.',
  owner: 'Its owner only lets this one play on YouTube itself. Put another on, or open it there.',
  fault: 'The player won’t start this one here. Put another on, or open it on YouTube.',
};
export const onYouTube = (v) => `https://www.youtube.com/watch?v=${v}`;

// What a player's message says, however it's put: { state, time, error },
// each null where it says nothing of it (`info` is onStateChange's number,
// onError's code, or infoDelivery's object), `video` and `index` where it
// says which video of a playlist it's on, and `muted` where it says whether
// its sound is off. Null for what isn't a message.
export function newsOf(raw) {
  let d = raw;
  if (typeof d === 'string') {
    try {
      d = JSON.parse(d);
    } catch {
      return null;
    }
  }
  if (!d || typeof d !== 'object') return null;
  const info = d.info;
  const error = d.event === 'onError' && Number.isFinite(Number(info)) ? Number(info) : null;
  const state = d.event === 'onStateChange' && typeof info === 'number' ? info : typeof info?.playerState === 'number' ? info.playerState : null;
  const time = typeof info?.currentTime === 'number' && Number.isFinite(info.currentTime) ? info.currentTime : null;
  const news = { state, time, error };
  // (which video, when the player says: the playlist's player moves on by itself)
  const video = info?.videoData?.video_id;
  if (typeof video === 'string' && ID.test(video)) news.video = video;
  if (Number.isInteger(info?.playlistIndex)) news.index = info.playlistIndex;
  // (and whether it's muted, where it says: a player started muted waits on a tap for its sound)
  if (typeof info?.muted === 'boolean') news.muted = info.muted;
  return news;
}

// (a still is shown only till the player plays: it's never over YouTube's
// player while it plays)
export function wallAfter(shows, news) {
  if (news?.error != null) return 'refused';
  if (news?.state === 1) return 'playing';
  return shows;
}
// (YouTube's own still, 4:3 with the bars in it: laid 16:9 to cover, it's
// the picture and nothing of the bars)
export const stillOf = (pick) => (pick?.kind !== 'list' && ID.test(String(pick?.id)) ? `https://i.ytimg.com/vi/${pick.id}/hqdefault.jpg` : null);

export function videoOf(text) {
  const s = String(text ?? '').trim();
  if (ID.test(s)) return s;
  let url;
  try {
    url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  const parts = url.pathname.split('/').filter(Boolean);
  let id = null;
  if (host === 'youtu.be') id = parts[0];
  else if (HOSTS.includes(host)) id = parts[0] === 'watch' ? url.searchParams.get('v') : ['embed', 'shorts', 'live', 'v'].includes(parts[0]) ? parts[1] : null;
  return id && ID.test(id) ? id : null;
}

export const showOf = (v, t, on, now, by = '') => ({ v: v ?? null, t: Math.max(0, Number(t) || 0), w: now, on: Boolean(v) && Boolean(on), by: String(by) });

export const whereAt = (show, now) => (show.on ? show.t + Math.max(0, now - show.w) / 1000 : show.t);

export const fresher = (a, b) => Boolean(a) && (!b || a.w > b.w || (a.w === b.w && a.by > b.by));

// (a show stamped well into the future would outrank every word after it)
export const valid = (m, now) => Boolean(m) && typeof m === 'object' && (m.v === null || (typeof m.v === 'string' && ID.test(m.v))) && Number.isFinite(m.t) && m.t >= 0 && m.t < 1e6 && Number.isFinite(m.w) && m.w <= now + 60000 && typeof m.on === 'boolean' && typeof m.by === 'string' && m.by.length <= 64;

export function jumped(prev, next) {
  const moved = next.t - prev.t;
  return moved < -1 || moved - (next.at - prev.at) / 1000 > DRIFT;
}

export function embedOf(show, now, origin, player = PLAYER) {
  const q = new URLSearchParams({ enablejsapi: '1', autoplay: show.on ? '1' : '0', playsinline: '1', rel: '0', start: String(Math.floor(whereAt(show, now))), origin });
  return `${player}/embed/${show.v}?${q}`;
}

export const wallAt = (mode, w, h, q) => ((mode === 'party' || mode === 'hero') && q ? quadCss(w, h, q) : null);

// the unit square onto the four corners (Heckbert's), then the box onto the square
export function quadCss(w, h, q) {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = q;
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const sx = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const sy = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(den) < 1e-9) return null;
  const g = (sx * dy2 - dx2 * sy) / den;
  const k = (dx1 * sy - sx * dy1) / den;
  const m = [(x1 - x0 + g * x1) / w, (y1 - y0 + g * y1) / w, 0, g / w, (x3 - x0 + k * x3) / h, (y3 - y0 + k * y3) / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1];
  return m.every(Number.isFinite) ? `matrix3d(${m.map((n) => +n.toFixed(12)).join(',')})` : null;
}
