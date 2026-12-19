// The universe map's 95% clear-picture calm overlay (the game UI's design, §3, §7, §9):
// mounts the calm kit's Calm, News, Prompt and Word over the 3D view with zero framed boxes,
// zero per-frame React commits and a single unified top-centre News queue that pauses in combat.

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Calm, News, Prompt as CalmPrompt, Word, placeOf, queue, shows, step, styleOf, tell } from '../../runtime/hud/calm/index.js';
import { sheetLook } from '../../runtime/hud/menu/look.js';
import { fightState, onFightState } from '../../runtime/hud/fightState.js';
import { shows as fightShows } from '../../runtime/hud/presence.js';
import { FLY_PAST } from './words';
import { earnToNews, handOf, holdNews, promptFromDom, trimNews } from './calmHud';

const NONE_STORE = { subscribe: () => () => {}, get: () => null };

function readGamepadId() {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return '';
  try {
    const pads = navigator.getGamepads();
    for (let i = 0; i < pads.length; i++) if (pads[i]?.connected && pads[i].id) return pads[i].id;
  } catch {
    // ignore restricted contexts
  }
  return '';
}

function dispatchKey(key) {
  if (!key) return;
  const k = key.length === 1 ? key.toLowerCase() : key;
  window.dispatchEvent(new KeyboardEvent('keydown', { key: k }));
  window.dispatchEvent(new KeyboardEvent('keyup', { key: k }));
}

