import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Mesh, Vector3 } from 'three';
import { intensity, SIZE, voxelAt } from '../src/phantom';
import { topOrientation, VolumeViewer } from '../src/viewer';

test('both viewers draw 2D slices without WebGL 2', t=>{
  const createCanvas=()=>{
    const context={
      createImageData:(width:number,height:number)=>({data:new Uint8ClampedArray(width*height*4)}),
      putImageData:({data}:{data:Uint8ClampedArray})=>{canvas.pixels=data;},
    };
    const canvas={
      hidden:false,
      pixels:new Uint8ClampedArray(0) as Uint8ClampedArray,
      style:{},
      setAttribute(){},
      addEventListener(){},
      getContext:(type:string)=>type==='2d'?context:null,
    };
    return canvas;
  };
  Reflect.set(globalThis,'document',{createElement:createCanvas,createElementNS:createCanvas});
  t.after(()=>{Reflect.deleteProperty(globalThis,'document');});
  const labels=new Uint8Array(SIZE**3);
  labels[voxelAt(0,SIZE-1,50,'axial')]=7;

  for(const segmentation of [true,false]){
    const canvases:ReturnType<typeof createCanvas>[]=[];
    const element={append:(...children:typeof canvases)=>canvases.push(...children)};
    const viewer=new VolumeViewer(element as unknown as HTMLElement,labels,segmentation,()=>{});
    viewer.update('ct',50,'axial',false,true);
    const visible=canvases.filter(canvas=>!canvas.hidden);
    assert.equal(visible.length,1);
    const gray=Math.round(intensity(7,'ct')*255);
    assert.deepEqual([...visible[0].pixels.slice(0,4)],segmentation?[214,231,237,255]:[gray,gray,gray,255]);
    viewer.update('ct',50,'axial',true,true);
    assert(canvases.every(canvas=>canvas.hidden));
  }
});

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
  volume:{renderer:{domElement:{hidden:false}},mesh:{material:{uniforms}}},
  sliceCanvas:{hidden:true},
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
  volume:{renderer:{domElement:{hidden:false},render(){}},mesh},
  sliceCanvas:{hidden:true},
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
