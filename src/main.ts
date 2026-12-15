import './style.css';
import { SIZE, TISSUES, makePhantom, type Modality, type Plane } from './phantom';
import { topOrientation, VolumeViewer } from './viewer';
import { runPhantom, SPACE_URL } from './backend';
import { mountPhysicsLab } from './physics-lab';

const COLAB_URL = 'https://colab.research.google.com/github/musetee/seg2med-demo/blob/main/colab/seg2med.ipynb';
const PAPER_URL = 'https://doi.org/10.1088/1361-6560/ae2738';
const CODE_URL = 'https://github.com/seg2med/seg2med';

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
<header class="topbar">
  <div class="topbar-left">
    <a class="back-link" href="https://musetee.org/">← musetee.org</a>
    <span class="brand-divider" aria-hidden="true"></span>
    <a href="#3d" class="brand"><strong>seg2med</strong><span class="brand-venue">Physics in Medicine &amp; Biology, 2025</span></a>
  </div>
  <div class="topbar-right">
    <nav aria-label="External resources">
      <a href="${PAPER_URL}" target="_blank" rel="noopener">Paper ↗</a>
      <a href="${COLAB_URL}" target="_blank" rel="noopener">Colab ↗</a>
      <a href="${SPACE_URL}" target="_blank" rel="noopener">HF Space ↗</a>
      <a href="${CODE_URL}" target="_blank" rel="noopener">GitHub ↗</a>
    </nav>
    <div class="lang-seg" role="group" aria-label="Language">
      <button type="button" id="btn-lang-en" class="active">EN</button>
      <button type="button" id="btn-lang-zh">中文</button>
    </div>
  </div>
</header>

