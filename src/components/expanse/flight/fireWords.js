import { WEAPONS } from '../../../lib/arms/hand';
import { FOOT_WORDS } from '../../universe/shared/foot';

// F's words on foot, for the weapon in hand (lib/arms/carry.js): the portal gun's own, a blade swung, Artoo's arc
export function fireWords(kind) {
  const w = WEAPONS[kind];
  if (!w || kind === 'portal') return FOOT_WORDS.fire;
  const name = /^[A-Z][a-z]/.test(w.name) ? w.name[0].toLowerCase() + w.name.slice(1) : w.name;
  return w.body ? `Zap with the ${name}` : w.melee ? `Swing the ${name}` : `Fire the ${name}`;
}
