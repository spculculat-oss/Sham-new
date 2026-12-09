import React, { useState, useMemo } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  Gauge,
  Thermometer,
  Droplets,
  Sliders,
  RotateCcw,
  Play,
  Pause,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Sparkles,
  Beaker,
} from 'lucide-react';
import { SupportedLanguage } from '../types/i18n';
import { LText, makeT, pickArEn } from '../لغات/localize';
import type {
  CosmeticCalculationResult,
  CosmeticCategory,
  SkinProfile,
} from '../utils/cosmeticFormulation';
import {
  simulateHlbEmulsion,
  simulatePhTitration,
  simulateStabilityChamber,
  simulateSensoryProfile,
  type ChamberTempMode,
  type PackagingShieldType,
} from '../utils/cosmeticLabSimulators';

interface CosmeticSimulatorsLabProps {
  currentLang: SupportedLanguage;
  formulaTitle: string;
  category: CosmeticCategory;
  targetSkin: SkinProfile;
  result: CosmeticCalculationResult;
  onApplyRecommendedPao?: (pao: 6 | 12 | 24) => void;
  onBackToWorkbench?: () => void;
}

type SimulatorTab = 'hlb_shear' | 'ph_titration' | 'stability_chamber' | 'sensory_radar';

const S = {
  lab_title: { ar: 'المختبر التفاعلي للمحاكاة الفيزيائية والكيميائية', en: 'Interactive Cosmetics R&D Simulator Suite', fr: 'Suite de simulation R&D cosmétique', es: 'Suite de simulación I+D cosmética', it: 'Suite di simulazione R&S cosmetica', de: 'Interaktive Kosmetik-F&E-Simulatoren', ru: 'Интерактивные симуляторы косметической лаборатории', zh: '交互式化妆品研发模拟实验室', tr: 'Etkileşimli Kozmetik Ar-Ge Simülatörleri', fa: 'مجموعه شبیه‌سازهای تعاملی آزمایشگاه آرایشی' },
  lab_sub: { ar: 'اختبر تركيبتك النشطة عملياً عبر محاكي التجانس HLB، معايرة الحموضة pH، غرفة الثبات 45°C، ومؤشر الامتصاص الجلدي.', en: 'Stress-test your active formula across the HLB Shear Homogenizer, pH Buffer Titrator, 45°C Stability Chamber, and Sensory Absorption Profiler.', fr: 'Testez votre formule avec l’homogénéisateur HLB, le titrateur de pH, la chambre de stabilité 45°C et le profil sensoriel.', es: 'Prueba tu fórmula con el homogeneizador HLB, titulador de pH, cámara de estabilidad 45°C y perfil sensorial.', it: 'Testa la formula con omogeneizzatore HLB, titolatore pH, camera di stabilità 45°C e profilo sensoriale.', de: 'Testen Sie Ihre Rezeptur im HLB-Homogenisator, pH-Titrator, 45°C-Stabilitätsschrank und Sensorik-Profiler.', ru: 'Тестируйте рецептуру в гомогенизаторе HLB, pH-титраторе, камере 45°C и профилировщике впитываемости.', zh: '通过 HLB 均质机、pH 滴定仪、45°C 稳定性试验箱与肤感雷达全方位测试当前配方。', tr: 'Aktif formülünüzü HLB homojenizatörü, pH titratörü, 45°C stabilite kabini ve doku profilleyicisiyle test edin.', fa: 'فرمول فعال خود را در هموژنایزر HLB، تیتراتور pH، محفظه پایداری ۴۵°C و پروفایل جذب پوستی آزمایش کنید.' },
  tab_hlb: { ar: 'محاكي التجانس و HLB', en: 'HLB & Homogenizer', fr: 'HLB & Homogénéisateur', es: 'HLB y Homogeneizador', it: 'HLB & Omogeneizzatore', de: 'HLB & Homogenisator', ru: 'HLB и гомогенизатор', zh: 'HLB 与均质机', tr: 'HLB ve Homojenizatör', fa: 'هموژنایزر و HLB' },
  tab_ph: { ar: 'معايرة الحموضة pH', en: 'pH Meter & Titration', fr: 'pH-mètre & Titration', es: 'Medidor pH y Titulación', it: 'pH-metro & Titolazione', de: 'pH-Meter & Titration', ru: 'pH-метр и титрование', zh: 'pH 滴定与缓冲', tr: 'pH Ölçer ve Titrasyon', fa: 'pH متر و تیتراسیون' },
  tab_chamber: { ar: 'غرفة الثبات 45°C', en: 'Stability Chamber', fr: 'Chambre de stabilité', es: 'Cámara de estabilidad', it: 'Camera di stabilità', de: 'Stabilitätskammer', ru: 'Камера стабильности', zh: '加速稳定性试验箱', tr: 'Stabilite Kabini', fa: 'محفظه پایداری ۴۵°C' },
  tab_sensory: { ar: 'تحليل القوام والامتصاص', en: 'Sensory & Absorption', fr: 'Sensoriel & Absorption', es: 'Sensorial y Absorción', it: 'Sensoriale & Assorbimento', de: 'Sensorik & Absorption', ru: 'Сенсорика и впитываемость', zh: '肤感与渗透雷达', tr: 'Doku ve Emilim', fa: 'حسی و جذب پوستی' },
  back_bench: { ar: 'تعديل التركيبة في المعمل', en: 'Back to Workbench', fr: 'Retour à l’atelier', es: 'Volver al taller', it: 'Torna al laboratorio', de: 'Zur Werkbank', ru: 'В лабораторию', zh: '返回配方台', tr: 'Tezgâha Dön', fa: 'بازگشت به آزمایشگاه' },
  req_hlb: { ar: 'HLB المطلوب للزيوت', en: 'Required Oil HLB', fr: 'HLB requis (huiles)', es: 'HLB requerido', it: 'HLB richiesto', de: 'Erforderlicher HLB', ru: 'Требуемый HLB', zh: '油相所需 HLB', tr: 'Gereken Yağ HLB', fa: 'HLB مورد نیاز روغن' },
  sup_hlb: { ar: 'HLB المستحلب المزوّد', en: 'Supplied Emulsifier HLB', fr: 'HLB fourni', es: 'HLB suministrado', it: 'HLB fornito', de: 'Gelieferter HLB', ru: 'Фактический HLB', zh: '乳化剂提供 HLB', tr: 'Sağlanan HLB', fa: 'HLB تامین‌شده' },
  droplet_lbl: { ar: 'قطر قطيرة المستحلب', en: 'Mean Droplet Size', fr: 'Taille de gouttelette', es: 'Tamaño de gota', it: 'Diametro gocce', de: 'Tröpfchengröße', ru: 'Размер капель', zh: '平均乳滴粒径', tr: 'Damlacık Boyutu', fa: 'اندازه قطرات' },
  visc_lbl: { ar: 'اللزوجة المتوقعة', en: 'Predicted Viscosity', fr: 'Viscosité estimée', es: 'Viscosidad prevista', it: 'Viscosità prevista', de: 'Viskosität', ru: 'Вязкость', zh: '预计黏度', tr: 'Tahmini Viskozite', fa: 'ویسکوزیته پیش‌بینی‌شده' },
  rpm_lbl: { ar: 'سرعة المجانس (RPM)', en: 'Homogenizer Shear (RPM)', fr: 'Vitesse cisaillement (RPM)', es: 'Velocidad (RPM)', it: 'Velocità (RPM)', de: 'Drehzahl (RPM)', ru: 'Обороты (RPM)', zh: '均质转速 (RPM)', tr: 'Homojenizatör Hızı (RPM)', fa: 'سرعت هموژنایزر (RPM)' },
  time_lbl: { ar: 'زمن الخلط (دقائق)', en: 'Shear Duration (min)', fr: 'Durée (min)', es: 'Duración (min)', it: 'Durata (min)', de: 'Dauer (min)', ru: 'Время (мин)', zh: '均质时间 (分钟)', tr: 'Süre (dk)', fa: 'زمان همزدن (دقیقه)' },
  temp_lbl: { ar: 'حرارة الاستحلاب (°C)', en: 'Emulsion Temp (°C)', fr: 'Température (°C)', es: 'Temperatura (°C)', it: 'Temperatura (°C)', de: 'Temperatur (°C)', ru: 'Температура (°C)', zh: '乳化温度 (°C)', tr: 'Sıcaklık (°C)', fa: 'دمای امولسیون (°C)' },
  coemuls_lbl: { ar: 'نسبة مذيب HLB المرتفع %', en: 'High-HLB Co-Emulsifier %', fr: 'Co-émulsifiant HLB élevé %', es: 'Co-emulsionante HLB %', it: 'Co-emulsionante HLB %', de: 'Co-Emulgator-Anteil %', ru: 'Со-эмульгатор HLB %', zh: '高 HLB 助乳化比例 %', tr: 'Yüksek HLB Oranı %', fa: 'نسبت کمک‌امولسیفایر %' },
  run_shear: { ar: 'تشغيل المجانس', en: 'Run Homogenizer', fr: 'Lancer le mélange', es: 'Iniciar mezcla', it: 'Avvia omogeneizzazione', de: 'Starten', ru: 'Запустить', zh: '启动均质机', tr: 'Başlat', fa: 'شروع همزدن' },
  pause_shear: { ar: 'إيقاف مؤقت', en: 'Pause Rotor', fr: 'Pause', es: 'Pausar', it: 'Pausa', de: 'Pause', ru: 'Пауза', zh: '暂停转子', tr: 'Duraklat', fa: 'توقف موقت' },
  reset_lbl: { ar: 'إعادة ضبط', en: 'Reset', fr: 'Réinitialiser', es: 'Restablecer', it: 'Ripristina', de: 'Zurücksetzen', ru: 'Сброс', zh: '重置参数', tr: 'Sıfırla', fa: 'بازنشانی' },
  base_ph_lbl: { ar: 'الـ pH الأساسي للخلطة', en: 'Baseline Formula pH', fr: 'pH de base', es: 'pH base', it: 'pH base', de: 'Basis-pH', ru: 'Базовый pH', zh: '配方基础 pH', tr: 'Başlangıç pH', fa: 'pH پایه فرمول' },
  calib_ph_lbl: { ar: 'قراءة القطب الرقمي المعاير', en: 'Calibrated Probe pH', fr: 'pH calibré', es: 'pH calibrado', it: 'pH calibrato', de: 'Kalibrierter pH', ru: 'Откалиброванный pH', zh: '校准探头读数 pH', tr: 'Kalibre pH', fa: 'pH کالیبره‌شده' },
  citric_drops_lbl: { ar: 'قطرات حمض الستريك 50% (خفض pH)', en: 'Citric Acid 50% Drops (Acidify)', fr: 'Gouttes Acide Citrique 50%', es: 'Gotas Ácido Cítrico 50%', it: 'Gocce Acido Citrico 50%', de: 'Zitronensäure 50% Tropfen', ru: 'Капли лимонной к-ты 50%', zh: '50% 柠檬酸滴数（降 pH）', tr: 'Sitrik Asit %50 Damla', fa: 'قطره اسید سیتریک ۵۰٪' },
  base_drops_lbl: { ar: 'قطرات L-Arginine 10% (رفع pH)', en: 'L-Arginine / Base 10% Drops', fr: 'Gouttes L-Arginine 10%', es: 'Gotas L-Arginina 10%', it: 'Gocce L-Arginina 10%', de: 'L-Arginin 10% Tropfen', ru: 'Капли L-аргинина 10%', zh: '10% 精氨酸碱液滴数（升 pH）', tr: 'L-Arjinin %10 Damla', fa: 'قطره L-آرژنین ۱۰٪' },
  target_win_lbl: { ar: 'النافذة الحيوية المستهدفة', en: 'Target pH Profile', fr: 'Fenêtre cible', es: 'Perfil pH objetivo', it: 'Finestra pH target', de: 'Ziel-pH-Profil', ru: 'Целевой pH', zh: '目标 pH 窗口', tr: 'Hedef pH Profili', fa: 'بازه pH هدف' },
  win_neutral: { ar: 'متوازن للبشرة (4.7–5.6)', en: 'Skin Neutral (4.7–5.6)', fr: 'Neutre peau (4.7–5.6)', es: 'Neutro piel (4.7–5.6)', it: 'Neutro pelle (4.7–5.6)', de: 'Hautneutral (4.7–5.6)', ru: 'Для кожи (4.7–5.6)', zh: '皮肤弱酸性 (4.7–5.6)', tr: 'Cilt Nötr (4.7–5.6)', fa: 'متعادل پوست (۴٫۷–۵٫۶)' },
  win_bha: { ar: 'أحماض تقشير BHA (3.8–4.6)', en: 'AHA/BHA Acid (3.8–4.6)', fr: 'Acide AHA/BHA (3.8–4.6)', es: 'Ácido BHA (3.8–4.6)', it: 'Acido BHA (3.8–4.6)', de: 'AHA/BHA (3.8–4.6)', ru: 'Кислоты BHA (3.8–4.6)', zh: '果酸/水杨酸 (3.8–4.6)', tr: 'AHA/BHA Asit (3.8–4.6)', fa: 'اسید لایه‌بردار BHA (۳٫۸–۴٫۶)' },
  win_vitc: { ar: 'فيتامين C SAP وأربوتين (5.8–6.6)', en: 'Vit C SAP Brightening (5.8–6.6)', fr: 'Vit C SAP (5.8–6.6)', es: 'Vit C SAP (5.8–6.6)', it: 'Vit C SAP (5.8–6.6)', de: 'Vit C SAP (5.8–6.6)', ru: 'Вит. C SAP (5.8–6.6)', zh: '稳定 VC SAP (5.8–6.6)', tr: 'Vit C SAP (5.8–6.6)', fa: 'ویتامین C SAP (۵٫۸–۶٫۶)' },
  chamber_mode_lbl: { ar: 'ظروف غرفة الإجهاد الحراري', en: 'Chamber Thermal Zone', fr: 'Zone thermique', es: 'Zona térmica', it: 'Zona termica', de: 'Klimazone', ru: 'Режим камеры', zh: '试验箱温控模式', tr: 'Kabin Sıcaklık Modu', fa: 'شرایط حرارتی محفظه' },
  temp_4c: { ar: 'تبريد 4°C', en: '4°C Cold', fr: '4°C Froid', es: '4°C Frío', it: '4°C Freddo', de: '4°C Kalt', ru: '4°C Холод', zh: '4°C 冷藏', tr: '4°C Soğuk', fa: '۴°C سرد' },
  temp_25c: { ar: 'معتدل 25°C', en: '25°C Ambient', fr: '25°C Ambiant', es: '25°C Ambiente', it: '25°C Ambiente', de: '25°C Raum', ru: '25°C Норма', zh: '25°C 常温', tr: '25°C Oda', fa: '۲۵°C محیط' },
  temp_45c: { ar: 'إجهاد 45°C', en: '45°C Accelerated', fr: '45°C Accéléré', es: '45°C Acelerado', it: '45°C Accelerato', de: '45°C Stress', ru: '45°C Стресс', zh: '45°C 加速老化', tr: '45°C Hızlandırılmış', fa: '۴۵°C تسریع‌شده' },
  temp_freeze: { ar: 'تجميد/ذوبان (-5 ↔ 40°C)', en: 'Freeze–Thaw Cycle', fr: 'Gel–Dégel', es: 'Congelación–Deshielo', it: 'Gelo–Disgelo', de: 'Frost–Tau', ru: 'Заморозка–Оттаивание', zh: '冻融循环', tr: 'Donma–Çözülme', fa: 'چرخه انجماد و ذوب' },
  pack_shield_lbl: { ar: 'نوع العبوة الواقية', en: 'Vessel Protection', fr: 'Conditionnement', es: 'Envase', it: 'Packaging', de: 'Verpackung', ru: 'Упаковка', zh: '包材防护类型', tr: 'Ambalaj Tipi', fa: 'نوع بسته‌بندی' },
  pack_amber: { ar: 'زجاج كهرماني UV', en: 'UV Amber Glass', fr: 'Verre ambré UV', es: 'Vidrio ámbar UV', it: 'Vetro ambrato UV', de: 'Braunglas UV', ru: 'Янтарное стекло', zh: '避光琥珀玻璃', tr: 'UV Amber Cam', fa: 'شیشه کهربایی UV' },
  pack_airless: { ar: 'ضغط مفرغ Airless', en: 'Vacuum Airless Pump', fr: 'Flacon Airless', es: 'Envase Airless', it: 'Flacone Airless', de: 'Airless-Spender', ru: 'Вакуумный Airless', zh: '真空按压瓶', tr: 'Airless Pompa', fa: 'پمپ وکیوم Airless' },
  pack_pet: { ar: 'بلاستيك شفاف Clear PET', en: 'Clear PET', fr: 'PET transparent', es: 'PET transparente', it: 'PET trasparente', de: 'Klarglas/PET', ru: 'Прозрачный ПЭТ', zh: '透明 PET', tr: 'Şeffaf PET', fa: 'پت شفاف PET' },
  pack_jar: { ar: 'برطمان مفتوح Open Jar', en: 'Open Cream Jar', fr: 'Pot ouvert', es: 'Tarro abierto', it: 'Vaso aperto', de: 'Tiegel', ru: 'Открытая банка', zh: '广口面霜罐', tr: 'Açık Kavanoz', fa: 'جار دهانه‌باز' },
  centrifuge_lbl: { ar: 'اختبار الطرد المركزي (RPM)', en: 'Centrifuge Stress (RPM)', fr: 'Centrifugation (RPM)', es: 'Centrífuga (RPM)', it: 'Centrifuga (RPM)', de: 'Zentrifuge (RPM)', ru: 'Центрифуга (RPM)', zh: '离心测试 (RPM)', tr: 'Santrifüj (RPM)', fa: 'سانتریفیوژ (RPM)' },
  week_inspect_lbl: { ar: 'أسبوع الفحص المخبري', en: 'Inspection Week', fr: 'Semaine d’inspection', es: 'Semana de inspección', it: 'Settimana ispezione', de: 'Prüfwoche', ru: 'Неделя теста', zh: '检验周次', tr: 'İnceleme Haftası', fa: 'هفته بازرسی' },
  sync_pao_btn: { ar: 'اعتماد PAO المقترح لملف ISO', en: 'Apply Recommended PAO to ISO Dossier', fr: 'Appliquer PAO au dossier ISO', es: 'Aplicar PAO al registro ISO', it: 'Applica PAO al dossier ISO', de: 'Empfohlenen PAO übernehmen', ru: 'Применить PAO в ISO', zh: '同步建议 PAO 到 ISO 档案', tr: 'Önerilen PAO’yu ISO’ya Aktar', fa: 'اعمال PAO پیشنهادی به پرونده ISO' },
  visc_ret_lbl: { ar: 'الاحتفاظ باللزوجة', en: 'Viscosity Retention', fr: 'Rétention viscosité', es: 'Retención viscosidad', it: 'Ritenzione viscosità', de: 'Viskositätserhalt', ru: 'Сохранение вязкости', zh: '黏度保持率', tr: 'Viskozite Koruma', fa: 'حفظ ویسکوزیته' },
  integ_lbl: { ar: 'سلامة العطر والفعالية', en: 'Active & Scent Integrity', fr: 'Intégrité actifs/parfum', es: 'Integridad activos/aroma', it: 'Integrità attivi/profumo', de: 'Wirkstoff-/Duftstabilität', ru: 'Сохранность активов', zh: '活性物与香韵完整度', tr: 'Aktif ve Koku Bütünlüğü', fa: 'پایداری اسانس و مواد موثر' },
  shelf_lbl: { ar: 'العمر التقديري', en: 'Predicted Shelf-Life', fr: 'Durée de vie estimée', es: 'Vida útil estimada', it: 'Shelf-life stimata', de: 'Haltbarkeit', ru: 'Срок годности', zh: '预估保质期', tr: 'Tahmini Raf Ömrü', fa: 'عمر ماندگاری پیش‌بینی‌شده' },
  ax_slip: { ar: 'الانزلاق والفرد', en: 'Slip & Glide', fr: 'Glissant', es: 'Deslizamiento', it: 'Scorrevolezza', de: 'Verteilbarkeit', ru: 'Скольжение', zh: '顺滑延展度', tr: 'Kayganlık', fa: 'پخش‌پذیری' },
  ax_rich: { ar: 'الغنى المخملي', en: 'Cushion & Richness', fr: 'Onctuosité', es: 'Riqueza', it: 'Ricchezza', de: 'Reichhaltigkeit', ru: 'Плотность', zh: '丰润丝绒感', tr: 'Kadifemsi Zenginlik', fa: 'غنای مخملی' },
  ax_absorb: { ar: 'سرعة الامتصاص', en: 'Absorption Speed', fr: 'Absorption rapide', es: 'Absorción rápida', it: 'Assorbimento rapido', de: 'Einziehgeschwindigkeit', ru: 'Впитываемость', zh: '吸收速度', tr: 'Emilim Hızı', fa: 'سرعت جذب' },
  ax_matte: { ar: 'اللمسة غير الدهنية', en: 'Dry-Touch / Matte', fr: 'Fini sec / mat', es: 'Acabado seco', it: 'Tocco asciutto', de: 'Trockenes Finish', ru: 'Матовость', zh: '清爽哑光度', tr: 'Yağsız Bitiş', fa: 'حس غیرچرب' },
  ax_scent: { ar: 'ثبات العطر', en: 'Scent Tenacity', fr: 'Tenue du parfum', es: 'Tenacidad del aroma', it: 'Persistenza', de: 'Dufthaftung', ru: 'Стойкость аромата', zh: '留香持久度', tr: 'Koku Kalıcılığı', fa: 'ماندگاری عطر' },
  abs_curve_title: { ar: 'منحنى الامتصاص على البشرة (0 ثانية ← 15 دقيقة)', en: 'Epidermal Absorption vs Surface Film (0s → 15m)', fr: 'Absorption épidermique (0s → 15m)', es: 'Absorción epidérmica (0s → 15m)', it: 'Assorbimento epidermico (0s → 15m)', de: 'Hauteinzugskurve (0s → 15m)', ru: 'Кривая впитывания (0с → 15м)', zh: '表皮渗透与表面膜残留曲线 (0s → 15m)', tr: 'Cilt Emilim Eğrisi (0sn → 15dk)', fa: 'منحنی جذب اپیدرمی (۰ ثانیه تا ۱۵ دقیقه)' },
  epidermal_lbl: { ar: 'الممتص بالبشرة %', en: 'Epidermal Absorbed %', fr: 'Absorbé %', es: 'Absorbido %', it: 'Assorbito %', de: 'Eingezogen %', ru: 'Впитано %', zh: '表皮吸收 %', tr: 'Emilen %', fa: 'جذب پوستی ٪' },
} satisfies Record<string, LText>;

