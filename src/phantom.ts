import { gzipSync } from 'fflate';

export const SIZE = 96;
export type Modality = 'ct' | 't1' | 't2';
export type Plane = 'axial' | 'coronal' | 'sagittal';
export const TISSUES = [
  { name: 'Air', color: '#0b0e13', hu: -1000, t1: 1, t2: 1, rho: 0, organ: 0 },
  { name: 'Muscle', color: '#a8b0c6', hu: 45, t1: 900, t2: 45, rho: .8, organ: 0 },
  { name: 'Fat', color: '#e3c798', hu: -100, t1: 260, t2: 80, rho: .9, organ: 0 },
  { name: 'Liver', color: '#dc8a76', hu: 50, t1: 580, t2: 46, rho: .8, organ: 5 },
  { name: 'Spleen', color: '#b291d6', hu: 40, t1: 1000, t2: 80, rho: .85, organ: 1 },
  { name: 'Kidneys', color: '#e6b86f', hu: 30, t1: 900, t2: 90, rho: .9, organ: 2 },
  { name: 'Aorta', color: '#eb777c', hu: 50, t1: 1200, t2: 180, rho: 1, organ: 52 },
  { name: 'Vertebrae', color: '#d6e7ed', hu: 700, t1: 300, t2: 8, rho: .12, organ: 31 },
  { name: 'Stomach', color: '#7dc8b2', hu: 10, t1: 2000, t2: 400, rho: 1, organ: 6 },
  { name: 'Lungs', color: '#77afd1', hu: -800, t1: 900, t2: 20, rho: .12, organ: 10 },
] as const;

function ellipsoid(x:number,y:number,z:number,cx:number,cy:number,cz:number,rx:number,ry:number,rz:number) {
  return ((x-cx)/rx)**2+((y-cy)/ry)**2+((z-cz)/rz)**2 < 1;
}

/** Original analytic abdominal phantom. No source images, patient or institutional data. */
export function makePhantom() {
  const labels = new Uint8Array(SIZE**3);
  for (let z=0; z<SIZE; z++) for (let y=0; y<SIZE; y++) for(let x=0; x<SIZE; x++) {
    // Shape equations use image-style left/posterior axes; export is RAS.
    const X=1-2*x/(SIZE-1), Y=1-2*y/(SIZE-1), Z=2*z/(SIZE-1)-1;
    let label=0;
    const taper=1-.12*Z+.035*Math.sin(Z*5);
    if (ellipsoid(X,Y,Z,0,0,0,.83*taper,.61*taper,1.32)) {
      label=2;
      if(ellipsoid(X,Y,Z,0,0,0,.73*taper,.51*taper,1.4)) label=1;
      if(ellipsoid(X,Y,Z,-.31,-.06,.28,.39,.34,.38)) label=3;
      if(ellipsoid(X,Y,Z,.49,.03,.28,.16,.25,.28)) label=4;
      if(ellipsoid(X,Y,Z,-.34,.23,-.12,.15,.19,.29) || ellipsoid(X,Y,Z,.34,.23,-.17,.15,.19,.29)) label=5;
      if(ellipsoid(X,Y,Z,.01,.19,0,.06,.07,1.5)) label=6;
      if(ellipsoid(X,Y,Z,0,.4,0,.115,.105,1.5) && Math.cos(Z*27)>-.75) label=7;
      if(ellipsoid(X,Y,Z,.18,-.12,.29,.2,.23,.28)) label=8;
      if((ellipsoid(X,Y,Z,-.36,.05,.93,.27,.33,.4) || ellipsoid(X,Y,Z,.36,.05,.93,.27,.33,.4))) label=9;
    }
    labels[x+SIZE*(y+SIZE*z)]=label;
  }
  return labels;
}

export function signal(label: number, modality: Modality) {
  const t=TISSUES[label];
  if(modality==='ct') return t.hu;
  if(!t.rho) return 0;
  if(modality==='t2') return t.rho*(1-Math.exp(-2000/t.t1))*Math.exp(-150/t.t2);
  const a=10*Math.PI/180, e=Math.exp(-7/t.t1);
  return t.rho*Math.sin(a)*(1-e)*Math.exp(-4/t.t2)/(1-Math.cos(a)*e);
}

export function intensity(label:number, modality:Modality) {
  const value=signal(label, modality);
  if(modality==='ct') return Math.max(0,Math.min(1,(value+180)/700));
  return Math.min(1,value/(modality==='t1'?.065:.65));
}

export function voxelAt(u:number,v:number,slice:number,plane:Plane) {
  if(plane==='axial') return u+SIZE*(v+SIZE*slice);
  if(plane==='coronal') return u+SIZE*(slice+SIZE*v);
  return slice+SIZE*(u+SIZE*v);
}

/** NIfTI-1, uint8, x-fastest RAS coordinates, original 4 mm isotropic phantom. */
export function nifti(data:Uint8Array) {
  if(data.length!==SIZE**3) throw new Error('Unexpected phantom dimensions');
  const bytes=new Uint8Array(352+data.length), h=new DataView(bytes.buffer);
  h.setInt32(0,348,true); h.setInt16(40,3,true);
  for(let i=0;i<3;i++) {h.setInt16(42+i*2,SIZE,true);h.setFloat32(80+i*4,4,true);}
  h.setInt16(70,2,true); h.setInt16(72,8,true); h.setFloat32(76,1,true);
  h.setFloat32(108,352,true); h.setFloat32(112,1,true); bytes[123]=2;
  h.setInt16(254,1,true);
  for(let i=0;i<3;i++) {h.setFloat32(280+i*20,4,true);h.setFloat32(292+i*16,-190,true);}
  bytes.set(new TextEncoder().encode('seg2med original analytic phantom; no patient data'),148);
  bytes.set([110,43,49,0],344); bytes.set(data,352);
  return gzipSync(bytes);
}

export function phantomFiles(labels: Uint8Array) {
  const organs=new Uint8Array(labels.length), tissue=new Uint8Array(labels.length);
  labels.forEach((label,i)=>{
    organs[i]=TISSUES[label].organ;
    tissue[i]=label===0?0:label===2?1:3;
  });
  return {
    organs: new File([nifti(organs)],'seg2med-phantom-organs.nii.gz'),
    tissue: new File([nifti(tissue)],'seg2med-phantom-tissues.nii.gz'),
  };
}
