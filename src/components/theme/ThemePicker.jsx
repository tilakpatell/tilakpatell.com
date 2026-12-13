import { useCallback, useEffect, useRef, useState } from 'react';
import { useDialog } from '../../lib/useDialog';
import { useTheme } from '../../theme/ThemeProvider';
import { THEMES } from '../../theme/themes';
import ThemeOptions from './ThemeOptions';

// The nav's one-click way to the site's colours: the dot, and the popover
// that draws ThemeOptions (the settings panel draws the same).
export default function ThemePicker({ nameless = false }) {
  const { active, pinned } = useTheme();
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const panel = useRef(null);
  const shut = useCallback(() => setOpen(false), []);
  // a popover, not modal: focus goes into it, Escape or a Tab out of it
  // closes it, and focus comes back to the dot (the shell's one dialog
  // behaviour); a press anywhere else closes it too
  useDialog({ open, onClose: shut, modal: false, ref: wrap, focus: panel });
  useEffect(() => {
    if (!open) return undefined;
    const down = (e) => !wrap.current?.contains(e.target) && setOpen(false);
    document.addEventListener('pointerdown', down);
    return () => document.removeEventListener('pointerdown', down);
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
        <div
          ref={panel}
          id="theme-panel"
          role="dialog"
          aria-label="Site colours"
          className="card dialog absolute right-0 top-[calc(100%+10px)] z-[var(--z-float)] max-h-[calc(100dvh-110px)] w-[19rem] overflow-y-auto p-2"
          // (a panel over the page wears the dialog's shadow, which the dark keeps,
          // through the card's own token, so a colour's dressing of it stays)
          style={{ background: 'var(--surface)', '--shadow-card': 'var(--shadow-dialog)' }}
        >
          <p className="px-2.5 pb-2 pt-1.5 text-[length:var(--fs-xs)] leading-relaxed text-muted">
            The companies I’ve worked at, your own colour and the ones you find along the way. <span className="font-semibold text-ink">Auto</span> follows the page you’re on.
          </p>
          <ThemeOptions onPick={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}
