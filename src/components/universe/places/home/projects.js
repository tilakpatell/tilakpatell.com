// Projects’ inside: the workshop. The Game Boy emulator’s console in the
// middle, its words on its plinth’s face, a case a project and the bench.
// Its words are homeWords.js’s, by slot. Pure: the contract is
// contract.js’s, the tools are homePlan.js’s.

export default Object.freeze({
  id: 'projects',
  hall: Object.freeze({ kind: 'workshop', w: 24, d: 20, h: 9 }),
  things({ H, panel, prop, panels, onWall, YAW, propOut }) {
    const c = prop('handheld', 'hall', [0, H.z0 + 9], 0, 2.6, [2.2, 2.2], { free: true, h: 2.6, slot: 'console' });
    panels.push({ id: 'hall-console-plaque', style: 'plaque', room: 'hall', x: c.x, y: 0.75, z: c.z + 1.25, yaw: 0, w: 2.6, h: 1.1, slot: 'console' });
    const cases = [['w', H.z0 + 5], ['w', H.z0 + 12.5], ['e', H.z0 + 5]];
    cases.forEach(([side, z], i) => {
      prop('case', 'hall', [side, z], 0, 1.7, [1.3, 1.1], { slot: `project${i}`, h: 1.8 });
      panel(`project${i}`, 'hall', side, z, { y: 3.7, w: 3.8, h: 2.1, read: false });
      const [x] = onWall(H, side, z, propOut(H) + 0.55);
      panels.push({ id: `hall-project${i}-badge`, style: 'badge', room: 'hall', x, y: 1.45, z, yaw: YAW[side], w: 0.7, h: 0.7, slot: `project${i}` });
    });
    prop('bench', 'hall', ['e', H.z0 + 13], 0, 2.6, [2.6, 1.2], { slot: 'bench', h: 1.2 });
  },
});
