"""Fast offline checks: no scientific packages, model downloads or GPU needed."""
import json
from pathlib import Path
import re
import unittest
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent


class NotebookTest(unittest.TestCase):
    def test_all_code_cells_compile_and_have_no_saved_output(self):
        notebook = json.loads((ROOT / "colab/seg2med.ipynb").read_text())
        self.assertEqual(notebook["nbformat"], 4)
        self.assertEqual(notebook["metadata"]["accelerator"], "GPU")
        for index, cell in enumerate(notebook["cells"]):
            if cell["cell_type"] == "code":
                with self.subTest(cell=index):
                    compile("".join(cell["source"]), f"cell-{index}", "exec")
                    self.assertEqual(cell["outputs"], [])
                    self.assertIsNone(cell["execution_count"])

    def test_frontend_colab_link_resolves_to_the_shipped_notebook(self):
        source = (ROOT / "src/main.ts").read_text()
        link = re.search(r"const COLAB_URL='([^']+)'", source).group(1)
        parsed = urlparse(link)
        self.assertEqual(parsed.scheme, "https")
        self.assertEqual(parsed.netloc, "colab.research.google.com")
        prefix = "/github/musetee/seg2med-demo/blob/main/"
        self.assertTrue(parsed.path.startswith(prefix))
        self.assertTrue((ROOT / parsed.path.removeprefix(prefix)).is_file())
