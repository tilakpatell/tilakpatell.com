import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { RiDownloadCloud2Line } from 'react-icons/ri';
import { gpu, Hold3D } from '../../lib/gpu';
import { device, storageFree, worldCheck } from '../../lib/device';
import { local, storage } from '../../lib/hooks';
import { byPath } from '../universe/universes';
import { WORLD_MB, flownAt, needsGpu, wayOut, worldAt } from './worlds';
import { FIT_KEY, readTry, starWarsFit } from '../../lib/fit';
import UnfitCard from './UnfitCard';
import { gpuHint, HINT, HINT_KEY, whereOf } from '../../lib/gpuHint';
import { useAchievements } from '../Achievements';
import { openSettings } from '../../lib/palette';
import { IconChip } from '../icons';
import { bytesHere, cardState, packFor, sizeText, usePack } from './usePack';
import { GateBody, InstallCard, InstallPill } from './InstallCard';
import { GateAsk } from './gateAsk';
import './worldgate.css';

// Before a world downloads its 3D on a device that would feel it (a phone
// and a heavy world, a weak device, Data Saver on, too little room left), it
// asks. Until the visitor says, the 3D is held (lib/gpu's Hold3D): the page
// shows its 2D versions and fetches no models or textures, and a card in the
// corner says what loading would cost (InstallCard.jsx): one primary, "Open
// once", and "Always load on this device" as a tick, which remembers it on
// this device. Its × keeps the 2D for this visit, with a small button to
// change your mind. Each world's weight is in worlds.js.
//
// Where the build made the world a pack (scripts/packs.mjs), the card is the
// install's front door (src/runtime/install.js): the pack's true size,
// Install with its bar, then Open, and Open at once when it's on this
// device already. A desktop isn't held: for a heavy world it's offered the
// install in a pill, for next time. Without packs (in development, or no
// Cache API) the card offers the load alone.
//
// A world with no light version shows its loading veil while it is held
// (Hogwarts, the Road). The veil then carries the ask in its own card
// (gateAsk.js, LoadingVeil.jsx), and the gate draws neither its card nor
// its pill: one card, and nothing that says it is fetching.

const ALWAYS = 'tp-worlds'; // 'load': never ask on this device
const choiceKey = (to) => `tp-world:${to}`; // 'load' | 'light', this visit
const offerKey = (to) => `tp-world-offer:${to}`; // 'no': the install pill closed, this visit

// the device with its graphics chip looked at, so a weak chip or software
// WebGL counts before anything starts downloading
const look = () => {
  gpu();
  return device();
};

const WHY = {
  phone: 'It works a phone’s graphics chip hard, and it’s a big download.',
  weak: 'This device may find it slow going, and it’s a big download.',
  software: 'This browser is drawing without the graphics chip, so it would be slow.',
  data: 'Data Saver is on, so it waits for you.',
  storage: 'This device is short on space, so it waits for you.',
};

// (a Star Wars world on a device lib/fit says cannot run it: the card
// instead of the page, so nothing of the world is fetched; ?software=on, or
// the card's Try anyway, kept for the visit, lets it in)
const fitFor = (pathname) => {
  if (!needsGpu(pathname)) return { ok: true, why: null };
  const { search, hash } = typeof window !== 'undefined' ? window.location : { search: '', hash: '' };
  return starWarsFit({ gpu: gpu(), device: look(), tryAnyway: readTry(search, hash, local.get(FIT_KEY) ?? storage.get(FIT_KEY)) });
};

// (lib/gpuHint: a built-in chip drawing on Windows or Linux)
const hintFor = () => {
  const g = gpu();
  return gpuHint({ renderer: g.renderer, software: g.software, phone: device().phone, os: whereOf().os });
};
// (the chip told this visit, for a browser whose storage keeps nothing: told once all the same)
let toldNow = null;

export default function WorldGate({ pathname, children }) {
  const key = worldAt(pathname)?.to ?? pathname;
  return (
    <WorldGateInner key={key} pathname={pathname}>
      {children}
    </WorldGateInner>
  );
}

