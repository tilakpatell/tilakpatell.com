import {volcanoPoint,volcanoCenterline,volcanoSites,vcShore} from './volcano.js'

// Angles and distances refer to the vent's own east/north chart. Approach
// cameras follow the flow as it bends and scale with the particular edifice.
export const ventNotes=[
 'Low flanks built up by long, fluid flows',
 'A steep mound of loose, oxidised cinders',
 'A chain of fountains along an open fracture',
 'A wide basin inside stepped collapse scarps',
 'A high summit, a breached rim and a steep lava river'
]
export const sitesFor=(o,normal)=>volcanoSites(o,normal)
export function ventView(o,vent,mode){
 const {lake,run,width,style,angle,family}=vent
 const km=Math.min(10,.024*o.r)*vent.scale
 let x=0,y=0,heading=angle,h=0,look=0
 if(mode==='flow'){
   y=-[.49,.069,.24,.81,.64][family]
   const sign=[-1,1,1,-1,-1][family]
   x=volcanoCenterline(y,style)+sign*(width*.78)
   const toward=y+width*4.3
   heading+=Math.atan2(volcanoCenterline(toward,style)-x,toward-y)
   h=.0076;look=[.039,.034,-.032,.061,.284][family]
 }else if(mode==='rim'){
   x=family===2?-.28:lake*.58
   let lo=-3*lake-.03,hi=family===2?.021:0
   if(family===2)hi=.016*Math.sin(x*16)+.005*Math.sin(x*39)
   for(let i=0;i<23;i++){
    const t=(lo+hi)*.5
    if(vcShore(x,t,style)>0)lo=t;else hi=t
   }
   y=lo+Math.min(.26*lake,.034/km)
   heading+=family===2?1.29:Math.atan2(-x,-y)+.16
   h=.0053;look=.014
 }else if(mode==='summit'){
   y=-[.62,.125,.39,1.074,.686][family]
   x=family===2?-.18:.31*y
   heading+=Math.atan2(-x,-y)
   h=[.24,.072,.201,.58,.479][family]*km
   look=[-.322,-.402,-.374,-.594,-.395][family]
 }else{
   x=-[.72,.082,.498,.409,.315][family]
   y=-[2.68,.289,.88,1.48,2.33][family]
   heading+=Math.atan2(-x,-y)
   h=[.203,.035,.14,.41,.486][family]*km
   look=[.039,.177,.036,-.06,.193][family]
 }
 return {...volcanoPoint(o,vent,x,y),heading,h,look}
}
