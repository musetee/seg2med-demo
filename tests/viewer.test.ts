import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { SIZE } from '../src/phantom';
import { topOrientation, VolumeViewer } from '../src/viewer';

test('slice top is anterior on axial and superior on coronal and sagittal',()=>{
 assert.equal(topOrientation('axial',false),'A');
 assert.equal(topOrientation('coronal',false),'S');
 assert.equal(topOrientation('sagittal',false),'S');
});

test('3D viewer keeps its superior label',()=>{
 assert.equal(topOrientation('axial',true),'S');
});

test('3D cutaway uses the selected slice plane when returning from 2D',()=>{
 const uniforms={cutNormal:{value:new Vector3(0,0,1)},cut:{value:0},cutaway:{value:false}};
 const viewer=Object.assign(Object.create(VolumeViewer.prototype) as Pick<VolumeViewer,'update'>,{
  renderer:{domElement:{hidden:false}},
  sliceCanvas:{hidden:true},
  mesh:{material:{uniforms}},
  palette(){},
  render(){},
 });
 const slice=27;
 for(const [plane,normal] of [['coronal',[0,1,0]],['sagittal',[1,0,0]],['axial',[0,0,1]]] as const){
  viewer.update('ct',slice,plane,false,true);
  viewer.update('ct',slice,plane,true,true);
  assert.deepEqual(uniforms.cutNormal.value.toArray(),normal,plane);
  assert.equal(uniforms.cut.value,slice/(SIZE-1)-.5);
  assert.equal(uniforms.cutaway.value,true);
 }
});
