import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';

test('production assets resolve at both a custom-domain root and a Pages subdirectory', async () => {
  const result = await build({ logLevel: 'silent', build: { write: false } });
  assert(!Array.isArray(result) && 'output' in result);
  const files = new Set(result.output.map(file => file.fileName));
  const page = result.output.find(file => file.fileName === 'index.html');
  assert(page?.type === 'asset' && typeof page.source === 'string');
  const references = [...page.source.matchAll(/(?:src|href)="([^"]+)"/g)];
  assert(references.some(([, reference]) => reference.endsWith('.js')));
  assert(references.some(([, reference]) => reference.endsWith('.css')));

  for (const mount of ['/', '/seg2med-demo/']) {
    const pageUrl = new URL(mount, 'https://example.org');
    for (const [, reference] of references) {
      if (reference === 'https://pulse.musetee.org/t.js') continue;
      const assetUrl = new URL(reference, pageUrl);
      assert.equal(assetUrl.origin, pageUrl.origin);
      assert(assetUrl.pathname.startsWith(mount), `${reference} escapes the ${mount} deployment`);
      const fileName = assetUrl.pathname.slice(mount.length);
      assert(files.has(fileName) || existsSync(join('public', fileName)), `${reference} has no deployed file`);
    }
  }
});
