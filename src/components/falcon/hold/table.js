// The dejarik table and the seat round it.
import * as T from 'three'
import {H,tau} from './kit.js'

export function buildTable(k,m){
  const {mat,rnd,at,add,box,soft,cyl,ring,wire}=k
  const {shell,skin,black,rubber,steel,aluminium,graphite,bronze,putty,tan,slate,enamel,brass,red,yellow,cherry,led}=m
  // Segmented padded banquette with the alternating outer wedges and the
  // smaller inner ring of the dejarik board. The switches sit in its rim.
  const checker=mat(0xdad2b6,.11,.51)
  at(-1.36,0,-1.12,.91,()=>{
    for(let i=-5;i<=5;i++)at(0,0,0,i*.329,()=>{
      const low=i===-5||i===5
      box(skin,0,.215,-1.04,.395,.428,.595)
      box(steel,0,.055,-.742,.255,.033,.023)
      for(let k=-2;k<=2;k++)box(black,k*.047,.171,-.737,.025,.106,.015)
      soft(i%3===0?tan:putty,0,.437,-1.023,.326,.16,.494,.045)
      soft(putty,0,.435,-.822,.263,.15,.138,.04)
      box(graphite,0,.46,-1.316,.44,.91,.098)
      box(shell,0,low?.33:.807,-1.333,.44,low?.62:.912,.104)
      if(low) {
        box(steel,0,.65,-1.333,.44,.022,.108)
        for(let k=-3;k<=3;k++)box(k<0?aluminium:graphite,k*.047,.664,-1.333,.042,.018,.06)
      }
      box(steel,0,.054,-1.392,.456,.035,.031)
      if(!low){
        soft(putty,0,.726,-1.184,.394,.477,.158,.052,-.133)
        soft(tan,0,.982,-1.202,.393,.116,.141,.036)
        soft(putty,0,1.123,-1.197,.393,.182,.174,.044)
        soft(black,0,1.134,-1.107,.087,.118,.031,.013)
        for(const j of [-1,1])for(let k=-1;k<=1;k++)cyl(k===0?brass:steel,.021*j,1.134+k*.028,-1.088,.008,.009,H)
        at(0,1.292,-1.256,0,()=>{
          box(steel,0,0,0,.421,.21,.083)
          box(slate,0,0,.043,.406,.191,.022)
          for(let j=0;j<2;j++){
            const x=j*.184-.092
            if((i+j+2)%4===0){
              cyl(graphite,x,0,.056,.076,.042,H)
              cyl(aluminium,x,0,.084,.059,.031,H)
              cyl(black,x,0,.106,.042,.022,H)
              cyl(brass,x,.023,.124,.012,.021,H)
            }else{
              for(let k=0;k<4;k++){
                box(i%3===0?led():k%2?enamel:steel,x-.06+k*.04,.031,.06,.031,.054,.023)
                box(rnd()>.57?led():rubber,x-.06+k*.04,-.032,.06,.025,.015,.013)
              }
              box(steel,x,-.057,.061,.15,.005,.005)
            }
          }
        },-.77)
      }
    })
    for(let k of [-1,1])at(0,0,0,k*1.497,()=>{
      box(steel,k*.023,.895,-1.26,.033,.92,.216)
      for(let j=0;j<3;j++){
        box(graphite,0,.613+j*.247,-1.108,.036,.035,.125)
        cyl(bronze,0,.613+j*.247,-1.052,.026,.038)
      }
      wire(aluminium,.02,[[k*.02,.47,-1.048],[k*.02,1.189,-1.048],[k*.02,1.292,-1.084],[k*.02,1.377,-1.32]])
    })
    cyl(steel,0,.025,0,.298,.05)
    cyl(black,0,.098,0,.238,.098,0,0,.269)
    cyl(shell,0,.356,0,.152,.5,0,0,.178)
    for(let j=0;j<4;j++)cyl(graphite,0,.531+j*.027,0,.186,.015)
    cyl(graphite,0,.63,0,.456,.07,0,0,.201)
    cyl(steel,0,.669,0,.498,.026)
    cyl(black,0,.715,0,.501,.083)
    ring(graphite,0,.733,0,.473,.036,H)
    ring(aluminium,0,.76,0,.413,.011,H)
    cyl(black,0,.76,0,.407,.015,0,0,.407,96)
    cyl(checker,0,.769,0,.089,.005)
    for(let i=0;i<12;i++)for(let j=0;j<2;j++)if((i+j)%2===0){
      add(checker,new T.RingGeometry(.095+j*.154,.249+j*.154,10,1,tau*i/12+.007,tau/12-.012),0,.769,0,-H)
    }
    for(let i=0;i<6;i++)at(0,0,0,tau*i/6,()=>{
      for(let j=-4;j<=4;j++)at(0,0,0,j*.086,()=>{
        box(steel,0,.722,.495,.036,.037,.018)
        box(j===0?enamel:j%3===1?slate:graphite,0,.726,.502,.031,.025,.016)
        box(graphite,0,.756,.476,.038,.022,.038,-.31)
        soft(i%3===0?cherry:(i===1?yellow:red),0,.767,.476,.029,.018,.03,.004,-.31)
        cyl(aluminium,0,.755,.436,.004,.018)
      })
      cyl(steel,.211,.715,.461,.011,.012,H)
    })
  })
}
