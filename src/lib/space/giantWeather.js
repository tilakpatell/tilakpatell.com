// The four persistent storm tracks used by Astra's generated giant renderer.
// Distances are in kilometres, winds in m/s and elapsed time in seconds.
const { PI, sin, cos, min, max, sqrt } = Math;
const radians = PI / 180;
const tau = 2 * PI;
const modulo = (a) => a - tau * Math.floor(a / tau);
const normalize = (x) => min(1, max(0, x));

export function giantTracks(profile) {
  if (!profile || (profile.k !== 3 && profile.k !== 4) || !(profile.radiusKm > 0)) return [];
  // The saved terrain seed includes nine fractional bits. Use all of them
  // when deriving tracks so close seeds do not share a weather pattern.
  const seed = Math.round(profile.seed * 512) >>> 0;
  let state = seed;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const ice = profile.k === 4;
  const firstLongitude = next() * 360;
  const thermal = normalize(((profile.eq ?? profile.temp) - 380) / 1500);
  const jet = max(.45, min(1.8, profile.jet ?? 1));
  return Array.from({ length: 4 }, (_, i) => {
    const latitude = (9 + 43 * next()) * (((i + seed) & 1) === 0 ? 1 : -1) * radians;
    return {
      longitude: (firstLongitude + i * 137.508 + 12 * next()) * radians,
      latitude,
      radius: (i === 0 ? .09 + .065 * next() : .031 + .044 * next()) * profile.radiusKm,
      wind: ((ice ? 108 : 72) + 101 * next() + thermal * 205) * sqrt(jet),
      mode: ice ? (i % 2 ? 5 : 4) : i === 0 ? 6 : 2,
      ratio: .49 + .43 * next(),
      contrast: (i === 0 ? .98 : .57 + .34 * next()) * (1 - .53 * (profile.haze ?? 0)),
    };
  });
}

// Update the two uniform arrays in place. Opposite jets drift in opposite
// directions. A reduced-motion clock produces the same cells every time.
export function placeGiantTracks(cells, flow, tracks, radiusKm, time) {
  for (let i = 0; i < tracks.length; i++) {
    const track = tracks[i];
    const cosLat = cos(track.latitude);
    const drift = modulo((i % 2 ? -1 : 1) * .041 * track.wind * time / (radiusKm * 1000 * cosLat));
    const lon = track.longitude + drift;
    const phase = modulo(-Math.sign(track.latitude) * track.wind * time / (track.radius * 800));
    cells.set([cosLat * cos(lon), sin(track.latitude), cosLat * sin(lon), track.radius / radiusKm], 4 * i);
    flow.set([track.ratio, phase, track.contrast, track.mode], 4 * i);
  }
}
