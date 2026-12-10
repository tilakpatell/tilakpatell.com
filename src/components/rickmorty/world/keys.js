// C-137's keyboard (./RmWorld.jsx's): what each key does on foot, in the
// cruiser, in a duel and in Total Rickall, and the emote wheel's mouse.
// rmKeys(ctx) gives the listeners; RmWorld adds them while the world's live.
// Moved out of RmWorld.jsx unchanged.
import { audioContext } from '../../../lib/audio';
import { typing } from '../../games/pad';
import { keyDown, keyUp } from '../../middleearth/towns/keys';
import { VIEW_CODE } from '../../../lib/viewMode';
import { isGunKey } from './portalGun';

// the emote wheel: how far the mouse goes from the view's middle to point at one (px)
const WHEEL_R = 110;

export function rmKeys({ s, wardrobeRef, hasHangar, setWardrobe, wheel, strike, planet, fns, toggleLock, listRef, playPowerRef, fightRef, closeList, setList, setTownMap, cardRef, menuRef, canvas }) {
  const down = (e) => {
    if (typing(e.target) || wardrobeRef.current) return; // (the wardrobe's open over him: he stands still)
    const onButton = e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement;
    // C: the wardrobe, on foot, where the page has no Hangar (where it has, C is
    // the Hangar's, on the crew: HangarPanel.jsx hears it)
    if (e.code === 'KeyC' && !hasHangar && !s.flying && !e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat) {
      e.preventDefault();
      s.keys.clear();
      setWardrobe(true);
      return;
    }
    // B, held: the emote wheel (let go over one to strike it; a tap, the last again)
    if (e.code === 'KeyB' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      if (!e.repeat && !s.flying && !s.rickall) wheel.current.down(s.t);
      return;
    }
    // (the wheel open: 1 to 5 strike one, Esc puts it away)
    if (wheel.current.open && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const i = /^Digit[1-5]$/.test(e.code) ? Number(e.code.slice(5)) - 1 : -1;
      if (i >= 0) {
        e.preventDefault();
        strike(wheel.current.choose(i));
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        wheel.current.cancel();
        return;
      }
    }
    // P: the portal gun's dial, from anywhere in C-137 (not on a planet; openDial says when else not)
    if (!planet && isGunKey(e)) {
      e.preventDefault();
      fns.current.gun();
      return;
    }
    // V: out of his eyes, or from the cruiser's seat, and back
    if (e.code === VIEW_CODE && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      if (!e.repeat) fns.current.view();
      return;
    }
    // Tab, in a fight: the lock-on (./rmLockOn.js), as the Lock button
    if ((s.duel || s.rickall) && e.key === 'Tab' && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      if (!e.repeat) toggleLock();
      return;
    }
    // a duel (Evil Rick's lair): F fires
    if (s.duel && !s.rickall && e.code === 'KeyF' && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      if (!e.repeat) fns.current.fire();
      return;
    }
    // Total Rickall: F shoots; Esc stops it (once the list's shut)
    if (s.rickall && !e.metaKey && !e.ctrlKey && !e.altKey) {
      if (e.code === 'KeyF') {
        e.preventDefault();
        if (!e.repeat) fns.current.shoot();
        return;
      }
      if (e.key === 'Escape' && !listRef.current) {
        e.preventDefault();
        fns.current.stop();
        return;
      }
    }
    // in the cruiser: F fires (held, it keeps firing), R and Shift+R go along
    // the lines, 1 2 3 pick one, G and X are its powers (./streetFight.js)
    if (s.flying && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const line = /^Digit[1-3]$/.test(e.code) ? Number(e.code.slice(5)) - 1 : -1;
      const power = e.code === 'KeyG' ? 'primary' : e.code === 'KeyX' ? 'ultimate' : null;
      if (power) {
        e.preventDefault();
        if (!e.repeat) playPowerRef.current(power);
        return;
      }
      if (e.code === 'KeyF' || e.code === 'KeyR' || line >= 0) {
        e.preventDefault();
        if (e.code === 'KeyF') s.firing = true;
        else if (!e.repeat && e.code === 'KeyR') fightRef.current?.cycle(e.shiftKey ? -1 : 1);
        else if (!e.repeat) fightRef.current?.pick(line);
        return;
      }
    }
    // Q, on foot: the next thing in reach, when there's more than one (rules.js's nextTarget)
    if (e.code === 'KeyQ' && !s.flying && !s.rickall && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      if (!e.repeat) fns.current.cycle();
      return;
    }
    const m = keyDown(s.keys, e);
    if (m) {
      // (Space is the cruiser's climb and Shift its way down; walking, Morty's jump and run)
      if (m !== 'run' && !(m === 'space' && onButton)) e.preventDefault();
      if (m === 'space' && !onButton && !s.flying && !e.repeat) {
        s.jump = true;
        s.press.press();
      }
      audioContext();
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    if (e.key === 'e' || e.key === 'E' || (e.key === 'Enter' && !onButton)) {
      e.preventDefault();
      fns.current.act();
    } else if (e.key === 'm' || e.key === 'M') {
      if (listRef.current) closeList();
      else setList(true);
    } else if ((e.key === 'n' || e.key === 'N') && !listRef.current && !planet) {
      s.keys.clear();
      setTownMap(true);
    } else if (e.key === 'Escape') {
      if (listRef.current) closeList();
      else if (cardRef.current == null && !wardrobeRef.current) menuRef.current?.(e);
    }
  };
  const up = (e) => {
    if (e.code === 'KeyB') strike(wheel.current.up(s.t));
    keyUp(s.keys, e);
    if (e.code === 'KeyF') s.firing = false;
  };
  const blur = () => {
    s.keys.clear();
    s.firing = false;
    wheel.current.cancel();
  };
  // the mouse, while the wheel's open: which one it's over (from the middle of the view)
  const aim = (e) => {
    if (!wheel.current.open) return;
    const r = canvas.current?.getBoundingClientRect();
    if (r) wheel.current.aim((e.clientX - (r.left + r.width / 2)) / WHEEL_R, (e.clientY - (r.top + r.height / 2)) / WHEEL_R);
  };
  return { down, up, blur, aim };
}
