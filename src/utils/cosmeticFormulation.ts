/**
 * Pure Cosmetics & Skincare Formulation Engine for Sham Atelier («قسم التجميل»).
 * Zero browser/server dependencies so both React UI and automated tests run identical chemistry math.
 */

export type CosmeticCategory =
  | 'facial_serum'
  | 'hydrating_cream'
  | 'makhmariya_balm'
  | 'body_lotion'
  | 'hair_perfume'
  | 'botanical_mist';

export type SkinProfile = 'all' | 'dry' | 'oily' | 'sensitive' | 'combination' | 'hair';

export type CosmeticPhase = 'A' | 'B' | 'C';

export type IngredientSolubility = 'water' | 'oil' | 'emulsifier' | 'cooldown';

export interface CosmeticIngredient {
  id: string;
  nameAr: string;
  nameEn: string;
  inci: string;
  phase: CosmeticPhase;
  solubility: IngredientSolubility;
  roleAr: string;
  roleEn: string;
  recommendedMin: number;
  recommendedMax: number;
  defaultPct: number;
  optimalPhMin: number;
  optimalPhMax: number;
  skinSuitability: SkinProfile[];
  costPer100gSar: number;
}

export interface CosmeticFormulaLine {
  ingredientId: string;
  percent: number;
}

export interface CosmeticPreset {
  id: string;
  category: CosmeticCategory;
  nameAr: string;
  nameEn: string;
  subtitleAr: string;
  subtitleEn: string;
  targetSkin: SkinProfile;
  unitWeightG: number;
  targetPhMin: number;
  targetPhMax: number;
  mixingTempC: number;
  coolDownTempC: number;
  fragranceNoteAr: string;
  fragranceNoteEn: string;
  protocolAr: string[];
  protocolEn: string[];
  lines: CosmeticFormulaLine[];
}

export interface CosmeticBatchInput {
  category: CosmeticCategory;
  targetSkin: SkinProfile;
  unitWeightG: number;
  unitCount: number;
  lines: CosmeticFormulaLine[];
}

export interface ComputedIngredientRow {
  ingredient: CosmeticIngredient;
  percent: number;
  gramsPerUnit: number;
  gramsTotalBatch: number;
  costTotalSar: number;
}

export interface CosmeticDiagnostic {
  id: string;
  level: 'pass' | 'caution' | 'alert';
  titleAr: string;
  titleEn: string;
  detailAr: string;
  detailEn: string;
}

export interface CosmeticCalculationResult {
  totalPercent: number;
  percentDelta: number;
  isBalanced: boolean;
  phaseAPercent: number;
  phaseBPercent: number;
  phaseCPercent: number;
  waterPercent: number;
  oilPercent: number;
  emulsifierPercent: number;
  preservativePercent: number;
  fragrancePercent: number;
  activePercent: number;
  emulsifierToOilRatio: number;
  solubilizerToFragranceRatio: number;
  estimatedPhMin: number;
  estimatedPhMax: number;
  unitWeightG: number;
  totalBatchGrams: number;
  fragranceDropsPerUnit: number;
  unitCostSar: number;
  totalCostSar: number;
  suggestedRetailSar: number;
  rows: ComputedIngredientRow[];
  inciListDescending: string[];
  dermalMaxFragrance: number;
  diagnostics: CosmeticDiagnostic[];
  stabilityScore: number;
}

export const COSMETIC_CATEGORIES: Array<{
  id: CosmeticCategory;
  nameAr: string;
  nameEn: string;
  dermalMaxPct: number;
  isAnhydrous: boolean;
  isEmulsion: boolean;
  isMist: boolean;
  defaultUnitG: number;
}> = [
  {
    id: 'facial_serum',
    nameAr: 'سيروم الوجه النشط',
    nameEn: 'Active Facial Serum',
    dermalMaxPct: 0.8,
    isAnhydrous: false,
    isEmulsion: false,
    isMist: false,
    defaultUnitG: 30,
  },
  {
    id: 'hydrating_cream',
    nameAr: 'كريم مرطب مستحلب (O/W)',
    nameEn: 'Hydrating Cream Emulsion',
    dermalMaxPct: 1.2,
    isAnhydrous: false,
    isEmulsion: true,
    isMist: false,
    defaultUnitG: 50,
  },
  {
    id: 'makhmariya_balm',
    nameAr: 'مخمرية ملكية وبلسم عطري',
    nameEn: 'Royal Makhmariya Balm',
    dermalMaxPct: 12.0,
    isAnhydrous: true,
    isEmulsion: false,
    isMist: false,
    defaultUnitG: 20,
  },
  {
    id: 'body_lotion',
    nameAr: 'لوشن جسم حريري معطر',
    nameEn: 'Silky Scented Body Lotion',
    dermalMaxPct: 3.0,
    isAnhydrous: false,
    isEmulsion: true,
    isMist: false,
    defaultUnitG: 150,
  },
  {
    id: 'hair_perfume',
    nameAr: 'عطر وسيروم حريري للشعر',
    nameEn: 'Argan Silk Hair Perfume',
    dermalMaxPct: 4.5,
    isAnhydrous: true,
    isEmulsion: false,
    isMist: false,
    defaultUnitG: 50,
  },
  {
    id: 'botanical_mist',
    nameAr: 'رذاذ نباتي مرطب للوجه والجسم',
    nameEn: 'Botanical Hydrating Mist',
    dermalMaxPct: 3.0,
    isAnhydrous: false,
    isEmulsion: false,
    isMist: true,
    defaultUnitG: 100,
  },
];

