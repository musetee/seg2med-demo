// Modular 2D Interactive Anatomy Painting, PhysioSynth Prior Ablation & Pipeline Atlas
// Verified against public seg2med/seg2med (formulas.py, params_ct.csv, params_mr.csv, test_ddpm_mr256.yaml)

type LabLang = 'en' | 'zh';
type LabModality = 'ct' | 't1' | 't2' | 'dixon';
type PipeId = 'seg' | 'physio' | 'ddpm' | 'out';

interface OrganDef {
  id: number;
  key: string;
  name: Record<LabLang, string>;
  segCol: readonly [number, number, number];
  hu: number;
  t1: number;
  t2: number;
  rho: number;
}

const ORGANS: readonly OrganDef[] = [
  { id: 0, key: 'air',      name: { en: 'Air / Eraser', zh: '空气/橡皮擦' }, segCol: [14, 17, 22],    hu: -1000, t1: 1,    t2: 1,   rho: 0   },
  { id: 1, key: 'fat',      name: { en: 'Fat',          zh: '脂肪' },        segCol: [194, 169, 130], hu: -100,  t1: 275,  t2: 90,  rho: 95  },
  { id: 2, key: 'muscle',   name: { en: 'Muscle',       zh: '肌肉' },        segCol: [152, 102, 102], hu: 60,    t1: 1142, t2: 45,  rho: 80  },
  { id: 3, key: 'liver',    name: { en: 'Liver',        zh: '肝脏' },        segCol: [136, 107, 88],  hu: 50,    t1: 809,  t2: 34,  rho: 90  },
  { id: 4, key: 'spleen',   name: { en: 'Spleen',       zh: '脾脏' },        segCol: [96, 124, 142],  hu: 40,    t1: 1328, t2: 61,  rho: 90  },
  { id: 5, key: 'kidney',   name: { en: 'Kidney',       zh: '肾脏' },        segCol: [92, 132, 120],  hu: 30,    t1: 1142, t2: 154, rho: 90  },
  { id: 6, key: 'fluid',    name: { en: 'Cyst / Fluid', zh: '囊肿/积液' },   segCol: [94, 149, 184],  hu: 10,    t1: 2800, t2: 450, rho: 100 },
  { id: 7, key: 'vertebra', name: { en: 'Vertebra',     zh: '椎体骨' },      segCol: [222, 217, 206], hu: 300,   t1: 400,  t2: 70,  rho: 95  },
  { id: 8, key: 'aorta',    name: { en: 'Aorta',        zh: '主动脉' },      segCol: [176, 88, 86],   hu: 50,    t1: 1300, t2: 100, rho: 95  },
];

function greSignal(t1: number, t2: number, rho: number, te: number, tr: number, alphaDeg: number): number {
  if (rho <= 0) return 0;
  const a = (alphaDeg * Math.PI) / 180;
  return rho * Math.sin(a) * (1 - Math.exp(-tr / t1)) * Math.exp(-te / t2) / (1 - Math.cos(a) * Math.exp(-tr / t1));
}

export function labOrganIntensity(org: OrganDef, mod: LabModality): number {
  if (org.id === 0) return 0;
  if (mod === 'ct') {
    return Math.max(0.04, Math.min(1, (org.hu + 200) / 550));
  }
  if (mod === 't1') {
    return Math.min(1, greSignal(org.t1, org.t2, org.rho, 4.0, 7.0, 10) / 14.5);
  }
  if (mod === 't2') {
    return Math.min(1, (org.rho * (1 - Math.exp(-2000 / org.t1)) * Math.exp(-150 / org.t2)) / 36.0);
  }
  const base = greSignal(org.t1, org.t2, org.rho, 2.3, 4.6, 10);
  const ph = (2 * Math.PI * 220 * 2.3) / 1000;
  const modFactor = Math.hypot(0.9 + 0.1 * Math.cos(ph), 0.1 * Math.sin(ph));
  return Math.min(1, (base * modFactor) / 11.5);
}

