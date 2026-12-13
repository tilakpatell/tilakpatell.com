import { useState } from 'react';
import { dayOf, read } from './josyam';

// The parrot astrologer, drawn (./josyam.js has its cards): three cards face
// down on the mat, the parrot beside them. Pick one; it walks over, pulls
// it, and the card says what's coming, with the day's lucky tiffin and
// number. The same three lie there all day.
//
// <Josyam onDone(read) /> (read: how many of today's cards have been turned)

export default function Josyam({ onDone }) {
  const [day] = useState(() => dayOf());
  const [slot, setSlot] = useState(null);
  const [seen, setSeen] = useState(() => new Set());
  const turn = (i) => {
    const next = new Set(seen).add(i);
    setSlot(i);
    setSeen(next);
    onDone?.(next.size);
  };
  const card = slot == null ? null : read(day, slot);

  return (
    <div className="mg-game mg-josyam">
      <div className="mg-mat" data-slot={slot ?? undefined}>
        <span className="mg-parrot" aria-hidden="true" />
        {[0, 1, 2].map((i) => (
          <button key={i} type="button" className="mg-card-back" data-turned={slot === i || undefined} data-seen={seen.has(i) || undefined} aria-pressed={slot === i} aria-label={`Card ${i + 1}${seen.has(i) ? ', read' : ''}`} onClick={() => turn(i)}>
            <span aria-hidden="true">✦</span>
          </button>
        ))}
      </div>
      <div className="mg-reading" role="status">
        {card ? (
          <>
            <p className="px-kicker">{card.title}</p>
            <p className="mg-fortune">{card.line}</p>
            <p className="mg-lucky">
              <span>
                Lucky tiffin <strong>{card.lucky}</strong>
              </span>
              <span>
                Lucky number <strong>{card.number}</strong>
              </span>
            </p>
          </>
        ) : (
          <p className="mg-say">Pick a card. The parrot does the rest. ₹10, no refunds.</p>
        )}
      </div>
      <p className="mg-note">The same three cards lie on the mat all day; tomorrow the parrot shuffles.</p>
    </div>
  );
}