<main>
  <section class="intro">
    <div>
      <p class="eyebrow" id="top-eyebrow">SEGMENTATION · PHYSICS PRIOR · DIFFUSION</p>
      <h1 id="top-title">seg2med: Anatomy → Physics Prior → Image</h1>
      <p class="lede" id="top-lede">Explore one synthetic abdominal anatomy through CT and MR physics: rotate the 96³ 3D volume and run the real GPU DDPM, or switch to the 2D Physics Lab to paint organs and test muting PhysioSynth.</p>
    </div>
    <div class="intro-note" id="top-note">Original synthetic phantom · zero patient data<br>Verified against seg2med/seg2med</div>
  </section>

  <div class="mode-tabs-bar">
    <div class="mode-tabs" role="tablist" aria-label="seg2med interactive views">
      <button type="button" class="mode-tab" id="tab-3d" role="tab" aria-controls="panel-3d" aria-selected="true">01 · 3D Volume &amp; Real GPU DDPM</button>
      <button type="button" class="mode-tab" id="tab-2d" role="tab" aria-controls="panel-2d" aria-selected="false">02 · 2D Paint &amp; Physics Lab</button>
    </div>
    <span class="mode-hint" id="mode-hint">96³ WebGL volume · live Hugging Face Space / Colab GPU inference</span>
  </div>

  <!-- TAB 1: 3D Volume & Real GPU DDPM -->
  <div id="panel-3d" role="tabpanel" aria-labelledby="tab-3d">
    <section class="workspace" aria-label="3D medical image synthesis explorer">
      <div class="toolbar">
        <div class="case-title">
          <strong>Abdominal 3D Phantom</strong>
          <span>96 × 96 × 96 · 4 mm isotropic · RAS</span>
        </div>
        <div class="modality-control">
          <span class="control-label">Output Contrast</span>
          <div class="segmented" id="modalities" role="group" aria-label="Output contrast">
            <button type="button" data-modality="ct" aria-pressed="true">CT</button>
            <button type="button" data-modality="t1" aria-pressed="false">MR T1</button>
            <button type="button" data-modality="t2" aria-pressed="false">MR T2</button>
          </div>
        </div>
        <div class="segmented view-toggle" role="group" aria-label="Viewer mode">
          <button type="button" data-view="3d" aria-pressed="true">3D Volume</button>
          <button type="button" data-view="slice" aria-pressed="false">2D Slices</button>
        </div>
      </div>

      <div class="pipeline">
        <article class="stage">
          <div class="stage-heading">
            <span class="step">01</span>
            <div><h2>Segmentation</h2><p>The anatomical blueprint</p></div>
            <span class="stage-type">LABELS</span>
          </div>
          <div class="viewport" id="seg-view">
            <span class="orientation">S</span>
            <span class="view-caption">3D · drag to rotate</span>
          </div>
          <div class="stage-footer">
            <span class="stage-indicator anatomy"></span>
            <span>Original analytic phantom</span>
            <span class="arrow">→</span>
          </div>
        </article>

        <article class="stage">
          <div class="stage-heading">
            <span class="step">02</span>
            <div><h2>Physics Prior</h2><p id="prior-subtitle">X-ray attenuation</p></div>
            <span class="stage-type" id="prior-type">CT / HU</span>
          </div>
          <div class="viewport" id="prior-view">
            <span class="orientation">S</span>
            <span class="view-caption">3D · synchronized view</span>
          </div>
          <div class="stage-footer">
            <span class="stage-indicator physics"></span>
            <span id="prior-footer">Illustrative tissue-to-HU mapping</span>
            <span class="arrow">→</span>
          </div>
        </article>

        <article class="stage result-stage">
          <div class="stage-heading">
            <span class="step">03</span>
            <div><h2>DDPM Rendering</h2><p>Real trained 2D diffusion model</p></div>
            <span class="stage-type">LIVE MODEL</span>
          </div>
          <div class="viewport result-view" id="result-view">
            <div id="result-empty">
              <h3>Render this anatomy.</h3>
              <p>The physics prior conditions the DDPM.<br>Run the model on the selected axial slice.</p>
              <button type="button" class="run-button" id="run">Run DDPM <span>↗</span></button>
              <span class="gpu-note">Hugging Face GPU · a queue may apply</span>
              <a class="colab-link" href="${COLAB_URL}" target="_blank" rel="noopener">Or open in Colab ↗</a>
              <span class="colab-note">GPU rendering · CPU physics preview.<br>Includes experimental multimodal model.<br>Colab availability and charges apply.</span>
            </div>
            <img id="result-image" alt="DDPM-generated image from the original digital phantom" hidden>
            <span id="result-caption" hidden></span>
          </div>
          <div class="stage-footer">
            <span class="stage-indicator model"></span>
            <span id="result-footer">No generated result yet</span>
            <button type="button" class="text-button" id="rerun" hidden>Run again ↗</button>
          </div>
        </article>
      </div>

      <div class="slice-toolbar">
        <div class="plane-control">
          <label for="plane">Plane</label>
          <select id="plane">
            <option value="axial">Axial</option>
            <option value="coronal">Coronal</option>
            <option value="sagittal">Sagittal</option>
          </select>
        </div>
        <div class="slice-control">
          <label for="slice">Slice <output id="slice-value">51</output><span> / ${SIZE}</span></label>
          <input id="slice" aria-label="Synchronized slice" type="range" min="0" max="${SIZE - 1}" value="50">
        </div>
        <label class="cut-control"><input id="cutaway" type="checkbox" checked> Cutaway</label>
        <button type="button" id="reset" class="reset-button" title="Reset camera and slice">Reset view</button>
      </div>
      <div class="status-bar" role="status" aria-live="polite" id="status">Explore locally. Run DDPM sends only this synthetic phantom to the public Space.</div>
    </section>

    <section class="under-workspace">
      <div class="legend" aria-label="Anatomical labels">${TISSUES.slice(3).map(t => `<span><i style="--swatch:${t.color}"></i>${t.name}</span>`).join('')}</div>
      <span class="volume-info">96 × 96 × 96 · 4 mm isotropic · RAS</span>
    </section>

    <section class="explanation">
      <div class="contrast-story">
        <p class="eyebrow">ONE STRUCTURE, MANY MODALITIES</p>
        <h2 id="contrast-title">Density tells the story.</h2>
        <p id="contrast-description">CT measures X-ray attenuation. Bone is bright, air is dark, and soft tissues occupy a narrower range of Hounsfield units.</p>
      </div>
      <div class="signal-card">
        <div class="signal-heading"><span id="signal-label">ILLUSTRATIVE CT PRIOR</span><span id="signal-units">HU</span></div>
        <div class="signal-bars" id="signal-bars"></div>
        <p id="equation">Tissue labels → assigned Hounsfield units</p>
      </div>
      <div class="honesty-note">
        <h3>Real geometry. Honest provenance.</h3>
        <p>The volume is an original mathematical phantom, not a patient scan. Local priors illustrate the contrast mechanism; the Space uses its own tissue tables.</p>
        <p>Only a successful model run is shown as a DDPM result. Inference is 2D, not a generated 3D volume.</p>
        <a href="${SPACE_URL}" target="_blank" rel="noopener">Open the complete Hugging Face Space ↗</a>
      </div>
    </section>
  </div>

  <!-- TAB 2: 2D Paint & Physics Lab (modular mount) -->
  <div id="panel-2d" role="tabpanel" aria-labelledby="tab-2d" hidden></div>
