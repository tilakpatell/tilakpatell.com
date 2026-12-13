// The birthday clip in its corner (./HeroClip.jsx), as rules: no drawing and
// no player here, so it's all tested (./clipplay.test.js). The clip is the
// birthday video's 2:30 to 3:55 (./hero.js CLIP), in YouTube's own player,
// in sight; it's made behind the count, cued at 2:30 and paused, told to play
// at the boom, and its sound is the entry's.
//
// clipStart({ muted }) → the state before anything's happened (muted: the site's sound off)
// clipAfter(state, event) → { state, send: [func, …], gone }: what the clip
//   does next. `send` is the player's commands to post (its own API's names:
//   'playVideo', 'mute', 'unMute', 'pauseVideo'), in order; `gone` true once
//   the clip is over, closed or won't play, so the party's music may start.
// events: { type: 'loaded' } (the player's page is up: it's listened to),
//   { type: 'play', t } (the boom: play it), { type: 'news', news, t } (what
//   the player said, ./watch.js newsOf), { type: 'tick', t } (time passing,
//   seconds on the page's clock), { type: 'sound' } (sound on or off, by
//   hand), { type: 'close' } (closed by hand).
// The state: { turn (which of ./watch.js PLAYERS), loaded, want (play asked),
//   askedAt, moved (it's played), muted, quiet (it's playing muted because
//   the browser wouldn't let it start with sound: the "tap for sound" shows),
//   at (seconds into the clip), fault (./watch.js FAULTS' keys), stuck (it
//   never started: say how), faultAt, over }.
//
// A browser that won't start it with sound (no gesture it counts, an iPad's
// Safari) gets it muted after MUTED_AFTER seconds, the sound a tap away; one
// that won't start it at all gets STUCK_AFTER seconds, then the words and the
// link to YouTube. A player that can't play it asks YouTube's own next (the
// page makes it afresh on `turn`); one that still can't says so, and the clip
// is gone FAULT_FOR seconds after. A player that never says a word is gone
// the clip's length and SILENT_FOR seconds after play was asked.

import { CLIP } from './hero';
import { faultOf } from './watch';

export const LONG = CLIP.end - CLIP.start; // the clip's seconds
export const MUTED_AFTER = 3;
export const STUCK_AFTER = 12;
export const FAULT_FOR = 9;
export const SILENT_FOR = 20;

export const clipStart = ({ muted = false } = {}) => ({ turn: 0, loaded: false, want: false, askedAt: null, moved: false, muted, quiet: false, at: 0, fault: null, stuck: false, faultAt: null, over: false });

const done = (state) => ({ state: { ...state, over: true }, send: [], gone: true });

export function clipAfter(s, ev) {
  if (s.over) return { state: s, send: [], gone: true };
  switch (ev.type) {
    case 'loaded': {
      const state = { ...s, loaded: true };
      // (asked to play before its page was up: now)
      return { state, send: s.want ? (s.muted ? ['mute', 'playVideo'] : ['unMute', 'playVideo']) : [], gone: false };
    }
    case 'play': {
      if (s.want) return { state: s, send: [], gone: false };
      const state = { ...s, want: true, askedAt: ev.t };
      return { state, send: s.loaded ? (s.muted ? ['mute', 'playVideo'] : ['unMute', 'playVideo']) : [], gone: false };
    }
    case 'news': {
      const n = ev.news;
      if (!n) return { state: s, send: [], gone: false };
      if (n.error != null) {
        const what = faultOf(n.error, s.turn);
        // (the next player is made afresh: it's to be listened to, and told again)
        if (what === 'again') return { state: { ...s, turn: s.turn + 1, loaded: false, moved: false }, send: [], gone: false };
        return { state: { ...s, fault: what, faultAt: ev.t ?? 0 }, send: [], gone: false };
      }
      let state = s;
      if (typeof n.muted === 'boolean' && n.muted !== s.muted) state = { ...state, muted: n.muted, quiet: n.muted && state.quiet };
      if (n.state === 1 || (n.time ?? 0) > CLIP.start + 0.5) state = { ...state, moved: true, stuck: false };
      if (n.time != null) state = { ...state, at: Math.min(LONG, Math.max(0, n.time - CLIP.start)) };
      if (n.state === 0 || (n.time != null && n.time - CLIP.start >= LONG)) return done(state);
      return { state, send: [], gone: false };
    }
    case 'tick': {
      const t = ev.t;
      if (s.fault) return t - s.faultAt >= FAULT_FOR ? done(s) : { state: s, send: [], gone: false };
      if (!s.want || s.askedAt == null) return { state: s, send: [], gone: false };
      const since = t - s.askedAt;
      // (never a word from the player, blocked or offline: gone once the clip would have been)
      if (since >= LONG + SILENT_FOR && !s.moved) return done(s);
      if (s.moved) return { state: s, send: [], gone: false };
      if (since >= STUCK_AFTER && !s.stuck) return { state: { ...s, stuck: true }, send: [], gone: false };
      if (since >= MUTED_AFTER && !s.muted && s.loaded) return { state: { ...s, muted: true, quiet: true }, send: ['mute', 'playVideo'], gone: false };
      return { state: s, send: [], gone: false };
    }
    case 'sound': {
      if (s.muted) return { state: { ...s, muted: false, quiet: false }, send: ['unMute', ...(s.moved ? [] : ['playVideo'])], gone: false };
      return { state: { ...s, muted: true }, send: ['mute'], gone: false };
    }
    case 'close':
      return { state: { ...s, over: true }, send: ['pauseVideo'], gone: true };
    default:
      return { state: s, send: [], gone: false };
  }
}

// Where the corner player stands and how big, on a screen w × h (CSS px): in
// the entry the top right, under the slow motion's bar; at the party the
// bottom right, over the jump on a touch screen while walking; `big` its
// enlarged size. → { width, height, right, top } (the player's 16:9, its
// strip of controls, STRIP px or TOUCH_STRIP on a touch screen, and its
// border). Pure, so the corners are tested at the sizes the site supports.
export const STRIP = 40;
export const TOUCH_STRIP = 44;
const BORDER = 2;
export function cornerOf({ w, h, at = 'entry', big = false, touch = false, walking = false, nav = 68 }) {
  const width = Math.round(big ? Math.min(880, w * 0.56, ((h - nav - 48) * 16) / 9) : Math.min(400, Math.max(240, w * 0.26)));
  const height = Math.round(((width - BORDER) * 9) / 16) + (touch ? TOUCH_STRIP : STRIP) + BORDER;
  const right = 16;
  const bar = h * 0.12; // (the slow motion's black bar: ./hero.css .hx-bar)
  const top = at === 'entry' ? Math.round(Math.max(nav, bar) + 12) : Math.round(h - height - (touch && walking ? 112 : 16));
  return { width, height, right, top: Math.max(nav + 8, top) };
}
