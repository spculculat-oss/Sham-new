/**
 * Comprehensive Cosmetics & Perfumery Laboratory Supplies, Equipment, Glassware,
 * Cleanroom PPE, Luxury Packaging & Integrated Lab Stations Catalog.
 * Pure TypeScript module with zero DOM/server dependencies.
 */

import type { CosmeticCategory } from './cosmeticFormulation';

export type LabSupplyCategory =
  | 'mixing_labs'
  | 'qc_instruments'
  | 'glassware_tools'
  | 'sanitation_ppe'
  | 'luxury_packaging'
  | 'lab_stations';

export interface CosmeticLabSupply {
  id: string;
  category: LabSupplyCategory;
  nameAr: string;
  nameEn: string;
  specAr: string;
  specEn: string;
  materialOrGrade: string;
  capacityOrRange: string;
  unitCostSar: number;
  gmpClause: string;
  isPackaging?: boolean;
  recommendedCategories?: CosmeticCategory[];
}

export const LAB_SUPPLY_CATEGORIES: Array<{
  id: LabSupplyCategory;
  titleAr: string;
  titleEn: string;
  summaryAr: string;
  summaryEn: string;
}> = [
  {
    id: 'mixing_labs',
    titleAr: 'معدات الخلط والاستحلاب والتسخين',
    titleEn: 'Homogenizers, Stirrers & Thermal Baths',
    summaryAr: 'أجهزة التجانس عالية القص، خلاطات المرساة، السخانات المغناطيسية، وغرف تفريغ الهواء.',
    summaryEn: 'High-shear rotor-stator mixers, anchor stirrers, water baths & vacuum chambers.',
  },
  {
    id: 'qc_instruments',
    titleAr: 'أجهزة القياس ومختبر ضبط الجودة QC',
    titleEn: 'QC Metrology, pH, Viscosity & Incubators',
    summaryAr: 'الموازين التحليلية 0.01 جم، أجهزة pH معايرة، حاضنة الثبات 45°C، والطرد المركزي.',
    summaryEn: '0.01g analytical balances, digital pH probes, viscometers, 45°C ovens & centrifuges.',
  },
  {
    id: 'glassware_tools',
    titleAr: 'الزجاجيات البورسليكات وأدوات التحضير',
    titleEn: 'Borosilicate 3.3 Glassware & Hand Tools',
    summaryAr: 'الدوارق المقاومة للحرارة، الملاعق السيليكون الطبية، الماصات المدرجة، وفلاتر الميكرون.',
    summaryEn: 'Heatproof beakers, medical silicone spatulas, micropipettes & micron strainers.',
  },
  {
    id: 'sanitation_ppe',
    titleAr: 'مستلزمات التعقيم والملابس المعقمة GMP',
    titleEn: 'Cleanroom PPE, Sanitization & Traceability',
    summaryAr: 'كحول تعقيم 70%، قفازات نتريل، معاطف معقمة، أكياس أوتوكلاف، وبطاقات الحجر والتشغيلة.',
    summaryEn: '70% IPA sprayers, nitrile gloves, cleanroom coats, autoclave pouches & quarantine tags.',
  },
  {
    id: 'luxury_packaging',
    titleAr: 'العبوات التجميلية الفاخرة والمضخات',
    titleEn: 'Luxury Vessels, Airless Pumps & Closures',
    summaryAr: 'زجاجات قطارة كهرمانية UV، عبوات ضغط مفرغة من الهواء Airless، برطمانات مثلجة، وبخاخات.',
    summaryEn: 'UV-amber droppers, vacuum airless pumps, double-wall cream jars & fine-mist atomizers.',
  },
  {
    id: 'lab_stations',
    titleAr: 'منظومات المختبرات وخطوط التشغيل',
    titleEn: 'Turnkey Lab Benches & Production Stations',
    summaryAr: 'تجهيز محطات العمل الكاملة: السيروم البارد، الاستحلاب الساخن 75°C، المخمريات، وخزنة العينات.',
    summaryEn: 'Integrated stations for cold serums, 75°C emulsions, balm pours & QA retention vaults.',
  },
];

