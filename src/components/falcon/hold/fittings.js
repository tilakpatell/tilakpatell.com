// What the walls, the computer and the berth are fitted with: instrument
// panels, conduit, blowers, cable looms, ribs, cabinets and loose machinery.
// Each is drawn in the space at() is in.
import * as T from 'three'
import {H,tau} from './kit.js'

export function fittings(k,m){
  const {rnd,at,add,box,soft,cyl,ring,wire}=k
  const {shell,skin,black,rubber,steel,aluminium,graphite,bronze,rust,slate,enamel,blue,brass,red,cool,yellow,cherry,led,screen}=m
  // Instrument panels use actual toggles, machined rings and luminous lenses.
  function panel(w,h,kind){
    box(black,0,0,0,w,h,.045)
    box(slate,0,0,.026,w-.019,h-.017,.022)
    for(let i of [-1,1]){
      box(graphite,0,i*(h/2-.009),.04,w-.021,.009,.007)
      for(let j of [-1,1])cyl(steel,i*(w/2-.022),j*(h/2-.024),.04,.007,.008,H)
    }
    if(kind===0){
      box(graphite,0,0,.043,w*.84,h*.85,.017)
      add(screen,new T.PlaneGeometry(w*.777,h*.735),0,0,.054)
      for(let i=0;i<5;i++)box(i===2?cherry:cool,(i-2)*.027,-h*.425,.06,.02,.01,.009)
      return
    }
    const cols=Math.max(3,Math.floor(w/.069)),rows=Math.max(2,Math.floor(h/.073))
    for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
      const x=(i-(cols-1)/2)*(w-.053)/cols,y=(j-(rows-1)/2)*(h-.054)/rows
      const pick=rnd()
      if(pick<.14){
        cyl(steel,x,y,.044,.025,.019,H)
        cyl(pick<.08?rubber:aluminium,x,y,.066,.02,.028,H,0,.018)
        box(black,x,y+.012,.082,.005,.012,.003)
      }else if(pick<.41){
        box(black,x,y,.045,.05,.062,.014)
        box(pick<.18?led():pick<.23?black:steel,x,y,.055,.032,.041,.017,rnd()*.59-.28)
        box(enamel,x,y+.029,.057,.036,.003,.004)
      }else if(pick<.61){
        cyl(aluminium,x,y,.047,.014,.032,H)
        cyl(black,x,y,.063,.009,.022,H)
        cyl(pick<.55?steel:yellow,x,y+.01,.082,.004,.04,H-.66)
      }else{
        const col=led()
        for(let j=0;j<(pick<.8?1:3);j++)box(rnd()<.48?col:graphite,x,y+j*.016-.013,.048,.04,pick<.8?.033:.01,.015)
      }
    }
  }
  // Cable looms, sleeved pipe ends, switches and recessed ventilation units.
  function conduit(x,y,z,w,r,m,horizontal=true){
    const a=horizontal?H:0
    cyl(m,x,y,z,r,w,0,a)
    const n=Math.floor(w/.71)+2
    for(let i=0;i<n;i++){
      const t=-w*.485+i*w*.97/(n-1)
      cyl(i%3?steel:graphite,x+(horizontal?t:0),y+(horizontal?0:t),z,r*1.22,.036,0,a)
      if(r>.049)cyl(bronze,x+(horizontal?t:0),y+(horizontal?0:t),z,r*1.235,.011,0,a)
    }
  }
  function blower(x,y,z,r){
    cyl(graphite,x,y,z,r,.104,H)
    cyl(black,x,y,z+.061,r*.92,.03,H)
    for(let i=0;i<12;i++){
      at(x,y,z+.089,0,()=>box(steel,0,r*.52,0,r*.219,r*.619,.022,0,.45),0,i*tau/12)
    }
    ring(aluminium,x,y,z+.108,r*.906,.012)
    ring(graphite,x,y,z+.131,r*.666,.009)
    cyl(graphite,x,y,z+.139,r*.232,.054,H)
    for(let i=-1;i<=1;i++)box(steel,x+i*r*.33,y,z+.17,.011,r*1.689,.018)
  }
  function loom(x,y,z,count,drop=1){
    for(let i=0;i<count;i++){
      const xx=x+i*.025
      const t=-drop*.6+rnd()*.57
      const xx2=x+(rnd()-.5)*.355
      wire([rubber,rubber,bronze,black,graphite,red,blue,steel][i%8],.007+rnd()*.008,[
        [xx,y,z],[xx,y-.044,z+.109],[xx2,y+t*.5,z+.082+i*.016],
        [xx2+.047,y-drop*.7,z+.056+rnd()*.20],[xx2,y-drop,z+.126],[x+i*.029,y-drop+.073,z]])
      cyl(steel,xx,y,z+.03,.018,.061,H)
    }
  }
  function rib(x,width){
    const w=width||.235
    box(skin,x,1.386,.143,w,2.77,.29)
    box(graphite,x,1.37,.33,w+.065,2.754,.078)
    box(shell,x,1.304,.381,w-.047,2.416,.048)
    for(let i of [-1,1]){
      box(steel,x+i*(w*.5-.03),1.406,.422,.023,2.77,.026)
      for(let j=0;j<8;j++)cyl(steel,x+i*(w*.5-.03),.14+j*.343,.443,.012,.018,H)
    }
    soft(black,x,1.276,.423,w*.657,.488,.025,.012)
    for(let i=0;i<14;i++)box(graphite,x,1.067+i*.032,.445,w*.558,.011,.026,-.27)
    for(let i of [-1,1]){
      cyl(steel,x,1.276+i*.423,.424,.064,.056,H)
      cyl(graphite,x,1.276+i*.423,.458,.043,.026,H)
      cyl(brass,x,1.276+i*.423,.475,.03,.021,H,0,.03,6)
    }
  }
  function cabinet(x,y,z,w,h){
    box(graphite,x,y,z,w,h,.21)
    box(black,x,y,z+.093,w-.056,h-.043,.056)
    for(let i of [-1,1]){
      box(steel,x+i*(w*.5-.034),y,z+.149,.011,h-.082,.089)
      box(graphite,x,y+i*(h*.5-.025),z+.143,w,.019,.07)
    }
    const n=Math.floor((w-.076)/.115)
    for(let j=0;j<n;j++){
      const u=x+j*.115-(n-1)*.0575
      const c=[aluminium,black,skin,graphite,enamel,steel][Math.floor(rnd()*6)]
      const v=z+.138+rnd()*.085
      box(c,u,y,v,.093,h-.108,.136)
      box(black,u,y+.07,v+.071,.065,.124,.016)
      for(let i=0;i<3;i++)box(i>1&&rnd()<.17?led():steel,u,y+.037+i*.026,v+.084,.046,.009,.011)
      cyl(steel,u,y-.058,v+.087,.017,.025,H)
      cyl(black,u,y-.106,v+.087,.017,.025,H)
    }
  }
  function greebles(x,y,z,w){
    for(let j=0;j<22;j++){
      const u=x+(rnd()-.5)*w,v=y+(rnd()-.5)*1.95
      const m=[steel,shell,graphite,black,rust][Math.floor(rnd()*5)]
      if(rnd()<.66){
        box(m,u,v,z,.02+rnd()*.186,.045+rnd()*.205,.045+rnd()*.074)
        cyl(steel,u,v,z+.06,.013,.032,H)
      }else{
        cyl(m,u,v,z,.036+rnd()*.049,.129,H)
        cyl(black,u,v,z+.07,.027,.048,H)
        ring(steel,u,v,z+.092,.016,.005)
      }
    }
  }
  function hardpipe(x,y,w,z,r){
    wire(graphite,r,[[x,y,z],[x-.02,y+.47,z+.061],[x+.176,y+.556,z+.061],[x+w-.124,y+.556,z+.061],[x+w,y+.71,z+.06],[x+w,y+1.091,z]])
    for(let j=0;j<3;j++)cyl(steel,x+w*(j+1)*.246,y+.556,z+.061,r*1.196,.018,0,H)
  }
  return {panel,conduit,blower,loom,rib,cabinet,greebles,hardpipe}
}
