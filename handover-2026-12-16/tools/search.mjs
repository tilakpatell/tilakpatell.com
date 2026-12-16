const qs={'microverse-battery':'rick and morty microverse battery','butter-robot':'rick and morty butter robot','cable-box':'rick and morty interdimensional cable','ricks-flask':'rick sanchez flask','mega-seeds':'rick and morty mega seeds','neutrino-bomb':'rick and morty neutrino bomb','death-crystal':'rick and morty crystal','meeseeks-box':'meeseeks box','freeze-ray':'rick and morty freeze ray','dog-helmet':'rick and morty snuffles helmet','szechuan-sauce':'szechuan sauce','plumbus':'plumbus','portal-fluid':'rick and morty portal fluid','space-cruiser':'rick and morty space cruiser ship'};
const out={};
for(const [k,q] of Object.entries(qs)){
  const u='https://api.sketchfab.com/v3/search?type=models&downloadable=true&count=6&sort_by=-likeCount&q='+encodeURIComponent(q);
  const r=await fetch(u,{headers:{Authorization:'Token proxy-injected'}});
  if(!r.ok){console.log(k,'HTTP',r.status);continue}
  const j=await r.json();
  out[k]=j.results.map(m=>({uid:m.uid,name:m.name,by:m.user?.username,lic:m.license?.slug??m.license?.label,faces:m.faceCount,likes:m.likeCount,tex:m.archives?.glb?.textureMaxResolution??null,thumb:m.thumbnails?.images?.sort((a,b)=>b.width-a.width).find(i=>i.width<=720)?.url}));
  console.log('## '+k);for(const m of out[k])console.log(' ',m.uid.slice(0,8),'|',m.name.slice(0,48),'|',m.by,'|',m.lic,'|',m.faces,'f |',m.likes,'likes | tex',m.tex);
}
(await import('node:fs')).writeFileSync('results.json',JSON.stringify(out,null,1));
