import { useEffect, useRef, useState } from 'react';
import { useTheme } from '../../theme/ThemeProvider';
import { THEMES } from '../../theme/themes';
import ThemeOptions from './ThemeOptions';

// The nav's one-click way to the site's colours: the dot, and the popover
// that draws ThemeOptions (the settings panel draws the same).
export default function ThemePicker({ nameless = false }) {
  const { active, pinned } = useTheme();
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const down = (e) => !wrap.current?.contains(e.target) && setOpen(false);
    const key = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('keydown', key);
    };
  }, [open]);
  const t = THEMES[active];
  return (
    <div ref={wrap} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="theme-panel"
        className="nav-search theme-dot whitespace-nowrap"
        data-tip="Site colours"
      >
        <span className="h-3 w-3 rounded-full" style={{ background: t.swatch, boxShadow: '0 0 0 3px color-mix(in srgb, var(--text) 16%, transparent)' }} aria-hidden="true" />
        <span className={nameless ? 'sr-only' : 'theme-pick-label'}>
          <span className="sr-only">Site colours: </span>
          {pinned ? t.label : `Auto · ${t.label}`}
        </span>
      </button>
      {open && (
        <div id="theme-panel" className="card dialog absolute right-0 top-[calc(100%+10px)] z-50 max-h-[calc(100dvh-110px)] w-[19rem] overflow-y-auto p-2" style={{ background: 'var(--surface)' }}>
          <p className="px-2.5 pb-2 pt-1.5 text-xs leading-relaxed text-muted">
            The companies I’ve worked at, your own colour and the ones you find along the way. <span className="font-semibold text-ink">Auto</span> follows the page you’re on.
          </p>
          <ThemeOptions onPick={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}
