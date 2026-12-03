import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import Spellbook from './Spellbook';
import { book, foundById, newGrimoire } from '../rules/grimoire';

const view = (found, extra = {}) => {
  const g = { ...newGrimoire(), found, ...extra };
  return { ...g, book: book(g), club: { won: 2, lost: 1 } };
};

describe('the spellbook', () => {
  it('lists the wheel’s nine, then the found spells grouped, the rest with their hints', () => {
    const out = renderToStaticMarkup(<Spellbook view={view(['vinculum', 'murus'])} onClose={() => {}} />);
    expect(out).toContain('2 of 10 found');
    expect(out).toContain('Expelliarmus');
    expect(out).toContain('Found: school spells');
    expect(out).toContain('Found: dark spells');
    expect(out).toContain(foundById('vinculum').does);
    expect(out).toContain(foundById('vinculum').costs);
    expect(out).toContain(foundById('fulgur').hint);
    expect(out).not.toContain(foundById('fulgur').does);
    expect(out.match(/data-missing/g)).toHaveLength(8);
    expect(out.match(/aria-pressed="true"/g)).toHaveLength(2);
  });
  it('opens on the duels and the unlocks, a locked one with how to earn it', () => {
    const duels = renderToStaticMarkup(<Spellbook view={view([])} tab="duels" onClose={() => {}} />);
    expect(duels).toContain('<b>2</b> won');
    const locked = renderToStaticMarkup(<Spellbook view={view([])} tab="unlocks" unlocked={[]} onClose={() => {}} />);
    expect(locked).toContain('Find a dark spell hidden at Hogwarts');
    expect(locked).toContain('Nocturne');
    expect(locked).toContain('Forbidden reading');
    const open = renderToStaticMarkup(<Spellbook view={view(['fulgur'], { light: 'nightshade' })} tab="unlocks" unlocked={['hp-dark']} onClose={() => {}} />);
    expect(open).toContain('On your wand');
  });
});
