// Total Rickall, C-137's game in the living room (./RmWorld.jsx's): the
// rules (./interiors/rickall.js) and Morty's bolts (./rmShots.js) loaded as
// it starts, E for a memory, F or a click to shoot, and how it ends; and the
// lock-on (./rmLockOn.js) shared with a duel. Moved out of RmWorld.jsx unchanged.
import { useCallback, useRef, useState } from 'react';
import { audioContext } from '../../../lib/audio';
import { coneFor } from '../../../lib/combat/aim';
import { behindYaw, newMorty } from './rules';
import { PITCH } from './sim';
import { sound } from './sound';

const NO_HATCH = 'The egg won’t hatch. Give it a moment, then try again.';

export function useRickall({ sim, api, say, complete, unlock, earn, touchRef, looker }) {
  // The egg picked up: the rules fetched (the first time), the room chosen
  // and everyone in it loaded, Morty kept in the living room meanwhile; one
  // whose model won't load is left out and the room chosen again without
  // them, and Morty is never in it (he's the one looking). Then the crosshair,
  // E for a memory of whoever's in it, F or a click to shoot them, till it
  // ends (a card) or he stops (Esc, or the button).
  const rkRules = useRef(null);
  // Morty's shots as bolts (./rmShots.js), loaded with Total Rickall's rules or a duel's start: { mod, shots, area }
  const shots = useRef(null);
  // the lock-on (./rmLockOn.js): the Lock button and Tab; shown on the button
  const lockOn = useRef(null);
  const [locked, setLocked] = useState(false);
  const toggleLock = useCallback(() => {
    lockOn.current?.toggle();
    audioContext();
  }, []);
  const loadShots = useCallback(async () => {
    if (!shots.current) {
      const mod = await import('./rmShots');
      shots.current ??= { mod, shots: mod.createShots(), area: null };
    }
    return shots.current;
  }, []);
  const [game, setGame] = useState(null); // what the HUD shows of it: { phase, left, secs, aim, told, end }
  const gameKey = useRef('');
  const recall = useRef(null); // the memory card, moved over whoever it's about each frame
  const stopRickall = useCallback(() => {
    const s = sim.current;
    if (!s.rickall) return;
    s.rickall = null;
    s.m = { ...s.m, mode: null };
    s.pitch = PITCH;
    s.keys.clear();
    gameKey.current = '';
    setGame(null);
  }, [sim]);
  const startRickall = useCallback(
    async (seed = Math.floor(Math.random() * 1e9) + 1) => {
      const s = sim.current;
      const w = api.current;
      if (!w || s.area !== 'house' || s.rickall?.phase === 'hatching') return false;
      const run = { phase: 'hatching', seed, game: null, aim: null, hide: [], told: null, end: null, crowd: [], crowdN: -1 };
      s.rickall = run;
      s.m = { ...s.m, mode: 'rickall' };
      s.keys.clear();
      sound('splat');
      try {
        rkRules.current ??= await import('./interiors/rickall');
        await loadShots();
        const { newRickall } = rkRules.current;
        let absent = ['morty'];
        let g = null;
        for (let i = 0; i < 8 && !g; i++) {
          const next = newRickall(seed, { absent });
          const ids = next.people.map((p) => p.id);
          const ok = (await w.act('house', 'rickall', ids)) ?? [];
          if (s.rickall !== run || api.current !== w) return false; // (stopped, or the world gone, meanwhile)
          const missing = ids.filter((id) => !ok.includes(id));
          if (missing.length) absent = [...absent, ...missing];
          else g = next;
        }
        if (!g?.people.some((p) => p.parasite)) throw new Error('nobody to play with');
        run.game = g;
        run.phase = 'on';
        // Morty back at the egg, turned to the room, the camera behind him:
        // nobody's put where he's standing, and the crowd's in front of him
        const at = rkRules.current.MORTY_AT;
        s.m = newMorty(at, 'rickall');
        s.yaw = behindYaw(at.face);
        s.pitch = PITCH;
        s.dragAt = -1e9;
        sound('portalHop');
        return true;
      } catch (err) {
        if (import.meta.env.DEV) console.warn('C-137: Total Rickall', err);
        if (s.rickall === run) {
          stopRickall();
          say({ kind: 'note', bad: true, text: NO_HATCH });
        }
        return false;
      }
    },
    [sim, api, say, stopRickall, loadShots],
  );
  // how it ended: a card, and if it's won, the thing to do done
  const endRickall = useCallback(
    (run) => {
      run.phase = 'over';
      run.told = null;
      run.end = rkRules.current.ending(run.game);
      if (run.end.kind === 'won') {
        complete('rickall');
        unlock('rickall');
      } else sound(run.end.kind === 'out' ? 'powerDown' : 'ouch');
    },
    [complete, unlock],
  );
  // F, or a click: a bolt at whoever's in the sights, or down the line to
  // whatever it meets (./rmShots.js); what it does is landRickall's, when it gets there
  const shootRickall = useCallback(() => {
    const s = sim.current;
    const run = s.rickall;
    if (run?.phase !== 'on' || !shots.current) return;
    audioContext();
    sound('zap');
    // (Morty's arm comes up with the shot, his feet left as they are)
    s.acted = true;
    api.current?.play('shoot', { layer: 'upper' });
    const R = rkRules.current;
    // (a tap on touch snaps onto someone just off the line: aim.js's cone for the input)
    const cone = coneFor({ coarse: touchRef.current, mode: looker.current?.mode });
    shots.current.shots.rickall({ m: s.m, sight: R.sight(s.m, s.yaw, s.pitch), aim: run.aim, game: run.game, solids: shots.current.mod.roomSolids('house'), cone, bodies: shots.current.mod.rickallBodies(run.game, run.hide) });
  }, [sim, api, touchRef, looker]);
  // a bolt of his has hit someone in the crowd
  const landRickall = useCallback(
    (id) => {
      const run = sim.current.rickall;
      if (run?.phase !== 'on') return;
      const p = run.game.people.find((o) => o.id === id);
      const hit = p ? rkRules.current.shoot(run.game, p.id) : null;
      if (!hit) return;
      api.current?.fx('shot', { x: p.x, y: p.h * 0.6, z: p.z, parasite: p.parasite });
      if (run.told?.id === p.id) run.told = null;
      if (hit === 'parasite') {
        sound('splat');
        earn('parasite');
      } else endRickall(run);
    },
    [sim, api, endRickall, earn],
  );
  // E: what Morty remembers of whoever's in the sights, the next memory of them each time
  const tellRickall = useCallback(() => {
    const run = sim.current.rickall;
    if (run?.phase !== 'on' || !run.aim) return;
    sim.current.acted = true;
    const r = rkRules.current.tell(run.game, run.aim);
    if (!r) return;
    const p = run.game.people.find((o) => o.id === run.aim);
    run.told = { id: p.id, name: p.name, text: r.memory.text, n: (run.told?.n ?? 0) + 1, at: performance.now() };
    sound('seed');
  }, [sim]);
  return { rkRules, shots, lockOn, locked, setLocked, toggleLock, loadShots, game, setGame, gameKey, recall, stopRickall, startRickall, shootRickall, landRickall, tellRickall, endRickall };
}
