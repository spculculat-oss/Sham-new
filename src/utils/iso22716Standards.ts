/**
 * ISO 22716 Cosmetics GMP, ISO 17516 Microbiology, ISO 11930 PET, ISO 16128 Natural Index,
 * and IFRA 51st Amendment compliance engine for CosmeticsStudio.
 * Pure TypeScript module with zero DOM/server dependencies.
 */

import type { CosmeticCalculationResult, CosmeticCategory, SkinProfile } from './cosmeticFormulation';

export type IsoDomainId =
  | 'personnel_premises'
  | 'equipment_materials'
  | 'production_packaging'
  | 'qc_microbiology'
  | 'documentation_capa';

export type AuditItemState = 'passed' | 'pending' | 'action_needed';

export interface IsoChecklistItem {
  id: string;
  clause: string;
  domain: IsoDomainId;
  severity: 'critical' | 'major';
  titleAr: string;
  titleEn: string;
  criterionAr: string;
  criterionEn: string;
  appliesToPerfume: boolean;
}

export interface IsoDomainSummary {
  id: IsoDomainId;
  clauseRange: string;
  titleAr: string;
  titleEn: string;
  passed: number;
  total: number;
  percent: number;
}

export interface IsoLimitSpec {
  id: string;
  standardCode: string;
  parameterAr: string;
  parameterEn: string;
  thresholdValue: string;
  scopeAr: string;
  scopeEn: string;
}

export interface BatchIsoEvaluation {
  microbialCategory: 'anhydrous_low_risk' | 'category_2_general';
  ifraCategory: string;
  naturalOriginIndexPct: number;
  checks: Array<{
    id: string;
    standardCode: string;
    status: 'compliant' | 'attention' | 'non_compliant';
    titleAr: string;
    titleEn: string;
    detailAr: string;
    detailEn: string;
  }>;
  auditSummary: {
    passedCount: number;
    pendingCount: number;
    actionCount: number;
    totalCount: number;
    readinessPct: number;
    criticalBlockers: number;
    domains: IsoDomainSummary[];
  };
}

export const ISO_22716_DOMAINS: Array<{
  id: IsoDomainId;
  clauseRange: string;
  titleAr: string;
  titleEn: string;
}> = [
  {
    id: 'personnel_premises',
    clauseRange: '§3 – §4',
    titleAr: 'الموظفون والمباني وغرف التجهيز النظيفة',
    titleEn: 'Personnel Hygiene & Cleanroom Premises',
  },
  {
    id: 'equipment_materials',
    clauseRange: '§5 – §6',
    titleAr: 'معايرة المعدات وفحص الخامات والمياه المنقاة',
    titleEn: 'Equipment Calibration & Raw Material Release',
  },
  {
    id: 'production_packaging',
    clauseRange: '§7 – §8',
    titleAr: 'التصنيع والتعتيق والتعبئة والترقيم التشغيلي',
    titleEn: 'Production, Maceration & Finished Packaging',
  },
  {
    id: 'qc_microbiology',
    clauseRange: '§9 – §10',
    titleAr: 'مراقبة الجودة والثبات والفحص الميكروبي',
    titleEn: 'QC Lab, Stability & Microbiological Control',
  },
  {
    id: 'documentation_capa',
    clauseRange: '§11 – §17',
    titleAr: 'إدارة الحيود والسحب وملف سلامة المنتج PIF',
    titleEn: 'Deviations, Recall, CAPA & Product Information File',
  },
];

