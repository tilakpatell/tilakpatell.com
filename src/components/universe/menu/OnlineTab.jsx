import { useId, useState } from 'react';
import { Identity, Pilots } from '../online/Online';
import { partySays } from '../online/partySays';
import { NAME_MAX } from '../online/names';
import { openParty } from '../../../lib/palette';
import { WORDS } from '../../../lib/words';

// The flight menu's Online tab, in the air and on the ground alike
// (FlightMenu.jsx, GroundMenu.jsx): multiplayer in one place, a tab away
// from anywhere you fly or walk. Offline it is the way in: your callsign and
// Go online, with what going online gets you beside it. Online it is who's
// there: how many pilots and how many of them here, the list itself (the
// corner card's own rows, Online.jsx's Pilots: where each one is, Go and Fly
// to, allies, a party's invites, Block), your callsign and Rename, your party
// in a line with the ways into its dialog (the Party and what there is to
// play), live pointers, your key in this browser and Go offline. Everything
// is useOnline()'s (`online`), so the tab and the corner are one state.
//
// The party's dialog is a modal of its own: the menu shuts for it (`onLeave`),
// as it does once a row's Go or Fly to has set you off.
//
//   <OnlineTab online ship afoot onLeave />
//   online: useOnline()'s, or null where a page has none; ship: yours, for a row's Fly to;
//   afoot: on a world's ground, where the others walk beside you; onLeave(): shut the menu

const STATUS = { connecting: 'Connecting…', failed: 'Couldn’t connect' };

export default function OnlineTab({ online = null, ship = null, afoot = false, onLeave }) {
  if (!online) return <p className="fm-text fm-muted">Multiplayer isn’t on this page.</p>;
  return online.on ? <Live online={online} ship={ship} afoot={afoot} onLeave={onLeave} /> : <Join online={online} afoot={afoot} />;
}

// The way in: a callsign and one button
function Join({ online, afoot }) {
  const [name, setName] = useState(() => online.suggest?.() ?? '');
  const id = useId();
  const submit = (e) => {
    e.preventDefault();
    online.goOnline(name);
  };
  return (
    <div className="fm-online" data-off="">
      <form className="fm-set fm-online-join" aria-label="Go online" onSubmit={submit}>
        <h3 className="fm-h">Multiplayer</h3>
        <p className="fm-title">{afoot ? 'Walk with whoever else is here' : 'Fly with whoever else is here'}</p>
        <p className="fm-text">
          {afoot
            ? 'Go online and everyone else on this world right now is down here with you, callsign over them. Out on the map they fly their own ships, and on a page they’re a live pointer.'
            : 'Go online and everyone else on the site right now shows up: in their own ship out here, callsign over it, and as a live pointer on any page you’re both on.'}
        </p>
        <label className="fm-field" htmlFor={id}>
          <span className="fm-muted">Your callsign</span>
          <input id={id} className="fm-input" value={name} maxLength={NAME_MAX * 2} autoComplete="nickname" spellCheck={false} onChange={(e) => setName(e.target.value)} />
        </label>
        <button type="submit" className="fm-btn fm-primary">
          Go online
        </button>
        <p className="fm-fine">
          Everything goes through public Nostr relays (free servers run by others), so it works from any network and other pilots never see your IP address. Your callsign and a key for this browser
          are kept here, so allies know you next time. Nothing is stored anywhere else.
        </p>
      </form>
      <section className="fm-set" aria-label="Once you’re online">
        <h3 className="fm-h">Once you’re online</h3>
        <ul className="fm-online-gets">
          <li>
            <b>Who’s online</b>
            <span>Everyone on the site right now, where each of them is, and a button to go there too.</span>
          </li>
          <li>
            <b>Allies and a party</b>
            <span>Ask a pilot to be allies, or gather a party by invite, with a chat only it can read.</span>
          </li>
          <li>
            <b>Things to play</b>
            <span>Open the party’s Play tab for a scavenger hunt or tag. In the same place as another pilot? Challenge them to noughts and crosses.</span>
          </li>
        </ul>
      </section>
    </div>
  );
}

