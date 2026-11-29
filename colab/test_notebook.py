"""Fast offline checks: no scientific packages, model downloads or GPU needed."""
import json
import ast
import contextlib
import io
from pathlib import Path
import re
import tempfile
import unittest
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent


class NotebookTest(unittest.TestCase):
    def test_repeated_upload_of_the_same_compressed_filename(self):
        notebook = json.loads((ROOT / "colab/seg2med.ipynb").read_text())
        functions = [node for cell in notebook["cells"] if cell["cell_type"] == "code"
                     for node in ast.walk(ast.parse("".join(cell["source"])))
                     if isinstance(node, ast.FunctionDef) and node.name == "upload_one"]
        self.assertEqual(len(functions), 1)
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            class Files:
                def upload(self, target_dir=""):
                    folder = Path(target_dir) if target_dir else root
                    target = folder / "labels.nii.gz"
                    if target.exists():
                        target = folder / "labels.nii (1).gz"
                    target.write_bytes(b"synthetic fixture")
                    return {str(target): target.read_bytes()}
            scope = {"Path": Path, "files": Files(), "tempfile": tempfile, "upload_dir": root}
            exec(compile(ast.Module(body=functions, type_ignores=[]), "upload-cell", "exec"), scope)
            with contextlib.redirect_stdout(io.StringIO()):
                for destination in ("organs", "tissues"):
                    path = scope["upload_one"]("Synthetic input", destination)
                    self.assertEqual(path.read_bytes(), b"synthetic fixture")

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