export const ISO_22716_CHECKLIST: IsoChecklistItem[] = [
  {
    id: 'iso_3_1_hygiene',
    clause: 'ISO 22716 §3.3',
    domain: 'personnel_premises',
    severity: 'critical',
    titleAr: 'ارتداء المعاطف المعقمة والقفازات والكمامات قبل دخول منطقة الخلط',
    titleEn: 'Sanitized lab coats, nitrile gloves & hairnets before compounding entry',
    criterionAr: 'تطبيق بروتوكول غسل الأيدي والتعقيم بكحول 70% لمنع التلوث الميكروبي المباشر أثناء التعبئة.',
    criterionEn: 'Hand washing and 70% IPA sanitization protocol enforced to prevent microbial transfer.',
    appliesToPerfume: true,
  },
  {
    id: 'iso_4_2_surfaces',
    clause: 'ISO 22716 §4.6',
    domain: 'personnel_premises',
    severity: 'critical',
    titleAr: 'أسطح عمل من الستانلس ستيل 316L سهلة التطهير وخالية من الشقوق',
    titleEn: 'Non-porous 316L stainless steel benches free of crevices',
    criterionAr: 'تعقيم أسطح الاستحلاب وفوهات التعبئة قبل كل تشغيلة لمنع تداخل الروائح أو البكتيريا.',
    criterionEn: 'Sanitize compounding surfaces and filling nozzles prior to each batch against carry-over.',
    appliesToPerfume: true,
  },
  {
    id: 'iso_4_9_hvac',
    clause: 'ISO 22716 §4.8',
    domain: 'personnel_premises',
    severity: 'major',
    titleAr: 'ضبط حرارة المعمل (18–24°C) ورطوبة أقل من 60% وتهوية الأبخرة العطرية',
    titleEn: 'Controlled ambient 18–24°C, RH < 60% & solvent vapor extraction',
    criterionAr: 'تهوية كافية لسحب أبخرة الإيثانول والزيوت الطيارة ومنع تكثف الرطوبة فوق العبوات المفتوحة.',
    criterionEn: 'Adequate exhaust for ethanol/volatile aromatics and condensation prevention.',
    appliesToPerfume: true,
  },
  {
    id: 'iso_5_3_calibration',
    clause: 'ISO 22716 §5.3',
    domain: 'equipment_materials',
    severity: 'critical',
    titleAr: 'معايرة الموازين الدقيقة (0.01g) وأجهزة قياس الـ pH قبل البدء',
    titleEn: 'Daily calibration check on 0.01g balances and pH electrodes',
    criterionAr: 'التحقق بأوزان عيارية (10g / 100g) ومعايرة مقياس الحموضة بمحاليل pH 4.0 و 7.0.',
    criterionEn: 'Verify precision scales with certified weights and calibrate pH probes at pH 4.0 & 7.0.',
    appliesToPerfume: true,
  },
  {
    id: 'iso_6_2_water',
    clause: 'ISO 22716 §6.4',
    domain: 'equipment_materials',
    severity: 'critical',
    titleAr: 'استخدام مياه منزوعة الأيونات (RO/DI) بموصلية < 10 µS/cm وميكروبيولوجي < 100 CFU/ml',
    titleEn: 'Purified RO/DI water < 10 µS/cm conductivity & < 100 CFU/ml',
    criterionAr: 'عدم استخدام مياه الصنبور مطلقاً لأن أملاح الكالسيوم والحديد تفكك المستحلب وتبطل المادة الحافظة.',
    criterionEn: 'Never use tap water; divalent ions destabilize emulsions and chelate preservatives.',
    appliesToPerfume: false,
  },
  {
    id: 'iso_6_5_coa',
    clause: 'ISO 22716 §6.2',
    domain: 'equipment_materials',
    severity: 'critical',
    titleAr: 'مراجعة شهادة التحليل (COA) وصحيفة السلامة (MSDS) وشهادة IFRA لكل خامة',
    titleEn: 'Verify COA, SDS/MSDS, and IFRA 51st certificate per raw material lot',
    criterionAr: 'عزل الخامات الواردة في منطقة الحجر حتى التأكد من رقم البيروكسيد للزيوت ونقاء العطر.',
    criterionEn: 'Quarantine incoming lots until oil peroxide value and fragrance IFRA category ceiling pass.',
    appliesToPerfume: true,
  },
  {
    id: 'iso_6_7_fifo',
    clause: 'ISO 22716 §6.7',
    domain: 'equipment_materials',
    severity: 'major',
    titleAr: 'تطبيق نظام الصرف FEFO (الأقرب انتهاءً أولاً) وحفظ الزيوت الحساسة مبردة ومظلمة',
    titleEn: 'FEFO inventory rotation & amber-glass light protection for actives',
    criterionAr: 'حفظ فيتامين C والأحماض والزيوت العطرية بعيداً عن الضوء والأكسجين لتجنب التزنخ.',
    criterionEn: 'Protect antioxidants, citrus terpenes, and botanicals from UV and headspace oxidation.',
    appliesToPerfume: true,
  },
  {
    id: 'iso_7_1_bmr',
    clause: 'ISO 22716 §7.2',
    domain: 'production_packaging',
    severity: 'critical',
    titleAr: 'إصدار سجل تصنيع التشغيلة (BMR) وفحص خلو خط الإنتاج قبل الوزن',
    titleEn: 'Batch Manufacturing Record (BMR) & line clearance sign-off',
    criterionAr: 'تسجيل أرقام تشغيلات جميع الخامات الداخلة، درجات حرارة الأطوار A/B/C، وزمن التجانس.',
    criterionEn: 'Log raw lot numbers, Phase A/B/C heating profiles, cool-down < 40°C, and shear RPM.',
    appliesToPerfume: true,
  },
  {
    id: 'iso_7_4_maceration',
    clause: 'ISO 22716 §7.3',
    domain: 'production_packaging',
    severity: 'major',
    titleAr: 'إغلاق أوعية التعتيق وتفريغ الهواء للعطور ومستحضرات التجميل عالية الزيوت',
    titleEn: 'Airtight stainless/amber maceration vessels with minimal headspace',
    criterionAr: 'تصفية الشق العطري على 0–5°C أو ورق ترشيح دقيق قبل التعبئة لمنع التعكر اللاحق.',
    criterionEn: 'Chill-filter hydro-alcoholic or mist batches prior to filling to guarantee optical clarity.',
    appliesToPerfume: true,
  },
  {
    id: 'iso_8_3_labeling',
    clause: 'ISO 22716 §8.3',
    domain: 'production_packaging',
    severity: 'critical',
    titleAr: 'طباعة رقم التشغيلة (Lot)، قائمة INCI، رمز PAO، ومسببات الحساسية العطرية',
    titleEn: 'Batch lot code, descending INCI, PAO symbol & IFRA/EU allergens on label',
    criterionAr: 'الإفصاح الإلزامي عن مسببات الحساسية فوق 0.001% للمنتجات غير المشطوفة و 0.01% للمشطوفة.',
    criterionEn: 'Mandatory EU/GCC allergen disclosure above 0.001% (leave-on) / 0.01% (rinse-off).',
    appliesToPerfume: true,
  },
  {
    id: 'iso_9_2_micro',
    clause: 'ISO 22716 §9.2',
    domain: 'qc_microbiology',
    severity: 'critical',
    titleAr: 'اجتياز حدود ISO 17516 الميكروبيولوجية واختبار تحدي الحفظ ISO 11930 للتركيبات المائية',
    titleEn: 'Pass ISO 17516 microbial limits & ISO 11930 PET challenge test',
    criterionAr: 'العدد الكلي < 1000 CFU/g وخلو تام من Pseudomonas و Staphylococcus و Candida.',
    criterionEn: 'Total aerobic count < 1000 CFU/g and absence of specified pathogens in aqueous formulas.',
    appliesToPerfume: false,
  },
  {
    id: 'iso_9_4_stability',
    clause: 'ISO 22716 §9.3',
    domain: 'qc_microbiology',
    severity: 'major',
    titleAr: 'اجتياز اختبار الثبات المعجل (45°C، 4°C، دورات تجميد، وطرد مركزي 3000 RPM)',
    titleEn: 'Accelerated stability pass (45°C, 4°C, freeze-thaw & 3000 RPM centrifuge)',
    criterionAr: 'عدم حدوث انفصال أطوار أو تغير pH يتجاوز ±0.5 أو تغير في اللون والرائحة.',
    criterionEn: 'No phase separation, creaming, pH drift > ±0.5, or olfactory shift across stress cycles.',
    appliesToPerfume: true,
  },
  {
    id: 'iso_9_5_retention',
    clause: 'ISO 22716 §9.5',
    domain: 'qc_microbiology',
    severity: 'major',
    titleAr: 'الاحتفاظ بعينات مرجعية مختومة من كل تشغيلة لمدة 6 أشهر بعد انتهاء الصلاحية',
    titleEn: 'Retain sealed reference samples per batch for shelf life + 6 months',
    criterionAr: 'تخزين عبوتين من كل تشغيلة في خزانة مراقبة الحرارة للرجوع إليها عند أي شكوى عميل.',
    criterionEn: 'Store duplicate sealed units in climate-logged cabinets for post-market traceability.',
    appliesToPerfume: true,
  },
  {
    id: 'iso_13_capa',
    clause: 'ISO 22716 §13–14',
    domain: 'documentation_capa',
    severity: 'major',
    titleAr: 'توثيق حالات عدم المطابقة والإجراء التصحيحي والوقائي (CAPA) ومسار سحب المنتج',
    titleEn: 'Documented OOS/Deviation CAPA workflow & 4-hour mock recall drill',
    criterionAr: 'منع الإفراج عن أي تشغيلة مخالفة للمواصفات لحين اعتماد مدير الجودة المكتوب.',
    criterionEn: 'Hold out-of-spec lots under red quarantine tag until QA disposition and CAPA closure.',
    appliesToPerfume: true,
  },
  {
    id: 'iso_17_pif',
    clause: 'ISO 22716 §17',
    domain: 'documentation_capa',
    severity: 'critical',
    titleAr: 'اكتمال ملف معلومات المنتج (PIF) وتقرير تقييم السلامة التجميلية CPSR / SFDA',
    titleEn: 'Complete Product Information File (PIF), CPSR safety report & SASO/SFDA dossier',
    criterionAr: 'حفظ الصيغة الكمية 100%، شهادات IFRA، تقارير الثبات، وتقييم هامش الأمان (MoS ≥ 100).',
    criterionEn: 'Archive 100% quantitative formula, IFRA certificates, stability logs, and MoS ≥ 100 review.',
    appliesToPerfume: true,
  },
];

