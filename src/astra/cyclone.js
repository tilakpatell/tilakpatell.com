// Gradient wind from Holland's (1980) axisymmetric pressure profile.
// https://journals.ametsoc.org/abstract/journals/mwre/108/8/1520-0493_1980_108_1212_aamotw_2_0_co_2.xml
// Genesis, pressure deficit, gusts and boundary layer reduction are
// illustrative parameterizations, not historical tracks or forecasts.
const {max,min,abs,cos,sin,sqrt,exp,log,hypot,atan2,PI}=Math
const clamp=(a,b,x)=>max(a,min(b,x))
const ramp=(a,b,x)=>{const u=clamp(0,1,(x-a)/(b-a));return u*u*(3-2*u)}
export const seaLevelPressure=o=>o?.pressure>0?1000*o.pressure:1013.25
export function cyclonePhysics(o,latitude,intensity,thermal=0,scripted=false){
 const spin=o?.spin||1
 const ambient=seaLevelPressure(o)
 const density=max(.01,o?.atmosphericDensity||1.19*ambient/1013.25)
 const f=4*PI*abs(latitude)/max(3600,abs(spin)*86400)
 const side=(latitude<0?-1:1)*(spin<0?-1:1)
 const coupling=clamp(.73,1.21,1+.037*thermal)
 const shape=1.32+.33*intensity
 const deficit=ambient*(scripted?.08:.097)*intensity**1.45*coupling
 // Pa / (kg m^-3) has dimensions m^2 s^-2. A fraction of the
 // gradient speed reaches the surface through the friction layer.
 const energy=100*deficit*shape/density
 const reduction=scripted?.828:.875
 const rmwFraction=.076*clamp(.76,1.48,abs(spin)**.11*(1+.41*(1-intensity)))
 return {ambient,deficit,energy,f,shape,reduction,rmwFraction,side}
}
export function cycloneWind(model,distance,rmw){
 const {ambient,deficit,energy,f,shape,reduction}=model
 const z=min(60,(rmw/max(1,distance))**shape),e=exp(-z)
 const coriolis=.5*f*distance
 const speed=reduction*(sqrt(energy*z*e+coriolis*coriolis)-coriolis)
 return {speed,pressure:ambient-deficit*(1-e)}
}
// Axes point east and north (or right and back in a local event frame).
// Storm translation augments the downwind side and opposes the upwind
// side. A weak cross-isobaric component feeds the rising eyewall.
// https://www.aoml.noaa.gov/hrd/tcfaq/D6.html
export function cycloneSlice(model,x,y,distance,rmw,radius,phase,translation=0,track=0){
 const {side}=model
 const r=distance/radius,q=distance/rmw
 const theta=atan2(y,x),phi=side*theta+3.35*log(.078+r)-phase
 const bands=max(ramp(.42,.99,cos(phi)),.78*ramp(.54,.99,-cos(phi+.3)))
 const rainband=bands*ramp(1.34,2.91,q)*(1-ramp(.79,1.06,r))
 const eyewall=ramp(.55,.91,q)*(1-ramp(1.09,1.88,q))
 const eye=1-ramp(.36,.8,q)
 const rain=min(1,eyewall+.95*rainband+.31*(1-eye)*(1-ramp(.18,.55,r)))
 const {pressure,speed}=cycloneWind(model,distance,rmw)
 const drift=translation*(1-eye)*(.84-.55*ramp(.28,1,r))
 const turn=theta+side*(.5*PI+.17+.16*ramp(1,4,q))
 const inflow=speed*(1+.1*rainband)*(1-eye)
 const vx=cos(turn)*inflow+sin(track)*drift
 const vy=sin(turn)*inflow+cos(track)*drift
 const wind=hypot(vx,vy)+2.1*eye
 return {eye,eyewall,rainband,rain,wind,pressure,theta,heading:atan2(vx,vy)}
}
