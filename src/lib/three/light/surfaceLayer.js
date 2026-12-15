// Compose the hull paint and the deck’s two reflection passes in order.
// Each of these changes colour only. An opaque mesh that was safe to
// draw in the depth prepass before the layer stays safe afterwards.
import { Material } from 'three';

export function surfaceLayer(material, tag, apply) {
  const before = material.onBeforeCompile;
  if (before === Material.prototype.onBeforeCompile) material.userData.maskSafe = true;
  const key = material.customProgramCacheKey;
  // Three’s default key stringifies the current hook. Capture that text
  // before wrapping it, but keep custom keys live for changes in lighting.
  const custom = key && key !== Material.prototype.customProgramCacheKey;
  const original = custom ? null : String(before ?? '');
  material.onBeforeCompile = function (shader, renderer) {
    before?.call(this ?? material, shader, renderer);
    apply(shader);
  };
  material.customProgramCacheKey = function () {
    return (custom ? key.call(this ?? material) : original) + '|' + tag;
  };
  material.needsUpdate = true;
}
