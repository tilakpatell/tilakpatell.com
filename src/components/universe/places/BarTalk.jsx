import { useMemo, useState } from 'react';
import { useEconomy } from '../EconomyProvider';
import { boardOf, priceAt, stationFor } from '../market/trade';
import { tipsFor } from '../market/tips';
import { goodName } from '../market/goods';
import { coreOf } from '../ships/tiers';
import { useWantsNear } from '../menu/useWantsNear';
import { useMoney } from '../../../lib/useMoney';
import { BAR, MARKET } from '../words';
import { barTalk } from './barTalk';
import { createConversation } from '../../../lib/ai/conversation';

const respond = createConversation();
const VERBS = { greet: 'Greet', talk: 'Ask for a tip', challenge: 'Challenge' };

// A station's bartender, at its bar walking it (docks lane 4d: StallDialog.jsx
// given the bar's spot): who keeps it, by the station's family, and what they
// tell you, a tip and where a good is wanted (barTalk.js), in their family's
// voice (words.js's BAR), in the money of the ship you fly. Where a good's
// wanted is worked out at idle, as the Cargo tab's is (menu/useWantsNear.js),
// and said when it's ready.
//
//   <BarTalk dest crew family />
//     dest: the docked station's place row (MarketTab's); family: the station's ('own', 'rm', 'sw')

export default function BarTalk({ dest, crew, family = 'own' }) {
  const { economy, market, version } = useEconomy();
  useMoney(); // (a tip's price in the ship's money, lib/money.js: drawn again as it changes)
  const station = useMemo(() => {
    const s = stationFor(dest);
    return s.label || !dest?.name ? s : { ...s, label: dest.name };
  }, [dest]);
  const keeper = JSON.stringify([station.stationId, station.sector, station.pocket]);
  const wants = useWantsNear({ sector: station.sector, pocket: station.pocket ?? null });
  const talk = useMemo(() => {
    if (!(version >= 0) || !market || !economy || !crew) return null;
    const t = Date.now();
    const room = coreOf(economy, crew).hold;
    const lots = market.hold(crew, room).lots;
    const here = { sector: station.sector, pocket: station.pocket ?? null };
    const from = (good) => lots.find((l) => l.good === good)?.from ?? here;
    const sells = boardOf({ market, economy, station, crew, room, t }).map((r) => r.id);
    const held = [...new Set(lots.map((l) => l.good))];
    const ids = [...new Set([...held, ...sells])];
    const tips = tipsFor({ market, station, goods: ids.map((id) => ({ id, from: from(id) })), t });
    const sell = Object.fromEntries(ids.map((id) => [id, priceAt(market, station, id, from(id), t).sell]));
    return barTalk({ tips, here: sell, wants, held, sells });
  }, [market, economy, crew, station, version, wants]);
  const named = (x) => x && { ...x, name: goodName(x.good, 2).toLowerCase() };
  const tips = talk && BAR.lines(family, { tip: named(talk.tip), want: named(talk.want) });
  return <Keeper key={keeper} id={keeper} name={BAR.who(family)} tips={tips} />;
}

function Keeper({ id, name, tips }) {
  const [reply, setReply] = useState(() => {
    const line = respond(id, 'talk', performance.now() / 1000);
    return { line, shares: !line };
  });
  const speak = (action) => {
    const now = performance.now() / 1000;
    const line = respond(id, action, now);
    const shares = action === 'greet' ? !respond(id, 'talk', now) : !line;
    setReply({ line, shares });
  };
  const lines = [...(reply.line ? [reply.line] : []), ...(reply.shares && tips ? tips : [])];
  return (
    <section className="stall-bar" aria-label={name} data-sheet-actor={id}>
      <p className="stall-bar-who">{name}</p>
      {reply.shares && !tips && <p className="mt-4 text-sm text-muted">{MARKET.opening}</p>}
      <ul className="stall-bar-lines" role="status">
        {lines.map((line) => (
          <li key={line}>“{line}”</li>
        ))}
      </ul>
      <div className="stall-bar-actions" role="group" aria-label="Speak to the bartender">
        {Object.entries(VERBS).map(([action, label]) => (
          <button key={action} type="button" className="chip" data-sheet-verb={action} onClick={() => speak(action)}>{label}</button>
        ))}
      </div>
      <p className="stall-bar-pad" data-family="xbox">Hold LT to address the bartender. X greets, A asks for a tip, Y challenges.</p>
      <p className="stall-bar-pad" data-family="playstation">Hold L2 to address the bartender. Square greets, Cross asks for a tip, Triangle challenges.</p>
    </section>
  );
}
