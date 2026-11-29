/**
 * Phase 3 — the admin panel is no longer Arabic-only.
 *
 * The panel keys every string by its Arabic source text and resolves the current
 * language, degrading to English and finally to the Arabic source, so a missing
 * translation can never render an empty label.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { ADMIN_STRINGS, T, TP, adminCoverage, adminDir, adminLocale, adminStringCount, listSep, reactiveMap, setAdminLang } from '../src/admin/adminL10n';

test('Arabic is the source language and always renders the original text', () => {
  setAdminLang('ar');
  assert.equal(T('نظرة عامة'), 'نظرة عامة');
  assert.equal(T('قاعدة المعرفة'), 'قاعدة المعرفة');
  assert.equal(T('رمز الإدارة'), 'رمز الإدارة');
  assert.equal(adminDir(), 'rtl');
});

test('English translations resolve for the admin shell', () => {
  setAdminLang('en');
  assert.equal(T('نظرة عامة'), 'Overview');
  assert.equal(T('المساعد الإداري'), 'Admin assistant');
  assert.equal(T('مختبر المساعد'), 'Assistant sandbox');
  assert.equal(T('مكتمل'), 'Completed');
  assert.equal(adminDir(), 'ltr');
});

test('a language without its own entry degrades to English, never to an empty label', () => {
  setAdminLang('fr');
  assert.equal(T('نظرة عامة'), 'Overview');
  setAdminLang('fa');
  assert.equal(T('الخدمات'), 'Services');
  assert.equal(adminDir(), 'rtl');
});

test('unknown strings pass through untouched (nothing can go blank)', () => {
  setAdminLang('en');
  assert.equal(T('نص غير موجود في القاموس'), 'نص غير موجود في القاموس');
});

test('the dictionary carries the admin shell with full English coverage', () => {
  assert.ok(adminStringCount() >= 300, `expected a populated dictionary, got ${adminStringCount()}`);
  assert.equal(adminCoverage('en'), adminStringCount());
  for (const entry of Object.values(ADMIN_STRINGS)) {
    const english = entry.en;
    assert.equal(typeof english, 'string');
    assert.ok((english ?? '').length > 0);
  }
});

test('TP() fills runtime values into a translated template', () => {
  setAdminLang('en');
  assert.equal(TP('إشعار البريد متاح: {email}', { email: 'a@b.com' }), 'Email notification available: a@b.com');
  setAdminLang('ar');
  assert.equal(TP('إشعار البريد متاح: {email}', { email: 'a@b.com' }), 'إشعار البريد متاح: a@b.com');
  setAdminLang('en');
  // unknown placeholders and unused vars must not break the message
  assert.equal(TP('إشعار البريد متاح: {email}', {}), 'Email notification available: {email}');
});

test('the list separator and date locale follow the chosen language', () => {
  setAdminLang('en');
  assert.equal(listSep(), ', ');
  assert.equal(adminLocale(), 'en');
  setAdminLang('ar');
  assert.equal(listSep(), '، ');
  assert.equal(adminLocale(), 'ar-EG');
});

test('reactiveMap re-translates its labels when the language changes', () => {
  const labels = reactiveMap(() => ({ ok: T('ممتاز') }));
  setAdminLang('en');
  assert.equal(labels.ok, 'Excellent');
  setAdminLang('ar');
  assert.equal(labels.ok, 'ممتاز');
});

test('no admin screen still ships a hard-coded Arabic label', () => {
  // The only Arabic that may stay in code is the comma inside the CSV split regex.
  const allow = /[,،]/;
  for (const file of ['AdminApp.tsx', 'SupervisorPanel.tsx', 'UpdatesPanel.tsx']) {
    let src = readFileSync(new URL(`../src/admin/${file}`, import.meta.url), 'utf8');
    src = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    src = src.replace(/TP\('(?:[^'\\]|\\.)*'[^)]*\)/g, '').replace(/T\('(?:[^'\\]|\\.)*'\)/g, '');
    const offenders = src
      .split('\n')
      .map((line, index) => [index + 1, line] as const)
      .filter(([, line]) => /[\u0600-\u06FF]/.test(line) && !allow.test(line));
    assert.deepEqual(offenders, [], `${file} still has untranslated Arabic: ${JSON.stringify(offenders.slice(0, 3))}`);
  }
});

test('AdminApp low-stock and out-of-stock alerts use Framer Motion gentle shake animation with reduced-motion support', () => {
  const adminSrc = readFileSync(new URL('../src/admin/AdminApp.tsx', import.meta.url), 'utf8');
  assert.match(adminSrc, /from ['"]motion\/react['"]/);
  assert.match(adminSrc, /<MotionConfig\s+reducedMotion="user">/);
  assert.match(adminSrc, /STOCKOUT_CARD_SHAKE/);
  assert.match(adminSrc, /STOCKOUT_CARD_HOVER_SHAKE/);
  assert.match(adminSrc, /STOCKOUT_BADGE_PERIODIC_SHAKE\s*=\s*\{[\s\S]*rotate:\s*\[[\s\S]*x:\s*\[[\s\S]*repeat:\s*Infinity/);
  assert.match(adminSrc, /function ProductsPanel\(\)[\s\S]*animate=\{STOCKOUT_BADGE_PERIODIC_SHAKE\}[\s\S]*\{T\('نفد المخزون'\)\}/);

  const merchantAdminSrc = readFileSync(new URL('../src/components/AdminMerchantManagement.tsx', import.meta.url), 'utf8');
  assert.match(merchantAdminSrc, /from ['"]motion\/react['"]/);
  assert.match(merchantAdminSrc, /<MotionConfig\s+reducedMotion="user">/);
  assert.match(merchantAdminSrc, /MERCHANT_STOCKOUT_BADGE_SHAKE\s*=\s*\{[\s\S]*rotate:\s*\[[\s\S]*x:\s*\[[\s\S]*repeat:\s*Infinity/);
  assert.match(merchantAdminSrc, /out_of_stock:\s*\{\s*ar:'نفد المخزون'/);
  assert.match(merchantAdminSrc, /animate=\{MERCHANT_STOCKOUT_BADGE_SHAKE\}[\s\S]*\{L\('out_of_stock'\)\}/);
  assert.match(merchantAdminSrc, /critical-stock-row/);

  assert.match(adminSrc, /function ProductsPanel\(\)[\s\S]*critical-stock-row/);

  const cssSrc = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
  const pulseBlock = cssSrc.match(/@keyframes\s+critical-stock-pulse\s*\{[\s\S]*?\n\}/)?.[0] ?? '';
  assert.ok(pulseBlock.length > 0, 'critical-stock-pulse keyframes missing from index.css');
  assert.match(pulseBlock, /border-color:/);
  assert.match(pulseBlock, /background-color:/);
  assert.equal(/\btransform\s*:/.test(pulseBlock), false, 'critical-stock-pulse should pulse color/border only, distinct from shake');
  assert.match(cssSrc, /\.critical-stock-row\s*\{[\s\S]*animation:\s*critical-stock-pulse/);
});

test('Product admin panels allow individual alert level configuration and show warning icon when approaching zero', () => {
  const adminSrc = readFileSync(new URL('../src/admin/AdminApp.tsx', import.meta.url), 'utf8');
  assert.match(adminSrc, /ProductAlertThresholdInput/);
  assert.match(adminSrc, /function ProductsPanel\(\)[\s\S]*p\.reorderLevel \?\? DEFAULT_REORDER_LEVEL/);
  assert.match(adminSrc, /isApproachingZero[\s\S]*<TriangleAlert[\s\S]*\{T\('قارب على النفاد'\)\}/);
  assert.match(adminSrc, /T\('مستوى التنبيه \(حد المخزون\)'\)/);

  const merchantAdminSrc = readFileSync(new URL('../src/components/AdminMerchantManagement.tsx', import.meta.url), 'utf8');
  assert.match(merchantAdminSrc, /approaching_stockout:\s*\{\s*ar:'قارب على النفاد'/);
  assert.match(merchantAdminSrc, /alert_level:\s*\{\s*ar:'مستوى التنبيه'/);
  assert.match(merchantAdminSrc, /updateProductAlertLevel/);
  assert.match(merchantAdminSrc, /isApproachingZero[\s\S]*<AlertTriangle[\s\S]*\{L\('approaching_stockout'\)\}/);
});


