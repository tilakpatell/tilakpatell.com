import { useEffect, useRef, useState } from 'react';
import { SPELLS } from '../rules/spells';
import { CARRY, book } from '../rules/grimoire';
import { HP_ACHIEVEMENTS, unlocksOf } from '../rules/unlocks';
import { ACHIEVEMENTS } from '../../Achievements';
import { paintsFor } from '../../universe/shared/paints';
import './binder.css';
import './spellbook.css';

// The spellbook (docs/superpowers/specs/2026-12-03-hogwarts-spellbook-and-
// duels-design.md §1): from the Menu, on the binder’s parchment (hud/
// Binder.jsx), Close or Esc to put it away. Three tabs. Spells: the wheel’s
// nine as taught, then the ones found, school and dark, each with what it
// does in a duel, its price and where it was found, a spell still to find
// its hint; up to three carried onto 1, 2 and 3 for a duel. Duels: the
// duelling club’s record. Unlocks: what this world’s achievements open, the
// locked ones with how to earn them, the open ones to pick (the wand’s light
// and finish), and the ship paint it earns in the shipyard.
// Loaded lazily (HogwartsWorld.jsx), so nothing of it is in the first download.
//
//   <Spellbook view={play/grimoire.js’s view()} unlocked={[achievement ids]}
//     onCarry={(ids) => …} onDress={({ light | finish }) => …} onClose tab />

// what the wheel’s nine do in a duel, in the site’s words
const TAUGHT = {
  expelliarmus: 'Lands, and their wand goes flying: the round is yours.',
  stupefy: 'Lands, and they go down: the round is yours. Quick, and slow to come back.',
  protego: 'A dome for a second. Up as a bolt arrives, it throws it back.',
};

function Tabs({ tab, setTab }) {
  return (
    <div className="hogwarts-book-tabs" role="tablist" aria-label="The spellbook">
      {[
        ['spells', 'Spells'],
        ['duels', 'Duels'],
        ['unlocks', 'Unlocks'],
      ].map(([id, name]) => (
        <button key={id} type="button" role="tab" aria-selected={tab === id} className="hogwarts-book-tab" onClick={() => setTab(id)}>
          {name}
        </button>
      ))}
    </div>
  );
}

function Spell({ row, onToggle, full }) {
  if (!row.found)
    return (
      <li className="hogwarts-book-spell" data-missing>
        <p className="hogwarts-book-word">
          <span aria-hidden="true">?</span> Still to find
        </p>
        <p className="hogwarts-book-hint">{row.hint}</p>
      </li>
    );
  return (
    <li className="hogwarts-book-spell" data-school={row.school} style={{ '--spell': row.colour }}>
      <p className="hogwarts-book-word">
        <span className="hogwarts-book-dot" aria-hidden="true" /> {row.word}
      </p>
      <p className="hogwarts-book-does">{row.does}</p>
      <p className="hogwarts-book-costs">
        <b>{row.school === 'dark' ? 'Its price' : 'Its cost'}:</b> {row.costs}
      </p>
      <p className="hogwarts-book-hint">
        <b>Found</b> {row.hint[0].toLowerCase()}
        {row.hint.slice(1)}
      </p>
      <button type="button" className="hogwarts-map-btn hogwarts-book-carry" aria-pressed={row.carried} disabled={!row.carried && full} onClick={() => onToggle(row.id)}>
        {row.carried ? 'Carried in a duel' : 'Carry in a duel'}
      </button>
    </li>
  );
}

