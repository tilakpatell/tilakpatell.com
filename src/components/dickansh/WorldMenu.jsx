import { Link } from 'react-router-dom';
import { PauseMenu } from '../../runtime/hud';
import ModelCredits from '../ModelCredits';
import ViewSwitch from '../ViewSwitch';
import { ACHIEVEMENTS } from './achievements';
import { KEY_ROWS, MENU_TABS, PARTY_PLACES, THINGS, wayTo } from './ways';
import { TRAIL, lineOf, progress, stampId } from './trail';
import { assign } from './photofit';
import { useWorldPhotos } from './photos';

// The world's menu, behind Esc: the HUD kit's pause menu, as the universe
// wears it (the chip in the corner while it's shut, the tabs over one panel
// open), in this world's red and gold (./dickansh.css, by its dress). Its
// tabs: the places (the island's every stop, the gateway, and the party at
// Granby Ct with its every place, the mela down the street among them), his
// trail (./trail.js: a stop in every place, each a polaroid of him once his
// photos have opened, what it has to do with him, stamped or the next, and
// its way there), the things to do (every achievement a visitor can earn, by where, each with
// its way there), the achievements, the keys, and the ways out to the rest
// of the site. Every place and every game is a press away from wherever you
// are: ./ways.js's wayTo says how (through the portal, through the gazebo,
// or to the party first), and the page takes you. It opens over the party
// too, from the party's rail (its chip stands down there: the party's
// corners are the rail's). Everything in it is handed in: the page keeps
// the state.
//
//   <WorldMenu open tab onTab onOpen onClose enabled chip mode focus exhibits places tribute earned tally label onPlace />
//   onPlace(to): any of ./ways.js's wayTo targets

