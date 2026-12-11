import { useEffect, useId, useRef } from 'react';
import { Prompt } from '../../../runtime/hud';
import './socialChoices.css';

// A deliberate choice uses the same buttons for pointer, keyboard and pad.
// The scene revalidates the captured person when it receives the intent.
export default function SocialChoices({ person, options = [], onChoose, onClose, touch = false, backKey = 'Esc' }) {
  const title = useId();
  const panel = useRef(null);
  const present = Boolean(person && options.length);
  useEffect(() => {
    if (!present) return undefined;
    const before = document.activeElement;
    panel.current?.querySelector('button')?.focus();
    return () => { if (before?.isConnected) before.focus?.(); };
  }, [present, person?.key]);
  if (!present) return null;
  return (
    <div className="hud surface-social-cover" onPointerDown={(e) => e.stopPropagation()}>
      <section
        ref={panel}
        className="surface-social-choices"
        role="dialog"
        aria-modal="true"
        aria-labelledby={title}
        data-pad-menu="npc-social"
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape') {
            e.preventDefault();
            onClose?.();
          } else if (e.key === 'Tab') {
            const buttons = [...e.currentTarget.querySelectorAll('button:not(:disabled)')];
            const first = buttons[0];
            const last = buttons.at(-1);
            if (e.shiftKey && document.activeElement === first) {
              e.preventDefault();
              last?.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
              e.preventDefault();
              first?.focus();
            }
          }
        }}
      >
        <h2 id={title}>Speak with {person.name}</h2>
        <div className="surface-social-options">
          {options.map(({ intent, label }) => (
            <Prompt key={intent} k="" verb={label} touch={touch} onClick={() => onChoose?.(intent, person.key)} />
          ))}
        </div>
        <Prompt k={backKey} verb="Back" touch={touch} onClick={onClose} />
      </section>
    </div>
  );
}
