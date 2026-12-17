// Brute-force reference: a Monte Carlo path tracer of the same air, all
// orders, real phase functions, own numeric sun column (no tables).
const {sqrt,exp,min,max,abs,PI,cos,sin,acos,random,log}=Math
export function makeMC(m,seed=1){
  let s=seed>>>0||1
  const rnd=()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return (s+.5)/4294967296}
  const {H,top,ray,mie,absorb,ozone,ozoneAt,ozoneWidth,albedo,sunSize}=m,A=6.25,tint=m.mieTint||[1,1,1]
  const sc=(h,k)=>(ray[k]*exp(-h)+mie*tint[k]*A*exp(-A*h))/H
  const ex=(h,k)=>sc(h,k)+(absorb[k]*exp(-h)+ozone[k]*max(0,1-abs(h-ozoneAt)/ozoneWidth)/ozoneWidth)/H
  const len=p=>sqrt(p[0]*p[0]+p[1]*p[1]+p[2]*p[2])
  function exits(p,d){ // [hits ground, distance]
    const b=p[0]*d[0]+p[1]*d[1]+p[2]*d[2],r2=p[0]*p[0]+p[1]*p[1]+p[2]*p[2]
    const g=b*b-r2+1
    if(b<0&&g>0)return [true,-b-sqrt(g)]
    return [false,-b+sqrt(max(0,b*b-r2+top*top))]
  }
  function sunT(p,sun,k){
    const r=len(p),mus=(p[0]*sun[0]+p[1]*sun[1]+p[2]*sun[2])/r
    const sinH=1/max(1,r),cosH=-sqrt(max(0,1-sinH*sinH))
    const t=min(1,max(0,(mus-cosH+sinH*sunSize)/(2*sinH*sunSize))),seen=t*t*(3-2*t)
    if(seen<=0)return 0
    const dir=mus<cosH?null:sun
    // column along the sun ray; for the sliver of disc below the edge use the grazing ray
    let d=sun
    if(!dir){const k2=cosH-mus;const up=[p[0]/r,p[1]/r,p[2]/r];d=[sun[0]+up[0]*k2*1.0001,sun[1]+up[1]*k2*1.0001,sun[2]+up[2]*k2*1.0001];const l=len(d);d=d.map(x=>x/l)}
    const b=p[0]*d[0]+p[1]*d[1]+p[2]*d[2],L=-b+sqrt(max(0,b*b-r*r+top*top)),n=200
    let od=0
    for(let i=0;i<n;i++){const t=L*(i+.5)/n,q=sqrt(max(1,t*t+2*b*t+r*r));od+=ex((q-1)/H,k)}
    return seen*exp(-od*L/n)
  }
  const hgN=(c,g)=>(1-g*g)/(4*PI*(1+g*g-2*g*c)**1.5)
  const rayN=c=>3/(16*PI)*(1+c*c)
  function frame(d){const a=abs(d[0])<.9?[1,0,0]:[0,1,0];let u=[d[1]*a[2]-d[2]*a[1],d[2]*a[0]-d[0]*a[2],d[0]*a[1]-d[1]*a[0]];const l=len(u);u=u.map(x=>x/l);return [u,[d[1]*u[2]-d[2]*u[1],d[2]*u[0]-d[0]*u[2],d[0]*u[1]-d[1]*u[0]]]}
  function turn(d,c){const st=sqrt(max(0,1-c*c)),ph=2*PI*rnd(),[u,v]=frame(d);return [0,1,2].map(i=>d[i]*c+st*(cos(ph)*u[i]+sin(ph)*v[i]))}
  // Radiance along d from p in channel k, sun irradiance pi, orders >= minOrder.
  function radiance(p0,d0,sun,k,paths,maxOrder=60){
    let total=0,single=0
    // start at the air's edge if outside
    const r0=len(p0);let start=p0
    if(r0>top){const b=p0[0]*d0[0]+p0[1]*d0[1]+p0[2]*d0[2],q=b*b-r0*r0+top*top;if(q<=0||b>0)return {L:0,single:0};const t=-b-sqrt(q)+1e-9;start=p0.map((x,i)=>x+d0[i]*t)}
    const major=ex(0,k)
    for(let n=0;n<paths;n++){
      let p=start,d=d0,w=1
      for(let order=1;order<=maxOrder;order++){
        // delta tracking to the next real collision
        const [g,far]=exits(p,d);let t=0,hit=false,h=0
        for(;;){t-=log(1-rnd())/major;if(t>=far)break;const q=[p[0]+d[0]*t,p[1]+d[1]*t,p[2]+d[2]*t];h=max(0,(len(q)-1)/H);if(rnd()<ex(h,k)/major){hit=true;p=q;break}}
        if(!hit){
          if(!g)break
          // the ground: Lambert, lit by the sun, then bounce
          const q=[p[0]+d[0]*far,p[1]+d[1]*far,p[2]+d[2]*far],r=len(q),nr=q.map(x=>x/r)
          const nl=max(0,nr[0]*sun[0]+nr[1]*sun[1]+nr[2]*sun[2])
          const c=w*albedo*nl*sunT(nr.map(x=>x*(1+1e-9)),sun,k) // E=pi, brdf albedo/pi
          if(order>1)total+=c
          w*=albedo
          // cosine-weighted bounce
          const u1=rnd(),ct=sqrt(u1),[u,v]=frame(nr),ph=2*PI*rnd(),st=sqrt(1-u1)
          d=[0,1,2].map(i=>nr[i]*ct+st*(cos(ph)*u[i]+sin(ph)*v[i]));p=nr.map(x=>x*(1+1e-7))
          continue
        }
        const s=sc(h,k),e=ex(h,k)
        w*=s/e
        const fR=ray[k]*exp(-h)/H/s
        const cs=d[0]*sun[0]+d[1]*sun[1]+d[2]*sun[2]
        const ph=fR*rayN(cs)+(1-fR)*1.02*hgN(cs,.84)
        const c=w*PI*ph*sunT(p,sun,k)
        total+=c;if(order===1)single+=c
        // sample the phase
        let ct
        if(rnd()<fR){ // Rayleigh by rejection
          do{ct=2*rnd()-1}while(rnd()*2>1+ct*ct)
        }else{const g=.84,x=(1-g*g)/(1-g+2*g*rnd());ct=(1+g*g-x*x)/(2*g)}
        d=turn(d,ct)
        if(w<1e-4)break
      }
    }
    return {L:total/paths,single:single/paths}
  }
  return {radiance,sunT}
}

