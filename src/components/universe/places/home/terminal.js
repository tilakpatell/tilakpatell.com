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
});
