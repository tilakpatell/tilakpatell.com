// Rick's sounds: the designed ones (public/audio/rick/, made by
// scripts/rick-sounds.mjs, nothing recorded), played through the site's
// clips so the sound setting and a page's leaving hold for them. A sound
// with several takes never plays the same one twice running, and each plays
// a little higher or lower than the last, so a run of shots or steps is
// never one sample repeated. Each resolves to the clip's handle or null, so
// a caller falls back to the sound it had before.
//
//   RICK → { name: { takes, gain, spread } } (spread: how far its pitch may stray, as a share)
//   fileOf(name, take) → its path
//   takeAfter(takes, last, rand) → the next take, never `last` when there are two
//   rateOf(spread, rand) → a playback rate within the spread
//   rickSound(name, { gain }) → Promise<handle | null>
//   portalHum({ gain }) → { stop() }: a portal held open, looped until stopped
//   HUM → the loop's file and its period (three written, the middle one played)

import { audioContext, loadBuffer, output } from './audio';
import { playFile } from './clips';

export const RICK = Object.freeze({
  gun: { takes: 3, gain: 0.5, spread: 0.06 },
  'portal-open': { takes: 0, gain: 0.34, spread: 0.03 },
  'portal-close': { takes: 0, gain: 0.34, spread: 0.03 },
  'portal-through': { takes: 0, gain: 0.4, spread: 0.03 },
  'step-hard': { takes: 4, gain: 0.16, spread: 0.08 },
  'step-soft': { takes: 4, gain: 0.18, spread: 0.08 },
  hit: { takes: 3, gain: 0.45, spread: 0.07 },
});
export const HUM = Object.freeze({ src: '/audio/rick/portal-hold.mp3', period: 4, gain: 0.12 });

export const fileOf = (name, take) => `/audio/rick/${name}${take ? `-${take}` : ''}.mp3`;

export function takeAfter(takes, last, rand = Math.random) {
  if (takes <= 1) return takes;
  const pick = 1 + Math.min(takes - 2, Math.floor(rand() * (takes - 1)));
  return pick >= last && last >= 1 ? pick + 1 : pick;
}

export const rateOf = (spread, rand = Math.random) => 1 + (rand() * 2 - 1) * spread;

const last = {};
export function rickSound(name, { gain = 1 } = {}) {
  const row = RICK[name];
  if (!row) return Promise.resolve(null);
  const take = (last[name] = takeAfter(row.takes, last[name] ?? 0));
  return playFile(fileOf(name, take), { gain: row.gain * gain, rate: rateOf(row.spread) });
}

export function portalHum({ gain = 1 } = {}) {
  const ac = audioContext();
  const out = ac ? output() : null;
  let node = null;
  let level = null;
  let stopped = false;
  if (ac && out) {
    loadBuffer(HUM.src)
      .then((buf) => {
        if (stopped || !buf) return;
        node = ac.createBufferSource();
        node.buffer = buf;
        node.loop = true;
        node.loopStart = HUM.period;
        node.loopEnd = HUM.period * 2;
        level = ac.createGain();
        level.gain.setValueAtTime(0.0001, ac.currentTime);
        level.gain.linearRampToValueAtTime(HUM.gain * gain, ac.currentTime + 0.5);
        node.connect(level).connect(out);
        node.start(ac.currentTime, HUM.period);
      })
      .catch(() => {});
  }
  return {
    stop() {
      if (stopped) return;
      stopped = true;
      if (!node) return;
      const now = ac.currentTime;
      level.gain.cancelScheduledValues(now);
      level.gain.setValueAtTime(level.gain.value, now);
      level.gain.linearRampToValueAtTime(0.0001, now + 0.3);
      try {
        node.stop(now + 0.35);
      } catch {
        /* already stopped */
      }
    },
  };
}
