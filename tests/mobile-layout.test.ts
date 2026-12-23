import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { createServer } from 'vite';

const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
const markup = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8');
const [base, mobile] = css.split('@media (max-width: 720px) {');

test('slice controls move above the viewers only on mobile', () => {
  assert.match(markup, /class="pipeline"[\s\S]*class="slice-toolbar"[\s\S]*class="status-bar"/);
  assert.doesNotMatch(base, /\.slice-toolbar\s*\{[^}]*\b(?:order|position):/);
  assert.match(mobile, /\.workspace\s*\{[^}]*display:\s*flex;[^}]*flex-direction:\s*column/);
  assert.match(mobile, /\.pipeline\s*\{[^}]*order:\s*2/);
  assert.match(mobile, /\.slice-toolbar\s*\{[^}]*order:\s*1/);
  assert.match(mobile, /\.status-bar\s*\{[^}]*order:\s*3/);
});

test('mobile slice controls stick below the masthead without an ancestor scroll container', () => {
  assert.match(mobile, /\.workspace\s*\{[^}]*overflow:\s*clip/);
  const controls = mobile.match(/\.slice-toolbar\s*\{([^}]*)\}/)?.[1] ?? '';
  assert.match(controls, /position:\s*sticky/);
  assert.match(controls, /top:\s*var\(--masthead-height/);
});

test('mobile focus scrolling reserves space for both sticky bars', () => {
  assert.match(mobile, /html\s*\{[^}]*scroll-padding-top:\s*calc\(var\(--masthead-height,\s*52px\)\s*\+\s*var\(--slice-toolbar-height,\s*96px\)\s*\+\s*12px\)/);
});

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
      tabsFit: fits(tabStrip, root) && [...tabStrip.children].every(tab =>
        fits(tab, tabStrip) && tab.scrollWidth <= tab.clientWidth),
    };
    labTab.click();
    const dixon = find('#lab-mod-dixon');
    const modalities = dixon.parentElement;
    const table = find('#lab-own-table');
    const card = table.closest('.lab-tbl-card');
    const title = find('#lab-own-title');
    const ownershipFits = fits(card, root) && (fits(table, card) || (() => {
      card.scrollLeft = card.scrollWidth;
      const scrolls = frame.contentWindow.getComputedStyle(card).overflowX === 'auto' &&
        card.scrollLeft > 0 && rect(table).right <= rect(card).right && fits(title, card);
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
    cacheDir: join(profile, 'vite'),
    server: { host: '127.0.0.1', port: 0 },
    plugins: [{
      name: 'mobile-layout-fixture',
      transformIndexHtml: html => html.replace(/<script[^>]*pulse\.musetee\.org[^>]*><\/script>/, ''),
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
      `--user-data-dir=${join(profile, 'chrome')}`, '--dump-dom', new URL('_mobile-layout', url).href,
    ], { timeout: 30_000 });
    const result = stdout.match(/<output id="result">(.+)<\/output>/)?.[1];
    assert(result, 'The Chromium layout fixture did not produce measurements');
    assert.deepEqual(JSON.parse(result), {
      viewport: 390,
      page3d: 390,
      tabsFit: true,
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
