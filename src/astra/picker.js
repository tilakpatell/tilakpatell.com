import {Vector3} from 'three'
import {stars,LY,PC,AU,sun} from './catalog.js'
import {fieldPick} from './fieldstars.js'

// Use the same parsec-space Float32 coordinates as the star point buffer.
// Only a handful of points near the cursor need a magnitude calculation.
export function createPicker(app){
  const {state:s,canvas}=app
  let positions=new Float32Array(0)
  const direction=new Vector3(),source=new Vector3(),localRay=new Vector3()
  const tip=document.createElement('div'),title=document.createElement('strong'),detail=document.createElement('span')
  tip.style.cssText='position:fixed;z-index:50;pointer-events:none;padding:8px 12px;border-radius:10px;background:#0a0e16ef;border:1px solid #ffffff24;color:#f4f5f8;font:12px Manrope,Arial,sans-serif;box-shadow:0 4px 22px #0006;white-space:nowrap'
  detail.style.cssText='margin-left:9px;color:#e9c28d;font-variant-numeric:tabular-nums'
  tip.append(title,detail)
  tip.hidden=true
  document.body.append(tip)
  let active=null,watch=0
  function clear(){
    if(!active)return
    active=null
    tip.hidden=true
    cancelAnimationFrame(watch)
    if(canvas.style.cursor==='pointer')canvas.style.cursor=''
  }
  canvas.addEventListener('pointerleave',clear)
  canvas.addEventListener('pointerdown',clear)
  window.addEventListener('blur',clear)

  // Trace just the candidate ray. Reject the foreground body, atmosphere,
  // Saturn's ring plane and the bright stellar disk before testing stars.
  function sky(v,x,y){
    if(!v||s.hidden||s.panel||s.map||s.jump||!s.labels||v.obj!==s.o||v.obj.gal||v.obj.qso)return false
    if(x<0||x>=v.w||y<0||y>=v.h||document.elementFromPoint(x,y)!==canvas)return false
    const o=v.obj,eye=v.eye
    direction.set((2*x/v.w-1-v.shift)*v.scale.x,(1-2*y/v.h)*v.scale.y,1).normalize().applyMatrix3(v.view)
    localRay.copy(direction).applyMatrix3(v.local)
    const r2=eye.lengthSq(),t=-eye.dot(localRay)
    if(r2<2400*2400){
      const top=1+(o.air||0)
      if(o.air&&r2<top*top){
        if(v.day>.1||t>-.03)return false
      }else if(t>0&&r2-t*t<=top*top)return false
      if((o.i===6||o.rings)&&Math.abs(localRay.y)>1e-7){
        const k=-eye.y/localRay.y
        const r=Math.hypot(eye.x+k*localRay.x,eye.z+k*localRay.z)
        if(k>0&&r>1.11&&r<2.345)return false
      }
    }
    if(o.star){
      if(v.cameraSystem)source.copy(v.cameraSystem).negate().applyMatrix3(v.local)
      else source.copy(v.light).multiplyScalar((o.axis||1)*AU).applyMatrix3(v.local).addScaledVector(eye,-o.r)
      const size=Math.min(.3,o.star.r/source.length())
      if(localRay.distanceTo(source.normalize())<Math.max(.001,size)*1.12)return false
    }else if(o!==sun&&v.pos.length()<.02*LY){
      const size=Math.min(.23,sun.r/v.pos.length())
      if(direction.distanceTo(source.copy(v.pos).normalize().negate())<Math.max(.001,size)*1.12)return false
    }
    return true
  }
  // Companion directions are system-local in distance but equatorial in
  // orientation. Test the closest disk first, with a five-pixel target
  // for point sources. Resolved bodies can obscure more distant stars.
  function companion(v,x,y,one){
    let result=null,best=Infinity,nearest=Infinity
    const f=.5*v.h/v.scale.y
    for(const p of v.companionPoints||[]){
      if(p.strength<.007&&!v.siblings?.includes(p))continue
      const chord=direction.distanceToSquared(p.direction)
      if(chord>2)continue
      const radius2=2*(1-Math.sqrt(Math.max(0,1-p.size*p.size)))
      const inside=chord<=radius2
      const score=inside?0:chord*f*f
      if(score>25||score>best||score===best&&p.range>=nearest)continue
      nearest=p.range;best=score
      result={o:p.body,index:'body/'+p.body.id,x,y,target:v.obj,range:p.range}
    }
    return result&&one!==-1&&result.index!==one?null:result
  }
  function hit(x,y,one=-1){
    const v=s.last
    if(!sky(v,x,y))return null
    const planet=companion(v,x,y,one)
    if(planet)return planet
    const field=typeof one==='string'&&one.startsWith('s1:')
    if((one===-1||field)&&v.skyField?.uResidents?.x>0){
      const match=fieldPick(v,direction,field?one:undefined)
      if(match)return {...match,x,y,target:v.obj}
    }
    if(typeof one==='string')return null
    const gain=v.starPower*.66*(v.skyField?.surveyGain??Math.max(0,1-v.pos.length()/(30000*LY)))
    if(gain*2.1<.021)return null
    if(positions.length!==stars.length*3){
      positions=new Float32Array(stars.length*3)
      for(let i=0;i<stars.length;i++){
        const p=stars[i].pos
        positions[3*i]=p.x/PC
        positions[3*i+1]=p.y/PC
        positions[3*i+2]=p.z/PC
      }
    }
    const e=v.view.elements,fx=v.w/(2*v.scale.x),fy=v.h/(2*v.scale.y)
    const cx=v.w*.5*(1+v.shift),cy=v.h*.5
    const ox=Math.fround(v.pos.x/PC),oy=Math.fround(v.pos.y/PC),oz=Math.fround(v.pos.z/PC)
    const limit=one<0?positions.length:3*one+3
    let best=null,score=25
    for(let j=one<0?0:one*3;j<limit;j+=3){
      const a=positions[j]-ox,b=positions[j+1]-oy,c=positions[j+2]-oz
      const depth=a*e[6]+b*e[7]+c*e[8]
      if(depth<=0)continue
      const dx=fx*(a*e[0]+b*e[1]+c*e[2])+(cx-x)*depth
      if(Math.abs(dx)>5*depth)continue
      const dy=(cy-y)*depth-fy*(a*e[3]+b*e[4]+c*e[5])
      const d2=(dx*dx+dy*dy)/(depth*depth)
      if(d2>score)continue
      const index=j/3,o=stars[index]
      if(o.id===(v.obj.star||v.obj).id||index===(v.obj.star||v.obj).slot)continue
      const pc=Math.max(.000001,Math.hypot(a,b,c))
      const mag=o.abs+5*Math.log10(pc*.1)
      const amp=gain*Math.min(2.1,2**Math.max(-12,(5.7-mag)*.81))
      if(amp<.021||!sky(v,x+dx/depth,y+dy/depth))continue
      score=d2
      best={o,index,x,y,target:v.obj,distance:pc*PC/LY}
    }
    return best
  }
  function check(){
    if(!active)return
    if(active.target!==s.o||!hit(active.x,active.y,active.index)){clear();return}
    watch=requestAnimationFrame(check)
  }
  function hover(x,y){
    const match=hit(x,y)
    if(!match){clear();return false}
    if(match.index!==active?.index){
      title.textContent=match.o.name
      detail.textContent=match.range!=null?app.format(match.range):
        (match.o.generated?'Generated · ':'')+match.distance.toLocaleString('en-US',{maximumFractionDigits:match.distance<10?2:1})+' ly'
      tip.hidden=false
    }
    if(!active)watch=requestAnimationFrame(check)
    active=match
    tip.style.left=Math.max(5,Math.min(x+14,s.last.w-tip.offsetWidth-5))+'px'
    tip.style.top=(y<54?y+16:y-tip.offsetHeight-13)+'px'
    return true
  }
  function pick(x,y){
    const match=hit(x,y)
    clear()
    if(!match)return false
    app.nav.select(app.lookup(match.o.id)||match.o)
    return true
  }
  return {hover,pick,clear}
}
