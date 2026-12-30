// Shared React lifecycle, progress, toast, scene-mount, ambient-air and input
// hooks for Middle-earth's 12 town chapters. Keeps every town's exact storage
// keys, seals, dev hooks, audio lifecycle and disposal order without copy-paste.

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAchievements } from '../../Achievements';
import { audioContext } from '../../../lib/audio';
import { use3D } from '../../../lib/gpu';
import { local } from '../../../lib/hooks';
import { sayVoiced, stopVoiced } from '../../../lib/voiced';
import { typing } from '../../games/pad';
import { engine } from '../module';
import { keyDown, keyUp } from './keys';
import { readSide, recordSide } from './side';
import { warmBudget } from './warmBudget';

export function useTownProgress({ doneKey, progress, seals, side: sideCfg = null, atKey = null, foundSeal = null, replaySeals = false }) {
  const three = use3D();
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const sealsRef = useRef(seals);
  sealsRef.current = seals;
  const sideRef = useRef(sideCfg);
  sideRef.current = sideCfg;

  const [done, setDone] = useState(() => {
    const d = local.get(doneKey, []);
    return progress(Array.isArray(d) ? d : []).done;
  });
  const prog = progress(done);
  const [gl, setGl] = useState('loading');
  const { unlock } = useAchievements();

  const before = useRef(done);
  useEffect(() => {
    if (!foundSeal) return;
    unlock(foundSeal);
    if (replaySeals) for (const id of before.current) if (sealsRef.current?.[id]) unlock(sealsRef.current[id]);
  }, [foundSeal, replaySeals, unlock]);

  const complete = useCallback(
    (id) => {
      setDone((d) => {
        if (d.includes(id)) return d;
        const next = progressRef.current([...d, id]).done;
        local.set(doneKey, next);
        return next;
      });
      if (sealsRef.current?.[id]) unlock(sealsRef.current[id]);
    },
    [doneKey, unlock],
  );

  const [side, setSide] = useState(() => {
    if (!sideCfg) return null;
    if (sideCfg.kind === 'flag') {
      const d = local.get(sideCfg.key, []);
      return Array.isArray(d) && d.includes(sideCfg.id);
    }
    return readSide(local.get(sideCfg.key, null));
  });

  const recordGo = useCallback(
    (go) => {
      const cfg = sideRef.current;
      if (!cfg || cfg.kind !== 'score') return;
      setSide((was) => {
        const { won, best } = recordSide(was, go, cfg.low ? { low: true } : undefined);
        local.set(cfg.key, { won, best });
        return { won, best };
      });
      if (go.won && cfg.seal) unlock(cfg.seal);
    },
    [unlock],
  );

  const winSide = useCallback(() => {
    const cfg = sideRef.current;
    if (!cfg || cfg.kind !== 'flag') return;
    setSide(true);
    local.set(cfg.key, [cfg.id]);
    if (cfg.seal) unlock(cfg.seal);
  }, [unlock]);

  const [round, setRound] = useState(0);
  const again = useCallback(() => {
    local.set(doneKey, []);
    if (atKey) local.set(atKey, null);
    setDone([]);
    setRound((r) => r + 1);
  }, [atKey, doneKey]);

  const retry = useCallback(() => setGl('loading'), []);
  const world = three.on && gl !== 'failed' && gl !== 'lost';

  return { three, done, prog, gl, setGl, complete, side, recordGo, winSide, round, again, retry, world };
}

export function useTownToast({ duration = 5500 } = {}) {
  const [toast, setToast] = useState(null);
  const say = useCallback((text, bad = false, who = null, line = text) => {
    setToast({ text, bad, at: Date.now() });
    if (who) sayVoiced(who, line);
  }, []);
  useEffect(() => stopVoiced, []);

  const timers = useRef(new Set());
  const later = useCallback((fn, ms) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  }, []);
  useEffect(() => {
    const all = timers.current;
    return () => {
      all.forEach(clearTimeout);
      all.clear();
    };
  }, []);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), duration);
    return () => clearTimeout(t);
  }, [toast, duration]);

  return { toast, setToast, say, later };
}

