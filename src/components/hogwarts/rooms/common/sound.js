// What each common room sounds like (docs/superpowers/specs/2026-12-03-
// hogwarts-houses-design.md), made here on the runtime’s bus (rt.audio),
// nothing sampled: a bed or two of noise through a filter, held under the
// room, and now and then a sound of its own over them. Gryffindor: the fire
// crackling (pops of bright noise) over its low roar, and the room’s murmur.
// Slytherin: the lake’s deep hum through the glass, a drip somewhere, the
// glass creaking. Ravenclaw: the wind round the tower, a high chime as if
// the stars on the dome rang. Hufflepuff: the breeze in the grass at the
// windows, birds, the kettle singing low. Quiet: a room is to sit in.
//
//   SOUNDS: { [room]: { beds: [{ type, freq, q, level, swell }], events: [{ kind, every: [s0, s1], level }] } }
//   eventTimes(room, seed, seconds) → [{ t, kind }] (pure: when the room’s own sounds come)
//   createRoomSound(rt, room) → { step(dt), dispose() }

export const SOUNDS = {
  gryffindor: {
    beds: [
      { type: 'lowpass', freq: 240, q: 0.7, level: 0.05, swell: 0.3 },
      { type: 'bandpass', freq: 520, q: 0.9, level: 0.012, swell: 0.6 },
    ],
    events: [{ kind: 'pop', every: [0.15, 0.9], level: 0.05 }],
  },
  slytherin: {
    beds: [{ type: 'lowpass', freq: 110, q: 1.2, level: 0.08, swell: 0.5 }],
    events: [
      { kind: 'drip', every: [3, 9], level: 0.03 },
      { kind: 'creak', every: [18, 40], level: 0.025 },
    ],
  },
  ravenclaw: {
    beds: [{ type: 'bandpass', freq: 700, q: 0.5, level: 0.035, swell: 0.8 }],
    events: [{ kind: 'chime', every: [9, 22], level: 0.02 }],
  },
  hufflepuff: {
    beds: [{ type: 'highpass', freq: 2600, q: 0.5, level: 0.008, swell: 0.7 }],
    events: [
      { kind: 'bird', every: [2.5, 8], level: 0.018 },
      { kind: 'pop', every: [0.6, 2.2], level: 0.018 },
    ],
  },
};

// mulberry32
function rngOf(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function eventTimes(room, seed, seconds) {
  const out = [];
  const r = rngOf(seed);
  for (const e of SOUNDS[room]?.events ?? []) {
    for (let t = e.every[0] + r() * (e.every[1] - e.every[0]); t < seconds; t += e.every[0] + r() * (e.every[1] - e.every[0])) out.push({ t, kind: e.kind });
  }
  return out.sort((a, b) => a.t - b.t);
}

export function createRoomSound(rt, room) {
  const recipe = SOUNDS[room];
  const ctx = rt?.audio?.context?.();
  const bus = rt?.audio?.bus?.();
  if (!recipe || !ctx || !bus || ctx.state === 'closed') return { step() {}, dispose() {} };
  const out = ctx.createGain();
  out.gain.value = 0;
  out.gain.setTargetAtTime(1, ctx.currentTime, 1.2);
  out.connect(bus);
  const r = rngOf(room.length * 977);
  const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
  const live = new Set();
  const beds = recipe.beds.map((b) => {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = b.type;
    f.frequency.value = b.freq;
    f.Q.value = b.q;
    const g = ctx.createGain();
    g.gain.value = b.level;
    src.connect(f).connect(g).connect(out);
    src.start(0, r() * 2);
    return { ...b, src, g };
  });
  const once = (node, stop) => {
    live.add(node);
    node.onended = () => live.delete(node);
    node.start?.();
    node.stop?.(stop);
  };
  // the room’s own sounds, each a few nodes that end themselves
  const play = {
    pop(level) {
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = noise;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 1800 + r() * 2600;
      f.Q.value = 1.5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(level * (0.4 + r()), now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.03 + r() * 0.05);
      src.connect(f).connect(g).connect(out);
      src.start(now, r() * 2);
      src.stop(now + 0.12);
      live.add(src);
      src.onended = () => live.delete(src);
    },
    tone(level, f0, f1, dur, type = 'sine') {
      const now = ctx.currentTime;
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f0, now);
      o.frequency.exponentialRampToValueAtTime(f1, now + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(level, now + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      o.connect(g).connect(out);
      once(o, now + dur + 0.05);
    },
    drip(level) {
      play.tone(level, 1400 + r() * 500, 700, 0.18);
    },
    creak(level) {
      play.tone(level, 90 + r() * 40, 70, 1.4, 'sawtooth');
    },
    chime(level) {
      const f = [1568, 1760, 2093, 2349][Math.floor(r() * 4)];
      play.tone(level, f, f * 0.998, 3.2);
      play.tone(level * 0.4, f * 2.76, f * 2.75, 1.6);
    },
    bird(level) {
      const f = 3200 + r() * 1500;
      for (let i = 0; i < 2 + Math.floor(r() * 3); i++) setTimeout(() => !gone && play.tone(level, f, f * (1.2 + r() * 0.3), 0.09), i * 120);
    },
  };
  const events = recipe.events.map((e) => ({ ...e, next: e.every[0] + r() * (e.every[1] - e.every[0]) }));
  let t = 0;
  let gone = false;
  return {
    step(dt) {
      t += dt;
      // (the beds swell and fall slowly, each on its own)
      for (const [i, b] of beds.entries()) b.g.gain.setTargetAtTime(b.level * (1 + Math.sin(t * 0.21 + i * 2.1) * b.swell * 0.5), ctx.currentTime, 0.8);
      for (const e of events) {
        if (t < e.next) continue;
        e.next = t + e.every[0] + r() * (e.every[1] - e.every[0]);
        play[e.kind]?.(e.level);
      }
    },
    dispose() {
      gone = true;
      out.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
      setTimeout(() => {
        for (const b of beds) b.src.stop();
        for (const n of live) n.stop?.();
        out.disconnect();
      }, 800);
    },
  };
}