export const COSMETIC_INGREDIENTS: CosmeticIngredient[] = [
  // Phase A: Aqueous & Humectants
  {
    id: 'distilled_water',
    nameAr: 'ماء مقطر منزوع الأيونات',
    nameEn: 'Deionized Distilled Water',
    inci: 'Aqua',
    phase: 'A',
    solubility: 'water',
    roleAr: 'مذيب مائي نقي أساسي لتكوين الطور المائي',
    roleEn: 'Ultra-pure aqueous carrier forming the continuous phase',
    recommendedMin: 0,
    recommendedMax: 92,
    defaultPct: 60,
    optimalPhMin: 5.0,
    optimalPhMax: 7.0,
    skinSuitability: ['all', 'dry', 'oily', 'sensitive', 'combination', 'hair'],
    costPer100gSar: 0.4,
  },
  {
    id: 'damask_hydrosol',
    nameAr: 'هيدروسول الورد الدمشقي المقطر',
    nameEn: 'Damask Rose Hydrosol',
    inci: 'Rosa Damascena Flower Water',
    phase: 'A',
    solubility: 'water',
    roleAr: 'تونر نباتي مهدئ يمنح البشرة إشراقة ونعومة فائقة',
    roleEn: 'Soothing botanical floral water imparting radiance and calm',
    recommendedMin: 5,
    recommendedMax: 85,
    defaultPct: 20,
    optimalPhMin: 4.5,
    optimalPhMax: 5.8,
    skinSuitability: ['all', 'dry', 'sensitive', 'combination'],
    costPer100gSar: 6.5,
  },
  {
    id: 'glycerin',
    nameAr: 'جلسرين نباتي نقي USP',
    nameEn: 'Vegetable Glycerin USP',
    inci: 'Glycerin',
    phase: 'A',
    solubility: 'water',
    roleAr: 'مرطب جاذب للرطوبة يحفظ الماء داخل طبقات الجلد',
    roleEn: 'Bio-humectant attracting and locking moisture into the epidermis',
    recommendedMin: 1,
    recommendedMax: 6,
    defaultPct: 3.5,
    optimalPhMin: 4.0,
    optimalPhMax: 7.5,
    skinSuitability: ['all', 'dry', 'sensitive', 'combination', 'hair'],
    costPer100gSar: 2.2,
  },
  {
    id: 'hyaluronic_acid',
    nameAr: 'حمض الهيالورونيك منخفض الوزن (1% محلول)',
    nameEn: 'Low-MW Hyaluronic Acid (1% Sol.)',
    inci: 'Sodium Hyaluronate',
    phase: 'A',
    solubility: 'water',
    roleAr: 'يرطب البشرة بعمق ويمنح امتلاءً حريرياً فورياً',
    roleEn: 'Multi-depth hydration polymer plumping fine dehydration lines',
    recommendedMin: 1,
    recommendedMax: 15,
    defaultPct: 8,
    optimalPhMin: 5.0,
    optimalPhMax: 6.5,
    skinSuitability: ['all', 'dry', 'oily', 'sensitive', 'combination'],
    costPer100gSar: 14.0,
  },
  {
    id: 'niacinamide',
    nameAr: 'نياسيناميد فيتامين B3 النقي',
    nameEn: 'Niacinamide (Vitamin B3 PC)',
    inci: 'Niacinamide',
    phase: 'A',
    solubility: 'water',
    roleAr: 'يوحد لون البشرة ويقوي الحاجز الدهني وينظم المسام',
    roleEn: 'Reinforces ceramide barrier, refines pores, and evens skin tone',
    recommendedMin: 2,
    recommendedMax: 5,
    defaultPct: 4,
    optimalPhMin: 5.2,
    optimalPhMax: 6.5,
    skinSuitability: ['all', 'oily', 'combination', 'sensitive'],
    costPer100gSar: 16.5,
  },
  {
    id: 'panthenol_b5',
    nameAr: 'بانثينول B5 المرطب المهدئ',
    nameEn: 'D-Panthenol (Pro-Vitamin B5)',
    inci: 'Panthenol',
    phase: 'A',
    solubility: 'water',
    roleAr: 'يهدئ التحسس ويدعم تجدد البشرة ولمعان الشعر',
    roleEn: 'Calms irritation, supports barrier recovery, and boosts hair sheen',
    recommendedMin: 0.5,
    recommendedMax: 3,
    defaultPct: 1.5,
    optimalPhMin: 4.5,
    optimalPhMax: 6.5,
    skinSuitability: ['all', 'dry', 'sensitive', 'hair'],
    costPer100gSar: 12.0,
  },
  {
    id: 'aloe_vera_juice',
    nameAr: 'عصير الألوفيرا العضوي النقي',
    nameEn: 'Organic Aloe Barbadensis Leaf Juice',
    inci: 'Aloe Barbadensis Leaf Juice',
    phase: 'A',
    solubility: 'water',
    roleAr: 'جل نباتي مبرد ومهدئ غني بالسكريات المتعددة لتخفيف الاحمرار',
    roleEn: 'Polysaccharide-rich botanical hydrator calming redness and heat',
    recommendedMin: 2,
    recommendedMax: 45,
    defaultPct: 12,
    optimalPhMin: 4.2,
    optimalPhMax: 5.8,
    skinSuitability: ['all', 'sensitive', 'oily', 'combination', 'hair'],
    costPer100gSar: 4.8,
  },
  {
    id: 'alpha_arbutin',
    nameAr: 'ألفا أربوتين النقي للتفتيح المخبري',
    nameEn: 'Pure Alpha-Arbutin (Brightening Active)',
    inci: 'Alpha-Arbutin',
    phase: 'A',
    solubility: 'water',
    roleAr: 'يثبط التصبغات والبقع الداكنة بأمان ضمن نطاق pH متعادل (5.0–6.5)',
    roleEn: 'Clinical tyrosinase inhibitor brightening hyperpigmentation gently at pH 5.0–6.5',
    recommendedMin: 0.5,
    recommendedMax: 2.0,
    defaultPct: 1.5,
    optimalPhMin: 5.0,
    optimalPhMax: 6.5,
    skinSuitability: ['all', 'combination', 'oily', 'dry'],
    costPer100gSar: 68.0,
  },
  {
    id: 'colloidal_oat',
    nameAr: 'مستخلص الشوفان الغروي وبيتا جلوكان',
    nameEn: 'Colloidal Oat Beta-Glucan Extract',
    inci: 'Avena Sativa Kernel Flour',
    phase: 'A',
    solubility: 'water',
    roleAr: 'يرمم الحاجز الجلدي المتهيج ويخفف الجفاف والحكة فوراً',
    roleEn: 'Calms compromised barriers and relieves dryness via active beta-glucans',
    recommendedMin: 0.5,
    recommendedMax: 3.0,
    defaultPct: 1.5,
    optimalPhMin: 4.5,
    optimalPhMax: 6.5,
    skinSuitability: ['all', 'sensitive', 'dry'],
    costPer100gSar: 19.0,
  },
  {
    id: 'xanthan_gum',
    nameAr: 'صمغ الزانثان الشفاف (معدّل قوام)',
    nameEn: 'Clear-Grade Xanthan Gum',
    inci: 'Xanthan Gum',
    phase: 'A',
    solubility: 'water',
    roleAr: 'يرفع اللزوجة ويثبت الطور المائي في السيروم والمستحلبات لمنع الانفصال',
    roleEn: 'Bio-fermented rheology modifier stabilizing emulsions and clear serum viscosity',
    recommendedMin: 0.1,
    recommendedMax: 0.8,
    defaultPct: 0.3,
    optimalPhMin: 3.5,
    optimalPhMax: 8.5,
    skinSuitability: ['all', 'dry', 'oily', 'sensitive', 'combination', 'hair'],
    costPer100gSar: 11.0,
  },

  // Phase B: Oils, Butters & Emulsifiers
  {
    id: 'squalane',
    nameAr: 'سكوالين نباتي مستخلص من الزيتون',
    nameEn: 'Olive-Derived Plant Squalane',
    inci: 'Squalane',
    phase: 'B',
    solubility: 'oil',
    roleAr: 'مطري خفيف غير دهني يطابق زهم البشرة الطبيعي',
    roleEn: 'Weightless biomimetic emollient absorbing cleanly without residue',
    recommendedMin: 2,
    recommendedMax: 45,
    defaultPct: 8,
    optimalPhMin: 4.5,
    optimalPhMax: 7.0,
    skinSuitability: ['all', 'dry', 'oily', 'sensitive', 'combination', 'hair'],
    costPer100gSar: 24.0,
  },
  {
    id: 'argan_oil',
    nameAr: 'زيت الأرغان المغربي البكر',
    nameEn: 'Cold-Pressed Moroccan Argan Oil',
    inci: 'Argania Spinosa Kernel Oil',
    phase: 'B',
    solubility: 'oil',
    roleAr: 'غني بالأحماض الدهنية وفيتامين E لتغذية الشعر والبشرة',
    roleEn: 'Rich in oleic/linoleic lipids nourishing dry skin and silk hair ends',
    recommendedMin: 1,
    recommendedMax: 35,
    defaultPct: 6,
    optimalPhMin: 4.5,
    optimalPhMax: 7.0,
    skinSuitability: ['dry', 'hair', 'combination'],
    costPer100gSar: 18.0,
  },
  {
    id: 'jojoba_oil',
    nameAr: 'زيت الجوجوبا الذهبي البكر',
    nameEn: 'Golden Jojoba Ester Oil',
    inci: 'Simmondsia Chinensis Seed Oil',
    phase: 'B',
    solubility: 'oil',
    roleAr: 'إستر شمعي ثابت لا يتأكسد سريعاً، مثالي للخلطات العطرية والوجه',
    roleEn: 'Oxidation-resistant liquid wax ester ideal for facial and balm carriers',
    recommendedMin: 2,
    recommendedMax: 55,
    defaultPct: 12,
    optimalPhMin: 4.5,
    optimalPhMax: 7.0,
    skinSuitability: ['all', 'oily', 'combination', 'sensitive', 'hair'],
    costPer100gSar: 19.5,
  },
  {
    id: 'shea_butter',
    nameAr: 'زبدة الشيا المكررة المخملية',
    nameEn: 'Refined Shea Butter',
    inci: 'Butyrospermum Parkii Butter',
    phase: 'B',
    solubility: 'oil',
    roleAr: 'قوام غني للمخمريات وكريمات الترطيب العميق',
    roleEn: 'Velvety lipid butter providing cushioned slip for creams and balms',
    recommendedMin: 3,
    recommendedMax: 65,
    defaultPct: 14,
    optimalPhMin: 4.5,
    optimalPhMax: 7.0,
    skinSuitability: ['dry', 'sensitive'],
    costPer100gSar: 8.5,
  },
  {
    id: 'rosehip_oil',
    nameAr: 'زيت ثمر الورد التشيلي البكر',
    nameEn: 'Organic Rosehip Seed Oil',
    inci: 'Rosa Canina Seed Oil',
    phase: 'B',
    solubility: 'oil',
    roleAr: 'غني بفيتامين A الطبيعي ومضادات الأكسدة لتجديد النضارة',
    roleEn: 'Pro-vitamin A botanical oil promoting luminosity and evening tone',
    recommendedMin: 1,
    recommendedMax: 12,
    defaultPct: 4,
    optimalPhMin: 4.5,
    optimalPhMax: 7.0,
    skinSuitability: ['dry', 'combination'],
    costPer100gSar: 22.0,
  },
  {
    id: 'beeswax_white',
    nameAr: 'شمع العسل الأبيض المصفى',
    nameEn: 'Refined White Beeswax',
    inci: 'Cera Alba',
    phase: 'B',
    solubility: 'oil',
    roleAr: 'مثبت قوام صلب للمخمرية والبلسم العطري دون التسبب بانسداد',
    roleEn: 'Natural structural wax giving solid balm firmness and slow scent release',
    recommendedMin: 4,
    recommendedMax: 22,
    defaultPct: 14,
    optimalPhMin: 5.0,
    optimalPhMax: 7.0,
    skinSuitability: ['all', 'dry', 'hair'],
    costPer100gSar: 9.0,
  },
  {
    id: 'olivem_1000',
    nameAr: 'مستحلب أوليفم 1000 المشتق من الزيتون',
    nameEn: 'Olivem 1000 (Olive Emulsifier)',
    inci: 'Cetearyl Olivate, Sorbitan Olivate',
    phase: 'B',
    solubility: 'emulsifier',
    roleAr: 'مستحلب طبيعي خالي من PEG يبني بلورات سائلة تشبه طبقات الجلد',
    roleEn: 'PEG-free biomimetic O/W emulsifier building liquid-crystal skin feel',
    recommendedMin: 2.5,
    recommendedMax: 7,
    defaultPct: 5,
    optimalPhMin: 4.0,
    optimalPhMax: 8.0,
    skinSuitability: ['all', 'dry', 'sensitive', 'combination'],
    costPer100gSar: 21.0,
  },
  {
    id: 'polysorbate_20',
    nameAr: 'بوليسوربات 20 (مذيب زيوت عطرية في الماء)',
    nameEn: 'Polysorbate 20 Solubilizer',
    inci: 'Polysorbate 20',
    phase: 'B',
    solubility: 'emulsifier',
    roleAr: 'يدمج الزيوت العطرية داخل الرذاذ والتونر المائي بصفاء كريستالي',
    roleEn: 'Solubilizes essential and fragrance oils seamlessly into crystal-clear mists',
    recommendedMin: 1,
    recommendedMax: 8,
    defaultPct: 3,
    optimalPhMin: 4.5,
    optimalPhMax: 7.5,
    skinSuitability: ['all', 'oily', 'hair'],
    costPer100gSar: 6.0,
  },
  {
    id: 'caprylic_mct',
    nameAr: 'ثلاثي جليسريد الكابريليك/كابريك (زيت خفيف)',
    nameEn: 'Caprylic/Capric Triglyceride (Fractionated)',
    inci: 'Caprylic/Capric Triglyceride',
    phase: 'B',
    solubility: 'oil',
    roleAr: 'مطري سريع الامتصاص خالٍ من الملمس الدهني ومثالي للزيوت الجافة واللوشن',
    roleEn: 'Featherlight non-comedogenic ester delivering dry-touch glide and high stability',
    recommendedMin: 2,
    recommendedMax: 40,
    defaultPct: 6,
    optimalPhMin: 4.0,
    optimalPhMax: 8.0,
    skinSuitability: ['all', 'oily', 'combination', 'sensitive', 'hair'],
    costPer100gSar: 7.5,
  },
  {
    id: 'cetyl_alcohol',
    nameAr: 'كحول سيتيل النباتي (مثبت ومسمّك مستحلب)',
    nameEn: 'Plant-Derived Cetyl Alcohol (Co-Emulsifier)',
    inci: 'Cetyl Alcohol',
    phase: 'B',
    solubility: 'emulsifier',
    roleAr: 'كحول دهني مطري يعزز قوام الكريم ويمنح نعومة مخملية دون تزييت',
    roleEn: 'Fatty alcohol viscosity builder enhancing O/W emulsion structure and velvety drag',
    recommendedMin: 1.0,
    recommendedMax: 4.5,
    defaultPct: 2.0,
    optimalPhMin: 4.0,
    optimalPhMax: 8.0,
    skinSuitability: ['all', 'dry', 'combination', 'hair'],
    costPer100gSar: 6.5,
  },

  // Phase C: Cool-down (< 40°C), Actives, Preservative & Fragrance
  {
    id: 'vitamin_e',
    nameAr: 'فيتامين E توكوفيرول مضاد الأكسدة',
    nameEn: 'Vitamin E (D-Alpha Tocopherol)',
    inci: 'Tocopherol',
    phase: 'C',
    solubility: 'cooldown',
    roleAr: 'يحمي الزيوت والزبدة من التزنخ والأكسدة ويغذي الجلد',
    roleEn: 'Protects lipid phases against oxidation and fortifies skin recovery',
    recommendedMin: 0.2,
    recommendedMax: 1.5,
    defaultPct: 0.5,
    optimalPhMin: 4.0,
    optimalPhMax: 7.5,
    skinSuitability: ['all', 'dry', 'sensitive', 'hair'],
    costPer100gSar: 28.0,
  },
  {
    id: 'silk_amino',
    nameAr: 'أحماض الحرير الأمينية المائية',
    nameEn: 'Hydrolyzed Silk Amino Acids',
    inci: 'Silk Amino Acids',
    phase: 'C',
    solubility: 'cooldown',
    roleAr: 'تغلف ألياف الشعر والبشرة بلمعة مخملية تحبس الرطوبة',
    roleEn: 'Low-MW silk peptides binding moisture to hair cuticles and skin',
    recommendedMin: 0.5,
    recommendedMax: 3,
    defaultPct: 1.5,
    optimalPhMin: 4.5,
    optimalPhMax: 6.5,
    skinSuitability: ['all', 'hair', 'dry'],
    costPer100gSar: 26.0,
  },
  {
    id: 'preservative_geogard',
    nameAr: 'مادة حافظة واسعة الطيف (Phenoxyethanol / Euxyl)',
    nameEn: 'Broad-Spectrum Cosmetic Preservative',
    inci: 'Phenoxyethanol, Ethylhexylglycerin',
    phase: 'C',
    solubility: 'cooldown',
    roleAr: 'تحمي المستحلبات والمنتجات المائية من البكتيريا والفطريات لمدة 12 شهراً',
    roleEn: 'Paraben-free broad-spectrum protection safeguarding aqueous batches',
    recommendedMin: 0.5,
    recommendedMax: 1.2,
    defaultPct: 1.0,
    optimalPhMin: 3.5,
    optimalPhMax: 8.0,
    skinSuitability: ['all', 'dry', 'oily', 'sensitive', 'combination', 'hair'],
    costPer100gSar: 15.0,
  },
  {
    id: 'fragrance_blend',
    nameAr: 'الزيت العطري التجميلي المعتمد (IFRA)',
    nameEn: 'Skin-Safe Cosmetic Fragrance Blend',
    inci: 'Parfum (Cosmetic Grade)',
    phase: 'C',
    solubility: 'cooldown',
    roleAr: 'يمنح المنتج الهوية العطرية الفاخرة ضمن حدود الأمان الجلدية',
    roleEn: 'Confers signature Sham scent harmony within dermal leave-on bounds',
    recommendedMin: 0.2,
    recommendedMax: 15,
    defaultPct: 1.0,
    optimalPhMin: 4.0,
    optimalPhMax: 7.5,
    skinSuitability: ['all', 'dry', 'oily', 'combination', 'hair'],
    costPer100gSar: 65.0,
  },
  {
    id: 'ceramide_complex',
    nameAr: 'مركب السيراميد الحيوي (NP / AP / EOP)',
    nameEn: 'Biomimetic Ceramide Barrier Complex',
    inci: 'Ceramide NP, Ceramide AP, Phytosphingosine',
    phase: 'C',
    solubility: 'cooldown',
    roleAr: 'يعيد بناء الحاجز الدهني للبشرة ويقلل فقدان الماء عبر البشرة (TEWL)',
    roleEn: 'Multi-lamellar lipid matrix repairing skin barrier integrity and locking moisture',
    recommendedMin: 1.0,
    recommendedMax: 5.0,
    defaultPct: 2.5,
    optimalPhMin: 4.8,
    optimalPhMax: 6.8,
    skinSuitability: ['all', 'dry', 'sensitive', 'combination'],
    costPer100gSar: 54.0,
  },
  {
    id: 'vitamin_c_sap',
    nameAr: 'فيتامين C المستقر (فوسفات أسكوربيل الصوديوم)',
    nameEn: 'Stable Vitamin C (Sodium Ascorbyl Phosphate)',
    inci: 'Sodium Ascorbyl Phosphate',
    phase: 'C',
    solubility: 'cooldown',
    roleAr: 'مشتق فيتامين C المقاوم للأكسدة لتعزيز الكولاجين وتصفية البشرة',
    roleEn: 'Oxidation-resistant Vitamin C derivative boosting radiance at pH 6.0–6.8',
    recommendedMin: 1.0,
    recommendedMax: 5.0,
    defaultPct: 3.0,
    optimalPhMin: 5.8,
    optimalPhMax: 6.8,
    skinSuitability: ['all', 'oily', 'combination', 'dry'],
    costPer100gSar: 42.0,
  },
  {
    id: 'salicylic_bha',
    nameAr: 'حمض الساليسيليك المذاب BHA (للبشرة الدهنية)',
    nameEn: 'Solubilized Salicylic Acid BHA (2% Grade)',
    inci: 'Salicylic Acid',
    phase: 'C',
    solubility: 'cooldown',
    roleAr: 'يقشر المسام بعمق ويقلل الرؤوس السوداء وإفراز الدهون الزائدة',
    roleEn: 'Oil-soluble beta-hydroxy exfoliant decongesting pores cleanly at pH 3.8–4.5',
    recommendedMin: 0.5,
    recommendedMax: 2.0,
    defaultPct: 1.5,
    optimalPhMin: 3.8,
    optimalPhMax: 4.8,
    skinSuitability: ['oily', 'combination'],
    costPer100gSar: 24.0,
  },
  {
    id: 'citric_acid_sol',
    nameAr: 'محلول حمض الستريك 50% (موازن الحموضة pH)',
    nameEn: 'Citric Acid 50% Solution (pH Buffer)',
    inci: 'Citric Acid',
    phase: 'C',
    solubility: 'cooldown',
    roleAr: 'يُضاف بالقطرة في نهاية التحضير لضبط درجة الحموضة عند النطاق الحيوي للبشرة (5.0–5.5)',
    roleEn: 'Dropwise lab acidifier calibrating final formulation pH to skin-acid mantle (5.0–5.5)',
    recommendedMin: 0.05,
    recommendedMax: 0.6,
    defaultPct: 0.2,
    optimalPhMin: 3.5,
    optimalPhMax: 5.5,
    skinSuitability: ['all', 'dry', 'oily', 'sensitive', 'combination', 'hair'],
    costPer100gSar: 3.0,
  },
];

