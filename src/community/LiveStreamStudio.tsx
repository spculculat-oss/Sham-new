import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  FlaskConical,
  Hand,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  PictureInPicture2,
  Pin,
  PinOff,
  Radio,
  Send,
  Settings2,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  UserMinus,
  Users,
  Video,
  VideoOff,
  Wifi,
  X,
} from 'lucide-react';
import { RecipePicker } from './SocialPortal';
import { Avatar, Btn, Sheet, tx, type Lang } from './ui';
import type {
  ActiveLiveState,
  ConnectionStatsSnapshot,
  LiveBroadcastMode,
  LivePinnedFormula,
  VideoQualityPreset,
} from './useMessengerCall';

const LIVE_REACTIONS = ['❤️', '🔥', '🧪', '🌹', '✨', '👏'];

function formatElapsed(startedAtIso: string): string {
  const start = Date.parse(startedAtIso) || Date.now();
  const secs = Math.max(0, Math.floor((Date.now() - start) / 1000));
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function LiveVideoElement({
  stream,
  muted = false,
  mirror = false,
  className = '',
  videoRefExternal,
}: {
  stream: MediaStream | null | undefined;
  muted?: boolean;
  mirror?: boolean;
  className?: string;
  videoRefExternal?: React.RefObject<HTMLVideoElement | null>;
}) {
  const internalRef = useRef<HTMLVideoElement | null>(null);
  const targetRef = videoRefExternal || internalRef;

  useEffect(() => {
    const el = targetRef.current;
    if (!el || !stream) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    void el.play().catch(() => {});
  }, [stream, targetRef]);

  return (
    <video
      ref={targetRef}
      autoPlay
      playsInline
      muted={muted}
      className={`${className} ${mirror ? '-scale-x-100' : ''}`}
    />
  );
}

/* ------------------------------------------- Go Live Launcher Sheet ------------------------------------------- */

export function GoLiveLauncherModal({
  lang,
  conversationId,
  conversationTitle,
  defaultMode = 'chat',
  onClose,
  onStart,
}: {
  lang: Lang;
  conversationId?: string | null;
  conversationTitle?: string;
  defaultMode?: LiveBroadcastMode;
  onClose: () => void;
  onStart: (opts: {
    title: string;
    category: string;
    mode?: LiveBroadcastMode;
    conversationId?: string | null;
    pinnedFormula?: LivePinnedFormula | null;
  }) => Promise<void> | void;
}) {
  const t = tx(lang);
  const [title, setTitle] = useState(
    conversationTitle
      ? t(`لايف شات: ${conversationTitle}`, `Live Chat: ${conversationTitle}`)
      : t('جلسة لايف شات مباشرة من المعمل', 'Live Atelier Chat & Blending Session'),
  );
  const [category, setCategory] = useState('blending');
  const [mode, setMode] = useState<LiveBroadcastMode>(defaultMode);
  const [pinnedFormula, setPinnedFormula] = useState<LivePinnedFormula | null>(null);
  const [pickRecipe, setPickRecipe] = useState(false);
  const [busy, setBusy] = useState(false);

  const modes: { id: LiveBroadcastMode; icon: typeof MessageSquare; label: string; desc: string }[] = [
    {
      id: 'chat',
      icon: MessageSquare,
      label: t('لايف شات فوري', 'Live Chat'),
      desc: t('شات نصي وتثبيت تركيبات دون كاميرا', 'Real-time chat & pinned formulas (no camera)'),
    },
    {
      id: 'audio',
      icon: Mic,
      label: t('صوت + لايف شات', 'Audio + Chat'),
      desc: t('بث صوتي مباشر مع مداخلات الجمهور', 'Voice stage with live audience chat'),
    },
    {
      id: 'video',
      icon: Video,
      label: t('فيديو + لايف شات', 'Video + Chat'),
      desc: t('كاميرا ومشاركة شاشة كاملة', 'Full camera & screen-share broadcast'),
    },
  ];

  const categories = [
    { id: 'blending', label: t('تركيب ومزج حي', 'Live Blending') },
    { id: 'review', label: t('مراجعة وتقييم عطر', 'Fragrance Review') },
    { id: 'qa', label: t('استشارات وأسئلة', 'Perfumer Q&A') },
    { id: 'atelier', label: t('جولة في المعمل', 'Atelier Session') },
  ];

  const handleLaunch = async () => {
    if (!title.trim() || busy) return;
    setBusy(true);
    try {
      await onStart({
        title: title.trim(),
        category,
        mode,
        conversationId: conversationId || null,
        pinnedFormula,
      });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet title={t('فتح لايف شات أو بث حي مباشر', 'Open Live Chat or Broadcast')} onClose={onClose}>
      <div className="space-y-4">
        {conversationId && conversationTitle && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-950">
            <Radio className="h-4 w-4 text-rose-600 shrink-0" />
            <span className="truncate font-semibold">
              {t(`سيتم إشعار أعضاء «${conversationTitle}» وإرسال رابط اللايف في الدردشة`, `Members of "${conversationTitle}" will be notified in chat`)}
            </span>
          </div>
        )}

        <div className="space-y-1.5">
          <span className="text-xs font-bold text-stone-700">{t('نمط الجلسة المباشرة', 'Session Mode')}</span>
          <div className="grid gap-2 sm:grid-cols-3">
            {modes.map((m) => {
              const Icon = m.icon;
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`flex flex-col items-start gap-1 rounded-xl border p-2.5 text-start transition cursor-pointer ${
                    active
                      ? 'border-rose-600 bg-rose-50 text-rose-950 ring-1 ring-rose-500/40'
                      : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-xs font-black">
                    <Icon className={`h-3.5 w-3.5 ${active ? 'text-rose-600' : 'text-stone-500'}`} />
                    {m.label}
                  </span>
                  <span className="text-[10px] leading-snug text-stone-500">{m.desc}</span>
                </button>
              );
            })}
          </div>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-bold text-stone-700">{t('عنوان اللايف شات / البث', 'Live Room Title')}</span>
          <input
            type="text"
            value={title}
            maxLength={120}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('اكتب عنواناً جذاباً…', 'Enter a descriptive title…')}
            className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm text-stone-900 outline-none transition focus:border-amber-600 focus:bg-white focus:ring-2 focus:ring-amber-200"
          />
        </label>

        <div className="space-y-1.5">
          <span className="text-xs font-bold text-stone-700">{t('تصنيف الغرفة', 'Room Category')}</span>
          <div className="grid grid-cols-2 gap-2">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                  category === cat.id
                    ? 'border-stone-900 bg-stone-900 text-amber-300'
                    : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="text-xs font-bold text-stone-700">{t('تركيبة مثبتة للنقاش (اختياري)', 'Pinned Formula (Optional)')}</span>
          {pinnedFormula ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs">
              <div className="flex min-w-0 items-center gap-2">
                <FlaskConical className="h-4 w-4 text-amber-800 shrink-0" />
                <span className="truncate font-bold text-stone-900">{pinnedFormula.title}</span>
              </div>
              <button
                type="button"
                onClick={() => setPinnedFormula(null)}
                className="rounded-lg p-1 text-stone-500 hover:bg-white hover:text-stone-800 cursor-pointer"
                title={t('إزالة التركيبة', 'Remove')}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setPickRecipe(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-stone-300 bg-stone-50/70 px-3 py-2.5 text-xs font-bold text-stone-700 hover:border-amber-500 hover:bg-amber-50/40 transition cursor-pointer"
            >
              <FlaskConical className="h-4 w-4 text-amber-700" />
              <span>{t('اختر تركيبة لعرضها للمشاهدين أثناء اللايف', 'Pin a saved formula for live viewers')}</span>
            </button>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <Btn variant="ghost" onClick={onClose}>
            {t('إلغاء', 'Cancel')}
          </Btn>
          <Btn
            busy={busy}
            disabled={!title.trim()}
            onClick={() => void handleLaunch()}
            className="bg-rose-600 hover:bg-rose-700 text-white"
          >
            <Radio className="h-4 w-4" />
            <span>{mode === 'chat' ? t('فتح اللايف شات الآن', 'Open Live Chat Now') : t('بدء البث المباشر الآن', 'Go Live Now')}</span>
          </Btn>
        </div>
      </div>

      {pickRecipe && (
        <RecipePicker
          lang={lang}
          onClose={() => setPickRecipe(false)}
          onPick={(r) => {
            setPinnedFormula({
              id: r.id,
              title: r.title,
              subtitle: r.notes ? r.notes.slice(0, 90) : undefined,
            });
            setPickRecipe(false);
          }}
        />
      )}
    </Sheet>
  );
}

/* ------------------------------------------- Active Live Studio ------------------------------------------- */

export function LiveStreamStudio({
  lang,
  live,
  connStats,
  localAudioLevel = 0,
  videoQuality = 'balanced',
  onChangeQuality,
  devices,
  selectedCameraId,
  selectedMicId,
  onSwitchDevice,
  onLeave,
  onSendComment,
  onSendReaction,
  onToggleHandRaise,
  onAdmitGuest,
  onPinFormula,
  onToggleMute,
  onToggleCamera,
  onToggleScreenShare,
}: {
  lang: Lang;
  live: ActiveLiveState;
  connStats?: ConnectionStatsSnapshot;
  localAudioLevel?: number;
  videoQuality?: VideoQualityPreset;
  onChangeQuality?: (q: VideoQualityPreset) => void;
  devices?: { cameras: MediaDeviceInfo[]; mics: MediaDeviceInfo[] };
  selectedCameraId?: string;
  selectedMicId?: string;
  onSwitchDevice?: (kind: 'video' | 'audio', deviceId: string) => void;
  onLeave: () => void;
  onSendComment: (text: string) => void;
  onSendReaction: (emoji: string) => void;
  onToggleHandRaise: () => void;
  onAdmitGuest: (guestId: string, allow: boolean) => void;
  onPinFormula: (f: LivePinnedFormula | null) => void;
  onToggleMute: () => void;
  onToggleCamera: () => void;
  onToggleScreenShare: () => void;
}) {
  const t = tx(lang);
  const [elapsed, setElapsed] = useState(() => formatElapsed(live.startedAt));
  const [compact, setCompact] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [sideTab, setSideTab] = useState<'chat' | 'stage'>('chat');
  const [showSettings, setShowSettings] = useState(false);
  const [showRecipePicker, setShowRecipePicker] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const primaryVideoRef = useRef<HTMLVideoElement | null>(null);
  const commentsEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const id = setInterval(() => setElapsed(formatElapsed(live.startedAt)), 1000);
    return () => clearInterval(id);
  }, [live.startedAt]);

  useEffect(() => {
    commentsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [live.comments.length]);

  const isHost = live.role === 'host';
  const isCohost = live.role === 'cohost';
  const mainStream = isHost ? live.localStream : live.hostStream;
  const hasMainVideo =
    Boolean(mainStream?.getVideoTracks().some((tr) => tr.enabled && tr.readyState === 'live')) &&
    (!isHost || !live.videoOff || live.screenSharing);

  const guestEntries = Object.entries(live.guestStreams);

  const togglePictureInPicture = async () => {
    const el = primaryVideoRef.current;
    if (!el || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await el.requestPictureInPicture();
      }
    } catch {
      // Ignore browser restriction
    }
  };

  const handleSubmitComment = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = commentText.trim();
    if (!cleaned) return;
    onSendComment(cleaned);
    setCommentText('');
  };

  if (compact) {
    return (
      <div className="fixed bottom-4 start-4 z-[75] flex items-center gap-3 rounded-2xl border border-rose-500/40 bg-stone-950/95 px-3.5 py-2.5 text-white shadow-2xl backdrop-blur-md">
        <span className="flex items-center gap-1.5 text-xs font-black text-rose-400">
          <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />
          <span>{t('مباشر', 'LIVE')}</span>
        </span>
        <div className="min-w-0 max-w-[180px]">
          <p className="truncate text-xs font-bold text-white">{live.title}</p>
          <p className="font-mono text-[10px] tabular-nums text-stone-400">
            {live.viewerCount} {t('مشاهد', 'watching')} · {elapsed}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCompact(false)}
          className="rounded-xl bg-stone-800 p-2 text-stone-200 hover:bg-stone-700 cursor-pointer"
          title={t('توسيع البث', 'Expand Live')}
        >
          <Maximize2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onLeave}
          className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-500 cursor-pointer"
        >
          {isHost ? t('إنهاء', 'End') : t('خروج', 'Leave')}
        </button>
        <div className="hidden">
          {mainStream && <LiveVideoElement stream={mainStream} muted={isHost} />}
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/85 p-2 backdrop-blur-md sm:p-5">
      <div className="relative flex h-[min(92vh,760px)] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-stone-800 bg-stone-950 text-white shadow-2xl">
        {/* Top Broadcast Bar */}
        <header className="flex items-center justify-between gap-3 border-b border-white/10 bg-stone-950/95 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar user={live.host} size={38} ring />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2 py-0.5 text-[10px] font-black tracking-wide text-white shrink-0">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                  <span>{t('مباشر', 'LIVE')}</span>
                </span>
                <h3 className="truncate text-sm font-black text-white">{live.title}</h3>
              </div>
              <div className="mt-0.5 flex items-center gap-2.5 text-[11px] text-stone-400 tabular-nums">
                <span className="truncate font-semibold text-stone-300">{live.host.name}</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <Users className="h-3 w-3" />
                  <span>{live.viewerCount}</span>
                </span>
                <span>·</span>
                <span className="font-mono text-stone-300">{elapsed}</span>
                {connStats?.rttMs !== null && connStats?.rttMs !== undefined && (
                  <>
                    <span>·</span>
                    <span className="hidden sm:inline-flex items-center gap-1 text-emerald-400">
                      <Wifi className="h-3 w-3" />
                      <span>{connStats.rttMs}ms</span>
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {hasMainVideo && typeof document !== 'undefined' && document.pictureInPictureEnabled && (
              <button
                type="button"
                onClick={() => void togglePictureInPicture()}
                className="hidden sm:flex rounded-xl border border-white/10 bg-white/5 p-2 text-stone-300 hover:bg-white/10 hover:text-white cursor-pointer"
                title={t('نافذة عائمة (PiP)', 'Picture-in-Picture')}
              >
                <PictureInPicture2 className="h-4 w-4" />
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowSettings((v) => !v)}
                className={`rounded-xl border p-2 transition cursor-pointer ${
                  showSettings
                    ? 'border-amber-400/50 bg-amber-500/20 text-amber-300'
                    : 'border-white/10 bg-white/5 text-stone-300 hover:bg-white/10 hover:text-white'
                }`}
                title={t('الجودة والأجهزة', 'Quality & Devices')}
              >
                <Settings2 className="h-4 w-4" />
              </button>

              {showSettings && (
                <div className="absolute end-0 top-full z-30 mt-2 w-64 rounded-2xl border border-stone-700 bg-stone-900 p-3 text-xs text-white shadow-2xl space-y-3">
                  <div>
                    <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold text-stone-400">
                      <SlidersHorizontal className="h-3.5 w-3.5 text-amber-400" />
                      <span>{t('دقة البث التكيفية', 'Adaptive Video Quality')}</span>
                    </p>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'hd', label: '1080p' },
                          { id: 'balanced', label: '720p' },
                          { id: 'saver', label: '360p' },
                        ] as const
                      ).map((q) => (
                        <button
                          key={q.id}
                          type="button"
                          onClick={() => onChangeQuality?.(q.id)}
                          className={`rounded-lg py-1.5 font-mono text-[11px] font-bold cursor-pointer ${
                            videoQuality === q.id
                              ? 'bg-amber-500 text-stone-950'
                              : 'bg-stone-800 text-stone-300 hover:bg-stone-700'
                          }`}
                        >
                          {q.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {devices && devices.cameras.length > 0 && onSwitchDevice && (
                    <label className="block space-y-1">
                      <span className="flex items-center gap-1 text-[11px] font-bold text-stone-400">
                        <Camera className="h-3.5 w-3.5 text-amber-400" />
                        <span>{t('الكاميرا', 'Camera')}</span>
                      </span>
                      <select
                        value={selectedCameraId || ''}
                        onChange={(e) => onSwitchDevice('video', e.target.value)}
                        className="w-full rounded-lg border border-stone-700 bg-stone-800 px-2 py-1.5 text-[11px] text-white outline-none"
                      >
                        {devices.cameras.map((d, idx) => (
                          <option key={d.deviceId} value={d.deviceId}>
                            {d.label || `${t('كاميرا', 'Camera')} ${idx + 1}`}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  {devices && devices.mics.length > 0 && onSwitchDevice && (
                    <label className="block space-y-1">
                      <span className="flex items-center gap-1 text-[11px] font-bold text-stone-400">
                        <Mic className="h-3.5 w-3.5 text-amber-400" />
                        <span>{t('الميكروفون', 'Microphone')}</span>
                      </span>
                      <select
                        value={selectedMicId || ''}
                        onChange={(e) => onSwitchDevice('audio', e.target.value)}
                        className="w-full rounded-lg border border-stone-700 bg-stone-800 px-2 py-1.5 text-[11px] text-white outline-none"
                      >
                        {devices.mics.map((d, idx) => (
                          <option key={d.deviceId} value={d.deviceId}>
                            {d.label || `${t('ميكروفون', 'Mic')} ${idx + 1}`}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setCompact(true)}
              className="rounded-xl border border-white/10 bg-white/5 p-2 text-stone-300 hover:bg-white/10 hover:text-white cursor-pointer"
              title={t('تصغير البث', 'Minimize')}
            >
              <Minimize2 className="h-4 w-4" />
            </button>

            {isHost ? (
              <button
                type="button"
                onClick={() => setConfirmEnd(true)}
                className="rounded-xl bg-rose-600 px-3 py-2 text-xs font-bold text-white hover:bg-rose-500 transition cursor-pointer whitespace-nowrap"
              >
                {t('إنهاء البث', 'End Live')}
              </button>
            ) : (
              <button
                type="button"
                onClick={onLeave}
                className="rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs font-bold text-white hover:bg-rose-600 hover:border-rose-500 transition cursor-pointer whitespace-nowrap"
              >
                {t('مغادرة', 'Leave')}
              </button>
            )}
          </div>
        </header>

        {/* Body Grid: Video Stage + Live Chat/Stage Side Rail */}
        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[1fr_340px]">
          {/* Left / Main Video Stage */}
          <div className="relative flex min-h-[280px] flex-col justify-between overflow-hidden bg-gradient-to-b from-stone-900 to-black">
            <div className="relative flex flex-1 items-center justify-center overflow-hidden">
              {mainStream && (
                <LiveVideoElement
                  videoRefExternal={primaryVideoRef}
                  stream={mainStream}
                  muted={isHost}
                  mirror={isHost && !live.screenSharing}
                  className={hasMainVideo ? 'h-full w-full object-cover' : 'h-0 w-0 opacity-0'}
                />
              )}

              {!hasMainVideo && (
                <div className="flex flex-col items-center gap-3 p-6 text-center">
                  <div className="relative">
                    <span
                      className={`absolute -inset-3 rounded-full border-2 transition ${
                        live.mode === 'chat'
                          ? 'border-rose-500/40 animate-pulse'
                          : localAudioLevel > 15
                          ? 'border-amber-400 scale-105'
                          : 'border-amber-500/25'
                      }`}
                    />
                    <Avatar user={live.host} size={96} ring />
                  </div>
                  <p className="text-base font-black text-white">{live.host.name}</p>
                  <p className="max-w-xs text-xs text-stone-300 leading-relaxed">
                    {live.mode === 'chat'
                      ? t('غرفة لايف شات تفاعلية نشطة — تبادل الرسائل الفورية والتركيبات مع الحضور الآن', 'Interactive Live Chat room — exchange messages & pinned formulas in real time')
                      : isHost
                      ? t('الكاميرا مغلقة — البث الصوتي مستمر', 'Camera off — live audio stream active')
                      : mainStream
                      ? t('البث الصوتي مباشر الآن', 'Live audio broadcast')
                      : t('جاري الاتصال بالبث المباشر…', 'Connecting to live stream…')}
                  </p>
                </div>
              )}

              {/* Pinned Fragrance Formula Overlay */}
              {live.pinnedFormula && (
                <div className="absolute top-3 start-3 z-20 flex max-w-xs items-center gap-2.5 rounded-2xl border border-amber-400/40 bg-stone-950/85 px-3 py-2 text-xs shadow-xl backdrop-blur-md">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300">
                    <FlaskConical className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-bold text-amber-300">
                      {t('التركيبة المثبتة الآن', 'Pinned Formula')}
                    </p>
                    <p className="truncate font-bold text-white">{live.pinnedFormula.title}</p>
                    {live.pinnedFormula.subtitle && (
                      <p className="truncate text-[10px] text-stone-400">{live.pinnedFormula.subtitle}</p>
                    )}
                  </div>
                  {isHost && (
                    <button
                      type="button"
                      onClick={() => onPinFormula(null)}
                      className="rounded-lg p-1 text-stone-400 hover:bg-white/10 hover:text-white cursor-pointer"
                      title={t('إلغاء التثبيت', 'Unpin')}
                    >
                      <PinOff className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}

              {/* Co-Host Guest Stream Overlays */}
              {guestEntries.length > 0 && (
                <div className="absolute bottom-3 start-3 z-20 flex flex-wrap gap-2">
                  {guestEntries.map(([uid, stream]) => {
                    const guest = live.viewers.find((v) => v.id === uid);
                    const hasCam = stream.getVideoTracks().some((tr) => tr.enabled);
                    return (
                      <div
                        key={uid}
                        className="relative flex h-24 w-32 items-center justify-center overflow-hidden rounded-2xl border border-amber-400/50 bg-stone-900 shadow-lg"
                      >
                        <LiveVideoElement
                          stream={stream}
                          className={hasCam ? 'h-full w-full object-cover' : 'h-0 w-0 opacity-0'}
                        />
                        {!hasCam && guest && <Avatar user={guest} size={42} ring />}
                        <span className="absolute bottom-1 start-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          {guest?.name.split(' ')[0] || t('ضيف', 'Guest')}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Floating Live Emoji Reactions */}
              <div className="pointer-events-none absolute inset-x-0 bottom-4 h-36 overflow-hidden">
                {live.reactions.slice(-10).map((r, i) => (
                  <span
                    key={r.id}
                    className={`absolute bottom-0 text-2xl animate-bounce ${
                      i % 3 === 0 ? 'end-6' : i % 3 === 1 ? 'end-14' : 'end-24'
                    }`}
                  >
                    {r.emoji}
                  </span>
                ))}
              </div>
            </div>

            {/* Bottom Stage Control Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-stone-950/90 px-3 py-2.5">
              {/* Media / Stage Actions */}
              <div className="flex items-center gap-1.5">
                {(isHost || isCohost) && (
                  <button
                    type="button"
                    onClick={onToggleMute}
                    className={`flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition cursor-pointer ${
                      live.audioMuted
                        ? 'bg-rose-600/25 text-rose-300 border border-rose-500/40'
                        : localAudioLevel > 15
                        ? 'bg-emerald-600/25 text-emerald-300 border border-emerald-500/40'
                        : 'bg-stone-800 text-stone-100 hover:bg-stone-700'
                    }`}
                  >
                    {live.audioMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                    <span className="hidden sm:inline">{live.audioMuted ? t('صامت', 'Muted') : t('المايك', 'Mic')}</span>
                  </button>
                )}

                {isHost && (
                  <>
                    <button
                      type="button"
                      onClick={onToggleCamera}
                      className={`flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition cursor-pointer ${
                        live.videoOff
                          ? 'bg-stone-800 text-stone-300 hover:bg-stone-700'
                          : 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                      }`}
                    >
                      {live.videoOff ? <VideoOff className="h-4 w-4" /> : <Video className="h-4 w-4" />}
                      <span className="hidden sm:inline">{t('الكاميرا', 'Cam')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void onToggleScreenShare()}
                      className={`flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition cursor-pointer ${
                        live.screenSharing
                          ? 'bg-emerald-600/25 text-emerald-300 border border-emerald-400/40'
                          : 'bg-stone-800 text-stone-200 hover:bg-stone-700'
                      }`}
                    >
                      <MonitorUp className="h-4 w-4" />
                      <span className="hidden sm:inline">{t('الشاشة', 'Screen')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowRecipePicker(true)}
                      className="flex h-10 items-center gap-1.5 rounded-xl bg-stone-800 px-3 text-xs font-bold text-amber-300 hover:bg-stone-700 transition cursor-pointer"
                    >
                      <Pin className="h-4 w-4" />
                      <span className="hidden sm:inline">{t('تثبيت تركيبة', 'Pin Formula')}</span>
                    </button>
                  </>
                )}

                {!isHost && !isCohost && (
                  <button
                    type="button"
                    onClick={onToggleHandRaise}
                    className={`flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition cursor-pointer ${
                      live.handRaisedByMe
                        ? 'bg-amber-500 text-stone-950'
                        : 'bg-stone-800 text-stone-200 hover:bg-stone-700'
                    }`}
                  >
                    <Hand className="h-4 w-4" />
                    <span>{live.handRaisedByMe ? t('تم رفع اليد', 'Hand Raised') : t('طلب مداخلة', 'Raise Hand')}</span>
                  </button>
                )}
              </div>

              {/* Instant Live Reactions */}
              <div className="flex items-center gap-1">
                {LIVE_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => onSendReaction(emoji)}
                    className="flex h-9 w-9 items-center justify-center rounded-xl bg-stone-900 text-base hover:bg-stone-800 hover:scale-110 transition cursor-pointer"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right Rail: Live Chat & Audience Stage */}
          <aside className="flex min-h-[240px] max-h-[320px] lg:max-h-none flex-col border-t lg:border-t-0 lg:border-s border-white/10 bg-stone-900/70">
            {/* Segmented Tab Switcher */}
            <div className="flex items-center gap-1 border-b border-white/10 p-2">
              <button
                type="button"
                onClick={() => setSideTab('chat')}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-bold cursor-pointer ${
                  sideTab === 'chat' ? 'bg-stone-800 text-white' : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>{t('الدردشة الحية', 'Live Chat')}</span>
              </button>
              <button
                type="button"
                onClick={() => setSideTab('stage')}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-1.5 text-xs font-bold cursor-pointer ${
                  sideTab === 'stage' ? 'bg-stone-800 text-white' : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>{t('المشاهدون والمنصة', 'Audience')}</span>
                {isHost && live.raisedHands.length > 0 && (
                  <span className="flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-black text-stone-950">
                    {live.raisedHands.length}
                  </span>
                )}
              </button>
            </div>

            {sideTab === 'chat' ? (
              <>
                <div className="flex-1 space-y-2.5 overflow-y-auto p-3 text-xs">
                  {!live.comments.length ? (
                    <div className="py-10 text-center text-stone-400">
                      <Sparkles className="mx-auto mb-2 h-6 w-6 text-amber-400/70" />
                      <p className="font-semibold text-stone-300">{t('مرحباً بكم في البث المباشر', 'Welcome to the live room')}</p>
                      <p className="mt-1 text-[11px] text-stone-500">
                        {t('اكتب أول تعليق أو أرسل تفاعلاً للمتحدثين', 'Send the first live comment or reaction')}
                      </p>
                    </div>
                  ) : (
                    live.comments.map((c) => (
                      <div key={c.id} className="flex items-start gap-2 rounded-xl bg-white/5 px-2.5 py-2">
                        <Avatar user={c.user} size={26} />
                        <div className="min-w-0 flex-1">
                          <span className="font-bold text-amber-300">{c.user.name}</span>
                          <p className="mt-0.5 break-words text-stone-100 leading-relaxed">{c.text}</p>
                        </div>
                      </div>
                    ))
                  )}
                  <div ref={commentsEndRef} />
                </div>

                <form onSubmit={handleSubmitComment} className="flex items-center gap-1.5 border-t border-white/10 p-2.5">
                  <input
                    type="text"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    maxLength={400}
                    placeholder={t('علّق على البث الحي…', 'Comment live…')}
                    className="flex-1 min-w-0 rounded-xl border border-white/10 bg-stone-950 px-3 py-2 text-xs text-white placeholder:text-stone-500 outline-none focus:border-amber-500"
                  />
                  <button
                    type="submit"
                    disabled={!commentText.trim()}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-stone-950 hover:bg-amber-400 disabled:opacity-40 cursor-pointer"
                  >
                    <Send className="h-4 w-4 rtl:-scale-x-100" />
                  </button>
                </form>
              </>
            ) : (
              <div className="flex-1 space-y-4 overflow-y-auto p-3 text-xs">
                {/* Raised Hands Request Queue */}
                {isHost && (
                  <div className="space-y-2">
                    <p className="font-bold text-amber-300">
                      {t('طلبات المداخلة على المنصة', 'Stage Requests')} ({live.raisedHands.length})
                    </p>
                    {!live.raisedHands.length ? (
                      <p className="rounded-xl border border-white/5 bg-white/5 p-2.5 text-[11px] text-stone-400">
                        {t('لا توجد أيادٍ مرفوعة حالياً.', 'No raised hands right now.')}
                      </p>
                    ) : (
                      live.raisedHands.map((guest) => (
                        <div key={guest.id} className="flex items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-amber-500/10 p-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <Avatar user={guest} size={28} />
                            <span className="truncate font-bold text-white">{guest.name}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onAdmitGuest(guest.id, true)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-[11px] font-bold text-white hover:bg-emerald-500 cursor-pointer shrink-0"
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                            <span>{t('صعود', 'Admit')}</span>
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* Active Co-Hosts */}
                {live.coHostIds.length > 0 && (
                  <div className="space-y-2">
                    <p className="font-bold text-emerald-300">{t('المتحدثون المشاركون', 'Co-Hosts On Stage')}</p>
                    {live.coHostIds.map((cid) => {
                      const u = live.viewers.find((v) => v.id === cid);
                      if (!u) return null;
                      return (
                        <div key={cid} className="flex items-center justify-between gap-2 rounded-xl bg-white/5 p-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <Avatar user={u} size={28} />
                            <span className="truncate font-bold text-white">{u.name}</span>
                          </div>
                          {isHost && (
                            <button
                              type="button"
                              onClick={() => onAdmitGuest(cid, false)}
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-600/25 px-2 py-1 text-[11px] font-bold text-rose-300 hover:bg-rose-600/40 cursor-pointer shrink-0"
                            >
                              <UserMinus className="h-3.5 w-3.5" />
                              <span>{t('إنزال', 'Remove')}</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Viewers List */}
                <div className="space-y-2">
                  <p className="font-bold text-stone-400">
                    {t('المشاهدون الحاضرون', 'Live Viewers')} ({live.viewerCount})
                  </p>
                  {!live.viewers.length ? (
                    <p className="text-[11px] text-stone-500">{t('بانتظار انضمام المشاهدين…', 'Waiting for viewers to tune in…')}</p>
                  ) : (
                    live.viewers.map((v) => (
                      <div key={v.id} className="flex items-center gap-2 rounded-xl bg-white/5 px-2.5 py-1.5">
                        <Avatar user={v} size={26} />
                        <span className="truncate text-stone-200">{v.name}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>

      {/* End Live Confirmation Modal (replaces window.confirm) */}
      {confirmEnd && (
        <Sheet title={t('إنهاء البث المباشر؟', 'End Live Broadcast?')} onClose={() => setConfirmEnd(false)}>
          <div className="space-y-4">
            <p className="text-sm text-stone-600">
              {t('سيتم إنهاء البث الحى لجميع المشاهدين وإغلاق الغرفة فوراً.', 'This will end the live broadcast for all viewers immediately.')}
            </p>
            <div className="flex justify-end gap-2">
              <Btn variant="ghost" onClick={() => setConfirmEnd(false)}>
                {t('استمرار البث', 'Stay Live')}
              </Btn>
              <Btn
                variant="danger"
                onClick={() => {
                  setConfirmEnd(false);
                  onLeave();
                }}
              >
                {t('نعم، إنهاء البث', 'Yes, End Live')}
              </Btn>
            </div>
          </div>
        </Sheet>
      )}

      {showRecipePicker && (
        <RecipePicker
          lang={lang}
          onClose={() => setShowRecipePicker(false)}
          onPick={(r) => {
            onPinFormula({
              id: r.id,
              title: r.title,
              subtitle: r.notes ? r.notes.slice(0, 90) : undefined,
            });
            setShowRecipePicker(false);
          }}
        />
      )}
    </div>
  );
}
