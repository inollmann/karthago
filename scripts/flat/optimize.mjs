/*
 * Shrinks the flat model without changing how it looks:
 * drop objects that are never visible, simplify meshes (0.35 cm error), pack
 * small textures into an atlas, join everything static, compress.
 * Objects that Karthago or another dashboard addresses by name stay separate
 * (see config.mjs).
 */
import { makeIO } from './lib.mjs'; import { KEEP, DETAIL, GLASS, SCALE } from './config.mjs'; import { readFileSync, statSync } from 'node:fs'; import sharp from 'sharp';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
import { weld, simplifyPrimitive, join, dedup, prune, palette, draco, meshopt, textureCompress, unpartition, transformPrimitive } from '@gltf-transform/functions';
const [,, IN, OUT_MESHOPT, OUT_DRACO] = process.argv;
const MIN_PX=4, ERR=0.0035/SCALE; // 0.35 cm
const norm=n=>n.replace(/\s/g,'_').replace(/[\[\].:\/]/g,'');
const io=await makeIO(); await MeshoptSimplifier.ready; const doc=await io.read(IN); const root=doc.getRoot(); const scene=root.listScenes()[0];
const vis=new Map(JSON.parse(readFileSync('.work/vis.json')).vis.map(v=>[v[0],v[1]]));
const stat=l=>{let t=0,p=0;for(const n of root.listNodes())for(const q of n.getMesh()?.listPrimitives()??[]){p++;t+=(q.getIndices()??q.getAttribute('POSITION')).getCount()/3;}console.log(l,'prims',p,'tris',Math.round(t),'mats',root.listMaterials().length,'tex',root.listTextures().length);};
stat('in');
for(const n of root.listNodes()){const k=norm(n.getName()); if(!vis.has(k))throw new Error('no visibility for '+k); if(!KEEP.test(k)&&vis.get(k)<MIN_PX)n.dispose();}
await doc.transform(prune(),dedup(),weld()); stat('visible only');
// one mesh per node, so materials can be edited per node
const isKeep=n=>KEEP.test(norm(n.getName()));
const keepMats=new Set(); for(const n of root.listNodes())if(isKeep(n))for(const p of n.getMesh()?.listPrimitives()??[]){ if(p.getMaterial())keepMats.add(p.getMaterial()); }
// a material shared by both groups is cloned for the static group
const clone=new Map(); for(const n of root.listNodes())if(!isKeep(n))for(const p of n.getMesh().listPrimitives()){const m=p.getMaterial(); if(m&&keepMats.has(m)){ if(!clone.has(m))clone.set(m,m.clone()); p.setMaterial(clone.get(m)); }}
for(const m of root.listMaterials()){
  const t=m.getExtension('KHR_materials_transmission')?.getTransmissionFactor()??0; const keep=keepMats.has(m);
  // transmission needs an extra full render pass every frame; plain blending looks close enough
  if(t>0){ if(GLASS.test(m.getName())){} else if(m.getAlphaMode()==='OPAQUE'){ const c=m.getBaseColorFactor(); m.setAlphaMode('BLEND').setBaseColorFactor([c[0],c[1],c[2],keep?0.5:0.35]); } m.setExtension('KHR_materials_transmission',null); }
  for(const e of ['KHR_materials_clearcoat','KHR_materials_sheen','KHR_materials_specular','KHR_materials_ior'])m.setExtension(e,null);
  m.setNormalTexture(null).setOcclusionTexture(null);
  if(!keep&&m.getMetallicRoughnessTexture()){const st=await sharp(Buffer.from(m.getMetallicRoughnessTexture().getImage())).toColourspace('srgb').stats(); const ch=st.channels,g=ch[1]??ch[0],b=ch[2]??ch[0]; if(b.stdev>25&&m.getMetallicFactor()>0.4)continue; /* partly mirrored: keep the map */ m.setRoughnessFactor(m.getRoughnessFactor()*g.mean/255).setMetallicFactor(m.getMetallicFactor()*b.mean/255).setMetallicRoughnessTexture(null);}
}
// simplify with an absolute error bound
for(const n of root.listNodes())for(const p of n.getMesh()?.listPrimitives()??[]){ if(DETAIL.test(norm(n.getName()))||(p.getMaterial()?.getAlphaMode()==='BLEND'&&p.getMaterial().getBaseColorTexture()))continue; const a=p.getAttribute('POSITION'); const mn=a.getMin([]),mx=a.getMax([]); const s=Math.max(...mx.map((v,i)=>v-mn[i])); simplifyPrimitive(p,{simplifier:MeshoptSimplifier,ratio:0,error:Math.min(0.03,ERR/s),lockBorder:false});}
stat('simplified');
// atlas for static textured materials
const prims=[]; for(const n of root.listNodes())if(!isKeep(n))for(const p of n.getMesh().listPrimitives())prims.push([n,p]);
const byMat=new Map(); for(const [n,p] of prims){const m=p.getMaterial(); if(!m||!m.getBaseColorTexture())continue; const info=m.getBaseColorTextureInfo(); if(!byMat.has(m))byMat.set(m,{p:[],ok:true,px:0}); const e=byMat.get(m); e.p.push(p); e.px=Math.max(e.px,vis.get(norm(n.getName()))); const set='TEXCOORD_'+info.getTexCoord(); const uv=p.getAttribute(set); const tf=info.getExtension('KHR_texture_transform'); e.set=set; e.tf=tf; if(!uv){e.ok=false;continue;}
  const v=[]; let mi=[1e9,1e9],ma=[-1e9,-1e9]; for(let i=0;i<uv.getCount();i++){uv.getElement(i,v); for(const k of[0,1]){mi[k]=Math.min(mi[k],v[k]);ma[k]=Math.max(ma[k],v[k]);}} if(tf)e.ok=false;
  // allow whole-tile offsets
  p.__off=[Math.floor(mi[0]+1e-3),Math.floor(mi[1]+1e-3)]; if(ma[0]-p.__off[0]>1.002||ma[1]-p.__off[1]>1.002)e.ok=false; }
