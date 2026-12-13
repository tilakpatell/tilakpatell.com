import { useCallback, useEffect, useId, useState, useSyncExternalStore } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { IconBack, IconClassic, IconUniverse } from './icons';
import { useAchievements } from './Achievements';
import { START_KEY, SWITCH_KEY, VIEW_EVENT, classicPathFor, frontOf, homeView, isMapPath, readStart, saveStart, switchFaces, switchSays, universePathFor, viewOf } from '../lib/view';
import { keepScrollNow } from '../lib/viewScroll';
import { WORDS } from '../lib/words';
import { handheld, openBigScreen } from '../lib/handheld';
import { afterWay, crossing, onViewWay, takeWay, viewWay, wayView } from '../lib/viewWay';

// The way between the two views of the site, both ways, from anywhere: the
// universe (the map) and the classic site (the pages). Picking one goes to the
// same place in it (Experience's station, or its page) and keeps the pick, so
// the front door opens there next time. See lib/view.js.
// `view` is where the page is: 'universe', 'classic', or 'world' for a world
// or any other page, which is in neither; `home` is the view its way out
// leads to (the kept pick's, the universe till there is one).
// eslint-disable-next-line react-refresh/only-export-components
export function useView() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { notify } = useAchievements();
  const [start, setStart] = useState(readStart);
  useEffect(() => {
    const onPick = (e) => setStart(e.detail ?? readStart());
    const onStorage = (e) => e.key === START_KEY && setStart(readStart());
    window.addEventListener(VIEW_EVENT, onPick);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(VIEW_EVENT, onPick);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  // (a phone is always on the classic site: its Universe says the universe
  // needs a bigger screen, components/handheld, and the pick stays as it was)
  const phone = handheld();
  const at = viewOf(pathname, start);
  const view = phone && at === 'universe' ? 'classic' : at;
  const home = homeView(start, phone);
  const front = frontOf(view, start, phone); // (where the wordmark goes)
  const switchTo = useCallback(
    (next) => {
      if (phone) {
        if (next === 'universe') openBigScreen();
        else if (classicPathFor(pathname) !== pathname) navigate(classicPathFor(pathname));
        return;
      }
      // (one way at a time: a second press while the veil is on is let go)
      if (viewWay()) return;
      const where = next === 'classic' ? 'home' : 'universe';
      const changed = readStart() !== where;
      saveStart(where);
      const to = next === 'classic' ? classicPathFor(pathname) : universePathFor(pathname);
      // one sentence: a toast is gone in under four seconds
      const say = () => changed && notify(next === 'classic' ? WORDS.classicSite : WORDS.universeSwitch, WORDS.opensHere);
      // across from one view to the other, the way between them plays (lib/viewWay.js, ViewWay.jsx),
      // and the toast waits for the new view: raised at the press, it jumped from the pages' foot to the map's top
      if (to !== pathname && crossing(pathname, to) && takeWay({ view: next, to, from: pathname, now: performance.now() })) {
        afterWay(say);
        return;
      }
      // (no way: less motion; the page's scroll is kept for the way back all the same, lib/viewScroll.js)
      if (to !== pathname && isMapPath(to) && viewOf(pathname) === 'classic') keepScrollNow(pathname);
      if (to !== pathname) navigate(to);
      say();
    },
    [phone, pathname, navigate, notify],
  );
  return { view, home, front, start, switchTo, pathname };
}

const ICONS = { universe: IconUniverse, classic: IconClassic };
// (a phone's Universe opens the card that says where the universe does)
const PHONE_TITLE = { universe: `${WORDS.universeSwitch}: on a laptop, a desktop or an iPad` };

// What it shows is lib/view's switchFaces: in a view, that one pressed. In a
// world neither is, and it must not look as if one were: no thumb and no box
// on either, both flat on the track behind a back arrow that says what the
// two are, the kept pick's leading by weight alone (extras.css).
// `size` 'bar' sits in the nav, where the words go when room is short:
// `labels` 'all', then 'active' (only the view you're in, or the way back
// that leads, is named), then 'none' (icons, named for screen readers).
// 'menu' is the phone menu's full-width version; 'hud' the one on the HUD's
// glass where the nav is put away, beside the Esc Menu chip on the map and in
// the corner of every world (styles/extras.css), its own .dark-scope.
// `arrow`: false where the bar has no room for a world's back arrow (navFit).
//
// Each face you are not on says where it will put you before it is pressed
// (lib/view's switchSays: “Universe · the Experience station”, “Classic · the
// Experience page”), in a caption under it as the pointer or the focus comes
// to it, with the switch's own key (SWITCH_KEY, heard by ViewWay.jsx). In a
// view only: a world's two faces are named as ways back already, and its
// keys are its own. The caption is the face's description for a screen
// reader. A phone's faces say their own (the card, the page); the phone
// menu's row has no caption.
export default function ViewSwitch({ size = 'bar', labels = 'all', className = '', dress, arrow = true }) {
  const { view: at, home, switchTo, pathname } = useView();
  const uid = useId();
  // (on its way to the other view, that one is pressed from the press: the page under it changes a moment later)
  const going = useSyncExternalStore(onViewWay, wayView, () => null);
  const view = going ?? at;
  const phone = handheld();
  const away = view === 'world';
  return (
    <div className={`view-switch switch ${size === 'hud' ? 'dark-scope ' : ''}${className}`} data-size={size} data-dress={dress} data-away={away ? '' : undefined} data-tour="view" role="group" aria-label={away ? 'Back to the site' : 'View the site as'}>
      {away && arrow && <IconBack className="view-switch-back h-4 w-4 flex-none" aria-hidden="true" />}
      {switchFaces(view, home).map(({ id, label, pressed, back, lead, title }) => {
        const Icon = ICONS[id];
        const card = phone && PHONE_TITLE[id];
        const named = labels === 'all' || (labels === 'active' && (pressed || lead));
        // (where this face puts you: the face you are not on, in a view, on a bigger screen, in the bar or on the HUD;
        // a world's two ways back are named as that already)
        const says = !pressed && !away && !phone && size !== 'menu' ? switchSays(id, pathname) : null;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={back ? undefined : pressed}
            aria-label={back && !card ? title : says ? label : undefined}
            aria-describedby={says ? `${uid}${id}` : undefined}
            data-lead={lead ? '' : undefined}
            title={says ? undefined : card || title}
            aria-haspopup={card ? 'dialog' : undefined}
            onClick={() => switchTo(id)}
          >
            {/* (a way back that is named needs no picture: the arrow has said what it is, and the room goes to the two names) */}
            {!(back && named) && <Icon className="h-4 w-4 flex-none" aria-hidden="true" />}
            <span className={named ? 'view-switch-label' : 'sr-only'}>{label}</span>
            {says && (
              <span className="view-switch-where" role="tooltip" id={`${uid}${id}`}>
                {says}
                <kbd className="kbd" data-size="sm" aria-label="key: backslash">{SWITCH_KEY}</kbd>
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