export const GLOBAL_REGULATORY_LIMITS: IsoLimitSpec[] = [
  {
    id: 'iso17516_cat2',
    standardCode: 'ISO 17516 (Cat. 2)',
    parameterAr: 'الحد الميكروبي الكلي (هوائية + فطريات)',
    parameterEn: 'Total Aerobic Mesophilic + Yeast/Mold',
    thresholdValue: '≤ 1,000 CFU/g',
    scopeAr: 'الكريمات، السيروم، اللوشن، وعطور الشعر',
    scopeEn: 'General leave-on creams, serums, lotions & hair mists',
  },
  {
    id: 'iso17516_cat1',
    standardCode: 'ISO 17516 (Cat. 1)',
    parameterAr: 'المستحضرات الحساسة (محيط العين / الأطفال)',
    parameterEn: 'Eye Area, Lip & Children (< 3 yrs)',
    thresholdValue: '≤ 100 CFU/g',
    scopeAr: 'خلو تام من الممرضات (P. aeruginosa, S. aureus, C. albicans, E. coli)',
    scopeEn: 'Zero pathogens (P. aeruginosa, S. aureus, C. albicans, E. coli)',
  },
  {
    id: 'iso11930_pet',
    standardCode: 'ISO 11930 (Crit. A)',
    parameterAr: 'فعالية المادة الحافظة (PET — 28 يوم)',
    parameterEn: 'Preservative Efficacy Test (PET — Day 7/14/28)',
    thresholdValue: '≥ 3 log (Bac) / ≥ 1 log (Yeast)',
    scopeAr: 'إلزامي لكل تركيبة تحتوي على طور مائي > 5%',
    scopeEn: 'Mandatory for formulas with active water phase > 5%',
  },
  {
    id: 'iso29621_anhydrous',
    standardCode: 'ISO 29621',
    parameterAr: 'المخاطرة الميكروبية للمنتجات اللامائية أو الكحولية',
    parameterEn: 'Low-Risk Microbiological Exemption',
    thresholdValue: 'Aw < 0.75 or Ethanol ≥ 20%',
    scopeAr: 'المخمريات الزيتية الخالصة والعطور الكحولية عالية التركيز',
    scopeEn: 'Anhydrous oily makhmariya balms & high-proof hydro-alcoholic perfumes',
  },
  {
    id: 'stability_accelerated',
    standardCode: 'ISO/TR 18811',
    parameterAr: 'الثبات المعجل والانفصال الفيزيائي',
    parameterEn: 'Accelerated Shelf-Life & Centrifuge Stress',
    thresholdValue: '45°C / 12 wks · ΔpH ≤ ±0.5',
    scopeAr: 'يوازي ~24–36 شهراً في حرارة الغرفة + اختبار طرد 3000 RPM',
    scopeEn: 'Simulates 24–36 months shelf life + 30 min at 3000 RPM centrifuge',
  },
  {
    id: 'ifra_51_limits',
    standardCode: 'IFRA 51st & EU 1223',
    parameterAr: 'سقف العطر الكلي وإفصاح مسببات الحساسية',
    parameterEn: 'Dermal Fragrance & Allergen Disclosure Threshold',
    thresholdValue: 'Leave-on 0.001% · Rinse 0.01%',
    scopeAr: 'تصنيف الفئة 4 (عطور) و 5A/5B (كريمات الوجه والجسم) و 7B (الشعر)',
    scopeEn: 'IFRA Cat 4 (Perfume), Cat 5A/5B (Body/Face Leave-on), Cat 7B (Hair)',
  },
];

