import { useId, useRef } from 'react';
import { CloseButton } from '../../ui';
import { IconBar, IconExchange, IconHold, IconJobs, IconStall, IconWallet, IconWorkshop } from '../../icons';
import { useEconomy } from '../EconomyProvider';
import { coreOf } from '../ships/tiers';
import { priced } from '../../../lib/money';
import { useMoney } from '../../../lib/useMoney';
import { COUNTER } from '../words';
import { useSheet } from './useSheet';
import { FAMILY_LOOK } from '../market/looks';
import MarketTab from './MarketTab';
import BarTalk from './BarTalk.jsx';
import './stall.css';

// A stall's dialog, walking a docked station (docks lane 4b): what it sells,
// at the station's own prices in the money of the ship you fly, bought and
// sold as the side panel's market does (MarketTab.jsx given the stall's
// family: its rows alone); the exchange's terminal the whole board. A stall's
// vendor (haggle.js's vendorAt, from the station and your standing) asks over
// the board and bids under it, and haggles (lane 4c): named over its rows,
// where what they say is said. Opened by E, a controller's X or a tap by a stall
// (places/spots.js's spotNear, scene.js), the walk held while it's up
// (UniverseMap.jsx: the scene frozen). A modal (useSheet.js): focus in and
// kept in, Esc, a controller's B and the close button shut it; the D-pad
// goes along its buttons and A presses one.
// The station's services open in it too (lane 4d): the workshop's bench, the works, the repairs and the
// cover (MarketTab's `part` 'works'); the job board, the deliveries and the station's orders ('jobs');
// the bar, its bartender's word (BarTalk.jsx). The outfitter is the Hangar's Shipyard, the page's.
//
// Drawn as the station's counter (stall.css): a sheet down the right of the map where the side panel
// stands, put away while it's up; the service's mark and sign, the ship's money and hold, the keeper's
// line a bubble from their badge, the goods a row each, the hands' keys at its foot; the station's look
// (`look`: its family's) dressing the frame.
//
//   <StallDialog stall={{ spot, dest, vendor, look }} crew hands onClose onTrade? />
//     spot: spots.js's; dest: the docked station's place row (MarketTab's dest); vendor: a stall's
//     (haggle.js's vendorAt), at the bar { kind: 'barkeep', family } (the station's), else null;
//     look: the station's family ('own', 'rm', 'sw'); hands: 'keys' | 'pad' | 'touch' (the keys shown)
//     onTrade({ good, n, way, spot }): a good bought ('load') or sold ('unload') here, for the dock's loaders to carry

// (a service's part of the Market tab, by its spot's kind)
const PART = Object.freeze({ bench: 'works', jobs: 'jobs' });
// (each spot's mark: one icon a meaning, icons.js)
const MARK = Object.freeze({ stall: IconStall, board: IconExchange, bench: IconWorkshop, jobs: IconJobs, bar: IconBar });

export default function StallDialog({ stall, crew, hands = 'keys', onClose, onTrade = null }) {
  const { spot, dest, vendor = null, look = 'own' } = stall;
  const sheet = useRef(null);
  const id = useId();

  const hold = useSheet(sheet, onClose, '.universe-market-acts button:not(:disabled)');
  const colour = spot.family ? FAMILY_LOOK[spot.family]?.colour : null;
  const Mark = MARK[spot.kind] ?? IconStall;
  return (
    <div className="stall-scrim" onKeyDown={hold} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={sheet} className="stall-dialog" role="dialog" aria-modal="true" aria-labelledby={id} data-spot={spot.kind} data-family={spot.family ?? undefined} data-look={look} style={colour ? { '--c': colour } : undefined}>
        <div className="stall-head">
          <span className="stall-mark" aria-hidden="true">
            <Mark />
          </span>
          <h2 id={id} className="stall-title">
            {spot.sign}
            <span>{dest?.name}</span>
          </h2>
          <CloseButton onClick={onClose} />
        </div>
        {spot.kind !== 'bar' && <Purse crew={crew} />}
        <div className="stall-body">{spot.kind === 'bar' ? <BarTalk dest={dest} crew={crew} family={vendor?.family ?? 'own'} /> : <MarketTab dest={dest} crew={crew} family={spot.family} vendor={spot.kind === 'stall' ? vendor : null} part={PART[spot.kind] ?? null} onTrade={onTrade ? (t) => onTrade({ ...t, spot }) : null} />}</div>
        {COUNTER.keys[hands] && (
          <p className="stall-keys" aria-hidden="true">
            {COUNTER.keys[hands].map(([cap, does]) => (
              <span key={cap}>
                <kbd className="kbd">{cap}</kbd>
                {does}
              </span>
            ))}
          </p>
        )}
      </div>
    </div>
  );
}

// the ship's money and its hold, at the counter's head (the Market tab's own head put away in it)
function Purse({ crew }) {
  const { economy, market, version } = useEconomy();
  useMoney(); // (the sum in the ship's money, lib/money.js: drawn again as it changes)
  if (!(version >= 0) || !economy || !market || !crew) return null;
  const hold = market.hold(crew, coreOf(economy, crew).hold);
  const full = hold.room > 0 ? Math.min(1, hold.used / hold.room) : 1;
  return (
    <div className="stall-purse">
      <span className="stall-purse-money">
        <IconWallet aria-hidden="true" />
        {COUNTER.money}
        <b>{priced(economy.credits)}</b>
      </span>
      <span className="stall-purse-hold" data-full={full >= 1 ? '' : undefined} style={{ '--full': full }}>
        <IconHold aria-hidden="true" />
        {COUNTER.hold}
        <span className="stall-purse-gauge" aria-hidden="true">
          <i />
        </span>
        <b>{COUNTER.holdOf(hold.used, hold.room)}</b>
      </span>
    </div>
  );
}
