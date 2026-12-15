// Spatial edge resolve for the completed image, including transparent layers.
// All comparisons use display-referred luminance. No frame history, so an
// instantaneous travel or a crossing branch cannot leave a ghost behind.
export function edgeResolve(T,quad,vert,cam){
 const scene=new T.Scene(),input={value:null},heat={value:0},near={value:null},far={value:null}
 // Reduce and spread only the hot part of incandescent highlights. The
 // softness follows angular size at every resolution, with no frame history.
 let cascade=null
 function radiance(gl,w,h) {
   if(!cascade){
     const pass=new T.Scene(),image={value:null},start={value:0}
     const spread=new T.RawShaderMaterial({glslVersion:T.GLSL3,vertexShader:vert,depthTest:false,depthWrite:false,
       uniforms:{image,start},fragmentShader:`
       precision highp float;
       in vec2 st;out vec4 color;
       uniform sampler2D image;
       uniform float start;
       void main(){
         vec2 p=1./vec2(textureSize(image,0));
         vec3 sum=vec3(0.);
         for(int i=0;i<16;i++){
           vec2 x=vec2(ivec2(i&3,i>>2))-1.5;
           vec3 q=texture(image,st+x*p*mix(1.56,1.,start)).rgb;
           if(start>.5)q*=smoothstep(.26,.71,q.r-q.b)*smoothstep(.64,.98,q.r)*(.32+.93*q.g);
           sum+=q;
         }
         color=vec4(sum/16.,1.);
       }`})
     const mesh=new T.Mesh(quad,spread);mesh.frustumCulled=false;pass.add(mesh)
     const layers=[4,8,16,32].map(()=>new T.WebGLRenderTarget(1,1,{depthBuffer:false}))
     cascade={image,start,layers,pass}
   }
   const {image,start,layers,pass}=cascade
   for(let i=0;i<layers.length;i++){
     const r=layers[i]
     r.setSize(Math.max(1,w>>(i+2)),Math.max(1,h>>(i+2)))
     start.value=+(i===0)
     image.value=i?layers[i-1].texture:input.value
     gl.setRenderTarget(r);gl.render(pass,cam)
   }
   near.value=layers[1].texture;far.value=layers[3].texture
   gl.setRenderTarget(null)
 }
 const material=new T.RawShaderMaterial({
  glslVersion:T.GLSL3,vertexShader:vert,depthTest:false,depthWrite:false,
  uniforms:{frame:input,heat,nearGlow:near,farGlow:far},fragmentShader:`
  precision highp float;
  uniform highp sampler2D frame,nearGlow,farGlow;
  uniform float heat;
  in vec2 st;
  out vec4 color;
  float y(vec3 a){return dot(a,vec3(.243,.655,.102));}
  vec3 at(vec2 p){return texture(frame,p).rgb;}
  void spatial(){
    vec2 d=1./vec2(textureSize(frame,0));
    vec3 c=at(st),a=at(st+d),b=at(st-d),e=at(st+vec2(d.x,-d.y)),f=at(st+vec2(-d.x,d.y));
    float lo=min(min(y(a),y(b)),min(y(e),y(f)));
    float hi=max(max(y(a),y(b)),max(y(e),y(f)));
    float range=max(hi,y(c))-min(lo,y(c));
    color=vec4(c,1.);
    if(range<max(.019,hi*.073)||hi<.064)return;
    vec2 axis=vec2(y(a+f-b-e),y(b+f-a-e));
    vec2 span=d*axis/max(.039,max(abs(axis.x),abs(axis.y)));
    vec3 nearPair=.5*(at(st-.48*span)+at(st+.48*span));
    vec3 wide=.52*nearPair+.24*(at(st-1.36*span)+at(st+1.36*span));
    vec3 along=y(wide)<lo||y(wide)>hi?nearPair:wide;
    vec3 crossMean=.25*(at(st+d*vec2(0.,1.))+at(st-d*vec2(0.,1.))+at(st+d*vec2(1.,0.))+at(st-d*vec2(1.,0.)));
    float contrast=smoothstep(.08,.55,abs(y(c-crossMean))/range);
    float directional=smoothstep(.02,.21,length(axis));
    vec3 normal=mix(c,crossMean,.24*contrast);
    color=vec4(mix(normal,along,directional*(.32+.43*contrast)),1.);
  }
  void main(){
    spatial();
    if(heat>.5){
      vec3 a=texture(nearGlow,st).rgb,b=texture(farGlow,st).rgb;
      vec3 fog=(.29*a+.25*b)*vec3(1.,.73,.52);
      color.rgb+=(1.-color.rgb)*fog;
    }
  }`})
 const mesh=new T.Mesh(quad,material);mesh.frustumCulled=false;scene.add(mesh)
 return (gl,w,h,hot=false)=>{
   let tex=input.value
   if(!tex||tex.image.width!==w||tex.image.height!==h){
     tex?.dispose();tex=input.value=new T.FramebufferTexture(w,h)
     tex.magFilter=tex.minFilter=T.LinearFilter
   }
   gl.copyFramebufferToTexture(tex)
   heat.value=+hot
   if(hot)radiance(gl,w,h)
   gl.render(scene,cam)
 }
}
