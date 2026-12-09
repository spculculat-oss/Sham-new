import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPresetSources,
  filterAndSortConcentrationRows,
  filterAndSortFormulaSources,
  normalizeIngredientToken,
  type ComputedFormulaRow,
} from '../src/community/ConcentrationInspector';
import type { Post } from '../src/community/api';

function makeMockPost(id: string, title: string, concentrationPercent: number, notes: { nameEn: string; nameAr: string; category: 'top' | 'heart' | 'base'; percentageOfOil: number }[]): Post {
  return {
    id,
    body: title,
    image: null,
    visibility: 'public',
    createdAt: '2026-12-09T10:00:00.000Z',
    editedAt: null,
    author: {
      id: 'u1',
      handle: 'perfumer1',
      name: 'Atelier Test',
      avatar: null,
      bio: '',
      country: 'SA',
      craftLevel: 'artisan',
      role: 'user',
      online: true,
      lastSeen: '2026-12-09T10:00:00.000Z',
    },
    mine: false,
    comments: 0,
    reactions: {},
    myReaction: null,
    recipe: {
      id: `rec-${id}`,
      title,
      data: {
        formulation: {
          concentrationPercent,
          bottleVolumeMl: 50,
          waterPercent: 1,
          fixativePercent: 1.5,
          oilDensity: 0.94,
        },
        pyramidNotes: notes,
      },
    },
  };
}

test('buildPresetSources classifies feed recipes and curated formulas into fragrance families', () => {
  const posts = [
    makeMockPost('p1', 'Royal Velvet Oud', 28, [
      { nameEn: 'Aged Cambodian Oud', nameAr: 'دهن عود كمبودي', category: 'base', percentageOfOil: 40 },
      { nameEn: 'Damask Rose', nameAr: 'ورد دمشقي', category: 'heart', percentageOfOil: 35 },
      { nameEn: 'Calabrian Bergamot', nameAr: 'برغموت', category: 'top', percentageOfOil: 25 },
    ]),
  ];

  const sources = buildPresetSources('en', posts);
  assert.ok(sources.length >= 6, 'Includes feed post plus curated library benchmarks');
  assert.equal(sources[0].id, 'post:p1');
  assert.equal(sources[0].primaryFamily, 'oriental');
  assert.ok(sources[0].families.includes('floral'));
  assert.ok(sources[0].families.includes('fresh'));
});

test('filterAndSortFormulaSources filters by fragrance family, ingredient token, search query, and sorts by concentration', () => {
  const sources = buildPresetSources('en', []);

  // Filter by floral family
  const floralFormulas = filterAndSortFormulaSources(sources, {
    family: 'floral',
    ingredientToken: 'all',
    ingredientQuery: '',
    formulaSort: 'concDesc',
  });
  assert.ok(floralFormulas.length >= 1);
  assert.ok(floralFormulas.every((s) => s.families.includes('floral')));
  for (let i = 1; i < floralFormulas.length; i++) {
    assert.ok(floralFormulas[i - 1].concentratePct >= floralFormulas[i].concentratePct);
  }

  // Filter by CAS / ingredient query ("8007-75-8" is Calabrian Bergamot)
  const bergamotFormulas = filterAndSortFormulaSources(sources, {
    family: 'all',
    ingredientToken: 'all',
    ingredientQuery: '8007-75-8',
    formulaSort: 'concAsc',
  });
  assert.ok(bergamotFormulas.length >= 1);
  assert.ok(bergamotFormulas.some((s) => s.entries.some((e) => e.casNumber === '8007-75-8')));
  for (let i = 1; i < bergamotFormulas.length; i++) {
    assert.ok(bergamotFormulas[i - 1].concentratePct <= bergamotFormulas[i].concentratePct);
  }
});

