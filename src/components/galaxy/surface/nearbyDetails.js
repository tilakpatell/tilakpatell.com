// A site's distant models load on approach. Start at most one per frame and
// keep at most two in flight (including shader preparation). A visited place
// keeps its models and collision shapes until its surface is disposed.
export function createNearbyDetails() {
  const waiting = new Set();
  let active = 0;
  return {
    add(spec, load) {
      if (!(spec.loadWithin > 0)) return load();
      waiting.add({ load, spec });
    },
    update(x, z) {
      if (!waiting.size || active >= 2) return;
      let nearest;
      let best = Infinity;
      for (const item of waiting) {
        const { spec } = item;
        const distance = (spec.at[0] - x) ** 2 + (spec.at[1] - z) ** 2;
        if (distance <= spec.loadWithin ** 2 && distance < best) {
          nearest = item;
          best = distance;
        }
      }
      if (!nearest) return;
      waiting.delete(nearest);
      active++;
      const settled = () => { active--; };
      try {
        Promise.resolve(nearest.load()).then(settled, settled);
      } catch (error) {
        settled();
        throw error;
      }
    },
    dispose() {
      waiting.clear();
    },
  };
}
