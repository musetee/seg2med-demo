import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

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
