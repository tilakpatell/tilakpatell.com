import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { editText, validColour } from './padText';

const ROWS = ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm', '!@#$%^&*()', '-_=+[]{}|', `;:'",.<>/?`, '\u0060~\\'];

// The original input stays the source of truth, including for controlled React
// fields. The native setter and bubbling input event let its own onChange run.
export default function PadKeyboard({ field, onClose }) {
  const colour = field.type === 'color';
  const [upper, setUpper] = useState(false);
  const [value, setValue] = useState(field.value);
  const [position, setPosition] = useState(field.selectionStart ?? field.value.length);
  const draft = useRef(field.value);
  const cursor = useRef({ start: field.selectionStart, end: field.selectionEnd });
  const root = useRef(null);
  useEffect(() => {
    root.current?.querySelector('button')?.focus();
    return () => field.isConnected && field.focus({ preventScroll: true });
  }, [field]);
  const edit = (key) => {
    const from = cursor.current;
    const changed = editText(draft.current, from.start, from.end, key);
    const max = field.maxLength;
    if (max >= 0 && changed.value.length > max) return;
    draft.current = changed.value;
    // A colour input sanitises an incomplete value to black. Keep the draft
    // here until it is a complete hex value, then send the normal input event.
    if (!colour || validColour(changed.value)) {
      const proto = field.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(field, changed.value);
      field.dispatchEvent(new Event('input', { bubbles: true }));
    }
    cursor.current = { start: changed.cursor, end: changed.cursor };
    try { field.setSelectionRange(changed.cursor, changed.cursor); } catch { /* email and number inputs may not expose a selection */ }
    setValue(changed.value);
    setPosition(changed.cursor);
  };
  const key = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); }
    else if (!e.ctrlKey && !e.metaKey && !e.altKey && (e.key.length === 1 || e.key === 'Backspace')) { e.preventDefault(); edit(e.key === 'Backspace' ? 'backspace' : e.key); }
  };
  return createPortal(
    <div ref={root} className="pad-keyboard" role="dialog" aria-modal="true" aria-label="Controller keyboard" onKeyDown={key}>
      <div className="pad-keyboard-sheet">
        <p className="pad-keyboard-title">{colour ? 'Colour · six hexadecimal digits after #' : 'Controller keyboard'}</p>
        <p className="pad-keyboard-value" aria-live="polite">{field.type === 'password' ? '•'.repeat(value.length) : value || ' '}</p>
        <p className="pad-keyboard-position" aria-live="polite">Cursor {position} of {value.length}</p>
        {colour && !validColour(value) && <p role="status">Enter a complete colour, for example #12ab34.</p>}
        {ROWS.map((row) => <div key={row} className="pad-keyboard-row">{[...row].map((letter) => {
          const char = upper ? letter.toUpperCase() : letter;
          return <button key={letter} type="button" onClick={() => edit(char)}>{char}</button>;
        })}</div>)}
        <div className="pad-keyboard-row">
          <button type="button" aria-pressed={upper} onClick={() => setUpper((v) => !v)}>Shift</button>
          <button type="button" onClick={() => edit(' ')}>Space</button>
          <button type="button" onClick={() => edit('backspace')}>Backspace</button>
          <button type="button" onClick={() => { const at = Math.max(0, (cursor.current.start ?? value.length) - 1); cursor.current = { start: at, end: at }; setPosition(at); }}>Cursor left</button>
          <button type="button" onClick={() => { const at = Math.min(value.length, (cursor.current.end ?? value.length) + 1); cursor.current = { start: at, end: at }; setPosition(at); }}>Cursor right</button>
          {field.tagName === 'TEXTAREA' && <button type="button" onClick={() => edit('\n')}>New line</button>}
          <button type="button" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>, document.body,
  );
}