export const COSMETIC_LAB_SUPPLIES: CosmeticLabSupply[] = [
  // 1. Mixing & Thermal Labs
  {
    id: 'high_shear_homogenizer',
    category: 'mixing_labs',
    nameAr: 'جهاز التجانس المخبري عالي القص (Rotor-Stator 316L)',
    nameEn: 'High-Shear Laboratory Homogenizer (SS 316L)',
    specAr: 'رأس ستانلس ستيل طبي مقاوم للتآكل يكسر قطيرات المستحلب دون 2 ميكرون لمنع انفصال الكريمات.',
    specEn: 'Autoclavable 316L stator head reducing O/W emulsion droplets < 2 µm for silky cream stability.',
    materialOrGrade: 'Stainless Steel 316L',
    capacityOrRange: '500 – 12,000 RPM · 50–5000 ml',
    unitCostSar: 1850,
    gmpClause: 'ISO 22716 §5.1',
  },
  {
    id: 'overhead_anchor_stirrer',
    category: 'mixing_labs',
    nameAr: 'خلاط علوي بمجداف PTFE بطيء للتبريد واللزوجة العالية',
    nameEn: 'Digital Overhead Stirrer with PTFE Anchor Blade',
    specAr: 'يمنع دخول الفقاعات الهوائية أثناء تبريد الكريمات واللوشن من 75°C إلى 38°C.',
    specEn: 'Zero-vortex laminar cooling sweep eliminating entrapped micro-bubbles in thick emulsions.',
    materialOrGrade: 'PTFE / Brushless Motor',
    capacityOrRange: '50 – 2,200 RPM · Torque 60 N·cm',
    unitCostSar: 1420,
    gmpClause: 'ISO 22716 §7.2',
  },
  {
    id: 'digital_water_bath',
    category: 'mixing_labs',
    nameAr: 'حمام مائي مزدوج الفجوة بمثبت حرارة رقمي (Dual Phase Bath)',
    nameEn: 'Dual-Vessel Thermostated Laboratory Water Bath',
    specAr: 'يسمح بتسخين الطور المائي A والطور الزيتي B في آن واحد عند 75.0°C بدقة ±0.5°C.',
    specEn: 'Simultaneously brings Phase A and Phase B to exact ±0.5°C thermal parity before emulsification.',
    materialOrGrade: 'SS 304 Chamber · PID',
    capacityOrRange: '20°C – 100°C · 6 Liters',
    unitCostSar: 790,
    gmpClause: 'ISO 22716 §5.2',
  },
  {
    id: 'vacuum_degasser_chamber',
    category: 'mixing_labs',
    nameAr: 'حجرة تفريغ الهواء للسيروم والجل الشفاف',
    nameEn: 'Laboratory Vacuum Degassing Bell & Pump',
    specAr: 'يسحب الفقاعات الدقيقة العالقة في جل الهيالورونيك والزانثان لإخراج سيروم زجاجي صافٍ.',
    specEn: 'Extracts suspended air pockets from Hyaluronic and Xanthan gels for crystal optical clarity.',
    materialOrGrade: 'Acrylic Dome / Oil-Free Pump',
    capacityOrRange: '-0.095 MPa · 5 Liters',
    unitCostSar: 640,
    gmpClause: 'ISO 22716 §7.3',
  },

  // 2. QC Metrology & Stability Instruments
  {
    id: 'precision_balance_001g',
    category: 'qc_instruments',
    nameAr: 'ميزان مخبري تحليلي حساس مع درع هواء (دقة 0.01 جم)',
    nameEn: 'Precision Analytical Balance with Draft Shield (0.01g)',
    specAr: 'ضروري لوزن المواد الحافظة والفيتامينات وحمض الستريك بالمايكروجرام بدقة ISO.',
    specEn: 'Essential for gravimetric dosing of preservatives, active peptides, and Citric Acid buffers.',
    materialOrGrade: 'SS Weighing Pan · Calibrated',
    capacityOrRange: '0.01g – 600g · Auto-Tare',
    unitCostSar: 420,
    gmpClause: 'ISO 22716 §5.3',
  },
  {
    id: 'digital_ph_meter_kit',
    category: 'qc_instruments',
    nameAr: 'جهاز قياس الحموضة الرقمي pH مع محاليل معايرة (4.01 / 7.01)',
    nameEn: 'Benchtop/Spear Digital pH Electrode Kit + Buffers',
    specAr: 'قطب زجاجي مخصص للمستحلبات والكريمات اللزجة مع تعويض حراري تلقائي ATC.',
    specEn: 'Semi-solid emulsion spear electrode with ATC temperature compensation and KCl storage cap.',
    materialOrGrade: 'Glass Membrane Probe · ATC',
    capacityOrRange: 'pH 0.00 – 14.00 (±0.01)',
    unitCostSar: 510,
    gmpClause: 'ISO 22716 §5.3',
  },
  {
    id: 'rotational_viscometer',
    category: 'qc_instruments',
    nameAr: 'مقياس اللزوجة الدوراني للتحقق من قوام الدفعات',
    nameEn: 'Digital Rotational Spindle Viscometer (cP)',
    specAr: 'يضمن تطابق قوام كل تشغيلة جديدة من الكريم أو اللوشن مع العينة المرجعية.',
    specEn: 'Quantifies batch-to-batch viscosity consistency across creams, serums, and lotions.',
    materialOrGrade: 'SS Spindles L1–L4',
    capacityOrRange: '10 – 100,000 cP',
    unitCostSar: 2350,
    gmpClause: 'ISO 22716 §9.2',
  },
  {
    id: 'stability_incubator_45c',
    category: 'qc_instruments',
    nameAr: 'حاضنة الثبات الحراري المعجّل (45°C / 4°C Cycles)',
    nameEn: 'Constant-Temperature Accelerated Stability Oven (45°C)',
    specAr: 'تحفظ العينات لمدة 12 أسبوعاً على 45°C لمحاكاة صلاحية سنتين إلى 3 سنوات قبل الطرح.',
    specEn: 'Simulates 24–36 months retail shelf-life under ISO/TR 18811 thermal challenge protocols.',
    materialOrGrade: 'PID Thermal Chamber · 30L',
    capacityOrRange: '5°C – 65°C · ±0.2°C',
    unitCostSar: 1680,
    gmpClause: 'ISO/TR 18811 · §9.3',
  },
  {
    id: 'benchtop_centrifuge',
    category: 'qc_instruments',
    nameAr: 'جهاز الطرد المركزي المخبري لاختبار ثبات المستحلب',
    nameEn: 'Laboratory Benchtop Centrifuge (3000 RPM Stability)',
    specAr: 'يكشف أي بوادر انفصال بين الزيت والماء خلال 30 دقيقة من الدوران على 3000 دورة/دقيقة.',
    specEn: 'Reveals latent oil-water phase separation in 30 minutes at 3000 RPM mechanical stress.',
    materialOrGrade: '6 × 15ml Rotor',
    capacityOrRange: '500 – 4,000 RPM + Timer',
    unitCostSar: 920,
    gmpClause: 'ISO 22716 §9.3',
  },
  {
    id: 'ir_laser_thermometer',
    category: 'qc_instruments',
    nameAr: 'ميزان حرارة ليزري لاسلكي لقياس حرارة الأطوار دون تلامس',
    nameEn: 'Non-Contact Infrared Laser Lab Thermometer',
    specAr: 'يتابع وصول المستحلب إلى نقطة تبريد < 40°C دون غمر مجس ملوث في الخلطة.',
    specEn: 'Checks exact 75°C melt and < 40°C cool-down threshold without cross-contaminating phases.',
    materialOrGrade: 'Optical IR Sensor',
    capacityOrRange: '-30°C – 380°C',
    unitCostSar: 115,
    gmpClause: 'ISO 22716 §7.2',
  },

  // 3. Borosilicate Glassware & Tools
  {
    id: 'borosilicate_beaker_set',
    category: 'glassware_tools',
    nameAr: 'طقم دوارق بورسليكات 3.3 مخبرية (50 / 100 / 250 / 500 / 1000 مل)',
    nameEn: 'Borosilicate 3.3 Low-Form Glass Beaker Suite (5 pcs)',
    specAr: 'زجاج مقاوم للصدمات الحرارية وقابل للتعقيم بالبخار لتحضير الأطوار المائية والزيتية.',
    specEn: 'Thermal-shock resistant laboratory glass safe for direct hotplate heating and autoclaving.',
    materialOrGrade: 'Borosilicate 3.3 Glass',
    capacityOrRange: '50 ml – 1000 ml Graduated',
    unitCostSar: 165,
    gmpClause: 'ISO 22716 §5.1',
  },
  {
    id: 'silicone_lab_spatulas',
    category: 'glassware_tools',
    nameAr: 'ملاعق وكاشطات سيليكون طبية أحادية القطعة (خالية من الشقوق)',
    nameEn: 'Seamless Medical-Grade Silicone Spatulas & Scrapers',
    specAr: 'مصممة بقطعة واحدة دون مفاصل لمنع تراكم البكتيريا وكشط 99% من حواف الدورق.',
    specEn: 'Crevice-free single-mold silicone blades maximizing batch yield and easy 70% IPA wiping.',
    materialOrGrade: 'Platinum-Cured Silicone',
    capacityOrRange: 'Heatproof up to 230°C',
    unitCostSar: 65,
    gmpClause: 'ISO 22716 §4.6',
  },
  {
    id: 'micropipette_glass_droppers',
    category: 'glassware_tools',
    nameAr: 'ماصات قياس زجاجية وميكروبيبت معايرة لجرعات العطر والأحماض',
    nameEn: 'Calibrated Micropipette & Glass Serological Droppers',
    specAr: 'تضمن قياس 0.1 مل من الزيوت العطرية وحمض الستريك والمواد الفعالة بدقة.',
    specEn: 'Delivers exact 0.1 ml micro-aliquots of fragrances, BHA solutions, and pH adjusters.',
    materialOrGrade: 'Optical Glass / autoclavable tips',
    capacityOrRange: '0.1 ml – 10 ml',
    unitCostSar: 145,
    gmpClause: 'ISO 22716 §5.3',
  },
  {
    id: 'chill_filter_mesh_50u',
    category: 'glassware_tools',
    nameAr: 'مصفاة شبكية ستانلس ستيل فائقة الدقة (50 ميكرون)',
    nameEn: 'Stainless Steel Fine Filtration Mesh Funnel (50 µm)',
    specAr: 'لتصفية عطور الشعر والرذاذ المائي والمخمريات من أي شوائب شمعية قبل التعبئة.',
    specEn: 'Polishes botanical mists, hair perfumes, and poured balms prior to final filling.',
    materialOrGrade: 'SS 316L Mesh',
    capacityOrRange: '50 Micron · Ø 12 cm',
    unitCostSar: 95,
    gmpClause: 'ISO 22716 §7.3',
  },

  // 4. Sanitation, PPE & Cleanroom
  {
    id: 'ipa_70_sanitizer',
    category: 'sanitation_ppe',
    nameAr: 'بخاخ كحول أيزوبروبيلي نقي 70% لتعقيم الأسطح والأدوات',
    nameEn: '70% Isopropyl Alcohol Cleanroom Surface Sanitizer (1L)',
    specAr: 'التركيز القياسي المعتمد لاختراق جدران البكتيريا وتعقيم الدوارق والمناضد قبل كل خلطة.',
    specEn: 'Pharmacopeia-grade 70% v/v IPA neutralizing surface microbes without rapid flash-off.',
    materialOrGrade: 'USP 70% IPA / DI Water',
    capacityOrRange: '1,000 ml Trigger Atomizer',
    unitCostSar: 38,
    gmpClause: 'ISO 22716 §3.3',
  },
  {
    id: 'nitrile_gloves_box',
    category: 'sanitation_ppe',
    nameAr: 'قفازات نتريل مخبرية خالية من البودرة + أغطية شعر وكمامات',
    nameEn: 'Powder-Free Nitrile Gloves, Hairnets & Lab PPE Pack',
    specAr: 'حماية مزدوجة تمنع انتقال زيوت اليدين أو الميكروبات إلى المستحلبات المفتوحة.',
    specEn: 'Chemical-resistant barrier PPE protecting formulations from skin flora transfer.',
    materialOrGrade: 'Blue Nitrile EN 374',
    capacityOrRange: '100 Gloves + 50 Hairnets',
    unitCostSar: 52,
    gmpClause: 'ISO 22716 §3.3',
  },
  {
    id: 'lot_quarantine_labels',
    category: 'sanitation_ppe',
    nameAr: 'ملصقات تتبع التشغيلات والحجر (BMR / Quarantine / Released)',
    nameEn: 'GMP Batch Lot, Quarantine & QA Release Label Roll',
    specAr: 'تمييز فوري باللون الأحمر للحجر، الأصفر للفحص، والأخضر للإفراج وفق ISO 22716.',
    specEn: 'Color-coded ISO 22716 inventory status stickers tracking Quarantine vs QA Released batches.',
    materialOrGrade: 'Waterproof Thermal Matte',
    capacityOrRange: '500 Labels / Roll',
    unitCostSar: 45,
    gmpClause: 'ISO 22716 §8.3',
  },

  // 5. Luxury Packaging & Closures
  {
    id: 'pack_amber_dropper_30ml',
    category: 'luxury_packaging',
    nameAr: 'عبوة سيروم زجاج كهرماني مانع للأشعة UV مع قطارة ذهبية (30 مل)',
    nameEn: 'UV-Amber Apothecary Glass Dropper Bottle (30 ml)',
    specAr: 'تحمي الفيتامينات والورد الدمشقي والنياسيناميد من التفكك الضوئي مع قطارة زجاجية معايرة.',
    specEn: 'Blocks UV degradation for active serums; fitted with calibrated pipette & gold collar.',
    materialOrGrade: 'Type III Amber Glass · UV',
    capacityOrRange: '30 ml · Neck DIN 18',
    unitCostSar: 4.8,
    gmpClause: 'ISO 22716 §8.1',
    isPackaging: true,
    recommendedCategories: ['facial_serum', 'hair_perfume'],
  },
  {
    id: 'pack_airless_pump_50ml',
    category: 'luxury_packaging',
    nameAr: 'عبوة ضغط مفرغة من الهواء Airless Pump لكريمات البشرة (50 مل)',
    nameEn: 'Vacuum Airless Lotion/Cream Dispenser (50 ml)',
    specAr: 'تمنع ملامسة الأصابع والهواء للكريم مما يضاعف ثبات المادة الحافظة ويفرغ 99% من المنتج.',
    specEn: 'Zero-backflow piston seals out oxygen and fingers, extending preservative efficacy.',
    materialOrGrade: 'BPA-Free PP / Matte Acrylic',
    capacityOrRange: '50 ml · 0.2 ml/stroke',
    unitCostSar: 6.5,
    gmpClause: 'ISO 22716 §8.1',
    isPackaging: true,
    recommendedCategories: ['hydrating_cream', 'body_lotion', 'facial_serum'],
  },
  {
    id: 'pack_frosted_jar_50g',
    category: 'luxury_packaging',
    nameAr: 'برطمان كريم زجاجي مثلج مزدوج الجدار بغطاء داخلي مانع للتسرب (50 جم)',
    nameEn: 'Double-Wall Frosted Glass Cream Jar + Inner Shive (50 g)',
    specAr: 'عرض بصري فاخر للكريمات المخملية مع حاجز أمان داخلي يمنع ملامسة الغطاء.',
    specEn: 'Heavyweight luxury jar paired with PP protective disc and wood-grain or gold cap.',
    materialOrGrade: 'Frosted Flint Glass',
    capacityOrRange: '50 g · Ø 58 mm',
    unitCostSar: 7.2,
    gmpClause: 'ISO 22716 §8.1',
    isPackaging: true,
    recommendedCategories: ['hydrating_cream'],
  },
  {
    id: 'pack_balm_amber_20g',
    category: 'luxury_packaging',
    nameAr: 'عبوة مخمرية زجاجية معتمة بختم حراري (20 جم)',
    nameEn: 'Tinted Apothecary Balm Jar with Induction Seal (20 g)',
    specAr: 'تحفظ تركيز دهن العود والورد في المخمريات اللامائية من التبخر والأكسدة.',
    specEn: 'Locks volatile agarwood and floral oils inside anhydrous balm matrices safely.',
    materialOrGrade: 'Thick Amber Glass + Liner',
    capacityOrRange: '20 g · Wide Mouth',
    unitCostSar: 3.9,
    gmpClause: 'ISO 22716 §8.1',
    isPackaging: true,
    recommendedCategories: ['makhmariya_balm'],
  },
  {
    id: 'pack_fine_mist_100ml',
    category: 'luxury_packaging',
    nameAr: 'زجاجة بخاخ ضبابي ناعم للرذاذ وعطور الشعر (100 مل)',
    nameEn: 'Micro-Mist Atomizer Glass Spray Bottle (100 ml)',
    specAr: 'فوهة نشر فائقة النعومة تمنع تبلل الشعر وتوزع الرذاذ النباتي بالتساوي.',
    specEn: 'High-dispersion crimped pump creating weightless aerosol-free mist cloud.',
    materialOrGrade: 'UV Glass / Fine Mist Crimp',
    capacityOrRange: '100 ml · 0.08 ml spray',
    unitCostSar: 5.4,
    gmpClause: 'ISO 22716 §8.1',
    isPackaging: true,
    recommendedCategories: ['botanical_mist', 'hair_perfume', 'body_lotion'],
  },

  // 6. Integrated Lab Stations
  {
    id: 'station_cold_serum',
    category: 'lab_stations',
    nameAr: 'محطة تحضير السيروم والرذاذ على البارد (Cold-Process Bay)',
    nameEn: 'Cold-Process Serum & Hydrosol Blending Bay',
    specAr: 'تجهيز متكامل من سطح 316L، خلاط هادئ لتلافي الرغوة، مضخة تفريغ، ومحطة تعبئة قطارات.',
    specEn: 'Dedicated ambient bay with 316L table, low-foam stirrer, degasser & dropper filling jig.',
    materialOrGrade: 'ISO Clean Zone · Cold Process',
    capacityOrRange: '100 ml – 10 L Batch',
    unitCostSar: 3400,
    gmpClause: 'ISO 22716 §4.2',
  },
  {
    id: 'station_hot_emulsion',
    category: 'lab_stations',
    nameAr: 'محطة الاستحلاب الحراري (75°C O/W Emulsion Suite)',
    nameEn: 'Hot-Process Lamellar Emulsion Bench (75°C)',
    specAr: 'تضم حمامين حراريين منفصلين للأطوار A/B، مجانس 12,000 RPM، خلاط تبريد، ومجس pH.',
    specEn: 'Complete dual-phase 75°C bench uniting rotor-stator homogenizer, cooling anchor & pH probe.',
    materialOrGrade: 'Dual-Bath + High Shear',
    capacityOrRange: '250 g – 15 kg Batch',
    unitCostSar: 5900,
    gmpClause: 'ISO 22716 §7.2',
  },
  {
    id: 'station_qc_micro_vault',
    category: 'lab_stations',
    nameAr: 'مختبر الفحص والاحتفاظ بالعينات المرجعية (QC & Retention Lab)',
    nameEn: 'QC Stability, Centrifuge & Retention Sample Vault',
    specAr: 'خزانة مراقبة الحرارة +20°C لحفظ عبوات الشاهد المرجعي + حاضنة 45°C + مقياس اللزوجة.',
    specEn: 'Houses duplicate retained production jars (+6 mos past expiry) beside stability oven.',
    materialOrGrade: 'Climate Logged · Traceable',
    capacityOrRange: '200 Retention Slots',
    unitCostSar: 4800,
    gmpClause: 'ISO 22716 §9.5',
  },
];