const LAB_UI = {
  en: {
    lblMod: 'Contrast',
    priorOnBtn: 'PhysioSynth on · Mute',
    priorOffBtn: 'PhysioSynth off · Restore',
    resetBtn: 'Reset phantom',
    segTitle: 'Editable anatomy',
    segHint: 'Drag to paint',
    hoverDefault: 'Hover slice to inspect tissue',
    lblBrushSz: 'Brush',
    priorTitle: 'PhysioSynth prior',
    diffTitle: 'DDPM illustration',
    btnPlay: 'Play 500 → 0',
    honestNote: '<strong>Simulation only.</strong> This view illustrates 500 denoising steps conditioned on the prior. Use the <strong>3D Volume &amp; DDPM</strong> tab to run the trained checkpoints (<code>ddpm_ct256.pt</code> / <code>ddpm_mr256.pt</code>).',
    barsTitle: 'Normalized Tissue Signal Intensity (Live)',
    barsSub: 'Watch how Cyst/Fluid, Fat, Liver, and Vertebra reorder across CT, T1 GRE, and T2 SPACE',
    archHeading: 'Pipeline Architecture & Module Ownership',
    archSub: 'Click any stage to inspect tensor shapes, verified specs, and module ownership.',
    legend: [
      { cls: 'dashed', col: 'var(--muted)', txt: 'Pretrained external base (TotalSegmentator)' },
      { cls: 'dotted', col: 'var(--secondary)', txt: 'Zero-parameter physics equations (PhysioSynth)' },
      { cls: 'solid',  col: 'var(--primary)', txt: 'seg2med trained module / output' },
    ],
    refHeading: 'Verified Specifications & Source Tissue Constants',
    refSub: 'All parameters verified against public seg2med/seg2med configuration and CSV tables.',
    ownTitle: 'Architecture Ownership & Scale',
    ownHead: ['Stage', 'Ownership', 'Verified Spec', 'Role'],
    ownRows: [
      ['TotalSegmentator (organ + tissue)', { t: 'Pretrained Base', c: 'own-pre' }, 'Multi-label NIfTI masks', 'Extracts aligned organ + fat/muscle geometry'],
      ['PhysioSynth Simulator', { t: 'Zero-Param Physics', c: 'own-phy' }, 'HU / GRE / SPACE / Dixon', 'Maps discrete labels to continuous prior_image'],
      ['Conditioned 2D DDPM', { t: 'seg2med Trained', c: 'own-trn' }, '256×256 · [64,128,256,256] · 500 steps', 'Synthesizes realistic scan texture anchored to prior'],
      ['Multimodal NT-Xent (Exp.)', { t: 'seg2med Research', c: 'own-trn' }, 'Shared checkpoint across CT/T1/T2', 'Conditioned purely on physics prior (no class ID)'],
    ] as const,
    paramTitle: 'Tissue Constants (params_ct / params_mr)',
    paramHead: ['Organ / Tissue', 'CT (HU)', 'T1 (ms)', 'T2 (ms)', 'ρ'],
  },
  zh: {
    lblMod: '目标成像模态',
    priorOnBtn: 'PhysioSynth 已开启 · 静音',
    priorOffBtn: 'PhysioSynth 已静音 · 恢复',
    resetBtn: '还原体模',
    segTitle: '可手画解剖分割图',
    segHint: '按住鼠标涂画',
    hoverDefault: '悬停切片查看组织物理参数',
    lblBrushSz: '画笔',
    priorTitle: 'PhysioSynth 物理先验图',
    diffTitle: '条件 2D DDPM 去噪示意',
    btnPlay: '播放 500 → 0',
    honestNote: '<strong>原理示意：</strong>此处画布用你手画的切片演示物理先验如何在 500 步去噪中锚定结构（原理示意）。切回上方 <strong>3D Volume &amp; DDPM</strong> 标签页即可调用真实训练的 GPU 权重（<code>ddpm_ct256.pt</code> / <code>ddpm_mr256.pt</code>）。',
    barsTitle: '各组织归一化物理信号（实时）',
    barsSub: '观察囊肿/积液、脂肪、肝脏与椎体骨在 CT、T1 GRE 与 T2 SPACE 下如何互换明暗顺序',
    archHeading: '全链路架构与模块归属',
    archSub: '点击任意节点查看张量维度、源码核实规格与模块归属。',
    legend: [
      { cls: 'dashed', col: 'var(--muted)', txt: '外部预训练基座（TotalSegmentator）' },
      { cls: 'dotted', col: 'var(--secondary)', txt: '零参数物理方程（PhysioSynth）' },
      { cls: 'solid',  col: 'var(--primary)', txt: 'seg2med 训练模块 / 产出' },
    ],
    refHeading: '源码核实规格与真实组织物理常数',
    refSub: '全部参数核对自公开仓库 seg2med/seg2med 配置文件与 CSV 物理表。',
    ownTitle: '架构组件归属与规模',
    ownHead: ['阶段模块', '归属分类', '源码核实规格', '作用'],
    ownRows: [
      ['TotalSegmentator（器官+组织）', { t: '预训练基座', c: 'own-pre' }, '多标签 NIfTI 掩膜', '提取对齐的器官与脂肪/肌肉解剖几何'],
      ['PhysioSynth 物理仿真器', { t: '零参数物理方程', c: 'own-phy' }, 'HU / GRE / SPACE / Dixon', '将离散标签翻译为连续物理先验 prior_image'],
      ['条件 2D DDPM 生成器', { t: 'seg2med 训练', c: 'own-trn' }, '256×256 · [64,128,256,256] · 500 步', '在物理先验锁定的边界上合成真实扫描纹理'],
      ['实验性多模态 NT-Xent 模型', { t: 'seg2med 探索', c: 'own-trn' }, 'CT/T1/T2 共享单权重', '纯靠物理先验引导多模态，无需类别嵌入'],
    ] as const,
    paramTitle: '真实组织物理表（params_ct / params_mr）',
    paramHead: ['器官 / 组织', 'CT (HU)', 'T1 (ms)', 'T2 (ms)', 'ρ'],
  },
} as const;

const PIPE_NODES: Record<PipeId, { title: Record<LabLang, string>; owner: Record<LabLang, string>; shape: Record<LabLang, string>; body: Record<LabLang, string> }> = {
  seg: {
    title: { en: '1. Organ & Tissue Segmentation (TotalSegmentator)', zh: '1. 器官与组织双标签分割（TotalSegmentator）' },
    owner: { en: 'Pretrained External Base', zh: '外部预训练基座' },
    shape: { en: 'Organ + Fat/Muscle NIfTI masks', zh: '器官 + 脂肪/肌肉多标签 NIfTI' },
    body: {
      en: 'Extracts aligned organ labels (liver, kidneys, spleen, aorta, vertebrae) and tissue compartments (subcutaneous/visceral fat, skeletal muscle), creating a geometry-only anchor that decouples anatomy from scanner contrast.',
      zh: '提取对齐的器官标签（肝、肾、脾、主动脉、椎体等）与组织分层（皮下/内脏脂肪、骨骼肌），把「解剖几何」与「扫描仪对比度」彻底解耦。',
    },
  },
  physio: {
    title: { en: '2. PhysioSynth Physics-Informed Prior Simulator', zh: '2. PhysioSynth 物理先验仿真器' },
    owner: { en: 'Zero-Parameter Physical Equations', zh: '零参数物理解析方程' },
    shape: { en: 'prior_image (float) + prior_semantic', zh: 'prior_image（连续物理图）+ 语义图' },
    body: {
      en: 'Maps every anatomical voxel through real CT HU tables or MR steady-state equations (T1 GRE: TR=7 ms, TE=4 ms, α=10°; T2 SPACE: TR=2000 ms, TE=150 ms; VIBE Dixon). Gives the diffusion model a physically calibrated intensity scaffold.',
      zh: '用真实 CT HU 表或 MR 稳态方程（T1 GRE：TR=7 ms, TE=4 ms, α=10°；T2 SPACE：TR=2000 ms, TE=150 ms；VIBE Dixon）将解剖映射成带物理标尺的连续先验图，为扩散模型提供强物理支架。',
    },
  },
  ddpm: {
    title: { en: '3. Prior-Conditioned 2D Diffusion Model (DDPM)', zh: '3. 物理先验条件 2D 扩散模型（DDPM）' },
    owner: { en: 'seg2med Trained Generator', zh: 'seg2med 训练生成器' },
    shape: { en: '256×256 · [64,128,256,256] · 500 steps', zh: '256×256 · [64,128,256,256] · 500 步' },
    body: {
      en: 'Concatenates the PhysioSynth prior with noisy x_t and runs 500 denoising steps (self-attention only at the deepest 4th stage) to synthesize realistic organ parenchyma, vessel contrast, and authentic scanner noise.',
      zh: '将 PhysioSynth 物理先验与噪声图 x_t 拼接输入，经 500 步去噪（仅最深第 4 级开 Attention），在严格不偏移解剖的前提下合成逼真的实质纹理与扫描噪声。',
    },
  },
  out: {
    title: { en: '4. Multimodal Synthesized Output (CT / T1 / T2)', zh: '4. 多模态合成医学影像（CT / T1 / T2）' },
    owner: { en: 'Pixel-Aligned Multimodal Output', zh: '像素对齐多模态输出' },
    shape: { en: '256×256 slice (restore transforms)', zh: '256×256 切片（支持还原物理范围）' },
    body: {
      en: 'Changing only the PhysioSynth target equation yields perfectly co-registered CT, T1 GRE, and T2 SPACE images from the exact same artificial anatomy — ideal for cross-modal augmentation and robustness testing.',
      zh: '只需切换 PhysioSynth 物理方程，就能从同一份人工解剖产出严格像素对齐的 CT、T1 GRE 与 T2 SPACE 影像，直接服务跨模态扩增与稳健性验证。',
    },
  },
};

