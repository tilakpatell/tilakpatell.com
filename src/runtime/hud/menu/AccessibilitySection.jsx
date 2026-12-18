// Fight accessibility & feel section inside ControlsSheet (combat UI §10):
// sight and contrast, colour-blind safe palette preview, HUD scale, feel
// channels (respecting OS reduced motion), audio/visual cues, captions, and
// hold-to-toggle switches across every fight in src/lib/input/actions.js.

import { ACCESSIBILITY_DEFAULTS, FEEL_DEFAULTS, FEEL_PALETTES, SIGHT_SCALE_LIMITS } from '../../../lib/feel/settings.js';
import { bindingsOf, rebind } from '../../../lib/input/remap.js';
import { Act, Choice, Slider, Switch } from './fields.jsx';
import { capOf as menuCapOf } from './cap.js';
import { PALETTE_LABELS, paletteSwatchesOf, toggleActionsOf } from './controls.js';

const TOGGLE_ROWS = toggleActionsOf();
const pct = (v) => `${Math.round(v * 100)}%`;
const norm = (value, [lo, hi]) => (hi === lo ? 0 : (value - lo) / (hi - lo));
const denorm = (share, [lo, hi], step = 0.01) => {
  const raw = lo + Math.max(0, Math.min(1, share)) * (hi - lo);
  const rounded = Math.round(raw / step) * step;
  return Math.max(lo, Math.min(hi, Number(rounded.toFixed(4))));
};

