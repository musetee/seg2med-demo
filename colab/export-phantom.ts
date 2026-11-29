// Regenerate the notebook's original synthetic NIfTI inputs, never patient data.
// Run from the repository root: npx tsx colab/export-phantom.ts
import { writeFile } from 'node:fs/promises';
import { makePhantom, phantomFiles } from '../src/phantom';

for (const [kind, file] of Object.entries(phantomFiles(makePhantom()))) {
  await writeFile(new URL(`./phantom-${kind}.nii.gz`, import.meta.url), new Uint8Array(await file.arrayBuffer()));
}
