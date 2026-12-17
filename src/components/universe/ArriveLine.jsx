import { ARRIVE_MS } from './stationCard';
import './arriving.css';

// Arriving at a station, one line for four seconds (stationCard.js): its name and its page's own line, then it goes
export default function ArriveLine({ line }) {
  if (!line) return null;
  return (
    <p className="arrive-line" role="status" style={{ '--arrive-ms': `${ARRIVE_MS}ms` }}>
      <span className="arrive-line-name">{line.name}</span> · {line.about}
    </p>
  );
}
