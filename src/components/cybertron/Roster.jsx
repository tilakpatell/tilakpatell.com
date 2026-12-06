import AutobotMark from '../AutobotMark';
import DecepticonMark from '../DecepticonMark';
import { peopleOf, standingOf } from './campaign';
import Visor from './Visor';
import '../../styles/lazy/cybertron.css';

// The roster: the five who are a colour scheme for the site, each saying
// where this visitor stands with them in the world (Cybertron's record,
// ./record.js: the two leaders are who you play, the other three are there
// to be met), and under them everyone the world has to meet, a name once
// met and Cybertronian until then.

const ROSTER = [
  { id: 'optimus', name: 'Optimus Prime', side: 'autobot', role: 'Leader of the Autobots', line: 'Freedom is the right of all sentient beings.', color: '#c8102e', trim: '#1f4fa8' },
  { id: 'bumblebee', name: 'Bumblebee', side: 'autobot', role: 'Scout', line: 'Lost his voice in the war, so he talks in beeps and whirs. Raf understands every one.', color: '#f7c600', trim: '#151515' },
  { id: 'megatron', name: 'Megatron', side: 'decepticon', role: 'Leader of the Decepticons', line: 'Once a gladiator in Kaon. Peace through tyranny.', color: '#8a8f9c', trim: '#6b2fa0' },
  { id: 'shockwave', name: 'Shockwave', side: 'decepticon', role: 'Scientist', line: 'One optic, no feelings, only logic. Grew the Predacons from fossils.', color: '#7a2fb8', trim: '#d4af37' },
  { id: 'soundwave', name: 'Soundwave', side: 'decepticon', role: 'Communications', line: 'Hears everything, says almost nothing. Superior.', color: '#1b2f55', trim: '#4fd8ff' },
];
const LEADS = { optimus: 'autobot', megatron: 'decepticon' };

export default function Roster({ rec, onRollOut, onBeep }) {
  const people = peopleOf(rec);
  const stands = standingOf(rec);
  const met = people.filter((p) => p.met).length;
  // where the visitor stands with one of the five
  const standing = (bot) => {
    const led = LEADS[bot.id];
    if (led) return { on: stands[led].done > 0, text: `You, in the world: ${stands[led].done} of ${stands[led].total} missions` };
    const p = people.find((q) => q.name === bot.name);
    return p?.met ? { on: true, text: `Met in ${p.place}` } : { on: false, text: `Not met yet: in ${p?.place ?? 'the world'}` };
  };
  return (
    <>
      <ul className="cy-roster mt-8">
        {ROSTER.map((bot) => {
          const st = standing(bot);
          return (
            <li key={bot.id} className="cy-member card" style={{ '--bot': bot.color, '--trim': bot.trim }}>
              <span className="cy-member-mark" aria-hidden="true">
                {bot.side === 'autobot' ? <AutobotMark /> : <DecepticonMark />}
              </span>
              <h3 className="stretch-semi mt-4 text-lg font-semibold text-ink">{bot.name}</h3>
              <p className="text-sm text-muted">{bot.role}</p>
              {bot.id === 'soundwave' && <Visor className="cy-visor mt-4" />}
              <p className="mt-3 text-sm leading-relaxed text-body">
                {bot.line}
                {bot.id === 'soundwave' && ' His visor shows whatever this site is playing.'}
              </p>
              <p className="cy-member-state" data-on={st.on || undefined}>
                {st.text}
              </p>
              {bot.id === 'optimus' && stands.matrix && <p className="chip chip-accent cy-member-badge">Bearer of the Matrix</p>}
              <div className="mt-auto flex flex-wrap gap-2 pt-5">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => onRollOut(bot.id)} aria-label={`Roll out as ${bot.name}`}>
                  Roll out
                </button>
                {bot.id === 'bumblebee' && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={onBeep}>
                    Say hi
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <h3 className="label mt-10" id="met-title">
        Met in the world · {met} of {people.length}
      </h3>
      <ul className="cy-met mt-3" aria-labelledby="met-title">
        {people.map((p) => (
          <li key={p.id} className="cy-met-one" data-side={p.side} data-met={p.met || undefined}>
            <span className="cy-met-mark" aria-hidden="true">
              {p.side === 'autobot' ? <AutobotMark /> : <DecepticonMark />}
            </span>
            {p.met ? (
              <span className="cy-met-name">{p.name}</span>
            ) : (
              <>
                <span className="cy-met-name cy-met-unknown" aria-hidden="true">
                  {p.name.toUpperCase()}
                </span>
                <span className="sr-only">Someone not met yet</span>
              </>
            )}
            <span className="cy-met-place">{p.place}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
