"""Run the existing seg2med physics/DDPM in the visitor's notebook runtime."""

import argparse
import json
from pathlib import Path
import sys
import zipfile

SPACE = "Zeyu0601/seg2med-demo"
CODE_REVISION = "3fd4f94269c83071bae5b47afd1855862c7b64e3"
MODEL_REPO = "Zeyu0601/seg2med_model"
MODEL_REVISION = "d784277ed52a33b02994db109d2fb4d8addbb002"
MODALITIES = {"ct": 0, "t1": 1, "t2": 2}


def checkpoint_for(modality, model="standard"):
    if modality not in MODALITIES:
        raise ValueError("Choose ct, t1 or t2 output.")
    if model == "experimental":
        return "ntxent16_model_100.pt"
    if model != "standard":
        raise ValueError("Choose standard or experimental model.")
    return "ddpm_ct256.pt" if modality == "ct" else "ddpm_mr256.pt"


def load_upstream():
    from huggingface_hub import snapshot_download

    # Code and physics tables only: no sample images or volumes are downloaded.
    root = snapshot_download(
        SPACE, repo_type="space", revision=CODE_REVISION, token=False,
        # Upstream resolves __file__ to find adjacent CSV/YAML resources.
        # Materialize real files: HF's symlinked snapshot resolves into blobs/.
        local_dir=Path.home() / ".cache" / "seg2med-notebook" / CODE_REVISION,
        allow_patterns=[
            "seg2med_app/*.py", "seg2med_app/ui/inference_ddpm.yaml",
            "seg2med_physiosynth/*.py", "seg2med_physiosynth/params_*.csv",
            "seg2med_workflow/*.py", "seg2med_train/*.py",
            "seg2med_datasets/*.py",
        ],
    )
    sys.path.insert(0, root)
    return Path(root)


