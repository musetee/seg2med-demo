"""Opt-in array/input integration checks against the pinned public source."""
import os
from pathlib import Path
import tempfile
import unittest


@unittest.skipUnless(os.environ.get("SEG2MED_INTEGRATION") == "1", "set SEG2MED_INTEGRATION=1; scientific dependencies required")
class RendererTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import seg2med_colab
        cls.renderer = seg2med_colab
        cls.renderer.load_upstream()

    def test_rejects_unmapped_native_mr_ids_instead_of_relabeling_anatomy(self):
        root = Path(__file__).parent
        with self.assertRaisesRegex(ValueError, "CT parameter-table IDs"):
            self.renderer.prepare_labels(root / "phantom-organs.nii.gz", root / "phantom-tissue.nii.gz", 51, "mr")

    def test_shortened_ddpm_schedule_is_not_offered_as_a_real_render(self):
        with self.assertRaisesRegex(ValueError, "500 consecutive"):
            self.renderer.render("unused", "unused", steps=50)

    def test_phantom_priors_use_the_real_tables_for_all_three_contrasts(self):
        import numpy as np
        from seg2med_app.simulation.modality_simulator import simulate_modality
        from seg2med_physiosynth.simulator import create_body_contour, merge_segmentations

        root = Path(__file__).parent
        organs, tissues, shape = self.renderer.prepare_labels(
            root / "phantom-organs.nii.gz", root / "phantom-tissue.nii.gz", 51, "ct")
        self.assertEqual(shape, [96, 96, 96])
        self.assertEqual(organs.shape, (512, 512))
        contour = create_body_contour(((organs > 0) | (tissues > 0)).astype(np.uint8), .5, 0)
        labels = merge_segmentations(organs, tissues)
        priors = [simulate_modality(contour, modality, labels, "ct") for modality in range(3)]
        for prior in priors:
            self.assertEqual(prior.shape, (512, 512))
            self.assertTrue(np.isfinite(prior).all())
            self.assertGreater(np.ptp(prior), 0)
        self.assertFalse(np.allclose(priors[0], priors[1]))
        self.assertFalse(np.allclose(priors[1], priors[2]))

    def test_upload_validation_and_canonical_orientation(self):
        import nibabel as nib
        import numpy as np

        with tempfile.TemporaryDirectory() as directory:
            organs_path, tissues_path = (Path(directory) / name for name in ("organs.nii.gz", "tissues.nii.gz"))
            data = np.zeros((2, 3, 4), dtype=np.uint8)
            data[0, 1, 2] = 1
            affine = np.diag([-1., 1., 1., 1.])
            nib.save(nib.Nifti1Image(data, affine), organs_path)
            nib.save(nib.Nifti1Image(np.zeros_like(data), affine), tissues_path)
            organs, _, _ = self.renderer.prepare_labels(organs_path, tissues_path, 3, "ct")
            self.assertGreater(np.where(organs == 1)[0].mean(), 256, "LAS source must flip into RAS")
            with self.assertRaisesRegex(ValueError, "between 1 and 4"):
                self.renderer.prepare_labels(organs_path, tissues_path, 5, "ct")
            with self.assertRaisesRegex(ValueError, "no segmentation"):
                self.renderer.prepare_labels(organs_path, tissues_path, 1, "ct")
            data[0, 1, 2] = 255
            nib.save(nib.Nifti1Image(data, affine), organs_path)
            with self.assertRaisesRegex(ValueError, "Unknown organ IDs"):
                self.renderer.prepare_labels(organs_path, tissues_path, 3, "ct")
            nib.save(nib.Nifti1Image(data, np.eye(4)), tissues_path)
            with self.assertRaisesRegex(ValueError, "affines differ"):
                self.renderer.prepare_labels(organs_path, tissues_path, 3, "ct")