export function useTownScene({ canvas, api, sim, setGl, loadScene, devName, complete, onReady, onPrepared, onCleanup }) {
  const loadRef = useRef(loadScene);
  loadRef.current = loadScene;
  const readyRef = useRef(onReady);
  readyRef.current = onReady;
  const preparedRef = useRef(onPrepared);
  preparedRef.current = onPrepared;
  const cleanRef = useRef(onCleanup);
  cleanRef.current = onCleanup;

  useEffect(() => {
    let dead = false;
    let cancelPresentation;
    const fit = () => {
      const c = canvas.current;
      if (!c || !api.current) return;
      const r = c.getBoundingClientRect();
      api.current.resize(Math.round(r.width), Math.round(r.height));
    };
    loadRef
      .current()
      .then((create) => engine().then(() => create))
      .then((create) => {
        if (dead || !canvas.current) return null;
        return create(canvas.current, { onLost: () => !dead && setGl('lost') });
      })
      .then(async (a) => {
        if (!a) return;
        if (dead) {
          a.dispose();
          return;
        }
        api.current = a;
        if (import.meta.env.DEV && devName) window[devName] = { api: a, sim: sim.current, complete };
        readyRef.current?.(a, sim.current);
        fit();
        await a.prepare?.(null, { alive: warmBudget(() => !dead) });
        if (dead) return;
        if (preparedRef.current) cancelPresentation = preparedRef.current(a, () => dead);
        else setGl('on');
      })
      .catch((e) => {
        if (import.meta.env.DEV) console.error(e);
        if (!dead) setGl('failed');
      });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    if (canvas.current) ro?.observe(canvas.current);
    const s = sim.current;
    return () => {
      dead = true;
      cancelPresentation?.();
      ro?.disconnect();
      cleanRef.current?.(s);
      s.air?.stop();
      api.current?.dispose();
      api.current = null;
    };
  }, [canvas, api, sim, setGl, devName, complete]);
}

export function useTownKeys(live, sim, { trackC = false } = {}) {
  useEffect(() => {
    if (!live) return undefined;
    const s = sim.current;
    const down = (e) => {
      if (typing(e.target)) return;
      keyDown(s.keys, e);
      if (trackC && e.code === 'KeyC') s.cKey = true;
    };
    const up = (e) => {
      keyUp(s.keys, e);
      if (trackC && e.code === 'KeyC') s.cKey = false;
    };
    const blur = () => {
      s.keys.clear();
      if (trackC) s.cKey = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      s.keys.clear();
      if (trackC) s.cKey = false;
    };
  }, [live, sim, trackC]);
}

export function useTownAir(live, sim, loadSounds, startAir) {
  const loadRef = useRef(loadSounds);
  loadRef.current = loadSounds;
  const startRef = useRef(startAir);
  startRef.current = startAir;

  useEffect(() => {
    if (!live) return undefined;
    const s = sim.current;
    let stop = false;
    loadRef.current().then((x) => {
      if (stop || !s) return;
      s.air = startRef.current(x, s);
    });
    return () => {
      stop = true;
      s.air?.stop();
      s.air = null;
    };
  }, [live, sim]);
}

export function useTownControls(sim, { onDown, canDrag, yawScale = 0.0065, pitchMin = 0.1, pitchMax = 0.95 } = {}) {
  const drag = useRef(null);
  const onPointer = (e) => {
    const s = sim.current;
    if (e.type === 'pointerdown') {
      audioContext();
      if (onDown?.(e, s)) return;
      if (canDrag ? canDrag(s) : s.mode === 'walk') drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
      return;
    }
    if (e.type === 'pointermove') {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      s.yaw -= (e.clientX - d.x) * yawScale;
      s.pitch = Math.max(pitchMin, Math.min(pitchMax, s.pitch + (e.clientY - d.y) * (e.pointerType === 'mouse' ? 0.004 : 0)));
      d.x = e.clientX;
      d.y = e.clientY;
      s.dragAt = s.t;
      return;
    }
    drag.current = null;
  };
  const onStick = (x, y) => (sim.current.stick = { x, y });
  const hold = (name, v) => ({
    onPointerDown: (e) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      sim.current[name] = v;
      audioContext();
    },
    onPointerUp: () => (sim.current[name] = 0),
    onPointerCancel: () => (sim.current[name] = 0),
    onLostPointerCapture: () => (sim.current[name] = 0),
    onContextMenu: (e) => e.preventDefault(),
  });
  return { drag, onPointer, onStick, hold };
}