const PH_SWATCHES = [
  { ph: '3.0', color: '#dc2626', x: 10 },
  { ph: '4.0', color: '#ea580c', x: 48 },
  { ph: '5.0', color: '#d97706', x: 86 },
  { ph: '6.0', color: '#16a34a', x: 124 },
  { ph: '7.0', color: '#0d9488', x: 162 },
  { ph: '8.0', color: '#2563eb', x: 200 },
  { ph: '9.0', color: '#4f46e5', x: 238 },
];

export const CosmeticSimulatorsLab: React.FC<CosmeticSimulatorsLabProps> = ({
  currentLang,
  formulaTitle,
  category,
  targetSkin,
  result,
  onApplyRecommendedPao,
  onBackToWorkbench,
}) => {
  const L = makeT(currentLang, S);

  const [simTab, setSimTab] = useState<SimulatorTab>('hlb_shear');

  // Module 1: HLB & High-Shear Homogenizer states
  const [homogenizerRpm, setHomogenizerRpm] = useState<number>(4200);
  const [shearMinutes, setShearMinutes] = useState<number>(4);
  const [processTempC, setProcessTempC] = useState<number>(
    category === 'facial_serum' || category === 'botanical_mist' || category === 'hair_perfume' ? 25 : 74,
  );
  const [coEmulsifierRatioPct, setCoEmulsifierRatioPct] = useState<number>(8);
  const [isHomogenizing, setIsHomogenizing] = useState<boolean>(true);

  // Module 2: pH Titration states
  const [acidDrops, setAcidDrops] = useState<number>(0);
  const [baseDrops, setBaseDrops] = useState<number>(0);
  const [targetBufferProfile, setTargetBufferProfile] = useState<
    'skin_neutral' | 'aha_bha_acid' | 'vit_c_bright'
  >('skin_neutral');

  // Module 3: Stability Chamber states
  const [tempMode, setTempMode] = useState<ChamberTempMode>('45c_accelerated');
  const [centrifugeRpm, setCentrifugeRpm] = useState<number>(3000);
  const [packagingType, setPackagingType] = useState<PackagingShieldType>('amber_glass');
  const [inspectWeek, setInspectWeek] = useState<number>(12);

  const hlbSim = useMemo(
    () =>
      simulateHlbEmulsion({
        result,
        category,
        homogenizerRpm,
        shearMinutes,
        processTempC,
        coEmulsifierRatioPct,
      }),
    [result, category, homogenizerRpm, shearMinutes, processTempC, coEmulsifierRatioPct],
  );

  const phSim = useMemo(
    () =>
      simulatePhTitration({
        result,
        acidDrops,
        baseDrops,
        targetBufferProfile,
      }),
    [result, acidDrops, baseDrops, targetBufferProfile],
  );

  const chamberSim = useMemo(
    () =>
      simulateStabilityChamber({
        result,
        category,
        tempMode,
        centrifugeRpm,
        packagingType,
        inspectWeek,
      }),
    [result, category, tempMode, centrifugeRpm, packagingType, inspectWeek],
  );

  const sensorySim = useMemo(
    () => simulateSensoryProfile(result, category, targetSkin),
    [result, category, targetSkin],
  );

  // Build Dual-Axis SVG polyline points for stability chamber (viewBox 0 0 320 130)
  const chartW = 280;
  const chartH = 92;
  const padX = 24;
  const padY = 14;
  const toX = (wk: number) => padX + (wk / 12) * chartW;
  const toY = (pct: number) => padY + ((100 - Math.max(30, Math.min(100, pct))) / 70) * chartH;

  const viscPath = chamberSim.timeline
    .map((pt) => `${toX(pt.week).toFixed(1)},${toY(pt.viscosityPct).toFixed(1)}`)
    .join(' ');
  const integPath = chamberSim.timeline
    .map((pt) => `${toX(pt.week).toFixed(1)},${toY(pt.activeIntegrityPct).toFixed(1)}`)
    .join(' ');

  // Build 5-axis Spider/Radar SVG coordinates (center 130, 120; radius 78)
  const radarValues = [
    { key: 'slipSpread', label: L('ax_slip'), value: sensorySim.axes.slipSpread },
    { key: 'cushionRichness', label: L('ax_rich'), value: sensorySim.axes.cushionRichness },
    { key: 'absorptionSpeed', label: L('ax_absorb'), value: sensorySim.axes.absorptionSpeed },
    { key: 'matteFinish', label: L('ax_matte'), value: sensorySim.axes.matteFinish },
    { key: 'scentTenacity', label: L('ax_scent'), value: sensorySim.axes.scentTenacity },
  ];
  const radarCx = 135;
  const radarCy = 115;
  const radarR = 76;
  const getRadarPt = (idx: number, scale01: number) => {
    const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / 5;
    return {
      x: Number((radarCx + Math.cos(angle) * radarR * scale01).toFixed(1)),
      y: Number((radarCy + Math.sin(angle) * radarR * scale01).toFixed(1)),
    };
  };
  const radarDataPoly = radarValues
    .map((v, i) => {
      const pt = getRadarPt(i, v.value / 100);
      return `${pt.x},${pt.y}`;
    })
    .join(' ');

  // pH Needle x coordinate across 3.0..9.0 scale (x: 24..252)
  const phNeedleX = 24 + ((Math.max(3.0, Math.min(9.0, phSim.calibratedPh)) - 3.0) / 6.0) * 228;

  return (
    <div className="space-y-6">
      {/* Header & Simulator Navigation Bar */}
      <div className="bg-white rounded-3xl border border-stone-200 p-6 shadow-2xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <div className="flex items-center gap-2 text-xs font-mono font-bold text-amber-800">
              <Beaker className="w-4 h-4 text-amber-700 shrink-0" />
              <span>{formulaTitle}</span>
              <span aria-hidden="true">·</span>
              <span>{result.totalBatchGrams.toFixed(0)} g</span>
              <span aria-hidden="true">·</span>
              <span>pH {result.estimatedPhMin}–{result.estimatedPhMax}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-extrabold font-serif-luxury text-stone-950">
              {L('lab_title')}
            </h2>
            <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">{L('lab_sub')}</p>
          </div>

          {onBackToWorkbench && (
            <button
              type="button"
              onClick={onBackToWorkbench}
              className="self-start lg:self-auto px-4 py-2.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-900 text-xs font-bold border border-stone-200 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              {L('back_bench')}
            </button>
          )}
        </div>

        {/* 4 Simulator Segmented Tabs */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-100">
          {(
            [
              { id: 'hlb_shear' as const, icon: Gauge, label: L('tab_hlb') },
              { id: 'ph_titration' as const, icon: Droplets, label: L('tab_ph') },
              { id: 'stability_chamber' as const, icon: Thermometer, label: L('tab_chamber') },
              { id: 'sensory_radar' as const, icon: Activity, label: L('tab_sensory') },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = simTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSimTab(t.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 border cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-stone-950 text-amber-200 border-stone-950'
                    : 'bg-stone-50 text-stone-700 border-stone-200 hover:border-amber-400'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ===================== SIMULATOR 1: HLB & HIGH-SHEAR HOMOGENIZER ===================== */}
      {simTab === 'hlb_shear' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Parameters Console */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs space-y-5">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <h3 className="text-sm font-bold text-stone-950 flex items-center gap-2">
                <Sliders className="w-4 h-4 text-amber-700 shrink-0" />
                <span>{L('tab_hlb')}</span>
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsHomogenizing((v) => !v)}
                  className="px-3 py-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 text-amber-200 text-[11px] font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {isHomogenizing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{isHomogenizing ? L('pause_shear') : L('run_shear')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHomogenizerRpm(4200);
                    setShearMinutes(4);
                    setProcessTempC(74);
                    setCoEmulsifierRatioPct(8);
                  }}
                  className="p-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 cursor-pointer"
                  aria-label={L('reset_lbl')}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-stone-700 mb-1">
                  <span>{L('rpm_lbl')}</span>
                  <span className="font-mono tabular-nums text-amber-800 font-bold">
                    {homogenizerRpm.toLocaleString()} RPM
                  </span>
                </div>
                <input
                  type="range"
                  min={500}
                  max={8000}
                  step={100}
                  value={homogenizerRpm}
                  onChange={(e) => setHomogenizerRpm(Number(e.target.value))}
                  className="w-full accent-amber-700 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-stone-700 mb-1">
                  <span>{L('time_lbl')}</span>
                  <span className="font-mono tabular-nums text-amber-800 font-bold">{shearMinutes} min</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={15}
                  step={1}
                  value={shearMinutes}
                  onChange={(e) => setShearMinutes(Number(e.target.value))}
                  className="w-full accent-amber-700 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-stone-700 mb-1">
                  <span>{L('temp_lbl')}</span>
                  <span className="font-mono tabular-nums text-amber-800 font-bold">{processTempC} °C</span>
                </div>
                <input
                  type="range"
                  min={25}
                  max={85}
                  step={1}
                  value={processTempC}
                  onChange={(e) => setProcessTempC(Number(e.target.value))}
                  className="w-full accent-amber-700 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-stone-700 mb-1">
                  <span>{L('coemuls_lbl')}</span>
                  <span className="font-mono tabular-nums text-amber-800 font-bold">{coEmulsifierRatioPct}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={60}
                  step={1}
                  value={coEmulsifierRatioPct}
                  onChange={(e) => setCoEmulsifierRatioPct(Number(e.target.value))}
                  className="w-full accent-amber-700 cursor-pointer"
                />
              </div>
            </div>

            {/* Verdict Callout */}
            <div
              className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                hlbSim.stabilityStatus === 'optimal'
                  ? 'bg-emerald-50/75 border-emerald-200 text-emerald-950'
                  : hlbSim.stabilityStatus === 'attention'
                  ? 'bg-amber-50/80 border-amber-300 text-amber-950'
                  : 'bg-rose-50 border-rose-300 text-rose-950'
              }`}
            >
              {hlbSim.stabilityStatus === 'optimal' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : hlbSim.stabilityStatus === 'attention' ? (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <p className="leading-relaxed font-medium">
                {pickArEn(currentLang, hlbSim.verdictAr, hlbSim.verdictEn)}
              </p>
            </div>
          </div>

          {/* Right Animated Rotor-Stator Beaker & Telemetry Stage */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-b border-stone-100 pb-4">
              <div>
                <div className="text-[11px] font-semibold text-stone-500">{L('req_hlb')}</div>
                <div className="text-xl font-mono tabular-nums font-extrabold text-stone-950 mt-0.5">
                  {hlbSim.requiredHlb}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-stone-500">{L('sup_hlb')}</div>
                <div className="text-xl font-mono tabular-nums font-extrabold text-amber-700 mt-0.5">
                  {hlbSim.suppliedHlb}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-stone-500">{L('droplet_lbl')}</div>
                <div
                  className={`text-xl font-mono tabular-nums font-extrabold mt-0.5 ${
                    hlbSim.dropletSizeUm <= 3.5 ? 'text-emerald-800' : 'text-rose-700'
                  }`}
                >
                  {hlbSim.dropletSizeUm} <span className="text-xs font-normal text-stone-500">µm</span>
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-stone-500">{L('visc_lbl')}</div>
                <div className="text-xl font-mono tabular-nums font-extrabold text-stone-950 mt-0.5">
                  {hlbSim.predictedViscosityCp.toLocaleString()}{' '}
                  <span className="text-xs font-normal text-stone-500">cP</span>
                </div>
              </div>
            </div>

            {/* Calibrated SVG Borosilicate Beaker + Rotor-Stator Emulsion Viewport */}
            <div className="rounded-2xl bg-stone-950 p-5 border border-stone-800 flex flex-col sm:flex-row items-center gap-6">
              <svg
                viewBox="0 0 220 200"
                className="w-56 h-52 shrink-0"
                role="img"
                aria-label={L('tab_hlb')}
              >
                {/* Heating mantle plate */}
                <rect x={44} y={176} width={132} height={14} rx={4} fill="#292524" stroke="#57534e" strokeWidth={1} />
                <text x={110} y={186} textAnchor="middle" fill="#fbbf24" fontSize="8" fontFamily="monospace">
                  {processTempC}°C · {homogenizerRpm} RPM
                </text>

                {/* Emulsion liquid inside borosilicate beaker */}
                <path
                  d="M 58 58 L 58 164 Q 58 172 66 172 L 154 172 Q 162 172 162 164 L 162 58 Z"
                  fill={
                    hlbSim.emulsionType === 'clear_solution'
                      ? '#0c4a6e'
                      : hlbSim.emulsionType === 'anhydrous'
                      ? '#78350f'
                      : '#f5f5f4'
                  }
                  opacity={hlbSim.emulsionType === 'clear_solution' ? 0.55 : 0.92}
                />

                {/* Droplet dispersion microscope scatter */}
                {hlbSim.dropletSamples.map((d, idx) => (
                  <motion.circle
                    key={idx}
                    cx={60 + d.x}
                    cy={64 + d.y * 0.9}
                    r={d.r}
                    fill={d.kind === 'active' ? '#0284c7' : '#d97706'}
                    opacity={0.75}
                    animate={
                      isHomogenizing
                        ? {
                            cx: [60 + d.x, 60 + d.x + (idx % 2 === 0 ? 4 : -4), 60 + d.x],
                            cy: [64 + d.y * 0.9, 64 + d.y * 0.9 + (idx % 3 === 0 ? -3 : 3), 64 + d.y * 0.9],
                          }
                        : undefined
                    }
                    transition={{
                      repeat: Infinity,
                      duration: Math.max(0.45, 2.2 - homogenizerRpm / 5000),
                      ease: 'easeInOut',
                    }}
                  />
                ))}

                {/* Rotor-Stator SS316L Shaft */}
                <rect x={106} y={8} width={8} height={134} rx={2} fill="#a8a29e" />
                <rect x={96} y={136} width={28} height={16} rx={3} fill="#78716c" stroke="#e7e5e4" strokeWidth={1} />
                <motion.g
                  animate={isHomogenizing ? { rotate: 360 } : { rotate: 0 }}
                  transition={
                    isHomogenizing
                      ? { repeat: Infinity, duration: Math.max(0.18, 2200 / homogenizerRpm), ease: 'linear' }
                      : { duration: 0.2 }
                  }
                  transform="translate(110, 144)"
                >
                  <rect x={-16} y={-2} width={32} height={4} rx={1.5} fill="#f59e0b" />
                </motion.g>

                {/* Borosilicate beaker outline & ml graduation ticks */}
                <path
                  d="M 52 40 L 58 46 L 58 164 Q 58 172 66 172 L 154 172 Q 162 172 162 164 L 162 46 L 168 40"
                  fill="none"
                  stroke="#d6d3d1"
                  strokeWidth={2}
                />
                <line x1={62} y1={85} x2={72} y2={85} stroke="#78716c" strokeWidth={1} />
                <line x1={62} y1={115} x2={76} y2={115} stroke="#78716c" strokeWidth={1} />
                <line x1={62} y1={145} x2={72} y2={145} stroke="#78716c" strokeWidth={1} />
              </svg>

              <div className="space-y-3 text-xs text-stone-300 flex-1">
                <div className="font-mono text-[11px] text-amber-300 font-bold">
                  HLB Δ = {hlbSim.hlbDelta} · {hlbSim.emulsionType.toUpperCase()}
                </div>
                <div className="grid grid-cols-2 gap-3 font-mono tabular-nums text-[11px] bg-stone-900/90 p-3 rounded-xl border border-stone-800">
                  <div>
                    <div className="text-stone-400">Oil Phase</div>
                    <div className="text-white font-bold">{result.oilPercent.toFixed(1)}%</div>
                  </div>
                  <div>
                    <div className="text-stone-400">Emulsifier</div>
                    <div className="text-white font-bold">{result.emulsifierPercent.toFixed(1)}%</div>
                  </div>
                  <div>
                    <div className="text-stone-400">Emuls / Oil</div>
                    <div className="text-amber-300 font-bold">{(result.emulsifierToOilRatio * 100).toFixed(0)}%</div>
                  </div>
                  <div>
                    <div className="text-stone-400">Water Phase</div>
                    <div className="text-sky-300 font-bold">{result.waterPercent.toFixed(1)}%</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================== SIMULATOR 2: DIGITAL pH TITRATION LAB ===================== */}
      {simTab === 'ph_titration' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs space-y-5">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <h3 className="text-sm font-bold text-stone-950 flex items-center gap-2">
                <Droplets className="w-4 h-4 text-amber-700 shrink-0" />
                <span>{L('tab_ph')}</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setAcidDrops(0);
                  setBaseDrops(0);
                }}
                className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{L('reset_lbl')}</span>
              </button>
            </div>

            {/* Target Window Buttons */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-stone-700">{L('target_win_lbl')}</div>
              <div className="grid grid-cols-1 gap-2">
                {(
                  [
                    { id: 'skin_neutral' as const, label: L('win_neutral') },
                    { id: 'aha_bha_acid' as const, label: L('win_bha') },
                    { id: 'vit_c_bright' as const, label: L('win_vitc') },
                  ] as const
                ).map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setTargetBufferProfile(w.id)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold text-start border cursor-pointer transition-colors ${
                      targetBufferProfile === w.id
                        ? 'bg-stone-900 text-amber-200 border-stone-900'
                        : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Citric Acid & Base Drop Steppers */}
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-stone-700 mb-1">
                  <span>{L('citric_drops_lbl')}</span>
                  <span className="font-mono tabular-nums text-rose-700 font-bold">{acidDrops} drops</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={25}
                  step={1}
                  value={acidDrops}
                  onChange={(e) => setAcidDrops(Number(e.target.value))}
                  className="w-full accent-rose-600 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-semibold text-stone-700 mb-1">
                  <span>{L('base_drops_lbl')}</span>
                  <span className="font-mono tabular-nums text-sky-700 font-bold">{baseDrops} drops</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={25}
                  step={1}
                  value={baseDrops}
                  onChange={(e) => setBaseDrops(Number(e.target.value))}
                  className="w-full accent-sky-600 cursor-pointer"
                />
              </div>
            </div>

            <div
              className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                phSim.isWithinTarget
                  ? 'bg-emerald-50/75 border-emerald-200 text-emerald-950'
                  : 'bg-amber-50/80 border-amber-300 text-amber-950'
              }`}
            >
              {phSim.isWithinTarget ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <p className="leading-relaxed font-medium">
                {pickArEn(currentLang, phSim.recommendationAr, phSim.recommendationEn)}
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs space-y-5">
            <div className="grid grid-cols-3 gap-4 border-b border-stone-100 pb-4">
              <div>
                <div className="text-[11px] font-semibold text-stone-500">{L('base_ph_lbl')}</div>
                <div className="text-xl font-mono tabular-nums font-extrabold text-stone-700 mt-0.5">
                  pH {phSim.baselinePh}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-stone-500">{L('calib_ph_lbl')}</div>
                <div
                  className={`text-2xl font-mono tabular-nums font-extrabold mt-0.5 ${
                    phSim.isWithinTarget ? 'text-emerald-800' : 'text-amber-700'
                  }`}
                >
                  pH {phSim.calibratedPh}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-stone-500">Target Window</div>
                <div className="text-xl font-mono tabular-nums font-extrabold text-stone-950 mt-0.5">
                  {phSim.targetMin}–{phSim.targetMax}
                </div>
              </div>
            </div>

            {/* Universal pH Colorimetric Scale & Digital Probe SVG */}
            <div className="rounded-2xl bg-stone-950 p-4 border border-stone-800 space-y-2">
              <svg viewBox="0 0 280 90" className="w-full h-24" role="img" aria-label={L('tab_ph')}>
                <text x={12} y={18} fill="#a8a29e" fontSize="9" fontFamily="monospace">
                  SPEAR ELECTRODE · BUFFER x{phSim.bufferStrength} · Δ {phSim.calibratedPh >= phSim.baselinePh ? '+' : ''}
                  {(phSim.calibratedPh - phSim.baselinePh).toFixed(2)}
                </text>
                {PH_SWATCHES.map((sw) => (
                  <g key={sw.ph}>
                    <rect x={sw.x} y={32} width={34} height={18} rx={3} fill={sw.color} />
                    <text
                      x={sw.x + 17}
                      y={64}
                      textAnchor="middle"
                      fill="#d6d3d1"
                      fontSize="9"
                      fontFamily="monospace"
                    >
                      {sw.ph}
                    </text>
                  </g>
                ))}
                {/* Moving calibrated probe needle */}
                <motion.g
                  initial={false}
                  animate={{ x: phNeedleX }}
                  transition={{ type: 'spring', stiffness: 300, damping: 24 }}
                >
                  <polygon points="-5,26 5,26 0,32" fill="#fbbf24" />
                  <line x1={0} y1={28} x2={0} y2={54} stroke="#ffffff" strokeWidth={2} />
                </motion.g>
              </svg>
            </div>

            {/* Active Compatibility Matrix */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {phSim.checks.map((c) => (
                <div
                  key={c.id}
                  className={`p-3 rounded-xl border text-xs flex items-start justify-between gap-2 ${
                    c.inRange
                      ? 'bg-emerald-50/60 border-emerald-200 text-emerald-950'
                      : 'bg-rose-50/70 border-rose-200 text-rose-950'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="font-bold">{pickArEn(currentLang, c.nameAr, c.nameEn)}</div>
                    <div className="text-[11px] font-mono opacity-80">{c.idealWindow}</div>
                  </div>
                  {c.inRange ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 shrink-0 text-rose-700" />
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ===================== SIMULATOR 3: ACCELERATED STABILITY CHAMBER ===================== */}
      {simTab === 'stability_chamber' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs space-y-5">
            <h3 className="text-sm font-bold text-stone-950 flex items-center gap-2 border-b border-stone-100 pb-3">
              <Thermometer className="w-4 h-4 text-amber-700 shrink-0" />
              <span>{L('tab_chamber')}</span>
            </h3>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-stone-700">{L('chamber_mode_lbl')}</div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: '4c_cold' as const, label: L('temp_4c') },
                    { id: '25c_ambient' as const, label: L('temp_25c') },
                    { id: '45c_accelerated' as const, label: L('temp_45c') },
                    { id: 'freeze_thaw' as const, label: L('temp_freeze') },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setTempMode(m.id)}
                    className={`px-3 py-2 rounded-xl text-[11px] font-bold border cursor-pointer transition-colors ${
                      tempMode === m.id
                        ? 'bg-stone-900 text-amber-200 border-stone-900'
                        : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold text-stone-700">{L('pack_shield_lbl')}</div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'amber_glass' as const, label: L('pack_amber') },
                    { id: 'airless_pump' as const, label: L('pack_airless') },
                    { id: 'clear_pet' as const, label: L('pack_pet') },
                    { id: 'open_jar' as const, label: L('pack_jar') },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPackagingType(p.id)}
                    className={`px-3 py-2 rounded-xl text-[11px] font-bold border cursor-pointer transition-colors ${
                      packagingType === p.id
                        ? 'bg-stone-900 text-amber-200 border-stone-900'
                        : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-semibold text-stone-700 mb-1">
                <span>{L('centrifuge_lbl')}</span>
                <span className="font-mono tabular-nums text-amber-800 font-bold">
                  {centrifugeRpm.toLocaleString()} RPM
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={4000}
                step={500}
                value={centrifugeRpm}
                onChange={(e) => setCentrifugeRpm(Number(e.target.value))}
                className="w-full accent-amber-700 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-semibold text-stone-700 mb-1">
                <span>{L('week_inspect_lbl')}</span>
                <span className="font-mono tabular-nums text-amber-800 font-bold">
                  W{inspectWeek} ({chamberSim.currentPoint.simulatedMonths}M)
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={12}
                step={1}
                value={inspectWeek}
                onChange={(e) => setInspectWeek(Number(e.target.value))}
                className="w-full accent-amber-700 cursor-pointer"
              />
            </div>

            {onApplyRecommendedPao && (
              <button
                type="button"
                onClick={() => onApplyRecommendedPao(chamberSim.recommendedPaoMonths)}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-800 hover:bg-amber-900 text-white font-bold text-xs cursor-pointer transition-colors"
              >
                {L('sync_pao_btn')} ({chamberSim.recommendedPaoMonths}M)
              </button>
            )}
          </div>

          <div className="lg:col-span-7 bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs space-y-5">
            <div className="grid grid-cols-3 gap-4 border-b border-stone-100 pb-4">
              <div>
                <div className="text-[11px] font-semibold text-stone-500">{L('visc_ret_lbl')}</div>
                <div className="text-xl font-mono tabular-nums font-extrabold text-amber-700 mt-0.5">
                  {chamberSim.currentPoint.viscosityPct}%
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-stone-500">{L('integ_lbl')}</div>
                <div className="text-xl font-mono tabular-nums font-extrabold text-sky-700 mt-0.5">
                  {chamberSim.currentPoint.activeIntegrityPct}%
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-stone-500">{L('shelf_lbl')}</div>
                <div className="text-xl font-mono tabular-nums font-extrabold text-stone-950 mt-0.5">
                  {chamberSim.predictedShelfLifeMonths}M{' '}
                  <span className="text-xs font-normal text-stone-500">
                    (PAO {chamberSim.recommendedPaoMonths}M)
                  </span>
                </div>
              </div>
            </div>

            {/* Dual-Axis Decay SVG Curve (ISO/TR 18811) */}
            <div className="rounded-2xl bg-stone-950 p-4 border border-stone-800 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-stone-300">
                <span className="text-amber-300">━━ {L('visc_ret_lbl')}</span>
                <span className="text-sky-300">┅┅ {L('integ_lbl')}</span>
                <span>
                  W{chamberSim.currentPoint.week} · ΔpH {chamberSim.currentPoint.phDrift}
                </span>
              </div>

              <svg viewBox="0 0 320 130" className="w-full h-44" role="img" aria-label={L('tab_chamber')}>
                {/* Gridlines */}
                {[100, 80, 60, 40].map((val) => (
                  <g key={val}>
                    <line
                      x1={padX}
                      y1={toY(val)}
                      x2={padX + chartW}
                      y2={toY(val)}
                      stroke="#292524"
                      strokeWidth={1}
                    />
                    <text x={4} y={toY(val) + 3} fill="#78716c" fontSize="8" fontFamily="monospace">
                      {val}%
                    </text>
                  </g>
                ))}

                {/* Curves */}
                <polyline
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth={2.2}
                  points={viscPath}
                />
                <polyline
                  fill="none"
                  stroke="#38bdf8"
                  strokeWidth={2}
                  strokeDasharray="4 3"
                  points={integPath}
                />

                {/* Active Week Hairline & Interactive Points */}
                <line
                  x1={toX(inspectWeek)}
                  y1={padY}
                  x2={toX(inspectWeek)}
                  y2={padY + chartH}
                  stroke="#e7e5e4"
                  strokeWidth={1}
                  strokeDasharray="2 2"
                />
                {chamberSim.timeline.map((pt) => (
                  <circle
                    key={pt.week}
                    cx={toX(pt.week)}
                    cy={toY(pt.viscosityPct)}
                    r={pt.week === inspectWeek ? 4.5 : 2.2}
                    fill={pt.week === inspectWeek ? '#fbbf24' : '#78716c'}
                    className="cursor-pointer"
                    onClick={() => setInspectWeek(pt.week)}
                  />
                ))}

                {[0, 3, 6, 9, 12].map((wk) => (
                  <text
                    key={wk}
                    x={toX(wk)}
                    y={122}
                    textAnchor="middle"
                    fill="#a8a29e"
                    fontSize="8"
                    fontFamily="monospace"
                  >
                    W{wk}
                  </text>
                ))}
              </svg>
            </div>

            <div
              className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                chamberSim.verdict === 'passed'
                  ? 'bg-emerald-50/75 border-emerald-200 text-emerald-950'
                  : chamberSim.verdict === 'monitor'
                  ? 'bg-amber-50/80 border-amber-300 text-amber-950'
                  : 'bg-rose-50 border-rose-300 text-rose-950'
              }`}
            >
              {chamberSim.verdict === 'passed' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : chamberSim.verdict === 'monitor' ? (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <p className="leading-relaxed font-medium">
                {pickArEn(currentLang, chamberSim.verdictAr, chamberSim.verdictEn)}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ===================== SIMULATOR 4: SENSORY RADAR & ABSORPTION ===================== */}
      {simTab === 'sensory_radar' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Radar Polygon Chart */}
          <div className="lg:col-span-6 bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs space-y-4">
            <h3 className="text-sm font-bold text-stone-950 flex items-center gap-2 border-b border-stone-100 pb-3">
              <Sparkles className="w-4 h-4 text-amber-700 shrink-0" />
              <span>{L('tab_sensory')}</span>
            </h3>

            <div className="flex flex-col sm:flex-row items-center gap-5">
              <svg
                viewBox="0 0 270 230"
                className="w-64 h-56 shrink-0"
                role="img"
                aria-label={L('tab_sensory')}
              >
                {/* Concentric grid pentagons */}
                {[0.25, 0.5, 0.75, 1].map((scale) => (
                  <polygon
                    key={scale}
                    fill="none"
                    stroke="#e7e5e4"
                    strokeWidth={1}
                    points={[0, 1, 2, 3, 4]
                      .map((idx) => {
                        const pt = getRadarPt(idx, scale);
                        return `${pt.x},${pt.y}`;
                      })
                      .join(' ')}
                  />
                ))}
                {/* Radial axis lines */}
                {radarValues.map((v, idx) => {
                  const pt = getRadarPt(idx, 1);
                  const lblPt = getRadarPt(idx, 1.18);
                  return (
                    <g key={v.key}>
                      <line x1={radarCx} y1={radarCy} x2={pt.x} y2={pt.y} stroke="#d6d3d1" strokeWidth={1} />
                      <text
                        x={lblPt.x}
                        y={lblPt.y}
                        textAnchor="middle"
                        fill="#44403c"
                        fontSize="8.5"
                        fontWeight="bold"
                        fontFamily="monospace"
                      >
                        {v.value}
                      </text>
                    </g>
                  );
                })}
                {/* Active Formula Radar Fill */}
                <polygon
                  points={radarDataPoly}
                  fill="#d97706"
                  fillOpacity={0.22}
                  stroke="#b45309"
                  strokeWidth={2}
                />
                {radarValues.map((v, idx) => {
                  const pt = getRadarPt(idx, v.value / 100);
                  return <circle key={v.key} cx={pt.x} cy={pt.y} r={3.5} fill="#92400e" />;
                })}
              </svg>

              <div className="flex-1 w-full space-y-2.5">
                {radarValues.map((v) => (
                  <div key={v.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-stone-800">{v.label}</span>
                      <span className="font-mono tabular-nums font-bold text-amber-800">{v.value}/100</span>
                    </div>
                    <svg viewBox="0 0 100 4" preserveAspectRatio="none" className="w-full h-1.5 rounded-full bg-stone-100">
                      <rect x={0} y={0} width={v.value} height={4} fill="#b45309" />
                    </svg>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 text-xs text-amber-950 font-medium leading-relaxed">
              {pickArEn(currentLang, sensorySim.skinFeelAr, sensorySim.skinFeelEn)}
            </div>
          </div>

          {/* Skin Patch Absorption Timeline */}
          <div className="lg:col-span-6 bg-white rounded-2xl border border-stone-200 p-5 shadow-2xs space-y-4">
            <h3 className="text-sm font-bold text-stone-950 flex items-center gap-2 border-b border-stone-100 pb-3">
              <Activity className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{L('abs_curve_title')}</span>
            </h3>

            <div className="space-y-3">
              {sensorySim.absorptionTimeline.map((pt) => (
                <div key={pt.timeLabel} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                    <span className="font-bold text-stone-900">{pt.timeLabel}</span>
                    <span className="text-emerald-800 font-semibold">
                      {L('epidermal_lbl')}: {pt.epidermalAbsorbedPct}%
                    </span>
                  </div>
                  <svg viewBox="0 0 100 5" preserveAspectRatio="none" className="w-full h-2.5 rounded-full bg-stone-100">
                    <rect x={0} y={0} width={pt.epidermalAbsorbedPct} height={5} fill="#047857" />
                    <rect
                      x={pt.epidermalAbsorbedPct}
                      y={0}
                      width={pt.surfaceFilmPct}
                      height={5}
                      fill="#d97706"
                      opacity={0.45}
                    />
                  </svg>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