export const COSMETIC_INGREDIENT_MAP: Record<string, CosmeticIngredient> = Object.fromEntries(
  COSMETIC_INGREDIENTS.map((item) => [item.id, item]),
);

export const COSMETIC_PRESETS: CosmeticPreset[] = [
  {
    id: 'damask_rose_serum',
    category: 'facial_serum',
    nameAr: 'سيروم الإشراق بالورد الدمشقي والنياسيناميد',
    nameEn: 'Damask Rose & Niacinamide Radiance Serum',
    subtitleAr: 'سيروم مائي حريري غني بالهيالورونيك B3 لتوحيد اللون وترطيب العمق',
    subtitleEn: 'Weightless hyaluronic & vitamin B3 serum buffered in pure Damask hydrosol',
    targetSkin: 'combination',
    unitWeightG: 30,
    targetPhMin: 5.3,
    targetPhMax: 5.9,
    mixingTempC: 25,
    coolDownTempC: 25,
    fragranceNoteAr: 'ورد دمشقي خفيف ونيرولي نقي بنسبة 0.4% آمنة للوجه',
    fragranceNoteEn: 'Delicate Damask rose & neroli micro-dose (0.4% facial safe)',
    protocolAr: [
      'عقم الدورق وأدوات التحريك بالكحول 70% وجففها تماماً.',
      'امزج ماء الورد الدمشقي مع الماء المقطر وأذب النياسيناميد والبانثينول بالكامل.',
      'أضف الجلسرين وحمض الهيالورونيك مع التحريك اللطيف لمدة 4 دقائق لتجنب الفقاعات.',
      'امزج الزيت العطري مع البوليسوربات 20 أولاً بنسبة 1:3 قبل إضافته للمحلول المائي لضمان الصفاء.',
      'أضف المادة الحافظة واضبط درجة الحموضة (pH) بين 5.3 و 5.9 ثم عبئ في زجاجة قطارة كهرمانية.',
    ],
    protocolEn: [
      'Sanitize glassware and stir rods with 70% isopropyl alcohol and air dry completely.',
      'Combine deionized water and Damask rose hydrosol, dissolving Niacinamide and D-Panthenol cleanly.',
      'Disperse Glycerin and Low-MW Hyaluronic Acid slowly while stirring 4 minutes to avoid air bubbles.',
      'Pre-solubilize the fragrance blend in Polysorbate 20 (1:3) until crystal clear before adding to Phase A.',
      'Incorporate preservative, calibrate pH to 5.3–5.9, and decant into UV-amber dropper bottles.',
    ],
    lines: [
      { ingredientId: 'distilled_water', percent: 47.4 },
      { ingredientId: 'damask_hydrosol', percent: 30.0 },
      { ingredientId: 'hyaluronic_acid', percent: 10.0 },
      { ingredientId: 'niacinamide', percent: 4.0 },
      { ingredientId: 'glycerin', percent: 3.5 },
      { ingredientId: 'panthenol_b5', percent: 1.5 },
      { ingredientId: 'polysorbate_20', percent: 2.2 },
      { ingredientId: 'preservative_geogard', percent: 1.0 },
      { ingredientId: 'fragrance_blend', percent: 0.4 },
    ],
  },
  {
    id: 'velvet_shea_cream',
    category: 'hydrating_cream',
    nameAr: 'كريم الحرير الملكي بالشيا والسكوالين',
    nameEn: 'Royal Velvet Shea & Squalane Cream',
    subtitleAr: 'مستحلب بلورات سائلة (O/W) بمستحلب الزيتون الطبيعي لتغذية الحاجز الجلدي',
    subtitleEn: 'Olive liquid-crystal O/W emulsion deeply cushioning dry & mature skin',
    targetSkin: 'dry',
    unitWeightG: 50,
    targetPhMin: 5.0,
    targetPhMax: 5.6,
    mixingTempC: 75,
    coolDownTempC: 38,
    fragranceNoteAr: 'خشب الصندل والمسك الأبيض بنسبة 0.8%',
    fragranceNoteEn: 'Creamy Mysore sandalwood & soft white musk at 0.8%',
    protocolAr: [
      'سخن الطور المائي (الماء المقطر + الهيدروسول + الجلسرين) إلى 75° مئوية.',
      'في وعاء مستقل سخن الطور الزيتي (أوليفم 1000 + الشيا + السكوالين + الجوجوبا) إلى 75° مئوية حتى الذوبان الكامل.',
      'صب الطور الزيتي ببطء فوق الطور المائي مع الخلط السريع (Homogenizer) لمدة 3 دقائق.',
      'برد المستحلب تدريجياً في حمام مائي بارد حتى تنخفض الحرارة دون 38° مئوية.',
      'أضف فيتامين E والبانثينول والمادة الحافظة والزيت العطري ثم عاير الـ pH عند 5.2.',
    ],
    protocolEn: [
      'Heat Phase A (water, hydrosol, glycerin) to 75°C in a covered glass beaker.',
      'Separately melt Phase B (Olivem 1000, Shea Butter, Squalane, Jojoba) to an exact 75°C.',
      'Pour Phase B into Phase A under high-shear homogenization for 3 minutes until glossy white.',
      'Cool emulsion steadily under gentle stirring below 38°C to build lamellar cream structure.',
      'Fold in Phase C (Tocopherol, Panthenol, Preservative, Fragrance) and adjust final pH to ~5.2.',
    ],
    lines: [
      { ingredientId: 'distilled_water', percent: 55.2 },
      { ingredientId: 'damask_hydrosol', percent: 15.0 },
      { ingredientId: 'glycerin', percent: 3.5 },
      { ingredientId: 'olivem_1000', percent: 5.5 },
      { ingredientId: 'squalane', percent: 7.5 },
      { ingredientId: 'shea_butter', percent: 6.0 },
      { ingredientId: 'jojoba_oil', percent: 4.0 },
      { ingredientId: 'panthenol_b5', percent: 1.0 },
      { ingredientId: 'vitamin_e', percent: 0.5 },
      { ingredientId: 'preservative_geogard', percent: 1.0 },
      { ingredientId: 'fragrance_blend', percent: 0.8 },
    ],
  },
  {
    id: 'royal_oud_makhmariya',
    category: 'makhmariya_balm',
    nameAr: 'مخمرية العود والعنبر الملكية (لامائية)',
    nameEn: 'Royal Oud & Amber Anhydrous Makhmariya',
    subtitleAr: 'بلسم عطري فاخر خالٍ من الماء والكحول بثبات حريري يدوم 18 ساعة',
    subtitleEn: 'Alcohol-free botanical lipid balm locking precious oud & rose oils onto pulse points',
    targetSkin: 'all',
    unitWeightG: 20,
    targetPhMin: 5.5,
    targetPhMax: 6.5,
    mixingTempC: 65,
    coolDownTempC: 42,
    fragranceNoteAr: 'دهن عود كمبودي + ورد طائفي + عنبر بنسبة 10%',
    fragranceNoteEn: 'Cambodian oud, Taif rose & ambergris accord at 10%',
    protocolAr: [
      'أذب شمع العسل الأبيض مع زيت الجوجوبا والسكوالين في حمام مائي عند 65° مئوية.',
      'أزل الوعاء عن الحرارة وأضف زبدة الشيا المكررة وحرك برفق حتى تذوب بالحرارة المتبقية (لتفادي تحبب الشيا).',
      'عند انخفاض الحرارة إلى 42° مئوية أضف فيتامين E وخلاصة الزيت العطري المركز.',
      'صب المزيج الدافئ في عبوات زجاجية معتمة واتركه يبرد تدريجياً في درجة حرارة الغرفة دون رج.',
    ],
    protocolEn: [
      'Melt refined white beeswax with Jojoba oil and Squalane in a gentle 65°C water bath.',
      'Remove from direct heat and fold in Shea Butter using residual warmth to prevent graininess.',
      'Cool to 42°C, then whisk in Vitamin E antioxidant and the 10% concentrated fragrance accord.',
      'Pour while fluid into tinted apothecary jars and allow undisturbed ambient crystallization.',
    ],
    lines: [
      { ingredientId: 'shea_butter', percent: 38.0 },
      { ingredientId: 'jojoba_oil', percent: 26.0 },
      { ingredientId: 'beeswax_white', percent: 15.0 },
      { ingredientId: 'squalane', percent: 10.2 },
      { ingredientId: 'vitamin_e', percent: 0.8 },
      { ingredientId: 'fragrance_blend', percent: 10.0 },
    ],
  },
  {
    id: 'cashmere_body_lotion',
    category: 'body_lotion',
    nameAr: 'لوشن الجسم بالكشمير والفانيليا والروزهيب',
    nameEn: 'Cashmere Vanilla & Rosehip Body Lotion',
    subtitleAr: 'لوشن حريري سريع الامتصاص يجمع ترطيب البانثينول وفوحان العطر الدافئ',
    subtitleEn: 'Fast-absorbing fluid body milk infused with rosehip lipids & comforting vanilla trail',
    targetSkin: 'normal' as SkinProfile,
    unitWeightG: 150,
    targetPhMin: 5.0,
    targetPhMax: 5.6,
    mixingTempC: 72,
    coolDownTempC: 36,
    fragranceNoteAr: 'فانيليا مدغشقر والكشميران والمسك بنسبة 2.2%',
    fragranceNoteEn: 'Madagascar bourbon vanilla, cashmeran & silk musk at 2.2%',
    protocolAr: [
      'حضّر الطور المائي (71.5% ماء + هيدروسول + جلسرين + هيالورونيك) وسخنه إلى 72° مئوية.',
      'سخن الطور الزيتي (أوليفم 1000 بنسبة 3.8% لقوام لوشن انسيابي + سكوالين + أرغان + روزهيب) إلى 72° مئوية.',
      'ادمج الطورين بالخلاط السريع لمدة دقيقتين ثم برد بلطف حتى 36° مئوية.',
      'أضف فيتامين E وأحماض الحرير والمادة الحافظة والزيت العطري ثم عبئ في عبوات بمضخة.',
    ],
    protocolEn: [
      'Combine and heat Phase A aqueous humectants to 72°C.',
      'Heat fluid-grade Phase B (3.8% Olivem 1000 + Squalane + Argan + Rosehip) to 72°C.',
      'Emulsify at medium shear for 2 minutes, then stir continuously while cooling to 36°C.',
      'Fold in Vitamin E, Silk Amino Acids, Preservative, and 2.2% warm vanilla fragrance blend.',
    ],
    lines: [
      { ingredientId: 'distilled_water', percent: 62.5 },
      { ingredientId: 'damask_hydrosol', percent: 10.0 },
      { ingredientId: 'glycerin', percent: 4.0 },
      { ingredientId: 'hyaluronic_acid', percent: 3.0 },
      { ingredientId: 'olivem_1000', percent: 3.8 },
      { ingredientId: 'squalane', percent: 6.0 },
      { ingredientId: 'argan_oil', percent: 4.0 },
      { ingredientId: 'rosehip_oil', percent: 2.0 },
      { ingredientId: 'silk_amino', percent: 1.0 },
      { ingredientId: 'vitamin_e', percent: 0.5 },
      { ingredientId: 'preservative_geogard', percent: 1.0 },
      { ingredientId: 'fragrance_blend', percent: 2.2 },
    ],
  },
  {
    id: 'argan_hair_perfume',
    category: 'hair_perfume',
    nameAr: 'عطر وسيروم الشعر الملكي بالأرغان والحرير',
    nameEn: 'Argan & Silk Hair Perfume Oil Serum',
    subtitleAr: 'خالي تماماً من الكحول المجفف، يمنح الشعر لمعاناً حريرياً وثباتاً عطرياً راقياً',
    subtitleEn: 'Drying-alcohol-free lightweight botanical hair elixir with luminous fragrant sillage',
    targetSkin: 'hair',
    unitWeightG: 50,
    targetPhMin: 5.5,
    targetPhMax: 6.5,
    mixingTempC: 25,
    coolDownTempC: 25,
    fragranceNoteAr: 'عنبر ناعم وزهر البرتقال والمسك الحريري بنسبة 3.5%',
    fragranceNoteEn: 'Soft amber, neroli petal & silk musk accord at 3.5%',
    protocolAr: [
      'اخلط السكوالين النباتي الخفيف مع زيت الأرغان وزيت الجوجوبا في دورق جاف تماماً على البارد.',
      'أضف فيتامين E المضاد للأكسدة وحرك برفق لمدة دقيقتين.',
      'أضف الزيت العطري المصمم للشعر بنسبة 3.5% وامزج حتى تمام التجانس والشفافية.',
      'اترك السيروم يرتاح 48 ساعة في مكان مظلم قبل التعبئة ببخاخ ضبابي أو قطارة.',
    ],
    protocolEn: [
      'Blend weightless olive Squalane with Cold-Pressed Argan and Golden Jojoba at room temperature.',
      'Incorporate Tocopherol Vitamin E and stir slowly for 2 minutes until completely uniform.',
      'Dose 3.5% hair-safe fragrance blend and mix until optically clear and golden.',
      'Rest 48 hours away from UV light before bottling into fine-mist spray or serum vials.',
    ],
    lines: [
      { ingredientId: 'squalane', percent: 52.0 },
      { ingredientId: 'argan_oil', percent: 24.0 },
      { ingredientId: 'jojoba_oil', percent: 19.7 },
      { ingredientId: 'vitamin_e', percent: 0.8 },
      { ingredientId: 'fragrance_blend', percent: 3.5 },
    ],
  },
  {
    id: 'botanical_rose_mist',
    category: 'botanical_mist',
    nameAr: 'رذاذ الورد الدمشقي المنعش للوجه والجسم',
    nameEn: 'Damask Rose & Silk Botanical Mist',
    subtitleAr: 'بخاخ لطيف غني بماء الورد المقطر وأحماض الحرير لترطيب وتعطير منعش',
    subtitleEn: 'Crystal-clear hydrosol mist enriched with silk amino peptides and gentle solubilizer',
    targetSkin: 'sensitive',
    unitWeightG: 100,
    targetPhMin: 4.8,
    targetPhMax: 5.5,
    mixingTempC: 25,
    coolDownTempC: 25,
    fragranceNoteAr: 'ورد أبيض وبرغموت ناعم بنسبة 1.5%',
    fragranceNoteEn: 'White rose & softened bergamot splash at 1.5%',
    protocolAr: [
      'امزج الزيت العطري (1.5%) مع بوليسوربات 20 (4.5%) في وعاء جاف وحرك لمدة دقيقتين حتى يتكون معجون شفاف.',
      'أضف هيدروسول الورد الدمشقي والماء المقطر بالتدريج مع التحريك المستمر لمنع تعكر الرذاذ.',
      'أضف الجلسرين والبانثينول وأحماض الحرير ثم المادة الحافظة واسعة الطيف.',
      'تأكد من صفاء المحلول وعاير الـ pH عند 5.0 ثم عبئ في زجاجة رذاذ دقيقة الفوهة.',
    ],
    protocolEn: [
      'Pre-blend Fragrance Oil (1.5%) and Polysorbate 20 (4.5%) in a dry beaker for 2 minutes.',
      'Slowly stream in Damask Rose Hydrosol and Deionized Water while stirring for optical clarity.',
      'Incorporate Glycerin, D-Panthenol, Silk Amino Acids, and Broad-Spectrum Preservative.',
      'Confirm clear solution stability, check pH (~5.0), and bottle with an ultra-fine mist atomizer.',
    ],
    lines: [
      { ingredientId: 'distilled_water', percent: 49.0 },
      { ingredientId: 'damask_hydrosol', percent: 40.0 },
      { ingredientId: 'polysorbate_20', percent: 4.5 },
      { ingredientId: 'glycerin', percent: 2.5 },
      { ingredientId: 'panthenol_b5', percent: 1.0 },
      { ingredientId: 'silk_amino', percent: 0.5 },
      { ingredientId: 'preservative_geogard', percent: 1.0 },
      { ingredientId: 'fragrance_blend', percent: 1.5 },
    ],
  },
  {
    id: 'ceramide_barrier_cream',
    category: 'hydrating_cream',
    nameAr: 'كريم ترميم الحاجز بالسيراميد والشوفان',
    nameEn: 'Ceramide & Colloidal Oat Barrier Cream',
    subtitleAr: 'مستحلب علاجي متطور بالسيراميد الثلاثي والكحول السيتيلي للبشرة الجافة والحساسة',
    subtitleEn: 'Clinical barrier emulsion uniting Ceramide NP/AP complex, Colloidal Oat & Olivem 1000',
    targetSkin: 'sensitive',
    unitWeightG: 50,
    targetPhMin: 5.0,
    targetPhMax: 5.6,
    mixingTempC: 75,
    coolDownTempC: 36,
    fragranceNoteAr: 'خالٍ من العطر المضاف — يعتمد على هيدروسول الورد الطبيعي فقط (0%)',
    fragranceNoteEn: 'Zero added parfum (0%); gentle botanical scent solely from Damask hydrosol',
    protocolAr: [
      'امزج الزانثان مع الجلسرين في وعاء جاف ثم أضف الماء المقطر والألوفيرا والشوفان وسخن إلى 75° مئوية.',
      'أذب أوليفم 1000 وكحول سيتيل مع السكوالين وكابريليك MCT عند 75° مئوية.',
      'استحلب الطورين بالخلاط السريع 4000 RPM لمدة 3 دقائق حتى لمعان المستحلب.',
      'بعد التبريد دون 36° مئوية أضف مركب السيراميد وفيتامين E والمادة الحافظة واضبط الـ pH عند 5.2.',
    ],
    protocolEn: [
      'Disperse Xanthan Gum into Glycerin, add Deionized Water, Aloe Juice & Oat Extract, and heat to 75°C.',
      'Melt Olivem 1000, Cetyl Alcohol, Squalane & Caprylic MCT smoothly at 75°C.',
      'Homogenize at 4000 RPM for 3 minutes until glossy lamellar phase forms.',
      'Cool below 36°C, fold in Ceramide Complex, Vitamin E, Preservative & adjust pH to 5.2.',
    ],
    lines: [
      { ingredientId: 'distilled_water', percent: 51.0 },
      { ingredientId: 'aloe_vera_juice', percent: 18.0 },
      { ingredientId: 'damask_hydrosol', percent: 10.0 },
      { ingredientId: 'glycerin', percent: 3.5 },
      { ingredientId: 'colloidal_oat', percent: 1.5 },
      { ingredientId: 'xanthan_gum', percent: 0.3 },
      { ingredientId: 'olivem_1000', percent: 4.5 },
      { ingredientId: 'cetyl_alcohol', percent: 1.5 },
      { ingredientId: 'squalane', percent: 3.7 },
      { ingredientId: 'caprylic_mct', percent: 2.0 },
      { ingredientId: 'ceramide_complex', percent: 2.5 },
      { ingredientId: 'vitamin_e', percent: 0.5 },
      { ingredientId: 'preservative_geogard', percent: 1.0 },
    ],
  },
  {
    id: 'clarifying_bha_serum',
    category: 'facial_serum',
    nameAr: 'سيروم تنقية المسام بالنياسيناميد و BHA',
    nameEn: 'Pore-Refining Niacinamide & 2% BHA Clarifying Serum',
    subtitleAr: 'جل سيروم مائي خفيف بالألوفيرا والنياسيناميد والبانثينول لتوازن البشرة المختلطة والدهنية',
    subtitleEn: 'Oil-free botanical gel-serum balancing sebum clarity with Aloe, B3 & Panthenol',
    targetSkin: 'oily',
    unitWeightG: 30,
    targetPhMin: 4.8,
    targetPhMax: 5.4,
    mixingTempC: 25,
    coolDownTempC: 25,
    fragranceNoteAr: 'نيرولي خفيف مذاب بالبوليسوربات بنسبة 0.3% لطيفة للبشرة المختلطة',
    fragranceNoteEn: 'Solubilized crisp neroli note at featherlight 0.3% oily-skin safe dose',
    protocolAr: [
      'وزّع صمغ الزانثان داخل الجلسرين حتى يتكون معجون ناعم ثم أضف الماء المقطر والألوفيرا.',
      'أذب النياسيناميد والبانثينول في الطور المائي البارد مع التحريك الهادئ.',
      'أذب الزيت العطري مع البوليسوربات 20 وأضفه مع BHA والمادة الحافظة.',
      'اضبط الحموضة بمحلول الستريك إلى 4.9 ثم عبئ في زجاجة قطارة معتمة.',
    ],
    protocolEn: [
      'Slurry Xanthan Gum in Glycerin, then hydrate slowly into Water and Aloe Barbadensis Juice.',
      'Dissolve Niacinamide and D-Panthenol cleanly at ambient temperature.',
      'Pre-solubilize fragrance in Polysorbate 20 and fold in Salicylic Acid BHA + Preservative.',
      'Titrate pH to 4.9 with Citric Acid 50% and package in UV-shielded amber dropper vials.',
    ],
    lines: [
      { ingredientId: 'distilled_water', percent: 67.2 },
      { ingredientId: 'aloe_vera_juice', percent: 18.0 },
      { ingredientId: 'glycerin', percent: 3.0 },
      { ingredientId: 'niacinamide', percent: 4.0 },
      { ingredientId: 'panthenol_b5', percent: 1.5 },
      { ingredientId: 'xanthan_gum', percent: 0.3 },
      { ingredientId: 'polysorbate_20', percent: 1.5 },
      { ingredientId: 'salicylic_bha', percent: 3.0 },
      { ingredientId: 'citric_acid_sol', percent: 0.2 },
      { ingredientId: 'preservative_geogard', percent: 1.0 },
      { ingredientId: 'fragrance_blend', percent: 0.3 },
    ],
  },
];

