import { useMemo } from 'react';
import { STOCK_LOADOUT } from '../universe/shared/hangar';
import { LINE_SLOT, handGuns, shipLines, stepsTo, uniqueArms } from './armsTabRules';
import { cardOf, crewOf, gunOf } from './crewTabRules';
import { Meter, Pips } from './Meter';
import { LINE_ICONS, STATE_ICONS } from './shared/icons';
import { SKILL_ICONS } from './skillIcons';
import { useSkills } from './skills/useSkills';
import { useCrewStyle } from './useCrewStyle';

// The Hangar's Arms: what the ship fights with and what the crew carry.
// The ship's three lines as they're fitted (fired with F, changed with R or
// 1 2 3), a card each side by side: its mark and name and what the line is
// for in a few words, how it fires (a picture of it: the primary's stream,
// the secondary's fan, the ordnance's heavy round and its burst), its
// meters (a shot's damage, the rate, the damage a second, all three on one
// scale with every ship gun: armsTabRules.js), what's particular to it (a
// secondary's shots a pull, the ordnance's rack) and the way to the
// shipyard's slot that changes it (ship guns are bought and fitted there,
// and only there). Then the skill tree's unique weapons, the ship's four
// and the hand's four, a tile each with its node's mark: an open one goes
// to its shipyard slot (a ship's) or is picked below (a hand's); each ticks
// off what opening it takes (armsTabRules.js's stepsTo), and the section's
// head goes to the tree. Then each of the crew's gun in the hand on
// the galaxy's worlds and the planets, the one picked read out with its
// meters beside the others (a Jedi's is his blade, the Crew's; Artoo
// carries nothing), kept in the crew's style (tp-crew).

const LINE_LABEL = {
  primary: 'Primary',
  secondary: 'Secondary',
  ordnance: 'Ordnance',
};
// what each line is for, in a few words; a unique weapon fitted says its own
const LINE_ROLE = {
  primary: 'Your steady gun: quick, light and never empty',
  secondary: 'A burst in a fan: the closer, the more of it hits',
  ordnance: 'The heaviest hits, a few rounds to a rack',
};
const UNIQUE_LINE = Object.fromEntries(uniqueArms().map((u) => [u.id, u.line]));
const roleOf = (l) => UNIQUE_LINE[l.weapon] ?? (l.line === 'secondary' && l.shots < 2 ? 'Your second gun, a shot at a time' : LINE_ROLE[l.line]);
const per = (n) => (n >= 10 ? Math.round(n) : n.toFixed(1));
const seconds = (n) => `${+n.toFixed(1)} s`;

const Glyph = ({ children, size = 24, className = 'hangar-glyph' }) => (
  <svg className={className} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);

// how a line fires, drawn (hangar.css runs it): the primary's bolts one
// after another down one lane, the secondary's burst in a fan of as many
// lanes as it has shots, the ordnance's one heavy round and its burst
function Trace({ line, shots }) {
  const lanes = line === 'secondary' ? Math.max(1, Math.min(7, shots)) : line === 'primary' ? 3 : 1;
  const angle = (i) => (lanes > 1 && line === 'secondary' ? (i / (lanes - 1) - 0.5) * 10 : 0);
  return (
    <div className="hangar-trace" data-line={line} aria-hidden="true">
      {Array.from({ length: lanes }, (_, i) => (
        <span key={i} className="hangar-trace-lane" style={{ '--a': `${angle(i)}deg`, '--d': line === 'primary' ? `${-i * 0.4}s` : '0s', '--x': line === 'primary' ? `${15 + i * 30}%` : '55%' }}>
          <i />
        </span>
      ))}
      {line === 'ordnance' && <b className="hangar-trace-burst" />}
    </div>
  );
}

