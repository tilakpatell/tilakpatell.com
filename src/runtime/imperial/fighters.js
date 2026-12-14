import * as T from 'three'

export function fighters({rows, V, pi, H, sides, gray, ice, steel, dark, black, lamp, red, amber, rand, glass, place, shape, B, P, C, bar, ring}){
  // TIE/ln proportions derived from the studio miniature. Wings have six
  // separate triangular cells with conductive striations and double edging.
  const wing=[[-1.85,3.85],[1.85,3.85],[3.04,0],[1.85,-3.85],[-1.85,-3.85],[-3.04,0]]
  const geo=new T.ExtrudeGeometry(new T.Shape(wing.map(p=>new T.Vector2(...p))),{depth:.1,bevelEnabled:false})
  const bezel=ring(.69,.042), center=ring(.27,.022,8), trim=ring(.77,.025)
  const hub=ring(.53,.042,6), hatch=ring(.52,.046,24)
  const pod=new T.SphereGeometry(1.08,48,32,0,2*pi,.655,pi-1.19)
  const pane=new T.SphereGeometry(1.23,48,14,0,2*pi,0,.61)
  const collar=new T.CylinderGeometry(.3,.46,1.04,12)
  const clamp=new T.CylinderGeometry(.45,.22,.53,12)
  const nearTrim=ring(1.053,.014,32)
  const rim=new T.CylinderGeometry(.41,.41,.14,6)
  const inset=new T.CylinderGeometry(.29,.29,.16,6)
  const wingX=2.88, bodyY=4.13
  // A separate texture for the black collector sheets preserves sub-pixel
  // striations without inflating every fighter with thousands of thin fins.
  const cells=document.createElement('canvas')
  cells.width=cells.height=2048
  const graphite=cells.getContext('2d')
  graphite.fillStyle='#141922'
  graphite.fillRect(0,0,2048,2048)
  const px=([z,y])=>[1024+z*319,1024-y*252]
  const line=(a,b,c,w)=>{
    graphite.beginPath()
    graphite.moveTo(...px(a));graphite.lineTo(...px(b))
    graphite.lineWidth=w
    graphite.strokeStyle=c
    graphite.stroke()
  }
  for(let i=0;i<6;i++){
    const p=wing[i],q=wing[(i+1)%6]
    for(let j=1;j<208;j++){
      const t=j/208
      const target=p.map((v,k)=>v*(1-t)+q[k]*t)
      line([0,0],target,j%2?'#282e36':'#30343b',1.33)
    }
    for(let j=1;j<32;j++){
      const t=j/32
      line(p.map(v=>v*t),q.map(v=>v*t),j%4?'#10141b':'#090b0f',j%4?1:5)
    }
    line([0,0],p,'#08090c',54)
  }
  const ribs=new T.CanvasTexture(cells)
  ribs.colorSpace=T.SRGBColorSpace
  ribs.anisotropy=4
  const uv=geo.getAttribute('uv'), pos=geo.getAttribute('position')
  for(let j=0;j<pos.count;j++) uv.setXY(j,.5+pos.getX(j)*319/2048,.5+pos.getY(j)*252/2048)
  const collector=new T.MeshStandardMaterial({map:ribs,metalness:.44,roughness:.56,bumpMap:ribs,bumpScale:.017})
  // The spokes and faceted shell follow the miniature rather than
  // approximating the eye with a decal. The glass has actual seat depth.
  // https://www.theforce.net/swtc/Pix/chron/tieball1.jpg
  // https://www.theforce.net/swtc/Pix/chron/tieball2.jpg
  // https://www.theforce.net/swtc/Pix/chron/tieblue3.jpg
  const flightRed=new T.Color(2.8,.009,.002)
  const litBlue=new T.Color(.12,.82,1.8)
  const polished=0xb1bdc8, trimDark=0x272d37
  const wall=new T.MeshStandardMaterial({color:0x283449,side:T.BackSide,metalness:.33,roughness:.65})
  const lining=new T.SphereGeometry(1.026,24,20,0,2*pi,.692,pi-.692)
  const rearPane=new T.CylinderGeometry(.208,.208,.09,6)
  const pilotFrame=ring(.376,.042,6)
  const panelArc=new T.SphereGeometry(1.088,6,5,.009,pi/4-.018,.725,.588)
  const aftArc=new T.SphereGeometry(1.088,6,6,.009,pi/4-.018,.552,.763)
  const darkSeal=ring(.669,.067), lowerLip=ring(.623,.019),footRing=ring(.431,.022,24)
  const centerSeal=ring(.27,.03,8), ixRing=ring(.25,.013,8)
  const connector=new T.CylinderGeometry(.258,.258,.085,12)
  const discs=new T.CylinderGeometry(.5,.5,1,8)
  const hubPanel=new T.CylinderGeometry(.5,.5,1,6)
  const rimPanel=new T.CylinderGeometry(.72,.83,.17,8)
  const surround=new T.CylinderGeometry(.787,.894,.173,8)
  const cap=new T.CylinderGeometry(.386,.475,.09,16)
  const reinforcedWing=new T.ExtrudeGeometry(new T.Shape([
    [0,-.55],[.26,-.53],[1,-.327],[1.16,-.198],[1.16,.198],
    [1,.327],[.26,.53],[0,.55]
  ].map(p=>new T.Vector2(...p))),{depth:.35,bevelSize:.028,bevelThickness:.018,bevelSegments:1})
  const sleeve=new T.CylinderGeometry(.341,.341,.13,16)
  const grip=new T.CylinderGeometry(.035,.021,.18,10)
  const berths=[]
  function cockpit(){
    shape(lining,0,0,0,1,1,1,0xffffff,[H],wall)
    // Recessed hexagonal aft hatch with pistons and triangular indicator tiles.
    shape(pilotFrame,0,0,-.816,1,1,1,0x676a70)
    for(let i=0;i<6;i++){
      const a=i*pi/3, co=Math.cos(a), si=Math.sin(a)
      B(.44*si,.44*co,-.739,.435,.166,.082,trimDark,[0,0,-a])
      B(.44*si,.44*co,-.684,.356,.013,.029,gray,[0,0,-a])
    }
    for(const s of sides){
      C(s*.5,-.26,-.53,.049,.49,.049,steel,[.48,0,-s*.28])
      C(s*.514,-.155,-.56,.021,.4,.021,polished,[.48,0,-s*.28])
      C(s*.44,.29,-.632,.056,.06,.056,black,[H])
      C(s*.44,.29,-.599,.035,.009,.035,s<0?flightRed:lamp,[H])
      // Triangular panels inset into both sides of the spherical liner.
      for(let j=0;j<3;j++){
        const x=(.68-.085*Math.abs(j-1))*s, y=.405*(j-1)
        B(x,y,-.212,.394,.355,.058,black,[0,-s*.81])
        for(let k=-1;k<=1;k++){
          const dx=s*.043*k
          B(x+dx-.06*s,y,-.174+dx,.013,.218,.014,k===0||j===1?flightRed:steel)
          B(x+dx-.025*s,y-.057,-.145+dx,.046,.012,.016,flightRed,[0,-s*.81])
        }
      }
      // Overhead handles, display banks, and upright control grips.
      for(let k=0;k<4;k++){
        C(s*(.447+k*.031),.541,.226,.021,.225,.021,polished,[.34,0,-s*.68])
      }
      B(s*.57,-.32,.219,.315,.31,.22,trimDark,[0,s*.19])
      B(s*.54,-.169,.237,.255,.044,.171,black)
      for(let k=0;k<8;k++){
        B(s*(.436+k*.028),-.145,.262,.014,.012,.033,k%4?steel:flightRed)
      }
      B(s*.389,-.215,.486,.225,.198,.056,0x424957,[0,s*.17])
      B(s*.391,-.212,.525,.188,.153,.028,0x101b32,[0,s*.17])
      for(let k=0;k<6;k++){
        B(s*(.324+k*.022),-.251+.056*Math.sin(k),.548,.016,.008,.015,k%2?litBlue:flightRed)
      }
      B(s*.39,-.161,.551,.156,.011,.019,litBlue)
      shape(grip,s*.168,-.161,.372,1,1,1,black,[.17,0,-s*.14])
      B(s*.182,-.078,.387,.057,.038,.061,steel)
      B(s*.182,-.067,.421,.028,.013,.012,s>0?flightRed:gray)
    }
    // Upholstered pilot seat with shoulder restraints, headrest and buckles.
    P(0,-.354,-.085,.55,.125,.46,black)
    P(0,.043,-.382,.544,.743,.13,0x596370,[-.16])
    P(0,.446,-.426,.351,.291,.129,0x3b4552,[-.1])
    P(0,.44,-.351,.289,.219,.053,0x3f434c,[-.1])
    for(let j=0;j<7;j++){
      P(0,-.221+.075*j,-.231-.011*j,.42,.066,.06,j%2?0x455063:0x3f4252,[-.16])
    }
    for(const s of sides){
      P(.228*s,.029,-.199,.092,.55,.159,0x535f6e,[-.16])
      bar([.169*s,.344,-.261],[.073*s,-.211,-.132],.052,black,.019)
      B(.124*s,.145,-.19,.071,.043,.038,gray,[0,0,-s*.176])
      B(.081*s,-.193,-.103,.066,.068,.041,steel)
    }
    B(0,-.239,.379,.325,.042,.054,gray)
    P(0,-.278,.455,.193,.22,.17,dark)
    B(0,-.212,.542,.12,.05,.037,black)
    B(0,-.212,.562,.096,.018,.007,flightRed)
    // Recessed lower consoles, heel rests and the ribbed instrument housing.
    B(0,-.414,.426,.639,.188,.172,0x1f242e)
    for(const s of sides) {
      B(s*.199,-.486,.518,.229,.198,.058,black,[0,.17*s])
      B(s*.19,-.468,.552,.146,.103,.029,steel)
      B(s*.209,-.371,.539,.207,.027,.046,gray)
      B(s*.187,-.371,.571,.049,.01,.009,s>0?litBlue:flightRed)
      for(let j=0;j<5;j++){
        B(s*.19,-.506+.018*j,.572,.123,.009,.011,dark)
      }
      B(s*.173,-.683,.237,.176,.056,.227,steel)
      B(s*.164,-.551,.391,.044,.201,.043,dark,[-.42])
      B(s*.201,.623,-.056,.219,.087,.275,trimDark)
      for(let j=0;j<6;j++) B(s*(.127+j*.028),.611,.091,.009,.06,.031,j===3?flightRed:gray)
    }
    // Hatch at the zenith, bolt strips and moulded edge gasket
    C(0,.965,0,.931,.09,.931,steel)
    shape(hatch,0,.955,0,1,1,1,gray,[H])
    C(0,1.043,0,.724,.078,.724,ice)
    for(const s of sides){
      B(s*.122,1.084,0,.121,.015,.585,dark)
      B(s*.245,1.084,.089,.073,.015,.235,dark)
      B(s*.23,.469,-.871,.145,.176,.116,steel,[.52])
      C(.16*s,.485,-.947,.071,.224,.071,gray,[0,0,H])
    }
    // Rear ring and hex viewport are geometrically layered.
    C(0,0,-.959,1.1,.131,1.1,steel,[H])
    shape(hatch,0,0,-1.01,1,1,1,gray)
    C(0,0,-1.044,.88,.092,.88,ice,[H])
    shape(footRing,0,0,-1.101,1,1,1,polished)
    shape(rearPane,0,0,-1.092,1.26,1,1.26,dark,[H,0,0])
    shape(rearPane,0,0,-1.104,1,1,1,black,[H,0,0])
    for(let j=0;j<18;j++){
      const a=j*pi/9
      B(Math.sin(a)*.349,Math.cos(a)*.349,-1.105,.025,.053,.032,j%3?steel:gray,[0,0,-a])
    }
  }
  function fighter(side,x,z){
    const a=-side*.72, forward=[Math.sin(a),0,Math.cos(a)]
    berths.push({position:[x,bodyY,z],forward,boarding:[x+4.6*forward[0],1.8,z+4.6*forward[2]]})
    place(x,bodyY,z,a)
    shape(pod,0,0,0,.985,.985,.985,steel,[H])
    cockpit()
    shape(pane,0,0,-.165,1,1,1,0xffffff,[H],glass)
    shape(darkSeal,0,0,.833,1,1,1,trimDark)
    shape(lowerLip,0,0,.875,1,1,1,gray)
    shape(bezel,0,0,.865,1,1,1,gray)
    shape(trim,0,0,.764,1,1,1,steel)
    shape(centerSeal,0,0,1.031,1,1,1,black,[0,0,pi/8])
    shape(center,0,0,1.056,1,1,1,gray,[0,0,pi/8])
    shape(ixRing,0,0,1.061,1,1,1,polished,[0,0,pi/8])
    for(let i=0;i<8;i++){
      const a=i*pi/4+pi/8, u=Math.sin(a),v=Math.cos(a)
      const point=(r,dz=0)=>[r*u,r*v,Math.sqrt(1.23**2-r**2)-.158+dz]
      bar(point(.258,-.018),point(.67,-.051),.069,trimDark)
      bar(point(.258),point(.47),.038,gray)
      bar(point(.465),point(.665),.038,gray)
      for(let j=0;j<3;j++){
        const b=a+.245*j
        B(Math.sin(b)*.688,Math.cos(b)*.688,.904,.018,.027,.026,steel,[0,0,-b])
      }
      const qa=new T.Quaternion().setFromAxisAngle(V(0,0,1),a)
      shape(panelArc,0,0,0,1,1,1,i%3?ice:0x8192a1,qa.clone().multiply(new T.Quaternion().setFromAxisAngle(V(1,0,0),H)))
      shape(aftArc,0,0,0,1,1,1,i%4?gray:ice,qa.clone().multiply(new T.Quaternion().setFromAxisAngle(V(1,0,0),-H)))
      const ang=new T.Quaternion().setFromEuler(new T.Euler(-.939,0,-a,'ZXY'))
      B(u*.888,v*.888,.627,.089,.13,.036,steel,ang)
      for(let j=-1;j<=1;j++) B(u*.89+v*.025*j,v*.89-u*.025*j,.636,.012,.081,.022,gray,ang)
    }
    for(const s of sides){
      shape(nearTrim,0,0,.23*s,1,1,1,gray)
      for(let j=-4;j<=4;j++){
        const a=j*.173, z=.36, r=1.018
        B(r*Math.sin(a),s*r*Math.cos(a),z,.132,.038,.154,j%3?gray:steel,[0,0,-s*a])
      }
      const wx=s*wingX
      shape(collar,s*1.36,0,0,1,1,1,gray,[0,0,-s*H])
      shape(reinforcedWing,s*.831,0,-s*.175,1,1,1,ice,[0,s===1?0:pi])
      shape(clamp,s*2.57,0,0,1,1,1,ice,[0,0,-s*H])
      C(s*2.19,0,0,.538,1.165,.538,gray,[0,0,H])
      for(const k of [1.827,2.28,2.55]) shape(sleeve,s*k,0,0,1,1,1,ice,[0,0,H])
      for(const k of [1.93,2.012,2.19,2.65]) shape(connector,s*k,0,0,1,1,1,steel,[0,0,H])
      for(const p of sides){
        bar([s*.87,p*.493,.181],[s*1.845,p*.278,.181],.044,polished,.04)
        for(let j=0;j<7;j++){
          B(s*(1.119+j*.087),p*(.424-j*.018),.189,.017,.104,.015,j%3?gray:steel)
        }
        B(s*1.261,p*.321,.243,.191,.089,.037,gray,[0,0,-s*p*.125])
        B(s*1.261,p*.321,.267,.152,.034,.018,steel,[0,0,-s*p*.125])
        for(let j=0;j<4;j++) B(s*.821,p*(.041+j*.039),.702,.122,.017,.052,j%2?steel:dark)
        B(s*.834,p*.126,.663,.174,.039,.072,steel)
      }
      for(let j=0;j<10;j++){
        const t=j/10
        B(s*(1.05+1.56*t),.375-.15*t,.055,.125,.09+rand()*.09,.18+rand()*.14,j%2?ice:steel)
      }
      for(const r of sides){
        B(s*1.96,0,r*.278,1.47,.131,.094,dark)
        B(s*1.45,0,r*.378,.83,.217,.046,gray)
        B(s*1.438,0,r*.409,.79,.061,.023,steel)
        B(s*1.46,0,r*.422,.64,.025,.013,ice)
        B(s*1.135,0,r*.42,.125,.171,.051,steel)
        B(s*1.149,0,r*.447,.082,.079,.027,dark)
        for(let j=0;j<5;j++){
          B(s*(1.215+.064*j),.067,r*.408,.041,.068,.015,j%2?steel:ice)
        }
        B(s*2.05,0,r*.33,1.42,.077,.023,ice)
        C(s*1.197,r*.077,.426,.033,.437,.033,gray,[0,0,H])
        B(s*1.021,r*.068,.452,.157,.056,.078,trimDark)
        for(let j=0;j<5;j++) B(s*(1.66+j*.176),r*.119,.311,.076,.054,.062,gray)
      }
      C(.678*s,0,-.861,.234,.191,.234,steel,[H])
      C(.678*s,0,-.954,.178,.041,.178,dark,[H])
      C(.678*s,0,-.974,.091,.019,.091,flightRed,[H])
      C(.311*s,-.695,.772,.126,.11,.126,gray,[H])
      C(.311*s,-.695,.832,.101,.022,.101,black,[H])
      C(.311*s,-.695,.843,.038,.013,.038,red,[H])
      // Flexible service conduits curve around the solid central spine.
      for(const p of sides){
        const cable=[
          [s*.94,p*.134,.412],[s*1.072,p*.203,.379],[s*1.317,p*.217,.346],
          [s*1.64,p*.198,.314],[s*1.829,p*.169,.279],[s*2.19,p*.125,.249]
        ]
        for(let k=1;k<cable.length;k++) bar(cable[k-1],cable[k],.033,steel,.033,discs)
        for(const i of [1,2,4]) B(...cable[i],.041,.065,.05,gray)
      }
      shape(geo,wx+.05,0,0,1,1,1,0xffffff,[0,-H],collector)
      // Layered double rim, raised struts, retaining shoes and tie bolts
      for(let i=0;i<6;i++){
        const a=wing[i],b=wing[(i+1)%6]
        const pt=(p,t=1,dx=0)=>[wx+dx,t*p[1],t*p[0]]
        bar(pt(a),pt(b),.16,ice,.109)
        bar(pt(a,.959),pt(b,.959),.125,steel,.043)
        bar(pt(a,.979),pt(b,.979),.172,polished,.031)
        bar(pt(a,.98),pt(a,0),.17,ice,.12)
        for(const u of sides){
          bar(pt(a,.989,u*.092),pt(a,.13,u*.092),.019,steel,.063)
          bar(pt(a,.946,u*.104),pt(a,.13,u*.104),.015,gray,.034)
        }
        // Cross-ribs sit above the finer parallel collector cells.
        for(let j=1;j<10;j++){
          const t=j/10
          bar(pt(a,t),pt(b,t),.113,0x242b35,.021)
        }
        for(let j=0;j<6;j++){
          const t=(j+.5)/6
          const p=a.map((v,k)=>v*(1-t)+b[k]*t)
          B(...pt(p),.187,.092,.094,gray)
          B(...pt(a,.3+j*.126),.224,.074,.074,gray)
          B(...pt(a,.3+j*.126),.232,.021,.021,steel)
        }
      }
      // Both faces feature hubs. The outer cap has a recessed six-sided
      // service socket, concentric bolts and conduit runs to the six rails.
      for(const d of sides){
        shape(surround,wx+d*.154,0,0,1,1,1,steel,[0,0,-H*d])
        shape(rimPanel,wx+d*.182,0,0,1,1,1,ice,[0,0,-H*d])
        shape(rim,wx+d*.237,0,0,1.74,1,1.74,gray,[0,0,H])
        shape(inset,wx+d*.27,0,0,1.58,1,1.58,dark,[0,0,H])
        shape(hub,wx+d*.306,0,0,1,1,1,ice,[0,H])
        for(let j=0;j<12;j++){
          const a=j*pi/6,v=Math.sin(a),u=Math.cos(a)
          B(wx+d*.265,.596*v,.596*u,.096,.053,.065,steel,[0,0,0])
          B(wx+d*.312,.591*v,.591*u,.018,.019,.021,polished)
        }
      }
      shape(cap,wx+s*.37,0,0,1,1,1,steel,[0,0,-s*H])
      shape(hubPanel,wx+s*.411,0,0,.658,.071,.658,ice,[0,0,H])
      shape(discs,wx+s*.44,0,0,.475,.056,.475,gray,[0,0,H])
      shape(hubPanel,wx+s*.463,0,0,.378,.065,.378,dark,[0,0,H])
      C(wx+s*.491,0,0,.226,.032,.226,gray,[0,0,H])
      for(let j=0;j<12;j++){
        const a=j*pi/6
        B(wx+.445*s,.259*Math.sin(a),.259*Math.cos(a),.054,.052,.052,steel)
      }
      for(const k of sides){
        B(wx+.329*s,k*.482,0,.051,.44,.134,gray)
        B(wx+.338*s,k*.511,.022,.082,.275,.042,polished)
        B(wx+.294*s,k*.341,-.423,.087,.109,.279,steel)
        B(wx+.322*s,k*.341,-.423,.069,.069,.184,dark)
      }
      // service skid
      B(wx,-3.99,0,.46,.24,4.28,dark)
      for(const d of sides) {
        B(wx,-3.902,d*1.57,.56,.38,.72,steel)
        B(wx,-4.068,d*1.57,.65,.119,.85,black)
        B(wx,-3.885,d*1.935,.4,.052,.024,amber)
      }
    }
  }
  for(const s of sides) for(const z of rows) fighter(s,s*9.78,z)
  place()
  return berths
}