// Normalize 'normal' fallback for preset targetSkin typing safety
COSMETIC_PRESETS.forEach((p) => {
  if ((p.targetSkin as string) === 'normal') p.targetSkin = 'all';
});

export function normalizeLinesTo100(
  lines: CosmeticFormulaLine[],
  category: CosmeticCategory,
): CosmeticFormulaLine[] {
  const clean = lines
    .filter((l) => Boolean(COSMETIC_INGREDIENT_MAP[l.ingredientId]) && Number.isFinite(l.percent))
    .map((l) => ({ ...l, percent: Math.max(0, Number(l.percent.toFixed(2))) }));

  if (clean.length === 0) return clean;
  const total = clean.reduce((acc, l) => acc + l.percent, 0);
  const diff = Number((100 - total).toFixed(2));
  if (Math.abs(diff) < 0.01) return clean;

  // Prefer adjusting the primary carrier base (water for aqueous, squalane/shea/jojoba for anhydrous)
  const catMeta = COSMETIC_CATEGORIES.find((c) => c.id === category);
  const preferredCarrierIds = catMeta?.isAnhydrous
    ? ['squalane', 'shea_butter', 'jojoba_oil', 'argan_oil']
    : ['distilled_water', 'damask_hydrosol', 'squalane'];

  const targetIdx = clean.findIndex((l) => preferredCarrierIds.includes(l.ingredientId));
  if (targetIdx >= 0 && clean[targetIdx].percent + diff >= 0) {
    clean[targetIdx] = {
      ...clean[targetIdx],
      percent: Number((clean[targetIdx].percent + diff).toFixed(2)),
    };
    return clean;
  }

  // Fallback proportional scaling
  if (total > 0) {
    const scale = 100 / total;
    let running = 0;
    return clean.map((l, idx) => {
      if (idx === clean.length - 1) {
        return { ...l, percent: Number(Math.max(0, 100 - running).toFixed(2)) };
      }
      const nextPct = Number((l.percent * scale).toFixed(2));
      running += nextPct;
      return { ...l, percent: nextPct };
    });
  }
  return clean;
}

