// The camera rail: six views of the hull, six stations inside. An exterior
// view is a camera pose; an interior one names its set and the station in it.
//   entryView(search) → the interior view a link asks for (?inside=hold), or null
export const exterior=[
 {name:'Overview',position:[-13.4,11.9,-13.9],target:[0,-.38,-.76],fov:31.8},
 {name:'Front',position:[0,3.65,-19.5],target:[0,-.52,-.9],fov:32},
 {name:'Starboard',position:[16.4,8.9,-10.2],target:[0,-.32,-.77],fov:33},
 {name:'Rear',position:[4,4.7,17.25],target:[0,.25,1.15],fov:33},
 {name:'Top',position:[0,30,.03],target:[0,0,-1.08],fov:39.5},
 {name:'Underside',position:[0,-30,-2.2],target:[0,0,-1.08],fov:39.5}
]
export const interior=[
 {name:'Cockpit',place:'cockpit',index:0},
 {name:'Pilot seats',place:'cockpit',index:2},
 {name:'Flight controls',place:'cockpit',index:1},
 {name:'Main hold',place:'hold',index:0},
 {name:'Dejarik table',place:'hold',index:1},
 {name:'Corridor',place:'hold',index:2}
]
const ENTRIES={cockpit:0,pilots:1,controls:2,hold:3,dejarik:4,corridor:5}
export function entryView(search=''){
  const params=new URLSearchParams(search)
  const index=ENTRIES[params.get('inside')||params.get('view')]
  return Number.isInteger(index)?index:null
}
// The still that stands for a view while it loads, and on its button.
export const frameOf=(inside,index)=>inside?index+6:index
export const posterOf=(inside,index)=>frameOf(inside,index)===0?'/art/overview.jpg':'/art/view'+frameOf(inside,index)+'.jpg'
