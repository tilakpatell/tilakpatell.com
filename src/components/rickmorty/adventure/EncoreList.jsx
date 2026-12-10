import { RiCheckLine } from 'react-icons/ri';
import { DESTINATIONS } from '../world/dimensions/destinations';
import { dayKey, readRift, riftOf } from '../world/dimensions/rift';
import { medalOf, readBests } from '../world/dimensions/records';
import { CONTRACT, riftShown } from './encore';
import { schmeckles } from './purse';
import { useEncore } from './useEncore';

const MEDAL = { bronze: 'Bronze', silver: 'Silver', gold: 'Gold' };
const NAME = new Map(DESTINATIONS.map((d) => [d.id, d.name]));
const Tick = ({ on }) => <span className="rm-tick" aria-hidden="true">{on && <RiCheckLine />}</span>;

// What the Story tab becomes once episode 13 is done (P13's Encore, lane R5):
// today's three contracts (./encore.js, through ./useEncore.js), each ticked
// once its place's game is won again today, with what it pays; the Rift of
// the day (`rift`: { name, says, done, streak, best }, from lane R3's
// ../world/dimensions/rift.js through riftShown; Encore only shows it, the
// stage applies it and keeps its streak); and each place's medal from its best run
// (`bests`: ../world/dimensions/records.js's readBests()). Pure of storage:
// the list hands it all in.
export default function Encore({ contracts = [], isDone = () => false, bests = {}, rift = null }) {
  const left = contracts.filter((c) => !isDone(c.id)).length;
  const medals = Object.entries(bests)
    .map(([id, b]) => ({ id, name: NAME.get(id) ?? null, medal: medalOf(b?.stars), b }))
    .filter((m) => m.name && m.medal)
    .sort((a, b) => b.b.stars - a.b.stars || a.name.localeCompare(b.name));
  const count = (m) => medals.filter((x) => x.medal === m).length;
  return (
    <div className="rm-encore">
      <h3 className="rm-story-title">Today’s contracts</h3>
      <ol className="rm-encore-list">
        {contracts.map((c) => (
          <li key={c.id} data-done={isDone(c.id) || undefined}>
            <Tick on={isDone(c.id)} />
            <p className="rm-list-name">
              {c.says} <span className="rm-list-sub">{schmeckles(c.pay)}</span>
              {isDone(c.id) && <span className="sr-only"> (done)</span>}
            </p>
          </li>
        ))}
      </ol>
      <p className="rm-encore-note">{left ? `All three done today pays ${schmeckles(CONTRACT.full)} more. New ones tomorrow.` : 'All three done. New ones tomorrow.'}</p>
      {rift && (
        <>
          <h3 className="rm-story-title">The Rift of the day</h3>
          <ol className="rm-encore-list">
            <li data-done={rift.done || undefined}>
              <Tick on={rift.done} />
              <p className="rm-list-name">
                {rift.name} <span className="rm-list-sub">{rift.says}</span>
                {rift.done && <span className="sr-only"> (done)</span>}
              </p>
            </li>
          </ol>
          {rift.best > 0 && <p className="rm-encore-note">{`${rift.streak} ${rift.streak === 1 ? 'day' : 'days'} in a row, best ${rift.best}.`}</p>}
        </>
      )}
      <h3 className="rm-story-title">Medals</h3>
      {medals.length ? (
        <>
          <p className="rm-encore-note">
            {count('gold')} gold, {count('silver')} silver, {count('bronze')} bronze.
          </p>
          <ul className="rm-encore-list">
            {medals.map((m) => (
              <li key={m.id}>
                <p className="rm-list-name">
                  {m.name}{' '}
                  <span className="rm-dial-medal" data-medal={m.medal}>
                    {'★'.repeat(m.b.stars) + '☆'.repeat(3 - m.b.stars)} {MEDAL[m.medal]}, best {Number(m.b.t).toFixed(1)} s
                  </span>
                </p>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="rm-encore-note">No medals yet. Win a place’s game again under its par, without being seen, for all three stars.</p>
      )}
    </div>
  );
}

// The tab as the list (../world/RmHud.jsx's Things to do) shows it: today's
// contracts from the visit's store, the bests as they're kept now, and the
// Rift of the day as rift.js has it for the visitor's own day.
export function EncoreTab() {
  const { contracts, isDone } = useEncore();
  return <Encore contracts={contracts} isDone={isDone} bests={readBests()} rift={riftShown(riftOf(dayKey()), readRift(), (id) => NAME.get(id) ?? null)} />;
}