</main>

<footer>
  <span>seg2med <span class="footer-separator">/</span> Anatomy → Physics Prior → Diffusion</span>
  <span>Research demonstration · Pure synthetic phantoms · Not for clinical use</span>
</footer>
`;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const masthead = document.querySelector('.topbar')!;
const stickyBarResize = new ResizeObserver(entries => {
  for (const { target, borderBoxSize } of entries) {
    const property = target === masthead ? '--masthead-height' : '--slice-toolbar-height';
    document.documentElement.style.setProperty(property, `${borderBoxSize[0].blockSize}px`);
  }
});
stickyBarResize.observe(masthead, { box: 'border-box' });
stickyBarResize.observe(document.querySelector('.slice-toolbar')!, { box: 'border-box' });

// Mount modular 2D Paint & Physics Lab into Tab 2
const lab = mountPhysicsLab($('panel-2d'));

// Unified Tab Switcher (#3d / #2d hash-aware)
let activeTab: '3d' | '2d' = '3d';
let uiLang: 'en' | 'zh' = 'en';

function applyTopLang() {
  const zh = uiLang === 'zh';
  document.documentElement.lang = zh ? 'zh-CN' : 'en';
  $('top-eyebrow').textContent = zh ? '解剖分割 · 物理先验 · 扩散生成' : 'SEGMENTATION · PHYSICS PRIOR · DIFFUSION';
  $('top-title').textContent = zh ? 'seg2med：从人工解剖到多模态医学影像' : 'seg2med: Anatomy → Physics Prior → Image';
  $('top-lede').textContent = zh
    ? '同一份合成腹部解剖在 CT 与 MR 物理下的呈现：既可旋转 96³ 3D 体模并调用真实 GPU DDPM，也可切换到 2D 物理实验室手画器官并一键静音 PhysioSynth 做消融对比。'
    : 'Explore one synthetic abdominal anatomy through CT and MR physics: rotate the 96³ 3D volume and run the real GPU DDPM, or switch to the 2D Physics Lab to paint organs and test muting PhysioSynth.';
  $('top-note').innerHTML = zh
    ? '纯合成数字体模 · 零病人数据<br>核对自公开仓库 seg2med/seg2med'
    : 'Original synthetic phantom · zero patient data<br>Verified against seg2med/seg2med';
  $('tab-3d').textContent = zh ? '01 · 3D 体渲染与真实 GPU DDPM' : '01 · 3D Volume & Real GPU DDPM';
  $('tab-2d').textContent = zh ? '02 · 2D 手画解剖与物理实验室' : '02 · 2D Paint & Physics Lab';
  $('mode-hint').textContent = activeTab === '3d'
    ? (zh ? '96³ WebGL 同步体渲染 · 实时调用 Hugging Face Space / Colab GPU 推理' : '96³ WebGL volume · live Hugging Face Space / Colab GPU inference')
    : (zh ? '手画修改器官 · 一键静音 PhysioSynth 消融 · 交互架构图与源码参数表' : 'Hand-paint organs · mute PhysioSynth ablation · interactive pipeline & verified constants');
}

function setActiveTab(tab: '3d' | '2d', syncHash = true) {
  activeTab = tab;
  $('tab-3d').setAttribute('aria-selected', String(tab === '3d'));
  $('tab-2d').setAttribute('aria-selected', String(tab === '2d'));
  $('panel-3d').hidden = tab !== '3d';
  $('panel-2d').hidden = tab !== '2d';
  applyTopLang();
  if (syncHash && window.location.hash !== `#${tab}`) {
    history.replaceState(null, '', `#${tab}`);
  }
  if (tab === '3d') {
    window.requestAnimationFrame(() => {
      update();
      window.dispatchEvent(new Event('resize'));
    });
  }
}

