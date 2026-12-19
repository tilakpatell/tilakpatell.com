// The row (the game UI's design, §5): 44 u tall; a name; at its end a value, a state or a mark that it opens; under the
// name, where it helps, a note. One act by confirm (a click, a tap), and a mouse's hover is focus. In focus: full ink,
// the bar in the skin's edge and the wash (§3.7). A row that cannot be used is quiet, and in focus says why in its
// note line (§3.10). A field is a row (fields.jsx).
//   Row({ name, note, end, opens, focus, current, refused: why | null, done, edge, onConfirm, onFocus, className, ...aria })
import { Bar } from './Edge.jsx';

export const Chev = ({ left = false }) => (
  <svg className="hm-chev" viewBox="0 0 8 12" aria-hidden="true">
    <path d={left ? 'M6 1L1 6l5 5' : 'M2 1l5 5-5 5'} />
  </svg>
);

export default function Row({ name, note = null, end = null, opens = false, focus = false, current = false, refused = null, done = false, edge = 'plain', group = false, onConfirm, onFocus, onKeyDown, className = '', children, ...aria }) {
  const why = focus && refused ? refused : null;
  const interactive = !group;
  return (
    <div
      className={`hm-row ${className}`.trim()}
      role={interactive ? 'button' : 'group'}
      tabIndex={interactive ? (focus ? 0 : -1) : undefined}
      aria-label={group ? name : undefined}
      aria-disabled={refused ? true : undefined}
      aria-current={current || undefined}
      data-focus={focus || undefined}
      data-current={current || undefined}
      data-refused={refused ? '' : undefined}
      data-done={done || undefined}
      onClick={interactive && !refused ? onConfirm : undefined}
      onKeyDown={onKeyDown ?? (interactive && !refused && onConfirm ? (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onConfirm(e);
        }
      } : undefined)}
      onFocus={onFocus}
      onPointerEnter={onFocus}
      {...aria}
    >
      {focus && <Bar edge={edge} />}
      <span className="hm-name">{name}</span>
      {why ? <span className="hm-note hm-why">{why}</span> : note ? <span className="hm-note">{note}</span> : null}
      <span className="hm-end">
        {end}
        {children}
        {opens && <Chev />}
      </span>
    </div>
  );
}
