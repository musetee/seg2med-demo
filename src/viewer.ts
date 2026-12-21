import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SIZE, TISSUES, intensity, voxelAt, type Modality, type Plane } from './phantom';

export function topOrientation(plane:Plane,mode3d:boolean) {
  return !mode3d&&plane==='axial'?'A':'S';
}

const cutNormals: Record<Plane,[number,number,number]>={axial:[0,0,1],coronal:[0,1,0],sagittal:[1,0,0]};

const vertexShader=`
out vec3 pos;
void main(){pos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`;
const fragmentShader=`
precision highp float;
precision highp sampler3D;
uniform sampler3D volume;
uniform sampler2D palette;
uniform vec3 eye;
uniform vec3 cutNormal;
uniform float cut;
uniform float cutSide;
uniform bool cutaway;
in vec3 pos;
out vec4 outputColor;
float tissue(vec3 p){return texture(volume,p+0.5).r;}
void main(){
 vec3 direction=normalize(pos-eye);
 vec3 inv=1.0/direction;
 vec3 a=(-vec3(.5)-eye)*inv,b=(vec3(.5)-eye)*inv;
 float near=max(max(min(a.x,b.x),min(a.y,b.y)),min(a.z,b.z));
 float far=min(min(max(a.x,b.x),max(a.y,b.y)),max(a.z,b.z));
 float dt=(far-max(near,0.0))/200.0;
 vec4 sum=vec4(0.0);
 for(int i=0;i<200;i++){
   vec3 p=eye+direction*(max(near,0.0)+(float(i)+.5)*dt);
   float distanceToCut=(dot(p,cutNormal)-cut)*cutSide;
   if(cutaway && distanceToCut>0.0)continue;
   float label=tissue(p)*255.0;
   if(label<.5)continue;
   vec4 col=texture(palette,vec2((label+.5)/10.0,.5));
   float e=.011;
   vec3 normal=vec3(tissue(p+vec3(e,0,0))-tissue(p-vec3(e,0,0)),tissue(p+vec3(0,e,0))-tissue(p-vec3(0,e,0)),tissue(p+vec3(0,0,e))-tissue(p-vec3(0,0,e)));
   float light=length(normal)>.001?.68+.32*abs(dot(normalize(normal),normalize(vec3(-.6,-.8,1.0)))):.85;
   if(cutaway && abs(distanceToCut)<.009){col.a=max(col.a,.7);light=1.0;}
   col.rgb*=light;
   sum.rgb+=(1.0-sum.a)*col.a*col.rgb;
   sum.a+=(1.0-sum.a)*col.a;
   if(sum.a>.98)break;
 }
 outputColor=vec4(sum.rgb+vec3(.038,.049,.067)*(1.0-sum.a),1.0);
}`;

