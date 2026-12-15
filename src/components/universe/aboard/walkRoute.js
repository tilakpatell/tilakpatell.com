// The dock's calls, sent to the walk aboard the Falcon while you are aboard (./falconWalk.js) and to the station's dock
// (places/dockScene.js) otherwise: scene.js keeps one `dock` and its many paths (the walk's keys, the look, the
// thumbs, the prompt, the arrive card) serve both. Pure.
//
//   routeDock(dock, aboard) → an object that reads every member from `aboard` while aboard.hides() and aboard has
//     it, and from `dock` otherwise; a function read is bound to the one it came from

export function routeDock(dock, aboard) {
  return new Proxy(
    {},
    {
      get(_, key) {
        const from = aboard?.hides?.() && key in aboard ? aboard : dock;
        const v = from[key];
        return typeof v === 'function' ? v.bind(from) : v;
      },
      has: (_, key) => key in dock || key in aboard,
    },
  );
}
