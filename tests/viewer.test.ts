import { test } from 'node:test';
import assert from 'node:assert/strict';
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
