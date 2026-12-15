// Elevation 'clouds' draws into half-float targets. A device without them
// keeps the baseline march: the switch is dropped here, before any shader
// text is chosen (air.js imports this module first).
import {elevated,elevations,setElevations} from './elevate.js'
if(elevated('clouds')&&typeof document!=='undefined'){
  let able=false
  try{
    const gl=document.createElement('canvas').getContext('webgl2',{powerPreference:'high-performance'})
    able=!!gl&&!!(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float'))
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  }catch{}
  if(!able)setElevations(elevations().filter(name=>name!=='clouds'))
}