export function mountPhysicsLab(root: HTMLElement): { setLang: (next: LabLang) => void } {
  root.innerHTML = `
    <div class="lab-ctrl-bar">
      <div class="lab-ctrl-group">
        <span class="control-label" id="lab-lbl-mod">Contrast</span>
        <div class="segmented" role="group" aria-label="2D lab imaging modality">
          <button type="button" id="lab-mod-ct" aria-pressed="true">CT (HU)</button>
          <button type="button" id="lab-mod-t1" aria-pressed="false">MR T1 GRE</button>
          <button type="button" id="lab-mod-t2" aria-pressed="false">MR T2 SPACE</button>
          <button type="button" id="lab-mod-dixon" aria-pressed="false">MR VIBE Dixon</button>
        </div>
      </div>
      <div class="lab-ctrl-group">
        <button type="button" class="btn-toggle" id="lab-btn-prior"><span class="dot" aria-hidden="true"></span><span id="lab-prior-txt">PhysioSynth on · Mute</span></button>
        <button type="button" class="btn-quiet" id="lab-btn-reset">Reset phantom</button>
      </div>
    </div>

    <div class="lab-triptych">
      <article class="lab-panel">
        <div class="lab-panel-head">
          <div><span class="stage-num">01</span><span class="lab-panel-title" id="lab-seg-title">Editable anatomy</span></div>
          <span class="lab-panel-tag" id="lab-seg-hint">Drag to paint</span>
        </div>
        <div class="lab-vp-wrap">
          <canvas id="lab-cv-seg" class="lab-med" width="288" height="224" aria-label="Editable abdominal anatomy segmentation map"></canvas>
        </div>
        <div class="lab-brush-grid" id="lab-brush-row"></div>
        <div class="lab-probe-row">
          <span class="lab-probe-readout" id="lab-hover-probe">Hover slice to inspect tissue</span>
          <label class="lab-brush-size"><span id="lab-lbl-brush">Brush</span><input type="range" class="hairline" id="lab-sl-brush" min="4" max="22" value="12"></label>
        </div>
      </article>

      <article class="lab-panel">
        <div class="lab-panel-head">
          <div><span class="stage-num">02</span><span class="lab-panel-title" id="lab-prior-title">PhysioSynth prior</span></div>
          <span class="lab-panel-tag" id="lab-prior-badge">CT (HU)</span>
        </div>
        <div class="lab-vp-wrap">
          <canvas id="lab-cv-prior" class="lab-med" width="288" height="224" aria-label="PhysioSynth physical intensity prior output"></canvas>
        </div>
        <div class="lab-diag-box" id="lab-prior-diag"></div>
        <div class="lab-eq-block" id="lab-eq-mini"></div>
      </article>

      <article class="lab-panel">
        <div class="lab-panel-head">
          <div><span class="stage-num">03</span><span class="lab-panel-title" id="lab-diff-title">DDPM illustration</span></div>
          <span class="lab-panel-tag" id="lab-diff-badge">t = 0 / 500</span>
        </div>
        <div class="lab-vp-wrap">
          <canvas id="lab-cv-diff" class="lab-med" width="288" height="224" aria-label="Illustrative prior-conditioned 500-step DDPM denoising"></canvas>
        </div>
        <div class="lab-ddpm-ctrl">
          <button type="button" class="lab-btn-play" id="lab-btn-play">Play 500 → 0</button>
          <input type="range" class="hairline" id="lab-sl-step" min="0" max="500" step="10" value="0" aria-label="Diffusion timestep">
          <span class="lab-step-val" id="lab-val-step">t = 0</span>
        </div>
        <div class="lab-boundary-note" id="lab-honest-note"></div>
      </article>
    </div>

    <div class="lab-signal-strip">
      <div class="lab-strip-head">
        <span class="lab-strip-title" id="lab-bars-title">Normalized Tissue Signal Intensity (Live)</span>
        <span class="lab-strip-sub" id="lab-bars-sub"></span>
      </div>
      <div class="lab-tbar-grid" id="lab-organ-bars"></div>
    </div>

    <section class="lab-section" aria-labelledby="lab-arch-heading">
      <div class="lab-sec-head">
        <h2 id="lab-arch-heading">Pipeline Architecture &amp; Module Ownership</h2>
        <span class="lab-sec-note" id="lab-arch-sub"></span>
      </div>
      <div class="lab-pipe-grid">
        <div class="lab-svg-card">
          <svg id="lab-svg-pipe" viewBox="0 0 760 148" role="group" aria-label="Interactive seg2med pipeline diagram"></svg>
          <div class="lab-svg-legend" id="lab-svg-legend"></div>
        </div>
        <div class="lab-insp-card" id="lab-pipe-insp"></div>
      </div>
    </section>

    <section class="lab-section" aria-labelledby="lab-ref-heading">
      <div class="lab-sec-head">
        <h2 id="lab-ref-heading">Verified Specifications &amp; Source Tissue Constants</h2>
        <span class="lab-sec-note" id="lab-ref-sub"></span>
      </div>
      <div class="lab-tables-grid">
        <div class="lab-tbl-card" tabindex="0" role="region" aria-labelledby="lab-own-title">
          <p class="lab-tbl-title" id="lab-own-title">Architecture Ownership &amp; Scale</p>
          <table class="booktabs" id="lab-own-table"></table>
        </div>
        <div class="lab-tbl-card" tabindex="0" role="region" aria-labelledby="lab-param-title">
          <p class="lab-tbl-title" id="lab-param-title">Tissue Constants (params_ct / params_mr)</p>
          <table class="booktabs" id="lab-param-table"></table>
        </div>
      </div>
    </section>
  `;

  const q = <T extends HTMLElement = HTMLElement>(id: string): T => root.querySelector(`#${id}`) as T;

  let lang: LabLang = 'en';
  let modality: LabModality = 'ct';
  let priorOn = true;
  let activeBrush = 6;
  let selectedPipe: PipeId = 'physio';
  let diffTimer: number | null = null;

  const W = 288;
  const H = 224;
  const segGrid = new Uint8Array(W * H);
  const noiseField = new Float32Array(W * H);
  const smoothGrain = new Float32Array(W * H);

  {
    let s = 1729;
    for (let i = 0; i < W * H; i++) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const u1 = Math.max(1e-6, (s & 0xffff) / 65536);
      s = (s * 1664525 + 1013904223) >>> 0;
      const u2 = (s & 0xffff) / 65536;
      noiseField[i] = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    }
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x;
        smoothGrain[i] = (
          noiseField[i] * 2 +
          noiseField[i - 1] + noiseField[i + 1] + noiseField[i - W] + noiseField[i + W] +
          0.5 * (noiseField[i - W - 1] + noiseField[i - W + 1] + noiseField[i + W - 1] + noiseField[i + W + 1])
        ) / 8.0;
      }
    }
  }

  function buildDefaultAbdomen() {
    const cx = W / 2;
    const cy = H / 2 + 5;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const dx = x - cx;
        const dy = y - cy;
        const rx = 114;
        const ry = dy > 0 ? 78 : 84;
        const postFlat = dy > 46 ? Math.pow((dy - 46) / 26, 2) * 0.28 : 0;
        const body = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) + postFlat;
        if (body > 1.0) { segGrid[i] = 0; continue; }

        let lbl = body > 0.80 ? 1 : (body > 0.67 ? 2 : 1);

        const psR = Math.pow((dx + 22) / 16, 2) + Math.pow((dy - 43) / 14, 2);
        const psL = Math.pow((dx - 22) / 16, 2) + Math.pow((dy - 43) / 14, 2);
        if (psR < 1.0 || psL < 1.0) lbl = 2;

        const rLobe = Math.pow((dx + 44) / 46, 2) + Math.pow((dy + 10) / 40, 2);
        const lLobe = Math.pow((dx + 4) / 36, 2) + Math.pow((dy + 34) / 16, 2);
        if ((rLobe < 1.0 && dx < 12 && dy < 32) || (lLobe < 1.0 && dx < 28)) {
          const indent = Math.pow((dx + 16) / 22, 2) + Math.pow((dy - 14) / 20, 2);
          if (indent > 0.82) lbl = 3;
        }

        const splOuter = Math.pow((dx - 64) / 25, 2) + Math.pow((dy - 6) / 28, 2);
        const splHilum = Math.pow((dx - 47) / 15, 2) + Math.pow((dy - 2) / 14, 2);
        if (splOuter < 1.0 && splHilum > 0.92 && body < 0.72) lbl = 4;

        const rkBody = Math.pow((dx + 34) / 15, 2) + Math.pow((dy - 24) / 20, 2);
        const rkHilum = Math.pow((dx + 21) / 8, 2) + Math.pow((dy - 22) / 10, 2);
        if (rkBody < 1.0 && rkHilum > 1.0) lbl = 5;

        const lkBody = Math.pow((dx - 34) / 15, 2) + Math.pow((dy - 22) / 20, 2);
        const lkHilum = Math.pow((dx - 21) / 8, 2) + Math.pow((dy - 20) / 10, 2);
        if (lkBody < 1.0 && lkHilum > 1.0) lbl = 5;

        const cyst = Math.pow((dx + 39) / 6.5, 2) + Math.pow((dy - 24) / 6.5, 2);
        if (cyst < 1.0) lbl = 6;

        const vBody = Math.pow(dx / 15.5, 2) + Math.pow((dy - 25) / 12.5, 2);
        const vTrans = Math.pow(dx / 23, 2) + Math.pow((dy - 36) / 4.2, 2);
        const vArch = Math.pow(dx / 11, 2) + Math.pow((dy - 41) / 9.5, 2);
        const vSpin = Math.abs(dx) < 3.0 && dy > 44 && dy < 57;
        const vCanal = Math.pow(dx / 5.0, 2) + Math.pow((dy - 39) / 4.2, 2);
        if ((vBody < 1.0 || vTrans < 1.0 || vArch < 1.0 || vSpin) && vCanal > 1.0) lbl = 7;

        const ao = Math.pow((dx - 5) / 7.2, 2) + Math.pow((dy - 5) / 7.2, 2);
        if (ao < 1.0) lbl = 8;

        const ivc = Math.pow((dx + 10) / 7.5, 2) + Math.pow((dy - 3) / 5.2, 2);
        if (ivc < 1.0) lbl = 8;

        segGrid[i] = lbl;
      }
    }
  }

  const cvSeg = q<HTMLCanvasElement>('lab-cv-seg');
  const ctxSeg = cvSeg.getContext('2d')!;
  const ctxPrior = q<HTMLCanvasElement>('lab-cv-prior').getContext('2d')!;
  const ctxDiff = q<HTMLCanvasElement>('lab-cv-diff').getContext('2d')!;

  function drawCornerLabel(ctx: CanvasRenderingContext2D, leftTxt: string, rightTxt: string, isWarn: boolean) {
    ctx.save();
    ctx.font = '600 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = isWarn ? '#FDA4AF' : 'rgba(244, 241, 234, 0.84)';
    ctx.fillText(leftTxt, 10, 18);
    if (rightTxt) {
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(203, 213, 225, 0.68)';
      ctx.fillText(rightTxt, W - 10, 18);
    }
    ctx.restore();
  }

  function renderDiffCanvas() {
    const t = Number(q<HTMLInputElement>('lab-sl-step').value);
    q('lab-val-step').textContent = `t = ${t}`;
    q('lab-diff-badge').textContent = `t = ${t} / 500`;
    const alphaBar = Math.pow(1 - t / 500, 1.85);
    const sigW = Math.sqrt(alphaBar);
    const noiseW = Math.sqrt(Math.max(0, 1 - alphaBar));

    const out = ctxDiff.createImageData(W, H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const id = segGrid[i];
        const base = priorOn ? labOrganIntensity(ORGANS[id], modality) : (id === 0 ? 0 : id / 8);
        let smooth = base;
        if (x > 0 && x < W - 1 && y > 0 && y < H - 1) {
          const bL = priorOn ? labOrganIntensity(ORGANS[segGrid[i - 1]], modality) : (segGrid[i - 1] === 0 ? 0 : segGrid[i - 1] / 8);
          const bR = priorOn ? labOrganIntensity(ORGANS[segGrid[i + 1]], modality) : (segGrid[i + 1] === 0 ? 0 : segGrid[i + 1] / 8);
          const bU = priorOn ? labOrganIntensity(ORGANS[segGrid[i - W]], modality) : (segGrid[i - W] === 0 ? 0 : segGrid[i - W] / 8);
          const bD = priorOn ? labOrganIntensity(ORGANS[segGrid[i + W]], modality) : (segGrid[i + W] === 0 ? 0 : segGrid[i + W] / 8);
          smooth = 0.56 * base + 0.11 * (bL + bR + bU + bD);
        }
        const tex = id === 0 ? 0 : (0.042 * smoothGrain[i] + 0.018 * noiseField[(i * 7) % (W * H)]);
        const clean = Math.max(0, Math.min(1, smooth + tex * (1 - t / 500)));
        const mixed = sigW * clean + noiseW * (0.46 + 0.24 * noiseField[i]);
        const v = Math.round(Math.max(0, Math.min(1, mixed)) * 244);
        out.data[i * 4] = v;
        out.data[i * 4 + 1] = v;
        out.data[i * 4 + 2] = v;
        out.data[i * 4 + 3] = 255;
      }
    }
    ctxDiff.putImageData(out, 0, 0);
    const tag = t === 0 ? `SYNTHETIC x0 · ${modality.toUpperCase()}` : `DENOISING x_t · t=${t}`;
    drawCornerLabel(ctxDiff, tag, 'ILLUSTRATIVE', false);
  }

  function renderSegAndPrior() {
    const sImg = ctxSeg.createImageData(W, H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const id = segGrid[i];
        const c = ORGANS[id].segCol;
        let edge = false;
        if (id > 0 && x > 0 && y > 0 && x < W - 1 && y < H - 1) {
          if (segGrid[i - 1] !== id || segGrid[i + 1] !== id || segGrid[i - W] !== id || segGrid[i + W] !== id) {
            edge = true;
          }
        }
        const k = edge ? 0.78 : 1.0;
        sImg.data[i * 4] = Math.round(c[0] * k);
        sImg.data[i * 4 + 1] = Math.round(c[1] * k);
        sImg.data[i * 4 + 2] = Math.round(c[2] * k);
        sImg.data[i * 4 + 3] = 255;
      }
    }
    ctxSeg.putImageData(sImg, 0, 0);
    drawCornerLabel(ctxSeg, 'ANATOMY MASK', 'R ← · → L', false);

    const pImg = ctxPrior.createImageData(W, H);
    for (let i = 0; i < W * H; i++) {
      const id = segGrid[i];
      const v = priorOn ? Math.round(labOrganIntensity(ORGANS[id], modality) * 244) : (id === 0 ? 0 : Math.round((id / 8) * 234));
      pImg.data[i * 4] = v;
      pImg.data[i * 4 + 1] = v;
      pImg.data[i * 4 + 2] = v;
      pImg.data[i * 4 + 3] = 255;
    }
    ctxPrior.putImageData(pImg, 0, 0);

    const modShort = modality === 'ct' ? 'CT · W550 L75'
      : modality === 't1' ? 'T1 GRE · 7/4ms'
      : modality === 't2' ? 'T2 SPACE · 2000/150'
      : 'VIBE DIXON · 4.6/2.3';
    const modLbl = modality === 'ct' ? 'CT (HU)'
      : modality === 't1' ? 'MR T1 GRE'
      : modality === 't2' ? 'MR T2 SPACE'
      : 'MR VIBE Dixon';

    drawCornerLabel(ctxPrior, priorOn ? modShort : 'MUTED · RAW ID 0..8', priorOn ? 'PRIOR' : 'UNPHYSICAL', !priorOn);

    const badge = q('lab-prior-badge');
    badge.textContent = priorOn ? modLbl : (lang === 'en' ? 'Raw IDs (Unphysical)' : '纯整数 ID（无物理意义）');
    badge.className = 'lab-panel-tag' + (priorOn ? '' : ' warn');

    const diag = q('lab-prior-diag');
    if (priorOn) {
      diag.className = 'lab-diag-box';
      diag.innerHTML = lang === 'en'
        ? (modality === 'ct'
          ? '<strong>CT Physics Prior:</strong> Cortical vertebra (+300 HU) is brightest; liver, spleen, and aorta sit at mid soft-tissue gray (+40 to +50 HU); fat (−100 HU) stays dark.'
          : modality === 't1'
            ? '<strong>T1 GRE (TR 7, TE 4, α 10°):</strong> Short-T1 fat (275 ms) shines brightest, liver is mid-bright, and long-T1 renal cyst fluid (2800 ms) remains dark.'
            : modality === 't2'
              ? '<strong>T2 SPACE (TR 2000, TE 150):</strong> Long-T2 renal cyst fluid (450 ms) and kidneys (154 ms) stand out brightly while short-T2 liver (34 ms) turns dark.'
              : '<strong>VIBE Dixon In-Phase (TR 4.6, TE 2.3):</strong> Rapid gradient-echo contrast modulated by water-fat phase coherence.')
        : (modality === 'ct'
          ? '<strong>CT 物理先验：</strong>椎体骨 (+300 HU) 最亮，肝、脾与主动脉呈软组织中等灰 (+40..50 HU)，脂肪 (−100 HU) 呈暗灰。'
          : modality === 't1'
            ? '<strong>T1 GRE 先验（TR 7, TE 4, α 10°）：</strong>短 T1 脂肪 (275 ms) 最亮，肝脏中等亮，长 T1 肾囊肿积液 (2800 ms) 保持暗信号。'
            : modality === 't2'
              ? '<strong>T2 SPACE 先验（TR 2000, TE 150）：</strong>长 T2 肾囊肿积液 (450 ms) 与肾脏 (154 ms) 显著发亮，短 T2 肝脏 (34 ms) 变暗。'
              : '<strong>VIBE Dixon 同相位（TR 4.6, TE 2.3）：</strong>快速梯度回波叠加水脂相位调制因子。');
    } else {
      diag.className = 'lab-diag-box warn';
      diag.innerHTML = lang === 'en'
        ? '<strong>Physics Prior Muted:</strong> Without PhysioSynth, the generator only sees arbitrary integer IDs (1=Fat darkest, 8=Aorta brightest). CT, T1, and T2 receive identical unphysical inputs.'
        : '<strong>物理先验已静音：</strong>关闭 PhysioSynth 后输入退化为任意整数编号（1=脂肪最暗、8=主动脉最亮），CT、T1、T2 输入完全相同，真实物理明暗序彻底丢失。';
    }

    const eqs: Record<LabModality, string> = {
      ct: 'S_CT(organ) = window( HU_table[organ], [-200, 350] )\nBone +300 · Liver +50 · Kidney +30 · Fat -100 HU',
      t1: 'S_GRE = ρ·sin(α)·(1-e^(-TR/T1))·e^(-TE/T2) / (1-cos(α)·e^(-TR/T1))\nTR = 7.0 ms · TE = 4.0 ms · α = 10°',
      t2: 'S_SPACE = ρ · (1 - exp(-TR / T1)) · exp(-TE / T2)\nTR = 2000 ms · TE = 150 ms',
      dixon: 'S_Dixon = S_GRE(4.6, 2.3, 10°) · |0.9 + 0.1·e^(i·2π·220·TE/1000)|\nWater-fat in-phase gradient echo',
    };
    q('lab-eq-mini').textContent = priorOn
      ? eqs[modality]
      : 'Input = raw_label_id in {0, 1, ..., 8}\n(No physical imaging equation applied)';

    const barsWrap = q('lab-organ-bars');
    barsWrap.innerHTML = '';
    [7, 1, 3, 5, 6, 2].forEach(oid => {
      const o = ORGANS[oid];
      const val = priorOn ? labOrganIntensity(o, modality) : (o.id / 8);
      const col = `rgb(${o.segCol[0]},${o.segCol[1]},${o.segCol[2]})`;
      const div = document.createElement('div');
      div.className = 'lab-tbar';
      div.innerHTML = `
        <div class="lab-tbar-top">
          <span class="lab-tbar-name"><i class="lab-sw-chip" style="background:${col};"></i>${o.name[lang]}</span>
          <span class="lab-tbar-pct">${(val * 100).toFixed(0)}%</span>
        </div>
        <div class="lab-tbar-track"><div class="lab-tbar-fill${priorOn ? '' : ' muted-bar'}" style="width:${(val * 100).toFixed(1)}%;"></div></div>
      `;
      barsWrap.appendChild(div);
    });

    renderDiffCanvas();
  }

  function renderSvgPipe() {
    const L = lang === 'en' ? {
      n1a: '01 · Pretrained Base', n1b: 'Anatomy Labels', n1c: 'Organ + Fat/Muscle',
      n2a: '02 · Zero-Param Physics', n2b: 'PhysioSynth', n2c: 'HU / GRE / SPACE',
      n3a: '03 · seg2med Trained', n3b: '2D DDPM (500 steps)', n3c: '256² · [64,128,256,256]',
      n4a: '04 · Aligned Output', n4b: 'Synthesized Slice', n4c: 'Co-registered CT / MR',
    } : {
      n1a: '01 · 外部预训练基座', n1b: '解剖分割标签', n1c: '器官 + 脂肪/肌肉',
      n2a: '02 · 零参数物理方程', n2b: 'PhysioSynth', n2c: 'HU / GRE / SPACE',
      n3a: '03 · seg2med 训练', n3b: '2D DDPM (500步)', n3c: '256² · [64,128,256,256]',
      n4a: '04 · 像素对齐输出', n4b: '多模态合成切片', n4c: '对齐 CT / T1 / T2',
    };

    const svg = q('lab-svg-pipe');
    svg.innerHTML = `
      <defs>
        <marker id="lab-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M0,1 L9,5 L0,9 z" fill="var(--primary)"/>
        </marker>
      </defs>
      <path class="lab-flow-arrow" d="M 176 74 L 204 74" stroke="var(--primary)" stroke-width="1.6" marker-end="url(#lab-arr)"/>
      <path class="lab-flow-arrow" d="M 368 74 L 396 74" stroke="var(--primary)" stroke-width="1.6" marker-end="url(#lab-arr)"/>
      <path class="lab-flow-arrow" d="M 560 74 L 588 74" stroke="var(--primary)" stroke-width="1.6" marker-end="url(#lab-arr)"/>

      <g class="lab-pnode ${selectedPipe === 'seg' ? 'sel' : ''}" data-pid="seg" transform="translate(12,26)">
        <rect width="164" height="96" rx="6" fill="var(--bg)" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="5 3"/>
        <text x="12" y="26" fill="var(--muted)" font-size="10.2" font-weight="700">${L.n1a}</text>
        <text x="12" y="52" fill="var(--ink)" font-size="13.2" font-weight="700" font-family="Georgia, serif">${L.n1b}</text>
        <text x="12" y="75" fill="var(--ink-soft)" font-size="10.5" font-family="ui-monospace, monospace">${L.n1c}</text>
      </g>

      <g class="lab-pnode ${selectedPipe === 'physio' ? 'sel' : ''}" data-pid="physio" transform="translate(204,26)">
        <rect width="164" height="96" rx="6" fill="var(--bg)" stroke="var(--secondary)" stroke-width="1.7" stroke-dasharray="2 3"/>
        <text x="12" y="26" fill="var(--secondary)" font-size="10.2" font-weight="700">${L.n2a}</text>
        <text x="12" y="52" fill="var(--ink)" font-size="13.2" font-weight="700" font-family="Georgia, serif">${L.n2b}</text>
        <text x="12" y="75" fill="var(--ink-soft)" font-size="10.5" font-family="ui-monospace, monospace">${L.n2c}</text>
      </g>

      <g class="lab-pnode ${selectedPipe === 'ddpm' ? 'sel' : ''}" data-pid="ddpm" transform="translate(396,26)">
        <rect width="164" height="96" rx="6" fill="var(--bg)" stroke="var(--primary)" stroke-width="1.7"/>
        <text x="12" y="26" fill="var(--primary)" font-size="10.2" font-weight="700">${L.n3a}</text>
        <text x="12" y="52" fill="var(--ink)" font-size="13.2" font-weight="700" font-family="Georgia, serif">${L.n3b}</text>
        <text x="12" y="75" fill="var(--ink-soft)" font-size="10.5" font-family="ui-monospace, monospace">${L.n3c}</text>
      </g>

      <g class="lab-pnode ${selectedPipe === 'out' ? 'sel' : ''}" data-pid="out" transform="translate(588,26)">
        <rect width="160" height="96" rx="6" fill="var(--bg)" stroke="var(--primary)" stroke-width="1.5"/>
        <text x="12" y="26" fill="var(--primary)" font-size="10.2" font-weight="700">${L.n4a}</text>
        <text x="12" y="52" fill="var(--ink)" font-size="13.2" font-weight="700" font-family="Georgia, serif">${L.n4b}</text>
        <text x="12" y="75" fill="var(--ink-soft)" font-size="10.5" font-family="ui-monospace, monospace">${L.n4c}</text>
      </g>
    `;
    svg.querySelectorAll<SVGGElement>('.lab-pnode').forEach(g => {
      const id = g.dataset.pid as PipeId;
      g.setAttribute('role', 'button');
      g.setAttribute('tabindex', '0');
      g.setAttribute('aria-label', PIPE_NODES[id].title[lang]);
      g.setAttribute('aria-pressed', String(selectedPipe === id));
      g.addEventListener('click', () => selectPipeNode(id));
      g.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        selectPipeNode(id);
        svg.querySelector<SVGGElement>('.sel')?.focus();
      });
    });
    q('lab-svg-legend').innerHTML = LAB_UI[lang].legend.map(it =>
      `<span class="lab-leg-item"><i class="lab-leg-line" style="border-top:2px ${it.cls} ${it.col};"></i>${it.txt}</span>`
    ).join('');
  }

  function selectPipeNode(pid: PipeId) {
    selectedPipe = pid;
    renderSvgPipe();
    const d = PIPE_NODES[pid];
    q('lab-pipe-insp').innerHTML = `
      <div>
        <h3>${d.title[lang]}</h3>
        <p>${d.body[lang]}</p>
      </div>
      <div class="lab-kv-row">
        <div><div class="lab-kv-k">${lang === 'en' ? 'Ownership' : '归属分类'}</div><div class="lab-kv-v">${d.owner[lang]}</div></div>
        <div><div class="lab-kv-k">${lang === 'en' ? 'Tensor / Spec' : '张量 / 规格'}</div><div class="lab-kv-v">${d.shape[lang]}</div></div>
      </div>
    `;
  }

  function renderBrushes() {
    const wrap = q('lab-brush-row');
    wrap.innerHTML = '';
    [6, 3, 5, 4, 7, 1, 0].forEach(oid => {
      const o = ORGANS[oid];
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-pressed', String(activeBrush === oid));
      b.className = 'lab-swatch-btn' + (activeBrush === oid ? ' active' : '');
      const col = `rgb(${o.segCol[0]},${o.segCol[1]},${o.segCol[2]})`;
      b.innerHTML = `<i class="lab-sw-chip" style="background:${col}"></i>${o.name[lang]}`;
      b.onclick = () => {
        activeBrush = oid;
        wrap.querySelectorAll('button').forEach(button => {
          button.classList.toggle('active', button === b);
          button.setAttribute('aria-pressed', String(button === b));
        });
      };
      wrap.appendChild(b);
    });
  }

  function renderStaticUI() {
    const u = LAB_UI[lang];
    q('lab-lbl-mod').textContent = u.lblMod;
    q('lab-btn-prior').setAttribute('aria-pressed', String(priorOn));
    q('lab-btn-prior').classList.toggle('muted', !priorOn);
    q('lab-prior-txt').textContent = priorOn ? u.priorOnBtn : u.priorOffBtn;
    q('lab-btn-reset').textContent = u.resetBtn;
    q('lab-seg-title').textContent = u.segTitle;
    q('lab-seg-hint').textContent = u.segHint;
    q('lab-hover-probe').textContent = u.hoverDefault;
    q('lab-lbl-brush').textContent = u.lblBrushSz;
    q('lab-prior-title').textContent = u.priorTitle;
    q('lab-diff-title').textContent = u.diffTitle;
    q('lab-btn-play').textContent = u.btnPlay;
    q('lab-honest-note').innerHTML = u.honestNote;
    q('lab-bars-title').textContent = u.barsTitle;
    q('lab-bars-sub').textContent = u.barsSub;
    q('lab-arch-heading').textContent = u.archHeading;
    q('lab-arch-sub').textContent = u.archSub;
    q('lab-ref-heading').textContent = u.refHeading;
    q('lab-ref-sub').textContent = u.refSub;
    q('lab-own-title').textContent = u.ownTitle;
    q('lab-param-title').textContent = u.paramTitle;

    q('lab-own-table').innerHTML =
      `<thead><tr>${u.ownHead.map(h => `<th>${h}</th>`).join('')}</tr></thead>` +
      `<tbody>${u.ownRows.map(r => `<tr><td><strong>${r[0]}</strong></td><td><span class="own-tag ${r[1].c}">${r[1].t}</span></td><td style="font-family:var(--mono);font-size:11.4px;">${r[2]}</td><td>${r[3]}</td></tr>`).join('')}</tbody>`;

    q('lab-param-table').innerHTML =
      `<thead><tr>${u.paramHead.map((h, idx) => `<th${idx > 0 ? ' class="num"' : ''}${h === 'ρ' ? ' style="text-transform:none"' : ''}>${h}</th>`).join('')}</tr></thead>` +
      `<tbody>${ORGANS.filter(o => o.id > 0).map(o => {
        const col = `rgb(${o.segCol[0]},${o.segCol[1]},${o.segCol[2]})`;
        return `<tr><td><i class="lab-sw-chip" style="background:${col};margin-right:7px;"></i>${o.name[lang]}</td><td class="num">${o.hu}</td><td class="num">${o.t1}</td><td class="num">${o.t2}</td><td class="num">${o.rho}</td></tr>`;
      }).join('')}</tbody>`;

    renderBrushes();
    renderSegAndPrior();
    selectPipeNode(selectedPipe);
  }

  let painting = false;
  function paintAt(ev: PointerEvent) {
    const rect = cvSeg.getBoundingClientRect();
    const cx = Math.floor(((ev.clientX - rect.left) / rect.width) * W);
    const cy = Math.floor(((ev.clientY - rect.top) / rect.height) * H);
    const r = Number(q<HTMLInputElement>('lab-sl-brush').value);
    const r2 = r * r;
    for (let dy = -r; dy <= r; dy++) {
      const yy = cy + dy;
      if (yy < 0 || yy >= H) continue;
      for (let dx = -r; dx <= r; dx++) {
        const xx = cx + dx;
        if (xx < 0 || xx >= W) continue;
        if (dx * dx + dy * dy <= r2) segGrid[yy * W + xx] = activeBrush;
      }
    }
    renderSegAndPrior();
  }

  cvSeg.addEventListener('pointerdown', e => {
    painting = true;
    cvSeg.setPointerCapture(e.pointerId);
    paintAt(e);
  });
  cvSeg.addEventListener('pointermove', e => {
    const rect = cvSeg.getBoundingClientRect();
    const x = Math.max(0, Math.min(W - 1, Math.floor(((e.clientX - rect.left) / rect.width) * W)));
    const y = Math.max(0, Math.min(H - 1, Math.floor(((e.clientY - rect.top) / rect.height) * H)));
    const o = ORGANS[segGrid[y * W + x]];
    q('lab-hover-probe').textContent = `${o.name[lang]} · HU ${o.hu} · T1 ${o.t1}ms · T2 ${o.t2}ms`;
    if (painting) paintAt(e);
  });
  cvSeg.addEventListener('pointerup', () => { painting = false; });

  function setMod(m: LabModality) {
    modality = m;
    ([['lab-mod-ct', 'ct'], ['lab-mod-t1', 't1'], ['lab-mod-t2', 't2'], ['lab-mod-dixon', 'dixon']] as const).forEach(([id, key]) => {
      q(id).setAttribute('aria-pressed', String(key === m));
    });
    renderSegAndPrior();
  }

  q('lab-mod-ct').onclick = () => setMod('ct');
  q('lab-mod-t1').onclick = () => setMod('t1');
  q('lab-mod-t2').onclick = () => setMod('t2');
  q('lab-mod-dixon').onclick = () => setMod('dixon');
  q('lab-btn-prior').onclick = () => { priorOn = !priorOn; renderStaticUI(); };
  q('lab-btn-reset').onclick = () => { buildDefaultAbdomen(); renderSegAndPrior(); };

  q<HTMLInputElement>('lab-sl-step').addEventListener('input', () => renderDiffCanvas());
  q('lab-btn-play').onclick = () => {
    if (diffTimer !== null) { window.clearInterval(diffTimer); diffTimer = null; }
    const sl = q<HTMLInputElement>('lab-sl-step');
    sl.value = '500';
    renderDiffCanvas();
    diffTimer = window.setInterval(() => {
      const next = Math.max(0, Number(sl.value) - 20);
      sl.value = String(next);
      renderDiffCanvas();
      if (next <= 0 && diffTimer !== null) { window.clearInterval(diffTimer); diffTimer = null; }
    }, 55);
  };

  buildDefaultAbdomen();
  renderStaticUI();

  return {
    setLang(next: LabLang) {
      lang = next;
      renderStaticUI();
    },
  };
}
