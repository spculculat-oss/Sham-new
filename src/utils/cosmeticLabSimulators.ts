/**
 * Scientific Cosmetics Laboratory Simulators Engine:
 * 1) Griffin HLB Emulsion & High-Shear Homogenizer Simulator
 * 2) Digital pH Titration & Active Buffer Compatibility Simulator
 * 3) Accelerated Thermal & Centrifuge Stability Chamber (ISO/TR 18811)
 * 4) Sensory Rheology, Spider Texture & Skin Absorption Profiler
 *
 * Pure TypeScript with zero browser/server dependencies.
 */

import type {
  CosmeticCalculationResult,
  CosmeticCategory,
  SkinProfile,
} from './cosmeticFormulation';

export interface HlbSimulationInput {
  result: CosmeticCalculationResult;
  category: CosmeticCategory;
  homogenizerRpm: number; // 500..8000
  shearMinutes: number; // 1..15
  processTempC: number; // 25..85
  coEmulsifierRatioPct: number; // 0..100 (% Polysorbate 20 / high-HLB adjuster in blend)
}

export interface HlbSimulationResult {
  requiredHlb: number;
  suppliedHlb: number;
  hlbDelta: number;
  dropletSizeUm: number;
  predictedViscosityCp: number;
  stabilityStatus: 'optimal' | 'attention' | 'separation_risk';
  emulsionType: 'anhydrous' | 'clear_solution' | 'o_w_emulsion';
  dropletSamples: Array<{ x: number; y: number; r: number; kind: 'oil' | 'active' }>;
  verdictAr: string;
  verdictEn: string;
}

export interface PhTitrationInput {
  result: CosmeticCalculationResult;
  acidDrops: number; // Citric Acid 50% drops per 100g (0..25)
  baseDrops: number; // L-Arginine / NaOH 10% drops per 100g (0..25)
  targetBufferProfile: 'skin_neutral' | 'aha_bha_acid' | 'vit_c_bright';
}

export interface PhCompatibilityCheck {
  id: string;
  nameAr: string;
  nameEn: string;
  idealWindow: string;
  inRange: boolean;
}

export interface PhTitrationResult {
  baselinePh: number;
  calibratedPh: number;
  bufferStrength: number;
  isWithinTarget: boolean;
  targetMin: number;
  targetMax: number;
  stripColorHex: string;
  checks: PhCompatibilityCheck[];
  recommendationAr: string;
  recommendationEn: string;
}

export type ChamberTempMode = '4c_cold' | '25c_ambient' | '45c_accelerated' | 'freeze_thaw';
export type PackagingShieldType = 'amber_glass' | 'airless_pump' | 'clear_pet' | 'open_jar';

export interface StabilityChamberInput {
  result: CosmeticCalculationResult;
  category: CosmeticCategory;
  tempMode: ChamberTempMode;
  centrifugeRpm: number; // 0..4000
  packagingType: PackagingShieldType;
  inspectWeek: number; // 0..12
}

export interface StabilityWeekPoint {
  week: number;
  simulatedMonths: number;
  viscosityPct: number;
  activeIntegrityPct: number;
  phDrift: number;
}

export interface StabilityChamberResult {
  timeline: StabilityWeekPoint[];
  currentPoint: StabilityWeekPoint;
  predictedShelfLifeMonths: number;
  recommendedPaoMonths: 6 | 12 | 24;
  verdict: 'passed' | 'monitor' | 'failed';
  verdictAr: string;
  verdictEn: string;
}

export interface SensoryProfileResult {
  axes: {
    slipSpread: number;
    cushionRichness: number;
    absorptionSpeed: number;
    matteFinish: number;
    scentTenacity: number;
  };
  absorptionTimeline: Array<{
    timeLabel: string;
    surfaceFilmPct: number;
    epidermalAbsorbedPct: number;
  }>;
  skinFeelAr: string;
  skinFeelEn: string;
}

const REQUIRED_HLB_BY_OIL: Record<string, number> = {
  squalane: 11.0,
  argan_oil: 10.0,
  jojoba_oil: 6.5,
  shea_butter: 8.0,
  rosehip_oil: 7.0,
  beeswax_white: 9.0,
  caprylic_mct: 5.0,
};