// what's particular to a line: the blaster's nothing past its trigger, a secondary's shots, the ordnance's rack
function LineExtra({ line }) {
  if (line.rack)
    return (
      <div className="hangar-extra">
        <span className="hangar-meter-label">Rack</span>
        <Pips n={line.rack.ammo} of={line.rack.ammo} />
        <span className="hangar-extra-says">
          {line.rack.ammo} rounds, one back every {seconds(line.rack.reload)}
        </span>
      </div>
    );
  if (line.shots > 1)
    return (
      <div className="hangar-extra">
        <span className="hangar-meter-label">Shots a pull</span>
        <Pips n={line.shots} of={line.shots} />
        <span className="hangar-extra-says">spread in a fan</span>
      </div>
    );
  return (
    <div className="hangar-extra">
      <span className="hangar-meter-label">Trigger</span>
      <b className="hangar-meter-value">Hold to fire</b>
      <span className="hangar-extra-says">No rack to run dry</span>
    </div>
  );
}

function UniqueTile({ u, steps, onShipyard }) {
  return (
    <li className="hangar-unique" data-open={u.open} data-where={u.where}>
      <div className="hangar-unique-top">
        <span className="hangar-tag">{u.from}</span>
        <span className="hangar-state">
          {!u.open && (
            <Glyph size={12} className="hangar-state-lock">
              {STATE_ICONS.lock}
            </Glyph>
          )}
          {u.open ? 'Open' : 'Locked'}
        </span>
      </div>
      <div className="hangar-unique-id">
        <span className="hangar-hex">
          <Glyph size={22}>{SKILL_ICONS[u.node]}</Glyph>
        </span>
        <span>
          <b className="hangar-unique-name">{u.name}</b>
          {u.where === 'ship' && <span className="hangar-unique-fits">{u.fits}</span>}
        </span>
      </div>
      <p className="hangar-unique-line">{u.line}</p>
      <ol className="hangar-steps" aria-label={u.open ? `${u.name}: open` : `To open ${u.name}`}>
        {steps.map((st) => (
          <li key={st.says} data-done={st.done ? '' : undefined}>
            <Glyph size={13}>{st.done ? STATE_ICONS.tick : STATE_ICONS.lock}</Glyph>
            <span>{st.says}</span>
          </li>
        ))}
      </ol>
      {!u.open ? null : u.where === 'ship' ? (
        <button type="button" className="hangar-go" data-lit="" onClick={() => onShipyard(u.slot)}>
          Fit it in the Shipyard
        </button>
      ) : (
        <p className="hangar-go-says">Open: pick it for the crew below</p>
      )}
    </li>
  );
}

function CrewGun({ who, style, arms, onPick, onCrew }) {
  const guns = handGuns(who, arms);
  const name = cardOf(who).name;
  if (!guns.length)
    return (
      <article className="hangar-crewgun" data-none="">
        <h4>{name}</h4>
        <p className="hangar-note">{who === 'artoo' ? 'Artoo carries nothing but a shock prod, and opinions.' : 'His blade: its colour and hilt are the Crew’s.'}</p>
        {who !== 'artoo' && onCrew && (
          <button type="button" className="hangar-go" onClick={onCrew}>
            Dress him in the Crew
          </button>
        )}
      </article>
    );
  const picked = gunOf(who, style, arms);
  const g = guns.find((x) => x.id === picked) ?? guns[0];
  return (
    <article className="hangar-crewgun">
      <h4>{name}</h4>
      <div className="hangar-crewgun-body">
        <div className="hangar-crewgun-now" data-unique={g.unique || undefined}>
          <b className="hangar-crewgun-name">{g.name}</b>
          <p className="hangar-note">{g.about}</p>
          <div className="hangar-meters">
            <Meter label="Damage a shot" value={g.hit} v={g.meters.damage} />
            <Meter label="Fire rate" value={`${per(g.rate)} a second`} v={g.meters.rate} />
            <Meter label="Reach" value={`${g.range} m`} v={g.meters.range} />
          </div>
        </div>
        <div className="hangar-chips hangar-crewgun-picks" role="group" aria-label={`${name}’s gun`}>
          {guns.map((x) => (
            <button key={x.id} type="button" aria-pressed={picked === x.id} data-unique={x.unique || undefined} title={`${x.about} ${x.hit} a pull, ${per(x.rate)} a second, ${x.range} m.`} onClick={() => onPick(who, x.id)}>
              {x.name}
            </button>
          ))}
        </div>
      </div>
    </article>
  );
}

