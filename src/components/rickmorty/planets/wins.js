// What a big planet tells the adventure (../adventure/useAdventure.js): a
// quest done there, or its mission won, is a win by this name, kept with the
// story's wins (story.js's `wins`) so a step or an encore can ask for it.
// Pure, tested.
export const planetWin = (planet, what) => `planet:${planet}:${what}`;
