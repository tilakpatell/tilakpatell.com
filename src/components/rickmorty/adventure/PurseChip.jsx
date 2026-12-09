import { schmeckles } from './purse';

// The purse on the Rick and Morty HUD (./purse.js's usePurse): the balance in
// Schmeckles, and for a moment what was just paid ("+300"), keyed on the pay's
// count so two alike are still two. Nothing while the wallet loads. Mounted
// once C-137's HUD has room for it (lane R1's split of RmWorld.jsx).
export default function PurseChip({ balance, last = null, fresh = false }) {
  if (balance == null) return null;
  return (
    <p className="rm-purse" role="status" aria-label={schmeckles(balance)}>
      <span className="rm-purse-sum">{balance.toLocaleString('en-GB')}</span>
      <span className="rm-purse-unit" aria-hidden="true">
        Schmeckles
      </span>
      {fresh && last && (
        <span key={last.k} className="rm-purse-paid" aria-hidden="true">
          +{last.n}
        </span>
      )}
    </p>
  );
}
