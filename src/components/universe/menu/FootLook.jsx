import { useId, useState } from 'react';
import { FOOT_CAMERA, keepLookPrefs, lookPrefs } from '../../../lib/footCamera';

// On foot, the look's own two settings: how fast the pointer (or the look
// pad) turns you, and whether pushing up looks down. Kept in the browser for
// every ground, a planet's, a generated planet's or a station's
// (lib/footCamera.js), and read at each move, so a change takes at once.
const store = () => (typeof window !== 'undefined' ? window.localStorage : null);

export default function FootLook() {
  const id = useId();
  const [prefs, setPrefs] = useState(() => lookPrefs(store()));
  const keep = (next) => setPrefs(keepLookPrefs(store(), { ...prefs, ...next }));
  return (
    <section className="fm-set" aria-label="On foot">
      <h3 className="fm-h">On foot</h3>
      <label className="universe-setting" htmlFor={`${id}-sense`}>
        <span className="universe-setting-top">
          <span className="universe-setting-name">Look speed</span>
          <span className="universe-setting-hint">{prefs.sense.toFixed(2)}×</span>
        </span>
        <input id={`${id}-sense`} type="range" min={FOOT_CAMERA.sense[0]} max={FOOT_CAMERA.sense[1]} step="0.05" value={prefs.sense} onChange={(e) => keep({ sense: Number(e.target.value) })} />
      </label>
      <label className="universe-setting" htmlFor={`${id}-invert`}>
        <span className="universe-setting-top">
          <span className="universe-setting-name">Invert look up and down</span>
          <input id={`${id}-invert`} type="checkbox" role="switch" checked={prefs.invert} onChange={(e) => keep({ invert: e.target.checked })} />
        </span>
      </label>
    </section>
  );
}
