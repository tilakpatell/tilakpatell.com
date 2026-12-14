// The hold's four walls: the bulkheads either side of each passage door,
// the wall behind the computer, the berth in the aft alcove and the two
// long sides with their tanks and cabinets.
import {H,tau,PI} from './kit.js'

export function buildWalls(k,m,{panel,conduit,blower,loom,rib,cabinet,greebles,hardpipe}){
  const {at,box,soft,cyl,ring,wire,halo,illuminate}=k
  const {shell,skin,black,rubber,steel,aluminium,graphite,bronze,rust,putty,tan,ivory,orange,blue,red,white,yellow}=m
  // The short walls tuck behind the circular door frames.
  function doorSides(offset){
    for(const sign of [-1,1]){
      const start=offset+sign*1.665
      const width=3.86-start*sign,center=start+sign*width*.5
      box(skin,center,1.39,-.024,width,2.82,.087)
      if(width<.61)continue
      const x=offset+sign*1.808
      rib(x,.215)
      for(let i=0;i<4;i++)conduit(x-sign*(.174+i*.049),1.48,.102,2.56,.021,[black,steel,bronze,graphite][i],false)
      for(let i=0;i<3;i++)conduit(center,2.53+i*.074,.16,width,.031,[steel,blue,bronze][i])
      if(width>.89 && offset!==1.58){
        const dist=Math.min(1.264,width-.38)
        cabinet(x+sign*(dist*.51+.167),1.587,.142,dist,.541)
        loom(x+sign*.431,1.482,.337,7,1.33)
        blower(x+sign*.426,2.121,.11,.209)
        greebles(x+sign*.51,1.351,.181,.491)
      }
      wire(rubber,.04,[[x,2.609,.314],[x-sign*.284,2.383,.262],[x-sign*.529,2.283,.211],[x-sign*.675,2.036,.098]],62)
      at(x-sign*.496,1.928,.285,0,()=>{
        cyl(bronze,0,0,0,.068,.18)
        cyl(yellow,0,.009,0,.069,.117)
        halo(yellow,0,.009,.096,.82,.76,.535)
        for(let i=0;i<6;i++)at(0,0,0,tau*i/6,()=>cyl(black,0,0,.075,.004,.169))
        for(let i of [-1,1])ring(graphite,0,i*.049,0,.076,.008,H)
      })
    }
  }
  at(0,0,-3.75,0,()=>doorSides(.38))
  at(0,0,3.75,PI,()=>doorSides(1.58))
  at(3.69,0,-2.426,-1.101,()=>{
    box(shell,0,1.439,-.026,3.133,2.857,.13)
    for(let i=0;i<4;i++)conduit(0,1.987+i*.099,.167,2.55,.037,[steel,rust,graphite,bronze][i])
    for(let i of [-1,1])loom(i*.78,2.406,.199,7,.649)
  })
  // Emergency berth in the aft alcove.
  at(1.41,0,3.75,PI,()=>{
    box(graphite,0,1.341,.019,2.616,2.74,.129)
    for(let i of [-1,1])box(skin,i*1.144,1.373,.272,.106,2.735,.654)
    for(let i=-2;i<=2;i++)soft(tan,i*.434,1.41,.178,.426,1.209,.149,.058)
    for(let i of [-1,1]){
      soft(shell,i*1.14,1.344,.267,.295,1.557,.51,.052)
      for(let j=0;j<5;j++)soft(putty,i*.998,.906+j*.25,.297,.137,.241,.506,.037)
      cyl(steel,i*.814,1.746,.263,.066,.034,H)
      cyl(yellow,i*.814,1.746,.284,.051,.038,H)
    }
    box(shell,0,.375,.29,2.501,.75,.808)
    cabinet(0,.4,.706,1.355,.431)
    soft(putty,0,.775,.437,2.076,.159,.811,.065)
    soft(ivory,.619,.919,.421,.527,.143,.568,.073,.11,-.25,-.16)
    soft(shell,0,2.113,.253,2.522,.263,.622,.069)
    soft(white,0,1.984,.317,.714,.048,.086,.012)
    for(let i=-6;i<=6;i++)box(black,i*.09,2.109,.567,.064,.097,.017)
    illuminate(0,1.755,.573,0xffbe6e,1.25,2.4)
  })
  at(2.841,0,3.72,PI,()=>{
    for(let i=0;i<4;i++)conduit(-i*.135,1.295,.20,2.471,.058,[graphite,steel,rust,graphite][i],false)
    cabinet(-.232,1.473,.35,.573,.635)
    loom(-.385,1.377,.521,7,1.25)
    blower(-.182,2.174,.354,.238)
  })
  for(let side of [-1,1])at(side*3.75,0,0,-side*H,()=>{
    box(skin,0,1.391,-.07,7.625,2.793,.141)
    for(let i=0;i<3;i++){
      const x=(i-1)*2.42
      rib(x-1.171)
      if(i===2)rib(x+1.13)
      box(black,x,1.296,.059,2.068,2.395,.126)
      for(let j=0;j<3;j++)conduit(x,2.393+j*.094,.161,2.121,.038,[steel,orange,graphite][j])
      if((side===-1&&i===1)||(side===1&&i===2)){
        for(let j=0;j<3;j++){
          const v=1.26+j*.352
          cyl(shell,x,v,.049,.461,2.007,0,H)
          for(let k of [-1,1])cyl(graphite,x+k*.796,v,.047,.483,.081,0,H)
        }
        box(graphite,x,1.003,.465,2.03,.117,.119)
        box(orange,x+.467,1.631,.526,.443,.093,.022)
        for(let j=0;j<5;j++)box(black,x+.316+j*.047,1.631,.54,.012,.121,.016,0,0,-.47)
        for(let j=0;j<5;j++)conduit(x,.211+j*.106,.276,2.022,.046,j%2?steel:rust)
      }else{
        for(let j=-2;j<=2;j++)conduit(x+j*.169,1.283,.146,2.201,.079,[shell,rust,steel,black,steel][j+2],false)
        cabinet(x,1.379,.356,1.192,.473)
        blower(x-.581,1.946,.216,.26)
        greebles(x-.688,1.365,.233,.518)
        greebles(x+.732,1.365,.212,.425)
        loom(x-.449,1.304,.523,7,1.02)
        hardpipe(x+.24,1.008,.572,.41,.026)
        for(let j=0;j<4;j++)conduit(x+.731+j*.086,1.21,.286,2.054,.035,[steel,red,bronze,graphite][j],false)
        at(x+.278,1.953,.372,0,()=>panel(.753,.454,1))
      }
    }
    conduit(0,2.311,.532,7.369,.034,aluminium)
  })
}
