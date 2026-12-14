// The shipboard computer against the outboard wall, and its chair.
import {H} from './kit.js'

export function buildStation(k,m,{panel}){
  const {at,box,soft,cyl,ring,wire,halo,illuminate}=k
  const {shell,skin,black,rubber,steel,aluminium,graphite,putty,cool}=m
  function station(){
    box(shell,0,.373,0,2.48,.75,.74)
    box(black,0,.44,.38,2.23,.53,.041)
    for(let j=0;j<9;j++)box(graphite,0,.24+j*.05,.405,2.18,.016,.037)
    box(graphite,0,1.226,-.095,2.57,1.14,.29)
    for(let i=-2;i<=2;i++){
      at(i*.499,1.379,.061,0,()=>panel(.485,.607,i===0||i===-2?0:1))
      at(i*.495,.889,.337,0,()=>{
        box(graphite,0,0,-.054,.494,.733,.112)
        panel(.482,.681,2)
      },-1.123)
      box(steel,i*.495,1.717,.042,.483,.012,.036)
    }
    for(let i of [-1,1]){
      box(steel,i*1.302,1.065,.04,.05,1.48,.25)
      box(skin,i*1.302,.72,.344,.06,.26,.671)
      wire(rubber,.027,[[i*1.29,1.18,.102],[i*1.36,1.127,.3],[i*1.34,.844,.473],[i*1.28,.78,.539]])
    }
    box(black,0,1.802,-.037,2.69,.104,.44)
    for(let j of [-1,0,1]){
      box(cool,j*.804,1.751,.163,.699,.026,.018)
      halo(cool,j*.804,1.751,.202,1.222,.22,.393)
    }
    at(.018,0,1.171,-.41,()=>{
      cyl(graphite,0,.051,0,.23,.102)
      cyl(aluminium,0,.246,0,.064,.32)
      cyl(black,0,.371,0,.102,.1)
      soft(graphite,0,.456,0,.594,.118,.504,.021)
      soft(putty,0,.543,0,.564,.116,.501,.043)
      soft(graphite,0,.909,.244,.59,.693,.145,.056,.11)
      soft(putty,0,.913,.149,.547,.605,.149,.064,.11)
      for(const s of [-1,1])box(steel,.241*s,.845,.322,.041,.72,.036,.108)
      for(let k=0;k<9;k++)box(skin,0,.639+k*.037,.353+(k-5)*.004,.446,.023,.03)
      cyl(black,0,1.086,.358,.082,.056,H)
      ring(steel,0,1.086,.395,.069,.011)
    })
    illuminate(0,1.43,.624,0x8bc0ff,1.71,2.82)
  }
  at(3.005,0,-2.327,-1.101,station)
}