const NATURAL_ORIGIN_BY_INGREDIENT: Record<string, number> = {
  distilled_water: 100,
  damask_hydrosol: 100,
  rose_hydrosol: 100,
  aloe_vera_juice: 100,
  glycerin: 100,
  hyaluronic_acid: 99,
  niacinamide: 0,
  panthenol: 0,
  panthenol_b5: 0,
  alpha_arbutin: 30,
  colloidal_oat: 100,
  xanthan_gum: 100,
  shea_butter: 100,
  jojoba_oil: 100,
  squalane: 100,
  squalane_olive: 100,
  argan_oil: 100,
  rosehip_oil: 100,
  beeswax_white: 100,
  caprylic_mct: 100,
  cetyl_alcohol: 100,
  olivem_1000: 100,
  polysorbate_20: 35,
  vitamin_e: 95,
  tocopherol_e: 95,
  silk_amino: 100,
  ceramide_complex: 85,
  vitamin_c_sap: 0,
  salicylic_bha: 15,
  citric_acid_sol: 100,
  preservative_geogard: 10,
  ethanol_cosmetic: 96,
  fragrance_blend: 55,
};

const IFRA_CATEGORY_MAP: Record<CosmeticCategory, string> = {
  facial_serum: 'IFRA Cat. 5B (Face Cream/Serum Leave-on)',
  hydrating_cream: 'IFRA Cat. 5B (Face Cream/Serum Leave-on)',
  makhmariya_balm: 'IFRA Cat. 5A (Body Lotion/Balm Leave-on)',
  body_lotion: 'IFRA Cat. 5A (Body Lotion Leave-on)',
  hair_perfume: 'IFRA Cat. 7B (Leave-on Hair Mist)',
  botanical_mist: 'IFRA Cat. 4 (Fine Fragrance / Hydro-Mist)',
};

