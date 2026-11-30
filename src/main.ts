import './style.css';
import { SIZE, TISSUES, makePhantom, type Modality, type Plane } from './phantom';
import { topOrientation, VolumeViewer } from './viewer';
import { runPhantom, SPACE_URL } from './backend';

const COLAB_URL='https://colab.research.google.com/github/musetee/seg2med-demo/blob/main/colab/seg2med.ipynb';
const cube=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"/></svg>`;
document.querySelector<HTMLDivElement>('#app')!.innerHTML=`
<header class="topbar"><a href="#" class="brand">${cube}<strong>seg2med</strong><span class="brand-divider"></span><span class="brand-description">Anatomy-guided synthesis</span></a><nav><a href="${COLAB_URL}" target="_blank" rel="noopener">Open in Colab ↗</a><a href="${SPACE_URL}" target="_blank" rel="noopener">Original Space ↗</a><a href="https://github.com/seg2med/seg2med" target="_blank" rel="noopener">Research code ↗</a></nav></header>
<main>
  <section class="intro"><div><p class="eyebrow">SEGMENTATION / PHYSICS / DIFFUSION</p><h1>Anatomy → image</h1><p class="lede">One 3D anatomy, viewed through CT and MR physics.<br class="desktop-break"> Explore the prior. Render a slice with the real diffusion model.</p></div><div class="intro-note">An interactive research experiment<br><span>Original digital phantom · no patient data</span></div></section>
  <section class="workspace" aria-label="Medical image synthesis explorer">
    <div class="toolbar"><div class="case-title">${cube}<div><strong>Abdominal phantom</strong><span>01 / Procedural anatomy</span></div></div><div class="modality-control"><span class="control-label">OUTPUT CONTRAST</span><div class="segmented" id="modalities" role="group" aria-label="Output contrast"><button data-modality="ct" aria-pressed="true">CT</button><button data-modality="t1" aria-pressed="false">MR T1</button><button data-modality="t2" aria-pressed="false">MR T2</button></div></div><div class="segmented view-toggle" role="group" aria-label="Viewer mode"><button data-view="3d" aria-pressed="true">3D volume</button><button data-view="slice" aria-pressed="false">2D slices</button></div></div>
    <div class="pipeline">
      <article class="stage"><div class="stage-heading"><span class="step">01</span><div><h2>Segmentation</h2><p>The anatomical blueprint</p></div><span class="stage-type">LABELS</span></div><div class="viewport" id="seg-view"><span class="orientation">S</span><span class="view-caption">3D · drag to rotate</span></div><div class="stage-footer"><span class="stage-indicator anatomy"></span><span>Original analytic phantom</span><span class="arrow">→</span></div></article>
      <article class="stage"><div class="stage-heading"><span class="step">02</span><div><h2>Physics prior</h2><p id="prior-subtitle">X-ray attenuation</p></div><span class="stage-type" id="prior-type">CT / HU</span></div><div class="viewport" id="prior-view"><span class="orientation">S</span><span class="view-caption">3D · synchronized view</span></div><div class="stage-footer"><span class="stage-indicator physics"></span><span id="prior-footer">Illustrative tissue-to-HU mapping</span><span class="arrow">→</span></div></article>
      <article class="stage result-stage"><div class="stage-heading"><span class="step">03</span><div><h2>DDPM rendering</h2><p>Learned image appearance</p></div><span class="stage-type">LIVE MODEL</span></div><div class="viewport result-view" id="result-view"><div id="result-empty"><h3>Render this anatomy.</h3><p>The physics prior conditions the DDPM.<br>Run the model on the selected axial slice.</p><button class="run-button" id="run">Run DDPM <span>↗</span></button><span class="gpu-note">Hugging Face GPU · a queue may apply</span><a class="colab-link" href="${COLAB_URL}" target="_blank" rel="noopener">Or open in Colab ↗</a><span class="colab-note">GPU rendering · CPU physics preview.<br>Includes an experimental multimodal model.<br>Colab availability and charges apply.</span></div><img id="result-image" alt="DDPM-generated image from the original digital phantom" hidden><span id="result-caption" hidden></span></div><div class="stage-footer"><span class="stage-indicator model"></span><span id="result-footer">No generated result yet</span><button class="text-button" id="rerun" hidden>Run again ↗</button></div></article>
    </div>
    <div class="slice-toolbar"><div class="plane-control"><label for="plane">Plane</label><select id="plane"><option value="axial">Axial</option><option value="coronal">Coronal</option><option value="sagittal">Sagittal</option></select></div><div class="slice-control"><label for="slice">Slice <output id="slice-value">51</output><span> / ${SIZE}</span></label><input id="slice" aria-label="Synchronized slice" type="range" min="0" max="${SIZE-1}" value="50"></div><label class="cut-control"><input id="cutaway" type="checkbox" checked> Cutaway</label><button id="reset" class="reset-button" title="Reset camera and slice">↺ <span>Reset view</span></button></div>
    <div class="status-bar" role="status" aria-live="polite" id="status">Explore locally. Run DDPM sends only this synthetic phantom to the public Space.</div>
  </section>
  <section class="under-workspace"><div class="legend" aria-label="Anatomical labels">${TISSUES.slice(3).map(t=>`<span><i style="--swatch:${t.color}"></i>${t.name}</span>`).join('')}</div><span class="volume-info">96 × 96 × 96 · 4 mm isotropic · RAS</span></section>
  <section class="explanation"><div class="contrast-story"><p class="eyebrow">ONE STRUCTURE, MANY MODALITIES</p><h2 id="contrast-title">Density tells the story.</h2><p id="contrast-description">CT measures X-ray attenuation. Bone is bright, air is dark, and soft tissues occupy a narrower range of Hounsfield units.</p></div><div class="signal-card"><div class="signal-heading"><span id="signal-label">ILLUSTRATIVE CT PRIOR</span><span id="signal-units">HU</span></div><div class="signal-bars" id="signal-bars"></div><p id="equation">Tissue labels → assigned Hounsfield units</p></div><div class="honesty-note"><h3>Real geometry. Honest provenance.</h3><p>The volume is an original mathematical phantom, not a patient scan. Local priors illustrate the contrast mechanism; the Space uses its own tissue tables.</p><p>Only a successful model run is shown as a DDPM result. Inference is 2D, not a generated 3D volume.</p><a href="${SPACE_URL}" target="_blank" rel="noopener">Open the complete workflow ↗</a></div></section>
</main><footer><span>seg2med <span class="footer-separator">/</span> Anatomy → physics → diffusion</span><span>Research demonstration · not for clinical use</span></footer>`;

