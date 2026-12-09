import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import express from 'express';
import { createAiToolsRouter } from '../server/aiTools';
import {
  COSMETIC_INGREDIENTS,
  COSMETIC_PRESETS,
  buildCosmeticSpecText,
  calculateCosmeticBatch,
  normalizeLinesTo100,
} from '../src/utils/cosmeticFormulation';
import {
  ISO_22716_CHECKLIST,
  ISO_22716_DOMAINS,
  GLOBAL_REGULATORY_LIMITS,
  evaluateIso22716Batch,
  buildIso22716AuditDossierText,
  type AuditItemState,
} from '../src/utils/iso22716Standards';
import {
  simulateHlbEmulsion,
  simulatePhTitration,
  simulateStabilityChamber,
  simulateSensoryProfile,
} from '../src/utils/cosmeticLabSimulators';
import {
  LAB_SUPPLY_CATEGORIES,
  COSMETIC_LAB_SUPPLIES,
  calculateLabEquipmentAndPackagingBudget,
} from '../src/utils/cosmeticLabSupplies';

async function withServer(router: express.Router, run: (baseUrl: string) => Promise<void>) {
  const app = express();
  app.use(express.json());
  app.use('/api', router);
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('all curated COSMETIC_PRESETS balance cleanly to 100% and pass core formulation diagnostics', () => {
  assert.ok(COSMETIC_PRESETS.length >= 6);
  assert.ok(COSMETIC_INGREDIENTS.length >= 16);

  for (const preset of COSMETIC_PRESETS) {
    const res = calculateCosmeticBatch({
      category: preset.category,
      targetSkin: preset.targetSkin,
      unitWeightG: preset.unitWeightG,
      unitCount: 10,
      lines: preset.lines,
    });
    assert.equal(res.isBalanced, true, `Preset ${preset.id} is unbalanced (${res.totalPercent}%)`);
    assert.ok(res.stabilityScore >= 80, `Preset ${preset.id} scored too low (${res.stabilityScore})`);
    assert.equal(res.totalBatchGrams, preset.unitWeightG * 10);
    assert.ok(res.inciListDescending.length === res.rows.length);
  }
});

test('calculateCosmeticBatch detects microbial risk, emulsion separation, mist clouding, and dermal limits', () => {
  // 1. Unpreserved cream + low emulsifier
  const riskyCream = calculateCosmeticBatch({
    category: 'hydrating_cream',
    targetSkin: 'sensitive',
    unitWeightG: 50,
    unitCount: 5,
    lines: [
      { ingredientId: 'distilled_water', percent: 70 },
      { ingredientId: 'shea_butter', percent: 24 },
      { ingredientId: 'olivem_1000', percent: 1.5 }, // low emulsifier vs 24% oil
      { ingredientId: 'fragrance_blend', percent: 4.5 }, // high for facial cream & sensitive skin
    ],
  });
  const ids = Object.fromEntries(riskyCream.diagnostics.map((d) => [d.id, d.level]));
  assert.equal(ids['preservative-check'], 'alert');
  assert.equal(ids['emulsion-stability'], 'alert');
  assert.equal(ids['dermal-fragrance'], 'caution');
  assert.equal(ids['sensitive-skin'], 'caution');

  // 2. Mist without enough solubilizer
  const cloudyMist = calculateCosmeticBatch({
    category: 'botanical_mist',
    targetSkin: 'all',
    unitWeightG: 100,
    unitCount: 2,
    lines: [
      { ingredientId: 'distilled_water', percent: 95.5 },
      { ingredientId: 'polysorbate_20', percent: 1.0 },
      { ingredientId: 'preservative_geogard', percent: 1.0 },
      { ingredientId: 'fragrance_blend', percent: 2.5 }, // ratio 0.4:1 < 1.8
    ],
  });
  const mistCheck = cloudyMist.diagnostics.find((d) => d.id === 'solubilizer-clarity');
  assert.equal(mistCheck?.level, 'caution');

  // 3. Anhydrous makhmariya passes without preservative alert
  const balm = calculateCosmeticBatch({
    category: 'makhmariya_balm',
    targetSkin: 'all',
    unitWeightG: 20,
    unitCount: 4,
    lines: COSMETIC_PRESETS.find((p) => p.id === 'royal_oud_makhmariya')!.lines,
  });
  assert.equal(balm.diagnostics.some((d) => d.id === 'anhydrous-check' && d.level === 'pass'), true);
});

test('normalizeLinesTo100 balances carrier base and buildCosmeticSpecText formats descending INCI', () => {
  const unbalanced = [
    { ingredientId: 'distilled_water', percent: 60 },
    { ingredientId: 'glycerin', percent: 5 },
    { ingredientId: 'preservative_geogard', percent: 1 },
  ];
  const balanced = normalizeLinesTo100(unbalanced, 'facial_serum');
  const sum = balanced.reduce((acc, l) => acc + l.percent, 0);
  assert.equal(Number(sum.toFixed(2)), 100);
  assert.equal(balanced.find((l) => l.ingredientId === 'distilled_water')?.percent, 94);

  const res = calculateCosmeticBatch({
    category: 'facial_serum',
    targetSkin: 'all',
    unitWeightG: 30,
    unitCount: 5,
    lines: balanced,
  });
  const specEn = buildCosmeticSpecText(res, 'Hydra Serum', 'en');
  assert.match(specEn, /INCI: Aqua, Glycerin, Phenoxyethanol, Ethylhexylglycerin/);
});

test('POST /api/ai/cosmetic-advise validates input (400) and checks server key (503)', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    await withServer(createAiToolsRouter(), async (base) => {
      const badRes = await fetch(`${base}/api/ai/cosmetic-advise`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ingredients: [] }),
      });
      assert.equal(badRes.status, 400);
      const badJson = (await badRes.json()) as { code: string };
      assert.equal(badJson.code, 'EMPTY_COSMETIC_FORMULA');

      const missingKeyRes = await fetch(`${base}/api/ai/cosmetic-advise`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          formulaTitle: 'Rose Cream',
          category: 'hydrating_cream',
          ingredients: [{ name: 'Aqua', inci: 'Aqua', phase: 'A', percent: 70 }],
        }),
      });
      assert.equal(missingKeyRes.status, 503);
      const missingJson = (await missingKeyRes.json()) as { code: string };
      assert.equal(missingJson.code, 'MISSING_API_KEY');
    });
  } finally {
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
  }
});

