import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Mesh, Vector3 } from 'three';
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
 const uniforms={cutNormal:{value:new Vector3(0,0,1)},cutaway:{value:false}};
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
  assert.equal(uniforms.cutaway.value,true);
 }
});

test('3D cutaway removes the camera-facing half while retaining the selected voxel layer',()=>{
 const uniforms={eye:{value:new Vector3()},cutNormal:{value:new Vector3()},cut:{value:0},cutSide:{value:0},cutaway:{value:false}};
 const mesh=new Mesh();
 mesh.scale.set(2,1.7,2.8);
 Object.assign(mesh.material,{uniforms});
 const camera={position:new Vector3()};
 const viewer=Object.assign(Object.create(VolumeViewer.prototype) as Pick<VolumeViewer,'update'>,{
  renderer:{domElement:{hidden:false},render(){}},
  sliceCanvas:{hidden:true},
  mesh,
  camera,
  palette(){},
 });
 for(const [plane,defaultSide] of [['axial',1],['coronal',1],['sagittal',-1]] as const){
  for(const slice of [0,27,68,SIZE-1]){
   for(const direction of [1,-1]){
    camera.position.set(-2.4,4,2.5).multiplyScalar(direction);
    viewer.update('ct',slice,plane,true,true);
    const side=direction*defaultSide;
    assert.equal(uniforms.cutSide.value,side,plane);
    assert.equal(uniforms.cut.value,(slice+(side===1?1:0))/SIZE-.5,plane);
   }
  }
 }
});
