import { RiCheckLine, RiLockLine } from 'react-icons/ri';
import { useAchievements } from '../Achievements';
import { useTheme } from '../../theme/ThemeProvider';
import { FAN_THEMES, THEMES, THEME_ORDER } from '../../theme/themes';
import { CUSTOM_PRESETS } from '../../theme/custom';
import { useAmbienceSetting } from '../ambience/setting';

// The site's colours, as every surface that offers them draws them: the
// nav's popover (ThemePicker.jsx), the phone menu and the settings panel all
// draw this one component, so they cannot disagree.

// Your own colour: a few presets, or any colour at all. The text drawn in it
// and on it is kept readable (see theme/custom.js).
export function CustomColor({ onPick, style }) {
  const { pinned, customColor, setCustomColor } = useTheme();
  const on = pinned === 'custom';
  return (
    <div className="color-pick" style={style} role="group" aria-label="Your own colour">
      {CUSTOM_PRESETS.map(([hex, name]) => (
        <button
          key={hex}
          type="button"
          className="color-dot"
          style={{ background: hex }}
          aria-pressed={on && customColor === hex}
          aria-label={name}
          title={name}
          onClick={() => {
            setCustomColor(hex);
            onPick?.();
          }}
        />
      ))}
      <label className="color-input" title="Any colour">
        <span className="sr-only">Pick any colour</span>
        <input type="color" value={customColor} onChange={(e) => setCustomColor(e.target.value)} />
      </label>
    </div>
  );
}

// Site colours: a small "Auto" control that explains what the colours mean.
// Auto follows the page; picking a company keeps its colours everywhere.
// `compact` lays them out as chips, for the phone menu.
// The themes' backgrounds behind the classic site (components/ambience), on or off.
export function AmbienceToggle({ compact }) {
  const [on, set] = useAmbienceSetting();
  if (compact)
    return (
      <button type="button" className="theme-chip mt-3" aria-pressed={on} onClick={() => set(!on)}>
        Backgrounds: {on ? 'on' : 'off'}
      </button>
    );
  return (
    <button type="button" className="flex w-full items-center gap-3 rounded-[var(--r-row)] px-2.5 py-2 text-left text-sm hover:bg-[var(--surface-2)] [@media(pointer:coarse)]:min-h-[44px]" aria-pressed={on} onClick={() => set(!on)}>
      <span className="flex-1">
        <span className="text-ink">Backgrounds</span>
        <span className="block text-xs text-muted">Behind the classic site</span>
      </span>
      <span className="text-xs font-semibold text-muted">{on ? 'On' : 'Off'}</span>
    </button>
  );
}

