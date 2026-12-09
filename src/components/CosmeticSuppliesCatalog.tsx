import React, { useState, useMemo } from 'react';
import {
  Search,
  Wrench,
  Check,
  Plus,
  PackageCheck,
  Microscope,
  ShieldCheck,
} from 'lucide-react';
import { SupportedLanguage } from '../types/i18n';
import { LText, makeT, pickArEn } from '../لغات/localize';
import {
  LAB_SUPPLY_CATEGORIES,
  COSMETIC_LAB_SUPPLIES,
  calculateLabEquipmentAndPackagingBudget,
  type LabSupplyCategory,
} from '../utils/cosmeticLabSupplies';

interface CosmeticSuppliesCatalogProps {
  currentLang: SupportedLanguage;
  currencyCode?: string;
  unitCount: number;
  selectedEquipmentIds: string[];
  selectedPackagingId: string;
  onToggleEquipment: (id: string) => void;
  onSelectPackaging: (id: string) => void;
}

const S = {
  hub_title: { ar: 'موسوعة تجهيزات المعامل، الأدوات، العبوات ومستلزمات التجميل الشاملة', en: 'Complete Cosmetics Lab Equipment, Tools, PPE & Packaging Supply Hub', fr: 'Équipements de laboratoire, outils, EPI & emballages cosmétiques', es: 'Equipos de laboratorio, herramientas, EPP y envases cosméticos', it: 'Attrezzature da laboratorio, strumenti, DPI & packaging', de: 'Komplette Kosmetik-Laborausstattung, Werkzeuge & Verpackungen', ru: 'Оборудование лаборатории, инструменты, СИЗ и упаковка', zh: '完整化妆品实验室设备、器具、洁净耗材与包材库', tr: 'Eksiksiz Kozmetik Laboratuvar Ekipmanları, Araçlar ve Ambalajlar', fa: 'مجموعه کامل تجهیزات آزمایشگاه، ابزارها، ملزومات و بسته‌بندی آرایشی' },
  hub_sub: { ar: 'كل ما يلزم لتأسيس وتشغيل معمل تجميل وعطور احترافي: أجهزة التجانس والقياس QC، الزجاجيات البورسليكات، التعقيم GMP، والعبوات الفاخرة مربوطة بتكلفة تشغيلتك.', en: 'Everything required to outfit and run a certified cosmetics lab: shear homogenizers, QC meters, borosilicate glassware, 70% IPA PPE, and UV/airless packaging linked to your batch budget.', fr: 'Tout pour équiper un laboratoire cosmétique : homogénéisateurs, instruments CQ, verrerie borosilicatée, EPI et flacons Airless reliés à votre budget.', es: 'Todo para equipar tu laboratorio cosmético: homogeneizadores, medidores CC, vidrio borosilicato y envases Airless vinculados al lote.', it: 'Tutto per allestire un laboratorio cosmetico: omogeneizzatori, strumenti CQ, vetreria e flaconi Airless collegati al budget.', de: 'Alles für ein professionelles Kosmetiklabor: Homogenisatoren, QC-Messgeräte, Borosilikatglas, PSA und Airless-Verpackungen.', ru: 'Всё для оснащения косметической лаборатории: гомогенизаторы, приборы ОТК, посуда, СИЗ и упаковка.', zh: '打造合规化妆品研发室所需的全套设备：高剪切均质机、质检仪器、硼硅玻璃器皿、GMP 防护与高阻隔包材。', tr: 'Profesyonel kozmetik laboratuvarı için gereken her şey: homojenizatörler, QC cihazları, borosilikat camlar ve ambalajlar.', fa: 'تمام نیازهای تجهیز و راه‌اندازی آزمایشگاه تخصصی آرایشی: هموژنایزر، دستگاه‌های QC، ظروف بوروسیلیکات و بسته‌بندی لوکس.' },
  search_ph: { ar: 'ابحث عن جهاز، عبوة، أو أداة (مثال: pH، Airless، بورسليكات، مجانس)…', en: 'Search equipment, vessel, or supply (e.g. pH, Airless, Borosilicate, Homogenizer)…', fr: 'Rechercher un équipement, flacon ou outil…', es: 'Buscar equipo, envase o herramienta…', it: 'Cerca attrezzatura, flacone o strumento…', de: 'Gerät, Verpackung oder Werkzeug suchen…', ru: 'Поиск оборудования, тары или инструмента…', zh: '搜索设备、器具、耗材或包材…', tr: 'Ekipman, ambalaj veya araç ara…', fa: 'جستجوی دستگاه، ابزار یا بسته‌بندی…' },
  all_cats: { ar: 'كل التجهيزات والأقسام', en: 'All Categories', fr: 'Toutes catégories', es: 'Todas las categorías', it: 'Tutte le categorie', de: 'Alle Bereiche', ru: 'Все разделы', zh: '全部分类', tr: 'Tüm Kategoriler', fa: 'همه دسته‌ها' },
  capex_lbl: { ar: 'إجمالي تجهيزات المختبر المختارة', en: 'Selected Lab Hardware CapEx', fr: 'Budget équipement labo', es: 'Inversión equipo lab', it: 'Budget attrezzature lab', de: 'Ausgewählte Laborausstattung', ru: 'Бюджет оборудования', zh: '已选实验室设备投入', tr: 'Seçilen Laboratuvar Donanımı', fa: 'برآورد تجهیزات آزمایشگاه انتخاب‌شده' },
  pack_unit_lbl: { ar: 'العبوة المختارة للدفعة', en: 'Active Batch Vessel / Unit', fr: 'Flacon actif / unité', es: 'Envase activo / unidad', it: 'Flacone attivo / unità', de: 'Aktives Gebinde / Stk', ru: 'Тара / шт.', zh: '当前批次选用包材', tr: 'Aktif Parti Ambalajı', fa: 'ظرف انتخاب‌شده برای دسته' },
  pack_batch_lbl: { ar: 'تكلفة عبوات الدفعة', en: 'Batch Packaging Cost', fr: 'Coût emballage du lot', es: 'Coste envases lote', it: 'Costo packaging lotto', de: 'Verpackungskosten Charge', ru: 'Стоимость тары партии', zh: '整批包材总成本', tr: 'Parti Ambalaj Maliyeti', fa: 'هزینه بسته‌بندی کل دسته' },
  tools_count_lbl: { ar: 'عدد العناصر المجهزة', en: 'Provisioned Tools Count', fr: 'Outils provisionnés', es: 'Herramientas seleccionadas', it: 'Strumenti selezionati', de: 'Ausgewählte Geräte', ru: 'Выбрано позиций', zh: '已配置设备与耗材数', tr: 'Seçili Araç Sayısı', fa: 'تعداد اقلام انتخاب‌شده' },
  use_vessel_btn: { ar: 'اعتماد للدفعة النشطة', en: 'Select for Active Batch', fr: 'Utiliser pour ce lot', es: 'Elegir para este lote', it: 'Usa per questo lotto', de: 'Für Charge wählen', ru: 'Выбрать для партии', zh: '选作当前批次包材', tr: 'Aktif Parti İçin Seç', fa: 'انتخاب برای دسته فعال' },
  active_vessel_btn: { ar: 'معتمد للدفعة النشطة', en: 'Active Batch Vessel', fr: 'Flacon actif', es: 'Envase activo', it: 'Flacone attivo', de: 'Aktiv für Charge', ru: 'Выбрано для партии', zh: '已选作批次包材', tr: 'Aktif Ambalaj', fa: 'ظرف فعال دسته' },
  add_kit_btn: { ar: 'إضافة لتجهيز المعمل', en: 'Include in Lab Setup', fr: 'Ajouter au labo', es: 'Añadir al taller', it: 'Aggiungi al lab', de: 'Zum Labor hinzufügen', ru: 'Добавить в набор', zh: '加入实验室清单', tr: 'Laboratuvara Ekle', fa: 'افزودن به تجهیزات آزمایشگاه' },
  in_kit_btn: { ar: 'مضاف في تجهيز المعمل', en: 'Included in Lab Kit', fr: 'Inclus dans le labo', es: 'Incluido en el lab', it: 'Incluso nel lab', de: 'Im Labor-Kit', ru: 'В комплекте', zh: '已在清单中', tr: 'Laboratuvar Kitinde', fa: 'موجود در لیست آزمایشگاه' },
} satisfies Record<string, LText>;

