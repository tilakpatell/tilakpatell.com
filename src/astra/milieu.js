// Ray integration through a finite stellar disk. The distribution is in
// the same warped, logarithmic arms as generate.js and the external view.
// Source radiance and selective extinction are accumulated near to far.
// Dust statistics are synthetic outside the Solar neighbourhood.
export const regionalSkyGLSL=/* glsl */`
uniform vec4 uDiscEye,uSpiral,uCloudKey;
float warpedHeight(vec3 p,float r,float a){
 return p.z-.054*r*r*sin(2.*a+uSpiral.x);
}
vec3 regionalSky(vec3 d,float pitch){
 vec3 eye=uDiscEye.xyz;
 float R=length(eye),s=-dot(d,eye);
 float exitT=s+sqrt(max(0.,1.103+s*s-dot(eye,eye)));
 bool oval=uSpiral.w>0.;
 vec3 key=vec3(uCloudKey.xy,fract(uCloudKey.z*.16457)*93.);
 // The opacity of nearby dust changes with the observer's 3D position.
 vec3 plumes=(eye+d*.061)*34.+key;
 float cirrus=skyClouds(plumes);
 float tendril=skyClouds(plumes.zxy*3.93+2.9*cirrus);
 float fine=skyClouds(plumes.yzx*16.2+vec3(cirrus,tendril,0.));
 float stria=skyClouds(plumes*66.7+vec3(1.27*tendril,2.*fine,cirrus));
 float veil=.66*cirrus+.54*tendril+.31*fine+.17*stria;
 float fold=clamp(.038*veil,-.034,.034);
 float through=1.,column=0.,young=0.,depth=0.;
 float endT=max(.0,exitT);
 // More knots in the first part of the sightline resolve the nearest arm.
 for(int i=0;i<10;i++){
   float f=(float(i)+.5)*.1;
   float t=endT*f*(.27+.73*f);
   float ds=endT*(.027+.146*f);
   vec3 p=eye+t*d;
   float r=max(.0001,length(p.xy));
   float theta=atan(p.y,p.x+.000001);
   float z=warpedHeight(p,r,theta)+fold*min(.28,t);
   float height=.027+.018*r;
   float h=abs(z);
   float n=skyCloud(p*vec3(11.,11.,28.)+key);
   float wave=uSpiral.z*(theta-uSpiral.x-uSpiral.y*log(1.+9.*r))+.32*sin(6.*r+uSpiral.x)+.21*sin(13.*r-uSpiral.x);
   float crest=1.-cos(wave+n*.85+veil*.25);
   float arms=exp(-crest*2.35);
   float glint=exp(-r*1.91-h/height);
   float stars=glint*(.76+1.8*arms+.45*n);
   float grain=exp(-r*1.27-abs(z+height*(.23*n+.14*veil))/(height*.68));
   float extinction=grain*(.59+2.12*arms)*max(.03,1.+.89*n+.93*veil);
   if(oval){
    stars=1.37*exp(-3.3*length(p*vec3(1.,1.,uSpiral.w)));
    extinction*=.045;
   }
   column+=through*ds*stars;
   young+=through*ds*grain*arms*(1.+n);
   depth+=extinction*ds;
   through*=exp(-4.2*ds*extinction);
 }
 // Analytic projection retains the central bulge between march samples.
 float miss=length(eye-d*dot(d,eye));
 float visible=smoothstep(-.17,.16,s)+.48*exp(-32.*R);
 float core=visible*(.62*exp(-11.7*miss)+.53*exp(-47.*miss));
 float raw=max(0.,column+.32*young);
 float lane=exp(-.93*max(.0,veil+.45)*depth*3.5);
 float stars=raw*mix(.42,1.34,lane)*clamp(.95-.26*veil+.55*fine+.29*stria,.21,1.64);
 vec3 dust=exp(-vec3(1.55,2.37,3.36)*depth*(.75+max(0.,veil)));
 // High-pass the unresolved stellar population. Sample the measured
 // luminosity fluctuations in a new local chart, not the Solar panorama.
 vec3 dir=normalize(d.yzx+.17*eye.zxy);
 vec2 tex=globeUV(dir)+vec2(fract(uCloudKey.x),0.);
 float lod=clamp(log2(max(.001,pitch*1304.)),0.,4.);
 float fineLum=surveyLuma(textureLod(uStars,tex,lod).rgb);
 float meanLum=surveyLuma(textureLod(uStars,tex,lod+3.3).rgb);
 float contrast=clamp((fineLum+.015)/(meanLum+.015),.32,2.74);
 float windowSky=clamp(.91-.93*veil+.51*fine+.39*stria,.19,1.69);
 vec3 bulge=vec3(.69,.572,.487)*core*dust*mix(.25,1.,windowSky);
 vec3 oldLight=vec3(.467,.545,.704)*stars;
 vec3 blue=vec3(.218,.42,.922)*young*clamp(.94+.86*tendril+.37*stria,.12,1.8);
 float nebula=smoothstep(.22,.68,tendril-.54*fine+.27*stria)*smoothstep(-.29,.28,cirrus);
 vec3 emission=vec3(.53,.127,.216)*nebula*young;
 vec3 diffuse=bulge+oldLight+blue+1.56*emission;
 if(oval)diffuse=vec3(1.,.804,.641)*(.68*column+.59*core)*(.965+.14*veil);
 // A faint unresolved component. Bright neighbours are rendered as
 // independent 3D points, without resampling the Earth survey.
 vec2 uv=d.yz*inversesqrt(1.+abs(d.x));
 uv.x+=d.x<0.?3.:0.;
 uv+=fract(uCloudKey.xy);
 float crowd=clamp(.038+1.77*stars+.54*core,.018,.9);
 vec3 faint=fieldStars(uv,pitch*.74,367.,crowd,.398);
 faint+=fieldStars(uv.yx+6.37,pitch*.74,748.,crowd*.66,.147);
 float groups=.24+.76*smoothstep(.018,.36,raw+.29*core);
 diffuse*=mix(1.,contrast,.24)*(.81+.26*windowSky);
 diffuse+=vec3(.056,.064,.083)*groups*max(0.,contrast-1.25);
 return diffuse*1.12+faint;
}
`