// `backgrounds={false}` leaves the backgrounds' switch to a surface that
// draws it as a row of its own (the settings panel).
export default function ThemeOptions({ onPick, compact = false, backgrounds = true }) {
  const { active, pinned, pin } = useTheme();
  const { unlocked } = useAchievements();
  const choose = (id) => {
    pin(id);
    onPick?.();
  };
  if (compact) {
    const fans = FAN_THEMES.filter((f) => unlocked.includes(f.achievement));
    const locked = FAN_THEMES.length - fans.length;
    const chip = (id, label, color) => (
      <button key={id ?? 'auto'} type="button" className="theme-chip" aria-pressed={pinned === id || (!pinned && id === null)} onClick={() => choose(id)}>
        <span className="theme-chip-dot" style={{ background: color }} aria-hidden="true" />
        {label}
      </button>
    );
    return (
      <div>
        <div role="group" aria-label="Site colours" className="flex flex-wrap gap-2">
          {chip(null, 'Auto', THEMES[active].swatch)}
          {THEME_ORDER.map((id) => chip(id, THEMES[id].label, THEMES[id].swatch))}
          {fans.map((f) => chip(f.id, THEMES[f.id].label, THEMES[f.id].swatch))}
        </div>
        {/* (the note under the chips it's about; the dots under their label,
            in line with the chips: no inset of their own here) */}
        {locked > 0 && (
          <p className="mt-3 text-[length:var(--fs-xs)] text-muted">
            {locked} more {locked === 1 ? 'unlocks' : 'unlock'} through easter eggs.
          </p>
        )}
        <p className="label mt-4">Your colour</p>
        <CustomColor onPick={onPick} style={{ paddingInline: 0 }} />
        {backgrounds && <AmbienceToggle compact />}
      </div>
    );
  }
  const row = 'flex w-full items-center gap-3 rounded-[var(--r-row)] px-2.5 py-2 text-left text-sm hover:bg-[var(--surface-2)] [@media(pointer:coarse)]:min-h-[44px]';
  return (
    <div role="group" aria-label="Site colours">
      <button type="button" className={row} aria-pressed={!pinned} onClick={() => choose(null)}>
        <span className="grid h-4 w-4 place-items-center rounded-full border border-line-strong" aria-hidden="true">
          <span className="swatch-dot h-2 w-2 rounded-full" style={{ background: THEMES[active].swatch }} />
        </span>
        <span className="flex-1">
          <span className="font-semibold text-ink">Auto</span>
          <span className="block text-xs text-muted">Follows the page you’re on</span>
        </span>
        {!pinned && <RiCheckLine className="h-4 w-4 text-accent" aria-hidden="true" />}
      </button>
      <div className="my-1 h-px bg-[var(--border)]" />
      {THEME_ORDER.map((id) => {
        const t = THEMES[id];
        const on = pinned === id;
        return (
          <button key={id} type="button" className={row} aria-pressed={on} onClick={() => choose(id)}>
            <span className="swatch-dot h-4 w-4 flex-none rounded-full" style={{ background: t.swatch }} aria-hidden="true" />
            <span className="flex-1 text-ink">{t.company}</span>
            {on && <RiCheckLine className="h-4 w-4 text-accent" aria-hidden="true" />}
          </button>
        );
      })}
      <div className="my-1 h-px bg-[var(--border)]" />
      <p className="px-2.5 pb-0.5 pt-2 text-xs text-muted">Your colour</p>
      <CustomColor onPick={onPick} />
      <div className="my-1 h-px bg-[var(--border)]" />
      <p className="px-2.5 pb-1 pt-2 text-xs text-muted">
        Unlocked by easter eggs: {FAN_THEMES.filter((f) => unlocked.includes(f.achievement)).length} of {FAN_THEMES.length}
      </p>
      {FAN_THEMES.map((f, i) => {
        const t = THEMES[f.id];
        const open = unlocked.includes(f.achievement);
        const on = pinned === f.id;
        // several colours behind one easter egg show their hint once
        const sharing = FAN_THEMES.filter((g) => g.achievement === f.achievement);
        if (!open && FAN_THEMES.findIndex((g) => g.achievement === f.achievement) !== i) return null;
        return open ? (
          <button key={f.id} type="button" className={row} aria-pressed={on} onClick={() => choose(f.id)}>
            <span className="swatch-dot h-4 w-4 flex-none rounded-full" style={{ background: t.swatch }} aria-hidden="true" />
            <span className="flex-1 text-ink">{t.company}</span>
            {on && <RiCheckLine className="h-4 w-4 text-accent" aria-hidden="true" />}
          </button>
        ) : (
          <div key={f.id} className={`${row} cursor-default hover:bg-transparent`}>
            <RiLockLine className="h-4 w-4 flex-none text-muted" aria-hidden="true" />
            <span className="flex-1 text-muted">
              <span className="sr-only">{sharing.length > 1 ? `${sharing.length} locked colours` : 'Locked colours'}. Hint: </span>
              {f.hint}
              {sharing.length > 1 && <span className="text-fine"> ({sharing.length} colours)</span>}
            </span>
          </div>
        );
      })}
      {backgrounds && (
        <>
          <div className="my-1 h-px bg-[var(--border)]" />
          <AmbienceToggle />
        </>
      )}
    </div>
  );
}