const SUPPLIED_HLB_BY_EMULSIFIER: Record<string, number> = {
  olivem_1000: 9.0,
  polysorbate_20: 16.7,
  cetyl_alcohol: 4.5,
};

export function simulateHlbEmulsion(input: HlbSimulationInput): HlbSimulationResult {
  const { result, category, homogenizerRpm, shearMinutes, processTempC, coEmulsifierRatioPct } = input;

  // 1. Required HLB weighted from active oils
  let oilSum = 0;
  let oilWeightedHlb = 0;
  let emulsSum = 0;
  let emulsWeightedHlb = 0;

  for (const row of result.rows) {
    const id = row.ingredient.id;
    if (row.ingredient.solubility === 'oil') {
      const rHlb = REQUIRED_HLB_BY_OIL[id] ?? 8.5;
      oilWeightedHlb += row.percent * rHlb;
      oilSum += row.percent;
    } else if (row.ingredient.solubility === 'emulsifier') {
      const sHlb = SUPPLIED_HLB_BY_EMULSIFIER[id] ?? 9.0;
      emulsWeightedHlb += row.percent * sHlb;
      emulsSum += row.percent;
    }
  }

  const requiredHlb = oilSum > 0 ? Number((oilWeightedHlb / oilSum).toFixed(2)) : 9.0;
  const baseSuppliedHlb = emulsSum > 0 ? emulsWeightedHlb / emulsSum : 9.0;
  // Blend optional high-HLB co-emulsifier adjustment (Polysorbate 20 @ 16.7)
  const ratio = Math.max(0, Math.min(100, coEmulsifierRatioPct)) / 100;
  const suppliedHlb = Number((baseSuppliedHlb * (1 - ratio) + 16.7 * ratio).toFixed(2));
  const hlbDelta = Number(Math.abs(suppliedHlb - requiredHlb).toFixed(2));

  const isAnhydrous = category === 'makhmariya_balm' || category === 'hair_perfume' || result.waterPercent <= 2;
  const isClearMist = category === 'botanical_mist' || (category === 'facial_serum' && result.oilPercent <= 1);

  const emulsionType: HlbSimulationResult['emulsionType'] = isAnhydrous
    ? 'anhydrous'
    : isClearMist
    ? 'clear_solution'
    : 'o_w_emulsion';

  // Shear physics: higher RPM + sufficient time + thermal match yields smaller droplets
  const rpmFactor = Math.max(0.3, Math.min(1.6, homogenizerRpm / 4500));
  const timeFactor = Math.max(0.5, Math.min(1.3, shearMinutes / 4));
  const tempIdeal = emulsionType === 'o_w_emulsion' ? 72 : emulsionType === 'anhydrous' ? 62 : 25;
  const tempPenalty = Math.abs(processTempC - tempIdeal) > 18 ? 1.45 : 1.0;

  let baseDroplet = 2.6;
  if (emulsionType === 'clear_solution') {
    baseDroplet = result.solubilizerToFragranceRatio >= 2 ? 0.45 : 4.2;
  } else if (emulsionType === 'o_w_emulsion') {
    baseDroplet = (1.6 + hlbDelta * 1.4) * tempPenalty / (rpmFactor * Math.sqrt(timeFactor));
    if (result.emulsifierToOilRatio < 0.18) baseDroplet *= 2.1;
  } else {
    baseDroplet = 0.8 + (processTempC < 50 ? 2.1 : 0);
  }

  const dropletSizeUm = Number(Math.max(0.2, Math.min(22, baseDroplet)).toFixed(2));

  // Viscosity forecast (cP)
  const waxButtersPct = result.rows
    .filter((r) => ['shea_butter', 'beeswax_white', 'cetyl_alcohol', 'olivem_1000', 'xanthan_gum'].includes(r.ingredient.id))
    .reduce((acc, r) => acc + r.percent * (r.ingredient.id === 'xanthan_gum' ? 14 : r.ingredient.id === 'beeswax_white' ? 4.5 : 2.2), 0);

  const rawVisc =
    emulsionType === 'clear_solution'
      ? 12 + waxButtersPct * 35
      : emulsionType === 'anhydrous'
      ? 9500 + waxButtersPct * 680
      : Math.max(850, 3200 + waxButtersPct * 720 * Math.min(1.3, rpmFactor) - hlbDelta * 260);
  const predictedViscosityCp = Math.round(rawVisc);

  let stabilityStatus: HlbSimulationResult['stabilityStatus'] = 'optimal';
  if (emulsionType === 'o_w_emulsion' && (hlbDelta > 2.4 || result.emulsifierToOilRatio < 0.18 || dropletSizeUm > 6.5)) {
    stabilityStatus = 'separation_risk';
  } else if (hlbDelta > 1.3 || dropletSizeUm > 3.8 || (emulsionType === 'clear_solution' && result.solubilizerToFragranceRatio < 1.8 && result.fragrancePercent > 0)) {
    stabilityStatus = 'attention';
  }

  // Deterministic droplet scatter samples for Microscope/Beaker SVG
  const dropletCount = emulsionType === 'clear_solution' ? 14 : 24;
  const dropletSamples: HlbSimulationResult['dropletSamples'] = [];
  for (let i = 0; i < dropletCount; i++) {
    const angle = (i * 137.5 * Math.PI) / 180;
    const dist = 12 + ((i * 19) % 30);
    const x = 50 + Math.cos(angle) * dist;
    const y = 55 + Math.sin(angle) * (dist * 0.65);
    const radiusScale = Math.max(1.3, Math.min(6.2, dropletSizeUm * 0.65 + (i % 3) * 0.4));
    dropletSamples.push({
      x: Number(x.toFixed(1)),
      y: Number(y.toFixed(1)),
      r: Number(radiusScale.toFixed(2)),
      kind: i % 4 === 0 ? 'active' : 'oil',
    });
  }

  const verdictAr =
    emulsionType === 'anhydrous'
      ? `طور دهني/شمعي لا مائي متجانس عند ${processTempC}°C بلزوجة متوقعة ${predictedViscosityCp.toLocaleString()} cP.`
      : stabilityStatus === 'optimal'
      ? `تطابق ممتاز لقيمة HLB (الفرق ${hlbDelta}) وحجم قطيرات دقيق ${dropletSizeUm} µm يمنع الطفو.`
      : stabilityStatus === 'attention'
      ? `تباين متوسط في HLB (${hlbDelta}) أو القص؛ ارفع سرعة المجانس إلى 4500+ RPM أو عدّل المستحلب.`
      : `خطر انفصال الأطوار! حجم القطيرات ${dropletSizeUm} µm وتباين HLB (${hlbDelta}) مرتفعان.`;

  const verdictEn =
    emulsionType === 'anhydrous'
      ? `Uniform anhydrous lipid melt at ${processTempC}°C with predicted ${predictedViscosityCp.toLocaleString()} cP viscosity.`
      : stabilityStatus === 'optimal'
      ? `Optimal HLB alignment (Δ ${hlbDelta}) producing fine ${dropletSizeUm} µm droplets for long-term stability.`
      : stabilityStatus === 'attention'
      ? `Moderate HLB drift (Δ ${hlbDelta}); increase shear to 4500+ RPM or rebalance co-emulsifier ratio.`
      : `High creaming/separation risk: coarse ${dropletSizeUm} µm droplets with HLB delta ${hlbDelta}.`;

  return {
    requiredHlb,
    suppliedHlb,
    hlbDelta,
    dropletSizeUm,
    predictedViscosityCp,
    stabilityStatus,
    emulsionType,
    dropletSamples,
    verdictAr,
    verdictEn,
  };
}