export default function Spellbook({ view = null, unlocked = [], onCarry = () => {}, onDress = () => {}, onClose = null, tab: first = 'spells' }) {
  const [tab, setTab] = useState(first);
  const close = useRef(null);
  useEffect(() => {
    if (!onClose) return undefined;
    close.current?.focus();
    const key = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [onClose]);

  const g = view ?? { found: [], carry: null, light: null, finish: null, club: { won: 0, lost: 0 } };
  const rows = view?.book ?? book(g);
  const carried = rows.filter((r) => r.carried).map((r) => r.id);
  const toggle = (id) => onCarry(carried.includes(id) ? carried.filter((x) => x !== id) : [...carried, id]);
  const found = rows.filter((r) => r.found).length;
  const club = g.club ?? { won: 0, lost: 0 };
  const players = g.players ?? { won: 0, lost: 0, streak: 0, best: 0 };
  const KIND = { light: 'the wand’s light', finish: 'the wand’s finish', title: 'a title over you' };

  return (
    <div className="hogwarts-binder hogwarts-book" role="dialog" data-pad-menu aria-label="The spellbook">
      <div className="hogwarts-binder-head">
        <p className="hogwarts-binder-title">The spellbook</p>
        <p className="hogwarts-binder-count">
          {found} of {rows.length} found
        </p>
        <button ref={close} type="button" className="hogwarts-map-btn hogwarts-map-shut" onClick={onClose}>
          Close
        </button>
      </div>
      <Tabs tab={tab} setTab={setTab} />
      <div className="hogwarts-book-page" role="tabpanel">
        {tab === 'spells' && (
          <>
            <p className="hogwarts-book-note">
              In a duel, 1, 2 and 3 cast the spells you carry ({carried.length} of {CARRY}).
            </p>
            <h3 className="hogwarts-book-group">Taught</h3>
            <ul className="hogwarts-book-list">
              {SPELLS.map((s) => (
                <li key={s.id} className="hogwarts-book-spell" data-school="taught" style={{ '--spell': s.colour }}>
                  <p className="hogwarts-book-word">
                    <span className="hogwarts-book-dot" aria-hidden="true" /> {s.word}
                  </p>
                  <p className="hogwarts-book-does">{TAUGHT[s.id] ?? 'Not a duelling spell.'}</p>
                  <p className="hogwarts-book-hint">On the wheel, key {s.key}</p>
                </li>
              ))}
            </ul>
            {[
              ['school', 'Found: school spells'],
              ['dark', 'Found: dark spells'],
            ].map(([school, title]) => (
              <section key={school}>
                <h3 className="hogwarts-book-group">{title}</h3>
                <ul className="hogwarts-book-list">
                  {rows
                    .filter((r) => r.school === school)
                    .map((r) => (
                      <Spell key={r.id} row={r} onToggle={toggle} full={carried.length >= CARRY} />
                    ))}
                </ul>
              </section>
            ))}
          </>
        )}
        {tab === 'duels' && (
          <>
            <h3 className="hogwarts-book-group">The duelling club</h3>
            <p className="hogwarts-book-record">
              <b>{club.won}</b> won · <b>{club.lost}</b> lost against Malfoy
            </p>
            <p className="hogwarts-book-note">The club is on the Menu. The spells you carry come with you onto the stage.</p>
            <h3 className="hogwarts-book-group">Against other students</h3>
            <p className="hogwarts-book-record">
              <b>{players.won}</b> won · <b>{players.lost}</b> lost{players.streak > 1 ? ` · ${players.streak} in a row` : ''}
              {players.best > 1 ? ` · best run ${players.best}` : ''}
            </p>
            <p className="hogwarts-book-note">Online, stand within twelve metres of another student and challenge them from Play, in your party. They answer, and nothing happens to anyone who hasn’t said yes.</p>
          </>
        )}
        {tab === 'unlocks' && (
          <>
            <h3 className="hogwarts-book-group">For your wand, and over you</h3>
            <ul className="hogwarts-book-list">
              {unlocksOf(unlocked).map((u) => {
                const on = u.kind === 'title' ? g.title === u.name : (u.kind === 'light' ? g.light : g.finish) === u.id;
                return (
                  <li key={u.id} className="hogwarts-book-spell" data-locked={u.open ? undefined : true} style={{ '--spell': u.colour }}>
                    <p className="hogwarts-book-word">
                      <span className="hogwarts-book-dot" aria-hidden="true" /> {u.name} <span className="hogwarts-book-kind">{KIND[u.kind]}</span>
                    </p>
                    {u.open && u.kind === 'title' ? (
                      <p className="hogwarts-book-hint">{on ? 'Over you, to the other students online.' : 'Opened; a better one is over you.'}</p>
                    ) : u.open ? (
                      <button type="button" className="hogwarts-map-btn hogwarts-book-carry" aria-pressed={on} onClick={() => onDress({ [u.kind]: on ? null : u.id })}>
                        {on ? 'On your wand' : 'Put it on your wand'}
                      </button>
                    ) : (
                      <p className="hogwarts-book-hint">
                        <b>Locked.</b> {u.hint}.
                      </p>
                    )}
                  </li>
                );
              })}
              {paintsFor('hp-dark-all').map((p) => (
                <li key={p.id} className="hogwarts-book-spell" data-locked={unlocked.includes(p.achievement) ? undefined : true} style={{ '--spell': p.trim }}>
                  <p className="hogwarts-book-word">
                    <span className="hogwarts-book-dot" aria-hidden="true" /> {p.name} <span className="hogwarts-book-kind">a paint for your ship</span>
                  </p>
                  <p className="hogwarts-book-hint">{unlocked.includes(p.achievement) ? 'In your shipyard, on the universe map.' : <><b>Locked.</b> {p.hint}.</>}</p>
                </li>
              ))}
            </ul>
            <h3 className="hogwarts-book-group">Achievements</h3>
            <ul className="hogwarts-book-list">
              {HP_ACHIEVEMENTS.map((id) => (
                <li key={id} className="hogwarts-book-spell" data-locked={unlocked.includes(id) ? undefined : true}>
                  <p className="hogwarts-book-word">{ACHIEVEMENTS[id].name}</p>
                  <p className="hogwarts-book-hint">{ACHIEVEMENTS[id].desc}</p>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
