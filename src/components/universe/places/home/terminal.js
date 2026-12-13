// The Terminal’s inside: the server room. Two rows of racks, an aisle
// between, the old terminal typing and the shell’s help on the walls. Its
// words are homeWords.js’s, by slot. Pure: the contract is contract.js’s,
// the tools are homePlan.js’s.

export default Object.freeze({
  id: 'terminal',
  hall: Object.freeze({ kind: 'servers', w: 16, d: 24, h: 6 }),
  things({ H, panel, prop }) {
    // two rows of racks, an aisle between, a blank by each row’s end
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) prop('rack', 'hall', [side * 3.6, H.z1 - 4 - i * 2.4], side < 0 ? Math.PI / 2 : -Math.PI / 2, 2.2, [1.2, 1.7], { free: true, h: 2.2, slot: i === 0 && side < 0 ? 'rack' : null });
    prop('crt', 'hall', ['e', H.z0 + 4], 0, 1.8, [1.8, 1.4], { slot: 'crt', h: 1.4 });
    panel('crt', 'hall', 'w', H.z0 + 4.5, { y: 2.6, w: 5, h: 3.1, style: 'crt' });
    panel('help', 'hall', 'n', -5.6, { y: 3, w: 3.6, h: 2.4, style: 'crt' });
    panel('fetch', 'hall', 'n', 5.6, { y: 3, w: 3.6, h: 2.4, style: 'crt' });
  },
  // its things to do (places/homeDo.js): three breakers on the walls that bring the core up, the site’s
  // shell at the old terminal, and the logs on the walls (the things-to-do lane’s showing; the core’s
  // own lane makes them its own)
  todo({ H, usable, props, onWall, wallOut }) {
    for (const [letter, side, t] of BREAKERS) {
      // (you stand a step to its side, square to the wall: straight in front, your lead’s back hides it)
      const [px, pz] = onWall(H, side, H.z0 + t + ASIDE, wallOut(H));
      const [x, z] = onWall(H, side, H.z0 + t + ASIDE, wallOut(H) + 1.3);
      usable(`breaker-${letter}`, 'hall', [x, z], [px, pz], { verb: 'Throw', sign: `Breaker ${letter.toUpperCase()}` });
    }
    const crt = props.find((p) => p.piece === 'crt');
    if (crt) usable('shell', 'hall', [crt.x + Math.sin(crt.yaw) * 1.8, crt.z + Math.cos(crt.yaw) * 1.8], [crt.x, crt.z], { verb: 'Type', sign: 'The shell', sheet: 'shell' });
    return [
      { id: 'breakers', name: 'Bring the core up', where: 'The server room', blurb: 'Throw the three breakers on its walls', by: 'use', of: BREAKERS.map(([letter]) => `breaker-${letter}`), prize: 2 },
      { id: 'shell', name: 'Ask the shell who built this', where: 'The old terminal', blurb: 'Type about, or anything it knows', by: 'use', of: 'shell-run', via: 'shell' },
      { id: 'logs', name: 'Read the logs', where: 'The server room’s walls', blurb: 'The session, the help and the rack', by: 'read', of: ['crt', 'help', 'rack'], need: 2 },
    ];
  },
});

// the breakers: each its letter, its wall and how far along it from the hall’s north end, metres (clear of
// the racks, so nothing stands between it and whoever looks over your shoulder)
// (and how far along the wall from it you stand: north of it, clear of the hall’s south wall)
export const ASIDE = -0.8;
export const BREAKERS = Object.freeze([
  ['a', 'w', 22.2],
  ['b', 'e', 22.2],
  ['c', 'w', 10],
]);
