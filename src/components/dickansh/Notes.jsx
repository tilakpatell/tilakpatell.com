import { useState } from 'react';

// The notes on the net centre's computer: what the friends wrote, sealed
// with the world's password and opened with it (./pcbox.js). Drawn only
// when there are any.
export default function Notes({ notes }) {
  const [open, setOpen] = useState(0);
  const note = notes[Math.min(open, notes.length - 1)];
  return (
    <>
      <div className="dk-pc-tools">
        <div className="dk-pc-shelves" role="group" aria-label="Notes">
          {notes.map((n, i) => (
            <button key={n.title} type="button" className="dk-pc-shelf" aria-pressed={note === n} onClick={() => setOpen(i)}>
              {n.title}
            </button>
          ))}
        </div>
      </div>
      <div className="dk-hw">
        <h3 className="dk-pc-title">{note.title}</h3>
        <ul className="dk-note-lines">
          {note.lines.map((l, i) => (
            <li key={`${i}:${l}`}>{l}</li>
          ))}
        </ul>
      </div>
    </>
  );
}
