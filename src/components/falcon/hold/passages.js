// The two round passages off the hold: the long one forward to the cockpit
// and the stub aft. The ribs, lights and padded sections each follow an
// independent arc so the rounded corners meet at the outside of the turn.
import * as T from 'three'
import {H,tau,PI} from './kit.js'

export function buildPassages(k,m,floorGloss){
  const {at,add,box,soft,cyl,ring,halo,illuminate}=k
  const {shell,skin,black,rubber,steel,aluminium,graphite,bronze,putty,tan,slate,brass,white,cherry,ice}=m
  function tunnel(short){
    const origin=1.005,R=1.22
    // Cut a circular aperture through the bulkhead.
    const surround=new T.Shape()
    surround.moveTo(-1.7,-1.75);surround.lineTo(1.7,-1.75);surround.lineTo(1.7,1.88);surround.lineTo(-1.7,1.88)
    const hole=new T.Path();hole.absarc(0,0,R,0,tau,true);surround.holes.push(hole)
    add(shell,new T.ShapeGeometry(surround,50),0,origin,.025)
    for(let i=0;i<5;i++)ring([graphite,aluminium,rubber,steel,black][i],0,origin,.03+i*.008,1.215+i*.062,i===2?.063:.025)
    for(let i=0;i<58;i++){
      const a=tau*i/58
      at(0,origin,.115,0,()=>{
        box(i%3?steel:bronze,0,1.35,0,.019,.13,.036)
        cyl(steel,0,1.443,.01,.019,.032,H)
      },0,a)
    }
    const axis=6.7, depth=short?1.48:7.4
    function bend(t,cb){at(-axis*(1-Math.cos(t/axis)),0,-axis*Math.sin(t/axis),t/axis,cb)}
    const tube=new T.TorusGeometry(axis,1.3,48,60,depth/axis)
    const darkLining=black.clone();darkLining.side=T.BackSide
    add(darkLining,tube,-axis,origin,0,-H)
    for(let j=0;j<depth-.1;j+=1.48){
      bend(j,()=>{
        ring(rubber,0,origin,0,1.159,.071)
        for(let k of [-1,1]) {
          ring(steel,0,origin,.126*k,1.152,.021)
          ring(graphite,0,origin,.151*k,1.137,.025)
        }
        for(let i=-8;i<=8;i++)at(0,origin,0,0,()=>{
          soft(putty,0,1.125,0,.279,.11,.271,.033)
          if(i%4===0)box(graphite,0,1.09,.135,.08,.06,.015)
        },0,i*.257)
      })
      bend(j+.74,()=>{
        for(let i=-4;i<=4;i++){
          const a=i*.512, span=1.48*(1-1.18*Math.sin(a)/axis)
          at(0,origin,0,0,()=>{
            soft(tan,0,1.241,0,.619,.158,span-.13,.048)
            if(Math.abs(i)===2){
              for(let k=-2;k<=2;k++){
                const z=k*(span-.46)/5
                cyl(graphite,0,1.147,z,.071,.04)
                ring(aluminium,0,1.141,z,.072,.004,H)
                for(let i of [-1,1])box(steel,i*.029,1.116,z,.008,.039,.009)
                ring(white,0,1.122,z,.048,.009,H)
                halo(white,0,1.049,z,.31,.31,.235)
                cyl(brass,0,1.11,z,.027,.061,0,0,.038,16)
                cyl(steel,0,1.073,z,.019,.024,0,0,.019,15)
              }
            }
          },0,a)
        }
      })
    }
    for(let j=.13;j<depth;j+=.26)bend(j,()=>{
      // Taper the plates to the bend, avoiding overlapping faces.
      const tile=new T.BoxGeometry(1.65,.07,.26,8,1,2)
      const p=tile.attributes.position
      for(let i=0;i<p.count;i++)p.setZ(i,p.getZ(i)*(1+p.getX(i)/axis)*.999)
      add(floorGloss,tile,0,.025,0)
      for(const sign of [-1,1]){
        box(graphite,sign*.718,.056,0,.142,.022,.31)
        for(let i=0;i<5;i++)box(white,sign*.718,.069,(i-2)*.052*(1+sign*.718/axis),.113,.006,.017)
      }
    })
    bend(depth-.02,()=>{
      for(let i of [-1,1]){
        box(black,i*.847,origin,.081,.073,1.491,.142)
        for(let j=0;j<5;j++)cyl(steel,i*.749,.449+j*.302,.185,.017,.031,H)
      }
      box(black,0,origin,.157,.034,1.945,.05)
      cyl(skin,0,origin,0,1.32,.16,H)
      ring(steel,0,origin,.12,1.10,.031)
      for(let i=-2;i<=2;i++)soft(putty,i*.36,origin,.135,.352,2*Math.sqrt(1.06-i*i*.135),.083,.035)
      for(let i of [-1,1]){
        box(graphite,i*.17,1.235,.178,.252,.221,.033)
        box(slate,i*.17,1.235,.19,.235,.19,.032)
        for(let j=0;j<4;j++){
          cyl(steel,i*.196,.793+j*.032,.189,.012,.019,H)
          box(aluminium,i*.128,.793+j*.032,.185,.071,.011,.008)
        }
        for(let j=0;j<4;j++)box(j!==1?ice:cherry,i*.17+j*.031-.043,1.235,.218,.016,.054,.019)
      }
    })
    box(graphite,0,.024,.089,1.48,.082,.33)
    for(let i=0;i<9;i++)box(white,(i-4)*.148,.036,.256,.137,.039,.012)
    illuminate(0,1.56,-.87,0xffc271,5.922,3.9)
    if(!short)bend(4.3,()=>illuminate(0,1.6,0,0xffb865,7.51,4.4))
  }
  at(.38,0,-3.75,0,()=>tunnel(false))
  at(-1.58,0,3.75,PI,()=>tunnel(true))
}