const groups={OPAQUE:[],MASK:[]}; let solo=0;
for(const [m,e] of byMat){ const img=Buffer.from(m.getBaseColorTexture().getImage()); const st=await sharp(img).stats(); const a=st.channels[3]; const realAlpha=m.getAlphaMode()!=='OPAQUE'&&a&&a.min<250; if(m.getAlphaMode()==='BLEND'&&!realAlpha&&m.getAlpha()>0.95)m.setAlphaMode('OPAQUE');
  const {width,height}=await sharp(img).metadata(); const big=Math.max(width,height)>=1024; if(!e.ok||big||realAlpha||m.getMetallicRoughnessTexture()||m.getMetallicFactor()>0.4||e.px>60000){solo++;continue;} groups[realAlpha?'MASK':'OPAQUE'].push({m,e,img}); }
console.log('atlas opaque',groups.OPAQUE.length,'mask',groups.MASK.length,'not atlasable',solo);
const buf=root.listBuffers()[0];
for(const [mode,list] of Object.entries(groups)){ if(!list.length)continue;
  list.sort((a,b)=>b.e.px-a.e.px); const W=2048; // big visible surfaces get 512, the rest 256/128
  const size=i=>mode==='OPAQUE'?(i<8?512:i<50?256:128):(i<3?512:i<14?256:128);
  let x=0,y=0,h=0; const comp=[],cells=[]; list.forEach((it,i)=>{const s=size(i); if(x+s>W){x=0;y+=h;h=0;} if(h===0)h=s; cells.push([x,y,s]); x+=s;}); const H=2**Math.ceil(Math.log2(y+h));
  for(let i=0;i<list.length;i++){const [cx,cy,s]=cells[i],pad=4,{m,img}=list[i]; const f=m.getBaseColorFactor().map(v=>v<=0?0:Math.pow(v,1/2.2)); let q=sharp(img).ensureAlpha().resize(s-2*pad,s-2*pad,{fit:'fill'}); const rw=await q.raw().toBuffer({resolveWithObject:true}); const nc=rw.info.channels,np=rw.info.width*rw.info.height; const data=Buffer.alloc(np*4); for(let k=0;k<np;k++){const g=nc<3; data[4*k]=rw.data[nc*k];data[4*k+1]=rw.data[nc*k+(g?0:1)];data[4*k+2]=rw.data[nc*k+(g?0:2)];data[4*k+3]=nc===4?rw.data[nc*k+3]:nc===2?rw.data[nc*k+1]:255;} const info={width:rw.info.width,height:rw.info.height,channels:4}; for(let k=0;k<data.length;k+=4){data[k]*=f[0];data[k+1]*=f[1];data[k+2]*=f[2];}
    comp.push({input:await sharp(data,{raw:info}).extend({top:pad,bottom:pad,left:pad,right:pad,extendWith:'copy'}).png().toBuffer(),left:cx,top:cy}); }
  const png=await sharp({create:{width:W,height:H,channels:4,background:{r:128,g:128,b:128,alpha:mode==='MASK'?0:1}}}).composite(comp).png().toBuffer();
  const tex=doc.createTexture('atlas_'+mode.toLowerCase()).setURI('atlas_'+mode.toLowerCase()+'.png').setImage(mode==='MASK'?png:await sharp(png).removeAlpha().png().toBuffer()).setMimeType('image/png');
  const mat=doc.createMaterial('atlas_'+mode.toLowerCase()).setBaseColorTexture(tex).setMetallicFactor(0).setRoughnessFactor(0.7).setDoubleSided(true); if(mode==='MASK')mat.setAlphaMode('MASK').setAlphaCutoff(0.4);
  list.forEach(({e},i)=>{const [cx,cy,s]=cells[i],pad=4; for(const p of e.p){const uv=p.getAttribute(e.set); const arr=new Float32Array(uv.getCount()*2),v=[]; for(let k=0;k<uv.getCount();k++){uv.getElement(k,v); arr[2*k]=(cx+pad+Math.min(1,Math.max(0,v[0]-p.__off[0]))*(s-2*pad))/W; arr[2*k+1]=(cy+pad+Math.min(1,Math.max(0,v[1]-p.__off[1]))*(s-2*pad))/H;}
    for(const sem of p.listSemantics())if(sem.startsWith('TEXCOORD'))p.setAttribute(sem,null); p.setAttribute('TEXCOORD_0',doc.createAccessor().setType('VEC2').setArray(arr).setBuffer(buf)); p.setMaterial(mat);} });
}
// untextured static materials -> flat vertex colours would lose roughness, so use a palette texture
const keepNodes=new Set(root.listNodes().filter(isKeep));
for(const [n,p] of prims){const m=p.getMaterial(); if(m&&!m.getBaseColorTexture()&&m.getAlphaMode()==='OPAQUE'){m.setDoubleSided(true); for(const s of p.listSemantics())if(s.startsWith('TEXCOORD')||s==='COLOR_0')p.setAttribute(s,null);} if(p.getAttribute('TANGENT'))p.setAttribute('TANGENT',null);}
await doc.transform(prune({keepAttributes:false}),dedup());
// detach kept nodes while palette+join run so they are untouched
const held=[...keepNodes]; for(const n of held)scene.removeChild(n);
const keepTexMats=new Set(); for(const n of held)for(const p of n.getMesh()?.listPrimitives()??[])keepTexMats.add(p.getMaterial());
{ // manual palette (gltf-transform's would also touch kept materials)
  const stat2=scene.listChildren(); const key=new Map(); for(const n of stat2)for(const p of n.getMesh().listPrimitives()){const m=p.getMaterial(); if(!m||m.getBaseColorTexture()||m.getAlphaMode()!=='OPAQUE')continue; const c=m.getBaseColorFactor(),k=[...c.slice(0,3).map(v=>Math.round(Math.pow(Math.max(v,0),1/2.2)*255)),Math.round(m.getRoughnessFactor()*20),Math.round(m.getMetallicFactor()*20)].join(); if(!key.has(k))key.set(k,{c,r:m.getRoughnessFactor(),m:m.getMetallicFactor(),p:[]}); key.get(k).p.push(p);}
  if(key.size){ const N=Math.ceil(Math.sqrt(key.size)),B=4,S=N*B; const col=Buffer.alloc(S*S*3),mr=Buffer.alloc(S*S*3); const mat=doc.createMaterial('palette').setDoubleSided(true).setMetallicFactor(1).setRoughnessFactor(1);
  const srgb=v=>{v=Math.min(1,Math.max(0,v));return Math.round(255*(v<=.0031308?v*12.92:1.055*Math.pow(v,1/2.4)-.055));}; let i=0;
  for(const e of key.values()){const X=i%N,Y=Math.floor(i/N);i++; for(let y=0;y<B;y++)for(let x=0;x<B;x++){const o=((Y*B+y)*S+X*B+x)*3; col[o]=srgb(e.c[0]);col[o+1]=srgb(e.c[1]);col[o+2]=srgb(e.c[2]); mr[o]=0;mr[o+1]=Math.round(e.r*255);mr[o+2]=Math.round(e.m*255);} for(const p of e.p){const n=p.getAttribute('POSITION').getCount(),a=new Float32Array(n*2); for(let k=0;k<n;k++){a[2*k]=(X+.5)/N;a[2*k+1]=(Y+.5)/N;} p.setAttribute('TEXCOORD_0',doc.createAccessor().setType('VEC2').setArray(a).setBuffer(buf)).setMaterial(mat);} }
  const T=(b,n)=>sharp(b,{raw:{width:S,height:S,channels:3}}).png().toBuffer().then(x=>doc.createTexture(n).setURI(n+'.png').setImage(x).setMimeType('image/png')); mat.setBaseColorTexture(await T(col,'palette_color')).setMetallicRoughnessTexture(await T(mr,'palette_mr')); for(const inf of [mat.getBaseColorTextureInfo(),mat.getMetallicRoughnessTextureInfo()])inf.setMagFilter(9728).setMinFilter(9728); console.log('palette entries',key.size); } }
