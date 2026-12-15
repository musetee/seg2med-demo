import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { createServer } from 'vite';

const chrome = [process.env.CHROME_BIN, 'google-chrome', 'chromium', 'chromium-browser']
  .find(bin => bin && spawnSync(bin, ['--version']).status === 0);

const fixture = `<!doctype html>
<output id="result"></output>
<script>
  const frame = document.createElement('iframe');
  frame.style.cssText = 'width:390px;height:900px;border:0';
  frame.src = '/';
  frame.onload = () => {
    const doc = frame.contentDocument;
    const root = doc.documentElement;
    const find = selector => doc.querySelector(selector);
    const rect = el => el.getBoundingClientRect();
    const fits = (el, outer) => rect(el).width > 0 &&
      rect(el).left >= rect(outer).left && rect(el).right <= rect(outer).right;
    const wraps = group => new Set([...group.children].map(el => rect(el).top)).size > 1;
    const tabStrip = find('.mode-tabs');
    const labTab = find('#tab-2d');
    const result = {
      viewport: root.clientWidth,
      page3d: root.scrollWidth,
      tabsFit: [...tabStrip.children].every(tab => fits(tab, root)),
      tabsWrap: wraps(tabStrip),
    };
    labTab.click();
    const dixon = find('#lab-mod-dixon');
    const modalities = dixon.parentElement;
    const table = find('#lab-own-table');
    const card = table.closest('.lab-tbl-card');
    const ownershipFits = fits(card, root) && (fits(table, card) || (() => {
      card.scrollLeft = card.scrollWidth;
      const scrolls = frame.contentWindow.getComputedStyle(card).overflowX === 'auto' &&
        card.scrollLeft > 0 && rect(table).right <= rect(card).right;
      card.scrollLeft = 0;
      return scrolls;
    })());
    dixon.click();
    Object.assign(result, {
      page2d: root.scrollWidth,
      labSelected: labTab.getAttribute('aria-selected') === 'true',
      modalitiesFit: [...modalities.children].every(button => fits(button, find('.lab-ctrl-bar'))),
      modalitiesWrap: wraps(modalities),
      dixonSelected: dixon.getAttribute('aria-pressed') === 'true',
      ownershipFits,
      tableRegionsAccessible: [...doc.querySelectorAll('.lab-tbl-card')].every(card => {
        const title = card.querySelector('.lab-tbl-title');
        return card.tabIndex === 0 && card.getAttribute('role') === 'region' &&
          title.textContent.trim() && card.getAttribute('aria-labelledby') === title.id;
      }),
    });
    document.querySelector('#result').textContent = JSON.stringify(result);
  };
  document.body.append(frame);
</script>`;

test('both demo modes fit a 390px viewport in Chromium', {
  skip: chrome || process.env.CI || process.env.CHROME_BIN ? false : 'Chromium not installed (set CHROME_BIN)',
}, async () => {
  assert(chrome, 'Install Chromium or set CHROME_BIN to run the mobile layout test');
  const profile = await mkdtemp(join(tmpdir(), 'seg2med-layout-'));
  const server = await createServer({
    logLevel: 'silent',
    server: { host: '127.0.0.1', port: 0 },
    plugins: [{
      name: 'mobile-layout-fixture',
      configureServer(server) {
        server.middlewares.use('/_mobile-layout', (_req, res) => {
          res.setHeader('Content-Type', 'text/html');
          res.end(fixture);
        });
      },
    }],
  });
  try {
    await server.listen();
    const url = server.resolvedUrls!.local[0];
    const { stdout } = await promisify(execFile)(chrome, [
      '--headless', '--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars',
      '--host-resolver-rules=MAP pulse.musetee.org ~NOTFOUND',
      `--user-data-dir=${profile}`, '--dump-dom', new URL('_mobile-layout', url).href,
    ], { timeout: 30_000 });
    const result = stdout.match(/<output id="result">(.+)<\/output>/)?.[1];
    assert(result, 'The Chromium layout fixture did not produce measurements');
    assert.deepEqual(JSON.parse(result), {
      viewport: 390,
      page3d: 390,
      tabsFit: true,
      tabsWrap: true,
      page2d: 390,
      labSelected: true,
      modalitiesFit: true,
      modalitiesWrap: true,
      dixonSelected: true,
      ownershipFits: true,
      tableRegionsAccessible: true,
    });
  } finally {
    await server.close();
    await rm(profile, { recursive: true, force: true });
  }
});