test('CosmeticsStudio follows hygiene rules, uses motion/react animations, and is wired into App, Header, Breadcrumbs, Footer & HomeHub', () => {
  const studioSrc = readFileSync(join(process.cwd(), 'src/components/CosmeticsStudio.tsx'), 'utf8');
  assert.equal(/\bstyle=/.test(studioSrc), false, 'CosmeticsStudio must not use inline style=');
  assert.equal(/\b(window\.)?(confirm|prompt|alert)\s*\(/.test(studioSrc), false);
  assert.match(studioSrc, /from ['"]motion\/react['"]/);
  assert.match(studioSrc, /<MotionConfig\s+reducedMotion="user">/);
  assert.match(studioSrc, /<AnimatePresence\b/);
  assert.match(studioSrc, /layoutId="cosmetics-subtab-pill"/);
  assert.match(studioSrc, /subView === 'iso22716'/);
  assert.match(studioSrc, /evaluateIso22716Batch/);

  const appSrc = readFileSync(join(process.cwd(), 'src/App.tsx'), 'utf8');
  const headerSrc = readFileSync(join(process.cwd(), 'src/components/Header.tsx'), 'utf8');
  const crumbsSrc = readFileSync(join(process.cwd(), 'src/components/NavigationBreadcrumbs.tsx'), 'utf8');
  const footerSrc = readFileSync(join(process.cwd(), 'src/components/Footer.tsx'), 'utf8');
  const homeSrc = readFileSync(join(process.cwd(), 'src/components/HomeHub.tsx'), 'utf8');
  const arSrc = readFileSync(join(process.cwd(), 'src/components/HomeARPortals.tsx'), 'utf8');

  assert.match(appSrc, /<CosmeticsStudio\b/);
  assert.match(appSrc, /activeTab === 'cosmetics'/);
  assert.match(headerSrc, /id:\s*'cosmetics'/);
  assert.match(crumbsSrc, /tabConfigs\.cosmetics/);
  assert.match(footerSrc, /setActiveTab\('cosmetics'\)/);
  assert.match(homeSrc, /onNavigate\('cosmetics'\)/);
  assert.match(arSrc, /case 'cosmetics':/);
});

test('evaluateIso22716Batch handles anhydrous exemption, aqueous PET non-compliance, ISO 16128 index, and dossier export', () => {
  assert.equal(ISO_22716_DOMAINS.length, 5);
  assert.ok(ISO_22716_CHECKLIST.length >= 15);
  assert.ok(GLOBAL_REGULATORY_LIMITS.length >= 6);

  const states: Record<string, AuditItemState> = {};
  for (const item of ISO_22716_CHECKLIST) {
    states[item.id] = 'passed';
  }
  states['iso_17_pif'] = 'pending';

  // 1. Anhydrous makhmariya gets ISO 29621 exemption
  const balmPreset = COSMETIC_PRESETS.find((p) => p.id === 'royal_oud_makhmariya')!;
  const balmBatch = calculateCosmeticBatch({
    category: balmPreset.category,
    targetSkin: balmPreset.targetSkin,
    unitWeightG: balmPreset.unitWeightG,
    unitCount: 5,
    lines: balmPreset.lines,
  });
  const balmIso = evaluateIso22716Batch({
    category: balmPreset.category,
    targetSkin: balmPreset.targetSkin,
    result: balmBatch,
    checklistStates: states,
  });
  assert.equal(balmIso.microbialCategory, 'anhydrous_low_risk');
  assert.equal(balmIso.checks.find((c) => c.id === 'iso_microbial')?.status, 'compliant');
  assert.ok(balmIso.naturalOriginIndexPct >= 85 && balmIso.naturalOriginIndexPct <= 100);
  assert.equal(balmIso.auditSummary.criticalBlockers, 1);
  assert.equal(balmIso.auditSummary.passedCount, ISO_22716_CHECKLIST.length - 1);

  // 2. Unpreserved cream triggers ISO 11930 non_compliant & over-IFRA catches dermal ceiling violation
  const unsafeCream = calculateCosmeticBatch({
    category: 'hydrating_cream',
    targetSkin: 'sensitive',
    unitWeightG: 50,
    unitCount: 4,
    lines: [
      { ingredientId: 'distilled_water', percent: 75 },
      { ingredientId: 'shea_butter', percent: 18 },
      { ingredientId: 'olivem_1000', percent: 4 },
      { ingredientId: 'fragrance_blend', percent: 3 },
    ],
  });
  const creamIso = evaluateIso22716Batch({
    category: 'hydrating_cream',
    targetSkin: 'sensitive',
    result: unsafeCream,
    checklistStates: states,
  });
  assert.equal(creamIso.microbialCategory, 'category_2_general');
  assert.equal(creamIso.checks.find((c) => c.id === 'iso_microbial')?.status, 'non_compliant');
  assert.equal(creamIso.checks.find((c) => c.id === 'iso_ifra')?.status, 'non_compliant');

  // 3. Dossier text formatting in ar & en
  const dossierAr = buildIso22716AuditDossierText({
    formulaTitle: 'مخمرية العود',
    batchLot: 'LOT-22716-A',
    qaReviewer: 'QA Lead',
    paoMonths: 12,
    result: balmBatch,
    evaluation: balmIso,
    lang: 'ar',
  });
  const dossierEn = buildIso22716AuditDossierText({
    formulaTitle: 'Oud Balm',
    batchLot: 'LOT-22716-A',
    qaReviewer: 'QA Lead',
    paoMonths: 12,
    result: balmBatch,
    evaluation: balmIso,
    lang: 'en',
  });
  assert.match(dossierAr, /ISO 22716:2007/);
  assert.match(dossierAr, /LOT-22716-A/);
  assert.match(dossierEn, /IFRA Classification:/);
  assert.match(dossierEn, /INCI:/);
});

test('cosmetic lab simulators (HLB shear, pH titration, 45C chamber, sensory radar) and lab supplies catalog work accurately', () => {
  assert.ok(COSMETIC_INGREDIENTS.length >= 26);
  assert.ok(COSMETIC_PRESETS.length >= 8);
  assert.equal(LAB_SUPPLY_CATEGORIES.length, 6);
  assert.ok(COSMETIC_LAB_SUPPLIES.length >= 20);

  // Hygiene verify new studio simulator & supply views contain zero inline style= or native dialogs
  for (const fname of ['CosmeticSimulatorsLab.tsx', 'CosmeticSuppliesCatalog.tsx']) {
    const src = readFileSync(join(process.cwd(), 'src/components', fname), 'utf8');
    assert.equal(/\bstyle=/.test(src), false, `${fname} must not use inline style=`);
    assert.equal(/\b(window\.)?(confirm|prompt|alert)\s*\(/.test(src), false, `${fname} must not use native dialogs`);
  }

  const studioSrc = readFileSync(join(process.cwd(), 'src/components/CosmeticsStudio.tsx'), 'utf8');
  assert.match(studioSrc, /subView === 'simulators'/);
  assert.match(studioSrc, /subView === 'supplies'/);

  // 1. HLB Emulsion & Shear Simulator on velvet_shea_cream
  const creamPreset = COSMETIC_PRESETS.find((p) => p.id === 'velvet_shea_cream')!;
  const creamBatch = calculateCosmeticBatch({
    category: creamPreset.category,
    targetSkin: creamPreset.targetSkin,
    unitWeightG: creamPreset.unitWeightG,
    unitCount: 10,
    lines: creamPreset.lines,
  });
  const hlbOptimal = simulateHlbEmulsion({
    result: creamBatch,
    category: 'hydrating_cream',
    homogenizerRpm: 5000,
    shearMinutes: 5,
    processTempC: 75,
    coEmulsifierRatioPct: 5,
  });
  assert.equal(hlbOptimal.emulsionType, 'o_w_emulsion');
  assert.ok(hlbOptimal.dropletSizeUm < 3.5);
  assert.equal(hlbOptimal.stabilityStatus, 'optimal');
  assert.ok(hlbOptimal.predictedViscosityCp > 1000);

  // 2. pH Titration shifts upward with baseDrops and downward with acidDrops
  const basePh = simulatePhTitration({
    result: creamBatch,
    acidDrops: 0,
    baseDrops: 0,
    targetBufferProfile: 'skin_neutral',
  });
  const acidifiedPh = simulatePhTitration({
    result: creamBatch,
    acidDrops: 12,
    baseDrops: 0,
    targetBufferProfile: 'aha_bha_acid',
  });
  assert.ok(acidifiedPh.calibratedPh < basePh.calibratedPh);

  // 3. Accelerated Stability Chamber timeline & failure detection
  const chamberPass = simulateStabilityChamber({
    result: creamBatch,
    category: 'hydrating_cream',
    tempMode: '45c_accelerated',
    centrifugeRpm: 3000,
    packagingType: 'airless_pump',
    inspectWeek: 12,
  });
  assert.equal(chamberPass.timeline.length, 13);
  assert.equal(chamberPass.verdict, 'passed');

  // 4. Sensory Radar & Absorption
  const sensory = simulateSensoryProfile(creamBatch, 'hydrating_cream', 'dry');
  assert.ok(sensory.axes.cushionRichness > 40);
  assert.equal(sensory.absorptionTimeline.length, 6);

  // 5. Lab Equipment CapEx & Batch Packaging Budget
  const budget = calculateLabEquipmentAndPackagingBudget({
    selectedEquipmentIds: ['precision_balance_001g', 'digital_ph_meter_kit'],
    selectedPackagingId: 'pack_airless_pump_50ml',
    unitCount: 10,
  });
  assert.equal(budget.selectedToolsCount, 2);
  assert.equal(budget.equipmentCapexSar, 930);
  assert.equal(budget.packagingUnitSar, 6.5);
  assert.equal(budget.packagingBatchSar, 65);
});
