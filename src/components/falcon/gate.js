// The way in. A phone is sent back to the site's larger-screen prompt
// before the viewer, its fonts or any of the ship's files are asked for
// (docs/health/RULES.md, device support); anything bigger starts the viewer.
//   enter({ handheld, away, start, fail }) → 'away' | Promise<'started' | 'failed'>
export const AWAY='/#/universe'
export const FAILED='Could not start the viewer. Reload to try again.'

export function enter({handheld,away,start,fail}){
  if(handheld()){
    away(AWAY)
    return 'away'
  }
  return start().then(()=>'started',error=>{
    fail(FAILED,error)
    return 'failed'
  })
}
