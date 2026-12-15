// Ernie Wright, NASA/Goddard SVS, Deep Star Maps 2020. Gaia DR2 by
// ESA/Gaia/DPAC. The bright foreground stars are drawn separately (HYG).
// The detail atlas preserves the 16384 × 8192 survey pitch across the
// Galactic midplane, cropped at ±15.12° latitude.
export const starscapeGLSL=/* glsl */`
uniform sampler2D uGalacticDetail;
float surveyLuma(vec3 c){return dot(c,vec3(.299,.587,.114));}
vec3 stellarSurvey(vec2 uv,float px){
  float basePitch=float(textureSize(uStars,0).x)*(.5/PI);
  float mip=log2(max(.001,basePitch*px));
  vec3 base=textureLod(uStars,uv,clamp(mip-.12,0.,4.)).rgb;
  vec3 field=textureLod(uStars,uv,max(2.7,mip+1.47)).rgb;
  float wide=surveyLuma(field);
  float y=surveyLuma(base);
  float small=y;
  // Split the 16K scan at Galactic longitude zero, with eight extra
  // texels on either side of that split for cross-boundary filtering.
  // At the anticentre and latitude limits return to full-sky coverage.
  float strip=1.-smoothstep(.069,.083,abs(uv.y-.5));
  float overlap=smoothstep(.0012,.012,min(uv.x,1.-uv.x));
  float amount=strip*overlap;
  if(amount>.0001&&textureSize(uGalacticDetail,0).x>=4096){
    float halfMap=step(.5,uv.x);
    vec2 at=vec2(uv.x*16384.-8.-8176.*halfMap,
                 uv.y*8192.+32.-2752.*halfMap)/vec2(8192.,5504.);
    float pitch=float(textureSize(uGalacticDetail,0).x)/PI;
    float lod=clamp(log2(max(.001,px*pitch))-.24,0.,2.4);
    vec3 detail=textureLod(uGalacticDetail,at,lod).rgb;
    float fine=surveyLuma(detail);
    // A fourfold reduction in solid angle per texel changes integrated
    // brightness. Match the tone curve to local 8K survey measurements.
    float resolved=2.32*fine/(1.+.84*fine);
    small=mix(y,resolved,.76*amount);
  }
  // Recover small dust lanes in luminance only. Local RGB ratios come
  // from the original survey without amplifying WebP chroma fringes.
  float medium=surveyLuma(textureLod(uStars,uv,max(1.,mip+.45)).rgb);
  float detailTone=max(.0,small+.23*(medium-wide)+.14*(y-medium));
  vec3 color=base*.56+field*.44;
  vec3 chroma=(color+.023)/(surveyLuma(color)+.023);
  chroma=mix(vec3(1.),chroma,1.14);
  chroma*=mix(vec3(.89,.98,1.13),vec3(1.03,1.,1.01),smoothstep(.066,.27,wide));
  return max(vec3(.0),chroma*detailTone);
}
vec3 exposedSky(vec3 d,vec2 uv,float power,float fade){
  float px=max(length(dFdx(d)),length(dFdy(d)));
  vec3 survey=stellarSurvey(uv,px);
  // A soft shoulder on the diffuse light leaves room for bright catalog
  // stars. The intensity control still removes the sky at zero.
  vec3 scene=deepSky(d,survey,max(0.,power),fade);
  vec3 black=vec3(.005,.007,.011);
  vec3 light=max(scene-black,vec3(0.));
  light*=1.36+.33*(1.-fade);
  float hot=max(max(light.r,light.g),light.b);
  light/=1.+.81*max(0.,hot-.36);
  return black+light;
}
`
