// Controller bindings for the surface, separated from its scene so button
// edges, held actions and a disconnected controller behave the same way.
import { edges } from '../../games/pad';

export function surfacePad(now, before) {
  const p = now ?? {};
  const e = edges(now, before);
  return {
    x: p.lx ?? 0, y: p.ly ? -p.ly : 0, lookX: p.rx ?? 0, lookY: p.ry ?? 0,
    run: Boolean(p.l3), crouch: Boolean(p.r3), jumpHeld: Boolean(p.a), fire: Boolean(p.rt), block: Boolean(p.lt), powerHeld: Boolean(p.rb), emoteHeld: Boolean(p.down),
    jump: Boolean(e.a), act: Boolean(e.x), dodge: Boolean(e.b), swap: Boolean(e.y),
    throw: Boolean(e.lb), power: Boolean(e.rb), second: Boolean(e.right), view: Boolean(e.up), lock: Boolean(e.left),
    fireDown: Boolean(e.rt), fireUp: Boolean(before?.rt && !p.rt), blockDown: Boolean(e.lt),
    emoteDown: Boolean(e.down), emoteUp: Boolean(before?.down && !p.down),
  };
}