export function evaluateIso22716Batch(params: {
  category: CosmeticCategory;
  targetSkin: SkinProfile;
  result: CosmeticCalculationResult;
  checklistStates: Record<string, AuditItemState>;
}): BatchIsoEvaluation {
  const { category, targetSkin, result, checklistStates } = params;

  const isAnhydrousOrHighProof =
    category === 'makhmariya_balm' ||
    (result.waterPercent <= 1 && result.oilPercent >= 70);

  const microbialCategory: BatchIsoEvaluation['microbialCategory'] = isAnhydrousOrHighProof
    ? 'anhydrous_low_risk'
    : 'category_2_general';

  // Compute weighted ISO 16128 Natural Origin Index (%)
  let weightedNatural = 0;
  for (const row of result.rows) {
    const originPct = NATURAL_ORIGIN_BY_INGREDIENT[row.ingredient.id] ?? 50;
    weightedNatural += (row.percent * originPct) / 100;
  }
  const naturalOriginIndexPct =
    result.totalPercent > 0
      ? Number(((weightedNatural / result.totalPercent) * 100).toFixed(1))
      : 0;

  const checks: BatchIsoEvaluation['checks'] = [];

  // 1. Microbial & Preservation Standard (ISO 17516 / ISO 11930 / ISO 29621)
  if (microbialCategory === 'anhydrous_low_risk') {
    checks.push({
      id: 'iso_microbial',
      standardCode: 'ISO 29621 · ISO 17516',
      status: 'compliant',
      titleAr: 'إعفاء انخفاض النشاط المائي (Aw < 0.75)',
      titleEn: 'Low Water-Activity Exemption (Aw < 0.75)',
      detailAr: 'التركيبة اللامائية مطابقة لإرشاد ISO 29621 ويكفي إضافة مضاد أكسدة (فيتامين E) لمنع تزنخ الزيوت.',
      detailEn: 'Anhydrous matrix meets ISO 29621 low-risk criteria; antioxidant protection (Tocopherol) is sufficient.',
    });
  } else if (result.preservativePercent >= 0.7) {
    checks.push({
      id: 'iso_microbial',
      standardCode: 'ISO 11930 · ISO 17516',
      status: 'compliant',
      titleAr: 'منظومة الحفظ مؤهلة لاختبار تحدي ISO 11930',
      titleEn: 'Preservative Matrix Ready for ISO 11930 PET',
      detailAr: `نسبة المادة الحافظة (${result.preservativePercent.toFixed(1)}%) ضمن النطاق القياسي؛ يُلزم اجتياز اختبار 28 يوماً لضمان < 1000 CFU/g.`,
      detailEn: `Preservative level (${result.preservativePercent.toFixed(1)}%) supports 28-day ISO 11930 PET challenge (< 1000 CFU/g).`,
    });
  } else {
    checks.push({
      id: 'iso_microbial',
      standardCode: 'ISO 11930 · ISO 17516',
      status: 'non_compliant',
      titleAr: 'خطر فشل الفحص الميكروبيولوجي ISO 17516',
      titleEn: 'High Risk of ISO 17516 Microbiological Failure',
      detailAr: `الطور المائي ${result.waterPercent.toFixed(1)}% ونسبة المادة الحافظة ${result.preservativePercent.toFixed(1)}% غير كافية لاجتياز اختبار التحدي الميكروبي.`,
      detailEn: `With ${result.waterPercent.toFixed(1)}% aqueous phase and ${result.preservativePercent.toFixed(1)}% preservative, batch fails ISO 11930.`,
    });
  }

  // 2. IFRA 51st & EU Allergen Disclosure
  const overIfra = result.fragrancePercent > result.dermalMaxFragrance;
  const sensitiveCaution = targetSkin === 'sensitive' && result.fragrancePercent > 1.0;
  checks.push({
    id: 'iso_ifra',
    standardCode: 'IFRA 51st · EU 1223/2009',
    status: overIfra ? 'non_compliant' : sensitiveCaution ? 'attention' : 'compliant',
    titleAr: overIfra
      ? 'تجاوز سقف الأمان الجلدي المسموح للعطر'
      : sensitiveCaution
      ? 'إلزام الإفصاح عن مسببات الحساسية للبشرة الحساسة'
      : 'مطابقة سقف التحميل العطري للفئة الجلدية',
    titleEn: overIfra
      ? 'Exceeds Dermal Fragrance Category Ceiling'
      : sensitiveCaution
      ? 'Allergen Disclosure Required for Sensitive Skin Profile'
      : 'Compliant Dermal Fragrance Load',
    detailAr: `نسبة العطر ${result.fragrancePercent.toFixed(1)}% (الحد الموصى به ≤ ${result.dermalMaxFragrance}%) تحت تصنيف ${IFRA_CATEGORY_MAP[category]}. يجب إدراج أي مسبب حساسية > 0.001% على ملصق العبوة.`,
    detailEn: `Fragrance load is ${result.fragrancePercent.toFixed(1)}% (cap ≤ ${result.dermalMaxFragrance}%) under ${IFRA_CATEGORY_MAP[category]}. Disclose allergens > 0.001% on INCI label.`,
  });

  // 3. Physical Stability & pH Window (ISO/TR 18811)
  const phBad = result.estimatedPhMax > 7.2 || result.estimatedPhMin < 4.0;
  checks.push({
    id: 'iso_stability',
    standardCode: 'ISO/TR 18811 · §9.3',
    status: !result.isBalanced || phBad ? 'attention' : 'compliant',
    titleAr: !result.isBalanced
      ? 'الصيغة الوزنية تحتاج موازنة 100% قبل إصدار سجل التشغيلة'
      : phBad
      ? 'انحراف نطاق pH خارج هامش الأمان الجلدي (4.2–6.8)'
      : 'جاهزية الصيغة لاختبارات الثبات الحراري (45°C / 4°C)',
    titleEn: !result.isBalanced
      ? 'Formula Mass Sum Must Equal 100% Before BMR Release'
      : phBad
      ? 'pH Window Outside Optimal Dermal Buffer (4.2–6.8)'
      : 'Ready for Accelerated Stability Protocol (45°C / 4°C)',
    detailAr: `الوزن الكلي ${result.totalPercent.toFixed(1)}% ونطاق الحموضة التقديري pH ${result.estimatedPhMin}–${result.estimatedPhMax}. يُنصح بإجراء 3 دورات تجميد/ذوبان وفحص طرد مركزي 3000 RPM.`,
    detailEn: `Total mass is ${result.totalPercent.toFixed(1)}% at est. pH ${result.estimatedPhMin}–${result.estimatedPhMax}. Run 3 freeze-thaw cycles and 3000 RPM centrifuge.`,
  });

  // 4. Checklist Domain Scoring
  const domains: IsoDomainSummary[] = ISO_22716_DOMAINS.map((dom) => {
    const domItems = ISO_22716_CHECKLIST.filter((item) => item.domain === dom.id);
    const passed = domItems.filter((item) => checklistStates[item.id] === 'passed').length;
    const total = domItems.length;
    return {
      id: dom.id,
      clauseRange: dom.clauseRange,
      titleAr: dom.titleAr,
      titleEn: dom.titleEn,
      passed,
      total,
      percent: total > 0 ? Math.round((passed / total) * 100) : 0,
    };
  });

  const passedCount = ISO_22716_CHECKLIST.filter((i) => checklistStates[i.id] === 'passed').length;
  const actionCount = ISO_22716_CHECKLIST.filter((i) => checklistStates[i.id] === 'action_needed').length;
  const totalCount = ISO_22716_CHECKLIST.length;
  const pendingCount = totalCount - passedCount - actionCount;
  const criticalBlockers = ISO_22716_CHECKLIST.filter(
    (i) => i.severity === 'critical' && checklistStates[i.id] !== 'passed',
  ).length;

  return {
    microbialCategory,
    ifraCategory: IFRA_CATEGORY_MAP[category],
    naturalOriginIndexPct,
    checks,
    auditSummary: {
      passedCount,
      pendingCount,
      actionCount,
      totalCount,
      readinessPct: Math.round((passedCount / totalCount) * 100),
      criticalBlockers,
      domains,
    },
  };
}