$('tab-3d').addEventListener('click', () => setActiveTab('3d'));
$('tab-2d').addEventListener('click', () => setActiveTab('2d'));
window.addEventListener('hashchange', () => {
  const h = window.location.hash.toLowerCase();
  if (h === '#2d' || h === '#lab') setActiveTab('2d', false);
  else if (h === '#3d') setActiveTab('3d', false);
});

$('btn-lang-en').addEventListener('click', () => {
  uiLang = 'en';
  $('btn-lang-en').classList.add('active');
  $('btn-lang-zh').classList.remove('active');
  applyTopLang();
  lab.setLang('en');
});
$('btn-lang-zh').addEventListener('click', () => {
  uiLang = 'zh';
  $('btn-lang-zh').classList.add('active');
  $('btn-lang-en').classList.remove('active');
  applyTopLang();
  lab.setLang('zh');
});

// ==================== TAB 1: 3D VOLUME & REAL GPU DDPM LOGIC ====================
const labels = makePhantom();
let modality: Modality = 'ct';
let plane: Plane = 'axial';
let slice = 50;
let mode3d = true;

const segmentation = new VolumeViewer($('seg-view'), labels, true, () => { prior.sync(segmentation); });
const prior = new VolumeViewer($('prior-view'), labels, false, () => { segmentation.sync(prior); });

if (!segmentation.has3D || !prior.has3D) {
  $('status').textContent = '3D rendering needs WebGL 2. Switch to 2D Slices or the 2D Paint & Physics Lab tab above.';
}

const stories = {
  ct: {
    title: 'Density tells the story.',
    description: 'CT measures X-ray attenuation. Bone is bright, air is dark, and soft tissues occupy a narrower range of Hounsfield units.',
    subtitle: 'X-ray attenuation',
    type: 'CT / HU',
    footer: 'Illustrative tissue-to-HU mapping',
    label: 'ILLUSTRATIVE CT PRIOR',
    units: 'HU',
    equation: 'Tissue labels → assigned Hounsfield units',
    bars: [['Bone', 100, '700'], ['Muscle', 38, '45'], ['Fat', 18, '−100'], ['Air', 1, '−1000']],
  },
  t1: {
    title: 'Same anatomy. A new contrast.',
    description: 'T1-weighted gradient echo emphasizes longitudinal relaxation. Fat becomes bright while fluid is relatively dark — without changing a single anatomical label.',
    subtitle: 'Longitudinal relaxation',
    type: 'MR / T1 GRE',
    footer: 'Illustrative gradient-echo signal',
    label: 'ILLUSTRATIVE T1 GRE PRIOR',
    units: 'a.u.',
    equation: 'ρ sin α (1 − e⁻ᵀᴿ/ᵀ¹) e⁻ᵀᴱ/ᵀ² / (1 − cos α e⁻ᵀᴿ/ᵀ¹)',
    bars: [['Fat', 94, 'bright'], ['Liver', 52, 'mid'], ['Fluid', 30, 'low'], ['Bone', 8, 'dark']],
  },
  t2: {
    title: 'Let the fluid stand out.',
    description: 'T2 weighting emphasizes transverse relaxation. Long-T2 fluid becomes bright, while rapidly decaying signals become dark. The geometry stays exactly the same.',
    subtitle: 'Transverse relaxation',
    type: 'MR / T2 SPACE',
    footer: 'Illustrative spin-echo signal',
    label: 'ILLUSTRATIVE T2 PRIOR',
    units: 'a.u.',
    equation: 'ρ (1 − e⁻ᵀᴿ/ᵀ¹) e⁻ᵀᴱ/ᵀ² · TR 2000 ms · TE 150 ms',
    bars: [['Fluid', 95, 'bright'], ['Kidney', 34, 'mid'], ['Muscle', 5, 'low'], ['Bone', 1, 'dark']],
  },
} as const;

