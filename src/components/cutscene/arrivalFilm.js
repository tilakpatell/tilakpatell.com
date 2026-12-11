import { SCENE } from '../../lib/cutscene/clock';
import { FIRST_MS } from './overlay';

export function arrivalFilm(to, dress, outcome = 'smooth') {
  if (to !== '/hogwarts' || dress?.kind !== 'falcon' || dress.build) return null;
  if (outcome !== 'smooth' && outcome !== 'crash') return null;
  const stock = (part) => !part || part === 'stock';
  if (!stock(dress.paint) || !Object.values(dress.loadout ?? {}).every(stock)) return null;
  if (Object.values(dress.tiers ?? {}).some((tier) => tier > 1)) return null;
  return `/films/arrivals/${outcome}.mp4`;
}

export const canPlayArrival = () => Boolean(globalThis.document?.createElement('video').canPlayType('video/mp4; codecs="avc1.64001f"'));

// The browser decodes the ship and destination together, on its video plane.
// Leave the final frame on screen while Hogwarts draws, with the same upper
// bound as the worker's hold. An unreadable or stalled file releases the world.
export function playArrivalFilm({ video, url, setView, onDissolve, onDone, onFallback }) {
  let ready = false;
  let ended = false;
  let stopped = false;
  let dissolving = false;
  let hidden = false;
  let watchdog;
  let hold;
  let fade;
  const view = { shown: false, skip: false, dissolving: false };
  const show = () => setView({ ...view });
  function finish() {
    if (stopped || dissolving) return false;
    dissolving = true;
    clearTimeout(hold);
    clearTimeout(watchdog);
    view.skip = false;
    view.dissolving = true;
    show();
    onDissolve();
    fade = setTimeout(onDone, SCENE.dissolve);
    return true;
  }
  function failed() {
    if (stopped || dissolving) return;
    end();
    onFallback();
  }
  function watch() {
    clearTimeout(watchdog);
    if (!hidden && !ended) watchdog = setTimeout(failed, FIRST_MS);
  }
  function play() {
    if (stopped || hidden || ended) return;
    watch();
    video.play().catch((err) => {
      if (stopped || hidden || err?.name === 'AbortError') return;
      // Autoplay with sound may be blocked after a delayed or pad-driven entry.
      if (!video.muted && err?.name === 'NotAllowedError') {
        video.muted = true;
        play();
      } else failed();
    });
  }
  function end() {
    if (stopped) return;
    stopped = true;
    clearTimeout(watchdog);
    clearTimeout(hold);
    clearTimeout(fade);
    video.onplaying = video.ontimeupdate = video.onended = video.onerror = null;
    video.pause();
    video.removeAttribute('src');
    video.load();
  }
  video.onplaying = () => {
    view.shown = true;
    view.skip = ready;
    show();
    watch();
  };
  video.ontimeupdate = watch;
  video.onended = () => {
    ended = true;
    clearTimeout(watchdog);
    if (ready) finish();
    else hold = setTimeout(finish, Math.max(0, SCENE.most - video.currentTime * 1000));
  };
  video.onerror = failed;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = url;
  play();
  const skip = () => ready && finish();
  return {
    end, failed, skip,
    key: (key) => key === 'Enter' && skip(),
    pad: (button) => button === 'a' && skip(),
    ready() {
      if (ready || stopped || dissolving) return;
      ready = true;
      if (ended) finish();
      else { view.skip = true; show(); }
    },
    hide() { hidden = true; clearTimeout(watchdog); video.pause(); },
    show() { hidden = false; play(); },
  };
}
