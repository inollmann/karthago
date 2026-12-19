// static server + headless page with three.js; exports open(page)
import http from 'node:http'; import { readFile } from 'node:fs/promises'; import path from 'node:path';
import { chromium } from 'playwright'; import { fileURLToPath } from 'node:url';
const T=fileURLToPath(new URL('../../node_modules/three',import.meta.url));
const mime={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.wasm':'application/wasm','.glb':'model/gltf-binary'};
export async function start(html,vp={width:1000,height:1000}){
 const srv=http.createServer(async(q,r)=>{ const u=q.url.split('?')[0]; try{
  if(u==='/'){r.setHeader('content-type','text/html');return r.end(html);}
  const f=u.startsWith('/three/')?T+u.slice(6):path.join(process.cwd(),u); const b=await readFile(f); r.setHeader('content-type',mime[path.extname(f)]||'application/octet-stream'); r.end(b);}catch{r.statusCode=404;r.end();}});
 await new Promise(r=>srv.listen(0,r)); const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const p=await b.newPage({viewport:vp}); p.on('console',m=>console.log('[page]',m.text())); p.on('pageerror',e=>console.log('[err]',e.message));
 await p.goto(`http://localhost:${srv.address().port}/`); return {p,close:async()=>{await b.close();srv.close();}}; }
export const head=`<!doctype html><body style="margin:0"><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/":"/three/"}}</script><script type="module">
import * as THREE from 'three'; import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'; import {DRACOLoader} from 'three/examples/jsm/loaders/DRACOLoader.js'; import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js'; import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js';
const dl=new DRACOLoader().setDecoderPath('/three/examples/jsm/libs/draco/gltf/'); const loader=new GLTFLoader().setDRACOLoader(dl).setMeshoptDecoder(MeshoptDecoder);
`;
