import { createPadRest } from './padRest';

// Drive an embedded game's own focused keyboard bindings. Two pad controls
// mapped to the same action keep it held until both controls are released.
export function createStagePad(emit) {
  const ready = createPadRest();
  const held = new Map();
  let owner = null;
  let index;
  function release(cancelled) {
    for (const key of held.keys()) emit(owner, 'keyup', key, false, cancelled, false);
    held.clear();
  }
  const step = (raw, stage, keys, now) => {
    if (stage !== owner || raw?.index !== index || !raw) {
      release(true);
      ready(null, true);
    }
    owner = stage;
    index = raw?.index;
    if (!stage || !keys) return;
    const pad = ready(raw, false);
    if (!pad) return;
    const buttons = { ...pad,
      left: pad.left || pad.lx < -0.45, right: pad.right || pad.lx > 0.45,
      up: pad.up || pad.ly < -0.45, down: pad.down || pad.ly > 0.45,
      lt: pad.lt || pad.ltv >= 0.5, rt: pad.rt || pad.rtv >= 0.5,
    };
    const active = new Set(Object.keys(keys).filter(b => buttons[b]).map(b => keys[b]));
    for (const key of held.keys()) if (!active.has(key)) {
      emit(owner, 'keyup', key, false, false, active.has('Shift'));
      held.delete(key);
    }
    for (const key of active) {
      const first = !held.has(key);
      if (!first && (!key.startsWith('Arrow') || now < held.get(key))) continue;
      emit(owner, 'keydown', key, !first, false, active.has('Shift'));
      held.set(key, now + (first ? 320 : 80));
    }
  };
  step.interrupt = () => {
    if (!held.size) return;
    release(true);
    ready(null, true);
  };
  return step;
}