test('filterAndSortConcentrationRows filters compounds by family/ingredient/origin and sorts accurately without losing chemical precision', () => {
  const rows: ComputedFormulaRow[] = [
    {
      key: '1',
      nameAr: 'برغموت',
      nameEn: 'Calabrian Bergamot',
      layer: 'top',
      family: 'fresh',
      origin: 'natural',
      oilSharePct: 15,
      casNumber: '8007-75-8',
      densityGPerMl: 0.88,
      ifraMaxFinalPct: null,
      finalBlendPct: 3.0,
      volumeMl: 1.5,
      massG: 1.32,
      status: 'nominal',
      ifraRatio: null,
    },
    {
      key: '2',
      nameAr: 'دهن عود',
      nameEn: 'Aged Cambodian Oud',
      layer: 'base',
      family: 'oriental',
      origin: 'natural',
      oilSharePct: 50,
      casNumber: '94350-01-3',
      densityGPerMl: 0.985,
      ifraMaxFinalPct: null,
      finalBlendPct: 10.0,
      volumeMl: 5.0,
      massG: 4.925,
      status: 'nominal',
      ifraRatio: null,
    },
    {
      key: '3',
      nameAr: 'بيتا داماسينون',
      nameEn: 'beta-Damascenone',
      layer: 'heart',
      family: 'floral',
      origin: 'synthetic',
      oilSharePct: 0.5,
      casNumber: '23696-85-7',
      densityGPerMl: 0.948,
      ifraMaxFinalPct: 0.043,
      finalBlendPct: 0.1,
      volumeMl: 0.05,
      massG: 0.0474,
      status: 'exceeds',
      ifraRatio: 0.1 / 0.043,
    },
  ];

  // Filter by oriental family
  const orientalRows = filterAndSortConcentrationRows(rows, {
    family: 'oriental',
    origin: 'all',
    ingredientToken: 'all',
    ingredientQuery: '',
    sortBy: 'finalPct',
    sortDir: 'desc',
    lang: 'en',
  });
  assert.equal(orientalRows.length, 1);
  assert.equal(orientalRows[0].nameEn, 'Aged Cambodian Oud');

  // Filter by synthetic origin only
  const syntheticRows = filterAndSortConcentrationRows(rows, {
    family: 'all',
    origin: 'synthetic',
    ingredientToken: 'all',
    ingredientQuery: '',
    sortBy: 'finalPct',
    sortDir: 'desc',
    lang: 'en',
  });
  assert.equal(syntheticRows.length, 1);
  assert.equal(syntheticRows[0].nameEn, 'beta-Damascenone');

  // Filter by natural origin only
  const naturalRows = filterAndSortConcentrationRows(rows, {
    family: 'all',
    origin: 'natural',
    ingredientToken: 'all',
    ingredientQuery: '',
    sortBy: 'finalPct',
    sortDir: 'desc',
    lang: 'en',
  });
  assert.equal(naturalRows.length, 2);
  assert.ok(naturalRows.every((r) => r.origin === 'natural'));

  // Sort by origin (synthetic first when DESC, natural first when ASC)
  const originDesc = filterAndSortConcentrationRows(rows, {
    family: 'all',
    origin: 'all',
    ingredientToken: 'all',
    ingredientQuery: '',
    sortBy: 'origin',
    sortDir: 'desc',
    lang: 'en',
  });
  assert.equal(originDesc[0].origin, 'synthetic');

  const originAsc = filterAndSortConcentrationRows(rows, {
    family: 'all',
    origin: 'all',
    ingredientToken: 'all',
    ingredientQuery: '',
    sortBy: 'origin',
    sortDir: 'asc',
    lang: 'en',
  });
  assert.equal(originAsc[0].origin, 'natural');

  // Filter by exact normalized ingredient token
  const damascenoneToken = normalizeIngredientToken('beta-Damascenone', 'بيتا داماسينون', '23696-85-7');
  const tokenRows = filterAndSortConcentrationRows(rows, {
    family: 'all',
    origin: 'all',
    ingredientToken: damascenoneToken,
    ingredientQuery: '',
    sortBy: 'finalPct',
    sortDir: 'desc',
    lang: 'en',
  });
  assert.equal(tokenRows.length, 1);
  assert.equal(tokenRows[0].casNumber, '23696-85-7');

  // Sort all rows by finalPct ASC
  const ascRows = filterAndSortConcentrationRows(rows, {
    family: 'all',
    origin: 'all',
    ingredientToken: 'all',
    ingredientQuery: '',
    sortBy: 'finalPct',
    sortDir: 'asc',
    lang: 'en',
  });
  assert.deepEqual(
    ascRows.map((r) => r.key),
    ['3', '1', '2']
  );

  // Sort all rows by IFRA risk DESC
  const riskRows = filterAndSortConcentrationRows(rows, {
    family: 'all',
    origin: 'all',
    ingredientToken: 'all',
    ingredientQuery: '',
    sortBy: 'ifraRisk',
    sortDir: 'desc',
    lang: 'en',
  });
  assert.equal(riskRows[0].key, '3');
});

test('buildPresetSources accurately tags natural extracts vs. synthetic aromachemicals in curated formulas', () => {
  const sources = buildPresetSources('en', []);
  const royalOud = sources.find((s) => s.id === 'preset:formula-royal-oud');
  assert.ok(royalOud);
  const naturals = royalOud.entries.filter((e) => e.origin === 'natural');
  const synthetics = royalOud.entries.filter((e) => e.origin === 'synthetic');
  assert.ok(naturals.length >= 4, 'Includes natural bergamot, saffron, rose, cedar, oud');
  assert.ok(synthetics.length >= 2, 'Includes synthetic amber and musk accords');
});
