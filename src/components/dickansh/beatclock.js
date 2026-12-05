// The party's one clock: where in the music it is. Everything that moves on
// the beat at Granby Ct (the lights, the floor, the crowd, the elephants, the
// bursts on a drop) reads this, so it all moves together and with the song.
//
// A song's map comes from beats.json (scripts/dickansh-beats/beats.py: each
// bar's first beat, its loudness, where it builds, drops and breaks); with no
// map (the synthesised hype beat, a song not analysed yet) the synth loop's
// map stands in, at its tempo: a groove, a build, a drop, a break, round.
//
// readMap(entry) → { bpm, bars: [s], level: [0..1], sections: [{ bar, kind }] }
//   or null (an entry of beats.json; kind 'build' | 'drop' | 'break')
// synthMap(bpm) → the synth loop's map, endless
// synthSection(bar) → { kind, start, len } of the synth loop at that bar
// clockAt(map, t) → { bpm, beat, phase, hit, bar, barPhase, section, u, drop, level }
//   at t seconds into the song: `beat` counted from its first bar, `phase`
//   0..1 through the beat, `hit` 1 on the beat falling away through it,
//   `section` 'groove' | 'build' | 'drop' | 'break', `u` 0..1 through it,
//   `drop` true through the drop's first bar, `level` the bar's loudness 0..1

const KINDS = { b: 'build', d: 'drop', r: 'break' };
// how long a drop or a break lasts when nothing comes after it, in bars
const LASTS = { drop: 16, break: 8 };
// the synth loop, as [kind, bars]
export const SYNTH = [
  ['groove', 16],
  ['build', 8],
  ['drop', 16],
  ['break', 8],
];
const CYCLE = SYNTH.reduce((n, [, len]) => n + len, 0);
const SYNTH_LEVEL = { groove: 0.65, build: 0.7, drop: 1, break: 0.3 };

export function readMap(entry) {
  if (!entry?.bars?.length) return null;
  const bars = [];
  let at = 0;
  entry.bars.forEach((ms, i) => {
    at = i === 0 ? ms : at + ms;
    bars.push(at / 1000);
  });
  const level = Array.from(String(entry.energy ?? ''), (d) => Number(d) / 9);
  const sections = (entry.sections ?? []).filter(([, k]) => KINDS[k]).map(([bar, k]) => ({ bar, kind: KINDS[k] }));
  return { bpm: entry.bpm, bars, level, sections };
}

export const synthMap = (bpm = 128) => ({ bpm, synth: true });

export function synthSection(bar) {
  const b = ((Math.floor(bar) % CYCLE) + CYCLE) % CYCLE;
  let start = 0;
  for (const [kind, len] of SYNTH) {
    if (b < start + len) return { kind, start: Math.floor(bar) - (b - start), len };
    start += len;
  }
  return { kind: 'groove', start: Math.floor(bar), len: 16 };
}

// the last bar starting at or before t (-1 before the first)
function barOf(bars, t) {
  let lo = 0;
  let hi = bars.length - 1;
  if (t < bars[0]) return -1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (bars[mid] <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function sectionOf(map, bar) {
  let at = null;
  let next = null;
  for (const s of map.sections) {
    if (s.bar <= bar) at = s;
    else if (!next) next = s;
  }
  if (!at) return { kind: 'groove', start: 0, len: next ? next.bar : Infinity };
  const runs = LASTS[at.kind];
  const until = next ? next.bar : Infinity;
  if (runs && bar >= at.bar + runs && bar < until) return { kind: 'groove', start: at.bar + runs, len: until - (at.bar + runs) };
  return { kind: at.kind, start: at.bar, len: Math.min(until - at.bar, runs ?? Infinity) };
}

export function clockAt(map, t) {
  const bpm = map.bpm || 128;
  const span = (4 * 60) / bpm;
  let bar;
  let barPhase;
  if (map.synth) {
    const b = t / span;
    bar = Math.floor(b);
    barPhase = b - bar;
  } else {
    const { bars } = map;
    const i = barOf(bars, t);
    if (i < 0) {
      const b = (t - bars[0]) / span;
      bar = Math.floor(b);
      barPhase = b - bar;
    } else if (i >= bars.length - 1) {
      const b = (t - bars[bars.length - 1]) / span;
      bar = bars.length - 1 + Math.floor(b);
      barPhase = b - Math.floor(b);
    } else {
      bar = i;
      barPhase = (t - bars[i]) / (bars[i + 1] - bars[i]);
    }
  }
  const beat = bar * 4 + barPhase * 4;
  const phase = beat - Math.floor(beat);
  const sec = map.synth ? synthSection(bar) : sectionOf(map, bar);
  const u = Number.isFinite(sec.len) ? Math.min(1, (bar - sec.start + barPhase) / sec.len) : 0;
  const level = map.synth ? SYNTH_LEVEL[sec.kind] + (sec.kind === 'build' ? u * 0.3 : 0) : (map.level[Math.max(0, bar)] ?? 0.6);
  return {
    bpm,
    beat,
    phase,
    hit: Math.exp(-phase * 5),
    bar,
    barPhase,
    section: sec.kind,
    u,
    drop: sec.kind === 'drop' && bar === sec.start,
    level,
  };
}
