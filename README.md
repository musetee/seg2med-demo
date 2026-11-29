# seg2med · Anatomy becomes image

A public, synthetic-only 3D explorer for the **segmentation → physics-informed prior → DDPM** workflow. Existing research code remains in [seg2med/seg2med](https://github.com/seg2med/seg2med); live inference calls the [existing Hugging Face Space](https://huggingface.co/spaces/Zeyu0601/seg2med-demo).

```sh
npm ci && npm run dev
```

## What is real

- Both synchronized volume views render the same original 96³ analytic abdominal phantom. Rotate, zoom, cut away, or inspect axial/coronal/sagittal slices.
- Local CT, T1 GRE and T2 SPACE priors illustrate tissue-dependent attenuation/relaxation using explicit, approximate tissue parameters in `src/phantom.ts`. They are educational, not calibrated scanner simulations or the Space's exact parameter tables.
- **Run DDPM** uploads only that generated phantom's NIfTI labels, uses an isolated Gradio session, builds the selected axial slice, requests the Space's physics simulation, then runs its real DDPM. It never calls the Space's patient-sample loader.
- The model currently returns **one 2D axial slice**, not a full generated 3D volume. Results retain the contrast/slice they were generated for. No procedural texture or preview is presented as DDPM output. GPU quotas, checkpoint compatibility and Space uptime may prevent a run; errors stay visible.

## Visual direction

The owner selected the restrained dark Linear direction from [OpenDesign](https://github.com/nexu-io/open-design/tree/main/design-systems/linear-app). The page uses system-font fallbacks and no company marks. Color and typography tokens live in `src/style.css`, separate from anatomy, volume rendering and inference, so a later restyle need not replace the core workflow.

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
