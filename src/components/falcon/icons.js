// The viewer's icons: the site's Remix line set (react-icons, as
// src/components/icons.js), one a meaning. The page is plain DOM, so each
// is drawn once by React into a spare element and handed out as copies of
// that <svg>; no root outlives the drawing.
//   ICONS: the names the page's markup asks for (data-icon) → the icon
//   createDrawer() → { svg(Icon) → a fresh <svg> element,
//     drawIcons(root) → every [data-icon] under root replaced by its icon }
import {createElement} from 'react'
import {flushSync} from 'react-dom'
import {createRoot} from 'react-dom/client'
import {
  RiAddLine, RiCameraLine, RiDoorOpenLine, RiDragMove2Line, RiEyeLine, RiEyeOffLine, RiFocus3Line,
  RiFullscreenExitLine, RiFullscreenLine, RiHand, RiInformationLine, RiMouseLine, RiRestartLine, RiSettings3Line, RiSpaceShipLine,
  RiSubtractLine, RiSunLine, RiVolumeMuteLine,
} from 'react-icons/ri'
import {IconBack, IconClose, IconSound} from '../icons'

export const ICONS={
  Back:IconBack, Exterior:RiSpaceShipLine, Interior:RiDoorOpenLine, SoundOff:RiVolumeMuteLine, SoundOn:IconSound,
  Settings:RiSettings3Line, Fullscreen:RiFullscreenLine, Windowed:RiFullscreenExitLine, Lighting:RiSunLine,
  Hotspots:RiFocus3Line, Capture:RiCameraLine, Plus:RiAddLine, Minus:RiSubtractLine, Reset:RiRestartLine,
  Orbit:RiDragMove2Line, Scroll:RiMouseLine, Pan:RiHand, Info:RiInformationLine, Hide:RiEyeOffLine, Show:RiEyeLine,
  Close:IconClose,
}

// React draws an icon into `host` and says how to let go of it.
function byReact(Icon,host){
  const root=createRoot(host)
  flushSync(()=>root.render(createElement(Icon,{'aria-hidden':'true'})))
  return ()=>root.unmount()
}

export function createDrawer({doc=document,render=byReact}={}){
  const drawn=new Map()
  function svg(Icon){
    if(!drawn.has(Icon)){
      const host=doc.createElement('i')
      const release=render(Icon,host)
      drawn.set(Icon,host.firstElementChild.cloneNode(true))
      release()
    }
    return drawn.get(Icon).cloneNode(true)
  }
  function drawIcons(root=doc){
    for(const el of root.querySelectorAll('[data-icon]'))el.replaceWith(svg(ICONS[el.dataset.icon]))
  }
  return {svg,drawIcons}
}