export function calculateLabEquipmentAndPackagingBudget(params: {
  selectedEquipmentIds: string[];
  selectedPackagingId: string;
  unitCount: number;
}): {
  equipmentCapexSar: number;
  packagingUnitSar: number;
  packagingBatchSar: number;
  selectedToolsCount: number;
  packagingItem: CosmeticLabSupply | null;
} {
  const { selectedEquipmentIds, selectedPackagingId, unitCount } = params;
  const equipmentSet = new Set(selectedEquipmentIds);
  let equipmentCapexSar = 0;
  let selectedToolsCount = 0;

  for (const item of COSMETIC_LAB_SUPPLIES) {
    if (!item.isPackaging && equipmentSet.has(item.id)) {
      equipmentCapexSar += item.unitCostSar;
      selectedToolsCount += 1;
    }
  }

  const packagingItem =
    COSMETIC_LAB_SUPPLIES.find((i) => i.isPackaging && i.id === selectedPackagingId) ||
    COSMETIC_LAB_SUPPLIES.find((i) => i.isPackaging) ||
    null;

  const packagingUnitSar = packagingItem ? packagingItem.unitCostSar : 0;
  const packagingBatchSar = Number((packagingUnitSar * Math.max(1, unitCount)).toFixed(2));

  return {
    equipmentCapexSar: Number(equipmentCapexSar.toFixed(2)),
    packagingUnitSar,
    packagingBatchSar,
    selectedToolsCount,
    packagingItem,
  };
}
