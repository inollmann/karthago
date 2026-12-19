// Renders every object in its own colour from several hundred views and stores the largest
// number of pixels each object ever covers (vis.json).
import {start,head} from './harness.mjs'; import {writeFileSync} from 'node:fs'; import {ROOMS,SCALE} from './config.mjs';
const {p,close}=await start(head+`
window.run=async(file,ROOMS,SCALE)=>{ const U=1/SCALE/100; /* model units per centimetre */ const g=await loader.loadAsync(file); const S=1200; const r=new THREE.WebGLRenderer({antialias:false}); r.setSize(S,S,false); r.outputColorSpace=THREE.LinearSRGBColorSpace;
 const rt=new THREE.WebGLRenderTarget(S,S); const sc=new THREE.Scene(); sc.add(g.scene); g.scene.updateMatrixWorld(true);
 const ms=[]; const rooms={}; g.scene.traverse(o=>{ if(o.isMesh){ const m=o.material; const tr=m.transparent||m.transmission>0||m.alphaTest>0; const i=ms.length+1; ms.push([o.name,tr]);
   o.material=new THREE.MeshBasicMaterial({color:new THREE.Color().setRGB((i&255)/255,(i>>8)/255,0,THREE.LinearSRGBColorSpace),side:m.side,depthWrite:!tr}); if(tr){o.renderOrder=1; o.material.transparent=true;} }});
 const box=new THREE.Box3().setFromObject(g.scene); const c=box.getCenter(new THREE.Vector3());
 for(const {id,rect:[x0,z0,x1,z1]} of ROOMS)rooms[id]=new THREE.Box3(new THREE.Vector3(x0,0,z0).divideScalar(SCALE),new THREE.Vector3(x1,0,z1).divideScalar(SCALE)); const views=[]; const D=Math.PI/180; const orb=(t,d,els,n,fov)=>{for(const e of els)for(let k=0;k<n;k++){const a=k*2*Math.PI/n+e;views.push([t.clone().add(new THREE.Vector3(Math.cos(a)*Math.cos(e*D),Math.sin(e*D),Math.sin(a)*Math.cos(e*D)).multiplyScalar(d*U)),t,fov]);}};
 orb(new THREE.Vector3(c.x,0,c.z),box.getSize(new THREE.Vector3()).length()/U*0.85,[15,30,45,60,80],12,50);
 for(const k in rooms){const t=rooms[k].getCenter(new THREE.Vector3()); t.y=60*U; orb(t,380,[12,28,45,62,85],10,50); orb(t,230,[35,60],10,55); const e=t.clone();e.y=165*U; for(let a=0;a<10;a++){const q=a*Math.PI/5;for(const dy of[-.9,-.25])views.push([e,e.clone().add(new THREE.Vector3(Math.cos(q),dy,Math.sin(q))),80]);}}
 const best=new Uint32Array(ms.length+1), buf=new Uint8Array(S*S*4); const t0=performance.now();
 for(const [pos,t,fov] of views){const cam=new THREE.PerspectiveCamera(fov,1,2*U,20000*U);cam.position.copy(pos);cam.lookAt(t); r.setRenderTarget(rt); r.render(sc,cam); r.readRenderTargetPixels(rt,0,0,S,S,buf); const n=new Uint32Array(ms.length+1); for(let i=0;i<buf.length;i+=4){const id=buf[i]+(buf[i+1]<<8); if(id<n.length)n[id]++;} for(let i=1;i<n.length;i++)if(n[i]>best[i])best[i]=n[i]; }
 return {views:views.length,ms:performance.now()-t0,box:[box.min.toArray(),box.max.toArray()],rooms:Object.fromEntries(Object.entries(rooms).map(([k,b])=>[k,[b.min.toArray(),b.max.toArray()]])),vis:ms.map((m,i)=>[m[0],best[i+1],m[1]])}; };
window.ready=1;</script>`);
await p.waitForFunction(()=>window.ready); const R=await p.evaluate(({f,rooms,scale})=>window.run(f,rooms,scale),{f:process.argv[2],rooms:ROOMS,scale:SCALE}); writeFileSync('.work/vis.json',JSON.stringify(R)); await close();
console.log(R.views,'views',(R.ms/1000).toFixed(0)+'s',JSON.stringify(R.box),JSON.stringify(R.rooms));
const v=R.vis; for(const l of [1,4,10,25,60,150]) console.log('<',l,'px:',v.filter(x=>x[1]<l).length);
console.log(v.filter(x=>x[1]<25&&!/^(circle|cube|plane)\d/.test(x[0])).map(x=>x[0]+':'+x[1]).join(' '));