export function simulatePhTitration(input: PhTitrationInput): PhTitrationResult {
  const { result, acidDrops, baseDrops, targetBufferProfile } = input;
  const baselinePh = Number(((result.estimatedPhMin + result.estimatedPhMax) / 2).toFixed(2));

  // Buffering capacity increases with glycerin, hydrosols & active percentages
  const bufferStrength = Number(
    Math.max(1.0, Math.min(2.6, 1.1 + result.activePercent * 0.04 + result.waterPercent * 0.005)).toFixed(2),
  );

  // Each drop shifts pH smoothly depending on buffering resistance
  const netDropShift = (baseDrops * 0.14 - acidDrops * 0.16) / bufferStrength;
  const calibratedPh = Number(Math.max(3.0, Math.min(9.0, baselinePh + netDropShift)).toFixed(2));

  const targetMin =
    targetBufferProfile === 'aha_bha_acid' ? 3.8 : targetBufferProfile === 'vit_c_bright' ? 5.8 : 4.7;
  const targetMax =
    targetBufferProfile === 'aha_bha_acid' ? 4.6 : targetBufferProfile === 'vit_c_bright' ? 6.6 : 5.6;

  const isWithinTarget = calibratedPh >= targetMin && calibratedPh <= targetMax;

  const stripColorHex =
    calibratedPh < 4.2
      ? '#dc2626'
      : calibratedPh < 5.0
      ? '#ea580c'
      : calibratedPh < 5.8
      ? '#d97706'
      : calibratedPh < 6.7
      ? '#16a34a'
      : calibratedPh < 7.6
      ? '#0d9488'
      : '#2563eb';

  const checks: PhCompatibilityCheck[] = [
    {
      id: 'acid_mantle',
      nameAr: 'الغلاف الحمضي الطبيعي للبشرة (Acid Mantle)',
      nameEn: 'Physiological Skin Acid Mantle',
      idealWindow: '4.5 – 5.6',
      inRange: calibratedPh >= 4.5 && calibratedPh <= 5.6,
    },
    {
      id: 'preservative_window',
      nameAr: 'نطاق فعالية المادة الحافظة الواسعة',
      nameEn: 'Broad-Spectrum Preservative Efficacy',
      idealWindow: '3.5 – 7.5',
      inRange: calibratedPh >= 3.5 && calibratedPh <= 7.5,
    },
    {
      id: 'niacinamide_safety',
      nameAr: 'أمان النياسيناميد B3 (منع التحلل للنياسين)',
      nameEn: 'Niacinamide B3 Stability (No Flush Hydrolysis)',
      idealWindow: '5.0 – 6.8',
      inRange: calibratedPh >= 5.0 && calibratedPh <= 6.8,
    },
    {
      id: 'sap_bha_match',
      nameAr:
        targetBufferProfile === 'aha_bha_acid'
          ? 'نشاط أحماض التقشير BHA'
          : 'استقرار مشتقات التفتيح وفيتامين C SAP',
      nameEn:
        targetBufferProfile === 'aha_bha_acid'
          ? 'Salicylic BHA Bioavailability Window'
          : 'Vitamin C SAP & Alpha-Arbutin Window',
      idealWindow: `${targetMin} – ${targetMax}`,
      inRange: isWithinTarget,
    },
  ];

  const recommendationAr = isWithinTarget
    ? `درجة الحموضة المعايرة (${calibratedPh}) مثالية للنطاق المستهدف (${targetMin}–${targetMax}) وتضمن ثبات الفعالية والمحافظة.`
    : calibratedPh > targetMax
    ? `القراءة (${calibratedPh}) مرتفعة عن النطاق (${targetMin}–${targetMax}): أضف ${Math.ceil((calibratedPh - targetMax) * 6 * bufferStrength)} قطرات من محلول حمض الستريك 50%.`
    : `القراءة (${calibratedPh}) حامضية أكثر من المطلوب (${targetMin}–${targetMax}): ارفعها بـ ${Math.ceil((targetMin - calibratedPh) * 7 * bufferStrength)} قطرات من L-Arginine / محلول القلوي المخفف.`;

  const recommendationEn = isWithinTarget
    ? `Calibrated pH (${calibratedPh}) sits squarely inside the target window (${targetMin}–${targetMax}).`
    : calibratedPh > targetMax
    ? `pH (${calibratedPh}) is above ${targetMax}: dose ~${Math.ceil((calibratedPh - targetMax) * 6 * bufferStrength)} drops of 50% Citric Acid per 100g.`
    : `pH (${calibratedPh}) is below ${targetMin}: buffer upward with ~${Math.ceil((targetMin - calibratedPh) * 7 * bufferStrength)} drops of 10% L-Arginine / NaOH.`;

  return {
    baselinePh,
    calibratedPh,
    bufferStrength,
    isWithinTarget,
    targetMin,
    targetMax,
    stripColorHex,
    checks,
    recommendationAr,
    recommendationEn,
  };
}

