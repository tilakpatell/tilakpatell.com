import './arriving.css';

// The place's card, asked for (stationCard.js): its mark at the frame's edge, the place's name and the key that opens
// it (none on a touch screen, where the mark is the button)
export default function CardMark({ name, cap, onOpen }) {
  return (
    <button type="button" className="card-mark" onClick={onOpen} aria-label={`${name}: open its card`}>
      {cap && <kbd className="hud-cap map-key">{cap}</kbd>}
      <span>{name}</span>
    </button>
  );
}
