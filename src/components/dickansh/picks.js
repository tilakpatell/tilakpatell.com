// What the party's music finder knows (./MusicFind.jsx): where a search
// goes, and the songs picked so far, kept in the browser between visits.
// Google shows inside the finder (with `igu=1` it lets itself be framed);
// YouTube won't be shown inside another page, so it opens in a tab of its
// own, and a link copied from there is pasted back and played here.
//
// Everything YouTube lets be embedded plays in the party, through its own
// player: a video, a playlist, an album. What it won't (its pages) isn't
// forced: a page that refuses a frame is opened in a tab of its own.
//
// googleFor(q, { videos }) → the address of Google's results for q, framed
//   (its video results with `videos`)
// youtubeFor(q) → the address of YouTube's results for q, for a tab
// pickOf(text) → { kind: 'video' | 'list', id } from a link (or a bare id), or null
// addPick(picks, text, now) → { picks, pick } (pick null: nothing to play in it)
// dropPick(picks, id) → picks without it
// readPicks(store) / writePicks(store, picks): from and to localStorage
// searchUrl(q, key) / resultsOf(json): YouTube's search inside the finder
//   (only what may be embedded),
//   where the site has a YouTube Data API key (VITE_YOUTUBE_KEY, limited to
//   the site's own address in Google's console); without one, Google's
//   video results stand in

import { videoOf } from './watch';

export const GOOGLE_HOME = 'https://www.google.com/webhp?igu=1';
export const KEY = 'tp-dickansh-picks';
export const MAX = 24;

// a few places to start looking, typed for you
export const IDEAS = ['Dhurandhar songs', 'Telugu mass songs', 'Pushpa 2 songs', 'Tollywood party songs', 'Bollywood party mix', 'Telugu birthday song'];

export const googleFor = (q, { videos = false } = {}) => {
  const s = String(q ?? '').trim();
  return s ? `https://www.google.com/search?igu=1${videos ? '&tbm=vid' : ''}&q=${encodeURIComponent(s)}` : GOOGLE_HOME;
};
export const youtubeFor = (q) => {
  const s = String(q ?? '').trim();
  return s ? `https://www.youtube.com/results?search_query=${encodeURIComponent(s)}` : 'https://www.youtube.com/';
};

// a link's video, or its playlist where it names no one video (a bare
// id is a video's)
const LIST = /^[\w-]{10,64}$/;
export function pickOf(text) {
  const video = videoOf(text);
  const s = String(text ?? '').trim();
  let list = null;
  try {
    const url = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    if (/(^|\.)youtube(-nocookie)?\.com$/i.test(url.hostname)) list = url.searchParams.get('list');
  } catch {
    list = null;
  }
  // (a mix, RD…, is made for the one watching and won't play embedded)
  if (video) return { kind: 'video', id: video };
  return list && LIST.test(list) && !/^RD/.test(list) ? { kind: 'list', id: list } : null;
}
const valid = (p) => Boolean(p) && Number.isFinite(p.at) && (p.kind === 'list' ? LIST.test(String(p.id)) : videoOf(p.id) === p.id);

// a pick, newest first, once each
export function addPick(picks, text, now = Date.now()) {
  const pick = pickOf(text);
  if (!pick) return { picks, pick: null };
  const rest = picks.filter((p) => p.id !== pick.id);
  return { picks: [{ ...pick, at: now }, ...rest].slice(0, MAX), pick };
}

export const dropPick = (picks, id) => picks.filter((p) => p.id !== id);

export function readPicks(store) {
  try {
    const list = JSON.parse(store?.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list.filter(valid).map((p) => ({ kind: p.kind === 'list' ? 'list' : 'video', id: p.id, at: p.at })).slice(0, MAX) : [];
  } catch {
    return [];
  }
}

export function writePicks(store, picks) {
  try {
    store?.setItem(KEY, JSON.stringify(picks.slice(0, MAX)));
  } catch {
    /* (a full or closed store: the picks last the visit) */
  }
}

export const thumbOf = (p) => (p.kind === 'list' ? null : `https://i.ytimg.com/vi/${p.id}/mqdefault.jpg`);

export const searchUrl = (q, key) => `https://www.googleapis.com/youtube/v3/search?${new URLSearchParams({ part: 'snippet', type: 'video', videoEmbeddable: 'true', maxResults: '12', q: String(q ?? '').trim(), key })}`;

// YouTube's search, as picks with a title and a channel
export function resultsOf(json) {
  const items = Array.isArray(json?.items) ? json.items : [];
  return items
    .map((it) => {
      const kind = it?.id?.kind === 'youtube#playlist' ? 'list' : 'video';
      const id = kind === 'list' ? it.id.playlistId : it?.id?.videoId;
      const ok = kind === 'list' ? LIST.test(String(id)) : videoOf(id) === id;
      return ok ? { kind, id, title: String(it.snippet?.title ?? '').slice(0, 140), by: String(it.snippet?.channelTitle ?? '').slice(0, 80), thumb: it.snippet?.thumbnails?.medium?.url ?? null } : null;
    })
    .filter(Boolean);
}
