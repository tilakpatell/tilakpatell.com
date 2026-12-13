// Home’s inside: the atrium. The portrait, what I work on now, off the
// clock, Northeastern and the three rows of skills round a hologram over
// the holotable. Its words are homeWords.js’s, by slot. Pure: the contract
// is contract.js’s (what a station may say of itself), the tools are
// homePlan.js’s (panel, prop, onWall).

export default Object.freeze({
  id: 'home',
  hall: Object.freeze({ kind: 'atrium', w: 24, d: 16, h: 9 }),
  things({ H, panel, prop, panels }) {
    panel('portrait', 'hall', 'w', H.z0 + 10.5, { y: 3.4, w: 3.4, h: 4.6, style: 'portrait' });
    prop('shelf', 'hall', ['w', H.z0 + 3.6], 0, 2.4, [2.4, 1.1], { h: 3.3 });
    panel('about', 'hall', 'n', -7.6, { w: 5.2, h: 2.6 });
    panel('clock', 'hall', 'n', 7.6, { w: 5.2, h: 2.6 });
    panel('skill0', 'hall', 'e', H.z0 + 3.5, { w: 3.6, h: 2.8 });
    panel('skill1', 'hall', 'e', H.z0 + 8, { w: 3.6, h: 2.8 });
    panel('skill2', 'hall', 'e', H.z0 + 12.5, { w: 3.6, h: 2.8 });
    panel('study', 'hall', 's', -7.6, { w: 5.2, h: 2.6 });
    panel('focus', 'hall', 's', 7.6, { w: 5.2, h: 2.6 });
    const t = prop('holotable', 'hall', [-4.6, H.z0 + 7.2], 0, 2.4, [2.4, 2.4], { free: true, h: 1.2, slot: 'portrait' });
    panels.push({ id: 'hall-holo', style: 'holo', room: 'hall', x: t.x, y: 2.5, z: t.z, yaw: 0, w: 3.2, h: 1.4, slot: 'holo' });
    prop('sofa', 'hall', [-4.6, H.z0 + 11.4], Math.PI, 3.2, [3.2, 1.6], { free: true, h: 1 });
  },
  // who is in it (places/homeCast.js says the shape): a dozen regulars from several worlds and the
  // universe’s own, placed by the seed, to show the visitors working; Home’s own lane makes them its own
  cast: Object.freeze([
    { who: 'lumen', core: true, line: ['Every crew passes through here sooner or later.', 'The page is straight on, through the far door: it plays on the wall.'] },
    { who: 'han', line: ['Nice bay. I have landed in worse.', 'Walk up to anything on the walls and press E: it tells you more.'] },
    { who: 'gandalf', core: true, line: ['A hall of doors, and every one of them leads to a world.', 'Read the walls. They say what he is working on now.'] },
    { who: 'hermione', line: 'The three panels on the east wall are his skills. I have read them twice.' },
    { who: 'rick', core: true, line: ['Six stations round one sun. Somebody likes things tidy.', 'The screen at the end is a way through. Walk into it.'] },
    { who: 'vex', does: 'work', line: 'I trade in news. Today’s: the Projects station is the one with the workshop.' },
    { who: 'michael', does: 'sit', line: 'This is the best seat in the universe. I checked.' },
    { who: 'brakk', room: 'bay', core: true, line: ['Mind the pad. Your ship comes back up on the lift.', 'Lobby is ahead, then the hall, then the screen.'] },
    { who: 'tikk', does: 'walk', to: ['lobby', 'hall'], core: true, line: 'Can’t stop. The lift needs looking at. It always does.' },
    { who: 'allen', line: 'I came for the view and stayed for the company.' },
    { who: 'finn', room: 'lobby', line: 'The outposts send their regards.' },
    { who: 'astromech', room: 'bay' },
    { who: 'saul', line: 'You want the Contact station: the one with the dish. Tell them I sent you.' },
  ]),
});
