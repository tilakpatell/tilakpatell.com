import { earthMap } from '../../lib/three/earthMaps';

// The smaller day and night files are already 4K. The other layers can
// reach 4K even on a renderer that cannot fit the 8K plates.
export function flightMaps({ tier, detail, memory, saveData, phone }, limit, small = false) {
  const large = !small && !phone && !saveData && tier === 'high' && limit >= 4096 && (memory == null || memory > 4);
  const day = large && limit >= 8192;
  const full = day && detail === 'ultra' && (memory == null || memory >= 8);
  const files = (name, big) => big ? [earthMap(name), earthMap(name, true)] : [earthMap(name, true)];
  const sky = ['/textures/universe/sky-sm.webp'];
  if (large) sky.unshift('/textures/universe/sky.webp');
  if (full) sky.unshift('/textures/universe/sky-hq.webp');
  return {
    day: files('day', day),
    night: files('night', full),
    clouds: files('clouds', large),
    water: files('water', large),
    relief: files('relief', large),
    sky,
  };
}

export async function loadFirst(files, load, active) {
  for (const url of files) {
    if (!active()) break;
    try {
      return await load(url);
    } catch {
      // Try a smaller image before leaving the shader's stand-in in place.
    }
  }
  return null;
}
