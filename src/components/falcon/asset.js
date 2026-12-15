// TextureLoader and the binary scene readers share the same local root. A path already under it is left as it is,
// so the explorer's loading manager (viewer.js) and a part loaded from another page (the universe's walk aboard,
// universe/aboard/falconBuild.js) both name a file once.
export function asset(url) {
  return url.startsWith('/falcon/') ? url : '/falcon/' + url.replace(/^\//, '')
}