export function simulateStabilityChamber(input: StabilityChamberInput): StabilityChamberResult {
  const { result, category, tempMode, centrifugeRpm, packagingType, inspectWeek } = input;

  const isAnhydrous = category === 'makhmariya_balm' || category === 'hair_perfume' || result.waterPercent <= 2;
  const hasPreservative = result.preservativePercent >= 0.6;
  const hasAntioxidant = result.rows.some((r) => r.ingredient.id === 'vitamin_e' && r.percent >= 0.3);

  const thermalStress =
    tempMode === '45c_accelerated'
      ? 1.55
      : tempMode === 'freeze_thaw'
      ? 1.75
      : tempMode === '4c_cold'
      ? 0.55
      : 0.75;

  const centrifugeFactor = centrifugeRpm > 2500 ? (result.emulsifierToOilRatio < 0.2 && !isAnhydrous && result.oilPercent > 5 ? 1.8 : 1.08) : 1.0;

  const packFactor =
    packagingType === 'airless_pump'
      ? 0.65
      : packagingType === 'amber_glass'
      ? 0.8
      : packagingType === 'open_jar'
      ? 1.35
      : 1.15; // clear_pet UV exposure

  const timeline: StabilityWeekPoint[] = [];
  for (let wk = 0; wk <= 12; wk++) {
    const emulsPenalty = !isAnhydrous && result.oilPercent > 5 && result.emulsifierToOilRatio < 0.18 ? 3.2 : 0.45;
    const viscDrop = wk * emulsPenalty * thermalStress * centrifugeFactor * 0.75;
    const viscosityPct = Number(Math.max(42, Math.min(100, 100 - viscDrop)).toFixed(1));

    const oxRate = (hasAntioxidant ? 0.55 : 1.45) * (!hasPreservative && !isAnhydrous ? 2.4 : 1.0) * packFactor * thermalStress;
    const activeIntegrityPct = Number(Math.max(38, Math.min(100, 100 - wk * oxRate)).toFixed(1));

    const phDrift = Number(((wk / 12) * 0.18 * thermalStress * (hasPreservative ? 1 : 2.1)).toFixed(2));

    timeline.push({
      week: wk,
      simulatedMonths: wk * 3,
      viscosityPct,
      activeIntegrityPct,
      phDrift,
    });
  }

  const clampedWeek = Math.max(0, Math.min(12, Math.round(inspectWeek)));
  const currentPoint = timeline[clampedWeek];
  const finalWeek = timeline[12];

  const verdict: StabilityChamberResult['verdict'] =
    finalWeek.viscosityPct >= 86 && finalWeek.activeIntegrityPct >= 82 && finalWeek.phDrift <= 0.5
      ? 'passed'
      : finalWeek.viscosityPct >= 72 && finalWeek.activeIntegrityPct >= 68
      ? 'monitor'
      : 'failed';

  const recommendedPaoMonths: 6 | 12 | 24 =
    verdict === 'passed' && (packagingType === 'airless_pump' || packagingType === 'amber_glass')
      ? isAnhydrous
        ? 24
        : 12
      : verdict === 'monitor'
      ? 12
      : 6;

  const predictedShelfLifeMonths =
    verdict === 'passed' ? (isAnhydrous ? 36 : 24) : verdict === 'monitor' ? 12 : 4;

  const verdictAr =
    verdict === 'passed'
      ? `اجتياز كامل لاختبار ISO/TR 18811 (الاحتفاظ باللزوجة ${finalWeek.viscosityPct}%، انحراف ΔpH ${finalWeek.phDrift} فقط).`
      : verdict === 'monitor'
      ? `ثبات مقبول مع توصية بالتحول إلى عبوة Airless أو زجاج كهرماني وإضافة 0.5% فيتامين E.`
      : `فشل في غرفة الإجهاد الحراري (45°C / طرد مركزي): متوقع انفصال أو تراجع الفعالية — راجع المادة الحافظة والمستحلب.`;

  const verdictEn =
    verdict === 'passed'
      ? `Full ISO/TR 18811 stress pass (${finalWeek.viscosityPct}% viscosity retention, ΔpH ${finalWeek.phDrift}).`
      : verdict === 'monitor'
      ? `Borderline stress margin; upgrade to Airless Pump or Amber UV glass and keep Tocopherol ≥ 0.5%.`
      : `Failed accelerated stress chamber: predicted phase drift or bio-degradation — rebalance emulsion/preservative.`;

  return {
    timeline,
    currentPoint,
    predictedShelfLifeMonths,
    recommendedPaoMonths,
    verdict,
    verdictAr,
    verdictEn,
  };
}