// Who's there, and what's yours: the list on the wide side, you beside it
function Live({ online, ship, afoot, onLeave }) {
  const { room } = online;
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(online.name ?? '');
  const id = useId();
  const peers = room.peers.filter((p) => !p.blocked);
  const count = peers.length + 1; // (as the corner counts them: you too)
  const here = peers.filter((p) => p.where === online.where).length;
  const { says, waits } = partySays(online);
  const rename = (e) => {
    e.preventDefault();
    setName(online.rename(name));
    setRenaming(false);
  };
  // (the party's dialog is its own modal, with its own Esc: the menu shuts for it)
  const party = (tab) => () => {
    onLeave?.();
    openParty(tab ? { tab } : undefined);
  };
  return (
    <div className="fm-online">
      <div className="fm-online-side">
        <section className="fm-set" aria-label="You">
          <h3 className="fm-h">Multiplayer</h3>
          {room.status === 'online' ? (
            // (one block: the number over its words on a wide menu, beside them where the columns stack)
            <div className="fm-online-count">
              <p className="fm-big">{count}</p>
              <p className="fm-sub fm-online-status">
                <span className="universe-online-dot" data-status="online" aria-hidden="true" />
                {count === 1 ? 'pilot online: just you so far' : `pilots online${here ? ` · ${here} ${afoot ? 'down here with you' : 'here with you'}` : ''}`}
              </p>
            </div>
          ) : (
            <p className="fm-title fm-online-status" role="status">
              <span className="universe-online-dot" data-status={room.status} aria-hidden="true" />
              {STATUS[room.status] ?? STATUS.connecting}
            </p>
          )}
          {renaming ? (
            <form className="fm-online-rename" onSubmit={rename}>
              <label className="sr-only" htmlFor={id}>
                Your callsign
              </label>
              <input id={id} className="fm-input" value={name} maxLength={NAME_MAX * 2} autoFocus spellCheck={false} onChange={(e) => setName(e.target.value)} />
              <button type="submit" className="fm-btn fm-primary">
                Save
              </button>
            </form>
          ) : (
            <p className="fm-online-me">
              <span>
                You’re <b>{online.name}</b>
                {room.self?.level ? ` · Lv ${room.self.level}` : ''}
              </span>
              <button type="button" className="fm-chip" onClick={() => setRenaming(true)}>
                Rename
              </button>
            </p>
          )}
        </section>
        <section className="fm-set" aria-label={WORDS.party}>
          <h3 className="fm-h">{WORDS.party}</h3>
          <p className="fm-text">
            {says}
            {waits && <span className="fm-online-waits"> · {waits}</span>}
          </p>
          <div className="fm-world-acts">
            <button type="button" className="fm-btn" aria-haspopup="dialog" onClick={party()}>
              {WORDS.party}
            </button>
            <button type="button" className="fm-btn" aria-haspopup="dialog" onClick={party('play')}>
              {WORDS.play}
            </button>
            <button type="button" className="fm-btn" aria-haspopup="dialog" onClick={party('quick')}>
              {WORDS.quickChat}
            </button>
          </div>
        </section>
        <section className="fm-set" aria-label="This browser">
          <h3 className="fm-h">This browser</h3>
          <label className="fm-toggle">
            <span>Live pointers on pages, yours and theirs</span>
            <input type="checkbox" role="switch" checked={Boolean(online.pointers)} onChange={(e) => online.showPointers(e.target.checked)} />
          </label>
          {online.guestTab ? <p className="fm-fine">You’re online in another tab: this one flies as a guest.</p> : <Identity online={online} />}
          <button type="button" className="fm-btn" onClick={online.goOffline}>
            Go offline
          </button>
        </section>
      </div>
      <section className="fm-set fm-online-list" aria-label="Who’s online">
        <h3 className="fm-h">Who’s online</h3>
        {room.status === 'failed' ? (
          <>
            <p className="fm-text">Couldn’t reach the other pilots.</p>
            <button type="button" className="fm-btn" onClick={online.retry}>
              Try again
            </button>
          </>
        ) : room.status === 'connecting' ? (
          <p className="fm-text fm-muted">Looking for other pilots…</p>
        ) : (
          <Pilots online={online} ship={ship} onGo={onLeave} />
        )}
        {!afoot && !ship && room.status === 'online' && <p className="fm-fine">Pick a ship to fly with them; till then you’re watching.</p>}
      </section>
    </div>
  );
}
