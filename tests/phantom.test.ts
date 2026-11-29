import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gunzipSync } from 'fflate';
import { readFile } from 'node:fs/promises';
import { makePhantom, SIZE, TISSUES, signal, intensity, nifti, voxelAt, phantomFiles } from '../src/phantom';

test('Colab inputs are exactly the website’s generated synthetic NIfTI anatomy',async()=>{
 for(const [kind,file] of Object.entries(phantomFiles(makePhantom()))){
  const bundled=await readFile(new URL(`../colab/phantom-${kind}.nii.gz`,import.meta.url));
  assert.deepEqual(gunzipSync(bundled),gunzipSync(new Uint8Array(await file.arrayBuffer())));
 }
});

test('original phantom has air, body and all designed organ labels',()=>{
 const volume=makePhantom();
 assert.equal(volume.length,SIZE**3);
 assert.deepEqual([...new Set(volume)].sort((a,b)=>a-b),TISSUES.map((_,i)=>i));
 assert.equal(volume[0],0);
});
test('RAS anatomy places liver right of spleen and vertebrae posterior to aorta',()=>{
 const volume=makePhantom();
 const centers=(label:number)=>{
  let x=0,y=0,count=0;
  volume.forEach((value,index)=>{if(value===label){x+=index%SIZE;y+=Math.floor(index/SIZE)%SIZE;count++;}});
  return [x/count,y/count];
 };
 assert(centers(3)[0]>centers(4)[0],'Liver must be patient-right of spleen');
 assert(centers(7)[1]<centers(6)[1],'Spine must be posterior to aorta');
});
test('CT and MR visibly distinguish bone, fat and fluid without changing anatomy',()=>{
 assert(signal(7,'ct')>signal(2,'ct'));
 assert(intensity(2,'t1')>intensity(8,'t1'));
 assert(intensity(8,'t2')>intensity(1,'t2'));
 for(const mode of ['ct','t1','t2'] as const)for(let i=0;i<TISSUES.length;i++){
  assert(Number.isFinite(signal(i,mode)));
  assert(intensity(i,mode)>=0 && intensity(i,mode)<=1);
 }
});
test('NIfTI roundtrip retains x-fastest volume, geometry, datatype and labels',()=>{
 const data=makePhantom(),bytes=gunzipSync(nifti(data)),h=new DataView(bytes.buffer);
 assert.equal(h.getInt32(0,true),348);
 assert.equal(h.getInt16(40,true),3);
 for(const offset of [42,44,46])assert.equal(h.getInt16(offset,true),SIZE);
 for(const offset of [80,84,88])assert.equal(h.getFloat32(offset,true),4);
 assert.equal(h.getInt16(70,true),2);
 assert.equal(h.getInt16(72,true),8);
 assert.equal(h.getFloat32(108,true),352);
 assert.equal(h.getInt16(254,true),1);
 assert.equal(new TextDecoder().decode(bytes.slice(344,348)),'n+1\0');
 assert.deepEqual(bytes.slice(352),data);
});
test('orthogonal planes intersect the same voxel',()=>{
 const [x,y,z]=[21,43,65],index=x+SIZE*(y+SIZE*z);
 assert.equal(voxelAt(x,y,z,'axial'),index);
 assert.equal(voxelAt(x,z,y,'coronal'),index);
 assert.equal(voxelAt(y,z,x,'sagittal'),index);
});