const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const labels=makePhantom();
let modality:Modality='ct',plane:Plane='axial',slice=50,mode3d=true;
const segmentation=new VolumeViewer($('seg-view'),labels,true,()=>{prior.sync(segmentation);});
const prior=new VolumeViewer($('prior-view'),labels,false,()=>{segmentation.sync(prior);});
if(!segmentation.has3D||!prior.has3D){
  $('status').textContent='3D rendering needs WebGL 2. Try a current browser with hardware acceleration.';
}
const stories={
  ct:{title:'Density tells the story.',description:'CT measures X-ray attenuation. Bone is bright, air is dark, and soft tissues occupy a narrower range of Hounsfield units.',subtitle:'X-ray attenuation',type:'CT / HU',footer:'Illustrative tissue-to-HU mapping',label:'ILLUSTRATIVE CT PRIOR',units:'HU',equation:'Tissue labels → assigned Hounsfield units',bars:[['Bone',100,'700'],['Muscle',38,'45'],['Fat',18,'−100'],['Air',1,'−1000']]},
  t1:{title:'Same anatomy. A new contrast.',description:'T1-weighted gradient echo emphasizes longitudinal relaxation. Fat becomes bright while fluid is relatively dark — without changing a single anatomical label.',subtitle:'Longitudinal relaxation',type:'MR / T1 GRE',footer:'Illustrative gradient-echo signal',label:'ILLUSTRATIVE T1 GRE PRIOR',units:'a.u.',equation:'ρ sin α (1 − e⁻ᵀᴿ/ᵀ¹) e⁻ᵀᴱ/ᵀ² / (1 − cos α e⁻ᵀᴿ/ᵀ¹)',bars:[['Fat',94,'bright'],['Liver',52,'mid'],['Fluid',30,'low'],['Bone',8,'dark']]},
  t2:{title:'Let the fluid stand out.',description:'T2 weighting emphasizes transverse relaxation. Long-T2 fluid becomes bright, while rapidly decaying signals become dark. The geometry stays exactly the same.',subtitle:'Transverse relaxation',type:'MR / T2 SPACE',footer:'Illustrative spin-echo signal',label:'ILLUSTRATIVE T2 PRIOR',units:'a.u.',equation:'ρ (1 − e⁻ᵀᴿ/ᵀ¹) e⁻ᵀᴱ/ᵀ² · TR 2000 ms · TE 150 ms',bars:[['Fluid',95,'bright'],['Kidney',34,'mid'],['Muscle',5,'low'],['Bone',1,'dark']]},
};
function update(){
  segmentation.update(modality,slice,plane,mode3d,$<HTMLInputElement>('cutaway').checked);
  prior.update(modality,slice,plane,mode3d,$<HTMLInputElement>('cutaway').checked);
  $('slice-value').textContent=String(slice+1);
  $<HTMLInputElement>('slice').value=String(slice);
  $<HTMLSelectElement>('plane').value=plane;
  document.querySelectorAll<HTMLButtonElement>('[data-modality]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.modality===modality)));
  document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view===(mode3d?'3d':'slice'))));
  document.querySelectorAll('.orientation').forEach(el=>el.textContent=topOrientation(plane,mode3d));
  document.querySelectorAll('.view-caption').forEach((el,i)=>{
    const viewer=i?prior:segmentation;
    el.textContent=!mode3d?`${plane} · slice ${slice+1}`:!viewer.has3D?'3D unavailable · WebGL 2 required':`3D · ${i?'synchronized view':'drag to rotate'}`;
  });
  $<HTMLInputElement>('cutaway').disabled=!mode3d||(!segmentation.has3D&&!prior.has3D);
  const story=stories[modality];
  for(const [id,key] of [['contrast-title','title'],['contrast-description','description'],['prior-subtitle','subtitle'],['prior-type','type'],['prior-footer','footer'],['signal-label','label'],['signal-units','units'],['equation','equation']] as const)$(id).textContent=story[key];
  $('signal-bars').innerHTML=story.bars.map(([name,value,text])=>`<div class="signal-row"><span>${name}</span><div><i style="width:${value}%"></i></div><span>${text}</span></div>`).join('');
}
document.querySelectorAll<HTMLButtonElement>('[data-modality]').forEach(b=>b.addEventListener('click',()=>{modality=b.dataset.modality as Modality;update();}));
document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach(b=>b.addEventListener('click',()=>{mode3d=b.dataset.view==='3d';update();}));
$('slice').addEventListener('input',e=>{slice=Number((e.target as HTMLInputElement).value);update();});
$('plane').addEventListener('change',e=>{plane=(e.target as HTMLSelectElement).value as Plane;mode3d=false;update();});
$('cutaway').addEventListener('change',update);
$('reset').addEventListener('click',()=>{slice=50;plane='axial';segmentation.reset();prior.reset();update();});
let running=false;
function updateRunControls(){
  const axial=plane==='axial';
  $<HTMLButtonElement>('run').disabled=running||!axial;
  $<HTMLButtonElement>('rerun').disabled=running||!axial;
  if(!running)$('run').innerHTML=axial?'Run DDPM <span>↗</span>':'Select the axial plane';
}
$('plane').addEventListener('change',updateRunControls);
$('reset').addEventListener('click',updateRunControls);
async function run(){
  if(running||plane!=='axial')return;
  running=true;
  const captured={modality,slice};
  const button=$<HTMLButtonElement>('run');button.disabled=true;button.textContent='Running on Space…';
  $<HTMLButtonElement>('rerun').disabled=true;
  try {
    const result=await runPhantom(labels,captured.modality,captured.slice,s=>{$('status').textContent=s;});
    const img=$<HTMLImageElement>('result-image');
    img.src=result.output;
    img.onerror=()=>{$('status').textContent='The Space result image expired or could not load. Run again to refresh it.';};
    img.hidden=false;$('result-empty').hidden=true;
    $('result-caption').hidden=false;$('result-caption').textContent=`${captured.modality.toUpperCase()} · axial slice ${captured.slice+1}`;
    $('result-footer').textContent='Real DDPM output · 2D slice';$('rerun').hidden=false;
    $('status').textContent=`DDPM complete: ${captured.modality.toUpperCase()}, axial slice ${captured.slice+1}. Result stays fixed when you explore other slices or contrasts.`;
  } catch(error){
    $('status').textContent=`Live run unavailable: ${error instanceof Error?error.message:'The Space could not complete the request.'} Retry or open “Original Space” above. No illustrative image has been substituted.`;
  } finally {
    running=false;updateRunControls();
  }
}
$('run').addEventListener('click',run);$('rerun').addEventListener('click',run);
update();
