// What a place's people do to Morty (stage.js's NPC behaviour, through the
// render state's emit), for ./RmWorld.jsx: caught, he's put back at the way
// in with what the catcher said, and the place settles; beaten in a duel,
// the same after he's gone down; a bark is a line said in passing; and the
// notes, wins, throws, tasks done and a duel's strikes. Moved out of
// RmWorld.jsx unchanged, everything it touches handed in.
//
// npcEvent(name, e, ctx): ctx = { s (the sim), cast (./useC137Cast.js's),
//   say, api (the scene's api ref), setFade, later(fn, ms), conversation,
//   reading(), won(area), complete(task), unlock(id), loadShots(), setDuel }

import { stopVoiced } from '../../../lib/voiced';
import { destinationById } from './dimensions/destinations';
import { behindYaw, newMorty } from './rules';
import { SAY } from './say';
import { FADE_MS, PITCH } from './sim';
import { sound } from './sound';

export function npcEvent(name, e, { s, cast, say, api, setFade, later, conversation, reading, won, complete, unlock, loadShots, setDuel }) {
  if (!(e = cast.hear(name, e, s))) return; // (a win's heard through a fade, ./news.js; the cast's line for it, noted)
  if (name === 'caught') {
    const d = destinationById(e.area);
    if (!d) return;
    stopVoiced(); // (a line still being said, the vat's say, is cut: the catch is what's said)
    say({ kind: 'say', who: e.name ?? SAY[e.who]?.who ?? null, text: e.text ?? d.caught ?? 'Caught.' });
    sound('grab');
    api.current?.shake?.(0.3); // (the Citadel's caught, the same grab)
    api.current?.play('scared', { hold: 0.4, layer: 'auto' });
    // a blink, and he's back at the way in
    s.fading = true;
    setFade('door');
    later(() => {
      s.m = newMorty(d.arrive);
      s.yaw = behindYaw(d.arrive.face);
      s.pitch = PITCH;
      s.dragAt = -1e9;
      s.used = new Set();
      s.escape = null;
      s.fading = false;
      api.current?.act(e.area, 'calm');
      setFade(null);
    }, FADE_MS);
  } else if (name === 'bark') {
    if (conversation.respond(e.area + '/' + e.who, 'talk', s.t)) return;
    if (s.t - (s.barkAt ?? -1e9) < 6) return;
    // (nor over what someone's saying to him while it's still being said,
    // nor over a line on the toast still being read: an episode's closing one)
    if (s.talk && s.talk.area === s.area && s.t - s.talk.at < s.talk.hold) return;
    if (reading()) return;
    s.barkAt = s.t;
    say({ kind: 'say', who: e.name ?? SAY[e.who]?.who ?? null, text: e.text });
  } else if (name === 'miss') sound('ouch');
  else if (name === 'won') e.again && won(e.area);
  else if (name === 'note') {
    // what the street's stone said as it landed, and Morty's throw (`after`: behind the line that's up, a duellist who didn't load)
    say({ kind: 'note', text: e.text, bad: e.bad }, { after: e.after });
    if (e.sound) sound(e.sound);
  } else if (name === 'throw') api.current?.play('wave', { layer: 'upper' });
  else if (name === 'done') {
    complete(e.task);
    if (e.unlock) unlock(e.unlock); // (a game whose win is an achievement: the vat's)
  }
  else if (name === 'spotted') {
    // someone's seen him: a word and a sound, not too often
    if (s.t - (s.spottedAt ?? -1e9) < 8) return;
    s.spottedAt = s.t;
    sound('alarm');
    say({ kind: 'say', who: e.name ?? SAY[e.who]?.who ?? null, text: e.text ?? 'They’ve seen you.' });
  } else if (name === 'duel') {
    // the fight's on: the hearts show, and F fires (its bolts loaded now)
    loadShots();
    s.duel = { who: e.who, name: e.name ?? null, hp: e.hp, max: e.max, mortyHp: e.mortyHp, mortyMax: e.mortyMax };
    setDuel({ ...s.duel });
    sound('zap');
  } else if (name === 'strike') {
    s.duel = { who: e.who, name: e.name ?? null, hp: e.hp, max: e.max, mortyHp: e.mortyHp, mortyMax: e.mortyMax };
    setDuel({ ...s.duel });
    sound('thud');
    if (e.beaten) {
      // beaten: he goes down, and comes round at the way in; the fight's off till the next try
      api.current?.play('fall', { hold: 1.2 });
      say({ kind: 'say', who: e.name ?? SAY[e.who]?.who ?? null, text: e.text ?? 'Beaten.' });
      const d = destinationById(e.area);
      s.fading = true;
      later(() => {
        setFade('door');
        later(() => {
          if (d) {
            s.m = newMorty(d.arrive);
            s.yaw = behindYaw(d.arrive.face);
            s.pitch = PITCH;
            s.dragAt = -1e9;
          }
          s.used = new Set();
          s.escape = null;
          s.duel = null;
          setDuel(null);
          s.fading = false;
          api.current?.act(e.area, 'calm');
          setFade(null);
        }, FADE_MS);
      }, 1400);
    } else api.current?.play('hit', { layer: 'auto' });
  }
}
