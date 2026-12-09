import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import {
  Sparkles,
  FlaskConical,
  Droplets,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Copy,
  Check,
  Plus,
  Trash2,
  SlidersHorizontal,
  ArrowRight,
  ArrowLeft,
  Thermometer,
  BookOpen,
  Search,
  Layers,
  Scale,
  Beaker,
  CheckCircle2,
  X,
  ClipboardCheck,
  FileCheck2,
  Award,
  RotateCcw,
  Gauge,
  Wrench,
} from 'lucide-react';
import cosmeticSerumImg from '../assets/images/cosmetic_serum_studio_1795967644871.jpg';
import cosmeticCreamImg from '../assets/images/cosmetic_cream_jar_1795967643525.jpg';
import perfumeMistImg from '../assets/images/perfume_mist_cinematic_1792313197406.jpg';
import { SupportedLanguage } from '../types/i18n';
import { isRTL } from '../لغات/localizedContent';
import { LText, makeT, pickArEn } from '../لغات/localize';
import {
  COSMETIC_CATEGORIES,
  COSMETIC_INGREDIENTS,
  COSMETIC_INGREDIENT_MAP,
  COSMETIC_PRESETS,
  CosmeticCategory,
  CosmeticFormulaLine,
  CosmeticPreset,
  SkinProfile,
  calculateCosmeticBatch,
  normalizeLinesTo100,
  buildCosmeticSpecText,
} from '../utils/cosmeticFormulation';
import {
  ISO_22716_DOMAINS,
  ISO_22716_CHECKLIST,
  GLOBAL_REGULATORY_LIMITS,
  evaluateIso22716Batch,
  buildIso22716AuditDossierText,
  type AuditItemState,
  type IsoDomainId,
} from '../utils/iso22716Standards';
import {
  COSMETIC_LAB_SUPPLIES,
  calculateLabEquipmentAndPackagingBudget,
} from '../utils/cosmeticLabSupplies';
import { CosmeticSimulatorsLab } from './CosmeticSimulatorsLab';
import { CosmeticSuppliesCatalog } from './CosmeticSuppliesCatalog';
import { ConcentrationType } from '../types/perfume';

interface CosmeticsStudioProps {
  currentLang: SupportedLanguage;
  currencyCode?: string;
  onShowToast?: (message: string) => void;
  onTransferFragranceToCalculator?: (payload: {
    title: string;
    concentrationPercent: number;
    concentrationType: ConcentrationType;
    bottleVolumeMl: number;
    notes: string;
  }) => void;
  onNavigate?: (tab: string) => void;
}

interface CosmeticAdviseResult {
  stabilityScore: number;
  stabilityVerdict: 'optimal' | 'emulsion_risk' | 'preservative_alert' | 'dermal_caution';
  textureForecast: string;
  mixingProtocol: string;
  skinBenefitsSummary: string;
  adjustments: Array<{ title: string; rationale: string; phase: 'A' | 'B' | 'C' }>;
}