export default function ArmsTab({ ship, loadout, onShipyard, onSkills, onCrew = null }) {
  const { fx, nodes, met } = useSkills();
  const lines = useMemo(() => shipLines(ship, loadout ?? STOCK_LOADOUT, fx), [ship, loadout, fx]);
  const unique = useMemo(() => uniqueArms(fx.arms), [fx]);
  const [crew, setStyle] = useCrewStyle();
  const open = unique.filter((u) => u.open).length;
  const groups = [
    ['For the ship', unique.filter((u) => u.where === 'ship')],
    ['In the hand', unique.filter((u) => u.where === 'hand')],
  ];
  return (
    <div className="hangar-page hangar-arms">
      <section className="hangar-sec" aria-label="The ship’s guns">
        <header className="hangar-sec-head">
          <h3>The ship’s guns</h3>
          <p className="hangar-sec-meta">
            <kbd className="hud-cap">1</kbd> <kbd className="hud-cap">2</kbd> <kbd className="hud-cap">3</kbd> or <kbd className="hud-cap">R</kbd> to change line, hold <kbd className="hud-cap">F</kbd> to fire
          </p>
        </header>
        <ul className="hangar-guns">
          {lines.map((l, i) => (
            <li key={l.line} className="hangar-gun" data-line={l.line}>
              <div className="hangar-gun-head">
                <kbd className="hud-cap">{i + 1}</kbd>
                <span className="hangar-tag">{LINE_LABEL[l.line]}</span>
              </div>
              <div className="hangar-gun-id">
                <span className="hangar-emblem">
                  <Glyph size={26}>{LINE_ICONS[l.line]}</Glyph>
                </span>
                <span className="hangar-gun-words">
                  <b className="hangar-gun-name">{l.name}</b>
                  <span className="hangar-gun-role">{roleOf(l)}</span>
                </span>
              </div>
              <Trace line={l.line} shots={l.shots} />
              <div className="hangar-meters">
                <Meter label="Damage a shot" value={l.shots > 1 ? `${l.damage} × ${l.shots}` : l.damage} v={l.meters.volley} />
                <Meter label="Fire rate" value={`${per(l.rate)} a second`} v={l.meters.rate} />
                <Meter label="Damage a second" value={per(l.dps)} v={l.meters.dps} />
              </div>
              <LineExtra line={l} />
              <button type="button" className="hangar-go" onClick={() => onShipyard(LINE_SLOT[l.line])}>
                Change in the Shipyard
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="hangar-sec" aria-label="Unique weapons">
        <header className="hangar-sec-head">
          <h3>Unique weapons</h3>
          <div className="hangar-sec-meta">
            <span>
              <b>{open}</b> of {unique.length} open
            </span>
            {onSkills && (
              <button type="button" className="hangar-go" onClick={onSkills}>
                Open the skill tree
              </button>
            )}
          </div>
        </header>
        <p className="hangar-note">Each opens with the last tier of its branch in the skill tree, once you’ve an achievement from its universe. The ship’s are then bought in the Shipyard; the hand’s are free.</p>
        {groups.map(([label, list]) => (
          <div key={label} className="hangar-group">
            <h4 className="hangar-group-head">{label}</h4>
            <ul className="hangar-uniques">
              {list.map((u) => (
                <UniqueTile key={u.id} u={u} steps={stepsTo(u.node, nodes, met)} onShipyard={onShipyard} />
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section className="hangar-sec" aria-label="The crew’s guns">
        <header className="hangar-sec-head">
          <h3>In the crew’s hands</h3>
          <p className="hangar-sec-meta">Worn on the galaxy’s worlds and the planets you land on</p>
        </header>
        <div className="hangar-crewguns">
          {crewOf(ship).map((who) => (
            <CrewGun key={who} who={who} style={crew[who]} arms={fx.arms} onPick={(w, gun) => setStyle(w, { gun })} onCrew={onCrew} />
          ))}
        </div>
      </section>
    </div>
  );
}
