// Which of three words the flight's prompt line says, when more than one is up (scene.js's placePrompt): a
// note the scene said a moment ago (state.note: the respawn's word where the hold went among them) first, then
// your cargo pod within reach (E, a pad's X or a tap takes it aboard: signatures/pod.js), then a world you could
// fly down into (“Fly down into the air to enter …”). The note is said a while and then gone, so the pod's
// prompt comes after it; and by the pod, taking the hold back comes before flying down, which would leave it.
// The note's place is placePrompt's own branch order (it is asked before the rest); promptOrder says it too, so
// the order reads in one place, but in the scene it settles only the pod against the landable line. Pure.
//
// promptOrder({ note, pod, landable }) → 'note' | 'pod' | 'landable' | null (each a boolean: whether it's up)

export function promptOrder({ note = false, pod = false, landable = false } = {}) {
  if (note) return 'note';
  if (pod) return 'pod';
  if (landable) return 'landable';
  return null;
}
