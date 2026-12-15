// Spin and distance scaling both patch the same instanced rock. Keep the
// earlier shader (including rock shading) and its program cache key.
export function patchBelt(mat, key, patch) {
  const before = mat.onBeforeCompile;
  const previousKey = Object.hasOwn(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey : null;
  mat.onBeforeCompile = (shader, renderer) => {
    before?.call(mat, shader, renderer);
    patch(shader);
  };
  mat.customProgramCacheKey = () => `${previousKey?.call(mat) ?? ''}|${key}`;
  return mat;
}
