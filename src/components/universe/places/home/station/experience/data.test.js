import { describe, expect, it } from 'vitest';
import { fmtRange, roles } from '../../../../../../data/roles';
import { ROLES, YEAR, foot } from './data';

describe('what the Experience station says of the roles', () => {
  it('is the site’s six roles, the oldest first, each by its record', () => {
    expect(ROLES.map((r) => r.id)).toEqual(roles.map((r) => r.id).reverse());
    for (const r of ROLES) {
      const own = roles.find((q) => q.id === r.id);
      expect([r.org, r.short, r.title, r.shortTitle, r.where, r.field, r.summary]).toEqual([own.company, own.short, own.title, own.shortTitle, own.location, own.sector, own.summary]);
      expect(r.when).toBe(fmtRange(own));
      expect([...r.bullets]).toEqual(own.bullets);
      expect([...r.stack]).toEqual(own.stack);
      expect(YEAR(r)).toBe(own.start.slice(0, 4));
      expect(r.accent).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
  it('gives a role’s result as its foot, or its field where it has none', () => {
    for (const r of ROLES) {
      const own = roles.find((q) => q.id === r.id);
      expect(foot(r)).toBe(own.result ? `${own.result.value} · ${own.result.label}` : own.sector);
    }
  });
});
