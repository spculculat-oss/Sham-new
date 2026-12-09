import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  CheckCircle2,
  Filter,
  FlaskConical,
  Plus,
  RotateCcw,
  Scale,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { RAW_MATERIALS_DATABASE, type RawMaterialItem } from '../data/rawMaterials';
import { CURATED_FORMULA_PRESETS } from '../data/presets';
import { calculatePerfumeFormulation } from '../utils/calculations';
import type { Post } from './api';
import { tx, type Lang } from './ui';

export type FragranceFamilyId = 'all' | 'oriental' | 'floral' | 'fresh' | 'woody' | 'gourmand';
export type CoreFragranceFamily = Exclude<FragranceFamilyId, 'all'>;
export type IngredientOrigin = 'all' | 'natural' | 'synthetic';
export type CoreIngredientOrigin = Exclude<IngredientOrigin, 'all'>;
export type MatrixSortField = 'finalPct' | 'oilShare' | 'massG' | 'ifraRisk' | 'layer' | 'origin' | 'name';
export type FormulaSortMode = 'default' | 'concDesc' | 'concAsc' | 'titleAsc';
export type SortDirection = 'asc' | 'desc';

export interface FormulaEntry {
  key: string;
  nameAr: string;
  nameEn: string;
  layer: 'top' | 'heart' | 'base' | 'fixative';
  family: CoreFragranceFamily;
  origin: CoreIngredientOrigin;
  oilSharePct: number;
  casNumber: string;
  densityGPerMl: number;
  ifraMaxFinalPct: number | null;
}

export interface ComputedFormulaRow extends FormulaEntry {
  finalBlendPct: number;
  volumeMl: number;
  massG: number;
  status: 'nominal' | 'near' | 'exceeds';
  ifraRatio: number | null;
}

export interface ParsedFeedRecipe {
  id: string;
  sourceType: 'feed' | 'preset';
  title: string;
  authorName: string;
  primaryFamily: CoreFragranceFamily;
  families: CoreFragranceFamily[];
  concentratePct: number;
  bottleMl: number;
  waterPct: number;
  fixativePct: number;
  oilDensity: number;
  entries: FormulaEntry[];
}

const KNOWN_IFRA_CEILING_PCT: Record<string, number> = {
  '54464-57-2': 21.4, // Iso E Super (Cat. 4)
  '1222-05-5': 4.3, // Galaxolide (HHCB)
  '33704-61-9': 3.8, // Cashmeran
  '28940-11-6': 1.5, // Calone 1951
  '90106-38-0': 2.5, // Rose absolute (methyl eugenol constituent ceiling est.)
  '23696-85-7': 0.043, // beta-Damascenone
  '91-64-5': 1.5, // Coumarin / Tonka
  '112-31-2 / 112-44-7': 0.8, // Aliphatic Aldehydes
  '24851-98-7': 30.0, // Hedione practical ceiling
};

const FAMILY_META: { id: FragranceFamilyId; ar: string; en: string }[] = [
  { id: 'all', ar: 'كل العائلات', en: 'All Families' },
  { id: 'oriental', ar: 'شرقي وعود وعنبر', en: 'Oriental & Amber' },
  { id: 'floral', ar: 'زهري وورود', en: 'Floral' },
  { id: 'fresh', ar: 'حمضي وبحري وأروماتيك', en: 'Fresh & Citrus' },
  { id: 'woody', ar: 'خشبي وترابي', en: 'Woody & Earthy' },
  { id: 'gourmand', ar: 'جورماند ومسك', en: 'Gourmand & Musk' },
];

export function familyLabel(family: FragranceFamilyId, lang: Lang): string {
  const meta = FAMILY_META.find((f) => f.id === family);
  if (!meta) return family;
  return lang === 'ar' ? meta.ar : meta.en;
}

export function normalizeIngredientToken(nameEn: string, nameAr: string, casNumber: string): string {
  if (casNumber && casNumber !== 'Mixture / Blend') {
    return `cas:${casNumber}`;
  }
  return `name:${(nameEn || nameAr).toLowerCase().replace(/\s+/g, ' ').trim()}`;
}

export function classifyIngredientFamily(
  name: string,
  mat?: RawMaterialItem,
  fallbackCategory?: string
): CoreFragranceFamily {
  const matId = mat?.id || '';
  if (matId === 'mat-bergamot-fcf' || matId === 'mat-calone' || matId === 'mat-aldehydes' || matId === 'mat-linalool') {
    return 'fresh';
  }
  if (matId === 'mat-taif-rose' || matId === 'mat-hedione' || matId === 'mat-damascenone') {
    return 'floral';
  }
  if (matId === 'mat-oud-cambodi' || matId === 'mat-hojari-frankincense' || matId === 'mat-ambroxan' || matId === 'mat-cetalox') {
    return 'oriental';
  }
  if (
    matId === 'mat-sandalwood-mysore' ||
    matId === 'mat-patchouli-indonesia' ||
    matId === 'mat-cedarwood-virginia' ||
    matId === 'mat-vetiver-haiti' ||
    matId === 'mat-iso-e-super' ||
    matId === 'mat-evernyl'
  ) {
    return 'woody';
  }
  if (
    matId === 'mat-vanillin' ||
    matId === 'mat-ethyl-maltol' ||
    matId === 'mat-tonka-coumarin' ||
    matId === 'mat-galaxolide' ||
    matId === 'mat-cashmeran'
  ) {
    return 'gourmand';
  }

  const probe = `${name} ${mat?.olfactoryFamily || ''} ${mat?.nameEn || ''} ${mat?.nameAr || ''}`.toLowerCase();
  if (/oud|عود|amber|عنبر|saffron|زعفران|frankincense|لبان|incense|بخور|benzoin|بنزوين|resin|صمغ|oriental|شرقي/.test(probe)) {
    return 'oriental';
  }
  if (/rose|ورد|jasmine|ياسمين|neroli|نيرولي|floral|زهري|peony|فاوانيا|ylang|إيلنغ|orange blossom|زهر البرتقال/.test(probe)) {
    return 'floral';
  }
  if (/bergamot|برغموت|lemon|ليمون|mandarin|يوسفي|citrus|حمض|marine|بحر|ozone|أوزون|lavender|خزامى|rosemary|إكليل|calone|كالون|pear|كمثرى|aldehyd|ألدهيد|cardamom|هيل/.test(probe)) {
    return 'fresh';
  }
  if (/vanilla|فانيل|tonka|تونكا|maltol|مالتول|musk|مسك|gourmand|جورماند|almond|لوز|caramel|كراميل|cashmer|كشمير/.test(probe)) {
    return 'gourmand';
  }
  if (/sandal|صندل|cedar|أرز|vetiver|فيتيفر|نجيل|patchouli|باتشول|wood|خشب|moss|طحلب|evernyl|iso e/.test(probe)) {
    return 'woody';
  }

  if (fallbackCategory === 'oriental' || fallbackCategory === 'floral' || fallbackCategory === 'fresh' || fallbackCategory === 'woody' || fallbackCategory === 'gourmand') {
    return fallbackCategory;
  }
  return 'woody';
}