export default function WorldMenu({ open, tab, onTab, onOpen, onClose, enabled = true, chip = enabled, mode, focus, exhibits, places, tribute = false, earned, tally, label, onPlace }) {
  const there = mode === 'universe';
  const photos = useWorldPhotos();
  const trail = progress(earned);
  // (a photo of him on each stop's polaroid: portraits first, each in turn)
  const snaps = assign(TRAIL.map(() => ({ w: 3, h: 4 })), photos, ['portrait', 'wall', 'standing']);
  const can = (to) => Boolean(wayTo(to, mode));
  const stop = (to, name, sub) => (
    <li key={String(to)}>
      <button type="button" className="dk-menu-stop" aria-current={there && (focus === to || (to === 'island' && focus === -1)) ? 'true' : undefined} disabled={!can(to)} onClick={() => onPlace(to)}>
        <strong>{name}</strong>
        {sub && <small>{sub}</small>}
      </button>
    </li>
  );
  const body = {
    places: (
      <div className="dk-menu-cols">
        <section aria-labelledby="dk-menu-island">
          <h3 id="dk-menu-island" className="dk-menu-h">
            The island
          </h3>
          {!there && <p className="dk-menu-note">{mode === 'party' ? 'Through the gazebo: a stop here takes you over to it.' : 'Through the portal: a stop here takes you over to it.'}</p>}
          <ul className="dk-menu-list">
            {stop('island', 'The whole island', 'Circle it from above')}
            {stop('doc', 'The list', 'As written. Its lines lead to their exhibits')}
            {Object.entries(places).map(([id, p]) => stop(id, p.name, id === 'talkies' ? 'Walk in, take a seat, put a video on' : id === 'net' ? 'One computer, ₹20 an hour' : 'Under the island’s rim'))}
            {tribute && stop('friends', 'Why you’re here', 'The wall over the island')}
          </ul>
          <button type="button" className="dk-menu-way" disabled={!can('gate')} onClick={() => onPlace('gate')}>
            Back to the gateway
          </button>
          <button type="button" className="dk-menu-way" disabled={!can('hero')} onClick={() => onPlace('hero')}>
            The hero’s entry
          </button>
        </section>
        <section aria-labelledby="dk-menu-party">
          <h3 id="dk-menu-party" className="dk-menu-h">
            The party at Granby Ct
          </h3>
          {mode !== 'party' && <p className="dk-menu-note">Dickansh’s 16th: a place here takes you to the party, and on to it.</p>}
          <ul className="dk-menu-list dk-menu-party">
            {stop('party', 'The whole party', 'From over the gate')}
            {stop('party:walk', 'On foot', 'Walk it yourself, the house too')}
            {PARTY_PLACES.map(([id, name, c]) => (
              <li key={id} style={{ '--c': c }}>
                <button type="button" className="dk-menu-stop" disabled={!can(`party:${id}`)} onClick={() => onPlace(`party:${id}`)}>
                  <strong>
                    <span className="dk-menu-dot" aria-hidden="true" />
                    {name}
                  </strong>
                  {id === 'mela' && <small>The fair at the end of the street</small>}
                </button>
              </li>
            ))}
            {stop('party:games', 'The mela’s games', 'Metre coffee, the pot, the board, the auto and the parrot')}
            {stop('tiffin', 'The Tiffin Room', 'Eat there, or cook a day in its kitchen')}
          </ul>
        </section>
        <section aria-labelledby="dk-menu-exhibits">
          <h3 id="dk-menu-exhibits" className="dk-menu-h">
            The exhibits
          </h3>
          <ul className="dk-menu-list">{exhibits.map((ex, i) => stop(i, ex.title, `${label(i)} · ${ex.wing}`))}</ul>
        </section>
      </div>
    ),
    trail: (
      <section aria-labelledby="dk-trail-title">
        <h3 id="dk-trail-title" className="dk-menu-h">
          His trail · {trail.got} of {trail.of}
        </h3>
        <p className="dk-menu-note">{trail.done ? 'Every stop found. The wall over the island has all of him.' : `A stop in every place, each a part of his story, stamped as you get there. Next: ${trail.next.place}.`}</p>
        <ol className="dk-trail">
          {TRAIL.map((s, i) => {
            const got = earned.includes(stampId(s.id));
            const next = trail.next?.id === s.id;
            const snap = photos[snaps[i]];
            return (
              <li key={s.id} className="dk-trail-stop" data-got={got ? '' : undefined} data-next={next ? '' : undefined}>
                <span className="dk-trail-snap" aria-hidden="true">
                  {snap ? <img src={snap.url} alt="" style={{ objectPosition: `${snap.focus[0] * 100}% ${snap.focus[1] * 100}%` }} /> : <b>{i + 1}</b>}
                </span>
                <span className="dk-todo-words">
                  <strong>
                    {s.place}
                    {got ? <span className="dk-trail-tag">Stamped</span> : next ? <span className="dk-trail-tag">Next</span> : null}
                  </strong>
                  <small>{lineOf(s)}</small>
                </span>
                <button type="button" className="dk-todo-go" disabled={!can(s.to)} aria-label={`Go: ${s.place}`} onClick={() => onPlace(s.to)}>
                  Go
                </button>
              </li>
            );
          })}
        </ol>
      </section>
    ),
    todo: (
      <div className="dk-menu-cols">
        {THINGS.map((group) => (
          <section key={group.where} aria-label={group.where}>
            <h3 className="dk-menu-h">{group.where}</h3>
            <ul className="dk-todo">
              {group.rows.map((r) => {
                const got = earned.includes(r.id);
                return (
                  <li key={r.id} className="dk-todo-row" data-got={got ? '' : undefined}>
                    <span className="dk-earned-mark" aria-hidden="true">
                      {got ? '★' : '☆'}
                    </span>
                    <span className="dk-todo-words">
                      <strong>{r.name}</strong>
                      <small>{got ? 'Done.' : r.how}</small>
                    </span>
                    <button type="button" className="dk-todo-go" disabled={!can(r.to)} aria-label={`Go: ${r.name}`} onClick={() => onPlace(r.to)}>
                      Go
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    ),
    earned: (
      <section aria-labelledby="dk-earned-title">
        <h3 id="dk-earned-title" className="dk-menu-h">
          {tally.got} of {tally.of} earned
        </h3>
        <ul className="dk-earned">
          {ACHIEVEMENTS.map((a) => {
            const got = earned.includes(a.id);
            return (
              <li key={a.id} className="dk-earned-row" data-got={got ? '' : undefined} data-his={a.his ? '' : undefined}>
                <span className="dk-earned-mark" aria-hidden="true">
                  {a.his ? '👀' : got ? '★' : '☆'}
                </span>
                <span>
                  <strong>
                    {a.name}
                    {a.his ? '?' : ''}
                  </strong>
                  <small>{a.his ? 'Still locked. Only he can earn it.' : got ? 'Earned.' : a.how}</small>
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    ),
    keys: (
      <div className="dk-menu-cols">
        {KEY_ROWS.map((group) => (
          <section key={group.where} aria-label={group.where}>
            <h3 className="dk-menu-h">{group.where}</h3>
            <dl className="dk-menu-keys">
              {group.rows.map(([k, does]) => (
                <div key={k + does}>
                  <dt>
                    <kbd className="hud-cap">{k}</kbd>
                  </dt>
                  <dd>{does}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    ),
    site: (
      <section aria-labelledby="dk-menu-site">
        <h3 id="dk-menu-site" className="dk-menu-h">
          The rest of the site
        </h3>
        <p className="dk-menu-note">The museum stays open for this visit: come back by its address, or by the phone floating in the universe.</p>
        <div className="dk-menu-ways">
          <Link className="dk-menu-way" to="/">
            Universe map
          </Link>
          <Link className="dk-menu-way" to="/home">
            Classic site
          </Link>
        </div>
        <p className="dk-menu-note">The catalogue under the world has every exhibit as a page: scroll down for it.</p>
        <ModelCredits where="dickansh" line className="dk-menu-note" />
      </section>
    ),
  };
  const frame = (
    <PauseMenu
      open={open}
      tab={tab}
      tabs={MENU_TABS}
      onTab={onTab}
      onOpen={onOpen}
      onClose={onClose}
      enabled={enabled}
      chip={chip}
      dress="dk"
      className="dk-menu"
      resume={mode === 'party' ? 'Back to the party' : 'Back to the museum'}
      head={
        <div className="dk-menu-head">
          <p className="dk-eyebrow">Dickansh &amp; Deekbeggers Universe</p>
          <p className="dk-menu-stat">
            <b>{tally.got}</b>/{tally.of} achievements
          </p>
        </div>
      }
      foot={<span className="dk-menu-foot">1–6 change tab · Esc {mode === 'party' ? 'back to the party' : 'back to the museum'}</span>}
    >
      {body[tab] ?? body.places}
    </PauseMenu>
  );
  if (open || !enabled || !chip) return frame;
  // (shut, the chip's row, as every world's: the view switch beside it, the
  // site's bar's one thing left while the world has the screen, styles/extras.css)
  return (
    <div className="universe-toprow">
      {frame}
      <ViewSwitch size="hud" />
    </div>
  );
}
