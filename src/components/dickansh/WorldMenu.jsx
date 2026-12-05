import { Link } from 'react-router-dom';
import { PauseMenu } from '../../runtime/hud';
import ModelCredits from '../ModelCredits';
import { ACHIEVEMENTS } from './achievements';
import { KEY_ROWS, MENU_TABS } from './ways';

// The world's menu, behind Esc: the HUD kit's pause menu, as the universe
// wears it (the chip in the corner while it's shut, the tabs over one panel
// open), in this world's red and gold (./dickansh.css, by its dress). Its
// tabs: the places (the island's every stop, and the way back to the
// gateway), the achievements, the keys, and the ways out to the rest of the
// site. Everything in it is handed in: the page keeps the state.
//
//   <WorldMenu open tab onTab onOpen onClose enabled mode focus exhibits places tribute earned tally label onPlace />
//   onPlace(to): 'island', 'gate', 'party' (Dickansh's 16th at Granby Ct), 'doc', 'friends', a terrace's name or an exhibit's index

export default function WorldMenu({ open, tab, onTab, onOpen, onClose, enabled = true, mode, focus, exhibits, places, tribute = false, earned, tally, label, onPlace }) {
  const there = mode === 'universe';
  const stop = (to, name, sub) => (
    <li key={String(to)}>
      <button type="button" className="dk-menu-stop" aria-current={focus === to || (to === 'island' && focus === -1) ? 'true' : undefined} disabled={!there} onClick={() => onPlace(to)}>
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
          {!there && <p className="dk-menu-note">Through the portal first: the island is on the other side.</p>}
          <ul className="dk-menu-list">
            {stop('island', 'The whole island', 'Circle it from above')}
            {stop('doc', 'The list', 'As written. Its lines lead to their exhibits')}
            {Object.entries(places).map(([id, p]) => stop(id, p.name, id === 'talkies' ? 'Walk in, take a seat, put a video on' : id === 'net' ? 'One computer, ₹20 an hour' : 'Under the island’s rim'))}
            {tribute && stop('friends', 'Why you’re here', 'The wall over the island')}
          </ul>
          <button type="button" className="dk-menu-way" disabled={!there} onClick={() => onPlace('gate')}>
            Back to the gateway
          </button>
          <button type="button" className="dk-menu-way" onClick={() => onPlace('party')}>
            The party at Granby Ct
          </button>
        </section>
        <section aria-labelledby="dk-menu-exhibits">
          <h3 id="dk-menu-exhibits" className="dk-menu-h">
            The exhibits
          </h3>
          <ul className="dk-menu-list">{exhibits.map((ex, i) => stop(i, ex.title, `${label(i)} · ${ex.wing}`))}</ul>
        </section>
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
  return (
    <PauseMenu
      open={open}
      tab={tab}
      tabs={MENU_TABS}
      onTab={onTab}
      onOpen={onOpen}
      onClose={onClose}
      enabled={enabled}
      chip={enabled}
      dress="dk"
      className="dk-menu"
      resume="Back to the museum"
      head={
        <div className="dk-menu-head">
          <p className="dk-eyebrow">Dickansh &amp; Deekbeggers Universe</p>
          <p className="dk-menu-stat">
            <b>{tally.got}</b>/{tally.of} achievements
          </p>
        </div>
      }
      foot={<span className="dk-menu-foot">1–4 change tab · Esc back to the museum</span>}
    >
      {body[tab] ?? body.places}
    </PauseMenu>
  );
}