export default function AccessibilitySection({
  feel,
  access,
  changes,
  skin,
  reduced,
  edge,
  cut,
  touchUi,
  focusKey,
  onFocus,
  onCommitFeel,
  onCommitHands,
  onResetFeel,
  notice,
}) {
  const swatches = paletteSwatchesOf(access.palette, skin, access.contrast);
  return (
    <div className="hm-controls-panel">
      {reduced && (
        <p className="hm-controls-reduced" role="status">
          Reduced motion is on in this device: screen shake and camera kick stay off automatically.
        </p>
      )}
      {notice && (
        <p className="hm-controls-notice" role="status" aria-live="polite">
          {notice}
        </p>
      )}

      <span className="hm-section">Sight and contrast</span>
      <div className="hm-list hm-controls-group">
        <Switch
          name="High-contrast reticle and words"
          note="Full ink and full dark casing behind every mark and caption."
          on={access.contrast}
          edge={edge}
          tabIndex={0}
          focus={focusKey === 'acc-contrast'}
          onFocus={() => onFocus('acc-contrast')}
          onChange={(on) => onCommitFeel({ contrast: on }, `High contrast ${on ? 'on' : 'off'}`)}
        />
        <Choice
          name="Colour palette"
          note="Safe sets for colour vision differences; shape always comes first."
          values={FEEL_PALETTES.map((p) => PALETTE_LABELS[p])}
          at={Math.max(0, FEEL_PALETTES.indexOf(access.palette))}
          edge={edge}
          focus={focusKey === 'acc-palette'}
          onFocus={() => onFocus('acc-palette')}
          onChange={(i) => {
            const p = FEEL_PALETTES[i] ?? 'default';
            onCommitFeel({ palette: p }, `Palette set to ${PALETTE_LABELS[p]}`);
          }}
        />
        <div className="hm-swatches" aria-label="Palette colour preview">
          {swatches.map((s) => (
            <span key={s.role} className="hm-swatch">
              <span className="hm-swatch-dot" style={{ backgroundColor: s.colour }} aria-hidden="true" />
              <span>{s.role}</span>
            </span>
          ))}
        </div>
        <Slider
          name="Sight and HUD scale"
          note="Scales reticle marks, prompts and sheets from 85% to 150%."
          value={norm(access.scale, SIGHT_SCALE_LIMITS)}
          step={0.075}
          figure={pct(access.scale)}
          edge={edge}
          focus={focusKey === 'acc-scale'}
          onFocus={() => onFocus('acc-scale')}
          onChange={(s) => onCommitFeel({ scale: denorm(s, SIGHT_SCALE_LIMITS, 0.05) })}
        />
      </div>

      <span className="hm-section">Feel and motion</span>
      <div className="hm-list hm-controls-group">
        <Slider
          name="Screen shake and kick"
          note={reduced ? 'Held at 0% while reduced motion is active.' : 'Camera trauma and hit kick strength.'}
          value={reduced ? 0 : feel.shake}
          step={0.05}
          figure={reduced ? 'Off' : pct(feel.shake)}
          edge={edge}
          focus={focusKey === 'feel-shake'}
          onFocus={() => onFocus('feel-shake')}
          onChange={(v) => onCommitFeel({ shake: Math.round(v * 20) / 20 })}
        />
        <Slider
          name="Hit flash and vignette"
          note="Exposure dip on hull hits and critical edge vignette."
          value={feel.flash}
          step={0.05}
          figure={pct(feel.flash)}
          edge={edge}
          focus={focusKey === 'feel-flash'}
          onFocus={() => onFocus('feel-flash')}
          onChange={(v) => onCommitFeel({ flash: Math.round(v * 20) / 20 })}
        />
        <Slider
          name="Hit pause"
          note="Brief impact freeze on kills, parries and broken guards."
          value={feel.pause}
          step={0.05}
          figure={pct(feel.pause)}
          edge={edge}
          focus={focusKey === 'feel-pause'}
          onFocus={() => onFocus('feel-pause')}
          onChange={(v) => onCommitFeel({ pause: Math.round(v * 20) / 20 })}
        />
        <Slider
          name="Controller rumble"
          note="Dual-motor haptic strength across hits, missiles and menus."
          value={feel.rumble}
          step={0.05}
          figure={pct(feel.rumble)}
          edge={edge}
          focus={focusKey === 'feel-rumble'}
          onFocus={() => onFocus('feel-rumble')}
          onChange={(v) => onCommitFeel({ rumble: Math.round(v * 20) / 20 })}
        />
      </div>

      <span className="hm-section">Audio and visual cues</span>
      <div className="hm-list hm-controls-group">
        <Switch
          name="Audio hit and warning cues"
          note="Sounds for lock-on, incoming missiles, low shields and tells."
          on={access.cues}
          edge={edge}
          tabIndex={0}
          focus={focusKey === 'acc-cues'}
          onFocus={() => onFocus('acc-cues')}
          onChange={(on) => onCommitFeel({ cues: on })}
        />
        <Switch
          name="Visual hit cues"
          note="Sharp reticle hit arcs, shield breaks and unblockable diamonds."
          on={access.visualCues}
          edge={edge}
          tabIndex={0}
          focus={focusKey === 'acc-visual-cues'}
          onFocus={() => onFocus('acc-visual-cues')}
          onChange={(on) => onCommitFeel({ visualCues: on })}
        />
        <Switch
          name="Radio and voice captions"
          note="Keep spoken crew and battle lines visible as text captions."
          on={access.captions}
          edge={edge}
          tabIndex={0}
          focus={focusKey === 'acc-captions'}
          onFocus={() => onFocus('acc-captions')}
          onChange={(on) => onCommitFeel({ captions: on })}
        />
      </div>

      <span className="hm-section">Hold to toggle</span>
      <div className="hm-list hm-controls-group">
        {TOGGLE_ROWS.map(({ fight: f, action, fightLabel }) => {
          const isOn = Boolean(bindingsOf(f, changes)[action.id]?.toggle);
          const key = `toggle-${f}-${action.id}`;
          return (
            <Switch
              key={key}
              name={`${fightLabel} · ${action.name}`}
              note={isOn ? 'Press once to toggle on or off.' : 'Active while held down.'}
              on={isOn}
              edge={edge}
              tabIndex={0}
              focus={focusKey === key}
              onFocus={() => onFocus(key)}
              onChange={(on) => onCommitHands(rebind(changes, f, action.id, 'toggle', on), `${fightLabel} ${action.name} set to ${on ? 'toggle' : 'hold'}`)}
            />
          );
        })}
      </div>

      <Act
        name="Reset feel and accessibility"
        note={`Defaults: shake ${pct(FEEL_DEFAULTS.shake)}, contrast ${ACCESSIBILITY_DEFAULTS.contrast ? 'on' : 'off'}, scale ${pct(ACCESSIBILITY_DEFAULTS.scale)}.`}
        cap={touchUi ? null : menuCapOf('Enter', 'keys')}
        cut={cut}
        edge={edge}
        tabIndex={0}
        focus={focusKey === 'feel-reset'}
        onFocus={() => onFocus('feel-reset')}
        onConfirm={onResetFeel}
      />
    </div>
  );
}