function WorldGateInner({ pathname, children }) {
  const [fit, setFit] = useState(() => fitFor(pathname));
  // (looked at after the first paint: gpu() makes a throwaway context; the
  // weak card below gives the steps whenever it is shown)
  const [chipHint, setChipHint] = useState(null);
  useEffect(() => setChipHint(hintFor()), []);
  useEffect(() => setFit(fitFor(pathname)), [pathname]);
  // A built-in chip drawing where the visitor flies (a world, or the
  // universe map: flownAt) is said once a chip, the same on all of them, as
  // the site says anything: its one toast, a sentence, with the way to the
  // steps, which Settings keeps (About this device). It was a panel of
  // steps over the middle of the galaxy, and nothing on the map.
  const { notify } = useAchievements();
  const flown = flownAt(pathname);
  useEffect(() => {
    if (!chipHint || !flown || !fit.ok) return;
    if (toldNow === chipHint.chip || local.get(HINT_KEY) === chipHint.chip) return;
    toldNow = chipHint.chip;
    local.set(HINT_KEY, chipHint.chip);
    notify(HINT.title, HINT.text, 'note', null, null, { icon: <IconChip />, ms: HINT.ms, action: { label: HINT.how, run: () => openSettings({ at: 'device' }) } });
  }, [chipHint, flown, fit.ok, notify]);
  // (let in at once: the write is for the rest of the visit, and a blocked
  // storage keeps nothing, which must not keep the card up)
  const tryAnyway = () => {
    storage.set(FIT_KEY, 'on');
    setFit({ ok: true, why: null });
  };
  const world = worldAt(pathname);
  const to = world?.to ?? null;
  const mb = to ? WORLD_MB[to] ?? 1 : 0;
  // (a Rick and Morty planet, /c-137/<moon>, is C-137's world but goes by its own name)
  const moon = byPath(pathname);
  const name = moon?.kind === 'moon' ? moon.place : world?.label;
  // the check: at once from what the browser says (so nothing starts
  // downloading first), then again once it says how much room is left
  const [check, setCheck] = useState(() => (to ? worldCheck(mb, look()) : { ask: false }));
  const [choice, setChoice] = useState(() => (to ? (local.get(ALWAYS) === 'load' ? 'load' : storage.get(choiceKey(to))) : null));

  useEffect(() => {
    if (!to) {
      setCheck({ ask: false });
      return undefined;
    }
    let live = true;
    setCheck(worldCheck(mb, look()));
    setChoice(local.get(ALWAYS) === 'load' ? 'load' : storage.get(choiceKey(to)));
    storageFree().then((free) => {
      if (live) setCheck(worldCheck(mb, look(), free));
    });
    return () => {
      live = false;
    };
  }, [to, mb]);

  const load = useCallback(
    (always = false) => {
      if (!to) return;
      storage.set(choiceKey(to), 'load');
      if (always === true) local.set(ALWAYS, 'load');
      setChoice('load');
    },
    [to],
  );
  const light = () => {
    storage.set(choiceKey(to), 'light');
    setChoice('light');
  };

  const held = Boolean(to) && choice !== 'load' && check.ask;
  const always = local.get(ALWAYS);
  const p = usePack(packFor(to, held, always));
  const state = cardState({ held, pack: p.pack, installed: p.installed, busy: p.busy, error: p.error });
  const [offer, setOffer] = useState(true);
  useEffect(() => setOffer(storage.get(offerKey(to)) !== 'no'), [to]);
  const noOffer = () => {
    storage.set(offerKey(to), 'no');
    setOffer(false);
  };
  // (one size on the page and on the card: the pack's, where the build made one)
  const size = p.pack ? Math.round(bytesHere(p.pack) / 1048576) : mb;
  const hold = useMemo(() => (held ? { held: true, load: () => load(), mb: size, name } : null), [held, load, size, name]);
  // a loading veil up over the held world: it carries the ask (gateAsk.js)
  const [veils, setVeils] = useState(0);
  const up = useCallback((on) => setVeils((n) => Math.max(0, n + (on ? 1 : -1))), []);
  const why = WHY[check.why] ?? WHY.phone;
  const ask = useMemo(() => ({ name, why, state, pack: p.pack, mb, progress: p.progress, error: p.error, onInstall: p.install, onOpen: load }), [name, why, state, p.pack, mb, p.progress, p.error, p.install, load]);
  const gate = useMemo(() => ({ body: held ? <GateBody {...ask} veil /> : null, up }), [held, up, ask]);

  // outside <main>, so it sits over the page's own fixed buttons
  let prompt = null;
  if (held && veils > 0) {
    prompt = null;
  } else if (held && choice === 'light') {
    prompt = (
      <button type="button" className="world-gate-pill" onClick={() => load()}>
        <RiDownloadCloud2Line aria-hidden="true" /> Load 3D · {p.pack ? sizeText(bytesHere(p.pack)) : `${mb} MB`}
      </button>
    );
  } else if (held) {
    prompt = <InstallCard {...ask} onLight={light} />;
  } else if (p.pack && offer && state !== 'open' && always !== 'load') {
    prompt = <InstallPill state={state} pack={p.pack} progress={p.progress} onInstall={p.install} onClose={noOffer} />;
  }

  if (!fit.ok) return <UnfitCard name={name ?? 'This world'} why={fit.why} way={wayOut(pathname)} onTry={tryAnyway} steps={fit.why === 'weak' && chipHint ? whereOf() : null} />;
  return (
    <Hold3D.Provider value={hold}>
      <GateAsk.Provider value={gate}>{children}</GateAsk.Provider>
      {prompt && createPortal(prompt, document.body)}
    </Hold3D.Provider>
  );
}