export function simulateSensoryProfile(
  result: CosmeticCalculationResult,
  category: CosmeticCategory,
  targetSkin: SkinProfile,
): SensoryProfileResult {
  const squalaneMct = result.rows
    .filter((r) => ['squalane', 'caprylic_mct', 'jojoba_oil'].includes(r.ingredient.id))
    .reduce((acc, r) => acc + r.percent, 0);
  const richButters = result.rows
    .filter((r) => ['shea_butter', 'beeswax_white', 'argan_oil', 'cetyl_alcohol'].includes(r.ingredient.id))
    .reduce((acc, r) => acc + r.percent, 0);
  const humectants = result.rows
    .filter((r) => ['glycerin', 'hyaluronic_acid', 'panthenol_b5', 'aloe_vera_juice'].includes(r.ingredient.id))
    .reduce((acc, r) => acc + r.percent, 0);

  const clamp = (v: number) => Math.round(Math.max(18, Math.min(98, v)));

  const slipSpread = clamp(45 + squalaneMct * 1.1 + result.waterPercent * 0.45 - richButters * 0.35);
  const cushionRichness = clamp(24 + richButters * 1.45 + result.emulsifierPercent * 3.5);
  const absorptionSpeed = clamp(92 - richButters * 0.9 - (result.rows.some((r) => r.ingredient.id === 'glycerin' && r.percent > 5) ? 10 : 0) + squalaneMct * 0.25);
  const matteFinish = clamp(88 - result.oilPercent * 0.72 + (targetSkin === 'oily' ? 8 : 0) - richButters * 0.3);
  const scentTenacity = clamp(25 + result.fragrancePercent * 8.5 + richButters * 0.65 + (category === 'makhmariya_balm' ? 18 : 0));

  const absRate = absorptionSpeed / 100;
  const absorptionTimeline = [
    { timeLabel: '0s', surfaceFilmPct: 100, epidermalAbsorbedPct: 0 },
    { timeLabel: '30s', surfaceFilmPct: Math.round(100 - 38 * absRate), epidermalAbsorbedPct: Math.round(38 * absRate) },
    { timeLabel: '1m', surfaceFilmPct: Math.round(100 - 62 * absRate), epidermalAbsorbedPct: Math.round(62 * absRate) },
    { timeLabel: '3m', surfaceFilmPct: Math.round(100 - 82 * absRate), epidermalAbsorbedPct: Math.round(82 * absRate) },
    { timeLabel: '5m', surfaceFilmPct: Math.round(Math.max(6, 100 - 91 * absRate)), epidermalAbsorbedPct: Math.round(Math.min(94, 91 * absRate)) },
    { timeLabel: '15m', surfaceFilmPct: Math.round(Math.max(2, (1 - absRate) * 28)), epidermalAbsorbedPct: Math.round(Math.min(98, 72 + absRate * 26)) },
  ];

  const skinFeelAr =
    cushionRichness >= 65
      ? 'ملمس مخملي غني مُغلّف للحاجز الدهني مع ثبات عطري ممتد — مثالي للبشرة الجافة والليل.'
      : absorptionSpeed >= 72
      ? 'امتصاص فوري حريري غير دهني يترك البشرة منتعشة دون أي لزوجة سطحية.'
      : 'توازن متناغم بين الانزلاق الخفيف والتغذية العميقة يناسب الاستخدام اليومي.';

  const skinFeelEn =
    cushionRichness >= 65
      ? 'Cushioned, enveloping velvet lipid barrier texture with extended fragrance sillage.'
      : absorptionSpeed >= 72
      ? 'Featherlight rapid skin penetration leaving a dry-touch silky veil without tackiness.'
      : 'Balanced emulsion play time pairing smooth glide with breathable hydration.';

  return {
    axes: {
      slipSpread,
      cushionRichness,
      absorptionSpeed,
      matteFinish,
      scentTenacity,
    },
    absorptionTimeline,
    skinFeelAr,
    skinFeelEn,
  };
}
