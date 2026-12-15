import {Matrix3,Matrix4,Euler} from 'three'
import {createQuake,geologyAt,sampleQuake,supportsPlates} from './geology.js'
export function seismology(app){
 const {state:s}=app
 const panel=document.createElement('section')
 panel.id='tremor';panel.hidden=true
 panel.innerHTML='<strong></strong><canvas width="336" height="50" aria-hidden="true"></canvas><small></small><button title="End simulation">×</button>'
 document.querySelector('#hud').append(panel)
 let event,world,seconds=0,count=0,wait=0,timer=-1
 function cancel(){s.quakeActive=false;event=null;panel.hidden=true;wait=0}
 panel.querySelector('button').onclick=cancel
 app.quake=(manual=true)=>{
   if(event&&manual){cancel();return}
   if(s.jump||s.map||!supportsPlates(s.o)||s.h>1||!s.last||s.last.obj!==s.o){
    app.notify('Descend below 1 km on a solid world to simulate an earthquake');return
   }
   world=s.o
   event=createQuake(world,s.last.eye,++count)
   s.quakeActive=!!event
   timer=-1;seconds=0;panel.hidden=!event
 }
 const ax=new Matrix3(),mx=new Matrix4(),angle=new Euler()
 const canvas=panel.querySelector('canvas'),ctx=canvas.getContext('2d')
 return v=>{
  const close=!s.map&&supportsPlates(v.obj)&&s.h<1
  if(!close||s.jump||event&&v.obj!==world){cancel();return}
  v.geology=geologyAt(v.obj,v.eye)
  if(!s.panel&&!s.reduced&&s.rate&&s.h<.01&&!event){
   wait+=v.dt*v.geology.activity
   if(wait>98)app.quake(false)
  }
  if(!event)return
  if(!s.panel)seconds+=v.dt
  const wave=sampleQuake(event,seconds)
  if(wave.done){cancel();return}
  v.seismic=wave
  if(!s.reduced){
   const f=Math.exp(-s.h*36)
   angle.set(f*wave.pitch,f*wave.yaw,f*wave.roll)
   // Shake only the optical frame. Pilot controls and relative velocity stay stable.
   v.view.multiply(ax.setFromMatrix4(mx.makeRotationFromEuler(angle)))
  }
  if(seconds-timer<.045)return
  timer=seconds
  panel.querySelector('strong').textContent='Simulated M'+event.magnitude.toFixed(1)+'  ·  '+wave.phase
  panel.querySelector('small').textContent=event.type+'   ·   P '+event.p.toFixed(1)+' s   ·   S '+event.s.toFixed(1)+' s'
  ctx.clearRect(0,0,336,50);ctx.beginPath()
  for(let i=0;i<336;i++){
   const q=sampleQuake(event,seconds+(i-335)*.014)
   ctx.lineTo(i,25-2400*(q.pitch+q.yaw*.47))
  }
  ctx.strokeStyle='#f2c18e';ctx.lineWidth=2;ctx.stroke()
 }
}
