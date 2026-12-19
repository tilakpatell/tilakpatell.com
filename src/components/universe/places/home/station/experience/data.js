// Everything the Experience station says of the roles, by the names his
// runner’s content.js gave them (org, short, title, shortTitle, where, when,
// field, accent, summary, bullets, stack, result), read from the site’s own
// data (src/data/roles.js) and never typed again here, so the hall cannot say
// something the Experience page does not. A role’s colour is the one the Home
// station gives it (../home/data.js). data.test.js holds each to its record.
//
//   ROLES: oldest first (alcove i holds role i, the oldest by the lobby), as his plan has them
//   YEAR(role) → the year it began, a string;  foot(role) → its result’s line, or its field

import { fmtRange, roles } from '../../../../../../data/roles';
import { ROLE_ACCENT } from '../home/data';

const roleOf = (r) =>
  Object.freeze({
    id: r.id,
    org: r.company,
    short: r.short,
    title: r.title,
    shortTitle: r.shortTitle,
    where: r.location,
    when: fmtRange(r),
    start: r.start,
    field: r.sector,
    accent: ROLE_ACCENT[r.id] ?? '#ffa94d',
    summary: r.summary,
    bullets: Object.freeze([...r.bullets]),
    stack: Object.freeze([...r.stack]),
    result: r.result ? Object.freeze([r.result.value, r.result.label]) : null,
  });

/** Oldest first: alcove i holds role i. */
export const ROLES = Object.freeze(roles.map(roleOf).reverse());
export const YEAR = (r) => r.start.slice(0, 4);
export const foot = (r) => (r.result ? `${r.result[0]} · ${r.result[1]}` : r.field);
