// The rail (the game UI's design, §5, §4.9): a list of a tab's sections, in focus like any list; the open one at full
// ink. A wide screen shows it beside its rows; a tablet upright one level at a time (the caller's).
//   Rail({ sections, open, focus, onOpen, onFocus, edge })
import List from './List.jsx';
import Row from './Row.jsx';

export default function Rail({ sections, open, focus = null, onOpen, onFocus, edge = 'plain' }) {
  return (
    <List
      label="Sections"
      count={sections.length}
      row={(i) => (
        <Row key={sections[i]} name={sections[i]} current={sections[i] === open} focus={i === focus} edge={edge} tabIndex={0} onConfirm={() => onOpen?.(sections[i])} onFocus={() => onFocus?.(i)} />
      )}
    />
  );
}
