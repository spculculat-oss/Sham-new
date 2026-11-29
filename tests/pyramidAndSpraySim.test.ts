import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const readComponent = (name: string) =>
  readFileSync(fileURLToPath(new URL(`../src/components/${name}`, import.meta.url)), 'utf8');

test('FragrancePyramidGraphic renders inside-pyramid animated blend quantities by default with MotionConfig', () => {
  const src = readComponent('FragrancePyramidGraphic.tsx');

  assert.match(src, /from 'motion\/react'/);
  assert.match(src, /<MotionConfig reducedMotion="user">/);
  // Defaults to the interactive animated blend pyramid rather than bare geometric overlay
  assert.match(src, /useState<'3d_ar' \| '2d_svg'>\('2d_svg'\)/);
  // Displays percentage, grams, and ml quantities inside each pyramid tier chamber
  assert.match(src, /L\('inside_blend_title'\)/);
  assert.match(src, /\{formatNum\(note\.percentageOfOil, 1\)\}%/);
  assert.match(src, /\{formatNum\(nWeight\)\} g/);
  assert.match(src, /\{formatNum\(nVol\)\} ml/);
  // Simulator toggle uses localized L('toggle_sim_hide') / L('toggle_sim_open')
  assert.match(src, /L\('toggle_sim_hide'\)/);
  assert.match(src, /L\('toggle_sim_open'\)/);
});

test('PerfumeSpraySimulator defaults to HiDPI interactive physics stage with live evaporation kinetic curve', () => {
  const src = readComponent('PerfumeSpraySimulator.tsx');

  assert.match(src, /from 'motion\/react'/);
  assert.match(src, /<MotionConfig reducedMotion="user">/);
  assert.match(src, /useState<'3d_ar' \| '2d_canvas'>\('2d_canvas'\)/);
  assert.match(src, /ResizeObserver/);
  assert.match(src, /window\.devicePixelRatio/);
  // Live 3-layer evaporation curve & localized controls
  assert.match(src, /L\('curve_title'\)/);
  assert.match(src, /L\('play_sim'\)/);
  assert.match(src, /L\('pause_sim'\)/);
  assert.match(src, /L\('preset_0m'\)/);
  assert.match(src, /L\('callout_nozzle'\)/);
  assert.match(src, /L\('callout_flash'\)/);
  assert.match(src, /L\('callout_skin'\)/);
});
