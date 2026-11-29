import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  BellRing,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  FlaskConical,
  LogOut,
  AlertCircle,
  Sparkles,
  X,
} from 'lucide-react';
import { SupportedLanguage } from '../types/i18n';
import { isRTL } from '../لغات/localizedContent';
import { LText, LOCALE_MAP, fmt, localeDate, makeT } from '../لغات/localize';
import {
  GoogleCalendarAuthError,
  GoogleCalendarEventResult,
  createGoogleCalendarMacerationEvent,
  getGoogleCalendarAccessToken,
  googleCalendarSignIn,
  googleCalendarSignOut,
  initGoogleCalendarAuth,
} from '../services/googleCalendarClient';

interface MacerationVisualCalendarProps {
  currentLang?: SupportedLanguage;
  startDateIso: string;
  endDateIso: string;
  todayIso: string;
  macerationDays: number;
  elapsedDays: number;
  remainingDays: number;
  progressPercent: number;
  isFinished: boolean;
  formulaTitle: string;
  batchCode: string;
}

const CAL_STRINGS = {
  section_title: {
    ar: 'التقويم البصري لمسار التعتيق وتنبيهات Google Calendar',
    en: 'Visual Maceration Calendar & Google Calendar Reminders',
    fr: 'Calendrier visuel de macération et rappels Google Calendar',
    es: 'Calendario visual de maceración y recordatorios de Google Calendar',
    it: 'Calendario visivo di macerazione e promemoria Google Calendar',
    de: 'Visueller Reifungskalender & Google Kalender-Erinnerungen',
    ru: 'Визуальный календарь мацерации и напоминания Google Календаря',
    zh: '可视化陈化日历与 Google 日历提醒',
    tr: 'Görsel Dinlendirme Takvimi ve Google Takvim Hatırlatıcıları',
    fa: 'تقویم بصری مسیر کهنه‌سازی و یادآوری‌های Google Calendar',
  },
  section_subtitle: {
    ar: 'تتبع يوم التعتيق الحالي وموعد النضوج التام بصرياً، وجدول تذكيراً مباشراً في تقويم Google الخاص بك.',
    en: 'Track your current aging day and expected maturation date visually, and schedule a reminder directly in Google Calendar.',
    fr: 'Suivez visuellement votre jour de macération actuel et la date d’achèvement prévue, et planifiez un rappel dans Google Calendar.',
    es: 'Siga visualmente su día actual de maceración y la fecha prevista de finalización, y programe un recordatorio en Google Calendar.',
    it: 'Monitora visivamente il giorno attuale di macerazione e la data prevista di completamento, e programma un promemoria su Google Calendar.',
    de: 'Verfolgen Sie Ihren aktuellen Reifetag und das voraussichtliche Enddatum visuell und planen Sie eine Erinnerung in Google Kalender.',
    ru: 'Отслеживайте текущий день мацерации и ожидаемую дату созревания и создавайте напоминания в Google Календаре.',
    zh: '直观追踪当前陈化天数与预计完成日期，并直接在 Google 日历中创建提醒。',
    tr: 'Mevcut dinlendirme gününüzü ve beklenen tamamlanma tarihini görsel olarak takip edin, Google Takvim’e hatırlatıcı ekleyin.',
    fa: 'روز فعلی کهنه‌سازی و تاریخ پیش‌بینی‌شده رسیدن عطر را به‌صورت بصری دنبال کنید و در تقویم Google یادآوری ثبت نمایید.',
  },
  current_maceration_date: {
    ar: 'تاريخ التعتيق الحالي (اليوم)',
    en: 'Current Maceration Date (Today)',
    fr: 'Date actuelle de macération (aujourd’hui)',
    es: 'Fecha actual de maceración (hoy)',
    it: 'Data attuale di macerazione (oggi)',
    de: 'Aktuelles Reifedatum (heute)',
    ru: 'Текущая дата мацерации (сегодня)',
    zh: '当前陈化日期（今天）',
    tr: 'Mevcut Dinlendirme Tarihi (Bugün)',
    fa: 'تاریخ فعلی کهنه‌سازی (امروز)',
  },
  expected_completion_date: {
    ar: 'التاريخ المتوقع لانتهاء التعتيق',
    en: 'Expected Completion Date',
    fr: 'Date d’achèvement prévue',
    es: 'Fecha prevista de finalización',
    it: 'Data prevista di completamento',
    de: 'Voraussichtliches Abschlussdatum',
    ru: 'Ожидаемая дата завершения',
    zh: '预计完成日期',
    tr: 'Beklenen Tamamlanma Tarihi',
    fa: 'تاریخ پیش‌بینی‌شده پایان کهنه‌سازی',
  },
  day_progress_tpl: {
    ar: 'اليوم {elapsed} من {total}',
    en: 'Day {elapsed} of {total}',
    fr: 'Jour {elapsed} sur {total}',
    es: 'Día {elapsed} de {total}',
    it: 'Giorno {elapsed} di {total}',
    de: 'Tag {elapsed} von {total}',
    ru: 'День {elapsed} из {total}',
    zh: '第 {elapsed} / {total} 天',
    tr: '{total} günden {elapsed}. gün',
    fa: 'روز {elapsed} از {total}',
  },
  ready_badge: {
    ar: 'جاهز للاستخدام ✨',
    en: 'Ready to Wear ✨',
    fr: 'Prêt à porter ✨',
    es: 'Listo para usar ✨',
    it: 'Pronto da indossare ✨',
    de: 'Tragefertig ✨',
    ru: 'Готов к использованию ✨',
    zh: '已熟成可用 ✨',
    tr: 'Kullanıma Hazır ✨',
    fa: 'آماده استفاده ✨',
  },
  remaining_days_tpl: {
    ar: 'متبقي {d} يوم',
    en: '{d}d left',
    fr: '{d} j restants',
    es: 'Quedan {d}d',
    it: '{d}g rimanenti',
    de: 'Noch {d} T.',
    ru: 'Осталось {d} дн.',
    zh: '剩余 {d} 天',
    tr: '{d} gün kaldı',
    fa: '{d} روز باقی مانده',
  },
  jump_start: {
    ar: 'البدء',
    en: 'Start',
    fr: 'Début',
    es: 'Inicio',
    it: 'Inizio',
    de: 'Start',
    ru: 'Начало',
    zh: '开始',
    tr: 'Başlangıç',
    fa: 'شروع',
  },
  jump_today: {
    ar: 'اليوم',
    en: 'Today',
    fr: 'Aujourd’hui',
    es: 'Hoy',
    it: 'Oggi',
    de: 'Heute',
    ru: 'Сегодня',
    zh: '今天',
    tr: 'Bugün',
    fa: 'امروز',
  },
  jump_end: {
    ar: 'الانتهاء',
    en: 'Completion',
    fr: 'Fin',
    es: 'Fin',
    it: 'Fine',
    de: 'Ende',
    ru: 'Финал',
    zh: '完成日',
    tr: 'Bitiş',
    fa: 'پایان',
  },
  legend_start: {
    ar: 'تاريخ بدء الخلط',
    en: 'Start Date',
    fr: 'Début',
    es: 'Inicio',
    it: 'Inizio',
    de: 'Startdatum',
    ru: 'Дата начала',
    zh: '开始日',
    tr: 'Başlangıç',
    fa: 'شروع',
  },
  legend_window: {
    ar: 'فترة التعتيق',
    en: 'Maceration Span',
    fr: 'Période de macération',
    es: 'Período de maceración',
    it: 'Periodo di macerazione',
    de: 'Reifungszeitraum',
    ru: 'Период мацерации',
    zh: '陈化期',
    tr: 'Dinlendirme Süresi',
    fa: 'دوره کهنه‌سازی',
  },
  legend_today: {
    ar: 'اليوم الحالي',
    en: 'Current Date',
    fr: 'Date actuelle',
    es: 'Fecha actual',
    it: 'Data attuale',
    de: 'Aktuelles Datum',
    ru: 'Текущая дата',
    zh: '当前日期',
    tr: 'Bugün',
    fa: 'تاریخ امروز',
  },
  legend_end: {
    ar: 'تاريخ الانتهاء المتوقع',
    en: 'Completion Date',
    fr: 'Date de fin',
    es: 'Fecha de fin',
    it: 'Data di fine',
    de: 'Abschlussdatum',
    ru: 'Дата завершения',
    zh: '预计完成日',
    tr: 'Tamamlanma Tarihi',
    fa: 'تاریخ پایان',
  },
  selected_day_label: {
    ar: 'تفاصيل اليوم المحدد:',
    en: 'Selected Date:',
    fr: 'Date sélectionnée :',
    es: 'Fecha seleccionada:',
    it: 'Data selezionata:',
    de: 'Ausgewähltes Datum:',
    ru: 'Выбранная дата:',
    zh: '已选日期：',
    tr: 'Seçilen Tarih:',
    fa: 'تاریخ انتخاب‌شده:',
  },
  phase_pre: {
    ar: 'قبل بدء التعتيق',
    en: 'Before Maceration Start',
    fr: 'Avant le début de macération',
    es: 'Antes del inicio de maceración',
    it: 'Prima dell’inizio macerazione',
    de: 'Vor Reifungsbeginn',
    ru: 'До начала мацерации',
    zh: '陈化开始前',
    tr: 'Dinlendirme öncesi',
    fa: 'پیش از شروع کهنه‌سازی',
  },
  phase_post: {
    ar: 'بعد اكتمال النضوج — العطر جاهز للتصفية والاستخدام',
    en: 'Post-Maturation — Perfume Ready for Filtration & Use',
    fr: 'Post-maturation — Parfum prêt pour la filtration et l’usage',
    es: 'Posmaduración — Perfume listo para filtrar y usar',
    it: 'Post-maturazione — Profumo pronto per filtrazione e uso',
    de: 'Nach Reifung — Bereit für Filtration & Verwendung',
    ru: 'После созревания — аромат готов к фильтрации и применению',
    zh: '熟成后 — 香水已可过滤使用',
    tr: 'Olgunlaşma sonrası — Filtrasyon ve kullanıma hazır',
    fa: 'پس از رسیدن — عطر آماده فیلتر و استفاده است',
  },
  phase_day_tpl: {
    ar: 'يوم التعتيق {n} من {total} ({pct}%)',
    en: 'Maceration Day {n} of {total} ({pct}%)',
    fr: 'Jour de macération {n} sur {total} ({pct}%)',
    es: 'Día de maceración {n} de {total} ({pct}%)',
    it: 'Giorno di macerazione {n} di {total} ({pct}%)',
    de: 'Reifetag {n} von {total} ({pct}%)',
    ru: 'День мацерации {n} из {total} ({pct}%)',
    zh: '陈化第 {n} / {total} 天（{pct}%）',
    tr: 'Dinlendirme {n}/{total}. gün ({pct}%)',
    fa: 'روز {n} از {total} کهنه‌سازی ({pct}%)',
  },
  google_panel_title: {
    ar: 'إضافة تنبيه في تقويم Google',
    en: 'Google Calendar Reminder',
    fr: 'Rappel Google Calendar',
    es: 'Recordatorio en Google Calendar',
    it: 'Promemoria Google Calendar',
    de: 'Google Kalender-Erinnerung',
    ru: 'Напоминание Google Календаря',
    zh: 'Google 日历提醒',
    tr: 'Google Takvim Hatırlatıcısı',
    fa: 'یادآوری در تقویم Google',
  },
  google_panel_desc: {
    ar: 'سجّل موعد نضوج التركيبة مباشرة في تقويم Google مع تنبيه تلقائي صباح يوم الانتهاء.',
    en: 'Schedule your maturation completion milestone in Google Calendar with an automatic morning alert.',
    fr: 'Planifiez la date d’achèvement de votre formule dans Google Calendar avec une alerte automatique le matin.',
    es: 'Programe la fecha de finalización en Google Calendar con una alerta automática por la mañana.',
    it: 'Programma la data di completamento su Google Calendar con una notifica automatica al mattino.',
    de: 'Planen Sie das Reifedatum in Google Kalender mit automatischer Erinnerung am Morgen.',
    ru: 'Добавьте дату готовности формулы в Google Календарь с автоматическим утренним уведомлением.',
    zh: '将配方熟成完成日期直接添加到 Google 日历，并在完成日早上自动提醒。',
    tr: 'Formülünüzün olgunlaşma tarihini sabah otomatik uyarıyla Google Takvim’e kaydedin.',
    fa: 'موعد رسیدن ترکیب را مستقیماً در تقویم Google با هشدار خودکار صبح روز پایان ثبت کنید.',
  },
  sign_in_google: {
    ar: 'Sign in with Google — ربط تقويم Google',
    en: 'Sign in with Google',
    fr: 'Se connecter avec Google',
    es: 'Iniciar sesión con Google',
    it: 'Accedi con Google',
    de: 'Mit Google anmelden',
    ru: 'Войти через Google',
    zh: '使用 Google 账号登录',
    tr: 'Google ile oturum aç',
    fa: 'ورود با Google',
  },
  signing_in: {
    ar: 'جاري الربط بحساب Google...',
    en: 'Connecting Google account...',
    fr: 'Connexion au compte Google...',
    es: 'Conectando con Google...',
    it: 'Connessione a Google...',
    de: 'Google-Konto wird verbunden...',
    ru: 'Подключение аккаунта Google...',
    zh: '正在连接 Google 账号...',
    tr: 'Google hesabına bağlanılıyor...',
    fa: 'در حال اتصال به حساب Google...',
  },
  connected_as: {
    ar: 'متصل عبر Google:',
    en: 'Connected as:',
    fr: 'Connecté en tant que :',
    es: 'Conectado como:',
    it: 'Connesso come:',
    de: 'Verbunden als:',
    ru: 'Подключено:',
    zh: '已连接账号：',
    tr: 'Bağlı hesap:',
    fa: 'متصل با:',
  },
  disconnect: {
    ar: 'تسجيل الخروج',
    en: 'Sign out',
    fr: 'Déconnexion',
    es: 'Cerrar sesión',
    it: 'Disconnetti',
    de: 'Abmelden',
    ru: 'Выйти',
    zh: '退出登录',
    tr: 'Çıkış yap',
    fa: 'خروج',
  },
  add_to_google_btn: {
    ar: 'إضافة تنبيه في تقويم Google',
    en: 'Add Reminder to Google Calendar',
    fr: 'Ajouter un rappel dans Google Calendar',
    es: 'Añadir recordatorio a Google Calendar',
    it: 'Aggiungi promemoria su Google Calendar',
    de: 'Erinnerung zu Google Kalender hinzufügen',
    ru: 'Добавить напоминание в Google Календарь',
    zh: '添加提醒到 Google 日历',
    tr: 'Google Takvim’e Hatırlatıcı Ekle',
    fa: 'افزودن یادآوری در تقویم Google',
  },
  creating_event: {
    ar: 'جاري إضافة التنبيه في تقويم Google...',
    en: 'Adding reminder to Google Calendar...',
    fr: 'Ajout du rappel à Google Calendar...',
    es: 'Añadiendo recordatorio a Google Calendar...',
    it: 'Aggiunta del promemoria su Google Calendar...',
    de: 'Erinnerung wird hinzugefügt...',
    ru: 'Добавление напоминания...',
    zh: '正在添加到 Google 日历...',
    tr: 'Hatırlatıcı ekleniyor...',
    fa: 'در حال افزودن یادآوری...',
  },
  event_created_title: {
    ar: 'تمت إضافة تنبيه التعتيق إلى تقويم Google بنجاح!',
    en: 'Maceration reminder added to Google Calendar!',
    fr: 'Rappel de macération ajouté à Google Calendar !',
    es: '¡Recordatorio de maceración añadido a Google Calendar!',
    it: 'Promemoria di macerazione aggiunto a Google Calendar!',
    de: 'Reifungserinnerung zu Google Kalender hinzugefügt!',
    ru: 'Напоминание добавлено в Google Календарь!',
    zh: '已成功将陈化提醒添加到 Google 日历！',
    tr: 'Dinlendirme hatırlatıcısı Google Takvim’e eklendi!',
    fa: 'یادآوری کهنه‌سازی با موفقیت به تقویم Google اضافه شد!',
  },
  open_in_google: {
    ar: 'فتح الحدث في تقويم Google',
    en: 'Open Event in Google Calendar',
    fr: 'Ouvrir dans Google Calendar',
    es: 'Abrir en Google Calendar',
    it: 'Apri in Google Calendar',
    de: 'In Google Kalender öffnen',
    ru: 'Открыть в Google Календаре',
    zh: '在 Google 日历中打开',
    tr: 'Google Takvim’de Aç',
    fa: 'باز کردن رویداد در تقویم Google',
  },
  confirm_modal_title: {
    ar: 'تأكيد إضافة تنبيه في تقويم Google',
    en: 'Confirm Google Calendar Reminder',
    fr: 'Confirmer le rappel Google Calendar',
    es: 'Confirmar recordatorio de Google Calendar',
    it: 'Conferma promemoria Google Calendar',
    de: 'Google Kalender-Erinnerung bestätigen',
    ru: 'Подтверждение напоминания Google Календаря',
    zh: '确认添加 Google 日历提醒',
    tr: 'Google Takvim Hatırlatıcısını Onayla',
    fa: 'تأیید افزودن یادآوری در تقویم Google',
  },
  confirm_modal_desc: {
    ar: 'سيتم إنشاء الحدث التالي في تقويم Google الأساسي الخاص بك (بإذن منك) وتفعيل التذكير التلقائي:',
    en: 'The following event will be created on your primary Google Calendar with automatic notifications:',
    fr: 'L’événement suivant sera créé dans votre agenda Google principal avec notifications automatiques :',
    es: 'Se creará el siguiente evento en su calendario principal de Google con notificaciones automáticas:',
    it: 'Il seguente evento verrà creato nel tuo calendario Google principale con notifiche automatiche:',
    de: 'Folgender Termin wird in Ihrem primären Google Kalender mit automatischen Benachrichtigungen erstellt:',
    ru: 'Следующее событие будет создано в вашем основном Google Календаре с автоматическими уведомлениями:',
    zh: '将在您的主 Google 日历中创建以下日程并开启自动提醒：',
    tr: 'Aşağıdaki etkinlik, otomatik bildirimlerle birincil Google Takviminize eklenecektir:',
    fa: 'رویداد زیر در تقویم اصلی Google شما همراه با اعلان خودکار ایجاد خواهد شد:',
  },
  event_title_label: {
    ar: 'عنوان التنبيه',
    en: 'Event Title',
    fr: 'Titre de l’événement',
    es: 'Título del evento',
    it: 'Titolo evento',
    de: 'Termin-Titel',
    ru: 'Название события',
    zh: '日程标题',
    tr: 'Etkinlik Başlığı',
    fa: 'عنوان رویداد',
  },
  event_date_label: {
    ar: 'تاريخ ووقت التنبيه',
    en: 'Reminder Date & Time',
    fr: 'Date et heure du rappel',
    es: 'Fecha y hora del recordatorio',
    it: 'Data e ora del promemoria',
    de: 'Datum & Uhrzeit',
    ru: 'Дата и время напоминания',
    zh: '提醒日期与时间',
    tr: 'Hatırlatma Tarihi ve Saati',
    fa: 'تاریخ و ساعت یادآوری',
  },
  event_alerts_value: {
    ar: '09:00 صباحاً (إشعار قبل 30 دقيقة + بريد قبل 12 ساعة)',
    en: '09:00 AM (30m popup alert + 12h email alert)',
    fr: '09:00 (alerte 30 min avant + e-mail 12 h avant)',
    es: '09:00 AM (aviso 30 min antes + correo 12 h antes)',
    it: '09:00 (avviso 30 min prima + email 12 h prima)',
    de: '09:00 Uhr (30 Min. Popup + 12 Std. E-Mail)',
    ru: '09:00 (уведомление за 30 мин + письмо за 12 ч)',
    zh: '上午 09:00（提前 30 分钟弹窗 + 提前 12 小时邮件）',
    tr: '09:00 (30 dk önce bildirim + 12 sa önce e-posta)',
    fa: '۰۹:۰۰ صبح (هشدار ۳۰ دقیقه قبل + ایمیل ۱۲ ساعت قبل)',
  },
  event_notes_label: {
    ar: 'ملاحظات إضافية في الحدث',
    en: 'Event Notes',
    fr: 'Notes de l’événement',
    es: 'Notas del evento',
    it: 'Note evento',
    de: 'Notizen',
    ru: 'Описание события',
    zh: '日程备注',
    tr: 'Etkinlik Notları',
    fa: 'یادداشت رویداد',
  },
  confirm_add_btn: {
    ar: 'تأكيد الإضافة للتقويم',
    en: 'Confirm & Add Event',
    fr: 'Confirmer et ajouter',
    es: 'Confirmar y añadir',
    it: 'Conferma e aggiungi',
    de: 'Bestätigen & hinzufügen',
    ru: 'Подтвердить и добавить',
    zh: '确认并添加',
    tr: 'Onayla ve Ekle',
    fa: 'تأیید و افزودن',
  },
  cancel_btn: {
    ar: 'إلغاء',
    en: 'Cancel',
    fr: 'Annuler',
    es: 'Cancelar',
    it: 'Annulla',
    de: 'Abbrechen',
    ru: 'Отмена',
    zh: '取消',
    tr: 'İptal',
    fa: 'لغو',
  },
  default_event_title_tpl: {
    ar: 'اكتمال تعتيق العطر: {f} ({b})',
    en: 'Perfume Maceration Ready: {f} ({b})',
    fr: 'Macération terminée : {f} ({b})',
    es: 'Maceración lista: {f} ({b})',
    it: 'Macerazione completata: {f} ({b})',
    de: 'Parfüm-Reifung abgeschlossen: {f} ({b})',
    ru: 'Созревание завершено: {f} ({b})',
    zh: '香水陈化完成：{f} ({b})',
    tr: 'Parfüm Dinlendirme Hazır: {f} ({b})',
    fa: 'تکمیل کهنه‌سازی عطر: {f} ({b})',
  },
  default_event_desc_tpl: {
    ar: 'انتهت مدة التعتيق ({d} يوماً) للتركيبة «{f}» (تشغيلة {b}). تاريخ البدء: {s} · تاريخ النضوج المتوقع: {e}. العطر جاهز الآن للتبريد والفلترة 0.22µm وتقييم الفوحان.',
    en: 'Maceration ({d} days) is complete for "{f}" (Batch {b}). Start: {s} · Completion: {e}. Ready for chilling, 0.22µm micro-filtration, and wear testing.',
    fr: 'La macération ({d} jours) est terminée pour « {f} » (Lot {b}). Début : {s} · Fin : {e}. Prêt pour la filtration 0,22 µm.',
    es: 'La maceración ({d} días) ha terminado para «{f}» (Lote {b}). Inicio: {s} · Fin: {e}. Listo para filtración de 0,22 µm.',
    it: 'La macerazione ({d} giorni) è completata per "{f}" (Lotto {b}). Inizio: {s} · Fine: {e}. Pronto per filtrazione 0,22 µm.',
    de: 'Reifung ({d} Tage) für „{f}“ (Charge {b}) abgeschlossen. Start: {s} · Ende: {e}. Bereit für 0,22-µm-Filtration.',
    ru: 'Мацерация ({d} дн.) завершена для «{f}» (партия {b}). Начало: {s} · Финал: {e}. Готово к фильтрации 0,22 мкм.',
    zh: '「{f}」（批次 {b}）已完成 {d} 天陈化。开始：{s} · 完成：{e}。现可进行 0.22µm 微孔过滤。',
    tr: '"{f}" (Parti {b}) için {d} günlük dinlendirme tamamlandı. Başlangıç: {s} · Bitiş: {e}. 0.22µm filtrasyona hazır.',
    fa: 'دوره کهنه‌سازی ({d} روز) برای «{f}» (پارت {b}) به پایان رسید. شروع: {s} · پایان: {e}. آماده فیلتراسیون ۰.۲۲ میکرون.',
  },
} satisfies Record<string, LText>;