await doc.transform(join({keepNamed:false,keepMeshes:false,cleanup:false})); scene.listChildren().forEach(n=>{if(!n.getMesh()||!n.getMesh().listPrimitives().length)n.dispose();}); scene.listChildren().forEach((n,i)=>{n.setName('statisch_'+(n.getMesh().listPrimitives()[0].getMaterial()?.getName()||'mat').replace(/\W+/g,'_')+'_'+i);n.getMesh().setName(n.getName());});
for(const n of held)scene.addChild(n);
await doc.transform(prune(),dedup()); stat('merged');
const floor=/boden|atlas/; 
for(const t of root.listTextures())if(!t.getURI())t.setURI((t.getName()||'tex')+'.img');
await doc.transform(textureCompress({encoder:sharp,targetFormat:'webp',resize:[1024,1024],quality:85,pattern:/^(?!palette|atlas).*$/}),textureCompress({encoder:sharp,targetFormat:'webp',quality:82,pattern:/^atlas/}));
const bad=root.listNodes().filter(n=>[...n.getTranslation(),...n.getRotation().slice(0,3)].some(v=>Math.abs(v)>1e-6)||n.getScale().some(v=>Math.abs(v-1)>1e-6)); console.log('non-identity nodes',bad.length);
for(const n of root.listNodes())for(const p of n.getMesh()?.listPrimitives()??[])if(n.getMesh().listPrimitives().length>1)console.log('multi-prim',n.getName());
for(const e of root.listExtensionsUsed())if(/draco|meshopt/i.test(e.extensionName))e.dispose();
const bin=await io.writeBinary(doc); // uncompressed copy so each encoding starts clean
if(OUT_DRACO){ const a=await io.readBinary(bin); await a.transform(draco({quantizePosition:14,quantizeNormal:10,quantizeTexcoord:14})); await io.write(OUT_DRACO,a); }
const b=await io.readBinary(bin); await b.transform(meshopt({encoder:MeshoptEncoder,level:'medium',quantizePosition:16,quantizeTexcoord:14})); await io.write(OUT_MESHOPT,b);
for(const f of[OUT_MESHOPT,OUT_DRACO].filter(Boolean))console.log(f,(statSync(f).size/1e6).toFixed(2),'MB');
