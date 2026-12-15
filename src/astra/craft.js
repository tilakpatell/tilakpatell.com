import {flightLighting,drive} from './shiplight.js'
// ASTRA Surveyor 07 · local nose -Z, up +Y. Surface details are batched by finish.
export function createCraft(THREE) {
  const group = new THREE.Group()
  group.name = 'ASTRA • Surveyor 07'
  const {sin, cos, PI, pow, abs} = Math
  const tau = PI * 2
  const ivory = 0xe1e0d7, pearl = 0xc6c9c7, grey = 0x838e98
  const graphite = 0x2e3842, ink = 0x131b27, black = 0x080d13, steel = 0x7a858c
  const amber = 0xf08b18, bronze = 0xc27d4e, copper = 0xe59958
  const finishes = []
  function finish(metalness, roughness, luminous=false) {
    const common = {side:THREE.DoubleSide,vertexColors:true}
    const material = luminous ? new THREE.MeshBasicMaterial(common) :
      new THREE.MeshStandardMaterial({...common, metalness, roughness})
    const batch = {material,p:[],c:[],uv:[],bands:[]}
    finishes.push(batch)
    return batch
  }
  const hull = finish(.23,.31), machine = finish(.67,.32), foil = finish(.68,.26)
  const glass = finish(.26,.12), light = finish(0,0,true)
  const palette = new Map()
  function rgb(color) {
    if (Array.isArray(color)) return color
    if (!palette.has(color)) palette.set(color,new THREE.Color(color).toArray())
    return palette.get(color)
  }
  function tri(b,color,a,d,e) {
    const c=rgb(color)
    b.p.push(...a,...d,...e)
    b.c.push(...c,...c,...c)
    for (const p of [a,d,e]) b.uv.push((abs(p[0])+p[1]*.58)*.27,(p[2]+p[1]*.68)*.27)
  }
  function quad(b,c,a,d,e,f) {
    tri(b,c,a,d,e)
    tri(b,c,e,f,a)
  }
  const mix=(a,b,u)=>a.map((v,i)=>v+(b[i]-v)*u)
  const spow=(x,k)=>Math.sign(x)*pow(abs(x),k)
  function section(rows,z) {
    for (let i=1;i<rows.length;i++) {
      if (z<=rows[i][0]) return mix(rows[i-1],rows[i],(z-rows[i-1][0])/(rows[i][0]-rows[i-1][0]))
    }
    return rows[rows.length-1]
  }
  // Fairing stations [Z, half beam, half height, center Y, center X].
  function loft(b,c,rows,k=.68,from=0,to=tau,n=32,cap=false) {
    function at([z,w,h,y=0,x=0],a) {
      return [x+w*spow(sin(a),k),y+h*spow(cos(a),k),z]
    }
    let old
    for (let i=0;i<rows.length;i++) {
      const row=rows[i], ring=[]
      const first=b.p.length/3
      for(let j=0;j<=n;j++) {
        const p=at(row,from+(to-from)*j/n)
        ring.push(p)
        if (!j) continue
        if(old) quad(b,c,old[j-1],ring[j-1],p,old[j])
        if(cap && (i===0||i===rows.length-1)) {
          const center=[row[4]||0,row[3]||0,row[0]]
          if (i===0) tri(b,c,center,ring[j-1],p)
          else tri(b,c,center,p,ring[j-1])
        }
      }
      if(old && !cap && n>=7) b.bands.push({first,n,closed:abs(to-from-tau)<.0001})
      old=ring
    }
  }
  // Average normals across neighboring sections of a rolled sheet. Keep the
  // sharp circumferential seams and beveled front and rear lips independent.
  function smoothBands(geometry,bands) {
    const normals=geometry.attributes.normal
    const a=new THREE.Vector3(),c=new THREE.Vector3()
    for(const {first,n,closed} of bands) {
      for(let j=closed?0:1;j<n;j++) {
        const prev=first+6*((j+n-1)%n),next=first+6*j
        a.fromBufferAttribute(normals,prev+4)
        c.fromBufferAttribute(normals,next+1)
        if(a.dot(c)<.89) continue
        a.add(c).normalize()
        for(const k of [prev+2,prev+3,prev+4,next,next+1,next+5]) normals.setXYZ(k,a.x,a.y,a.z)
      }
    }
  }
  function shell(b,c,rows,z0,z1,d,k=.68,a=0,t=tau,n=32) {
    function point(row,offset) {
      return [row[0],row[1]+offset,row[2]+offset,row[3],row[4]]
    }
    const first=section(rows,z0),last=section(rows,z1)
    const e=Math.min(.018,(z1-z0)*.22)
    loft(b,c,[point(first,-.004),point(section(rows,z0+e),d),
      ...rows.filter(r=>r[0]>z0+e && r[0]<z1-e).map(r=>point(r,d)),
      point(section(rows,z1-e),d),point(last,-.004)],k,a,t,n)
  }
  // Bevelled polygon panel. A local frame allows placement on canted fins and decks.
  function panel(b,c,points,y,d=.04,bevel=.012,frame=(x,y,z)=>[x,y,z]) {
    const count=points.length
    let mx=0,mz=0
    for (const [x,z] of points) { mx+=x/count; mz+=z/count }
    const foot=[],edge=[],top=[]
    for(let i=0;i<count;i++) {
      const [x,z]=points[i]
      const dir=j=>{
        const [u,v]=points[(i+j+count)%count]
        const l=Math.hypot(u-x,v-z)||1
        return [(u-x)/l,(v-z)/l]
      }
      const a=dir(1),h=dir(-1)
      const k=bevel/Math.max(.36,Math.hypot(...[a[0]+h[0],a[1]+h[1]]))
      foot.push(frame(x,y-d,z))
      edge.push(frame(x,y-Math.min(bevel,d),z))
      top.push(frame(x+k*(a[0]+h[0]),y,z+k*(a[1]+h[1])))
    }
    // Re-anchor winding after mirroring a panel so shadow normal bias
    // always pushes toward the exterior, including on the port-side fin.
    const a=new THREE.Vector3().fromArray(top[0]), b0=new THREE.Vector3().fromArray(top[1])
    const c0=new THREE.Vector3().fromArray(frame(mx,y,mz)),up=new THREE.Vector3().fromArray(frame(mx,y+1,mz)).sub(c0)
    if(b0.sub(a).cross(c0.sub(a)).dot(up)<0){foot.reverse();edge.reverse();top.reverse()}
    for(let i=0;i<count;i++) {
      const j=(i+1)%count
      tri(b,c,top[i],top[j],frame(mx,y,mz))
      tri(b,c,foot[j],foot[i],frame(mx,y-d,mz))
      quad(b,c,foot[i],foot[j],edge[j],edge[i])
      if(bevel) quad(b,c,edge[i],edge[j],top[j],top[i])
    }
  }
  function block(b,c,x,y,z,w,h,l,frame) {
    panel(b,c,[[x-w/2,z-l/2],[x+w/2,z-l/2],[x+w/2,z+l/2],[x-w/2,z+l/2]],
      y,h,Math.min(.018,w*.17,h*.33,l*.17),frame)
  }
  const body=[
    [-5.18,.14,.09,-.13],[-4.93,.34,.21,-.115],[-3.9,.62,.37,-.06],
    [-2.1,.86,.53,-.005],[-.45,1.04,.64,.015],[1.38,1,.63,.01],
    [2.57,.84,.55,-.045],[3.04,.63,.41,-.09],[3.16,.58,.38,-.09]
  ]
  loft(machine,graphite,body,.63,0,tau,40,true)
  for (const [a,z,c] of [[-5.13,-4.38,grey],[-4.36,-4.22,amber],[-4.2,-3.16,ivory],[-3.14,-1.66,pearl],[-1.64,-.32,ivory],[-.30,.9,pearl],[.92,1.97,ivory],[1.99,2.59,ivory],[2.61,3.01,grey]]) {
    shell(hull,c,body,a,z,.048,.63,-1.71,1.71)
    shell(hull,grey,body,a,z,.025,.63,1.93,tau-1.93)
  }
  const cabin=[[-4.02,.19,.04,.33],[-3.61,.34,.19,.43],[-2.75,.54,.345,.553],
    [-2.22,.595,.37,.58],[-1.46,.601,.35,.595],[-1.08,.525,.27,.57],[-.74,.32,.14,.57]]
  loft(machine,ink,cabin,.72,0,tau,32,true)
  for(const [a,z,c] of [[-3.98,-3.56,0x335371],[-3.515,-2.6,0x223e59],[-2.55,-1.81,0x172835],[-1.76,-1.11,pearl]]) {
    shell(c===pearl?hull:glass,c,cabin,a,z,.024,.72,-1.81,1.81)
  }
  shell(machine,graphite,cabin,-3.97,-1.17,.035,.72,-.04,.04,3)
  const spine=[[-1.37,.28,.11,.736],[-1.14,.57,.24,.758],[-.48,.655,.326,.745],
    [.72,.635,.34,.74],[1.55,.574,.337,.657],[2.37,.42,.241,.545],[2.87,.27,.1,.41]]
  loft(machine,ink,spine,.6,0,tau,32,true)
  for(const [a,z,c] of [[-1.29,-.96,ivory],[-.94,-.83,amber],[-.81,.32,ivory],[.34,1.22,pearl],[1.24,1.73,graphite],[1.75,2.30,ivory],[2.32,2.65,grey]]) {
    shell(hull,c,spine,a,z,.044,.6,-1.76,1.76)
  }
  for (const s of [-1,1]) {
    const side=(x,y,z)=>[s*x,y,z]
    // Swept lifting surface with a chamfered titanium leading edge.
    panel(machine,graphite,[[.49,-3.51],[.81,-3.29],[4.31,1.86],[4.43,3.17],[3.83,3.42],[.58,2.26]],.105,.4,.103,side)
    panel(hull,pearl,[[.55,-3.66],[.74,-3.47],[4.39,1.81],[4.43,2.45],[.74,-2.6]],.18,.366,.058,side)
    panel(hull,ivory,[[.6,-2.69],[1.6,-1.39],[1.97,.28],[.7,.06]],.22,.18,.042,side)
    panel(hull,pearl,[[2.25,-.41],[4.31,2.1],[4.37,3.11],[3.83,3.31],[2.44,2.85]],.17,.21,.04,side)
    panel(hull,amber,[[3.84,1.07],[4,1.31],[4.24,3.14],[4.06,3.20]],.202,.08,.018,side)
    // Intake shoulders and modular propulsion pods.
    const axis=s*2.03
    const nacelle=[[-1.72,.174,.16,-.01,axis-s*.47],[-1.12,.525,.421,.047,axis-s*.24],
      [.03,.784,.639,.092,axis-s*.055],[1.34,.865,.769,.069,axis],
      [2.56,.877,.813,.045,axis],[3.36,.825,.758,.038,axis],[3.66,.736,.706,.033,axis]]
    loft(machine,graphite,nacelle,.79,0,tau,36,true)
    for (const [a,z,c] of [[-1.68,-1.19,grey],[-1.17,-.31,ivory],[-.288,.56,ivory],[.582,1.96,pearl],[1.982,2.18,amber],[2.202,2.69,ivory],[2.72,3.295,ivory]]) {
      shell(hull,c,nacelle,a,z,.047,.79,-1.44,1.44,24)
      shell(machine,grey,nacelle,a,z,.026,.79,1.72,tau-1.72,20)
    }
    const ring=(b,c,rows,a=0,t=tau,n=48)=>loft(b,c,rows.map(([z,r])=>[z,r,r,.033,axis]),1,a,t,n)
    ring(machine,ink,[[3.25,.74],[3.52,.79],[3.58,.82],[3.72,.82],[3.74,.73],[4.19,.70],[4.45,.75],[4.50,.74],[4.52,.65],[4.16,.54],[4.14,0]])
    ring(machine,steel,[[3.52,.822],[3.54,.844],[3.64,.844],[3.66,.819]])
    for(let j=0;j<24;j++) {
      const a=j*tau/24
      ring(machine,j%3===0?0x5e666a:0x464c55,[[3.77,.74],[3.805,.771],[4.12,.745],[4.395,.778],[4.51,.752],[4.53,.701]],a+.017,a+tau/24-.017,2)
      ring(foil,bronze,[[3.81,.783],[3.86,.79],[4.07,.765],[4.09,.749]],a+.069,a+tau/24-.069,1)
    }
    ring(machine,steel,[[4.42,.77],[4.49,.759],[4.54,.723],[4.54,.669],[4.47,.64]])
    // Heat-resistant vanes and inner baffles.
    ring(machine,black,[[4.49,.641],[4.39,.59],[4.3,.548],[4.22,.43]])
    ring(light,[.08,.39,1.88],[[4.47,.63],[4.44,.597],[4.419,.589]])
    ring(machine,0x245186,[[4.405,.58],[4.372,.546],[4.299,.474]])
    for(let j=0;j<32;j++) {
      const a=j*tau/32
      ring(machine,0x3f7393,[[4.43,.612],[4.389,.558],[4.315,.48],[4.30,.438]],a+.012,a+.124,1)
      if(j%2===0) ring(light,[.33,1.6,3.9],[[4.524,.688],[4.545,.698],[4.545,.72]],a+.016,a+.15,1)
    }
    // Recessed upper cowl heat exchanger.
    shell(machine,ink,nacelle,-.12,1.84,.077,.79,-.48,.48,14)
    for(let j=0;j<14;j++) {
      const z=.056+j*.119
      shell(foil,j%4===2 ? bronze : copper,nacelle,z,z+.084,.105,.79,-.405,.405,10)
    }
    for(const u of [-1,1]){
      shell(machine,steel,nacelle,-.10,1.82,.104,.79,u*.43,u*.465,1)
      shell(hull,graphite,nacelle,.13,1.70,.071,.79,u*.685,u*.817,3)
      for(let j=0;j<6;j++) {
        const a=.27+j*.071
        shell(hull,j<4?pearl:amber,nacelle,a,a+.05,.089,.79,u*.719,u*.789,2)
      }
      shell(machine,graphite,nacelle,2.39,3.13,.067,.79,u*.18,u*.31,4)
      shell(light,[2.7,.83,.15],nacelle,2.54,3.05,.087,.79,u*.223,u*.256,2)
    }
    // Longitudinal service bays between the pressure hull and engines.
    block(machine,black,1.14,.269,1.07,.61,.29,3.51,side)
    for(let j=0;j<5;j++) {
      const x=.962+j*.086
      block(j%2?foil:machine,j%2?bronze:steel,x,.372+.039*cos(j*1.5),1.05,.063,.103,3.19,side)
      for(const z of [.12,1.38,2.36]) block(machine,graphite,x,.426,z,.085,.176,.082,side)
    }
    panel(hull,pearl,[[.86,.32],[1.39,.31],[1.39,.72],[.89,1.09]],.527,.323,.052,side)
    panel(hull,graphite,[[.83,1.86],[1.47,1.48],[1.47,1.89],[.91,2.19]],.506,.223,.04,side)
    block(machine,ink,1.12,.267,2.79,.76,.44,.303,side)
    for(let j=0;j<6;j++) block(machine,steel,.89+.072*j,.26,2.946,.033,.354,.079,side)
    // Canted high-aspect tail surfaces.
    const tail=(u,v,z)=>[s*(3.05+.72*u+.81*v),.14+.81*u-.72*v,z]
    panel(machine,graphite,[[-.21,.7],[.23,1.05],[2.38,3.56],[2.40,4.16],[2.26,4.32],[.02,3.12],[-.29,2.97]],.109,.218,.05,tail)
    for(const f of [-1,1]) {
      const skin=(u,v,z)=>tail(u,v*f,z)
      panel(hull,ivory,[[.12,1.1],[1.52,2.611],[1.53,3.72],[.066,2.939]],.142,.073,.022,skin)
      panel(hull,pearl,[[1.57,2.675],[2.29,3.536],[2.30,4.125],[1.57,3.742]],.141,.07,.022,skin)
      panel(hull,amber,[[1.85,3.004],[2.01,3.20],[2.01,3.986],[1.85,3.89]],.15,.027,.009,skin)
      panel(hull,graphite,[[.066,2.59],[1.43,3.325],[1.43,3.593],[.066,2.873]],.15,.051,.01,skin)
      block(machine,ink,.51,.155,2.266,.39,.045,.439,skin)
      for(let j=0;j<4;j++) block(machine,steel,.477,.178,2.129+.077*j,.282,.041,.041,skin)
    }
    block(light,s===1?[.31,2.5,1.87]:[3,.11,.06],2.345,.11,3.93,.052,.218,.382,tail)
    panel(machine,ink,[[2.795,1.702],[3.07,1.381],[3.415,2.71],[3.35,3.274],[2.75,3.136]],.317,.24,.056,side)
    panel(hull,pearl,[[2.869,1.818],[3.042,1.68],[3.338,2.791],[3.317,3.228],[2.856,3.09]],.344,.12,.033,side)
    // Trailing edge trim tabs and exterior navigation lights.
    for(let j=0;j<3;j++) {
      const x=3.32+.298*j
      block(machine,j===1?graphite:steel,x,.039,3.2+j*.025,.278,.176,.28,side)
      block(machine,ink,x,-.035,3.352+j*.025,.209,.107,.052,side)
      block(light,j===0?[2.8,.77,.09]:[.15,.52,.85],x,-.055,3.39+j*.025,.13,.025,.018,side)
    }
    panel(machine,graphite,[[4.14,1.58],[4.43,1.79],[4.55,2.94],[4.47,3.243],[4.218,3.19]],.22,.471,.062,side)
    block(light,[2.6,1.39,.46],4.419,.104,3.209,.119,.078,.066,side)
    // Recessed fin marker and heat shield fasteners.
    block(machine,ink,2.282,.121,4.154,.134,.199,.19,tail)
    block(light,s===1?[.04,2.4,1.61]:[3.32,.143,.024],2.292,.132,4.255,.12,.153,.042,tail)
    for(const x of [1.63,2.163]){
      const z=2.75+(x-1.57)*1.04
      for(let j=0;j<4;j++)block(machine,steel,x,.15,z+.179*j,.046,.026,.043,tail)
    }
    // Rear docking interface and dark service grille.
    block(hull,ivory,.565,.148,3.09,.134,.452,.194,side)
    block(light,[2.74,.91,.064],.552,.074,3.197,.052,.253,.028,side)
    for(let j=0;j<7;j++) block(machine,steel,.096+.058*j,.09,3.189,.021,.321,.043,side)
    for(let j=0;j<4;j++) {
      const x=.137+j*.063
      block(machine,grey,x,.70,2.413,.028,.18,.43,side)
    }
  }
    // Ground-service umbilicals around the aft heat sink.
    for(const side of [-1,1]){
      const mirror=(x,y,z)=>[x*side,y,z]
      block(machine,ink,.326,.454,2.997,.452,.291,.293,mirror)
      block(hull,pearl,.34,.517,2.943,.452,.132,.395,mirror)
      block(machine,steel,.344,.393,3.17,.398,.199,.15,mirror)
      block(machine,graphite,.344,.393,3.245,.317,.176,.013,mirror)
      for(let j=0;j<3;j++)block(foil,j===1?bronze:steel,.244+.089*j,.383,3.273,.041,.162,.044,mirror)
      block(machine,steel,.421,-.168,3.171,.245,.148,.126,mirror)
      block(machine,ink,.421,-.18,3.255,.178,.101,.064,mirror)
      block(light,[.7,.32,.02],.431,-.205,3.292,.092,.026,.022,mirror)
      for(let j=0;j<5;j++)block(machine,j%2===1?grey:graphite,.335,.676,2.156+.097*j,.059,.139,.058,mirror)
      panel(machine,ink,[[.76,2.18],[.95,2.04],[1.31,1.99],[1.34,2.77],[.72,2.86]],.431,.13,.041,mirror)
      for(let j=0;j<7;j++)block(machine,j===4?bronze:steel,1.04,.474,2.135+.096*j,.48,.073,.05,mirror)
    }
  // Fine carbon deposits and irregular ceramic wear share a single repeatable map.
  let state=7185431
  const rand=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296)
  const data=new Uint8Array(256*256*4)
  for(let i=0;i<256;i++){
    let streak=0
    for(let j=0;j<256;j++){
      if(rand()>.95) streak=rand()**7*42
      const v=245-rand()*16-streak
      data.set([v,v,v,255],(i+j*256)*4)
    }
  }
  const wear=new THREE.DataTexture(data,256,256)
  wear.wrapS=wear.wrapT=THREE.RepeatWrapping
  wear.minFilter=THREE.LinearMipMapLinearFilter
  wear.magFilter=THREE.LinearFilter
  wear.generateMipmaps=true
  wear.needsUpdate=true
  machine.material.map=wear
  // Aircraft ceramic panels. Narrow seams, engraved fastener heads, wear
  // streaks and access latches modulate diffuse reflectance and micro-slope.
  const enamel=document.createElement('canvas')
  const span=enamel.width=enamel.height=768
  const surface=enamel.getContext('2d')
  surface.fillStyle='#ececec';surface.fillRect(0,0,span,span)
  const lines=[0,127,344,608,768]
  for(let i=0;i<4;i++){
    const x=lines[i],w=lines[i+1]-x
    let y=0
    while(y<span){
      let h=111+Math.floor(rand()*166)
      if(y+h+91>span)h=span-y
      const v=218+Math.floor(30*rand())
      surface.fillStyle='rgb('+v+','+v+','+v+')';surface.fillRect(x,y,w,h)
      surface.strokeStyle='#868686';surface.lineWidth=2.2
      surface.strokeRect(x+1,y+1,w-2,h-2)
      surface.strokeStyle='#ffffff'
      surface.strokeRect(x+3,y+3,w-6,h-6)
      for(let k=12;k<w-8;k+=37){
        surface.fillStyle='#848484'
        surface.fillRect(x+k,y+9,4,4)
        if(rand()<.38){
          const drag=surface.createLinearGradient(0,y+9,0,y+h-14)
          drag.addColorStop(0,'#08080839');drag.addColorStop(1,'#08080800')
          surface.fillStyle=drag;surface.fillRect(x+k-1,y+12,6,h-26)
        }
      }
      if(rand()>.57){
        surface.fillStyle='#666';surface.fillRect(x+w-47,y+h-31,32,12)
        surface.fillStyle='#c2c2c2';surface.fillRect(x+w-44,y+h-28,26,7)
      }
      if(rand()>.72){
        surface.fillStyle='#a4a4a4';surface.fillRect(x+24,y+44,18,18)
        surface.fillStyle='#484848'
        for(let k=0;k<4;k++)surface.fillRect(x+48,y+43+k*5,15+rand()*35,3)
      }
      y+=h
    }
  }
  let plateData=surface.getImageData(0,0,span,span)
  for(let i=0;i<plateData.data.length;i+=4){
    const residue=rand()*15
    for(let j=0;j<3;j++)plateData.data[i+j]-=residue
  }
  surface.putImageData(plateData,0,0)
  const enamelMap=new THREE.CanvasTexture(enamel)
  enamelMap.wrapS=enamelMap.wrapT=THREE.RepeatWrapping
  enamelMap.anisotropy=4
  hull.material.map=hull.material.bumpMap=enamelMap
  hull.material.bumpScale=.27
  // Insignia plate and model number, printed on the pressure spine.
  const sign=document.createElement('canvas')
  sign.width=512; sign.height=256
  const paint=sign.getContext('2d')
  paint.fillStyle='#121d2b'
  paint.fillRect(0,0,512,256)
  paint.fillStyle='#ece9df'
  paint.font='bold 98px Arial'
  paint.fillText('ASTRA',27,119)
  paint.font='bold 37px Arial'
  paint.fillText('S U R V E Y   /   0 7',32,184)
  paint.fillStyle='#f3912b'
  paint.fillRect(432,38,32,155)
  const label=new THREE.CanvasTexture(sign)
  label.colorSpace=THREE.SRGBColorSpace
  const plate=new THREE.Mesh(new THREE.PlaneGeometry(.673,.337),new THREE.MeshStandardMaterial({map:label,roughness:.32}))
  plate.position.set(0,1.129,.759)
  plate.rotation.x=-1.512
  group.add(plate)
  block(machine,ink,0,1.133,-.187,.697,.094,.653)
  for(let j=0;j<6;j++) block(machine,steel,0,1.171,-.412+.09*j,.56,.049,.041)
  block(machine,graphite,0,.064,3.209,.164,.371,.122)
  block(machine,ink,0,-.288,3.187,.741,.101,.064)
  block(light,[.14,.50,.9],0,-.312,3.226,.327,.028,.013)
  for(const {p,c,uv,material,bands} of finishes) {
    if (!p.length) continue
    const geometry=new THREE.BufferGeometry()
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(p,3))
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(c,3))
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
    geometry.computeVertexNormals()
    smoothBands(geometry,bands)
    group.add(new THREE.Mesh(geometry,material))
  }
  // Separate hydraulic legs share a single geometry and draw call. Upper
  // sockets, chrome pistons and broad landing shoes telescope with altitude.
  const gear=new THREE.InstancedMesh(new THREE.CylinderGeometry(1,1,1,9),
    new THREE.MeshStandardMaterial({metalness:.78,roughness:.31}),16)
  const pose=new THREE.Object3D(),shoe=new THREE.Color(),legColor=[0x535560,0xc8ced3,0xc28337,0x404752]
  for(let j=0;j<16;j++)gear.setColorAt(j,shoe.setHex(legColor[j%4]))
  group.add(gear)
  let lastLeg=-1
  function hydraulics(amount){
    if(Math.abs(lastLeg-amount)<.004)return
    lastLeg=amount
    gear.visible=amount>.01
    if(!gear.visible)return
    let n=0
    function section(x,y,z,width,height,depth,angle){
      pose.position.set(x,y,z);pose.rotation.z=angle
      pose.scale.set(width,height,depth);pose.updateMatrix()
      gear.setMatrixAt(n++,pose.matrix)
    }
    for(const side of [-1,1])for(const back of [-1,1]){
      const a=side*(back>0?2.03:1.08),z=back>0?2.46:-1.88
      section(a+.113*side*amount,-.29-.25*amount,z,.114,.67*amount,.123,.35*side)
      section(a+.25*side*amount,-.36-.63*amount,z,.069,.66*amount,.073,.29*side)
      section(a+.31*side*amount,-.38-.78*amount,z,.083,.064*amount,.087,.29*side)
      section(a+.36*side*amount,-.38-.92*amount,z,.253*amount,.093*amount,.369*amount,0)
    }
    gear.instanceMatrix.needsUpdate=true
  }
  const illuminate=flightLighting(THREE,group)
  const thrust=drive(THREE,group)
  let yaw=0,pitch=0,boost=0,lastTime=0,elapsed=0
  return {group,update(timeSeconds=0,throttle=0,v={},rig=null){
    const dt=Math.min(.065,Math.max(.001,v.dt||timeSeconds-lastTime||.016))
    lastTime=timeSeconds
    elapsed+=dt
    const blend=1-Math.exp(-7.5*dt)
    const pilot=v.pilot||{}
    yaw+=((pilot.yaw||0)-yaw)*blend
    pitch+=((pilot.pitch||0)-pitch)*blend
    boost+=((pilot.boost?1:0)-boost)*blend
    const f=v.flightFX,driveDown=pilot.contact?0:1
    const power=Math.min(1,Math.max(0,throttle))*(.986+.014*sin(34*elapsed))*driveDown
    const push=f?.push||0,drop=f?.drop||0
    const bob=push*(-.46*sin(f?.age*17||0)),bank=f?.hit?.61*drop:0
    const inertial=f?.inertia||[0,0,0]
    group.rotation.set(pitch*.107+.043*inertial[0]+(f?.cushion||0)*.044+push*.27-bob*.13,
      -yaw*.124-.058*inertial[1],(v.bank||0)+inertial[2]*.16+bank+bob*.12,'YXZ')
    group.position.set(-.64*inertial[1]+bank*.98,bob-.31*inertial[0]-drop*11,
      -(f?.warp||0)*1.43-drop*1.24)
    const legs=f&&[0,1,2,6].includes(v.obj?.k)&&!f.sea&&!f.hit?
      Math.min(1,Math.max(0,(84-f.altitude)/71)):0
    hydraulics(legs*(1-.15*Math.max(0,-bob)))
    const plasma=f?.heat||0,warp=f?.warp||0
    hull.material.emissive.setRGB(.17*plasma,.043*plasma+.009*warp,.008*plasma+.037*warp)
    foil.material.emissive.setRGB(.47*plasma,.083*plasma+.023*warp,.009*plasma+.082*warp)
    if(rig?.cl&&(push>.01||drop>.005))rig.cl.shadow.needsUpdate=true
    illuminate(v,rig,power,boost)
    thrust(elapsed,power,boost,v,yaw,pitch)
  }}
}