// node tests/air-reference.mjs --record [paths]
// writes tests/air-reference.json: Earth's air as Astra has it, eye 2 m up,
// and the limb from three radii. Software, minutes; not part of npm test.
export const CASES=[]
const dirOf=(el,az)=>{const e=el*PI/180,a=az*PI/180;return [cos(e)*cos(a),sin(e),cos(e)*sin(a)]}
for(const sunEl of [60,5,0,-4,-6])for(const [name,el,az] of [['zenith',90,0],['toward 2',2,0],['toward 10',10,0],['away 2',2,180],['away 8',8,180],['away 20',20,180]])
  CASES.push({name:'sun '+sunEl+' '+name,eye:[0,1+.002/6371,0],dir:dirOf(el,az),sun:dirOf(sunEl,0)})
for(const [label,sun] of [['day',[0,1,0]],['terminator',[0,0,1]],['4 degrees past',[0,-sin(4*PI/180),cos(4*PI/180)]]])for(const km of [2,10,25,50])
  CASES.push({name:'limb '+label+' '+km+' km',eye:[-3,1+km/6371,0],dir:[1,0,0],sun})
if(process.argv.includes('--record')){
  const fs=await import('node:fs'),{airModel}=await import('../airtables.js')
  const model=airModel({r:6371,air:.015,ray:[.052,.122,.296],albedo:.3},true)
  const paths=+process.argv[process.argv.indexOf('--record')+1]||200000,mc=makeMC(model,20261214)
  const out={paths,model,cases:CASES.map(c=>{
    // Four batches give the scatter of the mean.
    const runs=[0,1,2,3].map(()=>[0,1,2].map(k=>mc.radiance(c.eye,c.dir,c.sun,k,paths/4).L))
    const L=[0,1,2].map(k=>runs.reduce((a,r)=>a+r[k],0)/4)
    const lum=r=>.2126*r[0]+.7152*r[1]+.0722*r[2],m=lum(L)
    const sd=sqrt(runs.reduce((a,r)=>a+(lum(r)-m)**2,0)/3)/2
    console.log(c.name,L.map(x=>x.toExponential(3)).join(' '),'+-',(sd/m*100).toFixed(1)+'%')
    return {name:c.name,L,relativeError:sd/m}
  })}
  fs.writeFileSync(new URL('./air-reference.json',import.meta.url),JSON.stringify(out)+'\n')
}
