import { useEffect, useRef } from 'react';
import { CloseButton } from '../ui';
import SettingsContent from './SettingsContent';

// the focusable things in the sheet, for keeping Tab inside it
const focusables = (el) => [...el.querySelectorAll('button, a[href], input, [tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && x.offsetParent !== null);

export default function Settings({ onClose, at = null }) {
  const sheet = useRef(null);

  // focus in, kept in, and given back on the way out; Escape closes
  useEffect(() => {
    const back = document.activeElement;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      } else if (e.key === 'Tab' && sheet.current) {
        const all = focusables(sheet.current);
        if (!all.length) return;
        const [first, last] = [all[0], all.at(-1)];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        } else if (!sheet.current.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    const html = document.documentElement;
    const overflow = html.style.overflow;
    html.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey, true);
      html.style.overflow = overflow;
      if (back instanceof HTMLElement) back.focus({ preventScroll: true });
    };
  }, [onClose]);

  return (
    <div className="settings-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={sheet} className="settings-sheet card dialog" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <header className="settings-head">
          <h2 id="settings-title" className="dialog-title">
            Settings
          </h2>
          <CloseButton label="Close settings" onClick={onClose} />
        </header>

        <SettingsContent onNavigate={onClose} at={at} />
      </div>
    </div>
  );
}
