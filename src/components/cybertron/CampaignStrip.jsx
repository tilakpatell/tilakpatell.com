import { use3D } from '../../lib/gpu';
import { IconDone } from '../icons';
import { campaignOf, honoursOf, lineOf, peopleOf, rolloutOf, standingOf } from './campaign';
import '../../styles/lazy/cybertron.css';

// The war so far: what this visitor has done in the world at the top of the
// page, read from Cybertron's record (./record.js) and drawn again the moment
// a mission ends. The side's missions in the order the world gives them, each
// done, next, open or waiting on another; under them what is carried and
// kept (the energon, who was met, the relics, Roll out's best, the
// achievements), and the way back in. Every word and state is campaign.js's
// (tested): this only lays them out.

const SIDE = {
  autobot: { city: 'Iacon', other: 'decepticon', theirs: 'The Decepticons’ war', join: 'Join the Decepticons' },
  decepticon: { city: 'Kaon', other: 'autobot', theirs: 'The Autobots’ war', join: 'Join the Autobots' },
};
const STATE = { done: 'Done', next: 'Next', open: 'Open' };

export default function CampaignStrip({ rec, onEnter, onJoin, joining = false }) {
  const three = use3D();
  const side = rec.side;
  const s = SIDE[side];
  const c = campaignOf(rec, side);
  const stands = standingOf(rec);
  const people = peopleOf(rec);
  const met = people.filter((p) => p.met).length;
  const roll = rolloutOf(rec, side);
  const honours = honoursOf(rec);
  const theirs = stands[s.other];
  return (
    <section id="campaign" className="shell relative z-10 scroll-mt-24 py-14 md:py-20" aria-labelledby="campaign-title">
      <p className="eyebrow">The war · {s.city}</p>
      <h2 id="campaign-title" className="title mt-3">
        The war so far
      </h2>
      <p className="lead mt-4 max-w-[62ch]" role="status">
        {lineOf(c)}
      </p>
      <div className="cy-war card mt-8" data-side={side}>
        <div className="cy-war-meter" role="img" aria-label={`${c.done} of ${c.total} missions done`}>
          {c.missions.map((m) => (
            <i key={m.id} data-state={m.state} />
          ))}
        </div>
        <ol className="cy-war-list">
          {c.missions.map((m, i) => (
            <li key={m.id} className="cy-war-item" data-state={m.state}>
              <span className="cy-war-mark" aria-hidden="true">
                {m.state === 'done' ? <IconDone /> : i + 1}
              </span>
              <span className="cy-war-title">{m.title}</span>
              <span className="cy-war-where">
                {m.giver} · {m.place}
              </span>
              <span className="cy-war-state">{STATE[m.state] ?? `After ${m.needs.join(', ')}`}</span>
            </li>
          ))}
        </ol>
        <dl className="cy-war-stats">
          <div>
            <dt>Energon carried</dt>
            <dd>{rec.energon}</dd>
          </div>
          <div>
            <dt>Met in the world</dt>
            <dd>
              {met} <span>of {people.length}</span>
            </dd>
          </div>
          <div>
            <dt>Relics recovered</dt>
            <dd>
              {rec.relics[side].length + (side === 'autobot' && stands.desertRelic ? 1 : 0)} <span>of {side === 'autobot' ? 10 : 9}</span>
            </dd>
          </div>
          <div>
            <dt>Roll out, best</dt>
            <dd>{roll.played ? roll.best.toLocaleString('en-GB') : <span>Not driven yet</span>}</dd>
          </div>
          <div>
            <dt>Achievements</dt>
            <dd>
              {honours.have} <span>of {honours.total}</span>
            </dd>
          </div>
        </dl>
        <div className="cy-war-foot">
          {three.on ? (
            <button type="button" className="btn btn-primary" onClick={onEnter}>
              {c.whole ? 'Back into the world' : c.done ? 'Carry on in the world' : 'Into the world'}
            </button>
          ) : three.can ? (
            <button type="button" className="btn btn-primary" onClick={() => three.set('on')}>
              Turn the 3D on to play
            </button>
          ) : (
            <p className="text-sm text-muted">The world is drawn in WebGL, which this browser hasn’t got: what was done on another visit stays here.</p>
          )}
          <button type="button" className="btn btn-ghost" onClick={onJoin} disabled={joining}>
            {s.join}
          </button>
          <p className="cy-war-theirs">
            {s.theirs}: {theirs.done} of {theirs.total} missions done.
          </p>
        </div>
      </div>
    </section>
  );
}
