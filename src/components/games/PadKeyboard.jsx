import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { editText, validDraft } from './padText';

const ROWS = ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm', '!@#$%^&*()', '-_=+[]{}|', `;:'",.<>/?`, '\u0060~\\'];

function initialSelection(field, value) {
  if (!field.isContentEditable) return { start: field.selectionStart, end: field.selectionEnd };
  const selection = window.getSelection();
  if (!selection?.rangeCount) return { start: value.length, end: value.length };
  const range = selection.getRangeAt(0);
  if (!field.contains(range.startContainer) || !field.contains(range.endContainer)) return { start: value.length, end: value.length };
  const before = range.cloneRange();
  before.selectNodeContents(field);
  before.setEnd(range.startContainer, range.startOffset);
  const start = before.toString().length;
  return { start, end: start + range.toString().length };
}

// The original input stays the source of truth, including for controlled React
// fields. The native setter and bubbling input event let its own onChange run.
export default function PadKeyboard({ field, onClose }) {
  const colour = field.type === 'color';
  const editable = field.isContentEditable;
  const initial = useRef(editable ? field.textContent : field.value);
  const initialCursor = useRef(initialSelection(field, initial.current));
  const [upper, setUpper] = useState(false);
  const [value, setValue] = useState(initial.current);
  const [position, setPosition] = useState(initialCursor.current.start ?? initial.current.length);
  const draft = useRef(initial.current);
  const cursor = useRef(initialCursor.current);
  const root = useRef(null);
  useEffect(() => {
    root.current?.querySelector('button')?.focus();
    return () => {
      if (!field.isConnected) return;
      field.focus({ preventScroll: true });
      if (!editable || field.children.length) return;
      const node = field.firstChild ?? field;
      const offset = node === field ? 0 : Math.min(cursor.current.start ?? 0, node.textContent.length);
      const range = document.createRange();
      range.setStart(node, offset);
      range.collapse(true);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    };
  }, [field, editable]);
  const edit = (key) => {
    const from = cursor.current;
    const changed = editText(draft.current, from.start, from.end, key);
    const max = field.maxLength;
    if (max >= 0 && changed.value.length > max) return;
    draft.current = changed.value;
    // Number, date and colour inputs sanitise incomplete values. Keep the
    // draft here until the browser accepts it, then send the normal event.
    if (validDraft(field, changed.value)) {
      if (editable) field.textContent = changed.value;
      else {
        const proto = field.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, 'value').set.call(field, changed.value);
      }
      field.dispatchEvent(new Event('input', { bubbles: true }));
    }
    cursor.current = { start: changed.cursor, end: changed.cursor };
    try { field.setSelectionRange?.(changed.cursor, changed.cursor); } catch { /* email and number inputs may not expose a selection */ }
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
        {!validDraft(field, value) && <p role="status">Complete the value before choosing Done. The field keeps its last accepted value.</p>}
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
          {(field.tagName === 'TEXTAREA' || editable) && <button type="button" onClick={() => edit('\n')}>New line</button>}
          <button type="button" onClick={onClose} disabled={!validDraft(field, value)}>Done</button>
        </div>
      </div>
    </div>, document.body,
  );
}