export const CosmeticSuppliesCatalog: React.FC<CosmeticSuppliesCatalogProps> = ({
  currentLang,
  currencyCode = 'SAR',
  unitCount,
  selectedEquipmentIds,
  selectedPackagingId,
  onToggleEquipment,
  onSelectPackaging,
}) => {
  const L = makeT(currentLang, S);
  const [catFilter, setCatFilter] = useState<'all' | LabSupplyCategory>('all');
  const [query, setQuery] = useState<string>('');

  const budget = useMemo(
    () =>
      calculateLabEquipmentAndPackagingBudget({
        selectedEquipmentIds,
        selectedPackagingId,
        unitCount,
      }),
    [selectedEquipmentIds, selectedPackagingId, unitCount],
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return COSMETIC_LAB_SUPPLIES.filter((item) => {
      if (catFilter !== 'all' && item.category !== catFilter) return false;
      if (!q) return true;
      return (
        item.nameAr.toLowerCase().includes(q) ||
        item.nameEn.toLowerCase().includes(q) ||
        item.specAr.toLowerCase().includes(q) ||
        item.specEn.toLowerCase().includes(q) ||
        item.materialOrGrade.toLowerCase().includes(q) ||
        item.gmpClause.toLowerCase().includes(q)
      );
    });
  }, [catFilter, query]);

  const equipmentSet = useMemo(() => new Set(selectedEquipmentIds), [selectedEquipmentIds]);

  return (
    <div className="space-y-6">
      {/* Summary Header & Live Lab CapEx / Packaging Budget Strip */}
      <div className="bg-white rounded-3xl border border-stone-200 p-6 shadow-2xs space-y-5">
        <div className="space-y-1.5 max-w-3xl">
          <div className="flex items-center gap-2 text-xs font-mono font-bold text-amber-800">
            <Microscope className="w-4 h-4 text-amber-700 shrink-0" />
            <span>{COSMETIC_LAB_SUPPLIES.length} Lab Instruments · Glassware · PPE · Packaging</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold font-serif-luxury text-stone-950">
            {L('hub_title')}
          </h2>
          <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">{L('hub_sub')}</p>
        </div>

        <div className="pt-4 border-t border-stone-100 grid grid-cols-2 lg:grid-cols-4 gap-5">
          <div>
            <div className="text-[11px] font-semibold text-stone-500">{L('capex_lbl')}</div>
            <div className="text-xl font-mono tabular-nums font-extrabold text-stone-950 mt-0.5">
              {budget.equipmentCapexSar.toLocaleString()} {currencyCode}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-semibold text-stone-500">{L('tools_count_lbl')}</div>
            <div className="text-xl font-mono tabular-nums font-extrabold text-amber-800 mt-0.5">
              {budget.selectedToolsCount}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-semibold text-stone-500">{L('pack_unit_lbl')}</div>
            <div className="text-xs font-bold text-stone-900 mt-1 truncate">
              {budget.packagingItem
                ? pickArEn(currentLang, budget.packagingItem.nameAr, budget.packagingItem.nameEn)
                : '—'}
            </div>
            <div className="text-[11px] font-mono tabular-nums text-stone-500">
              {budget.packagingUnitSar.toFixed(2)} {currencyCode}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-semibold text-stone-500">{L('pack_batch_lbl')}</div>
            <div className="text-xl font-mono tabular-nums font-extrabold text-emerald-800 mt-0.5">
              {budget.packagingBatchSar.toFixed(2)} {currencyCode}
            </div>
          </div>
        </div>
      </div>

      {/* Search & Category Filter Controls */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-2xs space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-stone-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={L('search_ph')}
            className="w-full ps-10 pe-4 py-2.5 rounded-xl border border-stone-200 bg-stone-50 text-xs text-stone-900 focus:outline-none focus:border-amber-700"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCatFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              catFilter === 'all'
                ? 'bg-stone-950 text-amber-200 border-stone-950'
                : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
            }`}
          >
            {L('all_cats')} ({COSMETIC_LAB_SUPPLIES.length})
          </button>
          {LAB_SUPPLY_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCatFilter(cat.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                catFilter === cat.id
                  ? 'bg-stone-950 text-amber-200 border-stone-950'
                  : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
              }`}
            >
              {pickArEn(currentLang, cat.titleAr, cat.titleEn)}
            </button>
          ))}
        </div>
      </div>

      {/* Supplies & Lab Equipment Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredItems.map((item) => {
          const isPack = Boolean(item.isPackaging);
          const isActive = isPack ? selectedPackagingId === item.id : equipmentSet.has(item.id);
          return (
            <article
              key={item.id}
              className={`rounded-2xl border p-5 shadow-2xs flex flex-col justify-between gap-4 transition-colors ${
                isActive
                  ? 'bg-amber-50/40 border-amber-500'
                  : 'bg-white border-stone-200 hover:border-amber-300'
              }`}
            >
              <div className="space-y-2.5">
                <div className="text-[11px] font-mono text-stone-500 flex items-center justify-between gap-2">
                  <span className="font-bold text-amber-800">{item.gmpClause}</span>
                  <span>{item.materialOrGrade}</span>
                </div>

                <h3 className="text-sm font-bold text-stone-950 leading-snug">
                  {pickArEn(currentLang, item.nameAr, item.nameEn)}
                </h3>

                <div className="text-[11px] font-mono text-stone-600">{item.capacityOrRange}</div>

                <p className="text-xs text-stone-600 leading-relaxed">
                  {pickArEn(currentLang, item.specAr, item.specEn)}
                </p>
              </div>

              <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-2">
                <span className="text-xs font-mono tabular-nums font-bold text-stone-900">
                  {item.unitCostSar.toLocaleString()} {currencyCode}
                </span>

                {isPack ? (
                  <button
                    type="button"
                    onClick={() => onSelectPackaging(item.id)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-emerald-800 text-white'
                        : 'bg-stone-900 hover:bg-amber-900 text-white'
                    }`}
                  >
                    {isActive ? <PackageCheck className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                    <span>{isActive ? L('active_vessel_btn') : L('use_vessel_btn')}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onToggleEquipment(item.id)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-emerald-800 text-white'
                        : 'bg-stone-100 hover:bg-stone-200 text-stone-800 border border-stone-200'
                    }`}
                  >
                    {isActive ? <Check className="w-3.5 h-3.5" /> : <Wrench className="w-3.5 h-3.5" />}
                    <span>{isActive ? L('in_kit_btn') : L('add_kit_btn')}</span>
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Integrated Station Summary Note */}
      <div className="rounded-2xl bg-stone-50 border border-stone-200 p-4 flex items-center gap-3 text-xs text-stone-700">
        <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
        <span>
          {pickArEn(
            currentLang,
            'يتم ربط تكلفة العبوة المختارة تلقائياً بحاسبة تكلفة الوحدة وإجمالي الدفعة داخل معمل التركيب التجميلي.',
            'Your selected packaging vessel automatically updates finished-unit COGS and total batch cost inside the Formulation Workbench.',
          )}
        </span>
      </div>
    </div>
  );
};