export function classifyIngredientOrigin(name: string, mat?: RawMaterialItem): CoreIngredientOrigin {
  if (mat) {
    if (mat.category === 'natural_essential' || mat.category === 'natural_resin') {
      return 'natural';
    }
    if (mat.category === 'aromachemical' || mat.category === 'fixative' || mat.category === 'solvent') {
      return 'synthetic';
    }
  }
  const probe = `${name} ${mat?.nameEn || ''} ${mat?.nameAr || ''}`.toLowerCase();
  if (
    /vanillin|فانيلين|coumarin|كومارين|iso e|ambroxan|cetalox|galaxolide|cashmeran|hedione|calone|ethyl maltol|evernyl|veramoss|damascenone|linalool|aldehyd|ألدهيد|ozone|أوزون|accord|أكورد|musk|مسك|synthetic|اصطناعي|صناعي|مخلق|molecule|جزيء|ambergris & amber/.test(
      probe
    )
  ) {
    return 'synthetic';
  }
  if (
    /rose|ورد|oud|عود|bergamot|برغموت|saffron|زعفران|cedar|أرز|sandal|صندل|vanilla|فانيليا|jasmine|ياسمين|mandarin|يوسفي|lemon|ليمون|pear|كمثرى|rosemary|إكليل|lavender|خزامى|neroli|نيرولي|vetiver|فيتيفر|نجيل|cardamom|هيل|benzoin|بنزوين|almond|لوز|tonka|تونكا|patchouli|باتشول|frankincense|لبان/.test(
      probe
    )
  ) {
    return 'natural';
  }
  return 'synthetic';
}

export function originLabel(origin: CoreIngredientOrigin, lang: Lang): string {
  const t = tx(lang);
  return origin === 'natural' ? t('طبيعي', 'Natural') : t('مخلّق', 'Synthetic');
}