export function calculateCosmeticBatch(input: CosmeticBatchInput): CosmeticCalculationResult {
  const unitWeightG = Math.max(5, Math.min(2000, Number(input.unitWeightG) || 50));
  const unitCount = Math.max(1, Math.min(5000, Math.round(Number(input.unitCount) || 1)));
  const catMeta =
    COSMETIC_CATEGORIES.find((c) => c.id === input.category) || COSMETIC_CATEGORIES[0];

  let phaseAPercent = 0;
  let phaseBPercent = 0;
  let phaseCPercent = 0;
  let waterPercent = 0;
  let oilPercent = 0;
  let emulsifierPercent = 0;
  let preservativePercent = 0;
  let fragrancePercent = 0;
  let activePercent = 0;
  let phMinWeighted = 0;
  let phMaxWeighted = 0;
  let phWeightTotal = 0;

  const rows: ComputedIngredientRow[] = [];

  for (const line of input.lines) {
    const ing = COSMETIC_INGREDIENT_MAP[line.ingredientId];
    if (!ing) continue;
    const pct = Math.max(0, Math.min(100, Number(line.percent) || 0));
    if (pct <= 0) continue;

    const gramsPerUnit = Number(((unitWeightG * pct) / 100).toFixed(2));
    const gramsTotalBatch = Number((gramsPerUnit * unitCount).toFixed(2));
    const costTotalSar = Number(((gramsTotalBatch / 100) * ing.costPer100gSar).toFixed(2));

    rows.push({
      ingredient: ing,
      percent: Number(pct.toFixed(2)),
      gramsPerUnit,
      gramsTotalBatch,
      costTotalSar,
    });

    if (ing.phase === 'A') phaseAPercent += pct;
    else if (ing.phase === 'B') phaseBPercent += pct;
    else phaseCPercent += pct;

    if (
      ing.id === 'distilled_water' ||
      ing.id === 'damask_hydrosol' ||
      ing.id === 'aloe_vera_juice'
    ) {
      waterPercent += pct;
    }
    if (ing.solubility === 'oil') oilPercent += pct;
    if (ing.solubility === 'emulsifier') emulsifierPercent += pct;
    if (ing.id === 'preservative_geogard') preservativePercent += pct;
    if (ing.id === 'fragrance_blend') fragrancePercent += pct;
    if (
      ing.id === 'hyaluronic_acid' ||
      ing.id === 'niacinamide' ||
      ing.id === 'panthenol_b5' ||
      ing.id === 'vitamin_e' ||
      ing.id === 'silk_amino' ||
      ing.id === 'alpha_arbutin' ||
      ing.id === 'colloidal_oat' ||
      ing.id === 'ceramide_complex' ||
      ing.id === 'vitamin_c_sap' ||
      ing.id === 'salicylic_bha'
    ) {
      activePercent += pct;
    }

    if (ing.phase === 'A' || ing.id === 'preservative_geogard' || ing.id === 'citric_acid_sol' || ing.id === 'salicylic_bha') {
      phMinWeighted += ing.optimalPhMin * pct;
      phMaxWeighted += ing.optimalPhMax * pct;
      phWeightTotal += pct;
    }
  }

  const totalPercent = Number((phaseAPercent + phaseBPercent + phaseCPercent).toFixed(2));
  const percentDelta = Number((100 - totalPercent).toFixed(2));
  const isBalanced = Math.abs(percentDelta) <= 0.15;

  const emulsifierToOilRatio = oilPercent > 0 ? Number((emulsifierPercent / oilPercent).toFixed(2)) : 0;
  const solubilizerPercent = rows
    .filter((r) => r.ingredient.id === 'polysorbate_20')
    .reduce((acc, r) => acc + r.percent, 0);
  const solubilizerToFragranceRatio =
    fragrancePercent > 0 ? Number((solubilizerPercent / fragrancePercent).toFixed(2)) : 0;

  const estimatedPhMin =
    phWeightTotal > 0 ? Number((phMinWeighted / phWeightTotal).toFixed(1)) : 5.2;
  const estimatedPhMax =
    phWeightTotal > 0 ? Number((phMaxWeighted / phWeightTotal).toFixed(1)) : 6.2;

  const totalBatchGrams = Number((unitWeightG * unitCount).toFixed(2));
  const fragranceGramsUnit = (unitWeightG * fragrancePercent) / 100;
  const fragranceDropsPerUnit = Math.round(fragranceGramsUnit * 22);

  const totalCostSar = Number(rows.reduce((acc, r) => acc + r.costTotalSar, 0).toFixed(2));
  const unitCostSar = Number((totalCostSar / unitCount).toFixed(2));
  const suggestedRetailSar = Number((unitCostSar * 3.8 + 18).toFixed(0));

  const inciListDescending = [...rows]
    .sort((a, b) => b.percent - a.percent)
    .map((r) => r.ingredient.inci);

  // Diagnostics & Real Formulation Safety Checks
  const diagnostics: CosmeticDiagnostic[] = [];
  let penalty = 0;

  if (!isBalanced) {
    penalty += 25;
    diagnostics.push({
      id: 'mass-balance',
      level: 'alert',
      titleAr: 'عدم اكتمال توازن الكتلة (100%)',
      titleEn: 'Batch Weight Imbalance (100%)',
      detailAr: `مجموع النسب الحالي ${totalPercent.toFixed(2)}% (الفارق ${percentDelta > 0 ? '+' : ''}${percentDelta.toFixed(2)}%). اضبط حامل القاعدة ليكتمل 100.00%.`,
      detailEn: `Current formula sums to ${totalPercent.toFixed(2)}% (variance ${percentDelta > 0 ? '+' : ''}${percentDelta.toFixed(2)}%). Balance carrier base to 100.00%.`,
    });
  } else {
    diagnostics.push({
      id: 'mass-balance',
      level: 'pass',
      titleAr: 'توازن الكتلة المعياري مكتمل (100.00%)',
      titleEn: 'Gravimetric Batch Balanced (100.00%)',
      detailAr: `جميع الأطوار A/B/C متزنة بدقة وزنية للدفعة (${totalBatchGrams.toFixed(1)} جم).`,
      detailEn: `All A/B/C phases balanced accurately for batch yield (${totalBatchGrams.toFixed(1)} g).`,
    });
  }

  // Water & Preservative check
  if (waterPercent > 2.0) {
    if (preservativePercent < 0.5) {
      penalty += 30;
      diagnostics.push({
        id: 'preservative-check',
        level: 'alert',
        titleAr: 'تحذير حفظ ميكروبي (طور مائي بدون حافظ كافٍ)',
        titleEn: 'Microbial Preservation Risk',
        detailAr: `التركيبة تحتوي ${waterPercent.toFixed(1)}% ماء وتحتاج 0.5%–1.2% مادة حافظة واسعة الطيف لمنع التلوث.`,
        detailEn: `Formula contains ${waterPercent.toFixed(1)}% aqueous phase and requires 0.5%–1.2% broad-spectrum preservative.`,
      });
    } else if (preservativePercent > 1.2) {
      penalty += 12;
      diagnostics.push({
        id: 'preservative-check',
        level: 'caution',
        titleAr: 'نسبة المادة الحافظة مرتفعة نسبياً',
        titleEn: 'Preservative Ratio Above Recommended Cap',
        detailAr: `النسبة الحالية ${preservativePercent.toFixed(2)}%. يُنصح بالالتزام بحد أقصى 1.2% لحماية البشرة الحساسة.`,
        detailEn: `Current dosage is ${preservativePercent.toFixed(2)}%. Keep within 0.5%–1.2% for gentle skin tolerance.`,
      });
    } else {
      diagnostics.push({
        id: 'preservative-check',
        level: 'pass',
        titleAr: 'نظام الحفظ المائي آمن ومضبوط',
        titleEn: 'Aqueous Preservation System Verified',
        detailAr: `نسبة المادة الحافظة ${preservativePercent.toFixed(2)}% كافية لحماية الطور المائي ضمن نطاق pH المناسب.`,
        detailEn: `Preservative at ${preservativePercent.toFixed(2)}% effectively safeguards the water phase.`,
      });
    }
  } else {
    diagnostics.push({
      id: 'anhydrous-check',
      level: 'pass',
      titleAr: 'نظام لامائي منخفض المخاطر الميكروبية',
      titleEn: 'Anhydrous System (No Water Added)',
      detailAr: 'التركيبة خالية من الماء؛ يُنصح بالإبقاء على فيتامين E (0.5%+) لمنع أكسدة الزيوت والزبدة.',
      detailEn: 'Water-free lipid formula minimizes microbial growth; maintain Vitamin E (0.5%+) against oxidation.',
    });
  }

  // Emulsion check for O/W Creams & Lotions
  if (catMeta.isEmulsion) {
    if (emulsifierPercent < 2.0 || emulsifierToOilRatio < 0.18) {
      penalty += 22;
      diagnostics.push({
        id: 'emulsion-stability',
        level: 'alert',
        titleAr: 'احتمال انفصال المستحلب (نسبة المستحلب منخفضة)',
        titleEn: 'O/W Emulsion Separation Risk',
        detailAr: `نسبة المستحلب إلى الزيوت (${(emulsifierToOilRatio * 100).toFixed(0)}%) أقل من الحد الآمن 20%. ارفع أوليفم 1000 لتفادي طفو الزيت.`,
        detailEn: `Emulsifier-to-oil ratio (${(emulsifierToOilRatio * 100).toFixed(0)}%) is below the 20% stable window; raise Olivem 1000.`,
      });
    } else {
      diagnostics.push({
        id: 'emulsion-stability',
        level: 'pass',
        titleAr: 'ثبات المستحلب البلوري متوازن (O/W)',
        titleEn: 'Lamellar O/W Emulsion Ratio Balanced',
        detailAr: `نسبة المستحلب إلى الزيوت ${(emulsifierToOilRatio * 100).toFixed(0)}% توفر ملمساً مخملياً دون تكتل.`,
        detailEn: `Emulsifier-to-oil ratio (${(emulsifierToOilRatio * 100).toFixed(0)}%) supports smooth cream stability.`,
      });
    }
  }

  // Mist solubilizer clarity check
  if (catMeta.isMist && fragrancePercent > 0) {
    if (solubilizerToFragranceRatio < 1.8) {
      penalty += 15;
      diagnostics.push({
        id: 'solubilizer-clarity',
        level: 'caution',
        titleAr: 'احتمال تعكّر الرذاذ (أضف مذيب بوليسوربات 20)',
        titleEn: 'Mist Clarity Warning (Low Solubilizer)',
        detailAr: `نسبة المذيب إلى العطر ${solubilizerToFragranceRatio.toFixed(1)}:1. يُفضل 2:1 إلى 3:1 ليبقى الرذاذ شفافاً.`,
        detailEn: `Solubilizer-to-fragrance ratio is ${solubilizerToFragranceRatio.toFixed(1)}:1; target 2:1–3:1 for crystal clarity.`,
      });
    } else {
      diagnostics.push({
        id: 'solubilizer-clarity',
        level: 'pass',
        titleAr: 'نسبة تذويب العطر بالرذاذ صافية',
        titleEn: 'Crystal-Clear Solubilization Ratio',
        detailAr: `نسبة البوليسوربات للعطر (${solubilizerToFragranceRatio.toFixed(1)}:1) تمنع انفصال الزيت على السطح.`,
        detailEn: `Polysorbate-to-fragrance ratio (${solubilizerToFragranceRatio.toFixed(1)}:1) prevents oil droplets floating.`,
      });
    }
  }

  // Dermal fragrance threshold check
  if (fragrancePercent > catMeta.dermalMaxPct) {
    penalty += 18;
    diagnostics.push({
      id: 'dermal-fragrance',
      level: 'caution',
      titleAr: 'تجاوز الحد الموصى به للعطر على البشرة',
      titleEn: 'Fragrance Exceeds Dermal Comfort Limit',
      detailAr: `النسبة الحالية ${fragrancePercent.toFixed(2)}% تتخطى السقف اللطيف (${catMeta.dermalMaxPct}%) لفئة «${catMeta.nameAr}».`,
      detailEn: `Current ${fragrancePercent.toFixed(2)}% exceeds recommended gentle ceiling (${catMeta.dermalMaxPct}%) for ${catMeta.nameEn}.`,
    });
  } else {
    diagnostics.push({
      id: 'dermal-fragrance',
      level: 'pass',
      titleAr: 'تركيز العطر ضمن هامش الأمان الجلدي',
      titleEn: 'Fragrance Within Dermal Safety Margin',
      detailAr: `نسبة ${fragrancePercent.toFixed(2)}% متوافقة مع الاستخدام التجميلي اللطيف (الحد المقترح ≤ ${catMeta.dermalMaxPct}%).`,
      detailEn: `${fragrancePercent.toFixed(2)}% sits cleanly within cosmetic comfort guidelines (≤ ${catMeta.dermalMaxPct}%).`,
    });
  }

  // Sensitive skin + high niacinamide/fragrance nudge
  if (input.targetSkin === 'sensitive' && fragrancePercent > 0.6 && !catMeta.isAnhydrous) {
    penalty += 8;
    diagnostics.push({
      id: 'sensitive-skin',
      level: 'caution',
      titleAr: 'تنبيه للبشرة الحساسة',
      titleEn: 'Sensitive Skin Advisory',
      detailAr: 'للبشرة الحساسة يُنصح بخفض الزيت العطري إلى ≤ 0.5% أو الاعتماد على ماء الورد الدمشقي فقط.',
      detailEn: 'For sensitive skin, keep fragrance ≤ 0.5% or rely naturally on Damask Rose Hydrosol.',
    });
  }

  const stabilityScore = Math.max(25, Math.min(100, 100 - penalty));

  return {
    totalPercent,
    percentDelta,
    isBalanced,
    phaseAPercent: Number(phaseAPercent.toFixed(2)),
    phaseBPercent: Number(phaseBPercent.toFixed(2)),
    phaseCPercent: Number(phaseCPercent.toFixed(2)),
    waterPercent: Number(waterPercent.toFixed(2)),
    oilPercent: Number(oilPercent.toFixed(2)),
    emulsifierPercent: Number(emulsifierPercent.toFixed(2)),
    preservativePercent: Number(preservativePercent.toFixed(2)),
    fragrancePercent: Number(fragrancePercent.toFixed(2)),
    activePercent: Number(activePercent.toFixed(2)),
    emulsifierToOilRatio,
    solubilizerToFragranceRatio,
    estimatedPhMin,
    estimatedPhMax,
    unitWeightG,
    totalBatchGrams,
    fragranceDropsPerUnit,
    unitCostSar,
    totalCostSar,
    suggestedRetailSar,
    rows,
    inciListDescending,
    dermalMaxFragrance: catMeta.dermalMaxPct,
    diagnostics,
    stabilityScore,
  };
}

