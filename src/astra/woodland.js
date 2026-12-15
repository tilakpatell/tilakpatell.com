import {elevated} from './elevate.js'
// Growth forms reflect representative architecture and site preferences.
// https://www.nps.gov/articles/aps-v5-i1-c2.htm
// https://www.fs.usda.gov/database/feis/pdfs/other/NatureServe_2013.pdf
// https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/pruning-trees-and-shrubs
// Name, leader height, stem radius, scaffold length, live crown start,
// limbs, leaf map, branching pattern, linear foliage tint.
export const treeForms=[
 ['Black spruce',16.8,.221,2.41,.13,43,'pine','spire',[.51,.66,.47]],
 ['White spruce',14.6,.28,3.22,.21,42,'pine','cone',[.63,.78,.68]],
 ['Red oak',12.6,.41,4.63,.31,19,'oak','dome',[.91,.94,.63]],
 ['Ash',11.7,.29,3.54,.26,18,'ash','ascending',[.83,.97,.74]],
 ['Alpine fir',10.2,.246,2.99,.074,37,'pine','tier',[.49,.69,.65]],
 ['White pine',22.5,.43,4.31,.47,33,'pine','whorl',[.74,.92,.69]],
 ['Scots pine',13.9,.356,3.86,.54,23,'pine','umbrella',[.78,.86,.55]],
 ['Paper birch',12.7,.168,2.63,.23,19,'ash','clump',[1.03,1.12,.66]],
 ['Aspen',15.1,.203,2.44,.43,21,'ash','column',[1.12,1.19,.73]],
 ['Maple',10.6,.33,4.24,.2,20,'oak','dome',[.98,.93,.58]],
 ['Willow',8.7,.33,4.95,.27,16,'ash','weeping',[.79,1.05,.63]],
 ['Swamp cypress',17.7,.47,3.52,.34,27,'pine','swamp',[.69,.89,.44]],
 ['Coastal pine',8.6,.28,3.58,.21,20,'pine','windswept',[.72,.79,.51]],
 ['Cedar',23.8,.61,4.28,.18,41,'pine','tier',[.56,.81,.51]],
 ['Bald cypress',22.3,.55,4.26,.49,28,'pine','swamp',[.81,.99,.52]],
 ['Pond cypress',7.7,.253,2.17,.29,18,'pine','swamp',[.92,1.07,.58]],
 ['Water tupelo',13.3,.47,4.21,.24,17,'ash','swamp',[.77,.98,.61]],
 ['Live oak',9.8,.53,5.69,.24,16,'oak','dome',[.72,.91,.61]]
].map(([name,height,trunk,spread,foot,count,texture,shape,color])=>
 ({name,height,trunk,spread,foot,count,texture,shape,color,conifer:texture==='pine'}))
// Elevation 'plants': no form drawn short of its kind. Each species' mature
// height in metres, low end to high (USDA Forest Service, Silvics of North
// America, Agriculture Handbook 654; Scots pine the common European range).
export const TRUE_HEIGHT={'Black spruce':[9,20],'White spruce':[15,30],'Red oak':[20,30],'Ash':[18,30],'Alpine fir':[12,30],
 'White pine':[24,45],'Scots pine':[18,35],'Paper birch':[15,24],'Aspen':[12,25],'Maple':[18,30],'Willow':[9,20],
 'Swamp cypress':[25,40],'Coastal pine':[6,15],'Cedar':[12,60],'Bald cypress':[25,40],'Pond cypress':[15,25],
 'Water tupelo':[20,30],'Live oak':[12,20]}
// The tallest a stand grows a form (grove.js: Earth's gravity, a full wood
// term), which is the height the photoreal judge holds against the range.
export const TALLEST_STATURE=1.16
// A form's height is its kind's at an ordinary stand on an Earth-like world,
// and a planting scatters its trees from 0.37 to 1.28 of it (grove.js), so a
// form under its kind's low end is raised to it: the stand's tallest then
// stand inside the true range and its mean is a growing wood, not a model
// of one. Stem and limbs grow with it as a tree's do (width as height^0.7).
export function trueToKind(form){
 const want=TRUE_HEIGHT[form.name][0]
 if(!(form.height<want))return form
 const k=want/form.height,w=k**.7
 return {...form,height:want,trunk:form.trunk*w,spread:form.spread*w}
}
// How much taller the far canopy cards stand for the same change
// (canopy.js), by the kind of stand a card is drawn for: the mean of the
// raised heights over the mean of the old.
function lift(pick){
 const forms=treeForms.filter(pick),sum=list=>list.reduce((n,f)=>n+f.height,0)
 return sum(forms.map(trueToKind))/sum(forms)
}
export const KIND_LIFT={
 broad:lift(f=>!f.conifer&&f.shape!=='swamp'),
 needle:lift(f=>f.conifer&&f.shape!=='swamp'),
 swamp:lift(f=>f.shape==='swamp')}
