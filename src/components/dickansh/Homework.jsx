import { useEffect, useState } from 'react';
import { KEY, LISTS, mark, read, tally, tick, verdict } from './homework';

// The homework on the net centre's computer: two lists to tick through
// (./homework.js), kept on this machine. `onLook(words)` looks a film up
// in the browser beside it.

const kept = () => {
  try {
    return read(localStorage.getItem(KEY));
  } catch {
    return [];
  }
};

export default function Homework({ onLook }) {
  const [done, setDone] = useState(kept);
  const [open, setOpen] = useState(LISTS[0].id);
  const list = LISTS.find((l) => l.id === open);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(done));
    } catch {
      // a browser that keeps nothing: the ticks last as long as the window
    }
  }, [done]);

  return (
    <>
      <div className="dk-pc-tools">
        <div className="dk-pc-shelves" role="group" aria-label="Lists">
          {LISTS.map((l) => {
            const t = tally(done, l);
            return (
              <button key={l.id} type="button" className="dk-pc-shelf" aria-pressed={open === l.id} onClick={() => setOpen(l.id)}>
                {l.name} · {t.n}/{t.of}
              </button>
            );
          })}
        </div>
        <span className="dk-hw-say" aria-live="polite">
          {verdict(done)}
        </span>
      </div>
      <div className="dk-hw">
        <p className="dk-hw-about">{list.about}</p>
        <ul className="dk-hw-list" aria-label={list.name}>
          {list.items.map((item) => {
            const m = mark(list.id, item);
            return (
              <li key={m}>
                <label className="dk-hw-item">
                  <input type="checkbox" checked={done.includes(m)} onChange={() => setDone((d) => tick(d, m))} />
                  <span>{item}</span>
                </label>
                {list.id === 'films' && (
                  <button type="button" className="dk-hw-look" aria-label={`Look up ${item}`} onClick={() => onLook(`${item} film`)}>
                    Look up
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}