export function buildCosmeticSpecText(
  result: CosmeticCalculationResult,
  title: string,
  lang: 'ar' | 'en',
): string {
  const isAr = lang === 'ar';
  const lines = result.rows.map(
    (r) =>
      `- [${r.ingredient.phase}] ${isAr ? r.ingredient.nameAr : r.ingredient.nameEn} (${r.ingredient.inci}): ${r.percent.toFixed(2)}% | ${r.gramsPerUnit.toFixed(2)} g/unit | ${r.gramsTotalBatch.toFixed(2)} g batch`,
  );
  return [
    `${isAr ? 'بطاقة تصنيع مستحضر التجميل — معمل شام' : 'Sham Cosmetic Atelier Formulation Spec'}`,
    `${isAr ? 'التركيبة' : 'Formula'}: ${title}`,
    `${isAr ? 'وزن العبوة' : 'Unit Weight'}: ${result.unitWeightG} g | ${isAr ? 'إجمالي الدفعة' : 'Total Batch'}: ${result.totalBatchGrams} g`,
    `${isAr ? 'توازن الكتلة' : 'Mass Sum'}: ${result.totalPercent.toFixed(2)}% | ${isAr ? 'نطاق pH المتوقع' : 'Estimated pH'}: ${result.estimatedPhMin}–${result.estimatedPhMax}`,
    '',
    isAr ? 'المقادير والأطوار:' : 'Phase Ingredients Breakdown:',
    ...lines,
    '',
    `INCI: ${result.inciListDescending.join(', ')}`,
  ].join('\n');
}
