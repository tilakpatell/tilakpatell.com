import { lazy, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { QuestList, Toast } from '../../../runtime/hud';
import { byId } from '../universes';
import { HOME_WORDS } from '../words';
import { homeDoneSound, homeUseSound } from '../sounds';
import { homeDo } from './homeDo';
import { chipSays } from './todoChip';
import { nextFocus } from './listKeys';
import './home.css';

// Things to do, walking a home station (places/homeDo.js counts them): the
// chip that says how many are done, the list (the HUD kit's QuestList, a
// tick by each one done and how far along the rest are), a toast and three
// notes as one is done, the prize handed to the wallet once, and the sheet of a thing played
// or operated (HomeUse.jsx). L, the chip, or E at the board in the lobby
// opens the list (a controller's B anywhere, or X at the board; a tap on the chip);
// Esc, L or B again, or its Close shuts it.
//
// What happened comes from the scene through the page: an exhibit's card
// opened (`card`: read), E at a use spot (`used`: what the station's own
// scene said of it). Anything else that reports (a sheet, a station's
// scene, the visitors) does so to the store itself, and this hears it.
//
//   <HomeDo station={{ id, colour }} card used todo hands quiet onHold onEarn />
//     card: { id, slot } | null, the exhibit's card open; used: { id, spot, did, at } | null, the last
//     E at a use spot (at: when, so the same spot twice is two); todo: { id, at } | null, the last
//     controller's B (footInput.js's FOOT_PRESSES), the list opened or shut; quiet: nothing shown but a sheet (a
//     card open, the walk to the screen); onHold(held): the walk held while a sheet is up;
//     onEarn(n): the wallet's homeDone, n times
// What a station's scene may say of E at its spot (home/<id>Scene.js's use(spot, me)):
//   false           nothing was done (the prompt should not have offered it)
//   nothing         the spot's own id is counted as used, and its sheet opened if it names one
//   { did?, say?, sheet? }   did: the id counted instead (false: none); say: a line toasted; sheet: a
//     sheet opened instead of the spot's

const HomeUse = lazy(() => import('./HomeUse.jsx'));

export default function HomeDo({ station, card = null, used = null, todo = null, hands = 'keys', quiet = false, onHold, onEarn }) {
  const id = station.id;
  const doing = homeDo.at(id);
  useSyncExternalStore(homeDo.on, homeDo.state, homeDo.state);
  const [open, setOpen] = useState(false);
  const [sheet, setSheet] = useState(null);
  const [toast, setToast] = useState(null);
  // (the chip says its count a while as you come in and as a row is done, then rests as its key: todoChip.js, J15)
  const [said, setSaid] = useState(() => ({ since: Date.now(), doneAt: null }));
  const [focused, setFocused] = useState(false);
  const [, tick] = useState(0);
  const root = useRef(null);
  const name = byId(id)?.label ?? '';
  const earn = useRef(onEarn);
  useEffect(() => {
    earn.current = onEarn;
  });
  // (what is done and not yet paid, now and as each is done: paid once, homeDo.js's settle)
  useEffect(() => {
    const settle = () => {
      const n = homeDo.settle(id);
      if (n) earn.current?.(n);
    };
    settle();
    return homeDo.on((e) => {
      if (e.station !== id || !e.done?.length) return;
      setToast({ key: `${e.by}:${e.id}`, text: e.whole ? HOME_WORDS.doneAll(name) : HOME_WORDS.done(e.done[0].name) });
      setSaid((x) => ({ ...x, doneAt: Date.now() }));
      homeDoneSound();
      settle();
    });
  }, [id, name]);
  // an exhibit's card opened: read
  useEffect(() => {
    if (card?.id === id && card.slot) homeDo.at(id).happen({ by: 'read', id: card.slot });
  }, [card, id]);
  // E at a use spot: what the station's scene said of it
  useEffect(() => {
    if (!used?.spot || used.id !== id) return;
    const { spot, did } = used;
    if (did === false) return;
    if (spot.use === 'board') return setOpen(true);
    if (!spot.sheet && !did?.sheet) homeUseSound();
    if (did?.say) setToast({ key: `say:${used.at}`, text: did.say });
    const what = did?.did === undefined ? spot.use : did.did;
    if (what) homeDo.at(id).happen({ by: 'use', id: what });
    const next = did?.sheet ?? spot.sheet;
    if (next) setSheet({ id, sheet: next });
  }, [used, id]);
  const closeSheet = useCallback(() => setSheet(null), []);
  // a controller's B: the list, open and shut, as L is (not under a sheet or a card)
  const listed = useRef(todo);
  useEffect(() => {
    if (todo === listed.current) return;
    listed.current = todo;
    if (todo?.id === id && !quiet && !sheet) setOpen((o) => !o);
  }, [todo, id, quiet, sheet]);
  // the walk held under a sheet; L for the list (not while something else has the keys)
  const held = Boolean(sheet);
  useEffect(() => {
    onHold?.(held);
    return () => onHold?.(false);
  }, [held, onHold]);
  useEffect(() => {
    if (quiet || held) return undefined;
    const onKey = (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^(input|textarea|select)$/i.test(e.target?.tagName ?? '')) return;
      if (e.key === 'l' || e.key === 'L') setOpen((o) => !o);
      else if (e.key === 'Escape' && open) (e.stopPropagation(), setOpen(false));
      else if (e.key === 'Tab' && open) {
        // (Tab goes round the list's own controls while it is open: listKeys.js, J12)
        const list = root.current?.querySelector('.home-do-list');
        const to = list && nextFocus([...list.querySelectorAll('button, a[href], [tabindex]:not([tabindex="-1"])')], document.activeElement, e.shiftKey);
        if (to) (e.preventDefault(), e.stopPropagation(), to.focus({ preventScroll: true }));
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [quiet, held, open]);
  useEffect(() => {
    const left = chipSays.until({ now: Date.now(), ...said });
    if (left == null) return undefined;
    const t = setTimeout(() => tick((n) => n + 1), left + 30);
    return () => clearTimeout(t);
  }, [said]);
  if (!doing.rows.length) return null;
  const count = doing.count();
  const list = doing.list();
  const says = chipSays({ now: Date.now(), ...said, open, focused });
  return (
    <div ref={root} className="home-do" style={{ '--look': station.colour }} data-all={count.done === count.all || undefined}>
      {!quiet && !held && (
        <button type="button" className="home-do-chip" data-says={says} aria-label={`${HOME_WORDS.todo} ${HOME_WORDS.todoCount(count.done, count.all)}`} aria-expanded={open} aria-keyshortcuts="L" onClick={() => setOpen((o) => !o)} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
          {says === 'count' && (
            <>
              <span className="home-do-chip-label">{HOME_WORDS.todo}</span>
              <span className="home-do-chip-count">{HOME_WORDS.todoCount(count.done, count.all)}</span>
            </>
          )}
          <kbd className="hud-cap map-key home-do-chip-key" aria-hidden="true">
            L
          </kbd>
        </button>
      )}
      {open && !quiet && !held && <QuestList className="home-do-list" title={HOME_WORDS.todo} label={HOME_WORDS.todoAt(name)} sub={name} quests={list.quests} next={list.next} onClose={() => setOpen(false)} />}
      {!held && <Toast toast={toast} className="home-do-toast" />}
      {sheet && (
        <Suspense fallback={null}>
          <HomeUse use={sheet} hands={hands} onClose={closeSheet} />
        </Suspense>
      )}
    </div>
  );
}
