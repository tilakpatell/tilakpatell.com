import { useEffect, useState } from 'react';
import { Meter } from './Meter';
import { useSkills } from './skills/useSkills';
import { HEX, branchSum, columnsOf, resetLabel, tiersOf } from './skillsTabRules';
import { SKILL_ICONS } from './skillIcons';
import { BRANCH_ICONS, STATE_ICONS } from './shared/icons';
import { moneyName, priced } from '../../lib/money';

// The Hangar's Skills: the skill tree (skills/tree.js) a branch at a time.
// At the head, the points to spend and how many are earned, beside the four
// branches as tabs, each with its points spent and how many of its skills
// can be taken now. Under them the branch picked, in its four tiers, side by
// side where there's the room (a track running from each tier's head into
// the next) and down a rail where there isn't: the first open from the
// start, each after it once any one of the tier above is taken (the track
// lit as far as it's open). A skill is a card
// that says everything about it without a press: its mark, name and cost,
// what it does in words and in numbers (skillsTabRules.js's effectChips),
// and either its Take button or what it still needs; a skill taken glows
// as it lands. At the foot, how points are earned, and the reset, free the
// first time and then in credits, pressed twice.

const COLUMNS = columnsOf();
const firstReady = (can) => COLUMNS.find((c) => c.rows.flat().some((id) => can(id).ok))?.branch ?? 'flight';

const Glyph = ({ children, size = 24, className = 'hangar-glyph' }) => (
  <svg className={className} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);

function SkillCard({ c, fresh, onTake }) {
  return (
    <li className="skill-card" data-state={c.state} data-skill={c.id} data-fresh={fresh ? '' : undefined}>
      <div className="skill-card-head">
        <span className="skill-mark" aria-hidden="true">
          <svg className="skill-hex" viewBox="0 0 48 48">
            <polygon points={HEX} />
          </svg>
          <Glyph size={22} className="skill-icon">
            {SKILL_ICONS[c.id]}
          </Glyph>
        </span>
        <span className="skill-card-id">
          <b className="skill-card-name">{c.name}</b>
          <span className="skill-card-cost">
            {c.cost}
            {c.from && <span className="skill-card-from"> · {c.from}</span>}
          </span>
        </span>
      </div>
      <p className="skill-card-line">{c.line}</p>
      <ul className="skill-chips" aria-label="What it changes">
        {c.chips.map((ch) => (
          <li key={ch.what}>
            <b>{ch.amount}</b> {ch.what}
          </li>
        ))}
      </ul>
      <div className="skill-card-foot">
        {c.state === 'open' ? (
          <button type="button" className="skill-take" aria-label={`Take ${c.name}, ${c.cost}`} onClick={() => onTake(c.id)}>
            Take · {c.cost}
          </button>
        ) : (
          <p className="skill-card-says">
            <Glyph size={14}>{c.state === 'taken' ? STATE_ICONS.tick : STATE_ICONS.lock}</Glyph>
            {c.says}
          </p>
        )}
      </div>
    </li>
  );
}

export default function SkillsTab() {
  const { nodes, points, can, take, reset, resetCost } = useSkills();
  const [branch, setBranch] = useState(() => firstReady(can));
  const [fresh, setFresh] = useState(null);
  const [sure, setSure] = useState(false);
  const [said, setSaid] = useState(null);
  useEffect(() => {
    if (!fresh) return undefined;
    const t = setTimeout(() => setFresh(null), 1600);
    return () => clearTimeout(t);
  }, [fresh]);

  const sums = COLUMNS.map((c) => ({ ...c, ...branchSum(c, nodes, can) }));
  const shown = sums.find((c) => c.branch === branch) ?? sums[0];
  const tiers = tiersOf(shown, nodes, can, points.free);

  const onTake = (id) => {
    if (take(id)?.ok) setFresh(id);
  };
  const onReset = () => {
    if (!sure) {
      setSure(true);
      setSaid(null);
      return;
    }
    setSure(false);
    const r = reset();
    setSaid(r.ok ? 'The tree’s points are back to spend.' : r.why === 'credits' ? `Not enough ${moneyName()}: a reset costs ${priced(resetCost)}.` : null);
  };

  return (
    <div className="hangar-page hangar-skills">
      <header className="skill-top">
        <div className="skill-purse" data-free={points.free > 0 ? '' : undefined}>
          <p className="skill-free">
            <b>{points.free}</b>
            <span>{points.free === 1 ? 'point' : 'points'} to spend</span>
          </p>
          <Meter label="Earned" value={`${points.earned} of ${points.max}`} v={points.max ? points.earned / points.max : 0} />
        </div>
        <div className="skill-branches" role="group" aria-label="Branch">
          {sums.map((s) => (
            <button key={s.branch} type="button" className="skill-branch-tab" data-branch={s.branch} aria-pressed={s.branch === shown.branch} onClick={() => setBranch(s.branch)}>
              <span className="skill-branch-icon">
                <Glyph size={22}>{BRANCH_ICONS[s.branch]}</Glyph>
              </span>
              <span className="skill-branch-words">
                <b>
                  {s.label}
                  {s.ready > 0 && <span className="skill-branch-ready">{s.ready} ready</span>}
                </b>
                <span>
                  {s.spent} of {s.total} points
                </span>
              </span>
              <span className="skill-branch-bar" style={{ '--v': s.total ? s.spent / s.total : 0 }} aria-hidden="true" />
            </button>
          ))}
        </div>
      </header>

      <section className="skill-branch" data-branch={shown.branch} aria-label={`${shown.label} skills`}>
        <header className="skill-branch-head">
          <span className="hangar-emblem">
            <Glyph size={26}>{BRANCH_ICONS[shown.branch]}</Glyph>
          </span>
          <div className="skill-branch-title">
            <h3>{shown.label}</h3>
            <p>{shown.about}</p>
          </div>
          <Meter label="Spent here" value={`${shown.spent} of ${shown.total}`} v={shown.total ? shown.spent / shown.total : 0} />
        </header>
        <ol className="skill-tiers">
          {tiers.map((t) => (
            <li key={t.row} className="skill-tier" data-open={t.open ? '' : undefined} data-done={t.done ? '' : undefined}>
              <p className="skill-tier-head">
                <b className="skill-tier-num" aria-hidden="true">
                  {t.row}
                </b>
                <span className="hangar-tag">Tier {t.row}</span>
                <span className="skill-tier-says">{t.says}</span>
              </p>
              <ul className="skill-cards">
                {t.cards.map((c) => (
                  <SkillCard key={c.id} c={c} fresh={fresh === c.id} onTake={onTake} />
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </section>

      <footer className="hangar-skills-foot">
        <p className="hangar-note">A point each level from 2 to 11, one each Legend rank past it (every 3,000 xp), and one every five achievements, Battlefront’s apart.</p>
        <div className="hangar-skills-reset">
          <button type="button" className="hangar-reset" disabled={!nodes.length} onClick={onReset} onBlur={() => setSure(false)}>
            {sure ? `Press again: ${resetLabel(resetCost).toLowerCase()}` : resetLabel(resetCost)}
          </button>
          <p className="hangar-note" role="status">
            {said ?? 'A reset hands back every point, to spend again however you like.'}
          </p>
        </div>
      </footer>
    </div>
  );
}
