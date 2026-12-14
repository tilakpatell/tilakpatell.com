// TextureLoader and the binary scene readers share the same local root.
export function asset(url) {
  return '/falcon/' + url.replace(/^\//, '')
}
