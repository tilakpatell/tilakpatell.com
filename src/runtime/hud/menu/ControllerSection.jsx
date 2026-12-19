// Controller tuning section inside ControlsSheet: stick layout, glyph family
// preview, dead zone, response curve and trigger threshold (src/lib/input/padShape.js).

import { LIMITS } from '../../../lib/input/padShape.js';
import { Act, Choice, Slider } from './fields.jsx';
import { padCapOf } from './controls.js';

const FAMILIES = Object.freeze(['xbox', 'playstation', 'generic']);
const pct = (v) => `${Math.round(v * 100)}%`;
const norm = (value, [lo, hi]) => (hi === lo ? 0 : (value - lo) / (hi - lo));
const denorm = (share, [lo, hi], step = 0.01) => {
  const raw = lo + Math.max(0, Math.min(1, share)) * (hi - lo);
  const rounded = Math.round(raw / step) * step;
  return Math.max(lo, Math.min(hi, Number(rounded.toFixed(4))));
};

export default function ControllerSection({
  padSettings,
  family,
  onFamily,
  edge,
  cut,
  touchUi,
  focusKey,
  onFocus,
  onCommit,
  onReset,
  notice,
}) {
  return (
    <div className="hm-controls-panel">
      <span className="hm-section">Controller tuning</span>
      {notice && (
        <p className="hm-controls-notice" role="status" aria-live="polite">
          {notice}
        </p>
      )}
      <div className="hm-list hm-controls-group">
        <Choice
          name="Stick layout"
          note="Swap movement and camera sticks across supported fights."
          values={['Default', 'Swapped']}
          at={padSettings.layout === 'swapped' ? 1 : 0}
          edge={edge}
          focus={focusKey === 'pad-layout'}
          onFocus={() => onFocus('pad-layout')}
          onChange={(i) => onCommit({ layout: i === 1 ? 'swapped' : 'default' }, `Stick layout set to ${i === 1 ? 'swapped' : 'default'}`)}
        />
        <Choice
          name="Button glyphs"
          note="Choose the prompt style shown for controllers."
          values={['Xbox', 'DualSense', 'Generic']}
          at={Math.max(0, FAMILIES.indexOf(family))}
          edge={edge}
          focus={focusKey === 'pad-family'}
          onFocus={() => onFocus('pad-family')}
          onChange={(i) => onFamily(FAMILIES[i] ?? 'xbox')}
        />
        <Slider
          name="Stick dead zone"
          note="Ignore drift inside this share of each stick’s travel."
          value={norm(padSettings.dead, LIMITS.dead)}
          step={0.04}
          figure={pct(padSettings.dead)}
          edge={edge}
          focus={focusKey === 'pad-dead'}
          onFocus={() => onFocus('pad-dead')}
          onChange={(s) => onCommit({ dead: denorm(s, LIMITS.dead, 0.01) })}
        />
        <Slider
          name="Response curve"
          note="1.00× is linear; higher values soften fine aim near centre."
          value={norm(padSettings.curve, LIMITS.curve)}
          step={0.04}
          figure={`${padSettings.curve.toFixed(2)}×`}
          edge={edge}
          focus={focusKey === 'pad-curve'}
          onFocus={() => onFocus('pad-curve')}
          onChange={(s) => onCommit({ curve: denorm(s, LIMITS.curve, 0.05) })}
        />
        <Slider
          name="Trigger threshold"
          note="How far LT or RT pulls before a press counts."
          value={norm(padSettings.trigger, LIMITS.trigger)}
          step={0.05}
          figure={pct(padSettings.trigger)}
          edge={edge}
          focus={focusKey === 'pad-trigger'}
          onFocus={() => onFocus('pad-trigger')}
          onChange={(s) => onCommit({ trigger: denorm(s, LIMITS.trigger, 0.01) })}
        />
        <Act
          name="Reset controller settings"
          note="Restores default layout, dead zone, curve and trigger threshold."
          cap={touchUi ? null : padCapOf('a', family)}
          cut={cut}
          edge={edge}
          tabIndex={0}
          focus={focusKey === 'pad-reset'}
          onFocus={() => onFocus('pad-reset')}
          onConfirm={onReset}
        />
      </div>
    </div>
  );
}