export default function UniverseCalm({
  ship = null,
  skin = null,
  reading = 'play',
  promptRef = null,
  cargoRef = null,
  arrive = null,
  arrival = null,
  earnNotes = NONE_STORE,
  yardNote = null,
  pocket = false,
  pocketName = null,
  touring = null,
  onStopTour = null,
  capital = false,
  touch = false,
  pad = false,
  onJettison = null,
}) {
  const fState = useSyncExternalStore(onFightState, fightState, fightState);
  const earned = useSyncExternalStore(earnNotes.subscribe, earnNotes.get, earnNotes.get);
  const inFight = fState === 'fight' || fState === 'critical' || fState === 'down';
  const inFightRef = useRef(inFight);
  inFightRef.current = inFight;

  const [newsQ, setNewsQ] = useState(() => queue());
  const newsActs = useRef(new Map());
  const [promptSnap, setPromptSnap] = useState(null);

  const gamepadId = pad ? readGamepadId() : '';
  const hand = handOf({ touch, pad, gamepadId });

  const look = useMemo(() => {
    const base = sheetLook({ skin: ship ?? skin, hand });
    if (skin && skin !== ship) {
      const vars = { ...base.vars };
      delete vars['--hm-accent'];
      delete vars['--hm-face'];
      return { ...base, vars };
    }
    return base;
  }, [ship, skin, hand]);

  const pushNews = useCallback((item, actFn = null) => {
    if (!item?.words) return;
    if (actFn) newsActs.current.set(item.key ?? item.words, actFn);
    const now = Date.now();
    setNewsQ((q) => step(tell(q, item, now), now, { fight: inFightRef.current }));
  }, []);

  // Step the unified News queue when combat starts/ends and when the active item expires (zero polling).
  useEffect(() => {
    setNewsQ((q) => step(q, Date.now(), { fight: inFight }));
  }, [inFight]);

  const upUntil = newsQ.up?.until ?? null;
  useEffect(() => {
    if (inFight || upUntil == null) return undefined;
    const delay = Math.max(16, upUntil - Date.now());
    const id = setTimeout(() => {
      setNewsQ((q) => step(q, Date.now(), { fight: inFightRef.current }));
    }, delay);
    return () => clearTimeout(id);
  }, [inFight, upUntil]);

  // 1) Planet arrival (on-foot touchdown title + sub)
  const lastArriveAt = useRef(null);
  useEffect(() => {
    if (!arrive?.title || arrive.at === lastArriveAt.current) return;
    lastArriveAt.current = arrive.at;
    const body = trimNews(arrive.title, arrive.sub);
    if (body) pushNews({ kind: 'arrived', key: 'arrive', words: body.words, ...(body.second ? { second: body.second } : {}) });
  }, [arrive, pushNews]);

  // 2) Station arrival line
  const lastStationAt = useRef(null);
  useEffect(() => {
    if (!arrival?.name || arrival.n === lastStationAt.current) return;
    lastStationAt.current = arrival.n;
    const body = trimNews(arrival.name, arrival.about);
    if (body) pushNews({ kind: 'arrived', key: 'arrive', words: body.words, ...(body.second ? { second: body.second } : {}) });
  }, [arrival, pushNews]);

  // 3) Pocket universe notice
  const lastPocket = useRef(null);
  useEffect(() => {
    if (!pocket || !pocketName || pocketName === lastPocket.current) return;
    lastPocket.current = pocketName;
    const body = trimNews('Pocket universe', pocketName);
    if (body) pushNews({ kind: 'arrived', key: 'pocket', words: body.words, ...(body.second ? { second: body.second } : {}) });
  }, [pocket, pocketName, pushNews]);

  // 4) Earn / level / shipyard notes
  const lastEarnN = useRef(null);
  const saidEarn = yardNote ?? earned;
  useEffect(() => {
    if (!saidEarn?.text || saidEarn.n === lastEarnN.current) return;
    lastEarnN.current = saidEarn.n;
    const item = earnToNews(saidEarn);
    if (item) pushNews(item);
  }, [saidEarn, pushNews]);

  // 5) Fly-past tour leg notice with one-click Esc Stop action
  const lastTourKey = useRef('');
  useEffect(() => {
    if (!touring) {
      lastTourKey.current = '';
      return;
    }
    const tk = `${touring.i}|${touring.n}|${touring.next}`;
    if (tk === lastTourKey.current) return;
    lastTourKey.current = tk;
    const body = trimNews(FLY_PAST.pill(touring.i + 1, touring.n, touring.next));
    if (body) {
      pushNews(
        {
          kind: 'site',
          key: 'tour',
          words: body.words,
          ...(body.second ? { second: body.second } : {}),
          ...(onStopTour ? { act: { cap: 'Esc', verb: 'Stop' } } : {}),
        },
        onStopTour,
      );
    }
  }, [touring, onStopTour, pushNews]);

  // 6) Cargo hold changes observed off the ref-driven gauge (fires only when hold count/level/line changes)
  const holdInit = useRef(false);
  const lastHoldKey = useRef('');
  const jettisonRef = useRef(onJettison);
  jettisonRef.current = onJettison;
  useEffect(() => {
    const el = cargoRef?.current;
    if (!el || typeof MutationObserver !== 'function') return undefined;
    const readHold = () => {
      if (el.hidden) return;
      const count = el.querySelector('.universe-cargo-count')?.textContent?.trim() ?? '';
      const line = el.querySelector('.universe-cargo-line')?.textContent?.trim() ?? '';
      const level = el.dataset.level ?? 'ok';
      const goods = el.hasAttribute('data-goods');
      const key = `${count}|${level}|${line}`;
      if (!key || key === '||') return;
      if (!holdInit.current) {
        holdInit.current = true;
        lastHoldKey.current = key;
        return;
      }
      if (key === lastHoldKey.current) return;
      lastHoldKey.current = key;
      const item = holdNews({ count, line, level, goods });
      if (item) pushNews(item, item.act ? () => jettisonRef.current?.() : null);
    };
    readHold();
    const obs = new MutationObserver(readHold);
    obs.observe(el, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'data-level', 'data-goods'] });
    return () => obs.disconnect();
  }, [cargoRef, pushNews]);

  // 7) Bottom-centre prompt observed off scene.js's prompt ref (fires only on actual prompt changes)
  const lastPromptSig = useRef('');
  const lastNoteText = useRef('');
  useEffect(() => {
    const el = promptRef?.current;
    if (!el || typeof MutationObserver !== 'function') return undefined;
    const readPrompt = () => {
      const on = el.hasAttribute('data-on') && !el.hidden;
      if (!on) {
        if (lastPromptSig.current !== '') {
          lastPromptSig.current = '';
          setPromptSnap(null);
        }
        return;
      }
      const kbd = el.querySelector('kbd');
      const shown = kbd?.textContent?.trim() ?? '';
      const full = el.textContent ?? '';
      const text = shown && full.startsWith(shown) ? full.slice(shown.length).trim() : full.trim();
      const key = el.dataset.key ?? '';
      const plain = el.hasAttribute('data-plain');
      const note = el.hasAttribute('data-note');
      const say = el.hasAttribute('data-say');
      const sig = `${key}|${shown}|${plain}|${note}|${say}|${text}`;
      if (sig === lastPromptSig.current) return;
      lastPromptSig.current = sig;
      if (note) {
        setPromptSnap(null);
        if (text && text !== lastNoteText.current) {
          lastNoteText.current = text;
          const parsed = promptFromDom({ text, note: true, hand });
          if (parsed?.news) pushNews(parsed.news);
        }
        return;
      }
      lastNoteText.current = '';
      setPromptSnap({ text, key, shown, plain, say });
    };
    readPrompt();
    const obs = new MutationObserver(readPrompt);
    obs.observe(el, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['data-on', 'data-key', 'data-plain', 'data-note', 'data-say', 'hidden'] });
    return () => obs.disconnect();
  }, [promptRef, hand, pushNews]);

  const parsedPrompt = useMemo(
    () => (promptSnap ? promptFromDom({ ...promptSnap, hand }) : null),
    [promptSnap, hand],
  );

  // In alert/fight/critical, suppress non-combat jump prompt (presence.js's SHOWS.jump gives way at alert)
  const allowPrompt =
    shows('prompt', reading) &&
    !capital &&
    fState !== 'down' &&
    !(parsedPrompt?.kind === 'prompt' && parsedPrompt.key === 'J' && !fightShows('jump', fState));

  const allowNews = shows('news', reading);

  const onNewsAct = useCallback(() => {
    const up = newsQ.up?.item;
    if (!up) return;
    const fn = newsActs.current.get(up.key ?? up.words);
    fn?.();
  }, [newsQ.up]);

  const onPromptAct = useCallback(() => {
    if (parsedPrompt?.kind === 'prompt' && parsedPrompt.key) dispatchKey(parsedPrompt.key);
  }, [parsedPrompt]);

  if (reading === 'cover' || reading === 'between') return null;

  return (
    <Calm look={look}>
      {allowNews && <News queue={newsQ} hand={hand} cut={look.cut} onAct={onNewsAct} />}
      {allowPrompt && parsedPrompt?.kind === 'prompt' && (
        <CalmPrompt prompt={parsedPrompt.prompt} cut={look.cut} on onAct={onPromptAct} />
      )}
      {allowPrompt && parsedPrompt?.kind === 'plain' && (
        <div className="hc-prompt" data-on style={styleOf(placeOf('prompt'))} role="status" aria-live="polite">
          <Word size="prompt" role={parsedPrompt.say ? 'name' : null} wrap>
            {parsedPrompt.words}
          </Word>
        </div>
      )}
    </Calm>
  );
}
