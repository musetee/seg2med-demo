# seg2med · Anatomy becomes image

A public, synthetic-only 3D explorer for the **segmentation → physics-informed prior → DDPM** workflow. Existing research code remains in [seg2med/seg2med](https://github.com/seg2med/seg2med); render through the [existing Hugging Face Space](https://huggingface.co/spaces/Zeyu0601/seg2med-demo) or on your own Colab GPU.

```sh
npm ci && npm run dev
```

## What is real

- Both synchronized volume views render the same original 96³ analytic abdominal phantom. Rotate, zoom, cut away, or inspect axial/coronal/sagittal slices.
- Local CT, T1 GRE and T2 SPACE priors illustrate tissue-dependent attenuation/relaxation using explicit, approximate tissue parameters in `src/phantom.ts`. They are educational, not calibrated scanner simulations or the Space's exact parameter tables.
- **Run DDPM** uploads only that generated phantom's NIfTI labels, uses an isolated Gradio session, builds the selected axial slice, requests the Space's physics simulation, then runs its real DDPM. It never calls the Space's patient-sample loader.
- The model currently returns **one 2D axial slice**, not a full generated 3D volume. Results retain the contrast/slice they were generated for. No procedural texture or preview is presented as DDPM output. GPU quotas, checkpoint compatibility and Space uptime may prevent a run; errors stay visible.

## Visual direction

Unified under the **Warm Studio Paper** (`warm-studio-paper`) editorial direction (`#FAF8F4` archival paper surfaces, `#1E3A5F` clinical navy, `#0F766E` muted teal, and `#0E1116` matte radiology viewports for crisp 3D WebGL and 2D slice contrast). The page uses system serif/sans fallbacks with zero external font CDNs and provides two integrated views: **01 · 3D Volume & Real GPU DDPM** (`#3d`) and **02 · 2D Paint & Physics Lab** (`#2d`).

## Render on your own Colab GPU

[![Open in Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/musetee/seg2med-demo/blob/main/colab/seg2med.ipynb)

Select **Runtime → Change runtime type → T4 GPU**, run setup, choose CT / MR T1 GRE / MR T2 SPACE and an axial slice, then run and download the result. Rendering happens inside the visitor's Colab runtime, not the Space. There is no web server, tunnel, Drive mount, token prompt or result upload to this site. Colab's own sign-in, availability, limits and paid compute charges still apply; it is not guaranteed free or cheaper.

The notebook defaults to this site's original 96³ phantom, bundled as tiny synthetic NIfTI files. Optional uploads accept **only publicly licensed or synthetic** aligned organ/tissue segmentations in seg2med's exact CT parameter-table schema. Native MR or other TotalSegmentator versions require conversion first; all three output contrasts remain supported. Never upload institutional or patient data to Colab. No public dataset has been selected or bundled. The notebook uses pinned MIT Space code and public `ddpm_ct256.pt` / `ddpm_mr256.pt` checkpoints; it does not publish or request private weights.

The selected canonical RAS slice is resampled with nearest-neighbor interpolation to fit a 512² field of view, preserving physical aspect ratio, before the trained 0.5 model zoom. Output is **one 256² image**, not a generated 3D volume or calibrated HU/MR measurement. Download contains a comparison PNG, raw prior/output `.npy` arrays and provenance JSON. Real renders use **all 500 consecutive DDPM steps**: the pinned scheduler cannot correctly skip timesteps.

**Model selection:** `Standard CT/MR 256` remains the default (`ddpm_ct256.pt` for CT; `ddpm_mr256.pt` for T1/T2). Opt into **Experimental multimodal ntxent** to use the public `ntxent16_model_100.pt` checkpoint for all three contrasts. Its conditioning is the selected modality's physics prior, not a class embedding. This research option is not validated for image quality or clinical use; it uses the same 256² slice pipeline. The exported provenance records the exact checkpoint and experimental flag. The website's **Run DDPM** button still uses the original Space, not this experimental model.

**No GPU allocated?** Accept Colab's CPU runtime to get a physics-only preview automatically. It exports segmentation + prior PNG, prior arrays and provenance, **not a DDPM image**; no checkpoint is downloaded. A short DDPM schedule would be mathematically invalid with the pinned scheduler, so we never present it as a CPU substitute. Reconnect a GPU and rerun setup for real rendering. Developers can try the same CPU path with `python colab/seg2med_colab.py --physics-only --output-dir seg2med-preview`.

Developer checks (Python 3.10–3.12; the normal frontend needs no Python packages):

```sh
python -m unittest discover -s colab -p 'test_*.py'
# Optional real-model CPU smoke test; GPU is the intended notebook runtime.
python -m venv .venv
.venv/bin/python -m pip install torch==2.8.0 torchvision==0.23.0 --index-url https://download.pytorch.org/whl/cpu
.venv/bin/python -m pip install -r colab/requirements.txt
SEG2MED_INTEGRATION=1 .venv/bin/python -m unittest discover -s colab -p 'test_*.py'
OMP_NUM_THREADS=4 .venv/bin/python colab/seg2med_colab.py --allow-cpu --steps 1 --output-dir test-results/colab
# Recreate the bundled phantom after changing its analytic geometry:
npx tsx colab/export-phantom.ts
```

One-step CPU runs verify loading/inference/export, not image quality or the actual Colab GPU path. The notebook creates an isolated **Python 3.11** environment with pinned PyTorch 2.8/CUDA 12.8 and scientific packages, independent of the host Colab kernel version (including Python 3.13). CUDA 12.8 includes Blackwell support for newer Colab GPUs as well as T4. Initial setup downloads that environment; no kernel restart is needed.

## Data boundary

This repository contains code and original programmatic geometry only. Do not add patient/institutional data, clinical examples without an explicit public license, secrets, private integration code, plans or study records. There is intentionally no arbitrary file upload on this public frontend. Development plans and private data configurations belong in the private `musetee/seg2med-dev` repository, not here. No analytics are installed.

## Build and deploy

```sh
npm test
npm run build
npm run preview -- --port 4173
```

Deploy `dist/` to GitHub Pages; `public/CNAME` targets `seg2med.musetee.org`. The custom domain needs a DNS CNAME to `musetee.github.io` and Pages configured to publish this repository. A Pages deployment workflow is included. No Hugging Face token belongs in the frontend: the current Space is public.

This is a research demonstration, not a clinical application.