def prepare_labels(organs_path, tissues_path, slice_number, kind):
    """Validate a shared NIfTI grid, canonicalize to RAS, select one slice."""
    if kind != "ct":
        raise ValueError("Uploads require seg2med CT parameter-table IDs; convert native MR/other label schemas first.")
    import cv2
    import nibabel as nib
    import numpy as np
    import pandas as pd
    from seg2med_physiosynth.simulator import DEFAULT_CT_PARAMETERS

    organs, tissues = nib.load(organs_path), nib.load(tissues_path)
    if len(organs.shape) != 3 or organs.shape != tissues.shape:
        raise ValueError("Organ and tissue files must be matching 3D NIfTI volumes.")
    if not np.allclose(organs.affine, tissues.affine, atol=1e-4):
        raise ValueError("Organ and tissue affines differ. Resample to a shared grid first.")
    organs, tissues = nib.as_closest_canonical(organs), nib.as_closest_canonical(tissues)
    if not 1 <= slice_number <= organs.shape[2]:
        raise ValueError(f"Choose a canonical axial slice between 1 and {organs.shape[2]}.")
    arrays = [np.asarray(image.dataobj[:, :, slice_number - 1], dtype=np.float32) for image in (organs, tissues)]
    for array in arrays:
        if not np.isfinite(array).all() or (array < 0).any() or not np.equal(array, np.floor(array)).all():
            raise ValueError("Segmentations must contain finite, nonnegative integer labels.")
    table = pd.read_csv(DEFAULT_CT_PARAMETERS)
    valid_organs = {0} | {int(value) for value in table["Order Number"] if 0 < value < 200}
    if not set(np.unique(arrays[0])).issubset(valid_organs):
        raise ValueError("Unknown organ IDs. Use seg2med's CT parameter-table label set.")
    if not set(np.unique(arrays[1])).issubset({0, 1, 2, 3}):
        raise ValueError("Tissue IDs must be 0 background, 1 subcutaneous fat, 2 torso fat, 3 muscle.")
    if not any(array.any() for array in arrays):
        raise ValueError("The selected slice contains no segmentation. Choose a body slice.")

    # Fit the physical field of view to 512², preserving aspect ratio. The
    # original model then uses its trained 0.5 zoom to produce a 256² slice.
    physical_size = np.asarray(organs.shape[:2]) * np.asarray(organs.header.get_zooms()[:2])
    target = np.maximum(1, np.rint(512 * physical_size / physical_size.max()).astype(int))
    fitted = []
    for array in arrays:
        resized = cv2.resize(array, (int(target[1]), int(target[0])), interpolation=cv2.INTER_NEAREST)
        padding = [((512 - n) // 2, (512 - n + 1) // 2) for n in resized.shape]
        fitted.append(np.pad(resized.astype(np.int32), padding))
    return *fitted, list(organs.shape)


def prepare_prior(organs_path, tissues_path, modality, kind, slice_number):
    import numpy as np
    load_upstream()
    from seg2med_app.simulation.modality_simulator import simulate_modality
    from seg2med_physiosynth.simulator import create_body_contour, merge_segmentations

    if modality not in MODALITIES:
        raise ValueError("Choose ct, t1 or t2 output.")
    organs, tissues, source_shape = prepare_labels(organs_path, tissues_path, slice_number, kind)
    contour = create_body_contour(((organs > 0) | (tissues > 0)).astype(np.uint8), .5, min_area=0)
    labels = merge_segmentations(organs, tissues)
    prior = simulate_modality(contour, MODALITIES[modality], labels, kind)
    if not np.isfinite(prior).all():
        raise ValueError("Physics simulation produced nonfinite values.")
    return labels, prior, source_shape


def preview(organs_path, tissues_path, *, modality="ct", kind="ct", slice_number=51):
    labels, prior, source_shape = prepare_prior(organs_path, tissues_path, modality, kind, slice_number)
    return labels, prior, None, {
        "mode": "physics-only", "checkpoint": None, "steps": 0,
        "code_repository": SPACE, "code_revision": CODE_REVISION,
        "modality": modality, "input_label_set": kind,
        "canonical_source_shape": source_shape, "canonical_axial_slice_1_based": slice_number,
        "prior_shape": list(prior.shape), "output_shape": None, "device": "cpu",
        "scope": "CPU physics preview only. No DDPM model or checkpoint was run; not a clinical image.",
    }


def render(organs_path, tissues_path, *, modality="ct", kind="ct", slice_number=51,
           steps=500, seed=0, allow_cpu=False, model="standard"):
    import numpy as np
    import torch
    from huggingface_hub import hf_hub_download

    if modality not in MODALITIES or kind != "ct":
        raise ValueError("Choose CT, T1 or T2 output; inputs require seg2med CT parameter-table IDs.")
    if steps != 500 and not (allow_cpu and steps == 1):
        raise ValueError("DDPM requires 500 consecutive steps; only developer CPU smoke checks may use one step.")
    if not torch.cuda.is_available() and not allow_cpu:
        raise RuntimeError("No GPU connected. In Colab select Runtime > Change runtime type > T4 GPU, then reconnect.")
    model_file = checkpoint_for(modality, model)
    labels, prior, source_shape = prepare_prior(organs_path, tissues_path, modality, kind, slice_number)
    from seg2med_app.inference import infer_slice, load_inference_config
    from seg2med_train.networks.ddpm import seg2med_ddpm
    checkpoint = hf_hub_download(MODEL_REPO, model_file, revision=MODEL_REVISION, token=False)
    # ntxent is prior-conditioned (no class embedding): use the same strict-
    # loading DDPM architecture, not the class-conditioned multimodal preset.
    config = load_inference_config("DDPM", checkpoint)
    config.GPU_ID = [0]  # Colab exposes one GPU, not the lab preset's cuda:2.
    config.dataset.zoom = [.5, .5, 1.0]
    config.dataset.resized_size = [256, 256, None]
    config.ddpm.num_inference_steps = steps
    # Compiling a one-off notebook run adds substantial startup time.
    seg2med_ddpm.USE_TORCH_COMPILE = False
    torch.manual_seed(seed)
    print(f"Rendering {modality.upper()}, axial {slice_number}, {steps} steps on "
          f"{torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'CPU'}", flush=True)
    output = infer_slice(prior, MODALITIES[modality], config,
                         progress_callback=lambda current, total: print(f"DDPM {current}/{total}", flush=True)
                         if current == 1 or current % 25 == 0 or current == total else None)
    if output.shape != (256, 256) or not np.isfinite(output).all():
        raise ValueError("The model did not return a finite 256² slice.")
    metadata = {
        "mode": "ddpm",
        "code_repository": SPACE, "code_revision": CODE_REVISION,
        "model_repository": MODEL_REPO, "model_revision": MODEL_REVISION,
        "checkpoint": model_file, "modality": modality, "input_label_set": kind,
        "model_variant": model, "experimental": model == "experimental",
        "input_schema": "seg2med_physiosynth/params_ct.csv (not native MR or arbitrary TotalSegmentator versions)",
        "canonical_source_shape": source_shape, "canonical_axial_slice_1_based": slice_number,
        "prior_shape": list(prior.shape), "output_shape": list(output.shape),
        "steps": steps, "seed": seed, "torch_version": torch.__version__,
        "device": "cuda" if torch.cuda.is_available() else "cpu",
        "scope": "One synthetic/public segmentation slice, not a generated 3D volume or calibrated clinical image.",
        "geometry": "Nearest-neighbor fit to 512² preserving physical aspect ratio, then trained 0.5 model zoom.",
    }
    return labels, prior, output, metadata


def prepare_output_dir(output_dir):
    output_dir = Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    if any(output_dir.iterdir()):
        raise ValueError("Choose an empty output directory so artifacts from separate runs cannot mix; existing files were not changed.")
    return output_dir


def save_result(result, output_dir):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    import numpy as np

    labels, prior, output, metadata = result
    output_dir = prepare_output_dir(output_dir)
    images = [labels, prior]
    titles = ["Segmentation", "Physics prior · CPU preview" if output is None else "Physics prior"]
    if output is not None:
        images.append(output)
        titles.append("DDPM · " + metadata["modality"].upper())
    fig, axes = plt.subplots(1, len(images), figsize=(4 * len(images), 4), facecolor="#08090a")
    for axis, image, title, cmap in zip(axes, images, titles, ("tab20", "gray", "gray")):
        axis.imshow(image.T, origin="lower", cmap=cmap, interpolation="nearest")
        axis.set_title(title, color="#f7f8f8")
        axis.axis("off")
    fig.tight_layout()
    fig.savefig(output_dir / "comparison.png", dpi=150, facecolor=fig.get_facecolor())
    plt.close(fig)
    np.save(output_dir / "prior.npy", prior)
    files = ["comparison.png", "prior.npy", "provenance.json"]
    if output is not None:
        np.save(output_dir / "ddpm.npy", output)
        files.append("ddpm.npy")
    (output_dir / "provenance.json").write_text(json.dumps(metadata, indent=2) + "\n")
    with zipfile.ZipFile(output_dir / "seg2med-render.zip", "w", zipfile.ZIP_DEFLATED) as archive:
        for name in files:
            archive.write(output_dir / name, name)
    return output_dir


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--organs", default=str(Path(__file__).with_name("phantom-organs.nii.gz")))
    parser.add_argument("--tissues", default=str(Path(__file__).with_name("phantom-tissue.nii.gz")))
    parser.add_argument("--modality", choices=MODALITIES, default="ct")
    parser.add_argument("--model", choices=["standard", "experimental"], default="standard")
    parser.add_argument("--kind", choices=["ct"], default="ct")
    parser.add_argument("--slice", type=int, default=51)
    parser.add_argument("--steps", type=int, default=500)
    parser.add_argument("--seed", type=int, default=0)
    parser.add_argument("--output-dir", required=True)
    parser.add_argument("--allow-cpu", action="store_true", help="Slow developer smoke testing only.")
    parser.add_argument("--physics-only", action="store_true", help="CPU prior preview without loading a DDPM checkpoint.")
    args = parser.parse_args()
    prepare_output_dir(args.output_dir)
    if args.physics_only:
        print("CPU physics preview only: no DDPM model/checkpoint will run.", flush=True)
        result = preview(args.organs, args.tissues, modality=args.modality, kind=args.kind, slice_number=args.slice)
    else:
        result = render(args.organs, args.tissues, modality=args.modality, kind=args.kind,
                        slice_number=args.slice, steps=args.steps, seed=args.seed, allow_cpu=args.allow_cpu,
                        model=args.model)
    save_result(result, args.output_dir)
    print("Saved comparison, raw arrays and provenance in " + args.output_dir)