const S = {
  eyebrow: {
    ar: 'قسم التجميل والعناية المختبرية · معيار شام',
    en: 'Sham Cosmetics & Skincare Formulation Atelier',
    fr: 'Atelier Cosmétique & Soin Sham',
    es: 'Laboratorio Cosmético y Cuidado Sham',
    it: 'Atelier Cosmetico & Skincare Sham',
    de: 'Sham Kosmetik- & Hautpflege-Labor',
    ru: 'Лаборатория косметики и ухода Sham',
    zh: 'Sham 护肤与化妆品配方实验室',
    tr: 'Sham Kozmetik ve Cilt Bakım Laboratuvarı',
    fa: 'بخش آرایشی و مراقبت پوستی شام',
  },
  title: {
    ar: 'استوديو تركيب مستحضرات التجميل والعناية الفاخرة',
    en: 'Bespoke Cosmetics & Skincare Formulation Studio',
    fr: 'Studio de Formulation Cosmétique Sur Mesure',
    es: 'Estudio de Formulación Cosmética a Medida',
    it: 'Studio di Formulazione Cosmetica su Misura',
    de: 'Studio für Maßgeschneiderte Kosmetikformulierung',
    ru: 'Студия авторских косметических рецептур',
    zh: '定制护肤与化妆品配方工作室',
    tr: 'Özel Kozmetik ve Cilt Bakımı Formülasyon Stüdyosu',
    fa: 'استودیوی فرمولاسیون محصولات آرایشی و مراقبتی لوکس',
  },
  subtitle: {
    ar: 'صمّم السيروم، الكريمات المستحلبة، المخمريات اللامائية، وعطور الشعر بدقة وزنية مع فحص الحفظ الميكروبي، توازن المستحلب O/W، وسقف الأمان الجلدي للعطور.',
    en: 'Formulate active facial serums, lamellar O/W creams, anhydrous makhmariya balms, and hair perfumes with exact gram yields, preservation checks, and dermal scent thresholds.',
    fr: 'Formulez sérums actifs, crèmes O/W, baumes anhydres et brumes capillaires avec pesée exacte, contrôle des conservateurs et seuils dermiques.',
    es: 'Formula sérums activos, cremas O/W, bálsamos anhidros y perfumes capilares con gramos exactos y control dérmico.',
    it: 'Formula sieri attivi, creme O/W, balsami anidri e profumi per capelli con pesi esatti e verifica conservanti.',
    de: 'Entwickeln Sie Seren, O/W-Cremes, wasserfreie Balsame und Haarparfüms mit exakten Grammangaben und Sicherheitsprüfung.',
    ru: 'Создавайте сыворотки, эмульсии, махмарию и дымки для волос с точным расчётом граммов, консервантов и дермальных норм.',
    zh: '以克级精度配制面部精华、O/W 乳霜、无水香膏与护发香氛，实时校核防腐与皮肤安全浓度。',
    tr: 'Serumlar, O/W kremler, susuz mahmariya ve saç parfümlerini gram hassasiyeti ve koruyucu kontrolüyle formüle edin.',
    fa: 'سرم، کرم امولسیون، مخمریا بدون آب و عطر مو را با دقت گرمی و کنترل پایداری و ایمنی پوستی طراحی کنید.',
  },
  tab_workbench: { ar: 'معمل التركيب التجميلي', en: 'Formulation Workbench', fr: 'Atelier de formulation', es: 'Taller de formulación', it: 'Laboratorio formulazioni', de: 'Formulierungs-Werkbank', ru: 'Лаборатория рецептур', zh: '配方工作台', tr: 'Formülasyon Tezgâhı', fa: 'آزمایشگاه فرمولاسیون' },
  tab_ingredients: { ar: 'موسوعة الخامات و INCI', en: 'Actives & INCI Catalog', fr: 'Actifs & INCI', es: 'Activos e INCI', it: 'Attivi & INCI', de: 'Wirkstoffe & INCI', ru: 'Сырьё и INCI', zh: '活性原料与 INCI', tr: 'Aktifler ve INCI', fa: 'دانشنامه مواد و INCI' },
  tab_recipes: { ar: 'الوصفات الفاخرة وبروتوكول التصنيع', en: 'Curated Recipes & GMP', fr: 'Recettes & Protocole BPF', es: 'Recetas y Protocolo GMP', it: 'Ricette & Protocollo GMP', de: 'Rezepte & Herstellungsprotokoll', ru: 'Рецептуры и протокол', zh: '精选配方与工艺规程', tr: 'Seçkin Tarifler ve Protokol', fa: 'دستورالعمل‌های لوکس و پروتکل ساخت' },
  archetype_lbl: { ar: 'نوع المستحضر التجميلي', en: 'Cosmetic Product Archetype', fr: 'Type de soin', es: 'Tipo de producto', it: 'Categoria cosmetica', de: 'Produkttyp', ru: 'Тип средства', zh: '产品剂型', tr: 'Kozmetik Ürün Türü', fa: 'نوع محصول آرایشی' },
  skin_profile_lbl: { ar: 'البشرة أو الشعر المستهدف', en: 'Target Skin / Hair Profile', fr: 'Peau / Cheveux ciblés', es: 'Perfil de piel / cabello', it: 'Profilo pelle / capelli', de: 'Ziel-Haut-/Haartyp', ru: 'Тип кожи / волос', zh: '适用肤质 / 发质', tr: 'Hedef Cilt / Saç Profili', fa: 'نوع پوست یا موی هدف' },
  skin_all: { ar: 'الكل / متوازن', en: 'All / Balanced', fr: 'Tous types', es: 'Todo tipo', it: 'Tutti i tipi', de: 'Alle Typen', ru: 'Все типы', zh: '通用/平衡', tr: 'Tümü / Dengeli', fa: 'همه / متعادل' },
  skin_dry: { ar: 'جافة ومجهدة', en: 'Dry & Dehydrated', fr: 'Sèche', es: 'Seca', it: 'Secca', de: 'Trocken', ru: 'Сухая', zh: '干性肌肤', tr: 'Kuru', fa: 'خشک' },
  skin_oily: { ar: 'دهنية ومختلطة', en: 'Oily / Blemish-Prone', fr: 'Grasse', es: 'Grasa', it: 'Grassa', de: 'Ölig', ru: 'Жирная', zh: '油性肌肤', tr: 'Yağlı', fa: 'چرب' },
  skin_sensitive: { ar: 'حساسة', en: 'Sensitive', fr: 'Sensible', es: 'Sensible', it: 'Sensibile', de: 'Sensibel', ru: 'Чувствительная', zh: '敏感肌', tr: 'Hassas', fa: 'حساس' },
  skin_combination: { ar: 'مختلطة', en: 'Combination', fr: 'Mixte', es: 'Mixta', it: 'Mista', de: 'Mischhaut', ru: 'Комбинированная', zh: '混合性肌肤', tr: 'Karma', fa: 'مختلط' },
  skin_hair: { ar: 'الشعر والأطراف', en: 'Hair & Ends', fr: 'Cheveux', es: 'Cabello', it: 'Capelli', de: 'Haare', ru: 'Волосы', zh: '秀发护理', tr: 'Saç', fa: 'مو' },
  preset_strip_lbl: { ar: 'قوالب شام التجميلية الجاهزة:', en: 'Quick-Load Sham Formulations:', fr: 'Formules Sham prêtes :', es: 'Fórmulas Sham listas:', it: 'Formule Sham pronte:', de: 'Sham-Vorlagen laden:', ru: 'Готовые формулы Sham:', zh: '快速载入 Sham 配方：', tr: 'Hazır Sham Formülleri:', fa: 'بارگذاری سریع فرمول‌های آماده:' },
  batch_settings: { ar: 'إعدادات الدفعة والعبوة', en: 'Batch & Packaging Specs', fr: 'Paramètres du lot', es: 'Parámetros del lote', it: 'Specifiche lotto', de: 'Chargenparameter', ru: 'Параметры партии', zh: '批次与包装规格', tr: 'Parti ve Ambalaj Ayarları', fa: 'تنظیمات دسته و بسته‌بندی' },
  formula_title_lbl: { ar: 'اسم المستحضر', en: 'Formula Title', fr: 'Nom de la formule', es: 'Nombre de la fórmula', it: 'Nome formula', de: 'Formelname', ru: 'Название формулы', zh: '配方名称', tr: 'Formül Adı', fa: 'نام محصول' },
  unit_weight_lbl: { ar: 'وزن العبوة (جم)', en: 'Unit Weight (g)', fr: 'Poids unitaire (g)', es: 'Peso por unidad (g)', it: 'Peso unitario (g)', de: 'Stückgewicht (g)', ru: 'Вес единицы (г)', zh: '单瓶净重 (g)', tr: 'Birim Ağırlık (g)', fa: 'وزن هر عدد (گرم)' },
  batch_count_lbl: { ar: 'عدد العبوات', en: 'Batch Units', fr: 'Unités', es: 'Unidades', it: 'Unità', de: 'Stückzahl', ru: 'Кол-во штук', zh: '生产数量', tr: 'Adet', fa: 'تعداد بسته' },
  phases_editor_lbl: { ar: 'تكوين الأطوار (A / B / C)', en: 'Phase Breakdown Editor (A / B / C)', fr: 'Éditeur des phases (A / B / C)', es: 'Editor de fases (A / B / C)', it: 'Editor fasi (A / B / C)', de: 'Phasen-Editor (A / B / C)', ru: 'Редактор фаз (A / B / C)', zh: '配方相序编辑 (A / B / C)', tr: 'Faz Düzenleyici (A / B / C)', fa: 'ویرایشگر فازهای (A / B / C)' },
  balance_btn: { ar: 'موازنة القاعدة إلى 100%', en: 'Auto-Balance to 100%', fr: 'Équilibrer à 100 %', es: 'Equilibrar a 100%', it: 'Bilancia al 100%', de: 'Auf 100 % abgleichen', ru: 'Довести до 100%', zh: '自动配平至 100%', tr: '%100’e Dengele', fa: 'متعادل‌سازی به ۱۰۰٪' },
  add_ing_btn: { ar: 'إضافة مادة فعالة', en: 'Add Ingredient', fr: 'Ajouter actif', es: 'Añadir ingrediente', it: 'Aggiungi attivo', de: 'Wirkstoff hinzufügen', ru: 'Добавить компонент', zh: '添加成分', tr: 'Bileşen Ekle', fa: 'افزودن ماده موثر' },
  phase_a_lbl: { ar: 'الطور A (المائي)', en: 'Phase A (Aqueous)', fr: 'Phase A (Aqueuse)', es: 'Fase A (Acuosa)', it: 'Fase A (Acquosa)', de: 'Phase A (Wässrig)', ru: 'Фаза A (Водная)', zh: 'A相（水相）', tr: 'Faz A (Su)', fa: 'فاز A (آبی)' },
  phase_b_lbl: { ar: 'الطور B (الزيتي/المستحلب)', en: 'Phase B (Lipid/Emulsifier)', fr: 'Phase B (Huileuse)', es: 'Fase B (Oleosa)', it: 'Fase B (Oleosa)', de: 'Phase B (Öl/Emulgator)', ru: 'Фаза B (Масляная)', zh: 'B相（油相/乳化）', tr: 'Faz B (Yağ/Emülgatör)', fa: 'فاز B (روغنی)' },
  phase_c_lbl: { ar: 'الطور C (<40°C)', en: 'Phase C (Cool-Down)', fr: 'Phase C (<40°C)', es: 'Fase C (<40°C)', it: 'Fase C (<40°C)', de: 'Phase C (<40°C)', ru: 'Фаза C (<40°C)', zh: 'C相（低温添加）', tr: 'Faz C (<40°C)', fa: 'فاز C (سرد)' },
  lab_telemetry: { ar: 'القياسات المخبرية المباشرة للخلطة', en: 'Live Laboratory Formulation Telemetry', fr: 'Télémétrie de laboratoire en direct', es: 'Telemetría de laboratorio en vivo', it: 'Telemetria di laboratorio live', de: 'Live-Labordaten', ru: 'Лабораторные показатели', zh: '实时实验室配比数据', tr: 'Canlı Laboratuvar Verileri', fa: 'سنجش‌های آزمایشگاهی زنده' },
  mass_sum_lbl: { ar: 'مجموع الكتلة', en: 'Mass Sum', fr: 'Somme massique', es: 'Suma de masa', it: 'Somma massa', de: 'Massensumme', ru: 'Сумма масс', zh: '配方总比', tr: 'Kütle Toplamı', fa: 'مجموع جرم' },
  ph_target_lbl: { ar: 'نطاق الحموضة pH', en: 'Est. pH Window', fr: 'pH estimé', es: 'pH estimado', it: 'pH stimato', de: 'Geschätzter pH', ru: 'Оценка pH', zh: '预计 pH 范围', tr: 'Tahmini pH', fa: 'محدوده pH' },
  stability_score_lbl: { ar: 'مؤشر الثبات والأمان', en: 'Stability Index', fr: 'Indice de stabilité', es: 'Índice de estabilidad', it: 'Indice di stabilità', de: 'Stabilitätsindex', ru: 'Индекс стабильности', zh: '稳定性指数', tr: 'Stabilite Endeksi', fa: 'شاخص پایداری' },
  total_yield_lbl: { ar: 'وزن الدفعة الكلي', en: 'Total Batch Yield', fr: 'Rendement total', es: 'Rendimiento total', it: 'Resa totale lotto', de: 'Chargenausbeute', ru: 'Выход партии', zh: '总产量', tr: 'Toplam Üretim', fa: 'بازده کل دسته' },
  gravimetric_table: { ar: 'جدول الأوزان المخبرية (دقة 0.01 جم)', en: 'Gravimetric Batch Sheet (0.01g)', fr: 'Fiche de pesée (0,01 g)', es: 'Hoja de pesaje (0,01 g)', it: 'Scheda di pesatura (0,01 g)', de: 'Waagenblatt (0,01 g)', ru: 'Весовая карта (0,01 г)', zh: '克重称量表 (0.01g)', tr: 'Hassas Tartım Tablosu (0,01g)', fa: 'جدول توزین آزمایشگاهی (۰٫۰۱ گرم)' },
  col_ingredient: { ar: 'المادة / INCI', en: 'Ingredient / INCI', fr: 'Ingrédient / INCI', es: 'Ingrediente / INCI', it: 'Ingrediente / INCI', de: 'Inhaltsstoff / INCI', ru: 'Компонент / INCI', zh: '原料 / INCI', tr: 'Bileşen / INCI', fa: 'ماده / INCI' },
  col_phase: { ar: 'الطور', en: 'Phase', fr: 'Phase', es: 'Fase', it: 'Fase', de: 'Phase', ru: 'Фаза', zh: '相序', tr: 'Faz', fa: 'فاز' },
  col_pct: { ar: 'النسبة %', en: '% w/w', fr: '% m/m', es: '% p/p', it: '% p/p', de: '% Gew.', ru: '% масс.', zh: '占比 %', tr: '% Ağırlık', fa: 'درصد' },
  col_unit_g: { ar: 'للعبوة (جم)', en: 'Per Unit (g)', fr: 'Unitaire (g)', es: 'Unidad (g)', it: 'Unità (g)', de: 'Pro Stk (g)', ru: 'На шт. (г)', zh: '单瓶 (g)', tr: 'Birim (g)', fa: 'تک (گرم)' },
  col_batch_g: { ar: 'للدفعة (جم)', en: 'Batch (g)', fr: 'Lot (g)', es: 'Lote (g)', it: 'Lotto (g)', de: 'Charge (g)', ru: 'Партия (г)', zh: '整批 (g)', tr: 'Parti (g)', fa: 'کل (گرم)' },
  diagnostics_lbl: { ar: 'فحص السلامة والتوافق الجلدي', en: 'Preservation, Emulsion & Dermal Diagnostics', fr: 'Contrôle conservation, émulsion & dermique', es: 'Diagnóstico de conservación y emulsión', it: 'Diagnostica conservazione ed emulsione', de: 'Konservierungs- & Hautsicherheitsprüfung', ru: 'Проверка сохранности и дерматологии', zh: '防腐、乳化与皮肤安全诊断', tr: 'Koruyucu, Emülsiyon ve Cilt Güvenliği', fa: 'بررسی نگهداری، امولسیون و ایمنی پوستی' },
  inci_lbl: { ar: 'ترتيب ملصق المكونات التنازلي (INCI Declaration)', en: 'INCI Label Order (Descending %)', fr: 'Déclaration INCI (ordre décroissant)', es: 'Lista INCI (orden descendente)', it: 'Etichetta INCI (ordine decrescente)', de: 'INCI-Deklaration (absteigend)', ru: 'Декларация INCI (по убыванию)', zh: 'INCI 成分表排序（降序）', tr: 'INCI Etiket Sırası (Azalan)', fa: 'فهرست برچسب INCI (نزولی)' },
  cost_unit_lbl: { ar: 'تكلفة الخامات للعبوة', en: 'Raw Cost / Unit', fr: 'Coût / unité', es: 'Coste / unidad', it: 'Costo / unità', de: 'Rohstoffkosten / Stk', ru: 'Себестоимость / шт.', zh: '单瓶原料成本', tr: 'Birim Hammadde Maliyeti', fa: 'هزینه مواد هر عدد' },
  cost_batch_lbl: { ar: 'تكلفة الدفعة الكلية', en: 'Total Batch Cost', fr: 'Coût total du lot', es: 'Coste total del lote', it: 'Costo totale lotto', de: 'Gesamtchargenkosten', ru: 'Стоимость партии', zh: '总批次成本', tr: 'Toplam Parti Maliyeti', fa: 'هزینه کل دسته' },
  retail_suggest_lbl: { ar: 'سعر البيع المقترح للعميل', en: 'Suggested Atelier Retail', fr: 'Prix boutique conseillé', es: 'Precio sugerido', it: 'Prezzo consigliato', de: 'Empfohlener Verkaufspreis', ru: 'Рекомендуемая розница', zh: '建议零售价', tr: 'Önerilen Satış Fiyatı', fa: 'قیمت پیشنهادی فروش' },
  copy_spec_btn: { ar: 'نسخ بطاقة التصنيع و INCI', en: 'Copy Spec Sheet & INCI', fr: 'Copier la fiche & INCI', es: 'Copiar ficha e INCI', it: 'Copia scheda e INCI', de: 'Datenblatt & INCI kopieren', ru: 'Копировать техкарту', zh: '复制工艺单与 INCI', tr: 'Teknik Föy ve INCI Kopyala', fa: 'کپی کارت ساخت و INCI' },
  copied_btn: { ar: 'تم النسخ للحافظة', en: 'Copied to Clipboard', fr: 'Copié', es: 'Copiado', it: 'Copiato', de: 'Kopiert', ru: 'Скопировано', zh: '已复制', tr: 'Kopyalandı', fa: 'کپی شد' },
  bridge_perfume_btn: { ar: 'نقل العطر إلى حاسبة التراكيز', en: 'Send Scent Load to Perfume Lab', fr: 'Envoyer au calculateur de parfum', es: 'Enviar al laboratorio de perfumes', it: 'Invia al laboratorio profumi', de: 'Duftanteil ins Parfümlabor übertragen', ru: 'Передать аромат в калькулятор', zh: '将香精比例发送至香水实验室', tr: 'Kokuyu Parfüm Laboratuvarına Aktar', fa: 'انتقال عطر به ماشین‌حساب عطر' },
  audit_btn: { ar: 'تدقيق الثبات والمستحلب المخبري', en: 'Run Lab Stability Audit', fr: 'Audit de stabilité labo', es: 'Auditoría de estabilidad', it: 'Audit di stabilità', de: 'Labor-Stabilitätsprüfung', ru: 'Лабораторный аудит стабильности', zh: '运行实验室稳定性审计', tr: 'Laboratuvar Stabilite Denetimi', fa: 'بررسی تخصصی پایداری آزمایشگاه' },
  auditing_btn: { ar: 'جاري فحص التوازن والحفظ…', en: 'Auditing emulsion & pH…', fr: 'Analyse en cours…', es: 'Analizando…', it: 'Analisi in corso…', de: 'Prüfung läuft…', ru: 'Анализ…', zh: '正在审计配方…', tr: 'İnceleniyor…', fa: 'در حال بررسی…' },
  search_ing_ph: { ar: 'ابحث باسم المادة أو INCI (مثال: Niacinamide، سكوالين، أوليفم)…', en: 'Search ingredient or INCI (e.g. Niacinamide, Squalane, Olivem)…', fr: 'Rechercher un actif ou INCI…', es: 'Buscar ingrediente o INCI…', it: 'Cerca ingrediente o INCI…', de: 'Wirkstoff oder INCI suchen…', ru: 'Поиск компонента или INCI…', zh: '搜索成分或 INCI 名称…', tr: 'Bileşen veya INCI ara…', fa: 'جستجو با نام یا INCI…' },
  add_to_batch: { ar: 'إضافة للخلطة النشطة', en: 'Add to Active Batch', fr: 'Ajouter au lot actif', es: 'Añadir al lote', it: 'Aggiungi al lotto', de: 'Zur Charge hinzufügen', ru: 'Добавить в рецептуру', zh: '添加到当前配方', tr: 'Aktif Partiye Ekle', fa: 'افزودن به فرمول فعال' },
  load_recipe_btn: { ar: 'تحميل الوصفة في المعمل', en: 'Load into Workbench', fr: 'Charger dans l’atelier', es: 'Cargar en el taller', it: 'Carica in laboratorio', de: 'In Werkbank laden', ru: 'Загрузить в лабораторию', zh: '加载到配方工作台', tr: 'Tezgâha Yükle', fa: 'بارگذاری در آزمایشگاه' },
  modal_pick_ing: { ar: 'اختر مادة تجميلية لإضافتها إلى الخلطة', en: 'Select a Cosmetic Ingredient to Add', fr: 'Choisir un ingrédient cosmétique', es: 'Elegir ingrediente cosmético', it: 'Seleziona ingrediente cosmetico', de: 'Kosmetik-Rohstoff auswählen', ru: 'Выберите косметический компонент', zh: '选择要添加的护肤原料', tr: 'Eklenecek Kozmetik Bileşeni Seçin', fa: 'انتخاب ماده آرایشی برای افزودن' },
  audit_unavailable: { ar: 'يتطلب فحص التدقيق الذكي تفعيل مفتاح الخادم في البيئة؛ تم الاعتماد على الفحص الفيزيائي المباشر أعلاه.', en: 'Automated advisory requires a configured server key; direct physical stability diagnostics above remain active.', fr: 'L’audit avancé nécessite une clé serveur configurée ; les diagnostics directs ci-dessus restent actifs.', es: 'La auditoría avanzada requiere clave de servidor; el diagnóstico directo sigue activo.', it: 'L’audit richiede una chiave server configurata; la diagnostica diretta rimane attiva.', de: 'Die Laborprüfung erfordert einen konfigurierten Serverschlüssel; die direkte Stabilitätsprüfung bleibt aktiv.', ru: 'Для углублённого аудита нужен ключ сервера; прямая диагностика выше активна.', zh: '智能配方审计需要配置服务端密钥；上方物理稳定性校验持续可用。', tr: 'Gelişmiş denetim sunucu anahtarı gerektirir; yukarıdaki doğrudan kontroller aktiftir.', fa: 'تحلیل پیشرفته نیازمند کلید پیکربندی‌شده سرور است؛ سنجش مستقیم فوق فعال است.' },
  temp_cold: { ar: 'تحضير على البارد', en: 'Cold Process', fr: 'À froid', es: 'En frío', it: 'A freddo', de: 'Kaltverarbeitung', ru: 'Холодный процесс', zh: '冷配工艺', tr: 'Soğuk İşlem', fa: 'فرآیند سرد' },
  temp_hot: { ar: 'استحلاب ساخن', en: 'Hot Process', fr: 'À chaud', es: 'En caliente', it: 'A caldo', de: 'Heißemulsion', ru: 'Горячий процесс', zh: '热乳化工艺', tr: 'Sıcak Emülsiyon', fa: 'امولسیون گرم' },
  tab_iso: { ar: 'معايير ISO 22716 والسلامة', en: 'ISO 22716 Quality & Safety', fr: 'Normes ISO 22716 & BPF', es: 'Normas ISO 22716 y GMP', it: 'Standard ISO 22716 & GMP', de: 'ISO 22716 Qualität & GMP', ru: 'Стандарты ISO 22716', zh: 'ISO 22716 质量与安全规范', tr: 'ISO 22716 Kalite ve Güvenlik', fa: 'استاندارد ISO 22716 و ایمنی' },
  iso_section_title: { ar: 'منظومة الجودة والسلامة العالمية ISO 22716:2007 لمستحضرات التجميل والعطور', en: 'ISO 22716:2007 Cosmetics & Perfumery Global GMP Compliance', fr: 'Conformité Mondiale BPF ISO 22716:2007 Cosmétiques & Parfums', es: 'Cumplimiento Global GMP ISO 22716:2007 Cosmética y Perfumería', it: 'Conformità Globale GMP ISO 22716:2007 Cosmetici e Profumi', de: 'Globale ISO 22716:2007 GMP-Konformität für Kosmetik & Parfüm', ru: 'Международный стандарт GMP ISO 22716:2007', zh: 'ISO 22716:2007 全球化妆品与香水 GMP 规范', tr: 'Küresel ISO 22716:2007 Kozmetik ve Parfüm GMP Uyumu', fa: 'انطباق جهانی GMP ISO 22716:2007 آرایشی و عطرسازی' },
  iso_section_sub: { ar: 'تقييم فوري للتركيبة النشطة وفق معايير ISO 17516 و ISO 11930 و ISO 16128 و IFRA 51، مع قائمة تدقيق تفاعلية لبنود التصنيع الجيد (§3–§17) وإصدار سجل التشغيلة.', en: 'Live formula compliance across ISO 17516, ISO 11930 PET, ISO 16128 & IFRA 51st, paired with an interactive ISO 22716 (§3–§17) GMP audit and Batch Release Dossier.', fr: 'Évaluation en direct selon ISO 17516, ISO 11930, ISO 16128 et IFRA 51e, avec audit BPF (§3–§17) et dossier de libération de lot.', es: 'Evaluación en vivo según ISO 17516, ISO 11930, ISO 16128 e IFRA 51, con auditoría GMP (§3–§17) y registro de lote.', it: 'Valutazione live secondo ISO 17516, ISO 11930, ISO 16128 e IFRA 51, con audit GMP (§3–§17) e dossier di rilascio lotto.', de: 'Live-Prüfung nach ISO 17516, ISO 11930, ISO 16128 & IFRA 51 sowie interaktives GMP-Audit (§3–§17) und Chargendossier.', ru: 'Живая проверка формулы по ISO 17516, ISO 11930, ISO 16128 и IFRA 51 с интерактивным аудитом GMP (§3–§17).', zh: '结合 ISO 17516、ISO 11930、ISO 16128 与 IFRA 第51修正案的实时配方合规检验与 §3–§17 GMP 审核。', tr: 'ISO 17516, ISO 11930, ISO 16128 ve IFRA 51 canlı formül uygunluğu ve etkileşimli GMP (§3–§17) denetimi.', fa: 'ارزیابی زنده فرمول بر اساس ISO 17516، ISO 11930، ISO 16128 و IFRA 51 همراه با چک‌لیست تعاملی GMP.' },
  iso_readiness_lbl: { ar: 'جاهزية تدقيق ISO 22716', en: 'ISO 22716 GMP Readiness', fr: 'Maturité BPF ISO 22716', es: 'Preparación GMP ISO 22716', it: 'Prontezza GMP ISO 22716', de: 'ISO 22716 GMP-Reifegrad', ru: 'Готовность ISO 22716', zh: 'ISO 22716 GMP 就绪率', tr: 'ISO 22716 GMP Hazırlık', fa: 'آمادگی ممیزی ISO 22716' },
  iso_natural_idx_lbl: { ar: 'مؤشر الأصل الطبيعي ISO 16128', en: 'ISO 16128 Natural Origin', fr: 'Origine naturelle ISO 16128', es: 'Origen natural ISO 16128', it: 'Origine naturale ISO 16128', de: 'ISO 16128 Naturanteil', ru: 'Натуральность ISO 16128', zh: 'ISO 16128 天然来源指数', tr: 'ISO 16128 Doğal Köken', fa: 'شاخص منشا طبیعی ISO 16128' },
  iso_ifra_cat_lbl: { ar: 'التصنيف العطري والجلدي', en: 'IFRA Dermal Category', fr: 'Catégorie dermique IFRA', es: 'Categoría dérmica IFRA', it: 'Categoria dermica IFRA', de: 'IFRA-Hautkategorie', ru: 'Категория IFRA', zh: 'IFRA 皮肤接触分类', tr: 'IFRA Dermal Kategori', fa: 'رده‌بندی پوستی IFRA' },
  iso_micro_cat_lbl: { ar: 'تصنيف المخاطرة الميكروبية', en: 'Microbial Risk Class', fr: 'Risque microbiologique', es: 'Riesgo microbiológico', it: 'Rischio microbiologico', de: 'Mikrobiologisches Risiko', ru: 'Микробиологический класс', zh: '微生物风险等级', tr: 'Mikrobiyal Risk Sınıfı', fa: 'کلاس ریسک میکروبی' },
  iso_micro_exempt: { ar: 'ISO 29621 (معفى — لامائي/كحولي)', en: 'ISO 29621 (Low-Risk Anhydrous)', fr: 'ISO 29621 (Faible risque anhydre)', es: 'ISO 29621 (Bajo riesgo anhidro)', it: 'ISO 29621 (Basso rischio anidro)', de: 'ISO 29621 (Geringes Risiko)', ru: 'ISO 29621 (Низкий риск)', zh: 'ISO 29621（无水低风险豁免）', tr: 'ISO 29621 (Düşük Riskli Susuz)', fa: 'ISO 29621 (کم‌ریسک بدون آب)' },
  iso_micro_cat2: { ar: 'ISO 17516 الفئة 2 (≤ 1000 CFU/g)', en: 'ISO 17516 Cat. 2 (≤ 1000 CFU/g)', fr: 'ISO 17516 Cat. 2 (≤ 1000 UFC/g)', es: 'ISO 17516 Cat. 2 (≤ 1000 UFC/g)', it: 'ISO 17516 Cat. 2 (≤ 1000 UFC/g)', de: 'ISO 17516 Kat. 2 (≤ 1000 KBE/g)', ru: 'ISO 17516 Кат. 2 (≤ 1000 КОЕ/г)', zh: 'ISO 17516 第2类 (≤ 1000 CFU/g)', tr: 'ISO 17516 Kat. 2 (≤ 1000 CFU/g)', fa: 'ISO 17516 رده ۲ (≤ ۱۰۰۰ CFU/g)' },
  iso_critical_open_lbl: { ar: 'بنود حرجة قيد الاستيفاء', en: 'Open Critical Clauses', fr: 'Clauses critiques ouvertes', es: 'Cláusulas críticas abiertas', it: 'Clausole critiche aperte', de: 'Offene kritische Punkte', ru: 'Открытые критичные пункты', zh: '未关闭关键条款', tr: 'Açık Kritik Maddeler', fa: 'بندهای بحرانی باز' },
  iso_batch_checks_lbl: { ar: 'الفحص المعياري الفوري للتركيبة النشطة', en: 'Live Formula ISO & IFRA Compliance Matrix', fr: 'Conformité en direct de la formule active', es: 'Cumplimiento en vivo de la fórmula activa', it: 'Conformità live della formula attiva', de: 'Live-Prüfung der aktiven Rezeptur', ru: 'Проверка активной рецептуры', zh: '当前配方实时合规校验', tr: 'Aktif Formül Canlı Uygunluk Kontrolü', fa: 'بررسی استاندارد زنده فرمول فعال' },
  iso_fix_in_workbench: { ar: 'تعديل التركيبة في المعمل', en: 'Adjust Formula in Workbench', fr: 'Ajuster dans l’atelier', es: 'Ajustar en el taller', it: 'Modifica in laboratorio', de: 'In Werkbank anpassen', ru: 'Изменить в лаборатории', zh: '在工作台调整配方', tr: 'Tezgâhta Düzenle', fa: 'اصلاح در آزمایشگاه' },
  iso_domains_title: { ar: 'محاور مواصفة ISO 22716 الخمسة', en: '5 Core ISO 22716 GMP Pillars', fr: 'Les 5 piliers BPF ISO 22716', es: '5 Pilares GMP ISO 22716', it: '5 Pilastri GMP ISO 22716', de: '5 Kernbereiche ISO 22716', ru: '5 разделов ISO 22716', zh: 'ISO 22716 五大核心支柱', tr: '5 Temel ISO 22716 Alanı', fa: '۵ محور اصلی ISO 22716' },
  iso_checklist_lbl: { ar: 'قائمة التدقيق التفاعلية للتصنيع الجيد (§3–§17)', en: 'Interactive GMP Audit Checklist (§3–§17)', fr: 'Liste d’audit BPF interactive (§3–§17)', es: 'Lista de verificación GMP (§3–§17)', it: 'Checklist Audit GMP (§3–§17)', de: 'Interaktive GMP-Checkliste (§3–§17)', ru: 'Интерактивный чек-лист GMP (§3–§17)', zh: '交互式 GMP 审核清单 (§3–§17)', tr: 'Etkileşimli GMP Denetim Listesi (§3–§17)', fa: 'چک‌لیست تعاملی ممیزی GMP (§3–§17)' },
  iso_filter_all: { ar: 'جميع البنود', en: 'All Clauses', fr: 'Toutes les clauses', es: 'Todas las cláusulas', it: 'Tutte le clausole', de: 'Alle Punkte', ru: 'Все пункты', zh: '全部条款', tr: 'Tüm Maddeler', fa: 'همه بندها' },
  iso_filter_perfume: { ar: 'نطاق العطور والزيوت فقط', en: 'Perfumery Scope Only', fr: 'Périmètre parfums seul', es: 'Solo perfumería', it: 'Solo profumeria', de: 'Nur Parfümerie', ru: 'Только парфюмерия', zh: '仅限香水范围', tr: 'Yalnızca Parfümeri', fa: 'فقط عطر و اسانس' },
  iso_mark_all_btn: { ar: 'اعتماد البنود الظاهرة', en: 'Mark Visible Passed', fr: 'Valider la sélection', es: 'Aprobar visibles', it: 'Approva visibili', de: 'Sichtbare bestätigen', ru: 'Отметить выполненным', zh: '全部标记通过', tr: 'Görünürleri Onayla', fa: 'تایید موارد نمایش‌داده‌شده' },
  iso_reset_audit_btn: { ar: 'إعادة تعيين التدقيق', en: 'Reset Audit', fr: 'Réinitialiser', es: 'Reiniciar auditoría', it: 'Ripristina audit', de: 'Zurücksetzen', ru: 'Сбросить аудит', zh: '重置审核', tr: 'Denetimi Sıfırla', fa: 'بازنشانی ممیزی' },
  iso_status_passed: { ar: 'مستوفى', en: 'Passed', fr: 'Conforme', es: 'Aprobado', it: 'Conforme', de: 'Erfüllt', ru: 'Выполнено', zh: '已通过', tr: 'Uygun', fa: 'تایید شده' },
  iso_status_pending: { ar: 'قيد المراجعة', en: 'Pending', fr: 'En attente', es: 'Pendiente', it: 'In attesa', de: 'Ausstehend', ru: 'Ожидает', zh: '待审核', tr: 'Beklemede', fa: 'در انتظار' },
  iso_status_action: { ar: 'يتطلب إجراء CAPA', en: 'Action / CAPA', fr: 'Action CAPA', es: 'Acción CAPA', it: 'Azione CAPA', de: 'CAPA nötig', ru: 'Требует CAPA', zh: '需整改 CAPA', tr: 'CAPA Gerekli', fa: 'نیازمند CAPA' },
  iso_severity_critical: { ar: 'حرج', en: 'Critical', fr: 'Critique', es: 'Crítico', it: 'Critico', de: 'Kritisch', ru: 'Критичный', zh: '关键项', tr: 'Kritik', fa: 'بحرانی' },
  iso_severity_major: { ar: 'رئيسي', en: 'Major', fr: 'Majeur', es: 'Mayor', it: 'Maggiore', de: 'Wichtig', ru: 'Основной', zh: '主要项', tr: 'Önemli', fa: 'اصلی' },
  iso_limits_title: { ar: 'جدول الحدود القياسية العالمية (ISO & IFRA)', en: 'Global Microbiological, Stability & IFRA Thresholds', fr: 'Seuils mondiaux ISO microbiologie, stabilité & IFRA', es: 'Límites globales ISO de microbiología, estabilidad e IFRA', it: 'Limiti globali ISO microbiologia, stabilità e IFRA', de: 'Globale ISO- & IFRA-Grenzwerte', ru: 'Глобальные нормы ISO и IFRA', zh: '全球 ISO 微生物、稳定性与 IFRA 限值表', tr: 'Küresel ISO ve IFRA Sınır Değerleri', fa: 'جدول حدود استاندارد جهانی ISO و IFRA' },
  iso_limits_sub: { ar: 'المرجع المخبري المعتمد للإفراج عن تشغيلات التجميل والعطور', en: 'Accredited QA release acceptance limits per cosmetic batch', fr: 'Critères d’acceptation CQ par lot cosmétique', es: 'Criterios de aceptación CC por lote cosmético', it: 'Criteri di accettazione CQ per lotto cosmetico', de: 'Freigabekriterien für jede Kosmetikcharge', ru: 'Критерии приёмки ОТК для каждой партии', zh: '每批次放行检验参考限值', tr: 'Her parti için onaylı kalite kontrol sınırları', fa: 'معیارهای پذیرش کنترل کیفیت برای هر بچ' },
  iso_bmr_title: { ar: 'بطاقة الإفراج وسجل التشغيلة (BMR / COA)', en: 'Batch Release & Quality Dossier (BMR / COA)', fr: 'Dossier de libération de lot (BMR / COA)', es: 'Registro de liberación de lote (BMR / COA)', it: 'Dossier di rilascio lotto (BMR / COA)', de: 'Chargenfreigabe-Dossier (BMR / COA)', ru: 'Паспорт партии и выпуска (BMR / COA)', zh: '批次放行记录与质量档案 (BMR / COA)', tr: 'Parti Serbest Bırakma Dosyası (BMR / COA)', fa: 'سند ترخیص دسته و گزارش کیفیت (BMR / COA)' },
  iso_lot_lbl: { ar: 'رقم التشغيلة (Batch Lot)', en: 'Batch Lot Code', fr: 'Numéro de lot', es: 'Código de lote', it: 'Codice lotto', de: 'Chargennummer', ru: 'Номер партии', zh: '生产批号', tr: 'Parti Kodu', fa: 'کد دسته (Lot)' },
  iso_qa_lbl: { ar: 'اسم مسؤول الجودة / المصمّم', en: 'QA Reviewer / Formulator', fr: 'Responsable CQ / Formulateur', es: 'Revisor de calidad', it: 'Responsabile CQ', de: 'QS-Prüfer / Formulierer', ru: 'Инженер ОТК', zh: '质量审核人 / 配方师', tr: 'Kalite Sorumlusu', fa: 'مسئول کیفیت / فرمولاتور' },
  iso_pao_lbl: { ar: 'فترة الصلاحية بعد الفتح (PAO)', en: 'Period After Opening (PAO)', fr: 'Période après ouverture (PAO)', es: 'Período tras apertura (PAO)', it: 'PAO (dopo apertura)', de: 'Verwendungsdauer (PAO)', ru: 'Срок после вскрытия (PAO)', zh: '开封后保质期 (PAO)', tr: 'Açıldıktan Sonraki Ömür (PAO)', fa: 'دوره مصرف پس از باز شدن (PAO)' },
  iso_copy_dossier_btn: { ar: 'نسخ ملف مطابقة ISO 22716 و BMR', en: 'Copy ISO 22716 Release Dossier', fr: 'Copier le dossier ISO 22716', es: 'Copiar expediente ISO 22716', it: 'Copia dossier ISO 22716', de: 'ISO 22716 Dossier kopieren', ru: 'Копировать отчёт ISO 22716', zh: '复制 ISO 22716 放行报告', tr: 'ISO 22716 Raporunu Kopyala', fa: 'کپی پرونده انطباق ISO 22716' },
  iso_copied_dossier_btn: { ar: 'تم نسخ ملف ISO 22716 للحافظة', en: 'ISO 22716 Dossier Copied', fr: 'Dossier ISO copié', es: 'Expediente ISO copiado', it: 'Dossier ISO copiato', de: 'ISO-Dossier kopiert', ru: 'Отчёт ISO скопирован', zh: '已复制 ISO 22716 报告', tr: 'ISO Dosyası Kopyalandı', fa: 'پرونده ISO کپی شد' },
  iso_workbench_shortcut: { ar: 'مراجعة معايير ISO 22716 للتركيبة', en: 'Inspect ISO 22716 Compliance', fr: 'Vérifier conformité ISO 22716', es: 'Revisar cumplimiento ISO 22716', it: 'Verifica conformità ISO 22716', de: 'ISO 22716 Konformität prüfen', ru: 'Проверить ISO 22716', zh: '查看 ISO 22716 合规报告', tr: 'ISO 22716 Uygunluğunu İncele', fa: 'بررسی استاندارد ISO 22716' },
  iso_passed_toast: { ar: 'تم اعتماد جميع بنود ISO 22716 الظاهرة في السجل', en: 'Marked visible ISO 22716 clauses as passed', fr: 'Clauses ISO 22716 validées', es: 'Cláusulas ISO 22716 aprobadas', it: 'Clausole ISO 22716 approvate', de: 'Sichtbare ISO-Punkte bestätigt', ru: 'Пункты ISO 22716 подтверждены', zh: '已确认当前可见的 ISO 22716 条款', tr: 'Görünür ISO 22716 maddeleri onaylandı', fa: 'تمام بندهای نمایش‌داده‌شده تایید شدند' },
  iso_reset_toast: { ar: 'تمت إعادة تعيين قائمة تدقيق ISO 22716', en: 'ISO 22716 audit checklist reset', fr: 'Audit ISO 22716 réinitialisé', es: 'Auditoría ISO 22716 reiniciada', it: 'Checklist ISO 22716 ripristinata', de: 'ISO-Checkliste zurückgesetzt', ru: 'Чек-лист ISO 22716 сброшен', zh: '已重置 ISO 22716 审核清单', tr: 'ISO 22716 denetim listesi sıfırlandı', fa: 'چک‌لیست ISO 22716 بازنشانی شد' },
  tab_simulators: { ar: 'محاكيات المختبر التفاعلية', en: 'Lab Simulators', fr: 'Simulateurs labo', es: 'Simuladores lab', it: 'Simulatori lab', de: 'Laborsimulatoren', ru: 'Симуляторы', zh: '研发实验室模拟', tr: 'Lab Simülatörleri', fa: 'شبیه‌سازهای آزمایشگاه' },
  tab_supplies: { ar: 'المعدات، الأدوات والعبوات', en: 'Lab Gear & Packaging', fr: 'Équipements & Flacons', es: 'Equipos y Envases', it: 'Attrezzature & Flaconi', de: 'Laborgeräte & Gebinde', ru: 'Оборудование и тара', zh: '仪器耗材与包材', tr: 'Ekipman ve Ambalaj', fa: 'تجهیزات، ابزار و بسته‌بندی' },
  sim_workbench_shortcut: { ar: 'اختبار الخلطة في المحاكيات (HLB / pH / 45°C)', en: 'Run HLB, pH & 45°C Simulators', fr: 'Tester en simulateurs HLB / pH', es: 'Probar en simuladores HLB / pH', it: 'Testa in simulatori HLB / pH', de: 'HLB-, pH- & 45°C-Simulatoren', ru: 'Запустить симуляторы', zh: '进入 HLB / pH / 稳定性实验室', tr: 'HLB, pH ve Kabin Simülatörleri', fa: 'آزمایش در شبیه‌سازهای HLB / pH' },
  pack_cost_summary: { ar: 'تكلفة الوحدة مع العبوة المختارة', en: 'Finished COGS (Formula + Vessel)', fr: 'Coût fini (Formule + Flacon)', es: 'Coste acabado (+ Envase)', it: 'Costo finito (+ Flacone)', de: 'Stückkosten (+ Gebinde)', ru: 'Итоговая себестоимость', zh: '成品单瓶总成本（含包材）', tr: 'Birim Maliyet (+ Ambalaj)', fa: 'بهای تمام‌شده با ظرف' },
} satisfies Record<string, LText>;