export function buildIso22716AuditDossierText(params: {
  formulaTitle: string;
  batchLot: string;
  qaReviewer: string;
  paoMonths: number;
  result: CosmeticCalculationResult;
  evaluation: BatchIsoEvaluation;
  lang: 'ar' | 'en';
}): string {
  const { formulaTitle, batchLot, qaReviewer, paoMonths, result, evaluation, lang } = params;
  const ar = lang === 'ar';
  const lines: string[] = [
    ar
      ? `=== سجل تصنيع ومطابقة الجودة العالمية ISO 22716:2007 ===`
      : `=== ISO 22716:2007 COSMETICS GMP BATCH RELEASE & QUALITY DOSSIER ===`,
    ar ? `اسم المستحضر: ${formulaTitle}` : `Product Title: ${formulaTitle}`,
    ar ? `رقم التشغيلة (Lot): ${batchLot || 'SHAM-B01'}` : `Batch Lot Code: ${batchLot || 'SHAM-B01'}`,
    ar ? `مسؤول الجودة / المراجع: ${qaReviewer || 'QA Lead'}` : `QA Reviewer: ${qaReviewer || 'QA Lead'}`,
    ar ? `تاريخ الإصدار: ${new Date().toISOString().split('T')[0]} | الصلاحية بعد الفتح (PAO): ${paoMonths}M` : `Release Date: ${new Date().toISOString().split('T')[0]} | PAO: ${paoMonths}M`,
    `------------------------------------------------------`,
    ar
      ? `تصنيف IFRA: ${evaluation.ifraCategory}`
      : `IFRA Classification: ${evaluation.ifraCategory}`,
    ar
      ? `مؤشر الأصل الطبيعي ISO 16128: ${evaluation.naturalOriginIndexPct}%`
      : `ISO 16128 Natural Origin Index: ${evaluation.naturalOriginIndexPct}%`,
    ar
      ? `الحالة الميكروبيولوجية: ${evaluation.microbialCategory === 'anhydrous_low_risk' ? 'ISO 29621 (خطر منخفض — لامائي)' : 'ISO 17516 الفئة 2 (≤ 1000 CFU/g) + اختبار ISO 11930'}`
      : `Microbiology: ${evaluation.microbialCategory === 'anhydrous_low_risk' ? 'ISO 29621 (Low-Risk Anhydrous)' : 'ISO 17516 Cat. 2 (≤ 1000 CFU/g) + ISO 11930 PET'}`,
    ar
      ? `وزن الدفعة: ${result.totalBatchGrams.toFixed(1)} g | مجموع التركيز: ${result.totalPercent.toFixed(1)}% | pH: ${result.estimatedPhMin}–${result.estimatedPhMax}`
      : `Batch Yield: ${result.totalBatchGrams.toFixed(1)} g | Mass Sum: ${result.totalPercent.toFixed(1)}% | Est. pH: ${result.estimatedPhMin}–${result.estimatedPhMax}`,
    `INCI: ${result.inciListDescending.join(', ') || '—'}`,
    `------------------------------------------------------`,
    ar
      ? `نسبة جاهزية تدقيق ISO 22716: ${evaluation.auditSummary.readinessPct}% (${evaluation.auditSummary.passedCount}/${evaluation.auditSummary.totalCount}) | بنود حرجة متبقية: ${evaluation.auditSummary.criticalBlockers}`
      : `ISO 22716 Audit Readiness: ${evaluation.auditSummary.readinessPct}% (${evaluation.auditSummary.passedCount}/${evaluation.auditSummary.totalCount}) | Open Critical Clauses: ${evaluation.auditSummary.criticalBlockers}`,
    ...evaluation.checks.map(
      (c) => `- [${c.standardCode}] ${ar ? c.titleAr : c.titleEn}: ${ar ? c.detailAr : c.detailEn}`,
    ),
  ];
  return lines.join('\n');
}