export class VolumeViewer {
  private readonly volume;
  private scene=new THREE.Scene();
  readonly camera=new THREE.PerspectiveCamera(34,1,.01,100);
  private sliceCanvas=document.createElement('canvas');
  private mode3d=true;
  private plane:Plane='axial';
  private slice=50;
  private modality:Modality='ct';
  constructor(private element:HTMLElement,private labels:Uint8Array,private segmentation:boolean,onMove:()=>void) {
    this.sliceCanvas.width=SIZE;this.sliceCanvas.height=SIZE;this.sliceCanvas.hidden=true;
    this.sliceCanvas.className='slice-canvas';
    this.sliceCanvas.setAttribute('aria-label',segmentation?'Anatomical label slice':'Physics-informed prior slice');
    element.append(this.sliceCanvas);
    this.volume=this.createVolume(onMove);
    if(this.volume){
      const {renderer,lut}=this.volume;
      new ResizeObserver(()=>this.resize(renderer)).observe(element);
      this.palette(lut);this.resize(renderer);
    }
  }
  get has3D(){return this.volume!==undefined;}
  private createVolume(onMove:()=>void){
    let renderer:THREE.WebGLRenderer;
    try {
      renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});
    } catch {
      return;
    }
    renderer.setClearColor(0x0a0d11);
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));
    renderer.domElement.setAttribute('aria-label',this.segmentation?'Rotatable 3D anatomical segmentation':'Rotatable 3D physics-informed prior');
    renderer.domElement.setAttribute('role','img');
    this.element.append(renderer.domElement);
    const texture=new THREE.Data3DTexture(new Uint8Array(this.labels),SIZE,SIZE,SIZE);
    texture.format=THREE.RedFormat;texture.type=THREE.UnsignedByteType;
    texture.minFilter=texture.magFilter=THREE.NearestFilter;texture.unpackAlignment=1;texture.needsUpdate=true;
    const lut=new THREE.DataTexture(new Uint8Array(40),10,1);
    lut.minFilter=lut.magFilter=THREE.NearestFilter;
    const material=new THREE.ShaderMaterial({glslVersion:THREE.GLSL3,vertexShader,fragmentShader,
      side:THREE.BackSide,uniforms:{volume:{value:texture},palette:{value:lut},eye:{value:new THREE.Vector3()},cutNormal:{value:new THREE.Vector3(...cutNormals.axial)},cut:{value:0},cutSide:{value:1},cutaway:{value:true}}});
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),material);
    mesh.scale.set(2,1.7,2.8);this.scene.add(mesh);
    this.camera.up.set(0,0,1);this.camera.position.set(-2.4,4,2.5);
    const controls=new OrbitControls(this.camera,renderer.domElement);
    controls.enablePan=false;controls.minDistance=3;controls.maxDistance=9;
    controls.addEventListener('change',()=>{this.render();onMove();});
    return {renderer,mesh,lut,controls};
  }
  sync(other:VolumeViewer){
    if(!this.volume||!other.volume)return;
    this.camera.position.copy(other.camera.position);this.camera.quaternion.copy(other.camera.quaternion);this.render();
  }
  reset(){
    if(!this.volume)return;
    const {controls}=this.volume;
    controls.reset();this.camera.position.set(-2.4,4,2.5);controls.update();this.render();
  }
  update(modality:Modality,slice:number,plane:Plane,mode3d:boolean,cutaway:boolean){
    this.modality=modality;this.slice=slice;this.plane=plane;this.mode3d=mode3d;
    this.sliceCanvas.hidden=mode3d;
    if(this.volume){
      const {renderer,mesh,lut}=this.volume;
      renderer.domElement.hidden=!mode3d;
      mesh.material.uniforms.cutNormal.value.set(...cutNormals[plane]);
      mesh.material.uniforms.cutaway.value=cutaway;
      this.palette(lut);
    }
    this.render();
  }
  private palette(lut:THREE.DataTexture){
    const data=lut.image.data as Uint8Array;
    TISSUES.forEach((t,i)=>{
      const c=new THREE.Color(t.color);
      if(this.segmentation) data.set([c.r*255,c.g*255,c.b*255,i===0?0:i<3?5:65],i*4);
      else {const value=intensity(i,this.modality);data.set([value*255,value*255,value*255,i===0?0:i<3?12:75],i*4);}
    });lut.needsUpdate=true;
  }
  private resize(renderer:THREE.WebGLRenderer){
    const w=this.element.clientWidth,h=this.element.clientHeight;
    if(!w||!h)return;
    renderer.setSize(w,h);
    this.camera.aspect=w/h;
    this.camera.zoom=Math.min(1,w/h);
    this.camera.updateProjectionMatrix();
    this.render();
  }
  render(){
    if(this.mode3d){
      if(!this.volume)return;
      const {mesh,renderer}=this.volume;
      mesh.updateMatrixWorld();
      const {eye,cutNormal,cut,cutSide}=mesh.material.uniforms;
      eye.value.copy(mesh.worldToLocal(this.camera.position.clone()));
      const firstEdge=this.slice/SIZE-.5,lastEdge=(this.slice+1)/SIZE-.5;
      cutSide.value=eye.value.dot(cutNormal.value)>=(firstEdge+lastEdge)/2?1:-1;
      cut.value=cutSide.value===1?lastEdge:firstEdge;
      renderer.render(this.scene,this.camera);
    } else {
      const ctx=this.sliceCanvas.getContext('2d')!, image=ctx.createImageData(SIZE,SIZE);
      for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
        const label=this.labels[voxelAt(x,SIZE-1-y,this.slice,this.plane)],i=4*(x+SIZE*y);
        if(this.segmentation){const color=TISSUES[label].color;image.data[i]=parseInt(color.slice(1,3),16);image.data[i+1]=parseInt(color.slice(3,5),16);image.data[i+2]=parseInt(color.slice(5,7),16);}
        else image.data[i]=image.data[i+1]=image.data[i+2]=intensity(label,this.modality)*255;
        image.data[i+3]=255;
      }ctx.putImageData(image,0,0);
    }
  }
}