const ISO_AUDIT_STORAGE_KEY = 'sham_cosmetics_iso22716_audit_v1';
const LAB_GEAR_STORAGE_KEY = 'sham_cosmetics_lab_gear_v1';

const LUXURY_EASE = [0.22, 1, 0.36, 1] as const;
const SPRING_SOFT = { type: 'spring' as const, stiffness: 360, damping: 28, mass: 0.8 };

export const CosmeticsStudio: React.FC<CosmeticsStudioProps> = ({
  currentLang = 'ar',
  currencyCode = 'SAR',
  onShowToast,
  onTransferFragranceToCalculator,
  onNavigate,
}) => {
  const L = makeT(currentLang, S);
  const isRtl = isRTL(currentLang);

  const [subView, setSubView] = useState<'workbench' | 'simulators' | 'supplies' | 'ingredients' | 'recipes' | 'iso22716'>('workbench');
  const [selectedCategory, setSelectedCategory] = useState<CosmeticCategory>('hydrating_cream');
  const [targetSkin, setTargetSkin] = useState<SkinProfile>('dry');
  const [formulaTitle, setFormulaTitle] = useState<string>(
    isRtl ? COSMETIC_PRESETS[1].nameAr : COSMETIC_PRESETS[1].nameEn,
  );
  const [unitWeightG, setUnitWeightG] = useState<number>(50);
  const [unitCount, setUnitCount] = useState<number>(10);
  const [lines, setLines] = useState<CosmeticFormulaLine[]>(COSMETIC_PRESETS[1].lines);
  const [copiedSpec, setCopiedSpec] = useState<boolean>(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);

  // Ingredients encyclopedia filters
  const [ingSearch, setIngSearch] = useState<string>('');
  const [ingPhaseFilter, setIngPhaseFilter] = useState<'all' | 'A' | 'B' | 'C'>('all');
  const [ingSkinFilter, setIngSkinFilter] = useState<SkinProfile>('all');

  // Optional AI stability audit state
  const [auditLoading, setAuditLoading] = useState<boolean>(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [auditResult, setAuditResult] = useState<CosmeticAdviseResult | null>(null);

  // ISO 22716 GMP audit state & BMR dossier fields
  const [isoStates, setIsoStates] = useState<Record<string, AuditItemState>>(() => {
    const defaults: Record<string, AuditItemState> = {};
    for (const item of ISO_22716_CHECKLIST) {
      defaults[item.id] = 'pending';
    }
    try {
      const saved = typeof window !== 'undefined' ? window.localStorage.getItem(ISO_AUDIT_STORAGE_KEY) : null;
      if (saved) {
        const parsed = JSON.parse(saved) as Record<string, unknown>;
        for (const item of ISO_22716_CHECKLIST) {
          const val = parsed[item.id];
          if (val === 'passed' || val === 'pending' || val === 'action_needed') {
            defaults[item.id] = val;
          }
        }
      }
    } catch {
      // Ignore malformed storage
    }
    return defaults;
  });
  const [isoDomainFilter, setIsoDomainFilter] = useState<'all' | IsoDomainId>('all');
  const [isoPerfumeOnly, setIsoPerfumeOnly] = useState<boolean>(false);
  const [batchLotCode, setBatchLotCode] = useState<string>('SHAM-ISO-2601');
  const [qaReviewer, setQaReviewer] = useState<string>('');
  const [paoMonths, setPaoMonths] = useState<6 | 12 | 24>(12);
  const [copiedDossier, setCopiedDossier] = useState<boolean>(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(ISO_AUDIT_STORAGE_KEY, JSON.stringify(isoStates));
    } catch {
      // Ignore storage quota issues
    }
  }, [isoStates]);

  // Integrated lab equipment kit & active vessel selection
  const [selectedEquipmentIds, setSelectedEquipmentIds] = useState<string[]>(() => {
    const fallback = [
      'precision_balance_001g',
      'digital_ph_meter_kit',
      'borosilicate_beaker_set',
      'ipa_70_sanitizer',
      'nitrile_gloves_box',
    ];
    try {
      const saved = typeof window !== 'undefined' ? window.localStorage.getItem(LAB_GEAR_STORAGE_KEY) : null;
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.filter((x): x is string => typeof x === 'string');
      }
    } catch {
      // Ignore malformed storage
    }
    return fallback;
  });
  const [selectedPackagingId, setSelectedPackagingId] = useState<string>('pack_frosted_jar_50g');

  useEffect(() => {
    try {
      window.localStorage.setItem(LAB_GEAR_STORAGE_KEY, JSON.stringify(selectedEquipmentIds));
    } catch {
      // Ignore storage quota issues
    }
  }, [selectedEquipmentIds]);

  const result = useMemo(
    () =>
      calculateCosmeticBatch({
        category: selectedCategory,
        targetSkin,
        unitWeightG,
        unitCount,
        lines,
      }),
    [selectedCategory, targetSkin, unitWeightG, unitCount, lines],
  );

  const labBudget = useMemo(
    () =>
      calculateLabEquipmentAndPackagingBudget({
        selectedEquipmentIds,
        selectedPackagingId,
        unitCount,
      }),
    [selectedEquipmentIds, selectedPackagingId, unitCount],
  );

  const isoEval = useMemo(
    () =>
      evaluateIso22716Batch({
        category: selectedCategory,
        targetSkin,
        result,
        checklistStates: isoStates,
      }),
    [selectedCategory, targetSkin, result, isoStates],
  );

  const handleToggleEquipment = (id: string) => {
    setSelectedEquipmentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const filteredIsoChecklist = useMemo(
    () =>
      ISO_22716_CHECKLIST.filter((item) => {
        if (isoDomainFilter !== 'all' && item.domain !== isoDomainFilter) return false;
        if (isoPerfumeOnly && !item.appliesToPerfume) return false;
        return true;
      }),
    [isoDomainFilter, isoPerfumeOnly],
  );

  const handleLoadPreset = (preset: CosmeticPreset) => {
    setSelectedCategory(preset.category);
    setTargetSkin(preset.targetSkin);
    setFormulaTitle(pickArEn(currentLang, preset.nameAr, preset.nameEn));
    setUnitWeightG(preset.unitWeightG);
    setLines(preset.lines.map((l) => ({ ...l })));
    setAuditResult(null);
    setAuditError(null);
    setSubView('workbench');
    onShowToast?.(
      isRtl
        ? `تم تحميل تركيبة «${preset.nameAr}» في معمل التجميل`
        : `Loaded «${preset.nameEn}» into Cosmetics Workbench`,
    );
  };

  const handleCategorySwitch = (catId: CosmeticCategory) => {
    const matchingPreset = COSMETIC_PRESETS.find((p) => p.category === catId);
    if (matchingPreset) {
      handleLoadPreset(matchingPreset);
    } else {
      setSelectedCategory(catId);
    }
  };

  const handleLinePercentChange = (ingredientId: string, nextVal: number) => {
    const clamped = Math.max(0, Math.min(100, Number.isFinite(nextVal) ? nextVal : 0));
    setLines((prev) =>
      prev.map((l) => (l.ingredientId === ingredientId ? { ...l, percent: clamped } : l)),
    );
  };

  const handleRemoveLine = (ingredientId: string) => {
    setLines((prev) => prev.filter((l) => l.ingredientId !== ingredientId));
  };

  const handleAddIngredient = (ingredientId: string) => {
    const meta = COSMETIC_INGREDIENT_MAP[ingredientId];
    if (!meta) return;
    setLines((prev) => {
      const exists = prev.some((l) => l.ingredientId === ingredientId);
      if (exists) {
        return prev.map((l) =>
          l.ingredientId === ingredientId
            ? { ...l, percent: Math.min(meta.recommendedMax, +(l.percent + 1).toFixed(1)) }
            : l,
        );
      }
      const next = [...prev, { ingredientId, percent: Math.min(meta.defaultPct, 4) }];
      return next;
    });
    setIsAddModalOpen(false);
    setSubView('workbench');
    onShowToast?.(
      isRtl
        ? `تمت إضافة «${meta.nameAr}» (${meta.inci}) إلى الخلطة`
        : `Added «${meta.nameEn}» (${meta.inci}) to batch`,
    );
  };

  const handleBalanceTo100 = () => {
    setLines((prev) => normalizeLinesTo100(prev, selectedCategory));
    onShowToast?.(
      isRtl ? 'تمت موازنة حامل القاعدة لتكتمل التركيبة 100.00%' : 'Carrier base auto-balanced to 100.00%',
    );
  };

  const handleCopySpec = async () => {
    const txt = buildCosmeticSpecText(result, formulaTitle, isRtl ? 'ar' : 'en');
    try {
      await navigator.clipboard.writeText(txt);
      setCopiedSpec(true);
      onShowToast?.(L('copied_btn'));
      setTimeout(() => setCopiedSpec(false), 2400);
    } catch {
      setCopiedSpec(false);
    }
  };

  const handleSetIsoItemState = (itemId: string, nextState: AuditItemState) => {
    setIsoStates((prev) => ({ ...prev, [itemId]: nextState }));
  };

  const handleMarkVisibleIsoPassed = () => {
    setIsoStates((prev) => {
      const next = { ...prev };
      for (const item of filteredIsoChecklist) {
        next[item.id] = 'passed';
      }
      return next;
    });
    onShowToast?.(L('iso_passed_toast'));
  };

  const handleResetIsoAudit = () => {
    const clean: Record<string, AuditItemState> = {};
    for (const item of ISO_22716_CHECKLIST) {
      clean[item.id] = 'pending';
    }
    setIsoStates(clean);
    onShowToast?.(L('iso_reset_toast'));
  };

  const handleCopyIsoDossier = async () => {
    const txt = buildIso22716AuditDossierText({
      formulaTitle,
      batchLot: batchLotCode,
      qaReviewer,
      paoMonths,
      result,
      evaluation: isoEval,
      lang: isRtl ? 'ar' : 'en',
    });
    try {
      await navigator.clipboard.writeText(txt);
      setCopiedDossier(true);
      onShowToast?.(L('iso_copied_dossier_btn'));
      setTimeout(() => setCopiedDossier(false), 2400);
    } catch {
      setCopiedDossier(false);
    }
  };

  const handleBridgeToPerfumeCalc = () => {
    if (!onTransferFragranceToCalculator) return;
    const isHairOrMist = selectedCategory === 'botanical_mist' || selectedCategory === 'hair_perfume';
    const concType: ConcentrationType =
      selectedCategory === 'makhmariya_balm'
        ? 'oil_pure'
        : isHairOrMist
        ? 'mist'
        : 'custom';
    onTransferFragranceToCalculator({
      title: `${formulaTitle} (${isRtl ? 'الشق العطري' : 'Fragrance Accord'})`,
      concentrationPercent: Math.max(0.5, Math.min(40, Number(result.fragrancePercent.toFixed(1)) || 2)),
      concentrationType: concType,
      bottleVolumeMl: Math.max(10, Math.min(250, Math.round(unitWeightG))),
      notes: `${isRtl ? 'منقول من قسم التجميل' : 'Transferred from Cosmetics Studio'} — INCI: ${result.inciListDescending.slice(0, 6).join(', ')}`,
    });
  };

  const handleRunStabilityAudit = async () => {
    setAuditLoading(true);
    setAuditError(null);
    try {
      const payload = {
        formulaTitle,
        category: selectedCategory,
        targetSkin,
        language: currentLang,
        estimatedPh: `${result.estimatedPhMin}–${result.estimatedPhMax}`,
        ingredients: result.rows.map((r) => ({
          name: isRtl ? r.ingredient.nameAr : r.ingredient.nameEn,
          inci: r.ingredient.inci,
          phase: r.ingredient.phase,
          percent: r.percent,
        })),
      };
      const res = await fetch('/api/ai/cosmetic-advise', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data?.advice) {
        if (data?.code === 'MISSING_API_KEY' || res.status === 503) {
          setAuditError(L('audit_unavailable'));
        } else {
          setAuditError(data?.error || L('audit_unavailable'));
        }
        return;
      }
      setAuditResult(data.advice);
    } catch {
      setAuditError(L('audit_unavailable'));
    } finally {
      setAuditLoading(false);
    }
  };

  const filteredIngredients = useMemo(() => {
    const q = ingSearch.trim().toLowerCase();
    return COSMETIC_INGREDIENTS.filter((ing) => {
      if (ingPhaseFilter !== 'all' && ing.phase !== ingPhaseFilter) return false;
      if (ingSkinFilter !== 'all' && !ing.skinSuitability.includes(ingSkinFilter)) return false;
      if (!q) return true;
      return (
        ing.nameAr.toLowerCase().includes(q) ||
        ing.nameEn.toLowerCase().includes(q) ||
        ing.inci.toLowerCase().includes(q) ||
        ing.roleAr.toLowerCase().includes(q) ||
        ing.roleEn.toLowerCase().includes(q)
      );
    });
  }, [ingSearch, ingPhaseFilter, ingSkinFilter]);

  const phaseAWidth = Math.min(100, Math.max(0, result.phaseAPercent));
  const phaseBWidth = Math.min(100 - phaseAWidth, Math.max(0, result.phaseBPercent));
  const phaseCWidth = Math.min(100 - phaseAWidth - phaseBWidth, Math.max(0, result.phaseCPercent));

  const presetImages: Record<string, string> = {
    damask_rose_serum: cosmeticSerumImg,
    velvet_shea_cream: cosmeticCreamImg,
    royal_oud_makhmariya: cosmeticCreamImg,
    cashmere_body_lotion: cosmeticCreamImg,
    argan_hair_perfume: cosmeticSerumImg,
    botanical_rose_mist: perfumeMistImg,
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-8" dir={isRtl ? 'rtl' : 'ltr'}>
        {/* ===================== ZONE 1: COSMETIC ATELIER MASTHEAD ===================== */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: LUXURY_EASE }}
          className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-[#fdfbf7] via-white to-[#f6efe3] border border-amber-900/15 shadow-lg"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center p-6 sm:p-8 lg:p-10">
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center gap-2 text-xs font-bold text-amber-800">
                <Sparkles className="w-4 h-4 text-amber-600" />
                <span>{L('eyebrow')}</span>
              </div>

              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold font-serif-luxury text-stone-950 leading-tight">
                {L('title')}
              </h1>

              <p className="text-sm text-stone-600 leading-relaxed max-w-2xl">
                {L('subtitle')}
              </p>

              {/* Calibrated Unboxed Laboratory Telemetry Strip */}
              <div className="pt-2 grid grid-cols-2 sm:grid-cols-4 gap-4 border-t border-amber-900/10">
                <div>
                  <div className="text-[11px] font-semibold text-stone-500">{L('mass_sum_lbl')}</div>
                  <div
                    className={`text-lg font-mono tabular-nums font-extrabold transition-colors duration-200 ${
                      result.isBalanced ? 'text-emerald-800' : 'text-rose-700'
                    }`}
                  >
                    {result.totalPercent.toFixed(1)}%
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold text-stone-500">{L('ph_target_lbl')}</div>
                  <div className="text-lg font-mono tabular-nums font-extrabold text-stone-900">
                    {result.estimatedPhMin}–{result.estimatedPhMax}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold text-stone-500">{L('stability_score_lbl')}</div>
                  <div
                    className={`text-lg font-mono tabular-nums font-extrabold transition-colors duration-200 ${
                      result.stabilityScore >= 85
                        ? 'text-emerald-800'
                        : result.stabilityScore >= 65
                        ? 'text-amber-700'
                        : 'text-rose-700'
                    }`}
                  >
                    {result.stabilityScore}/100
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-semibold text-stone-500">{L('total_yield_lbl')}</div>
                  <div className="text-lg font-mono tabular-nums font-extrabold text-stone-900">
                    {result.totalBatchGrams.toFixed(0)} g
                  </div>
                </div>
              </div>

              {/* Sub-View Switcher with Shared Spring Layout Pill */}
              <div className="pt-2 flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'workbench' as const, icon: FlaskConical, label: L('tab_workbench'), count: null },
                    { id: 'simulators' as const, icon: Gauge, label: L('tab_simulators'), count: 4 },
                    { id: 'supplies' as const, icon: Wrench, label: L('tab_supplies'), count: COSMETIC_LAB_SUPPLIES.length },
                    { id: 'ingredients' as const, icon: BookOpen, label: L('tab_ingredients'), count: COSMETIC_INGREDIENTS.length },
                    { id: 'recipes' as const, icon: Layers, label: L('tab_recipes'), count: COSMETIC_PRESETS.length },
                    { id: 'iso22716' as const, icon: ClipboardCheck, label: L('tab_iso'), count: ISO_22716_CHECKLIST.length },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = subView === tab.id;
                  return (
                    <motion.button
                      key={tab.id}
                      type="button"
                      onClick={() => setSubView(tab.id)}
                      whileTap={{ scale: 0.97 }}
                      className={`relative px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 border cursor-pointer transition-colors whitespace-nowrap ${
                        active
                          ? 'text-amber-200 border-stone-900'
                          : 'bg-white text-stone-700 border-stone-200 hover:border-amber-400'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="cosmetics-subtab-pill"
                          transition={SPRING_SOFT}
                          className="absolute inset-0 rounded-xl bg-stone-950 shadow-sm"
                        />
                      )}
                      <span className="relative z-10 flex items-center gap-2">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{tab.label}</span>
                        {tab.count !== null && (
                          <span className="font-mono text-[10px] opacity-75">({tab.count})</span>
                        )}
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            </div>

            {/* Right Editorial Photography Duo */}
            <div className="lg:col-span-5 grid grid-cols-2 gap-3">
              <motion.div
                whileHover={{ y: -4, scale: 1.02 }}
                transition={SPRING_SOFT}
                className="group rounded-2xl overflow-hidden border border-amber-900/15 shadow-sm bg-stone-100 aspect-[4/3]"
              >
                <img
                  src={cosmeticCreamImg}
                  alt={isRtl ? 'كريم ومستحلب تجميلي فاخر' : 'Artisanal cosmetic emulsion cream jar'}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              </motion.div>
              <motion.div
                whileHover={{ y: -4, scale: 1.02 }}
                transition={SPRING_SOFT}
                className="group rounded-2xl overflow-hidden border border-amber-900/15 shadow-sm bg-stone-100 aspect-[4/3]"
              >
                <img
                  src={cosmeticSerumImg}
                  alt={isRtl ? 'سيروم زجاجي كهرماني بالورد الدمشقي' : 'Amber botanical skincare serum dropper'}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              </motion.div>
              <div className="col-span-2 rounded-2xl bg-stone-950 text-stone-100 p-4 border border-amber-500/30 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-amber-300 truncate">{L('preset_strip_lbl')}</div>
                  <div className="text-xs text-stone-300 truncate mt-0.5">{formulaTitle}</div>
                </div>
                <motion.button
                  type="button"
                  onClick={handleCopySpec}
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.96 }}
                  className="shrink-0 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-[11px] flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  {copiedSpec ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedSpec ? L('copied_btn') : L('copy_spec_btn')}</span>
                </motion.button>
              </div>
            </div>
          </div>
        </motion.section>

        {/* ===================== SUB-VIEW CHOREOGRAPHY ===================== */}
        <AnimatePresence mode="wait">
          {/* ===================== VIEW 1: FORMULATION WORKBENCH ===================== */}
          {subView === 'workbench' && (
            <motion.div
              key="workbench"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.28, ease: LUXURY_EASE }}
              className="space-y-6"
            >
              {/* Quick-Load Preset Selector */}
              <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <span className="text-xs font-bold text-stone-800 flex items-center gap-1.5">
                    <Beaker className="w-4 h-4 text-amber-700" />
                    <span>{L('preset_strip_lbl')}</span>
                  </span>
                  <span className="text-[11px] text-stone-500 font-mono">
                    {COSMETIC_PRESETS.length} GMP
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {COSMETIC_PRESETS.map((preset, idx) => {
                    const isSelected = selectedCategory === preset.category && formulaTitle === pickArEn(currentLang, preset.nameAr, preset.nameEn);
                    return (
                      <motion.button
                        key={preset.id}
                        type="button"
                        onClick={() => handleLoadPreset(preset)}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.3, delay: idx * 0.04, ease: LUXURY_EASE }}
                        whileHover={{ y: -3, scale: 1.015 }}
                        whileTap={{ scale: 0.985 }}
                        className={`group text-start p-3 rounded-xl border transition-colors cursor-pointer flex items-center gap-3 ${
                          isSelected
                            ? 'bg-amber-50/90 border-amber-500 shadow-xs'
                            : 'bg-stone-50/60 border-stone-200 hover:border-amber-300 hover:bg-white'
                        }`}
                      >
                        <img
                          src={presetImages[preset.id] || cosmeticCreamImg}
                          alt={pickArEn(currentLang, preset.nameAr, preset.nameEn)}
                          className="w-11 h-11 rounded-lg object-cover shrink-0 border border-stone-200 transition-transform duration-300 group-hover:scale-105"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-stone-900 truncate">
                            {pickArEn(currentLang, preset.nameAr, preset.nameEn)}
                          </div>
                          <div className="text-[11px] text-stone-500 font-mono tabular-nums truncate mt-0.5">
                            {preset.unitWeightG} g · pH {preset.targetPhMin}–{preset.targetPhMax}
                          </div>
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN: Controls, Archetype, Phase Editor */}
            <div className="lg:col-span-7 space-y-5">
              {/* Batch & Category Controls */}
              <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs space-y-5">
                <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                  <h2 className="text-sm font-bold text-stone-950 flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4 text-amber-700" />
                    <span>{L('batch_settings')}</span>
                  </h2>
                </div>

                {/* Product Archetype Buttons */}
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-2">
                    {L('archetype_lbl')}
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {COSMETIC_CATEGORIES.map((cat) => (
                      <motion.button
                        key={cat.id}
                        type="button"
                        onClick={() => handleCategorySwitch(cat.id)}
                        whileHover={{ y: -2 }}
                        whileTap={{ scale: 0.97 }}
                        className={`px-3 py-2 rounded-xl text-xs font-semibold border text-start transition-colors cursor-pointer ${
                          selectedCategory === cat.id
                            ? 'bg-stone-900 text-amber-200 border-stone-900 shadow-xs'
                            : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                        }`}
                      >
                        <div className="truncate">{pickArEn(currentLang, cat.nameAr, cat.nameEn)}</div>
                        <div className="text-[10px] font-mono opacity-75 mt-0.5">
                          IFRA ≤ {cat.dermalMaxPct}%
                        </div>
                      </motion.button>
                    ))}
                  </div>
                </div>

                {/* Skin / Hair Profile + Inputs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      {L('formula_title_lbl')}
                    </label>
                    <input
                      type="text"
                      value={formulaTitle}
                      onChange={(e) => setFormulaTitle(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-stone-50 text-xs font-semibold text-stone-900 focus:outline-none focus:border-amber-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      {L('skin_profile_lbl')}
                    </label>
                    <select
                      value={targetSkin}
                      onChange={(e) => setTargetSkin(e.target.value as SkinProfile)}
                      className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-stone-50 text-xs font-semibold text-stone-900 focus:outline-none focus:border-amber-700"
                    >
                      <option value="all">{L('skin_all')}</option>
                      <option value="dry">{L('skin_dry')}</option>
                      <option value="oily">{L('skin_oily')}</option>
                      <option value="sensitive">{L('skin_sensitive')}</option>
                      <option value="combination">{L('skin_combination')}</option>
                      <option value="hair">{L('skin_hair')}</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between text-xs font-semibold text-stone-700 mb-1">
                      <span>{L('unit_weight_lbl')}</span>
                      <span className="font-mono tabular-nums text-amber-800">{unitWeightG} g</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={250}
                      step={5}
                      value={unitWeightG}
                      onChange={(e) => setUnitWeightG(Number(e.target.value))}
                      className="w-full accent-amber-700 cursor-pointer"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-xs font-semibold text-stone-700 mb-1">
                      <span>{L('batch_count_lbl')}</span>
                      <span className="font-mono tabular-nums text-amber-800">{unitCount}</span>
                    </div>
                    <input
                      type="number"
                      min={1}
                      max={2000}
                      value={unitCount}
                      onChange={(e) => setUnitCount(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full px-3 py-1.5 rounded-xl border border-stone-200 bg-stone-50 text-xs font-mono tabular-nums text-stone-900 focus:outline-none focus:border-amber-700"
                    />
                  </div>
                </div>
              </div>

              {/* Phase Ingredient Editor */}
              <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
                  <h2 className="text-sm font-bold text-stone-950 flex items-center gap-2">
                    <Scale className="w-4 h-4 text-amber-700" />
                    <span>{L('phases_editor_lbl')}</span>
                  </h2>

                  <div className="flex flex-wrap items-center gap-2">
                    {!result.isBalanced && (
                      <button
                        type="button"
                        onClick={handleBalanceTo100}
                        className="px-3 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 text-[11px] font-bold border border-amber-300 cursor-pointer transition-colors"
                      >
                        {L('balance_btn')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsAddModalOpen(true)}
                      className="px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-amber-900 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5 text-amber-300" />
                      <span>{L('add_ing_btn')}</span>
                    </button>
                  </div>
                </div>

                {/* Calibrated Phase Ratio SVG Bar */}
                <div className="space-y-2">
                  <svg
                    viewBox="0 0 100 5"
                    preserveAspectRatio="none"
                    className="w-full h-3 rounded-full overflow-hidden bg-stone-100"
                    role="img"
                    aria-label={L('phases_editor_lbl')}
                  >
                    <motion.rect
                      x={0}
                      y={0}
                      height={5}
                      fill="#0284c7"
                      initial={false}
                      animate={{ width: phaseAWidth }}
                      transition={SPRING_SOFT}
                    />
                    <motion.rect
                      y={0}
                      height={5}
                      fill="#d97706"
                      initial={false}
                      animate={{ x: phaseAWidth, width: phaseBWidth }}
                      transition={SPRING_SOFT}
                    />
                    <motion.rect
                      y={0}
                      height={5}
                      fill="#059669"
                      initial={false}
                      animate={{ x: phaseAWidth + phaseBWidth, width: phaseCWidth }}
                      transition={SPRING_SOFT}
                    />
                  </svg>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-stone-600">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-sky-600 inline-block" />
                      {L('phase_a_lbl')}: {result.phaseAPercent.toFixed(1)}%
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-amber-600 inline-block" />
                      {L('phase_b_lbl')}: {result.phaseBPercent.toFixed(1)}%
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
                      {L('phase_c_lbl')}: {result.phaseCPercent.toFixed(1)}%
                    </span>
                  </div>
                </div>

                {/* Rows Editor */}
                <div className="space-y-2.5">
                  <AnimatePresence initial={false}>
                    {lines.map((line) => {
                      const meta = COSMETIC_INGREDIENT_MAP[line.ingredientId];
                      if (!meta) return null;
                      const phaseBadgeColor =
                        meta.phase === 'A'
                          ? 'bg-sky-50 text-sky-900 border-sky-200'
                          : meta.phase === 'B'
                          ? 'bg-amber-50 text-amber-900 border-amber-200'
                          : 'bg-emerald-50 text-emerald-900 border-emerald-200';
                      return (
                        <motion.div
                          key={line.ingredientId}
                          layout
                          initial={{ opacity: 0, y: 8, scale: 0.98 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, x: isRtl ? 20 : -20, scale: 0.95 }}
                          transition={{ duration: 0.22, ease: LUXURY_EASE }}
                          className="p-3 rounded-xl border border-stone-200/90 bg-stone-50/70 flex flex-col sm:flex-row sm:items-center gap-3"
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold border ${phaseBadgeColor}`}>
                                {meta.phase}
                              </span>
                              <span className="text-xs font-bold text-stone-900 truncate">
                                {pickArEn(currentLang, meta.nameAr, meta.nameEn)}
                              </span>
                            </div>
                            <div className="text-[11px] text-stone-500 font-mono mt-0.5 truncate">
                              {meta.inci} · {meta.recommendedMin}–{meta.recommendedMax}%
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <input
                              type="range"
                              min={0}
                              max={Math.max(meta.recommendedMax, 80)}
                              step={0.1}
                              value={line.percent}
                              onChange={(e) => handleLinePercentChange(line.ingredientId, Number(e.target.value))}
                              aria-label={pickArEn(currentLang, meta.nameAr, meta.nameEn)}
                              className="w-24 sm:w-28 accent-amber-700 cursor-pointer"
                            />
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step={0.1}
                              value={line.percent}
                              onChange={(e) => handleLinePercentChange(line.ingredientId, Number(e.target.value))}
                              className="w-16 px-2 py-1 rounded-lg border border-stone-200 bg-white text-xs font-mono tabular-nums text-end text-stone-900"
                            />
                            <span className="text-[11px] text-stone-500 font-mono">%</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveLine(line.ingredientId)}
                              className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
                              aria-label="Remove"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Telemetry, Batch Table, Safety, Cost, Bridges & Advisor */}
            <div className="lg:col-span-5 space-y-5">
              {/* Gravimetric Production Sheet */}
              <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs space-y-4">
                <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                  <h2 className="text-sm font-bold text-stone-950 flex items-center gap-2">
                    <Droplets className="w-4 h-4 text-amber-700" />
                    <span>{L('gravimetric_table')}</span>
                  </h2>
                  <span className="text-[11px] font-mono tabular-nums font-bold text-amber-800">
                    {result.fragranceDropsPerUnit} {isRtl ? 'قطرة عطر/عبوة' : 'scent drops/unit'}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-stone-200 text-stone-500 text-[11px]">
                        <th className="py-2 text-start font-semibold">{L('col_ingredient')}</th>
                        <th className="py-2 text-center font-semibold">{L('col_phase')}</th>
                        <th className="py-2 text-end font-semibold">{L('col_pct')}</th>
                        <th className="py-2 text-end font-semibold">{L('col_unit_g')}</th>
                        <th className="py-2 text-end font-semibold">{L('col_batch_g')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {result.rows.map((row) => (
                        <tr key={row.ingredient.id} className="hover:bg-stone-50/80">
                          <td className="py-2 pe-2">
                            <div className="font-semibold text-stone-900">
                              {pickArEn(currentLang, row.ingredient.nameAr, row.ingredient.nameEn)}
                            </div>
                            <div className="text-[10px] font-mono text-stone-500">{row.ingredient.inci}</div>
                          </td>
                          <td className="py-2 text-center font-mono font-bold text-stone-600">
                            {row.ingredient.phase}
                          </td>
                          <td className="py-2 text-end font-mono tabular-nums text-stone-800">
                            {row.percent.toFixed(1)}%
                          </td>
                          <td className="py-2 text-end font-mono tabular-nums font-bold text-stone-950">
                            {row.gramsPerUnit.toFixed(2)}
                          </td>
                          <td className="py-2 text-end font-mono tabular-nums text-amber-800 font-semibold">
                            {row.gramsTotalBatch.toFixed(1)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Economic Snapshot */}
                <div className="pt-3 border-t border-stone-100 space-y-2.5">
                  <div className="grid grid-cols-3 gap-3 text-center bg-stone-50 rounded-xl p-3">
                    <div>
                      <div className="text-[10px] text-stone-500">{L('cost_unit_lbl')}</div>
                      <div className="text-sm font-mono tabular-nums font-bold text-stone-900 mt-0.5">
                        {result.unitCostSar.toFixed(2)} {currencyCode}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-stone-500">{L('cost_batch_lbl')}</div>
                      <div className="text-sm font-mono tabular-nums font-bold text-stone-900 mt-0.5">
                        {result.totalCostSar.toFixed(2)} {currencyCode}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-stone-500">{L('retail_suggest_lbl')}</div>
                      <div className="text-sm font-mono tabular-nums font-bold text-emerald-800 mt-0.5">
                        {result.suggestedRetailSar} {currencyCode}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSubView('supplies')}
                    className="w-full px-3 py-2 rounded-xl bg-amber-50/70 hover:bg-amber-100/70 border border-amber-200/80 flex items-center justify-between text-[11px] cursor-pointer transition-colors"
                  >
                    <span className="font-semibold text-stone-700 truncate">{L('pack_cost_summary')}</span>
                    <span className="font-mono tabular-nums font-bold text-amber-900 shrink-0">
                      {(result.unitCostSar + labBudget.packagingUnitSar).toFixed(2)} {currencyCode}
                    </span>
                  </button>
                </div>
              </div>

              {/* Preservation, Emulsion & Dermal Diagnostics */}
              <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs space-y-3">
                <h2 className="text-sm font-bold text-stone-950 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  <span>{L('diagnostics_lbl')}</span>
                </h2>

                <div className="space-y-2.5">
                  <AnimatePresence initial={false}>
                    {result.diagnostics.map((d) => {
                      const tone =
                        d.level === 'pass'
                          ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                          : d.level === 'caution'
                          ? 'bg-amber-50/80 border-amber-300 text-amber-950'
                          : 'bg-rose-50 border-rose-300 text-rose-950';
                      const Icon =
                        d.level === 'pass'
                          ? CheckCircle2
                          : d.level === 'caution'
                          ? AlertTriangle
                          : ShieldAlert;
                      return (
                        <motion.div
                          key={d.id}
                          layout
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.2, ease: LUXURY_EASE }}
                          className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${tone}`}
                        >
                          <Icon className="w-4 h-4 shrink-0 mt-0.5" />
                          <div className="space-y-0.5">
                            <div className="font-bold">{pickArEn(currentLang, d.titleAr, d.titleEn)}</div>
                            <div className="text-[11px] opacity-90 leading-relaxed">
                              {pickArEn(currentLang, d.detailAr, d.detailEn)}
                            </div>
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>

                {/* INCI Declaration */}
                <div className="pt-2">
                  <div className="text-[11px] font-bold text-stone-700 mb-1">{L('inci_lbl')}</div>
                  <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 text-[11px] font-mono text-stone-700 leading-relaxed">
                    {result.inciListDescending.join(', ') || '—'}
                  </div>
                </div>

                {/* Action Bridges */}
                <div className="pt-2 flex flex-col gap-2">
                  <motion.button
                    type="button"
                    onClick={handleRunStabilityAudit}
                    disabled={auditLoading || result.rows.length === 0}
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.985 }}
                    className="w-full py-2.5 px-4 rounded-xl bg-stone-950 hover:bg-stone-800 disabled:opacity-50 text-amber-300 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{auditLoading ? L('auditing_btn') : L('audit_btn')}</span>
                  </motion.button>

                  <motion.button
                    type="button"
                    onClick={() => setSubView('simulators')}
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.985 }}
                    className="w-full py-2.5 px-4 rounded-xl bg-stone-100 hover:bg-amber-50/80 text-stone-950 border border-stone-200 hover:border-amber-400 font-bold text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Gauge className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>{L('sim_workbench_shortcut')}</span>
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-amber-800">4 Labs</span>
                  </motion.button>

                  <motion.button
                    type="button"
                    onClick={() => setSubView('iso22716')}
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.985 }}
                    className="w-full py-2.5 px-4 rounded-xl bg-stone-50 hover:bg-amber-50/70 text-stone-900 border border-stone-200 hover:border-amber-400 font-bold text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <ClipboardCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>{L('iso_workbench_shortcut')}</span>
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-amber-800">
                      ISO 22716 · {isoEval.auditSummary.readinessPct}%
                    </span>
                  </motion.button>

                  {onTransferFragranceToCalculator && (
                    <motion.button
                      type="button"
                      onClick={handleBridgeToPerfumeCalc}
                      whileHover={{ scale: 1.01 }}
                      whileTap={{ scale: 0.985 }}
                      className="w-full py-2.5 px-4 rounded-xl bg-amber-800 hover:bg-amber-900 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      <span>{L('bridge_perfume_btn')}</span>
                      {isRtl ? <ArrowLeft className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
                    </motion.button>
                  )}
                </div>

                <AnimatePresence>
                  {auditError && (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900"
                    >
                      {auditError}
                    </motion.div>
                  )}

                  {auditResult && (
                    <motion.div
                      initial={{ opacity: 0, y: 10, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.3, ease: LUXURY_EASE }}
                      className="p-4 rounded-xl bg-gradient-to-br from-stone-900 to-stone-950 text-stone-100 border border-amber-500/40 space-y-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-amber-300">
                          {L('stability_score_lbl')}: {auditResult.stabilityScore}/100
                        </span>
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-200">
                          {auditResult.stabilityVerdict}
                        </span>
                      </div>
                      <p className="text-[11px] text-stone-300 leading-relaxed">{auditResult.textureForecast}</p>
                      <p className="text-[11px] text-stone-300 leading-relaxed border-t border-stone-800 pt-2">
                        {auditResult.mixingProtocol}
                      </p>
                      {auditResult.adjustments.length > 0 && (
                        <div className="space-y-1.5 pt-1 border-t border-stone-800">
                          {auditResult.adjustments.map((adj, idx) => (
                            <div key={idx} className="text-[11px] text-stone-200">
                              <span className="font-mono font-bold text-amber-400">[{adj.phase}] </span>
                              <span className="font-bold">{adj.title}: </span>
                              <span className="text-stone-400">{adj.rationale}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
            </motion.div>
          )}

          {/* ===================== VIEW 2: ACTIVES & INCI CATALOG ===================== */}
          {subView === 'ingredients' && (
            <motion.section
              key="ingredients"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.28, ease: LUXURY_EASE }}
              className="space-y-5"
            >
              <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-2xs flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-stone-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
                  <input
                    type="text"
                    value={ingSearch}
                    onChange={(e) => setIngSearch(e.target.value)}
                    placeholder={L('search_ing_ph')}
                    className="w-full ps-10 pe-4 py-2.5 rounded-xl border border-stone-200 bg-stone-50 text-xs text-stone-900 focus:outline-none focus:border-amber-700"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(['all', 'A', 'B', 'C'] as const).map((ph) => (
                    <motion.button
                      key={ph}
                      type="button"
                      onClick={() => setIngPhaseFilter(ph)}
                      whileTap={{ scale: 0.96 }}
                      className={`px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                        ingPhaseFilter === ph
                          ? 'bg-stone-900 text-amber-200 border-stone-900'
                          : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                      }`}
                    >
                      {ph === 'all' ? L('skin_all') : `${L('col_phase')} ${ph}`}
                    </motion.button>
                  ))}

                  <select
                    value={ingSkinFilter}
                    onChange={(e) => setIngSkinFilter(e.target.value as SkinProfile)}
                    className="px-3 py-2 rounded-xl border border-stone-200 bg-stone-50 text-xs font-semibold text-stone-800"
                  >
                    <option value="all">{L('skin_all')}</option>
                    <option value="dry">{L('skin_dry')}</option>
                    <option value="oily">{L('skin_oily')}</option>
                    <option value="sensitive">{L('skin_sensitive')}</option>
                    <option value="combination">{L('skin_combination')}</option>
                    <option value="hair">{L('skin_hair')}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <AnimatePresence mode="popLayout">
                  {filteredIngredients.map((ing, idx) => (
                    <motion.article
                      key={ing.id}
                      layout
                      initial={{ opacity: 0, scale: 0.96, y: 10 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.94 }}
                      transition={{ duration: 0.25, delay: Math.min(idx * 0.025, 0.2), ease: LUXURY_EASE }}
                      whileHover={{ y: -4 }}
                      className="bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs hover:border-amber-400 hover:shadow-md transition-colors flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                          <span className="font-bold text-amber-800">
                            {L('col_phase')} {ing.phase} · {ing.solubility.toUpperCase()}
                          </span>
                          <span className="text-stone-500 tabular-nums">
                            pH {ing.optimalPhMin}–{ing.optimalPhMax}
                          </span>
                        </div>

                        <div>
                          <h3 className="text-sm font-bold text-stone-950">
                            {pickArEn(currentLang, ing.nameAr, ing.nameEn)}
                          </h3>
                          <div className="text-[11px] font-mono text-stone-500 mt-0.5">{ing.inci}</div>
                        </div>

                        <p className="text-xs text-stone-600 leading-relaxed">
                          {pickArEn(currentLang, ing.roleAr, ing.roleEn)}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono tabular-nums font-semibold text-stone-700">
                          {ing.recommendedMin}–{ing.recommendedMax}%
                        </span>
                        <motion.button
                          type="button"
                          onClick={() => handleAddIngredient(ing.id)}
                          whileTap={{ scale: 0.95 }}
                          className="px-3 py-1.5 rounded-lg bg-amber-800 hover:bg-amber-900 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{L('add_to_batch')}</span>
                        </motion.button>
                      </div>
                    </motion.article>
                  ))}
                </AnimatePresence>
              </div>
            </motion.section>
          )}

          {/* ===================== VIEW 3: CURATED RECIPES & GMP PROTOCOL ===================== */}
          {subView === 'recipes' && (
            <motion.section
              key="recipes"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.28, ease: LUXURY_EASE }}
              className="grid grid-cols-1 md:grid-cols-2 gap-6"
            >
              {COSMETIC_PRESETS.map((preset, idx) => {
                const batchPreview = calculateCosmeticBatch({
                  category: preset.category,
                  targetSkin: preset.targetSkin,
                  unitWeightG: preset.unitWeightG,
                  unitCount: 10,
                  lines: preset.lines,
                });
                const steps = isRtl ? preset.protocolAr : preset.protocolEn;
                const isCold = preset.mixingTempC <= 30;
                return (
                  <motion.article
                    key={preset.id}
                    initial={{ opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.38, delay: Math.min(idx * 0.06, 0.3), ease: LUXURY_EASE }}
                    whileHover={{ y: -5 }}
                    className="group bg-white rounded-3xl border border-stone-200 overflow-hidden shadow-xs hover:shadow-lg hover:border-amber-400/70 transition-shadow flex flex-col justify-between"
                  >
                    <div>
                      <div className="relative aspect-[16/9] bg-stone-100 overflow-hidden">
                        <img
                          src={presetImages[preset.id] || cosmeticCreamImg}
                          alt={pickArEn(currentLang, preset.nameAr, preset.nameEn)}
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                        <div className="absolute bottom-3 inset-x-3 bg-stone-950/85 backdrop-blur-xs text-white px-3.5 py-2 rounded-xl flex items-center justify-between text-[11px] font-mono tabular-nums">
                          <span className="flex items-center gap-1.5 text-amber-300 font-bold">
                            <Thermometer className="w-3.5 h-3.5" />
                            <span>
                              {isCold ? L('temp_cold') : `${L('temp_hot')} (${preset.mixingTempC}°C)`}
                            </span>
                          </span>
                          <span>
                            {preset.unitWeightG} g · pH {preset.targetPhMin}–{preset.targetPhMax}
                          </span>
                        </div>
                      </div>

                      <div className="p-5 space-y-3">
                        <div>
                          <h3 className="text-base font-bold font-serif-luxury text-stone-950">
                            {pickArEn(currentLang, preset.nameAr, preset.nameEn)}
                          </h3>
                          <p className="text-xs text-stone-600 mt-1">
                            {pickArEn(currentLang, preset.subtitleAr, preset.subtitleEn)}
                          </p>
                        </div>

                        <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/70 text-xs text-amber-950">
                          {pickArEn(currentLang, preset.fragranceNoteAr, preset.fragranceNoteEn)}
                        </div>

                        <ol className="space-y-1.5 text-xs text-stone-700 list-decimal list-inside">
                          {steps.map((step, i) => (
                            <li key={i} className="leading-relaxed">{step}</li>
                          ))}
                        </ol>
                      </div>
                    </div>

                    <div className="px-5 py-4 bg-stone-50 border-t border-stone-100 flex items-center justify-between gap-3">
                      <div className="text-xs font-mono tabular-nums text-stone-600">
                        {L('cost_unit_lbl')}: <strong className="text-stone-950">{batchPreview.unitCostSar.toFixed(2)} {currencyCode}</strong>
                      </div>
                      <motion.button
                        type="button"
                        onClick={() => handleLoadPreset(preset)}
                        whileHover={{ scale: 1.03 }}
                        whileTap={{ scale: 0.96 }}
                        className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-amber-900 text-white text-xs font-bold cursor-pointer transition-colors"
                      >
                        {L('load_recipe_btn')}
                      </motion.button>
                    </div>
                  </motion.article>
                );
              })}
            </motion.section>
          )}
          {/* ===================== VIEW 4: ISO 22716 QUALITY & SAFETY STANDARDS ===================== */}
          {subView === 'iso22716' && (
            <motion.section
              key="iso22716"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.28, ease: LUXURY_EASE }}
              className="space-y-6"
            >
              {/* ISO 22716 Clinical Header & Unboxed Telemetry Strip */}
              <div className="bg-white rounded-3xl border border-stone-200 p-6 shadow-2xs space-y-5">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                  <div className="space-y-1.5 max-w-3xl">
                    <div className="flex items-center gap-2 text-xs font-mono font-bold text-amber-800">
                      <Award className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>ISO 22716:2007 · ISO 17516 · ISO 11930 · ISO 16128 · IFRA 51st</span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-extrabold font-serif-luxury text-stone-950">
                      {L('iso_section_title')}
                    </h2>
                    <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                      {L('iso_section_sub')}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSubView('workbench')}
                    className="self-start lg:self-auto px-4 py-2.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-900 text-xs font-bold flex items-center gap-2 border border-stone-200 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                  >
                    <FlaskConical className="w-4 h-4 text-amber-700" />
                    <span>{L('iso_fix_in_workbench')}</span>
                  </button>
                </div>

                <div className="pt-4 border-t border-stone-100 grid grid-cols-2 lg:grid-cols-4 gap-5">
                  <div>
                    <div className="text-[11px] font-semibold text-stone-500">{L('iso_readiness_lbl')}</div>
                    <div
                      className={`text-xl font-mono tabular-nums font-extrabold mt-0.5 ${
                        isoEval.auditSummary.readinessPct >= 80
                          ? 'text-emerald-800'
                          : isoEval.auditSummary.readinessPct >= 40
                          ? 'text-amber-700'
                          : 'text-stone-900'
                      }`}
                    >
                      {isoEval.auditSummary.readinessPct}%{' '}
                      <span className="text-xs font-normal text-stone-500">
                        ({isoEval.auditSummary.passedCount}/{isoEval.auditSummary.totalCount})
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-semibold text-stone-500">{L('iso_critical_open_lbl')}</div>
                    <div
                      className={`text-xl font-mono tabular-nums font-extrabold mt-0.5 ${
                        isoEval.auditSummary.criticalBlockers === 0 ? 'text-emerald-800' : 'text-rose-700'
                      }`}
                    >
                      {isoEval.auditSummary.criticalBlockers}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-semibold text-stone-500">{L('iso_natural_idx_lbl')}</div>
                    <div className="text-xl font-mono tabular-nums font-extrabold text-stone-950 mt-0.5">
                      {isoEval.naturalOriginIndexPct.toFixed(1)}%
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-semibold text-stone-500">{L('iso_micro_cat_lbl')}</div>
                    <div className="text-xs font-mono font-bold text-stone-900 mt-1">
                      {isoEval.microbialCategory === 'anhydrous_low_risk'
                        ? L('iso_micro_exempt')
                        : L('iso_micro_cat2')}
                    </div>
                    <div className="text-[11px] font-mono text-stone-500 mt-0.5 truncate">
                      {isoEval.ifraCategory}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* LEFT COLUMN: Live Formula Compliance + 5 Domains + Interactive GMP Audit */}
                <div className="lg:col-span-7 space-y-5">
                  {/* Live Active Formula Compliance Matrix */}
                  <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
                      <h3 className="text-sm font-bold text-stone-950 flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                        <span>{L('iso_batch_checks_lbl')}</span>
                      </h3>
                      <span className="text-[11px] font-mono text-stone-500 truncate max-w-xs">
                        {formulaTitle}
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {isoEval.checks.map((chk) => {
                        const tone =
                          chk.status === 'compliant'
                            ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                            : chk.status === 'attention'
                            ? 'bg-amber-50/80 border-amber-300 text-amber-950'
                            : 'bg-rose-50 border-rose-300 text-rose-950';
                        const Icon =
                          chk.status === 'compliant'
                            ? CheckCircle2
                            : chk.status === 'attention'
                            ? AlertTriangle
                            : ShieldAlert;
                        return (
                          <div
                            key={chk.id}
                            className={`p-3.5 rounded-xl border text-xs flex items-start gap-3 ${tone}`}
                          >
                            <Icon className="w-4 h-4 shrink-0 mt-0.5" />
                            <div className="space-y-1 min-w-0">
                              <div className="text-[11px] font-mono font-bold opacity-80">
                                {chk.standardCode}
                              </div>
                              <div className="font-bold text-xs">
                                {pickArEn(currentLang, chk.titleAr, chk.titleEn)}
                              </div>
                              <p className="text-[11px] opacity-90 leading-relaxed">
                                {pickArEn(currentLang, chk.detailAr, chk.detailEn)}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 5 ISO 22716 Pillars SVG Progress Strip */}
                  <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs space-y-4">
                    <h3 className="text-sm font-bold text-stone-950 flex items-center gap-2 border-b border-stone-100 pb-3">
                      <Layers className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>{L('iso_domains_title')}</span>
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {isoEval.auditSummary.domains.map((dom) => {
                        const selected = isoDomainFilter === dom.id;
                        return (
                          <button
                            key={dom.id}
                            type="button"
                            onClick={() =>
                              setIsoDomainFilter((prev) => (prev === dom.id ? 'all' : dom.id))
                            }
                            className={`text-start p-3 rounded-xl border cursor-pointer transition-colors space-y-2 ${
                              selected
                                ? 'bg-amber-50/90 border-amber-500'
                                : 'bg-stone-50/60 border-stone-200 hover:border-amber-300'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                              <span className="font-bold text-amber-800">{dom.clauseRange}</span>
                              <span className="font-bold text-stone-800">
                                {dom.passed}/{dom.total} · {dom.percent}%
                              </span>
                            </div>
                            <div className="text-xs font-bold text-stone-900 leading-snug">
                              {pickArEn(currentLang, dom.titleAr, dom.titleEn)}
                            </div>
                            <svg
                              viewBox="0 0 100 4"
                              preserveAspectRatio="none"
                              className="w-full h-1.5 rounded-full overflow-hidden bg-stone-200"
                              aria-hidden="true"
                            >
                              <rect
                                x={0}
                                y={0}
                                width={Math.max(0, Math.min(100, dom.percent))}
                                height={4}
                                fill={dom.percent === 100 ? '#047857' : '#b45309'}
                              />
                            </svg>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Interactive ISO 22716 Audit Checklist */}
                  <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-3">
                      <h3 className="text-sm font-bold text-stone-950 flex items-center gap-2">
                        <ClipboardCheck className="w-4 h-4 text-amber-700 shrink-0" />
                        <span>{L('iso_checklist_lbl')}</span>
                      </h3>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleMarkVisibleIsoPassed}
                          className="px-3 py-1.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{L('iso_mark_all_btn')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleResetIsoAudit}
                          className="px-3 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 text-[11px] font-bold flex items-center gap-1.5 border border-stone-200 cursor-pointer transition-colors whitespace-nowrap"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>{L('iso_reset_audit_btn')}</span>
                        </button>
                      </div>
                    </div>

                    {/* Domain & Perfume Scope Filters */}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsoDomainFilter('all')}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors whitespace-nowrap ${
                          isoDomainFilter === 'all'
                            ? 'bg-stone-900 text-amber-200 border-stone-900'
                            : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                        }`}
                      >
                        {L('iso_filter_all')} ({ISO_22716_CHECKLIST.length})
                      </button>
                      {ISO_22716_DOMAINS.map((dom) => (
                        <button
                          key={dom.id}
                          type="button"
                          onClick={() => setIsoDomainFilter(dom.id)}
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-mono font-bold border cursor-pointer transition-colors whitespace-nowrap ${
                            isoDomainFilter === dom.id
                              ? 'bg-stone-900 text-amber-200 border-stone-900'
                              : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                          }`}
                        >
                          {dom.clauseRange}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setIsoPerfumeOnly((v) => !v)}
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors whitespace-nowrap ${
                          isoPerfumeOnly
                            ? 'bg-amber-800 text-white border-amber-800'
                            : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                        }`}
                      >
                        {L('iso_filter_perfume')}
                      </button>
                    </div>

                    {/* Checklist Rows */}
                    <div className="space-y-3">
                      {filteredIsoChecklist.map((item) => {
                        const state = isoStates[item.id] ?? 'pending';
                        const rowBorder =
                          state === 'passed'
                            ? 'border-emerald-200 bg-emerald-50/35'
                            : state === 'action_needed'
                            ? 'border-rose-200 bg-rose-50/40'
                            : 'border-stone-200 bg-stone-50/60';
                        return (
                          <div
                            key={item.id}
                            className={`p-4 rounded-xl border transition-colors space-y-2.5 ${rowBorder}`}
                          >
                            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                              <div className="space-y-1 min-w-0">
                                <div className="text-[11px] font-mono text-stone-500">
                                  <span className="font-bold text-amber-800">{item.clause}</span>
                                  <span> · </span>
                                  <span
                                    className={
                                      item.severity === 'critical'
                                        ? 'font-bold text-rose-700'
                                        : 'font-semibold text-stone-700'
                                    }
                                  >
                                    {item.severity === 'critical'
                                      ? L('iso_severity_critical')
                                      : L('iso_severity_major')}
                                  </span>
                                </div>
                                <h4 className="text-xs sm:text-sm font-bold text-stone-950 leading-snug">
                                  {pickArEn(currentLang, item.titleAr, item.titleEn)}
                                </h4>
                                <p className="text-[11px] text-stone-600 leading-relaxed">
                                  {pickArEn(currentLang, item.criterionAr, item.criterionEn)}
                                </p>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {(
                                  [
                                    { id: 'passed' as const, label: L('iso_status_passed') },
                                    { id: 'pending' as const, label: L('iso_status_pending') },
                                    { id: 'action_needed' as const, label: L('iso_status_action') },
                                  ] as const
                                ).map((opt) => {
                                  const active = state === opt.id;
                                  const btnStyle = active
                                    ? opt.id === 'passed'
                                      ? 'bg-emerald-800 text-white border-emerald-800'
                                      : opt.id === 'action_needed'
                                      ? 'bg-rose-700 text-white border-rose-700'
                                      : 'bg-stone-900 text-amber-200 border-stone-900'
                                    : 'bg-white text-stone-600 border-stone-200 hover:border-stone-400';
                                  return (
                                    <button
                                      key={opt.id}
                                      type="button"
                                      onClick={() => handleSetIsoItemState(item.id, opt.id)}
                                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors whitespace-nowrap ${btnStyle}`}
                                    >
                                      {opt.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* RIGHT COLUMN: Batch Release Dossier (BMR / COA) + Global Limits Table */}
                <div className="lg:col-span-5 space-y-5">
                  {/* BMR / COA Release Card */}
                  <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs space-y-4">
                    <h3 className="text-sm font-bold text-stone-950 flex items-center gap-2 border-b border-stone-100 pb-3">
                      <FileCheck2 className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>{L('iso_bmr_title')}</span>
                    </h3>

                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          {L('iso_lot_lbl')}
                        </label>
                        <input
                          type="text"
                          value={batchLotCode}
                          onChange={(e) => setBatchLotCode(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-stone-50 text-xs font-mono font-bold text-stone-900 focus:outline-none focus:border-amber-700"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          {L('iso_qa_lbl')}
                        </label>
                        <input
                          type="text"
                          value={qaReviewer}
                          onChange={(e) => setQaReviewer(e.target.value)}
                          placeholder={isRtl ? 'مثال: د. ريم القحطاني — QC' : 'e.g. QA Formulator'}
                          className="w-full px-3 py-2 rounded-xl border border-stone-200 bg-stone-50 text-xs font-semibold text-stone-900 focus:outline-none focus:border-amber-700"
                        />
                      </div>

                      <div>
                        <div className="text-xs font-semibold text-stone-700 mb-1.5">
                          {L('iso_pao_lbl')}
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          {([6, 12, 24] as const).map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => setPaoMonths(m)}
                              className={`py-2 rounded-xl text-xs font-mono font-bold border cursor-pointer transition-colors ${
                                paoMonths === m
                                  ? 'bg-stone-900 text-amber-200 border-stone-900'
                                  : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                              }`}
                            >
                              {m}M
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-2 text-[11px]">
                      <div className="flex items-center justify-between font-mono tabular-nums text-stone-700">
                        <span>{L('total_yield_lbl')}:</span>
                        <strong className="text-stone-950">{result.totalBatchGrams.toFixed(1)} g</strong>
                      </div>
                      <div className="flex items-center justify-between font-mono tabular-nums text-stone-700">
                        <span>{L('ph_target_lbl')}:</span>
                        <strong className="text-stone-950">
                          {result.estimatedPhMin}–{result.estimatedPhMax}
                        </strong>
                      </div>
                      <div className="pt-2 border-t border-stone-200">
                        <div className="font-bold text-stone-700 mb-1">{L('inci_lbl')}</div>
                        <div className="font-mono text-stone-600 leading-relaxed">
                          {result.inciListDescending.join(', ') || '—'}
                        </div>
                      </div>
                    </div>

                    <motion.button
                      type="button"
                      onClick={handleCopyIsoDossier}
                      whileHover={{ scale: 1.01 }}
                      whileTap={{ scale: 0.985 }}
                      className="w-full py-2.5 px-4 rounded-xl bg-stone-950 hover:bg-stone-800 text-amber-300 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors"
                    >
                      {copiedDossier ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      <span>
                        {copiedDossier ? L('iso_copied_dossier_btn') : L('iso_copy_dossier_btn')}
                      </span>
                    </motion.button>
                  </div>

                  {/* Global Regulatory & Microbiological Thresholds Matrix */}
                  <div className="bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs space-y-3">
                    <div className="border-b border-stone-100 pb-3 space-y-0.5">
                      <h3 className="text-sm font-bold text-stone-950 flex items-center gap-2">
                        <Scale className="w-4 h-4 text-amber-700 shrink-0" />
                        <span>{L('iso_limits_title')}</span>
                      </h3>
                      <p className="text-[11px] text-stone-500">{L('iso_limits_sub')}</p>
                    </div>

                    <div className="divide-y divide-stone-100">
                      {GLOBAL_REGULATORY_LIMITS.map((spec) => (
                        <div key={spec.id} className="py-3 first:pt-1 last:pb-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-mono font-bold text-amber-800">
                              {spec.standardCode}
                            </span>
                            <span className="text-[11px] font-mono tabular-nums font-bold text-stone-950">
                              {spec.thresholdValue}
                            </span>
                          </div>
                          <div className="text-xs font-bold text-stone-900">
                            {pickArEn(currentLang, spec.parameterAr, spec.parameterEn)}
                          </div>
                          <div className="text-[11px] text-stone-600 leading-relaxed">
                            {pickArEn(currentLang, spec.scopeAr, spec.scopeEn)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </motion.section>
          )}
          {/* ===================== VIEW 5: INTEGRATED R&D LAB SIMULATORS ===================== */}
          {subView === 'simulators' && (
            <motion.section
              key="simulators"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.28, ease: LUXURY_EASE }}
            >
              <CosmeticSimulatorsLab
                currentLang={currentLang}
                formulaTitle={formulaTitle}
                category={selectedCategory}
                targetSkin={targetSkin}
                result={result}
                onApplyRecommendedPao={(pao) => {
                  setPaoMonths(pao);
                  setSubView('iso22716');
                }}
                onBackToWorkbench={() => setSubView('workbench')}
              />
            </motion.section>
          )}

          {/* ===================== VIEW 6: LAB EQUIPMENT, TOOLS & PACKAGING HUB ===================== */}
          {subView === 'supplies' && (
            <motion.section
              key="supplies"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.28, ease: LUXURY_EASE }}
            >
              <CosmeticSuppliesCatalog
                currentLang={currentLang}
                currencyCode={currencyCode}
                unitCount={unitCount}
                selectedEquipmentIds={selectedEquipmentIds}
                selectedPackagingId={selectedPackagingId}
                onToggleEquipment={handleToggleEquipment}
                onSelectPackaging={(id) => {
                  setSelectedPackagingId(id);
                  const found = COSMETIC_LAB_SUPPLIES.find((i) => i.id === id);
                  if (found) {
                    onShowToast?.(pickArEn(currentLang, found.nameAr, found.nameEn));
                  }
                }}
              />
            </motion.section>
          )}
        </AnimatePresence>

        {/* Optional Footer Shortcut */}
        {onNavigate && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-stone-200/80 text-xs text-stone-500">
            <span>
              {isRtl
                ? 'يمكنك نقل العطور من معمل التجميل إلى حاسبة التراكيز أو استشارة الخبير شاهين.'
                : 'Transfer cosmetic fragrance accords straight to Sham Concentration Lab anytime.'}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('concentration')}
              className="font-bold text-amber-800 hover:text-amber-950 cursor-pointer"
            >
              {isRtl ? 'الانتقال إلى حاسبة التراكيز ←' : 'Open Concentration Calculator →'}
            </button>
          </div>
        )}

        {/* ===================== ADD INGREDIENT MODAL ===================== */}
        <AnimatePresence>
          {isAddModalOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
              onClick={() => setIsAddModalOpen(false)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.94, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 10 }}
                transition={SPRING_SOFT}
                className="bg-white w-full max-w-xl rounded-2xl border border-stone-200 shadow-2xl overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-5 py-3.5 bg-stone-950 text-white flex items-center justify-between">
                  <span className="text-xs font-bold">{L('modal_pick_ing')}</span>
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(false)}
                    className="text-stone-400 hover:text-white cursor-pointer"
                    aria-label="Close"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-4 max-h-[65vh] overflow-y-auto space-y-2">
                  {COSMETIC_INGREDIENTS.map((ing) => (
                    <motion.button
                      key={ing.id}
                      type="button"
                      onClick={() => handleAddIngredient(ing.id)}
                      whileHover={{ x: isRtl ? -3 : 3 }}
                      whileTap={{ scale: 0.985 }}
                      className="w-full p-3 rounded-xl border border-stone-200 hover:border-amber-500 hover:bg-amber-50/40 text-start flex items-center justify-between gap-3 cursor-pointer transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-stone-900 truncate">
                          [{ing.phase}] {pickArEn(currentLang, ing.nameAr, ing.nameEn)}
                        </div>
                        <div className="text-[11px] text-stone-500 font-mono truncate">{ing.inci}</div>
                      </div>
                      <span className="shrink-0 text-[11px] font-mono font-bold text-amber-800">
                        +{ing.defaultPct}%
                      </span>
                    </motion.button>
                  ))}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
};