function toIsoDate(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

function parseIsoParts(iso: string): { year: number; month: number; day: number } {
  const [y, m, d] = iso.split('-').map((v) => parseInt(v, 10));
  if (!y || !m || !d) {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() };
  }
  return { year: y, month: m - 1, day: d };
}

function diffDaysIso(fromIso: string, toIso: string): number {
  const a = parseIsoParts(fromIso);
  const b = parseIsoParts(toIso);
  const tA = Date.UTC(a.year, a.month, a.day);
  const tB = Date.UTC(b.year, b.month, b.day);
  return Math.round((tB - tA) / (1000 * 60 * 60 * 24));
}

export const MacerationVisualCalendar: React.FC<MacerationVisualCalendarProps> = ({
  currentLang = 'ar',
  startDateIso,
  endDateIso,
  todayIso,
  macerationDays,
  elapsedDays,
  remainingDays,
  progressPercent,
  isFinished,
  formulaTitle,
  batchCode,
}) => {
  const rtl = isRTL(currentLang);
  const L = makeT(currentLang, CAL_STRINGS);
  const bcp47 = LOCALE_MAP[currentLang] || 'en-GB';

  const [viewCursor, setViewCursor] = useState<{ year: number; month: number }>(() => {
    const p = parseIsoParts(todayIso);
    return { year: p.year, month: p.month };
  });
  const [selectedDayIso, setSelectedDayIso] = useState<string>(endDateIso);

  // Sync selected day when completion date changes
  useEffect(() => {
    setSelectedDayIso(endDateIso);
  }, [endDateIso]);

  // Google Calendar Auth & Event State
  const [needsAuth, setNeedsAuth] = useState<boolean>(() => !getGoogleCalendarAccessToken());
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isCreatingEvent, setIsCreatingEvent] = useState(false);
  const [calendarError, setCalendarError] = useState<string | null>(null);
  const [createdEvent, setCreatedEvent] = useState<GoogleCalendarEventResult | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customNotes, setCustomNotes] = useState('');

  useEffect(() => {
    const unsubscribe = initGoogleCalendarAuth(
      (user) => {
        setGoogleUser(user);
        setNeedsAuth(false);
      },
      (user) => {
        setGoogleUser(user);
        setNeedsAuth(true);
      },
    );
    return unsubscribe;
  }, []);

  const defaultEventTitle = useMemo(
    () => fmt(L('default_event_title_tpl'), { f: formulaTitle, b: batchCode }),
    [formulaTitle, batchCode, currentLang],
  );

  const defaultEventDescription = useMemo(
    () =>
      fmt(L('default_event_desc_tpl'), {
        d: macerationDays,
        f: formulaTitle,
        b: batchCode,
        s: startDateIso,
        e: endDateIso,
      }),
    [macerationDays, formulaTitle, batchCode, startDateIso, endDateIso, currentLang],
  );

  const weekdayHeaders = useMemo(() => {
    // Sun (Jan 4 2026) -> Sat (Jan 10 2026)
    const fmtDay = new Intl.DateTimeFormat(bcp47, { weekday: 'short' });
    return Array.from({ length: 7 }, (_, i) =>
      fmtDay.format(new Date(Date.UTC(2026, 0, 4 + i, 12, 0, 0))),
    );
  }, [bcp47]);

  const monthHeading = useMemo(() => {
    const d = new Date(Date.UTC(viewCursor.year, viewCursor.month, 15, 12, 0, 0));
    return new Intl.DateTimeFormat(bcp47, { month: 'long', year: 'numeric' }).format(d);
  }, [viewCursor, bcp47]);

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(viewCursor.year, viewCursor.month, 1).getDay(); // 0=Sun..6=Sat
    const daysInMonth = new Date(viewCursor.year, viewCursor.month + 1, 0).getDate();
    const cells: Array<{ iso: string; dayNum: number } | null> = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push(null);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        iso: toIsoDate(viewCursor.year, viewCursor.month, d),
        dayNum: d,
      });
    }
    return cells;
  }, [viewCursor]);

  const jumpToIsoMonth = (iso: string) => {
    const p = parseIsoParts(iso);
    setViewCursor({ year: p.year, month: p.month });
    setSelectedDayIso(iso);
  };

  const shiftMonth = (delta: number) => {
    setViewCursor((prev) => {
      const next = new Date(prev.year, prev.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  };

  const selectedDayInfo = useMemo(() => {
    const p = parseIsoParts(selectedDayIso);
    const formatted = localeDate(currentLang, new Date(p.year, p.month, p.day), {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
    const offset = diffDaysIso(startDateIso, selectedDayIso);
    let statusText = '';
    if (offset < 0) {
      statusText = L('phase_pre');
    } else if (offset > macerationDays) {
      statusText = L('phase_post');
    } else {
      const dayNumber = Math.min(macerationDays, offset + 1);
      const pct = Math.min(100, Math.round((offset / Math.max(1, macerationDays)) * 100));
      statusText = fmt(L('phase_day_tpl'), {
        n: dayNumber,
        total: macerationDays,
        pct,
      });
    }
    return { formatted, statusText };
  }, [selectedDayIso, startDateIso, macerationDays, currentLang]);

  const currentDateFormatted = useMemo(() => {
    const p = parseIsoParts(todayIso);
    return localeDate(currentLang, new Date(p.year, p.month, p.day), {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }, [todayIso, currentLang]);

  const endDateFormatted = useMemo(() => {
    const p = parseIsoParts(endDateIso);
    return localeDate(currentLang, new Date(p.year, p.month, p.day), {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }, [endDateIso, currentLang]);

  const handleGoogleLogin = async () => {
    setCalendarError(null);
    setIsLoggingIn(true);
    try {
      const res = await googleCalendarSignIn();
      setGoogleUser(res.user);
      setNeedsAuth(false);
    } catch (err) {
      setCalendarError(err instanceof Error ? err.message : 'Google sign-in failed');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await googleCalendarSignOut();
    setGoogleUser(null);
    setNeedsAuth(true);
    setCreatedEvent(null);
  };

  const handleOpenConfirmDialog = () => {
    setCalendarError(null);
    if (needsAuth || !getGoogleCalendarAccessToken()) {
      void handleGoogleLogin();
      return;
    }
    setCustomTitle(defaultEventTitle);
    setCustomNotes(defaultEventDescription);
    setShowConfirmModal(true);
  };

  const handleConfirmCreateEvent = async () => {
    setCalendarError(null);
    setIsCreatingEvent(true);
    try {
      const created = await createGoogleCalendarMacerationEvent({
        summary: customTitle.trim() || defaultEventTitle,
        description: customNotes.trim() || defaultEventDescription,
        completionDateIso: endDateIso,
        startHourLocal: '09:00:00',
        popupReminderMinutes: 30,
        emailReminderMinutes: 720,
      });
      setCreatedEvent(created);
      setShowConfirmModal(false);
    } catch (err) {
      if (err instanceof GoogleCalendarAuthError) {
        setNeedsAuth(true);
        setShowConfirmModal(false);
      }
      setCalendarError(err instanceof Error ? err.message : 'Failed to create Google Calendar event');
    } finally {
      setIsCreatingEvent(false);
    }
  };

  return (
    <div className="pt-4 border-t border-stone-200/80 space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h4 className="text-sm font-bold text-stone-900 flex items-center gap-2 font-serif-luxury">
            <CalendarIcon className="w-4 h-4 text-amber-700 shrink-0" />
            <span>{L('section_title')}</span>
          </h4>
          <p className="text-xs text-stone-500">{L('section_subtitle')}</p>
        </div>

        {/* Quick Month Jump Buttons */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => jumpToIsoMonth(startDateIso)}
            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 transition-colors cursor-pointer"
          >
            {L('jump_start')}
          </button>
          <button
            type="button"
            onClick={() => jumpToIsoMonth(todayIso)}
            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 transition-colors cursor-pointer"
          >
            {L('jump_today')}
          </button>
          <button
            type="button"
            onClick={() => jumpToIsoMonth(endDateIso)}
            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 transition-colors cursor-pointer"
          >
            {L('jump_end')}
          </button>
        </div>
      </div>

      {/* Key Maceration Dates Strip: Current vs Completion */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* Current Maceration Date */}
        <button
          type="button"
          onClick={() => jumpToIsoMonth(todayIso)}
          className={`p-3.5 rounded-2xl bg-sky-50/70 hover:bg-sky-50 border border-sky-200/90 flex items-center justify-between gap-3 transition-colors cursor-pointer ${rtl ? 'text-right' : 'text-left'}`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Clock className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] font-bold text-sky-800 block">
                {L('current_maceration_date')}
              </span>
              <span className="text-sm font-black text-stone-900 font-mono-numbers block truncate">
                {currentDateFormatted} · {todayIso}
              </span>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-white text-sky-900 border border-sky-200 text-[11px] font-bold font-mono-numbers shrink-0">
            {fmt(L('day_progress_tpl'), { elapsed: elapsedDays, total: macerationDays })}
          </span>
        </button>

        {/* Expected Completion Date */}
        <button
          type="button"
          onClick={() => jumpToIsoMonth(endDateIso)}
          className={`p-3.5 rounded-2xl bg-emerald-50/70 hover:bg-emerald-50 border border-emerald-200/90 flex items-center justify-between gap-3 transition-colors cursor-pointer ${rtl ? 'text-right' : 'text-left'}`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] font-bold text-emerald-800 block">
                {L('expected_completion_date')}
              </span>
              <span className="text-sm font-black text-stone-900 font-mono-numbers block truncate">
                {endDateFormatted} · {endDateIso}
              </span>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-white text-emerald-900 border border-emerald-200 text-[11px] font-bold font-mono-numbers shrink-0">
            {isFinished
              ? L('ready_badge')
              : fmt(L('remaining_days_tpl'), { d: remainingDays })}
          </span>
        </button>
      </div>

      {/* Main Split: Visual Calendar Grid + Google Calendar Integration Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Visual Calendar Grid (7 cols) */}
        <div className="lg:col-span-7 bg-stone-50/80 border border-stone-200/90 rounded-2xl p-4 sm:p-5 space-y-4">
          {/* Month Navigation Header */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous Month"
              className="w-8 h-8 rounded-lg bg-white hover:bg-stone-100 border border-stone-200 flex items-center justify-center text-stone-700 cursor-pointer transition-colors"
            >
              {rtl ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>

            <div className="text-sm font-black text-stone-900 font-serif-luxury">
              {monthHeading}
            </div>

            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next Month"
              className="w-8 h-8 rounded-lg bg-white hover:bg-stone-100 border border-stone-200 flex items-center justify-center text-stone-700 cursor-pointer transition-colors"
            >
              {rtl ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {weekdayHeaders.map((dayName, idx) => (
              <div
                key={idx}
                className="text-[11px] font-bold text-stone-500 py-1 truncate"
              >
                {dayName}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 gap-1.5">
            {calendarCells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="h-11 sm:h-12 rounded-xl" />;
              }

              const isStart = cell.iso === startDateIso;
              const isEnd = cell.iso === endDateIso;
              const isToday = cell.iso === todayIso;
              const inMacerationRange = cell.iso >= startDateIso && cell.iso <= endDateIso;
              const isSelected = cell.iso === selectedDayIso;

              let cellClasses =
                'bg-white text-stone-700 border-stone-200/80 hover:bg-stone-100';
              if (inMacerationRange) {
                cellClasses =
                  'bg-amber-100/75 text-amber-950 border-amber-300/80 hover:bg-amber-200/70';
              }
              if (isStart) {
                cellClasses =
                  'bg-amber-700 text-white border-amber-800 font-black shadow-xs hover:bg-amber-600';
              }
              if (isToday && !isEnd) {
                cellClasses =
                  'bg-sky-600 text-white border-sky-700 font-black ring-2 ring-sky-300 shadow-xs hover:bg-sky-500';
              }
              if (isEnd) {
                cellClasses =
                  'bg-emerald-600 text-white border-emerald-700 font-black ring-2 ring-emerald-300 shadow-sm hover:bg-emerald-500';
              }

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => setSelectedDayIso(cell.iso)}
                  className={`relative h-11 sm:h-12 rounded-xl border text-xs font-mono-numbers flex flex-col items-center justify-center transition-all cursor-pointer ${cellClasses} ${
                    isSelected ? 'ring-2 ring-offset-1 ring-stone-900' : ''
                  }`}
                >
                  <span>{cell.dayNum}</span>
                  {/* Subtle marker icons for start / today / completion */}
                  <span className="flex items-center gap-0.5 text-[9px] leading-none mt-0.5">
                    {isStart && <span>🧪</span>}
                    {isToday && <span className="w-1.5 h-1.5 rounded-full bg-white inline-block" />}
                    {isEnd && <span>✨</span>}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Legend & Selected Day Detail */}
          <div className="pt-2 border-t border-stone-200/80 space-y-2.5">
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-stone-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-amber-700 inline-block" />
                <span>{L('legend_start')}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-amber-200 border border-amber-400 inline-block" />
                <span>{L('legend_window')}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-sky-600 inline-block" />
                <span>{L('legend_today')}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded bg-emerald-600 inline-block" />
                <span>{L('legend_end')}</span>
              </span>
            </div>

            <div className="p-2.5 rounded-xl bg-white border border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
              <div className="flex items-center gap-1.5 text-stone-700">
                <FlaskConical className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                <span className="font-bold">{L('selected_day_label')}</span>
                <span className="font-mono-numbers text-stone-900">{selectedDayInfo.formatted}</span>
              </div>
              <span className="font-semibold text-amber-900 text-[11px]">
                {selectedDayInfo.statusText}
              </span>
            </div>
          </div>
        </div>

        {/* Google Calendar Reminder Panel (5 cols) */}
        <div className="lg:col-span-5 bg-gradient-to-br from-stone-900 via-stone-900 to-amber-950 text-white rounded-2xl border border-amber-600/35 p-5 space-y-4 shadow-md">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h5 className="text-sm font-bold text-amber-100 font-serif-luxury">
                {L('google_panel_title')}
              </h5>
              <p className="text-xs text-stone-300 leading-relaxed">
                {L('google_panel_desc')}
              </p>
            </div>
          </div>

          {/* Summary of Target Date & Progress */}
          <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-stone-300">
              <span>{L('expected_completion_date')}</span>
              <span className="font-mono-numbers font-bold text-emerald-300">{endDateIso}</span>
            </div>
            <div className="flex items-center justify-between text-stone-300">
              <span>{L('current_maceration_date')}</span>
              <span className="font-mono-numbers font-bold text-sky-300">
                {todayIso} ({progressPercent}%)
              </span>
            </div>
          </div>

          {/* Error Banner */}
          {calendarError && (
            <div className="p-3 rounded-xl bg-red-500/15 border border-red-400/40 text-red-200 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-300 shrink-0 mt-0.5" />
              <span>{calendarError}</span>
            </div>
          )}

          {/* Success Banner */}
          {createdEvent && (
            <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-100 text-xs space-y-2">
              <div className="flex items-center gap-2 font-bold text-emerald-200">
                <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>{L('event_created_title')}</span>
              </div>
              <p className="text-[11px] text-emerald-100/90 truncate">{createdEvent.summary}</p>
              {createdEvent.htmlLink && (
                <a
                  href={createdEvent.htmlLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-bold text-xs transition-colors"
                >
                  <span>{L('open_in_google')}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}

          {/* Auth / Action Controls */}
          {needsAuth ? (
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={isLoggingIn}
                className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-stone-100 text-stone-800 border border-stone-300 shadow-sm font-semibold text-xs flex items-center justify-center gap-3 transition-colors cursor-pointer disabled:opacity-60"
              >
                <svg
                  className="w-5 h-5 block shrink-0"
                  viewBox="0 0 48 48"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                >
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                </svg>
                <span>{isLoggingIn ? L('signing_in') : L('sign_in_google')}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3 pt-1">
              {googleUser && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-[11px]">
                  <span className="text-stone-300 truncate">
                    {L('connected_as')}{' '}
                    <strong className="text-amber-200">
                      {googleUser.email || googleUser.displayName}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={handleGoogleSignOut}
                    className="inline-flex items-center gap-1 text-stone-400 hover:text-white shrink-0 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{L('disconnect')}</span>
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={handleOpenConfirmDialog}
                disabled={isCreatingEvent}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm disabled:opacity-60"
              >
                <CalendarIcon className="w-4 h-4 text-stone-950" />
                <span>{isCreatingEvent ? L('creating_event') : L('add_to_google_btn')}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Explicit User Confirmation Modal before Mutating Google Calendar */}
      {showConfirmModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-stone-200 shadow-2xl p-5 space-y-4 text-stone-900">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-stone-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                  <BellRing className="w-5 h-5" />
                </div>
                <h4 className="font-bold text-sm text-stone-900">
                  {L('confirm_modal_title')}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="text-stone-400 hover:text-stone-700 cursor-pointer"
                aria-label={L('cancel_btn')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-stone-600 leading-relaxed">
              {L('confirm_modal_desc')}
            </p>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-stone-700 mb-1">
                  {L('event_title_label')}
                </label>
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-stone-50 text-stone-900 font-semibold focus:outline-none focus:ring-2 focus:ring-amber-600/20 focus:border-amber-700"
                />
              </div>

              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
                <span className="block font-bold text-emerald-900">
                  {L('event_date_label')}
                </span>
                <span className="block font-mono-numbers font-bold text-stone-900">
                  {endDateFormatted} ({endDateIso})
                </span>
                <span className="block text-[11px] text-emerald-800">
                  {L('event_alerts_value')}
                </span>
              </div>

              <div>
                <label className="block font-bold text-stone-700 mb-1">
                  {L('event_notes_label')}
                </label>
                <textarea
                  rows={3}
                  value={customNotes}
                  onChange={(e) => setCustomNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-stone-50 text-stone-800 text-xs focus:outline-none focus:ring-2 focus:ring-amber-600/20 focus:border-amber-700"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-stone-100">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                disabled={isCreatingEvent}
                className="px-4 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold text-xs cursor-pointer transition-colors"
              >
                {L('cancel_btn')}
              </button>
              <button
                type="button"
                onClick={handleConfirmCreateEvent}
                disabled={isCreatingEvent}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isCreatingEvent ? L('creating_event') : L('confirm_add_btn')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
