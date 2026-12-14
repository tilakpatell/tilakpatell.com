// The chips heal with their rock's rest: a chip where ore broke off a rock (draw.js's chip) is the visit's, and
// clears when its rock's rest ends (market/store.js's isEmpty going from true to false, EMPTY_FOR after the
// press that mined it out). A rock pressed and left before it was mined out keeps its chips for the visit,
// as before. Pure: the scene asks it every HEAL_EVERY seconds (cargo/index.js), nothing saved.
//
// createHeal(isEmpty(id) → bool) → { see(ids) → the ids whose rest has ended since they were last seen resting }
// HEAL_EVERY: seconds between looks

export const HEAL_EVERY = 3;

export function createHeal(isEmpty) {
  const resting = new Set(); // (the ids seen resting, still with chips)
  return {
    see(ids) {
      const healed = [];
      const now = new Set(ids);
      for (const id of now) {
        if (isEmpty(id)) resting.add(id);
        else if (resting.has(id)) resting.delete(id), healed.push(id);
      }
      for (const id of resting) if (!now.has(id)) resting.delete(id); // (its chips gone some other way: pushed out by newer ones)
      return healed;
    },
  };
}
