// Illustrative open-ocean circulation. The surface renderer supplies the
// land/ice mask. Local coordinates are +Y north, +Z at 90° E, +X at 0°.
// A model and its equirectangular RGBA field are shared for each 30-day bin.
const {PI,cos,sin,asin,atan2,abs,floor,sqrt,min,max,round,exp}=Math
const W=512,H=256,TAU=2*PI,rad=PI/180,cache=new WeakMap()
const sat=x=>max(0,min(1,x))
function stream(key){
 let state=2166136261
 for(const c of key)state=Math.imul(state^c.charCodeAt(0),16777619)
 return ()=>{
  state=(state+0x9e3779b9)|0
  let i=Math.imul(state^(state>>>16),0x21f0aaad)
  i=Math.imul(i^(i>>>15),0x735a2d97)
  return ((i^(i>>>15))>>>0)/4294967296
 }
}
function field(o,day){
 const month=floor(day/30)
 const old=cache.get(o)
 if(old?.month===month)return old
 const r=stream((o.id??o.name??'')+'/ocean/'+(o.seed??0))
 const spin=o.spin||1,sign=spin<0?-1:1,rotation=sign*min(1.25,abs(spin)**-.31)
 const forcing=min(1.38,sqrt(max(0,o.pressure??1)))*rotation
 const when=month*30+15,year=o.primary?.period||o.period||365.25
 const season=sin(TAU*(when/year-.28))*sin((o.tilt??23.44)*rad)
 const phase=TAU*r(),drift=when*.0047,earth=o.id==='s3'
 const rows=Array.from({length:H},()=>[])
 // A compact stream function psi = A max(0,1-q)^3. The derivative goes
 // smoothly to zero at the rim. Elongate return flows along meridians by
 // penalizing offsets along the local east axis of the gyre.
 function vortex(lon,lat,radius,speed,stretch=1){
  const c=cos(lon),s=sin(lon),h=cos(lat)
  const v={x:h*c,y:sin(lat),z:h*s,ex:-s,ez:c,inv:1/(1-cos(radius)),
   a:.5*(stretch*stretch-1),gain:3.5*speed/(radius*stretch),tracer:min(1,abs(speed)*.2/radius)}
  const low=max(0,floor(H*(.5+(lat-radius)/PI)))
  const high=min(H-1,floor(H*(.5+(lat+radius)/PI)))
  for(let i=low;i<=high;i++)rows[i].push(v)
 }
 for(const hemi of [-1,1]){
  // Opposite rotation across the equator. On Earth the broad basin centers
  // are approximations; no measured flows or shoreline data are assumed.
  const count=earth?3:3+floor(2*r())
  for(let i=0;i<count;i++){
   const lon=earth?[-168,-42,76][i]*rad:phase+i*TAU/count+(r()-.5)*.36
   const lat=hemi*(.41+.12*r())+.04*season
   const speed=(.43+.37*r())*forcing*hemi
   vortex(lon,lat,.62+.18*r(),-speed)
   vortex(lon-sign*.47,lat+hemi*.053,.48,-speed*1.54,4.1)
   vortex(lon+.11,hemi*(.93+.14*r()),.39+.15*r(),speed*.73)
  }
 }
 // Shorter-lived mesoscale structures drift west, with more energetic
 // rings near the subtropical jets. Their support is binned by latitude.
 for(let i=0;i<390;i++){
  const phi=TAU*r(),lat=asin((2*r()-1)*.985)+.028*sin(phi+drift)
  const lon=TAU*r()-rotation*drift*(.13+.17*r())
  const radius=.049+.139*r()**2
  const power=(.11+.45*r())*(.77+.23*sin(1.38*drift+phi))
  vortex(lon,lat,radius,(r()<.5?-1:1)*power*(.58+.57*abs(forcing)),1+.65*r())
 }
 const data={month,rows,forcing,rotation,phase,drift,season,base:(o.temp||288)-273.15,freeze:earth?-1.85:-4,bytes:null}
 cache.set(o,data)
 return data
}
// Analytic tangent derivative of every active stream function, rotated
// by a quarter turn: east = d(psi)/dNorth, north = -d(psi)/dEast.
function sample(m,row,c,s,y,h,out){
 const x=h*c,z=h*s
 let gx=0,gy=0,gz=0,plume=0,cold=0
 for(let i=0;i<row.length;i++){
  const v=row[i],d=1-(x*v.x+y*v.y+z*v.z)
  if(d*v.inv>=1)continue
  const cross=x*v.ex+z*v.ez
  const u=1-(d+v.a*cross*cross)*v.inv
  if(u<=0)continue
  const w=u*u*v.gain,tilt=2*v.a*cross
  gx+=w*(v.x-tilt*v.ex);gy+=w*v.y;gz+=w*(v.z-tilt*v.ez)
  const center=u*u*u*v.tracer
  plume+=v.tracer*(4*u*(1-u))**2+.35*center
  cold+=v.gain*m.rotation*y*center
 }
 const {phase,drift,forcing,rotation,season}=m
 const a=sin(7*x+11*z+phase+drift+2*sin(13*y-3*z+phase))
 const b=cos(16*y+7*z-11*x-drift*.71+phase+1.58*a)
 const front=sin(29*z+23*x+37*y+3*b+phase)
 const lat=abs(y),mid=exp(-32*(lat-.67)**2)
 // Wind stress follows trade winds and mid-latitude westerlies. A small
 // Ekman drift turns to the right in the north and left in the south.
 const windE=forcing*h*(-7+17*mid+3.8*a+2*b)
 const windN=abs(forcing)*h*(3.4*b+1.4*front-3.1*y)
 const turn=rotation*y/sqrt(.044+y*y)
 const windEast=.022*(windE+.54*turn*windN)
 const windNorth=.022*(windN-.54*turn*windE)
 const eq=y-.026*season
 const trades=exp(-24*eq*eq),counter=exp(-350*(eq-.079)**2)
 const westerlies=exp(-105*(lat-.793)**2)
 const zonal=forcing*h*(-.54*trades+1.19*counter+(.47-.29*y)*westerlies)
 let east=gy*h-y*(gx*c+gz*s)+windEast+zonal
 let north=gx*s-gz*c+windNorth
 const len2=east*east+north*north
 if(len2>9){
  const k=3/sqrt(len2)
  east*=k;north*=k
 }
 const upwelling=trades*(.48+.33*a+.19*b)
 const temp=m.base+13.85-35.2*y*y+season*8.1*y+6.8*north*y*h
     -1.9*upwelling+1.1*a+.54*b+1.8*max(-1,min(1,cold))
 out.east=east;out.north=north
 out.temp=max(m.freeze,min(40,temp))
 out.productivity=sat((.12+.48*plume+.29*upwelling+.21*mid+.09*front+.07*b+.09*a)
    *(.32+.68*sat((temp+3)/9)))
 return out
}
export function currentAt(o,n,dayNumber=0){
 const m=field(o,dayNumber),h=Math.hypot(n.x,n.z),r=Math.hypot(h,n.y)||1
 const y=n.y/r,j=min(H-1,max(0,floor((.5+asin(y)/PI)*H)))
 const v=sample(m,m.rows[j],h?n.x/h:1,h?n.z/h:0,y,h/r,{})
 v.speed=Math.hypot(v.east,v.north)
 v.bearing=(atan2(v.east,v.north)/rad+360)%360
 return v
}
const cs=new Float64Array(W),sn=new Float64Array(W)
for(let i=0;i<W;i++){
 const lon=((i+.5)/W-.5)*TAU
 cs[i]=cos(lon);sn[i]=sin(lon)
}
// South to north, west to east, pixel centers. RG = [-3,3] m/s,
// B = [-4,40] Celsius, A = relative surface productivity [0,1].
export function currentMap(o,dayNumber=0){
 const m=field(o,dayNumber)
 if(m.bytes)return m.bytes
 const bytes=new Uint8Array(W*H*4),v={east:0,north:0,temp:0,productivity:0}
 let k=0
 for(let j=0;j<H;j++){
  const lat=((j+.5)/H-.5)*PI,y=sin(lat),h=cos(lat),row=m.rows[j]
  for(let i=0;i<W;i++){
   sample(m,row,cs[i],sn[i],y,h,v)
   bytes[k++]=round((v.east+3)*42.5)
   bytes[k++]=round((v.north+3)*42.5)
   bytes[k++]=round((v.temp+4)*255/44)
   bytes[k++]=round(v.productivity*255)
  }
 }
 m.bytes=bytes
 return bytes
}

