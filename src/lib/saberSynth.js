// A lightsaber's sounds, made from oscillators: a low hum while it's lit
// (two detuned saws, wavering), the snap-hiss of it lighting and going out,
// a swing's whoosh (the hum swept up and back), the crack of a clash or a
// deflected bolt. One blade's worth: whoever holds a saber makes one, on
// their own audio context and output (the galaxy's worlds: components/
// galaxy/surface/sounds.js; a ship's deck on the universe map: components/
// universe/places/dockScene.js through universe/sounds.js).
//
//   createSaberSynth(ac, out) → saber(what)   what: 'ignite' | 'off' | 'swing' | 'throw' | 'clash' | 'deflect';
//     anything else is not a blade's and is left alone; saber.stop() puts the hum out at once

export function createSaberSynth(ac, out) {
  let blade = null;
  const saber = (what) => {
    const now = ac.currentTime;
    if (what === "ignite" || what === "off") {
      if (what === "ignite" && !blade) {
        const g = ac.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.035, now + 0.25);
        const oscs = [86, 88.5].map((f) => {
          const o = ac.createOscillator();
          o.type = "sawtooth";
          o.frequency.value = f;
          o.connect(g);
          o.start(now);
          return o;
        });
        const lp = ac.createBiquadFilter();
        lp.type = "lowpass";
        lp.frequency.value = 420;
        g.connect(lp).connect(out);
        blade = { g, oscs, lp };
      } else if (what === "off" && blade) {
        const h = blade;
        blade = null;
        h.g.gain.cancelScheduledValues(now);
        h.g.gain.setValueAtTime(h.g.gain.value, now);
        h.g.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
        h.oscs.forEach((o) => o.stop(now + 0.35));
      }
      // the snap-hiss either way: noise through a sweeping filter
      const o = ac.createOscillator();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(what === "ignite" ? 180 : 600, now);
      o.frequency.exponentialRampToValueAtTime(
        what === "ignite" ? 900 : 120,
        now + 0.3,
      );
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.05, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
      const f = ac.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = 700;
      f.Q.value = 2;
      o.connect(f).connect(g).connect(out);
      o.start(now);
      o.stop(now + 0.4);
      return;
    }
    if (what === "swing" || what === "throw") {
      // the hum swept up and back: the blade through the air
      if (blade) {
        for (const o of blade.oscs) {
          o.frequency.cancelScheduledValues(now);
          o.frequency.setValueAtTime(o.frequency.value, now);
          o.frequency.exponentialRampToValueAtTime(
            o.frequency.value * 2.2,
            now + 0.12,
          );
          o.frequency.exponentialRampToValueAtTime(
            o.frequency.value,
            now + 0.4,
          );
        }
        blade.g.gain.cancelScheduledValues(now);
        blade.g.gain.setValueAtTime(blade.g.gain.value, now);
        blade.g.gain.linearRampToValueAtTime(0.08, now + 0.1);
        blade.g.gain.linearRampToValueAtTime(0.035, now + 0.4);
      }
      return;
    }
    if (what === "clash" || what === "deflect") {
      // a crack, bright, with a ring after it
      const o = ac.createOscillator();
      o.type = "square";
      o.frequency.setValueAtTime(what === "clash" ? 2400 : 3200, now);
      o.frequency.exponentialRampToValueAtTime(300, now + 0.12);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.08, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      const f = ac.createBiquadFilter();
      f.type = "highpass";
      f.frequency.value = 900;
      o.connect(f).connect(g).connect(out);
      o.start(now);
      o.stop(now + 0.2);
    }
  };
  saber.stop = () => {
    if (!blade) return;
    const h = blade;
    blade = null;
    try {
      h.g.gain.cancelScheduledValues(ac.currentTime);
      h.g.gain.setValueAtTime(0.0001, ac.currentTime);
      h.oscs.forEach((o) => o.stop(ac.currentTime + 0.02));
    } catch {
      // (already stopped)
    }
  };
  return saber;
}