function update() {
  segmentation.update(modality, slice, plane, mode3d, $<HTMLInputElement>('cutaway').checked);
  prior.update(modality, slice, plane, mode3d, $<HTMLInputElement>('cutaway').checked);
  $('slice-value').textContent = String(slice + 1);
  $<HTMLInputElement>('slice').value = String(slice);
  $<HTMLSelectElement>('plane').value = plane;
  document.querySelectorAll<HTMLButtonElement>('[data-modality]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.modality === modality)));
  document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === (mode3d ? '3d' : 'slice'))));
  document.querySelectorAll('.orientation').forEach(el => { el.textContent = topOrientation(plane, mode3d); });
  document.querySelectorAll('.view-caption').forEach((el, i) => {
    const viewer = i ? prior : segmentation;
    el.textContent = !mode3d
      ? `${plane} · slice ${slice + 1}`
      : !viewer.has3D
        ? '3D unavailable · WebGL 2 required'
        : `3D · ${i ? 'synchronized view' : 'drag to rotate'}`;
  });
  $<HTMLInputElement>('cutaway').disabled = !mode3d || (!segmentation.has3D && !prior.has3D);
  const story = stories[modality];
  for (const [id, key] of [
    ['contrast-title', 'title'],
    ['contrast-description', 'description'],
    ['prior-subtitle', 'subtitle'],
    ['prior-type', 'type'],
    ['prior-footer', 'footer'],
    ['signal-label', 'label'],
    ['signal-units', 'units'],
    ['equation', 'equation'],
  ] as const) {
    $(id).textContent = story[key];
  }
  $('signal-bars').innerHTML = story.bars
    .map(([name, value, text]) => `<div class="signal-row"><span>${name}</span><div><i style="width:${value}%"></i></div><span>${text}</span></div>`)
    .join('');
}

document.querySelectorAll<HTMLButtonElement>('[data-modality]').forEach(b => b.addEventListener('click', () => {
  modality = b.dataset.modality as Modality;
  update();
}));
document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach(b => b.addEventListener('click', () => {
  mode3d = b.dataset.view === '3d';
  update();
}));
$('slice').addEventListener('input', e => {
  slice = Number((e.target as HTMLInputElement).value);
  update();
});
$('plane').addEventListener('change', e => {
  plane = (e.target as HTMLSelectElement).value as Plane;
  mode3d = false;
  update();
});
$('cutaway').addEventListener('change', update);
$('reset').addEventListener('click', () => {
  slice = 50;
  plane = 'axial';
  segmentation.reset();
  prior.reset();
  update();
});

let running = false;
function updateRunControls() {
  const axial = plane === 'axial';
  $<HTMLButtonElement>('run').disabled = running || !axial;
  $<HTMLButtonElement>('rerun').disabled = running || !axial;
  if (!running) $('run').innerHTML = axial ? 'Run DDPM <span>↗</span>' : 'Select the axial plane';
}
$('plane').addEventListener('change', updateRunControls);
$('reset').addEventListener('click', updateRunControls);

async function run() {
  if (running || plane !== 'axial') return;
  running = true;
  const captured = { modality, slice };
  const button = $<HTMLButtonElement>('run');
  button.disabled = true;
  button.textContent = 'Running on Space…';
  $<HTMLButtonElement>('rerun').disabled = true;
  try {
    const result = await runPhantom(labels, captured.modality, captured.slice, s => { $('status').textContent = s; });
    const img = $<HTMLImageElement>('result-image');
    img.src = result.output;
    img.onerror = () => { $('status').textContent = 'The Space result image expired or could not load. Run again to refresh it.'; };
    img.hidden = false;
    $('result-empty').hidden = true;
    $('result-caption').hidden = false;
    $('result-caption').textContent = `${captured.modality.toUpperCase()} · axial slice ${captured.slice + 1}`;
    $('result-footer').textContent = 'Real DDPM output · 2D slice';
    $('rerun').hidden = false;
    $('status').textContent = `DDPM complete: ${captured.modality.toUpperCase()}, axial slice ${captured.slice + 1}. Result stays fixed when you explore other slices or contrasts.`;
  } catch (error) {
    $('status').textContent = `Live run unavailable: ${error instanceof Error ? error.message : 'The Space could not complete the request.'} Retry or open "HF Space" above. No illustrative image has been substituted.`;
  } finally {
    running = false;
    updateRunControls();
  }
}

$('run').addEventListener('click', run);
$('rerun').addEventListener('click', run);
update();

// Honor initial hash (#2d / #lab) on page load
const initHash = window.location.hash.toLowerCase();
if (initHash === '#2d' || initHash === '#lab') {
  setActiveTab('2d', false);
} else {
  setActiveTab(activeTab, false);
}
