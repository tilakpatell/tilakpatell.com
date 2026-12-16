// The way to a ship's engines' bank (./engineBank.js) for code that a scene on either renderer loads. The bank
// teaches the classic renderer's materials; a module that a node world reaches must not load it (runtime/shading.test.js),
// so it asks here. The bank says it is there when its own module is loaded, which the classic scenes do
// (universe/engines.js, and whoever draws a banked hull without it). Where no bank is loaded, a caller keeps what
// it drew before: lib/three/imperial.js its shell, lib/three/capitalPaint.js its projected glow.
//
// setBanks({ make, find }) : the bank's own module, as it loads
// makeBank(root, { kind, nozzles, level, colour }) → the bank, or null where none is loaded or the model has no nozzle
// findBank(object) → the bank of a model, or null
// banksLoaded() → whether a bank can be made here

let banks = null;

export function setBanks(next) {
  banks = next;
}
export const banksLoaded = () => Boolean(banks);
export const makeBank = (root, options) => banks?.make(root, options) ?? null;
export const findBank = (object) => banks?.find(object) ?? null;
