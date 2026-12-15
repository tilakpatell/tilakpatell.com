// The weather over a landing, drawn in its place's own style: what falls
// and drifts as the galaxy's particles in the world's colours, the cloud
// it adds as the sky's own flat clouds grown together, the fog drawn in to
// the forecast's visibility and the sun's share left under it. What the
// weather is comes from ../air.js (the site's one forecast, by the wall
// clock); this only draws it, and only out of doors on one of its worlds.
//
//   fogFor([colour, near, far], visibility) → [near, far], the fog's range under that visibility (pure); CLEAR
//   createLandingAir(scene, { small, reduced }) → { show(id, area, { sun, fog }), step(dt, t, camera, viewportH), state(), dispose() }
//
// show() is told the place just shown, with the sun and the fog its light
// set; step() each frame moves both by the weather, and the place's sky.

import { createAir, createWeather } from '../../galaxy/shared/weather';
import { WORLDS, layersOf, secondsOf, weatherOf } from '../air';

// The fog's range under a visibility. A landing's own fog is its horizon's
// haze on a clear day, a couple of kilometres of air drawn into a few
// hundred metres of place: so the weather draws it in by its share of
// CLEAR, the far end never under 40 m (a wall of dust still shows the
// ground at your feet), the near end by the same share.
export const CLEAR = 2000;
export function fogFor([, near, far], visibility) {
  const to = Math.max(Math.min(40, far), far * Math.min(1, visibility / CLEAR));
  return [near * (to / far), to];
}

export function createLandingAir(scene, { small = false, reduced = false, now = () => Date.now() } = {}) {
  const made = new Map(); // id → { air, weather }
  let on = null;
  const of = (id) => {
    if (!WORLDS.includes(id)) return null;
    if (!made.has(id)) {
      const air = createAir({ forecast: (ms) => weatherOf(id, secondsOf(ms)) }, { now });
      const weather = air && !reduced ? createWeather({ weather: layersOf(id) }, { small }) : null;
      if (weather) {
        weather.group.visible = false;
        scene.add(weather.group);
      }
      made.set(id, air ? { air, weather } : null);
    }
    return made.get(id);
  };
  return {
    show(id, area, { sun, fog }) {
      if (on?.weather) on.weather.group.visible = false;
      const w = of(id);
      on = w ? { ...w, area, light: sun, fog, sun0: sun.intensity, fog0: [fog.color.getHex(), fog.near, fog.far] } : null;
      if (on?.weather) on.weather.group.visible = true;
    },
    step(dt, t, camera, viewportH) {
      if (!on) return null;
      const a = on.air.step(dt);
      if (on.weather) {
        for (const kind in a.layers) on.weather.set(kind, a.layers[kind]);
        on.weather.gust = 0.75 + 0.5 * a.gust;
        on.weather.update(t, camera, null, viewportH);
      }
      on.area.deck?.(a.deck);
      on.light.intensity = on.sun0 * a.dim;
      // (the fog as far as the air lets you see: the forecast's haze is three's FogExp2 density at its
      // visibility, 1.978 / V; a place with no fog of its own, 10 km off, gets one in a storm)
      const [near, far] = fogFor(on.fog0, a.haze > 0 ? 1.978 / a.haze : Infinity);
      on.fog.near = near;
      on.fog.far = far;
      return a;
    },
    state: () => on?.air.state ?? null,
    dispose() {
      for (const w of made.values()) {
        if (!w?.weather) continue;
        scene.remove(w.weather.group);
        w.weather.dispose();
      }
      made.clear();
      on = null;
    },
  };
}
