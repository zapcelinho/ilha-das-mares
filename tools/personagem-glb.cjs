// Uso: node tools/personagem-glb.cjs <glb do Meshy com esqueleto> <pasta com cor.jpg e normal.jpg> <saída .glb> [animações a tirar, separadas por vírgula]
// As texturas (1024 px JPEG) são as do próprio modelo, redimensionadas antes (ver docs/TECNICO.md).
// Rigged Meshy GLB → light game GLB: puts in the colour/normal textures (replacing any embedded ones),
// keeps only rotation tracks (plus the hips translation), drops scale tracks and tangents; repacks the binary buffer.
const fs=require('fs');const [,,src,dir,out,dropClips='']=process.argv;
const b=fs.readFileSync(src);const len=b.readUInt32LE(12);const j=JSON.parse(b.slice(20,20+len).toString());const bin=b.slice(20+len+8);
const hips=j.nodes.findIndex(n=>/Hips$/.test(n.name||''));
const drop=new Set(dropClips.split(',').filter(Boolean));
j.animations=(j.animations||[]).filter(a=>!drop.has(a.name));
for(const m of j.meshes)for(const p of m.primitives)delete p.attributes.TANGENT; // three derives them for the normal map
for(const a of j.animations){
  const keep=a.channels.filter(c=>c.target.path==='rotation'||(c.target.path==='translation'&&c.target.node===hips));
  const used=[...new Set(keep.map(c=>c.sampler))];const remap=new Map(used.map((s,i)=>[s,i]));
  a.samplers=used.map(s=>a.samplers[s]);a.channels=keep.map(c=>({...c,sampler:remap.get(c.sampler)}));
}
// which accessors are still referenced
const usedAcc=new Set();
for(const m of j.meshes)for(const p of m.primitives){Object.values(p.attributes).forEach(x=>usedAcc.add(x));if(p.indices!=null)usedAcc.add(p.indices)}
for(const s of j.skins)usedAcc.add(s.inverseBindMatrices);
for(const a of j.animations)for(const s of a.samplers){usedAcc.add(s.input);usedAcc.add(s.output)}
const accRemap=new Map();const accs=[];const views=[];const parts=[];let off=0;
const push=(buf,extra={})=>{const pad=(4-(buf.length%4))%4;views.push({buffer:0,byteOffset:off,byteLength:buf.length,...extra});parts.push(buf,Buffer.alloc(pad));off+=buf.length+pad;return views.length-1};
j.accessors.forEach((a,i)=>{if(!usedAcc.has(i))return;const bv=j.bufferViews[a.bufferView];const o=(bv.byteOffset||0)+(a.byteOffset||0);
  const comp={5126:4,5125:4,5123:2,5121:1}[a.componentType];const n={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[a.type];
  const stride=bv.byteStride||comp*n;if(stride!==comp*n)throw new Error('strided accessor '+i);
  const extra={};if(bv.target)extra.target=bv.target;
  const v=push(bin.slice(o,o+a.count*comp*n),extra);accRemap.set(i,accs.length);accs.push({...a,bufferView:v,byteOffset:0});});
const R=(x)=>accRemap.get(x);
for(const m of j.meshes)for(const p of m.primitives){for(const k in p.attributes)p.attributes[k]=R(p.attributes[k]);if(p.indices!=null)p.indices=R(p.indices);p.material=0}
for(const s of j.skins)s.inverseBindMatrices=R(s.inverseBindMatrices);
for(const a of j.animations)for(const s of a.samplers){s.input=R(s.input);s.output=R(s.output)}
j.accessors=accs;
j.images=[{bufferView:push(fs.readFileSync(dir+'/normal.jpg')),mimeType:'image/jpeg',name:'normal'},{bufferView:push(fs.readFileSync(dir+'/cor.jpg')),mimeType:'image/jpeg',name:'cor'}];
j.samplers=[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497}];
j.textures=[{sampler:0,source:0},{sampler:0,source:1}];
j.materials=[{name:'Explorador',normalTexture:{index:0},pbrMetallicRoughness:{baseColorTexture:{index:1},metallicFactor:0,roughnessFactor:0.8}}];
j.bufferViews=views;const bb=Buffer.concat(parts);j.buffers=[{byteLength:bb.length}];
let js=Buffer.from(JSON.stringify(j));js=Buffer.concat([js,Buffer.alloc((4-js.length%4)%4,0x20)]);
const h=Buffer.alloc(12);h.write('glTF');h.writeUInt32LE(2,4);h.writeUInt32LE(12+8+js.length+8+bb.length,8);
const c=(buf,t)=>{const x=Buffer.alloc(8);x.writeUInt32LE(buf.length,0);x.write(t,4);return Buffer.concat([x,buf])};
fs.writeFileSync(out,Buffer.concat([h,c(js,'JSON'),c(bb,'BIN\0')]));console.log(out,fs.statSync(out).size,'anims',j.animations.map(a=>a.name+':'+a.channels.length).join(' '));