function matchRawMaterial(name: string): RawMaterialItem | undefined {
  const n = name.toLowerCase();
  return RAW_MATERIALS_DATABASE.find((item) => {
    if (item.category === 'solvent') return false;
    const enParts = item.nameEn
      .toLowerCase()
      .split(/[(/\-]/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 4);
    const arParts = item.nameAr
      .split(/[(/\-]/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 3);
    return (
      enParts.some((tok) => n.includes(tok)) ||
      arParts.some((tok) => n.includes(tok.toLowerCase())) ||
      (n.includes('bergamot') && item.id === 'mat-bergamot-fcf') ||
      ((n.includes('برغموت') || n.includes('برغمو')) && item.id === 'mat-bergamot-fcf') ||
      ((n.includes('rose') || n.includes('ورد')) && item.id === 'mat-taif-rose') ||
      ((n.includes('oud') || n.includes('عود')) && item.id === 'mat-oud-cambodi') ||
      ((n.includes('amber') || n.includes('عنبر')) && item.id === 'mat-ambroxan') ||
      ((n.includes('musk') || n.includes('مسك')) && item.id === 'mat-galaxolide') ||
      ((n.includes('sandal') || n.includes('صندل')) && item.id === 'mat-sandalwood-mysore') ||
      ((n.includes('cedar') || n.includes('أرز')) && item.id === 'mat-cedarwood-virginia') ||
      ((n.includes('patchouli') || n.includes('باتشول')) && item.id === 'mat-patchouli-indonesia') ||
      ((n.includes('frankincense') || n.includes('لبان')) && item.id === 'mat-hojari-frankincense') ||
      ((n.includes('vetiver') || n.includes('فيتيفر') || n.includes('نجيل')) && item.id === 'mat-vetiver-haiti') ||
      ((n.includes('vanilla') || n.includes('vanillin') || n.includes('فانيل')) && item.id === 'mat-vanillin') ||
      ((n.includes('tonka') || n.includes('coumarin') || n.includes('تونكا')) && item.id === 'mat-tonka-coumarin')
    );
  });
}

function classifyConcentrationTier(pct: number, lang: Lang): { label: string; range: string } {
  const t = tx(lang);
  if (pct >= 46) return { label: t('زيت عطري نقي (Attar)', 'Pure Concentrate / Attar'), range: '46–100%' };
  if (pct >= 25) return { label: 'Extrait de Parfum', range: '25–45%' };
  if (pct >= 15) return { label: 'Eau de Parfum (EDP)', range: '15–24%' };
  if (pct >= 8) return { label: 'Eau de Toilette (EDT)', range: '8–14%' };
  if (pct >= 4) return { label: 'Eau de Cologne (EDC)', range: '4–7%' };
  return { label: t('رذاذ معطر (Mist)', 'Body / Linen Mist'), range: '1–3%' };
}

function inferFormulaPrimaryFamily(entries: FormulaEntry[], hintCategory?: string): CoreFragranceFamily {
  if (
    hintCategory === 'oriental' ||
    hintCategory === 'floral' ||
    hintCategory === 'fresh' ||
    hintCategory === 'woody' ||
    hintCategory === 'gourmand'
  ) {
    return hintCategory;
  }
  const scores: Record<CoreFragranceFamily, number> = {
    oriental: 0,
    floral: 0,
    fresh: 0,
    woody: 0,
    gourmand: 0,
  };
  entries.forEach((e) => {
    scores[e.family] += e.oilSharePct;
  });
  return (Object.entries(scores).sort((a, b) => b[1] - a[1])[0]?.[0] as CoreFragranceFamily) || 'oriental';
}

export function buildPresetSources(lang: Lang, posts: Post[]): ParsedFeedRecipe[] {
  const t = tx(lang);
  const fromFeed: ParsedFeedRecipe[] = posts
    .filter((p) => Boolean(p.recipe))
    .map((p) => {
      const data = (p.recipe?.data || {}) as {
        category?: string;
        formulation?: {
          concentrationPercent?: number;
          bottleVolumeMl?: number;
          waterPercent?: number;
          fixativePercent?: number;
          oilDensity?: number;
        };
        pyramidNotes?: { nameAr?: string; nameEn?: string; category?: string; percentageOfOil?: number }[];
        ingredients?: { name?: string; percent?: number; grams?: number }[];
      };

      const entries: FormulaEntry[] = [];
      if (Array.isArray(data.pyramidNotes) && data.pyramidNotes.length > 0) {
        data.pyramidNotes.forEach((n, idx) => {
          const nameAr = n.nameAr || n.nameEn || `Compound ${idx + 1}`;
          const nameEn = n.nameEn || n.nameAr || `Compound ${idx + 1}`;
          const mat = matchRawMaterial(`${nameEn} ${nameAr}`);
          const cas = mat?.casNumber || 'Mixture / Blend';
          entries.push({
            key: `n-${p.id}-${idx}`,
            nameAr,
            nameEn,
            layer: n.category === 'top' || n.category === 'heart' || n.category === 'base' ? n.category : 'heart',
            family: classifyIngredientFamily(`${nameEn} ${nameAr}`, mat, data.category),
            origin: classifyIngredientOrigin(`${nameEn} ${nameAr}`, mat),
            oilSharePct: Number(n.percentageOfOil ?? 10),
            casNumber: cas,
            densityGPerMl: mat?.densityGPerMl ?? 0.94,
            ifraMaxFinalPct: KNOWN_IFRA_CEILING_PCT[cas] ?? null,
          });
        });
      } else if (Array.isArray(data.ingredients) && data.ingredients.length > 0) {
        data.ingredients.forEach((ing, idx) => {
          const label = ing.name || `Ingredient ${idx + 1}`;
          const mat = matchRawMaterial(label);
          const cas = mat?.casNumber || 'Mixture / Blend';
          entries.push({
            key: `i-${p.id}-${idx}`,
            nameAr: mat?.nameAr || label,
            nameEn: mat?.nameEn || label,
            layer:
              mat?.pyramidPlacement === 'top' || mat?.pyramidPlacement === 'heart' || mat?.pyramidPlacement === 'base'
                ? mat.pyramidPlacement
                : 'heart',
            family: classifyIngredientFamily(label, mat, data.category),
            origin: classifyIngredientOrigin(label, mat),
            oilSharePct: Number(ing.percent ?? 15),
            casNumber: cas,
            densityGPerMl: mat?.densityGPerMl ?? 0.94,
            ifraMaxFinalPct: KNOWN_IFRA_CEILING_PCT[cas] ?? null,
          });
        });
      }

      const primaryFamily = inferFormulaPrimaryFamily(entries, data.category);
      const families = Array.from(new Set<CoreFragranceFamily>([primaryFamily, ...entries.map((e) => e.family)]));

      return {
        id: `post:${p.id}`,
        sourceType: 'feed' as const,
        title: p.recipe?.title || t('تركيبة مشتركة', 'Shared Formula'),
        authorName: p.author.name,
        primaryFamily,
        families,
        concentratePct: Number(data.formulation?.concentrationPercent ?? 20),
        bottleMl: Number(data.formulation?.bottleVolumeMl ?? 50),
        waterPct: Number(data.formulation?.waterPercent ?? 2),
        fixativePct: Number(data.formulation?.fixativePercent ?? 1.5),
        oilDensity: Number(data.formulation?.oilDensity ?? 0.94),
        entries,
      };
    })
    .filter((item) => item.entries.length > 0);

  const curatedSources: ParsedFeedRecipe[] = CURATED_FORMULA_PRESETS.map((preset) => {
    const entries: FormulaEntry[] = preset.pyramidNotes.map((n, idx) => {
      const mat = matchRawMaterial(`${n.nameEn} ${n.nameAr}`);
      const cas = mat?.casNumber || 'Mixture / Blend';
      return {
        key: `cur-${preset.id}-${idx}`,
        nameAr: n.nameAr,
        nameEn: n.nameEn,
        layer: n.category,
        family: classifyIngredientFamily(`${n.nameEn} ${n.nameAr}`, mat, preset.category),
        origin: classifyIngredientOrigin(`${n.nameEn} ${n.nameAr}`, mat),
        oilSharePct: n.percentageOfOil,
        casNumber: cas,
        densityGPerMl: mat?.densityGPerMl ?? 0.94,
        ifraMaxFinalPct: KNOWN_IFRA_CEILING_PCT[cas] ?? null,
      };
    });
    const primaryFamily = inferFormulaPrimaryFamily(entries, preset.category);
    const families = Array.from(new Set<CoreFragranceFamily>([primaryFamily, ...entries.map((e) => e.family)]));

    return {
      id: `preset:${preset.id}`,
      sourceType: 'preset' as const,
      title: lang === 'ar' ? preset.title : preset.titleEn || preset.title,
      authorName: preset.author || t('دار شام', 'Dar Sham'),
      primaryFamily,
      families,
      concentratePct: preset.formulation.concentrationPercent,
      bottleMl: preset.formulation.bottleVolumeMl,
      waterPct: preset.formulation.waterPercent,
      fixativePct: preset.formulation.fixativePercent,
      oilDensity: preset.formulation.oilDensity,
      entries,
    };
  });

  // Always place live community feed recipes first, followed by curated lab benchmarks across all 5 families
  return [...fromFeed, ...curatedSources];
}

export function filterAndSortFormulaSources(
  sources: ParsedFeedRecipe[],
  opts: {
    family: FragranceFamilyId;
    origin?: IngredientOrigin;
    ingredientToken: string;
    ingredientQuery: string;
    formulaSort: FormulaSortMode;
  }
): ParsedFeedRecipe[] {
  const q = opts.ingredientQuery.trim().toLowerCase();
  const origin = opts.origin ?? 'all';
  const filtered = sources.filter((src) => {
    if (opts.family !== 'all' && !src.families.includes(opts.family)) {
      return false;
    }
    if (origin !== 'all') {
      const hasOrigin = src.entries.some((e) => e.origin === origin);
      if (!hasOrigin) return false;
    }
    if (opts.ingredientToken !== 'all') {
      const hasToken = src.entries.some(
        (e) => normalizeIngredientToken(e.nameEn, e.nameAr, e.casNumber) === opts.ingredientToken
      );
      if (!hasToken) return false;
    }
    if (q) {
      const hay = [
        src.title,
        src.authorName,
        ...src.entries.map((e) => `${e.nameEn} ${e.nameAr} ${e.casNumber}`),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (opts.formulaSort === 'concDesc') {
    return [...filtered].sort((a, b) => b.concentratePct - a.concentratePct);
  }
  if (opts.formulaSort === 'concAsc') {
    return [...filtered].sort((a, b) => a.concentratePct - b.concentratePct);
  }
  if (opts.formulaSort === 'titleAsc') {
    return [...filtered].sort((a, b) => a.title.localeCompare(b.title));
  }
  return filtered;
}

const LAYER_ORDER: Record<FormulaEntry['layer'], number> = {
  top: 0,
  heart: 1,
  base: 2,
  fixative: 3,
};

export function filterAndSortConcentrationRows(
  rows: ComputedFormulaRow[],
  opts: {
    family: FragranceFamilyId;
    origin?: IngredientOrigin;
    ingredientToken: string;
    ingredientQuery: string;
    sortBy: MatrixSortField;
    sortDir: SortDirection;
    lang: Lang;
  }
): ComputedFormulaRow[] {
  const q = opts.ingredientQuery.trim().toLowerCase();
  const origin = opts.origin ?? 'all';
  const filtered = rows.filter((row) => {
    if (opts.family !== 'all' && row.family !== opts.family) {
      return false;
    }
    if (origin !== 'all' && row.origin !== origin) {
      return false;
    }
    if (opts.ingredientToken !== 'all') {
      if (normalizeIngredientToken(row.nameEn, row.nameAr, row.casNumber) !== opts.ingredientToken) {
        return false;
      }
    }
    if (q) {
      const hay = `${row.nameEn} ${row.nameAr} ${row.casNumber} ${row.family} ${row.origin}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const dir = opts.sortDir === 'asc' ? 1 : -1;
  return [...filtered].sort((a, b) => {
    switch (opts.sortBy) {
      case 'finalPct':
        return (a.finalBlendPct - b.finalBlendPct) * dir;
      case 'oilShare':
        return (a.oilSharePct - b.oilSharePct) * dir;
      case 'massG':
        return (a.massG - b.massG) * dir;
      case 'ifraRisk': {
        const ra = a.ifraRatio ?? -1;
        const rb = b.ifraRatio ?? -1;
        return (ra - rb) * dir;
      }
      case 'layer':
        return (LAYER_ORDER[a.layer] - LAYER_ORDER[b.layer]) * dir;
      case 'origin': {
        const oa = a.origin === 'natural' ? 0 : 1;
        const ob = b.origin === 'natural' ? 0 : 1;
        if (oa !== ob) return (oa - ob) * dir;
        return b.finalBlendPct - a.finalBlendPct;
      }
      case 'name': {
        const na = opts.lang === 'ar' ? a.nameAr : a.nameEn;
        const nb = opts.lang === 'ar' ? b.nameAr : b.nameEn;
        return na.localeCompare(nb) * dir;
      }
      default:
        return 0;
    }
  });
}

export function ConcentrationInspector({
  lang,
  posts,
  onOpenLabCalculator,
}: {
  lang: Lang;
  posts: Post[];
  onOpenLabCalculator: () => void;
}) {
  const t = tx(lang);
  const sources = useMemo(() => buildPresetSources(lang, posts), [lang, posts]);

  // Filtering & Sorting state
  const [familyFilter, setFamilyFilter] = useState<FragranceFamilyId>('all');
  const [originFilter, setOriginFilter] = useState<IngredientOrigin>('all');
  const [ingredientFilter, setIngredientFilter] = useState<string>('all');
  const [ingredientQuery, setIngredientQuery] = useState<string>('');
  const [formulaSort, setFormulaSort] = useState<FormulaSortMode>('default');
  const [sortBy, setSortBy] = useState<MatrixSortField>('finalPct');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');

  const filteredSources = useMemo(
    () =>
      filterAndSortFormulaSources(sources, {
        family: familyFilter,
        origin: originFilter,
        ingredientToken: ingredientFilter,
        ingredientQuery,
        formulaSort,
      }),
    [sources, familyFilter, originFilter, ingredientFilter, ingredientQuery, formulaSort]
  );

  const [selectedSourceId, setSelectedSourceId] = useState<string>(sources[0]?.id || '');
  const activeSource =
    filteredSources.find((s) => s.id === selectedSourceId) ||
    filteredSources[0] ||
    sources.find((s) => s.id === selectedSourceId) ||
    sources[0];

  const [concentratePct, setConcentratePct] = useState<number>(activeSource?.concentratePct ?? 20);
  const [bottleMl, setBottleMl] = useState<number>(activeSource?.bottleMl ?? 50);
  const [ethanolAbv, setEthanolAbv] = useState<number>(96);
  const [waterPct, setWaterPct] = useState<number>(activeSource?.waterPct ?? 2);
  const [fixativePct, setFixativePct] = useState<number>(activeSource?.fixativePct ?? 1.5);
  const [entries, setEntries] = useState<FormulaEntry[]>(activeSource?.entries || []);
  const [addMaterialId, setAddMaterialId] = useState<string>(
    RAW_MATERIALS_DATABASE.find((m) => m.category !== 'solvent')?.id || ''
  );

  // Sync calibration console whenever the active source formula changes
  useEffect(() => {
    if (!activeSource) return;
    setSelectedSourceId(activeSource.id);
    setConcentratePct(activeSource.concentratePct);
    setBottleMl(activeSource.bottleMl);
    setWaterPct(activeSource.waterPct);
    setFixativePct(activeSource.fixativePct);
    setEntries(activeSource.entries);
  }, [activeSource?.id]);

  // Build dynamic ingredient directory across all feed/preset formulas + active compound list
  const ingredientOptions = useMemo(() => {
    const map = new Map<string, { token: string; label: string; cas: string; family: CoreFragranceFamily }>();
    const collect = (e: FormulaEntry) => {
      if (familyFilter !== 'all' && e.family !== familyFilter) return;
      if (originFilter !== 'all' && e.origin !== originFilter) return;
      const token = normalizeIngredientToken(e.nameEn, e.nameAr, e.casNumber);
      if (!map.has(token)) {
        map.set(token, {
          token,
          label: lang === 'ar' ? e.nameAr : e.nameEn,
          cas: e.casNumber,
          family: e.family,
        });
      }
    };
    sources.forEach((s) => s.entries.forEach(collect));
    entries.forEach(collect);
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [sources, entries, familyFilter, originFilter, lang]);

  // Family counts across formulas so filter buttons show accurate live counts
  const familyCounts = useMemo(() => {
    const counts: Record<FragranceFamilyId, number> = {
      all: sources.length,
      oriental: 0,
      floral: 0,
      fresh: 0,
      woody: 0,
      gourmand: 0,
    };
    sources.forEach((s) => {
      s.families.forEach((fam) => {
        counts[fam] += 1;
      });
    });
    return counts;
  }, [sources]);

  const handleResetSource = () => {
    if (!activeSource) return;
    setConcentratePct(activeSource.concentratePct);
    setBottleMl(activeSource.bottleMl);
    setEthanolAbv(96);
    setWaterPct(activeSource.waterPct);
    setFixativePct(activeSource.fixativePct);
    setEntries(activeSource.entries);
  };

  const handleSelectFamily = (nextFamily: FragranceFamilyId) => {
    setFamilyFilter(nextFamily);
    if (nextFamily !== 'all' && ingredientFilter !== 'all') {
      const stillValid = [...sources.flatMap((s) => s.entries), ...entries].some(
        (e) =>
          e.family === nextFamily &&
          (originFilter === 'all' || e.origin === originFilter) &&
          normalizeIngredientToken(e.nameEn, e.nameAr, e.casNumber) === ingredientFilter
      );
      if (!stillValid) setIngredientFilter('all');
    }
  };

  const handleSelectOrigin = (nextOrigin: IngredientOrigin) => {
    setOriginFilter(nextOrigin);
    if (nextOrigin !== 'all' && ingredientFilter !== 'all') {
      const stillValid = [...sources.flatMap((s) => s.entries), ...entries].some(
        (e) =>
          e.origin === nextOrigin &&
          (familyFilter === 'all' || e.family === familyFilter) &&
          normalizeIngredientToken(e.nameEn, e.nameAr, e.casNumber) === ingredientFilter
      );
      if (!stillValid) setIngredientFilter('all');
    }
  };

  const handleClearFilters = () => {
    setFamilyFilter('all');
    setOriginFilter('all');
    setIngredientFilter('all');
    setIngredientQuery('');
  };

  const handleColumnSort = (field: MatrixSortField) => {
    if (sortBy === field) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(field);
      setSortDir(field === 'name' || field === 'layer' ? 'asc' : 'desc');
    }
  };

  // Keep water & fixative bounded safely if concentrate increases toward 100%
  const safeWaterPct = Math.min(waterPct, Math.max(0, 100 - concentratePct));
  const safeFixativePct = Math.min(fixativePct, Math.max(0, 100 - concentratePct - safeWaterPct));

  const formulation = useMemo(
    () =>
      calculatePerfumeFormulation({
        bottleVolumeMl: bottleMl,
        batchCount: 1,
        concentrationPercent: concentratePct,
        concentrationType: 'custom',
        alcoholPercentage: ethanolAbv,
        waterPercent: safeWaterPct,
        fixativePercent: safeFixativePct,
        oilDensity: activeSource?.oilDensity || 0.94,
        alcoholDensity: ethanolAbv >= 99 ? 0.789 : 0.805,
        unitMode: 'grams',
      }),
    [bottleMl, concentratePct, ethanolAbv, safeWaterPct, safeFixativePct, activeSource?.oilDensity]
  );

  // Split alcohol solution by its ABV% into pure C2H5OH and carrier water
  const pureEthanolPct = (formulation.alcoholPercent * ethanolAbv) / 100;
  const alcoholDiluentWaterPct = (formulation.alcoholPercent * (100 - ethanolAbv)) / 100;
  const totalWaterPct = formulation.waterPercent + alcoholDiluentWaterPct;

  const oilShareSum = entries.reduce((acc, item) => acc + item.oilSharePct, 0);
  const tier = classifyConcentrationTier(concentratePct, lang);

  // Always compute full formula stoichiometry first so concentration % values remain truthful under filtering
  const computedRows = useMemo<ComputedFormulaRow[]>(
    () =>
      entries.map((entry) => {
        const finalBlendPct = (entry.oilSharePct / 100) * concentratePct;
        const volumeMl = (bottleMl * finalBlendPct) / 100;
        const massG = volumeMl * entry.densityGPerMl;
        const ceiling = entry.ifraMaxFinalPct;
        const status: 'nominal' | 'near' | 'exceeds' =
          ceiling == null
            ? 'nominal'
            : finalBlendPct > ceiling
            ? 'exceeds'
            : finalBlendPct >= ceiling * 0.8
            ? 'near'
            : 'nominal';
        const ifraRatio = ceiling != null && ceiling > 0 ? finalBlendPct / ceiling : null;
        return { ...entry, finalBlendPct, volumeMl, massG, status, ifraRatio };
      }),
    [entries, concentratePct, bottleMl]
  );

  const displayedRows = useMemo(
    () =>
      filterAndSortConcentrationRows(computedRows, {
        family: familyFilter,
        origin: originFilter,
        ingredientToken: ingredientFilter,
        ingredientQuery,
        sortBy,
        sortDir,
        lang,
      }),
    [computedRows, familyFilter, originFilter, ingredientFilter, ingredientQuery, sortBy, sortDir, lang]
  );

  const originBreakdown = useMemo(() => {
    let naturalOilShare = 0;
    let syntheticOilShare = 0;
    let naturalCount = 0;
    let syntheticCount = 0;
    computedRows.forEach((r) => {
      if (r.origin === 'natural') {
        naturalOilShare += r.oilSharePct;
        naturalCount += 1;
      } else {
        syntheticOilShare += r.oilSharePct;
        syntheticCount += 1;
      }
    });
    const total = naturalOilShare + syntheticOilShare || 1;
    return {
      naturalPctOfOil: (naturalOilShare / total) * 100,
      syntheticPctOfOil: (syntheticOilShare / total) * 100,
      naturalCount,
      syntheticCount,
    };
  }, [computedRows]);

  const hasRowFilter =
    familyFilter !== 'all' ||
    originFilter !== 'all' ||
    ingredientFilter !== 'all' ||
    ingredientQuery.trim().length > 0;
  const filteredOilShareSum = displayedRows.reduce((s, r) => s + r.oilSharePct, 0);
  const filteredFinalPctSum = displayedRows.reduce((s, r) => s + r.finalBlendPct, 0);
  const filteredMassSum = displayedRows.reduce((s, r) => s + r.massG, 0);

  const exceedsCount = computedRows.filter((r) => r.status === 'exceeds').length;
  const nearCount = computedRows.filter((r) => r.status === 'near').length;

  const layerDistribution = useMemo(() => {
    const totals = { top: 0, heart: 0, base: 0 };
    computedRows.forEach((r) => {
      if (r.layer === 'top') totals.top += r.oilSharePct;
      else if (r.layer === 'base' || r.layer === 'fixative') totals.base += r.oilSharePct;
      else totals.heart += r.oilSharePct;
    });
    const norm = totals.top + totals.heart + totals.base || 1;
    return {
      top: (totals.top / norm) * 100,
      heart: (totals.heart / norm) * 100,
      base: (totals.base / norm) * 100,
    };
  }, [computedRows]);

  const feedAggregate = useMemo(() => {
    const valid = filteredSources.filter((s) => Number.isFinite(s.concentratePct));
    const avgConc = valid.length ? valid.reduce((sum, s) => sum + s.concentratePct, 0) / valid.length : 0;
    return { count: valid.length, avgConc };
  }, [filteredSources]);

  const handleNormalizeOilShares = () => {
    if (oilShareSum <= 0) return;
    setEntries((prev) =>
      prev.map((e) => ({
        ...e,
        oilSharePct: Number(((e.oilSharePct / oilShareSum) * 100).toFixed(2)),
      }))
    );
  };

  const handleAddCompound = () => {
    const mat = RAW_MATERIALS_DATABASE.find((m) => m.id === addMaterialId);
    if (!mat) return;
    setEntries((prev) => [
      ...prev,
      {
        key: `add-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        nameAr: mat.nameAr.split('(')[0].trim(),
        nameEn: mat.nameEn.split('(')[0].trim(),
        layer:
          mat.pyramidPlacement === 'top' || mat.pyramidPlacement === 'heart' || mat.pyramidPlacement === 'base'
            ? mat.pyramidPlacement
            : 'base',
        family: classifyIngredientFamily(`${mat.nameEn} ${mat.nameAr}`, mat),
        origin: classifyIngredientOrigin(`${mat.nameEn} ${mat.nameAr}`, mat),
        oilSharePct: 5,
        casNumber: mat.casNumber,
        densityGPerMl: mat.densityGPerMl || 0.94,
        ifraMaxFinalPct: KNOWN_IFRA_CEILING_PCT[mat.casNumber] ?? null,
      },
    ]);
  };

  const availableChemicals = useMemo(
    () => RAW_MATERIALS_DATABASE.filter((m) => m.category !== 'solvent'),
    []
  );

  const renderSortIcon = (field: MatrixSortField) => {
    if (sortBy !== field) return <ArrowUpDown className="h-3 w-3 text-stone-400 shrink-0" />;
    return sortDir === 'desc' ? (
      <ArrowDown className="h-3 w-3 text-amber-800 shrink-0" />
    ) : (
      <ArrowUp className="h-3 w-3 text-amber-800 shrink-0" />
    );
  };

  return (
    <section
      aria-label={t('فحص التراكيز الكيميائية الحية', 'Real-Time Chemical Concentration Inspector')}
      className="rounded-xl border border-stone-200 bg-white overflow-hidden"
    >
      {/* Top Laboratory Calibration Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 bg-stone-50 px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2 text-stone-700">
          <FlaskConical className="h-4 w-4 text-amber-700 shrink-0" />
          <span className="font-bold text-stone-900">
            {t('مختبر فحص التراكيز الكيميائية', 'Chemical Concentration Inspector')}
          </span>
          <span aria-hidden="true" className="text-stone-300">
            ·
          </span>
          <span className="font-mono tabular-nums text-stone-600">
            {feedAggregate.count} {t('تركيبة مطابقة', 'matching formulas')} · {t('المتوسط', 'avg')}{' '}
            {feedAggregate.avgConc.toFixed(1)}%
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold ${
              exceedsCount > 0 ? 'text-rose-700' : nearCount > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {exceedsCount > 0 ? (
              <>
                <AlertTriangle className="h-3.5 w-3.5" />
                {t(`تجاوز سقف IFRA (${exceedsCount})`, `IFRA Ceiling Exceeded (${exceedsCount})`)}
              </>
            ) : nearCount > 0 ? (
              <>
                <AlertTriangle className="h-3.5 w-3.5" />
                {t(`قريب من الحد (${nearCount})`, `Near Ceiling (${nearCount})`)}
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                {t('● ضمن النطاق القياسي IFRA Cat.4', '● Nominal IFRA Cat.4')}
              </>
            )}
          </span>

          <button
            type="button"
            onClick={onOpenLabCalculator}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-bold text-stone-800 hover:bg-stone-100 cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>{t('الحاسبة الكاملة', 'Full Lab Calc')}</span>
            <ArrowUpRight className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Fragrance Family & Ingredient Filtering + Sorting Bar */}
      <div className="border-b border-stone-200 bg-stone-50/50 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-stone-700">
            <Filter className="h-3.5 w-3.5 text-amber-800 shrink-0" />
            <span>{t('تصفية وفرز التراكيز حسب العائلة العطرية والمكوّن', 'Filter & Sort by Fragrance Family & Ingredient')}</span>
          </div>

          {hasRowFilter && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-950 hover:bg-amber-100 cursor-pointer whitespace-nowrap shrink-0"
            >
              <X className="h-3 w-3" />
              <span>{t('إعادة ضبط الفلاتر', 'Reset Filters')}</span>
            </button>
          )}
        </div>

        {/* Segmented Fragrance Family Filter Buttons */}
        <div
          role="group"
          aria-label={t('تصفية حسب العائلة العطرية', 'Filter by fragrance family')}
          className="flex flex-wrap items-center gap-1.5"
        >
          {FAMILY_META.map((fam) => {
            const active = familyFilter === fam.id;
            const count = familyCounts[fam.id];
            return (
              <button
                key={fam.id}
                type="button"
                onClick={() => handleSelectFamily(fam.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-stone-900 bg-stone-900 text-amber-300'
                    : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
                }`}
              >
                <span>{lang === 'ar' ? fam.ar : fam.en}</span>
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    active ? 'text-amber-200/90' : 'text-stone-400'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Ingredient Search, Natural vs. Synthetic Dropdown Filter, Specific Ingredient Filter, & Sort Controls */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
          <label className="relative block lg:col-span-2">
            <span className="sr-only">{t('بحث بالمركب أو رقم CAS', 'Search ingredient or CAS')}</span>
            <Search className="pointer-events-none absolute top-1/2 -translate-y-1/2 start-2.5 h-3.5 w-3.5 text-stone-400" />
            <input
              type="text"
              value={ingredientQuery}
              onChange={(e) => setIngredientQuery(e.target.value)}
              placeholder={t('ابحث بمكوّن أو رقم CAS...', 'Filter ingredient or CAS...')}
              className="w-full rounded-lg border border-stone-200 bg-white ps-8 pe-7 py-2 text-xs text-stone-900 placeholder:text-stone-400 outline-none focus:border-amber-700"
            />
            {ingredientQuery && (
              <button
                type="button"
                onClick={() => setIngredientQuery('')}
                aria-label={t('مسح البحث', 'Clear search')}
                className="absolute top-1/2 -translate-y-1/2 end-2 rounded p-0.5 text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </label>

          <label className="block lg:col-span-2">
            <span className="sr-only">
              {t('تصفية المواد الخام: طبيعية مقابل مخلّقة', 'Filter raw ingredients: Natural vs. Synthetic')}
            </span>
            <select
              aria-label={t('تصنيف المواد الخام (طبيعي / مخلّق)', 'Raw material origin filter')}
              value={originFilter}
              onChange={(e) => handleSelectOrigin(e.target.value as IngredientOrigin)}
              className="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-2 text-xs font-semibold text-stone-800 outline-none focus:border-amber-700"
            >
              <option value="all">
                {t(
                  `المصدر: طبيعي ومخلّق (${computedRows.length})`,
                  `Origin: Natural & Synthetic (${computedRows.length})`
                )}
              </option>
              <option value="natural">
                {t(
                  `مواد طبيعية مستخلصة فقط (${originBreakdown.naturalCount})`,
                  `Natural Raw Extracts Only (${originBreakdown.naturalCount})`
                )}
              </option>
              <option value="synthetic">
                {t(
                  `مركبات كيميائية مخلّقة فقط (${originBreakdown.syntheticCount})`,
                  `Synthetic Aromachemicals Only (${originBreakdown.syntheticCount})`
                )}
              </option>
            </select>
          </label>

          <label className="block lg:col-span-2">
            <span className="sr-only">{t('تصفية بمكوّن محدد', 'Filter by ingredient')}</span>
            <select
              value={ingredientFilter}
              onChange={(e) => setIngredientFilter(e.target.value)}
              className="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-2 text-xs font-semibold text-stone-800 outline-none focus:border-amber-700"
            >
              <option value="all">
                {t(`كل المكونات (${ingredientOptions.length})`, `All Ingredients (${ingredientOptions.length})`)}
              </option>
              {ingredientOptions.map((opt) => (
                <option key={opt.token} value={opt.token}>
                  {opt.label}
                  {opt.cas && opt.cas !== 'Mixture / Blend' ? ` · ${opt.cas}` : ''}
                </option>
              ))}
            </select>
          </label>

          <label className="block lg:col-span-3">
            <span className="sr-only">{t('ترتيب التركيبات', 'Sort formulas')}</span>
            <select
              value={formulaSort}
              onChange={(e) => setFormulaSort(e.target.value as FormulaSortMode)}
              className="w-full rounded-lg border border-stone-200 bg-white px-2.5 py-2 text-xs font-semibold text-stone-800 outline-none focus:border-amber-700"
            >
              <option value="default">{t('ترتيب التركيبات: الافتراضي', 'Formulas: Feed Order')}</option>
              <option value="concDesc">{t('ترتيب التركيبات: أعلى تركيز %', 'Formulas: Concentrate High → Low')}</option>
              <option value="concAsc">{t('ترتيب التركيبات: أقل تركيز %', 'Formulas: Concentrate Low → High')}</option>
              <option value="titleAsc">{t('ترتيب التركيبات: أبجدياً', 'Formulas: Title A–Z')}</option>
            </select>
          </label>

          <div className="flex items-center gap-1.5 lg:col-span-3">
            <select
              aria-label={t('ترتيب جدول التراكيز', 'Sort concentration table')}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as MatrixSortField)}
              className="flex-1 min-w-0 rounded-lg border border-stone-200 bg-white px-2.5 py-2 text-xs font-semibold text-stone-800 outline-none focus:border-amber-700"
            >
              <option value="finalPct">{t('الترتيب: % في المنتج النهائي', 'Sort: Final Blend %')}</option>
              <option value="oilShare">{t('الترتيب: % داخل الزيت', 'Sort: % of Oil')}</option>
              <option value="massG">{t('الترتيب: الكتلة (g)', 'Sort: Mass (g)')}</option>
              <option value="ifraRisk">{t('الترتيب: حساسية IFRA', 'Sort: IFRA Risk Ratio')}</option>
              <option value="origin">{t('الترتيب: طبيعي ↔ مخلّق', 'Sort: Natural ↔ Synthetic')}</option>
              <option value="layer">{t('الترتيب: طبقة الهرم', 'Sort: Pyramid Layer')}</option>
              <option value="name">{t('الترتيب: اسم المركب', 'Sort: Compound Name')}</option>
            </select>
            <button
              type="button"
              onClick={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
              title={sortDir === 'desc' ? t('تنازلي', 'Descending') : t('تصاعدي', 'Ascending')}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-2 text-xs font-mono font-bold text-stone-800 hover:bg-stone-100 cursor-pointer whitespace-nowrap shrink-0"
            >
              {sortDir === 'desc' ? <ArrowDown className="h-3.5 w-3.5" /> : <ArrowUp className="h-3.5 w-3.5" />}
              <span>{sortDir === 'desc' ? t('تنازلي', 'DESC') : t('تصاعدي', 'ASC')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Formula Selector + Top KPI Readout Row */}
      <div className="border-b border-stone-200 p-4 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex-1 min-w-0">
            <label className="mb-1 flex items-center justify-between text-[11px] font-bold text-stone-500">
              <span>{t('التركيبة المحددة للفحص المباشر', 'Inspected Feed Formula')}</span>
              <span className="font-mono tabular-nums text-stone-600">
                {filteredSources.length}/{sources.length} {t('متاحة', 'shown')}
              </span>
            </label>
            {filteredSources.length > 0 ? (
              <select
                value={activeSource?.id || ''}
                onChange={(e) => setSelectedSourceId(e.target.value)}
                className="w-full rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-bold text-stone-900 outline-none focus:border-amber-700 focus:bg-white"
              >
                {filteredSources.map((src) => (
                  <option key={src.id} value={src.id}>
                    {src.title} — {src.authorName} · {familyLabel(src.primaryFamily, lang)} ({src.concentratePct}% ·{' '}
                    {src.bottleMl} ml)
                  </option>
                ))}
              </select>
            ) : (
              <div className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-950">
                <span>{t('لا توجد تركيبة تطابق الفلاتر المحددة حالياً.', 'No formula matches all active filters.')}</span>
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="font-bold underline hover:no-underline cursor-pointer whitespace-nowrap shrink-0 ms-2"
                >
                  {t('عرض الكل', 'Show all')}
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleResetSource}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t('إعادة ضبط القيم الأصلية', 'Reset Original Ratios')}</span>
          </button>
        </div>

        {/* 4 Tabular Chemical Telemetry Readouts */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-lg border border-stone-200 bg-stone-50/70 p-3">
            <p className="text-[11px] font-semibold text-stone-500">
              {t('تركيز الزيت العطري', 'Aromatic Oil Concentrate')}
            </p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-stone-900">
              {formulation.oilPercent.toFixed(2)}
              <span className="ms-1 text-xs font-medium text-stone-400">%</span>
            </p>
            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-amber-800">
              {tier.label} · {formulation.oilWeightGrams.toFixed(2)} g
            </p>
          </div>

          <div className="rounded-lg border border-stone-200 bg-stone-50/70 p-3">
            <p className="text-[11px] font-semibold text-stone-500">
              {t('الإيثانول النقي (C₂H₅OH)', 'Pure Ethanol (C₂H₅OH)')}
            </p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-stone-900">
              {pureEthanolPct.toFixed(2)}
              <span className="ms-1 text-xs font-medium text-stone-400">%</span>
            </p>
            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-stone-500">
              {t('المذيب الكحولي', 'Solvent')} {formulation.alcoholVolumeMl.toFixed(2)} ml · {ethanolAbv}% ABV
            </p>
          </div>

          <div className="rounded-lg border border-stone-200 bg-stone-50/70 p-3">
            <p className="text-[11px] font-semibold text-stone-500">
              {t('الماء المقطر والمثبتات', 'Water & Co-Solvent Fixatives')}
            </p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-stone-900">
              {(totalWaterPct + formulation.fixativePercent).toFixed(2)}
              <span className="ms-1 text-xs font-medium text-stone-400">%</span>
            </p>
            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-stone-500">
              H₂O {totalWaterPct.toFixed(2)}% · DPG/IPM {formulation.fixativePercent.toFixed(2)}%
            </p>
          </div>

          <div className="rounded-lg border border-stone-200 bg-stone-50/70 p-3">
            <p className="text-[11px] font-semibold text-stone-500">
              {t('إجمالي كتلة التشغيلة', 'Total Batch Mass & Volume')}
            </p>
            <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-stone-900">
              {formulation.totalWeightGrams.toFixed(2)}
              <span className="ms-1 text-xs font-medium text-stone-400">g</span>
            </p>
            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-stone-500">
              {formulation.totalVolumeMl.toFixed(0)} ml · {t('كثافة', 'ρ')}{' '}
              {(formulation.totalWeightGrams / Math.max(1, formulation.totalVolumeMl)).toFixed(3)} g/ml
            </p>
          </div>
        </div>

        {/* Stacked Solvent + Concentrate Proportion Bar */}
        <div className="space-y-1.5">
          <div className="flex h-3 w-full overflow-hidden rounded-md border border-stone-200 bg-stone-100">
            <div
              style={{ width: `${formulation.oilPercent}%` }}
              className="bg-amber-700 transition-all duration-150"
              title={`${t('الزيت العطري', 'Aromatic Concentrate')}: ${formulation.oilPercent.toFixed(2)}%`}
            />
            <div
              style={{ width: `${pureEthanolPct}%` }}
              className="bg-sky-700 transition-all duration-150"
              title={`${t('الإيثانول النقي', 'Pure Ethanol')}: ${pureEthanolPct.toFixed(2)}%`}
            />
            <div
              style={{ width: `${formulation.fixativePercent}%` }}
              className="bg-emerald-700 transition-all duration-150"
              title={`${t('المثبتات (DPG/IPM)', 'Fixatives')}: ${formulation.fixativePercent.toFixed(2)}%`}
            />
            <div
              style={{ width: `${totalWaterPct}%` }}
              className="bg-stone-400 transition-all duration-150"
              title={`${t('الماء المقطر', 'Deionized Water')}: ${totalWaterPct.toFixed(2)}%`}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-600 font-mono tabular-nums">
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-xs bg-amber-700" />
                {t('الزيت العطري', 'Oil')} {formulation.oilPercent.toFixed(1)}%
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-xs bg-sky-700" />
                {t('إيثانول نقي', 'Ethanol')} {pureEthanolPct.toFixed(1)}%
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-xs bg-emerald-700" />
                {t('مثبت', 'Fixative')} {formulation.fixativePercent.toFixed(1)}%
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-xs bg-stone-400" />
                {t('ماء مقطر', 'Water')} {totalWaterPct.toFixed(1)}%
              </span>
            </div>
            <span className="text-stone-500">
              {t('الهرم:', 'Pyramid:')} {layerDistribution.top.toFixed(0)}% {t('قمة', 'Top')} ·{' '}
              {layerDistribution.heart.toFixed(0)}% {t('قلب', 'Heart')} · {layerDistribution.base.toFixed(0)}%{' '}
              {t('قاعدة', 'Base')}
            </span>
          </div>
        </div>
      </div>

      {/* Real-Time Interactive Parameter Controls */}
      <div className="grid gap-4 border-b border-stone-200 bg-stone-50/40 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block space-y-1.5">
          <span className="flex items-center justify-between text-[11px] font-bold text-stone-700">
            <span>{t('نسبة الزيت العطري (%)', 'Concentrate (% w/v)')}</span>
            <span className="font-mono tabular-nums text-amber-800">{concentratePct.toFixed(1)}%</span>
          </span>
          <input
            type="range"
            min={1}
            max={100}
            step={0.5}
            value={concentratePct}
            onChange={(e) => setConcentratePct(Number(e.target.value))}
            className="w-full accent-amber-700 cursor-pointer"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="flex items-center justify-between text-[11px] font-bold text-stone-700">
            <span>{t('نقاء الإيثانول (ABV %)', 'Ethanol Purity (ABV)')}</span>
            <span className="font-mono tabular-nums text-sky-800">{ethanolAbv}%</span>
          </span>
          <input
            type="range"
            min={70}
            max={99.9}
            step={0.1}
            value={ethanolAbv}
            onChange={(e) => setEthanolAbv(Number(e.target.value))}
            className="w-full accent-sky-700 cursor-pointer"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="flex items-center justify-between text-[11px] font-bold text-stone-700">
            <span>{t('نسبة المثبت / DPG (%)', 'Fixative / DPG (%)')}</span>
            <span className="font-mono tabular-nums text-emerald-800">{safeFixativePct.toFixed(1)}%</span>
          </span>
          <input
            type="range"
            min={0}
            max={Math.min(15, Math.max(0, 100 - concentratePct))}
            step={0.5}
            value={safeFixativePct}
            onChange={(e) => setFixativePct(Number(e.target.value))}
            className="w-full accent-emerald-700 cursor-pointer"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="flex items-center justify-between text-[11px] font-bold text-stone-700">
            <span>{t('حجم العبوة (ml)', 'Batch Volume (ml)')}</span>
            <span className="font-mono tabular-nums text-stone-900">{bottleMl} ml</span>
          </span>
          <div className="flex items-center gap-1.5">
            {[15, 30, 50, 100].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setBottleMl(v)}
                className={`flex-1 rounded-md border py-1 font-mono text-[11px] font-bold tabular-nums cursor-pointer ${
                  bottleMl === v
                    ? 'border-stone-900 bg-stone-900 text-amber-300'
                    : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
                }`}
              >
                {v}
              </button>
            ))}
          </div>
        </label>
      </div>

      {/* Per-Compound Concentration Matrix Table */}
      <div className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Scale className="h-4 w-4 text-stone-500 shrink-0" />
            <span className="font-bold text-stone-900">
              {t('تفصيل التراكيز للمركبات العطرية', 'Constituent Concentration Matrix')}
            </span>
            <span aria-hidden="true" className="text-stone-300">
              ·
            </span>
            <span
              className={`font-mono text-[11px] font-bold tabular-nums ${
                Math.abs(oilShareSum - 100) <= 0.2 ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {t('مجموع نسب الزيت:', 'Oil Sum:')} {oilShareSum.toFixed(1)}%
            </span>
            <span aria-hidden="true" className="text-stone-300">
              ·
            </span>
            <span className="font-mono text-[11px] tabular-nums text-stone-600">
              {t('طبيعي', 'Natural')} {originBreakdown.naturalPctOfOil.toFixed(0)}% / {t('مخلّق', 'Synthetic')}{' '}
              {originBreakdown.syntheticPctOfOil.toFixed(0)}%
            </span>
            {hasRowFilter && (
              <>
                <span aria-hidden="true" className="text-stone-300">
                  ·
                </span>
                <span className="font-mono text-[11px] font-semibold tabular-nums text-amber-800">
                  {t('المعروض:', 'Filtered:')} {displayedRows.length}/{computedRows.length} ·{' '}
                  {filteredFinalPctSum.toFixed(3)}% {t('نهائي', 'final')}
                </span>
              </>
            )}
          </div>

          {Math.abs(oilShareSum - 100) > 0.2 && (
            <button
              type="button"
              onClick={handleNormalizeOilShares}
              className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-950 hover:bg-amber-100 cursor-pointer whitespace-nowrap shrink-0"
            >
              {t('موازنة المجموع إلى 100%', 'Normalize to 100%')}
            </button>
          )}
        </div>

        <div className="overflow-x-auto rounded-lg border border-stone-200">
          <table className="w-full border-collapse text-start text-xs">
            <thead>
              <tr className="border-b border-stone-200 bg-stone-50 text-[11px] font-bold text-stone-500">
                <th className="px-3 py-2 text-start">
                  <button
                    type="button"
                    onClick={() => handleColumnSort('name')}
                    className="inline-flex items-center gap-1 hover:text-stone-900 cursor-pointer whitespace-nowrap"
                  >
                    <span>{t('المركب / العائلة', 'Compound / Family')}</span>
                    {renderSortIcon('name')}
                  </button>
                </th>
                <th className="px-3 py-2 text-start whitespace-nowrap">{t('رقم CAS', 'CAS')}</th>
                <th className="px-3 py-2 text-start">
                  <button
                    type="button"
                    onClick={() => handleColumnSort('oilShare')}
                    className="inline-flex items-center gap-1 hover:text-stone-900 cursor-pointer whitespace-nowrap"
                  >
                    <span>{t('% داخل الزيت', '% of Oil')}</span>
                    {renderSortIcon('oilShare')}
                  </button>
                </th>
                <th className="px-3 py-2 text-end">
                  <button
                    type="button"
                    onClick={() => handleColumnSort('finalPct')}
                    className="inline-flex items-center justify-end gap-1 hover:text-stone-900 cursor-pointer whitespace-nowrap"
                  >
                    <span>{t('% في المنتج النهائي', 'Final %')}</span>
                    {renderSortIcon('finalPct')}
                  </button>
                </th>
                <th className="px-3 py-2 text-end">
                  <button
                    type="button"
                    onClick={() => handleColumnSort('massG')}
                    className="inline-flex items-center justify-end gap-1 hover:text-stone-900 cursor-pointer whitespace-nowrap"
                  >
                    <span>{t('الكتلة (g)', 'Mass (g)')}</span>
                    {renderSortIcon('massG')}
                  </button>
                </th>
                <th className="px-3 py-2 text-start">
                  <button
                    type="button"
                    onClick={() => handleColumnSort('ifraRisk')}
                    className="inline-flex items-center gap-1 hover:text-stone-900 cursor-pointer whitespace-nowrap"
                  >
                    <span>{t('معيار IFRA', 'IFRA Status')}</span>
                    {renderSortIcon('ifraRisk')}
                  </button>
                </th>
                <th className="px-2 py-2" aria-label={t('إزالة', 'Remove')} />
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {displayedRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-xs text-stone-500">
                    <span>
                      {t(
                        'لا توجد مركبات مطابقة للفلتر المحدد داخل هذه التركيبة.',
                        'No compounds match the active family or ingredient filter in this formula.'
                      )}
                    </span>
                    {hasRowFilter && (
                      <button
                        type="button"
                        onClick={handleClearFilters}
                        className="ms-2 font-bold text-amber-800 underline hover:no-underline cursor-pointer"
                      >
                        {t('إظهار كل المركبات', 'Show all compounds')}
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                displayedRows.map((row) => (
                  <tr key={row.key} className="hover:bg-stone-50/70">
                    <td className="px-3 py-2.5">
                      <div className="font-bold text-stone-900">{lang === 'ar' ? row.nameAr : row.nameEn}</div>
                      <div className="text-[10px] text-stone-500">
                        {row.layer === 'top'
                          ? t('قمة (متطاير)', 'Top note')
                          : row.layer === 'base' || row.layer === 'fixative'
                          ? t('قاعدة (مثبت)', 'Base / Fixative')
                          : t('قلب (وسط)', 'Heart note')}
                        <span aria-hidden="true" className="mx-1 text-stone-300">
                          ·
                        </span>
                        <span>{familyLabel(row.family, lang)}</span>
                        <span aria-hidden="true" className="mx-1 text-stone-300">
                          ·
                        </span>
                        <span className={row.origin === 'natural' ? 'text-emerald-700 font-semibold' : 'text-sky-700 font-semibold'}>
                          {originLabel(row.origin, lang)}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] tabular-nums text-stone-500 whitespace-nowrap">
                      {row.casNumber}
                    </td>
                    <td className="px-3 py-2.5 min-w-[140px]">
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min={0.5}
                          max={60}
                          step={0.5}
                          value={row.oilSharePct}
                          onChange={(e) => {
                            const v = Number(e.target.value);
                            setEntries((prev) =>
                              prev.map((item) => (item.key === row.key ? { ...item, oilSharePct: v } : item))
                            );
                          }}
                          className="w-20 accent-amber-700 cursor-pointer"
                        />
                        <span className="font-mono text-[11px] font-semibold tabular-nums text-stone-800 w-12 text-end">
                          {row.oilSharePct.toFixed(1)}%
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-end font-mono font-bold tabular-nums text-stone-900 whitespace-nowrap">
                      {row.finalBlendPct.toFixed(3)}%
                    </td>
                    <td className="px-3 py-2.5 text-end font-mono tabular-nums text-stone-600 whitespace-nowrap">
                      {row.massG.toFixed(3)} g
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[11px] tabular-nums whitespace-nowrap">
                      {row.ifraMaxFinalPct == null ? (
                        <span className="text-stone-500">{t('● غير مقيد', '● Unrestricted')}</span>
                      ) : row.status === 'exceeds' ? (
                        <span className="font-bold text-rose-700">✖ {row.ifraMaxFinalPct.toFixed(2)}% max</span>
                      ) : row.status === 'near' ? (
                        <span className="font-bold text-amber-700">▲ ≤ {row.ifraMaxFinalPct.toFixed(2)}%</span>
                      ) : (
                        <span className="text-emerald-700">● ≤ {row.ifraMaxFinalPct.toFixed(2)}%</span>
                      )}
                    </td>
                    <td className="px-2 py-2.5 text-end">
                      {entries.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setEntries((prev) => prev.filter((item) => item.key !== row.key))}
                          title={t('حذف المركب', 'Remove compound')}
                          className="rounded p-1 text-stone-400 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {hasRowFilter && displayedRows.length > 0 && (
              <tfoot>
                <tr className="border-t border-stone-200 bg-stone-50/80 font-mono text-[11px] font-bold tabular-nums text-stone-800">
                  <td colSpan={2} className="px-3 py-2 text-start font-sans">
                    {t('مجموع العناصر المفلترة', 'Filtered Subtotal')} ({displayedRows.length})
                  </td>
                  <td className="px-3 py-2 text-start">{filteredOilShareSum.toFixed(1)}%</td>
                  <td className="px-3 py-2 text-end text-amber-800">{filteredFinalPctSum.toFixed(3)}%</td>
                  <td className="px-3 py-2 text-end">{filteredMassSum.toFixed(3)} g</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Add Raw Material Compound Bar */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <select
            value={addMaterialId}
            onChange={(e) => setAddMaterialId(e.target.value)}
            className="flex-1 min-w-[200px] rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs text-stone-800 outline-none focus:border-amber-700 focus:bg-white"
          >
            {availableChemicals.map((m) => (
              <option key={m.id} value={m.id}>
                {lang === 'ar' ? m.nameAr : m.nameEn} ({m.casNumber})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleAddCompound}
            className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3.5 py-2 text-xs font-bold text-amber-300 hover:bg-stone-800 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t('إضافة مركب للفحص', 'Add Compound')}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
