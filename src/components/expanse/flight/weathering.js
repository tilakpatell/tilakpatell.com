// The sky, ground and liquid read one smoothed local sample. Times are
// seconds on the flight clock, scaled to the 20 minute weather year.
// Snow becomes meltwater, saturated ground sheds runoff, dry dust can
// settle again only once the exposed surface loses its film of water.
const sat = x => Math.min(1, Math.max(0, x));
const approach = (from, to, dt, seconds) => from + (to - from) * -Math.expm1(-dt / seconds);

export function surfaceClimate() {
  return { wet: 0, snow: 0, runoff: 0, dust: 0, wind: 0, rain: 0, temp: 0 };
}

export function weatherStep(state, sample, dt) {
  if (!(dt > 0)) return;
  const { temp, humidity, precipitation, wind, kind, strength } = sample;
  const snow = temp <= 0 ? precipitation : 0;
  const rain = precipitation - snow;
  state.temp = temp;
  state.rain = rain;
  state.wind = approach(state.wind, sat(wind / 33), dt, 2);
  const thaw = sat(temp / 9);
  const melt = state.snow * -Math.expm1(-dt * thaw / 22);
  state.snow = sat(state.snow + (1 - state.snow) * -Math.expm1(-dt * snow / 14) - melt);
  const evaporation = (.003 + .026 * sat(temp / 35) + .017 * state.wind) * (1 - .85 * humidity);
  const moisture = rain + 6 * melt / dt;
  const rate = .25 * moisture + evaporation;
  state.wet = approach(state.wet, .25 * moisture / rate, dt, 1 / rate);
  const discharge = sat(1.8 * moisture * sat((state.wet - .16) / .66));
  state.runoff = approach(state.runoff, discharge, dt, discharge > state.runoff ? 3 : 16);
  const deposit = kind === 'dust' || kind === 'ash' ? strength : 0;
  state.dust = approach(state.dust, deposit * (1 - state.wet), dt, 22 / (1 + 12 * moisture));
  // The forecast's own (./forecastLocal.js), for whoever reads the weather: the sea's names (the
  // 10 m wind and its gust in m/s, the way it blows, the storm's and the cyclone's share 0…1), the
  // rate it falls at in mm/h, and how far one sees in metres.
  if (sample.windMs != null) {
    state.windMs = sample.windMs;
    state.gust = sample.gust;
    state.heading = sample.heading;
    state.storm = sample.storm ?? 0;
    state.cyclone = sample.cyclone ?? 0;
    state.rate = sample.precip?.rate ?? 0;
    state.visibility = sample.visibility;
    state.conditions = sample.conditions;
  }
}

// A moon without gas still fades at the terrain streaming limit. Put
// that transition well beyond its foreground instead of simulating haze.
export function visibility(spec, reach, limit, extended) {
  if (spec.astra?.air === 0) return { near: limit * .74, far: limit };
  const near = (spec.fog?.near ?? 1500) * reach;
  const far = (spec.fog?.far ?? 21000) * reach;
  if (!extended) return { near, far };
  const clear = 1 - .44 * sat(spec.sky?.haze ?? 0);
  return { near: near * 1.5, far: Math.min(limit, Math.max(far, limit * clear * reach)) };
}

// The horizon under cloud. A clear day's horizon is the brightest part of its sky, but under a deck
// the far air is lit by the deck's underside, not the sun: the same hue, greyer and darker, the more
// the sky is closed. Linear colours in and out; `cover` 0…1. The fog takes the same colour, so the
// far ground still melts into it (./sky.js draws no deck within a few degrees of the horizon).
export const OVERCAST = { from: .45, to: .9, most: .85, grey: .6, dim: .45 };
export function overcastLow(low, cover) {
  const t = sat((cover - OVERCAST.from) / (OVERCAST.to - OVERCAST.from));
  const k = OVERCAST.most * t * t * (3 - 2 * t);
  const lum = .2126 * low[0] + .7152 * low[1] + .0722 * low[2];
  return low.map(v => v + ((v + (lum - v) * OVERCAST.grey) * OVERCAST.dim - v) * k);
}

export function localClimate(look, sky, fog, sun, air = null) {
  if (!look?.astra?.air) return null;
  const state = look.weathering = surfaceClimate();
  let near = fog.near, far = fog.far, light = sun.intensity;
  const u = sky.material.uniforms;
  const cloud = u.uCloud.value;
  const cover = look.clouds.cover;
  let veil = cloud.z;
  let glare = u.uSun.value.y;
  let low = u.uLow.value.toArray();
  let dim = 0;
  const step = (sample, dt, event) => {
    if (!sample || !(dt > 0)) return;
    weatherStep(state, sample, dt);
    const rain = sample.precipitation;
    const grit = sample.kind === 'dust' || sample.kind === 'ash' ? sample.strength : 0;
    const closed = sat(.24 * cover + .76 * sample.cloud + .2 * rain);
    cloud.x = look.clouds.cover = approach(cloud.x, closed, dt, 2.6);
    cloud.z = veil * (1 - .67 * cloud.x);
    dim = approach(dim, sat(.49 * rain + .29 * grit + .26 * closed), dt, 2.4);
    u.uSun.value.y = glare * (1 - dim);
    // (the horizon greys and darkens under the deck, in the dome and in the fog's sky alike; while an
    // event holds the sky, ./occurrenceScene.js, the dome's horizon is its own and the fog follows it)
    if (!event) u.uLow.value.fromArray(overcastLow(low, cloud.x));
    air?.low.copy(u.uLow.value).convertLinearToSRGB();
    // The director owns fog and incident light while an event is active.
    if (event) return;
    if (Number.isFinite(sample.visibility)) {
      // The forecast's visibility is Koschmieder's (2 % contrast left at V): the linear fog is all
      // but closed there, and begins a twenty-fifth of the way in. Never further than the clear day's.
      const V = Math.max(30, sample.visibility);
      fog.far = approach(fog.far, Math.min(far, V), dt, 2.5);
      fog.near = approach(fog.near, Math.min(near, .04 * V), dt, 2.5);
    } else {
      const obscured = sat(.82 * Math.max(rain, grit) + .14 * sample.humidity);
      const transit = 1 / (1 + 6.4 * obscured * obscured);
      fog.far = approach(fog.far, far * transit, dt, 2.5);
      fog.near = approach(fog.near, near * transit, dt, 2.5);
    }
    // a lightning stroke lights the land and the cloud deck over it for its few tens of ms
    const flash = sat(sample.flash ?? 0);
    sun.intensity = light * (1 - dim * .74);
    if (flash > 0) {
      u.uLow.value.multiplyScalar(1 + 5 * flash);
      air?.low.copy(u.uLow.value).convertLinearToSRGB();
    }
  };
  // The hour has moved (./scene.js's relook): the clear sky's own numbers are the new hour's, and
  // the weather is laid over them again at once, so the light never jumps back to a clear day's.
  step.rebase = (to) => {
    ({ near, far, light, glare, veil } = { near, far, light, glare, veil, ...to });
    low = u.uLow.value.toArray();
    u.uLow.value.fromArray(overcastLow(low, cloud.x));
    air?.low.copy(u.uLow.value).convertLinearToSRGB();
    cloud.z = veil * (1 - .67 * cloud.x);
    u.uSun.value.y = glare * (1 - dim);
    sun.intensity = light * (1 - dim * .74);
  };
  return step;
}
