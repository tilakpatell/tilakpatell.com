import { POWERS, POWER_ICONS, POWER_KEYS, picksFor, powersOf } from '../universe/shared/powers';
import { Pips } from './Meter';
import { useSkills } from './skills/useSkills';
import { beatOf, choicesOf } from './powersTabRules';

// The Hangar's Powers: the two this ship carries (shipPowers.js's cards), on
// G and on X, in every universe the ship flies, a card each: its mark in a
// ring, what it does, and how it comes back, drawn: the one on G as a bar
// of its cycle, on and then cooling (powersTabRules.js's beatOf, with the
// skill tree's on its lengths), the big one on X as the five kills that
// charge it. Under each, the powers it may carry in that slot, a tile each
// with its mark: its crew's own, and another crew's once the skill tree's
// last Powers row lends that crew's pair (a locked one names the node). A
// pick is kept at once and flies with the ship.

const SLOT_LABEL = { primary: 'Power', ultimate: 'The big one' };
// (crews.js's labels: the page is the ground menu's too, which takes in none of crews.js's lines)
const CREW_WORD = {
  xwing: 'Luke and Artoo',
  falcon: 'Han and Chewie',
  cruiser: 'Rick and Morty',
  rv: 'Walt and Jesse',
  destroyer: 'Vader and Piett',
};
const KILLS = 5; // (shipPowers.js's CHARGE.kill: a fifth a kill)
const LOCK = <path d="M7.5 11V8a4.5 4.5 0 0 1 9 0v3M5.5 11h13v9.5h-13z" />;
const Glyph = ({ children, size = 24, className = 'hangar-glyph' }) => (
  <svg className={className} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);

function Beat({ slot, id, fx }) {
  const b = beatOf(id, fx);
  if (slot === 'ultimate')
    return (
      <div className="hangar-beat" data-slot="ultimate">
        <div className="hangar-beat-words">
          <span className="hangar-meter-label">Charged by</span>
          <b className="hangar-meter-value">Five kills</b>
        </div>
        <Pips n={0} of={KILLS} />
        <p className="hangar-beat-key">
          <span>or a few minutes’ flying</span>
          <span data-k="on">on for {b.dur} s once it’s full</span>
        </p>
      </div>
    );
  return (
    <div className="hangar-beat" data-slot="primary">
      <div className="hangar-beat-words">
        <span className="hangar-meter-label">On, then cooling</span>
        <b className="hangar-meter-value">once every {+(b.dur + b.cool).toFixed(1)} s</b>
      </div>
      <span className="hangar-beat-bar" style={{ '--on': b.on }} aria-hidden="true">
        <i />
      </span>
      <p className="hangar-beat-key">
        <span data-k="on">on for {b.dur} s</span>
        <span data-k="cool">back after {b.cool} s</span>
      </p>
    </div>
  );
}

export default function PowersTab({ ship }) {
  const { fx, picks, pick } = useSkills();
  const now = picksFor(ship, picks, fx.carry);
  if (!powersOf(ship) || !now) return null;
  return (
    <div className="hangar-page hangar-powers-page">
      <ul className="hangar-powers" data-ship={ship}>
        {['primary', 'ultimate'].map((slot) => {
          const id = now[slot];
          const p = POWERS[id];
          const own = powersOf(ship)[slot] === id;
          return (
            <li key={slot} className="hangar-power" data-power={id} data-slot={slot}>
              <div className="hangar-power-head">
                <kbd className="hud-cap">{POWER_KEYS[slot].toUpperCase()}</kbd>
                <h3>{SLOT_LABEL[slot]}</h3>
                <span className="hangar-tag">{own ? 'Your crew’s own' : `Lent by ${CREW_WORD[p.crew] ?? 'another crew'}`}</span>
              </div>
              <div className="hangar-power-id">
                <span className="hangar-power-ring">
                  <Glyph size={40} className="hangar-power-icon">
                    {POWER_ICONS[id]}
                  </Glyph>
                </span>
                <div>
                  <b className="hangar-power-name">{p.name}</b>
                  <p className="hangar-power-about">{p.about}</p>
                </div>
              </div>
              <Beat slot={slot} id={id} fx={fx} />
              <div className="hangar-power-choose">
                <h4 className="hangar-group-head">Carry in its place</h4>
                <div className="hangar-power-picks" role="group" aria-label={`${SLOT_LABEL[slot]}: what this ship carries`}>
                  {choicesOf(ship, slot, fx.carry).map((c) => (
                    <button key={c.id} type="button" className="hangar-power-pick" aria-pressed={c.id === id} disabled={c.locked} title={c.locked ? `Opens with ${c.opens}, in Skills` : POWERS[c.id].about} onClick={() => pick(ship, slot, c.own ? null : c.id)}>
                      <Glyph size={22}>{c.locked ? LOCK : POWER_ICONS[c.id]}</Glyph>
                      <span className="hangar-power-pick-words">
                        <b>{POWERS[c.id].name}</b>
                        <span>{c.locked ? `Opens with ${c.opens}` : c.own ? 'Your crew’s own' : CREW_WORD[c.crew]}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="hangar-note">Another crew’s pair is lent by the last row of the skill tree’s Powers branch.</p>
    </div>
  );
}