if(elevated('plants'))for(let i=0;i<treeForms.length;i++)treeForms[i]=trueToKind(treeForms[i])

export function woodlandSpecies(biome,pine,moisture,alpine,patch,select,mix){
 if(biome==='wetland')return mix<.29?11:mix<.78?10:7
 if(biome==='coast')return mix<.78?12:6
 const needles=Math.min(.91,Math.max(.04,pine+.27*(patch-.5)))
 if(select<needles){
  if(alpine>.58&&mix<.72)return 4
  if(moisture<.51&&mix<.49)return 6
  if(moisture>.64&&patch>.53&&mix<.31)return 13
  if(biome==='taiga')return mix<.43?0:mix<.75?1:mix<.91?4:5
  return mix<.29?5:mix<.49?0:mix<.76?1:mix<.87?6:13
 }
 if(biome==='taiga')return mix<.56?7:8
 if(patch>.79)return mix<.71?8:7
 if(moisture>.74&&mix<.14)return 10
 return mix<.23?7:mix<.39?8:mix<.59?3:mix<.77?9:2
}

// The taller cypress strands occupy shallow water. Deeper sloughs open
// out, with stunted pond cypress on their margins. In sawgrass, hardwood
// hammocks are restricted to islands of slightly elevated ground.
// https://www.nps.gov/ever/learn/nature/cypress.htm
// https://www.nps.gov/bicy/learn/education/cypress-swamps.htm
export function marshForm(type,elevation,patch,pick,density){
 if(!Number.isFinite(elevation))return null
 const dry=elevation>.16
 if(type==='glades'){
  const island=Math.min(1,Math.max(0,(elevation-.064)*2.24))
  const dwarf=elevation>-.21&&elevation<.19&&patch>.68
  if(density>(dwarf?.072:0)+island*(.38+.46*patch))return null
  return dry?{species:pick<.42?17:pick<.72?16:pick<.84?10:15,stretch:.89}:
             {species:15,stretch:.72}
 }
 const strand=Math.min(1,Math.max(0,(.55+elevation)*3.36))
 if(density>strand*(.35+.54*patch))return null
 if(dry)return {species:pick<.32?17:pick<.47?10:pick<.76?16:11,stretch:.9}
 const flooded=Math.min(1,Math.max(0,-elevation*2.12))
 const species=pick<.26*(1-flooded)?15:pick<.49?11:pick<.85?14:16
 return {species,stretch:.76+.46*flooded}
}

// Seven-vertex leaf sprays keep the original alpha cutout, but raise
// the central vein, twist the outer leaflets and turn the tips down.
// The two broad faces then catch the star at different angles.
export function foldedSpray(point,indices,p,end,across,width,color){
 const axis=end.clone().sub(p).normalize()
 const side=across.clone().projectOnPlane(axis).normalize()
 const normal=axis.clone().cross(side)
 if(normal.y<0)normal.negate()
 const bend=Math.sin(11.7*p.x+5.31*end.y-8.1*end.z)
 const mid=p.clone().lerp(end,.51).addScaledVector(normal,width*(.11+.047*bend))
 const tip=end.clone().addScaledVector(normal,-width*(.048-.035*bend))
 const vertex=(at,x,y,u,v,shade)=>point(at.clone().addScaledVector(side,x*width)
    .addScaledVector(normal,y*width),u,v,color.map(c=>c*shade))
 const k=vertex(p,-.47,0,0,0,.66)
 vertex(p,.47,0,1,0,.68)
 vertex(mid,-.51,-.067-.047*bend,0,.51,.91)
 vertex(mid,0,.017,.5,.51,1.11)
 vertex(mid,.51,-.067+.047*bend,1,.51,.95)
 vertex(tip,-.42,-.14*bend,0,1,1.04)
 vertex(tip,.42,.14*bend,1,1,1.19)
 indices.push(k,k+1,k+3,k,k+3,k+2,k+1,k+4,k+3,k+2,k+3,k+5,k+3,k+4,k+6,k+3,k+6,k+5)
}
