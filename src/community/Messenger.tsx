/**
 * «ماسنجر شام»: Real-time WebSocket encrypted messenger with 3-pane workspace,
 * live audio/video calling, interactive Live Broadcast rooms («اللايف الحي»), optimistic messaging,
 * drag/paste image sharing, in-chat search, media/formula drawer, and smart reply AI assist.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  Copy,
  FlaskConical,
  ImagePlus,
  Languages,
  Loader2,
  LogOut,
  Mic,
  MoreVertical,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  Phone,
  Pin,
  PinOff,
  Plus,
  Radio,
  Reply,
  Search,
  Send,
  ShieldBan,
  Smile,
  Sparkles,
  Square,
  Trash2,
  UserPlus,
  Users,
  Video,
  Wand2,
  X,
} from 'lucide-react';
import {
  blobToDataUrl,
  cx,
  resizeImage,
  type AiReplyAssistResult,
  type ChatSummary,
  type ChatView,
  type LiveLounge,
  type Message,
  type PublicUser,
} from './api';
import { pulseNow, setFastPulse, type SessionState } from './session';
import { RecipeCard, RecipePicker } from './SocialPortal';
import {
  Avatar,
  Badge,
  Btn,
  Card,
  Empty,
  Sheet,
  Spinner,
  clock,
  errorText,
  inputClass,
  timeAgo,
  tx,
  type Lang,
} from './ui';
import type { LiveStreamSummary, MessengerWsEvent } from './useMessengerCall';

const QUICK = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
const EMOJI = [
  '😀', '😂', '😍', '🥰', '😎', '🤔', '😅', '😢', '😡', '👍',
  '👏', '🙏', '💪', '🔥', '🌹', '🌸', '✨', '💯', '🎉', '❤️',
  '💛', '🤍', '🧴', '🫙', '🌿', '🍋', '🌙', '☕', '👌', '✅',
];

export type StartMessengerCallFn = (
  conversationId: string,
  mode: 'audio' | 'video',
  peer?: PublicUser | null,
  meta?: { isGroup?: boolean; title?: string },
) => void;

interface Props {
  lang: Lang;
  session: SessionState;
  chatId?: string;
  go: (route: string) => void;
  toast: (s: string) => void;
  onStartCall?: StartMessengerCallFn;
  wsReady?: boolean;
  subscribeChatEvent?: (listener: (ev: MessengerWsEvent) => void) => () => void;
  sendTypingWs?: (conversationId: string, active?: boolean) => void;
  liveRooms?: LiveStreamSummary[];
  onOpenGoLive?: (opts?: { conversationId?: string | null; conversationTitle?: string }) => void;
  onJoinLive?: (stream: LiveStreamSummary) => void;
}

export default function Messenger({
  lang,
  session,
  chatId,
  go,
  toast,
  onStartCall,
  wsReady = false,
  subscribeChatEvent,
  sendTypingWs,
  liveRooms = [],
  onOpenGoLive,
  onJoinLive,
}: Props) {
  const t = tx(lang);
  const [chats, setChats] = useState<ChatSummary[] | null>(null);
  const [lounges, setLounges] = useState<LiveLounge[]>([]);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [tab, setTab] = useState<'all' | 'live' | 'unread' | 'groups'>('all');
  const [newGroup, setNewGroup] = useState(false);
  const [newChat, setNewChat] = useState(false);
  const [newLiveChat, setNewLiveChat] = useState(false);
  const sidebarTypingTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const loadChats = useCallback(async () => {
    try {
      const [chatsRes, loungesRes] = await Promise.all([
        cx<ChatSummary[]>('/community/chats'),
        cx<LiveLounge[]>('/community/chats/live').catch(() => [] as LiveLounge[]),
      ]);
      setChats(chatsRes);
      setLounges(loungesRes);
    } catch {
      setChats((c) => c || []);
    }
  }, []);

  useEffect(() => {
    setFastPulse(true);
    return () => setFastPulse(false);
  }, []);

  useEffect(() => {
    void loadChats();
  }, [loadChats]);

  const lastAt = session.pulse?.lastAt;
  useEffect(() => {
    void loadChats();
  }, [lastAt, chatId, loadChats]);

  useEffect(() => {
    const timers = sidebarTypingTimersRef.current;
    return () => {
      for (const tm of timers.values()) clearTimeout(tm);
      timers.clear();
    };
  }, []);

  // Real-time WebSocket refresh for chat sidebar previews, typing, presence & unread counts
  useEffect(() => {
    if (!subscribeChatEvent) return;
    return subscribeChatEvent((ev) => {
      if (ev.type === 'chat:typing') {
        const displayName = ev.name || ev.userId;
        const key = `${ev.conversationId}:${ev.userId}`;
        const existingTimer = sidebarTypingTimersRef.current.get(key);
        if (existingTimer) clearTimeout(existingTimer);

        setChats((prev) =>
          prev
            ? prev.map((c) => {
                if (c.id !== ev.conversationId) return c;
                const next = ev.active
                  ? Array.from(new Set([...c.typing, displayName]))
                  : c.typing.filter((n) => n !== displayName && n !== ev.userId);
                return { ...c, typing: next };
              })
            : prev,
        );

        if (ev.active) {
          const timer = setTimeout(() => {
            setChats((prev) =>
              prev
                ? prev.map((c) =>
                    c.id === ev.conversationId
                      ? { ...c, typing: c.typing.filter((n) => n !== displayName && n !== ev.userId) }
                      : c,
                  )
                : prev,
            );
          }, 3800);
          sidebarTypingTimersRef.current.set(key, timer);
        }
        return;
      }
      if (ev.type === 'presence:user') {
        setChats((prev) =>
          prev
            ? prev.map((c) => ({
                ...c,
                members: c.members.map((m) => (m.id === ev.userId ? { ...m, online: ev.online } : m)),
              }))
            : prev,
        );
        return;
      }
      if (
        ev.type === 'chat:message' ||
        ev.type === 'chat:message-deleted' ||
        ev.type === 'chat:read' ||
        ev.type === 'chat:pulse'
      ) {
        void loadChats();
      }
    });
  }, [subscribeChatEvent, loadChats]);

  // Fallback interval (lightweight when WebSocket is connected)
  useEffect(() => {
    const id = setInterval(
      () => {
        if (document.visibilityState === 'visible') void loadChats();
      },
      wsReady ? 30_000 : 12_000,
    );
    return () => clearInterval(id);
  }, [loadChats, wsReady]);

  const unreadChatsCount = useMemo(
    () => (chats || []).filter((c) => c.unread > 0 && !c.muted).length,
    [chats],
  );

  const liveChatsCount = useMemo(
    () =>
      (chats || []).filter((c) => c.kind === 'live').length +
      lounges.filter((l) => !l.joined).length,
    [chats, lounges],
  );

  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return (chats || []).filter((c) => {
      if (tab === 'unread' && !(c.unread > 0 && !c.muted)) return false;
      if (tab === 'groups' && c.kind !== 'group') return false;
      if (tab === 'live' && c.kind !== 'live') return false;
      if (q && !`${c.title} ${c.topic || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [chats, filter, tab]);

  const openLoungesToJoin = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return lounges.filter((l) => !l.joined && (!q || `${l.title} ${l.topic}`.toLowerCase().includes(q)));
  }, [lounges, filter]);

  const joinLounge = async (loungeId: string) => {
    setJoiningId(loungeId);
    try {
      await cx(`/community/chats/${loungeId}/join`, { body: {} });
      await loadChats();
      go(`messenger/${loungeId}`);
    } catch (e) {
      toast(errorText(e, lang));
    } finally {
      setJoiningId(null);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <Card className="grid grid-cols-[minmax(0,1fr)] h-[calc(100vh-175px)] min-h-[560px] overflow-hidden border border-stone-200/90 md:grid-cols-[345px_minmax(0,1fr)]">
      {/* Left Chats & Live Broadcasts Rail */}
      <aside className={`flex min-h-0 flex-col border-e border-stone-200/80 bg-white ${chatId ? 'hidden md:flex' : 'flex'}`}>
        <div className="space-y-3 border-b border-stone-100 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-lg font-black tracking-tight text-stone-900">
                {t('ماسنجر شام', 'Sham Messenger')}
              </h2>
              <p className="text-[11px] text-stone-500">
                {wsReady ? t('مراسلة ولايف شات فوري', 'Real-time chat & live rooms') : t('جاري مزامنة الرسائل…', 'Syncing workspace…')}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                title={t('فتح لايف شات جديد', 'Open a Live Chat Room')}
                onClick={() => setNewLiveChat(true)}
                className="inline-flex h-9 items-center gap-1 rounded-xl bg-rose-600 px-2.5 text-xs font-bold text-white hover:bg-rose-700 transition cursor-pointer whitespace-nowrap"
              >
                <Radio className="h-3.5 w-3.5" />
                <span>{t('لايف شات', 'Live Chat')}</span>
              </button>
              <button
                type="button"
                title={t('محادثة جديدة', 'New chat')}
                onClick={() => setNewChat(true)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-stone-700 hover:bg-amber-50 hover:border-amber-300 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
              </button>
              <button
                type="button"
                title={t('مجموعة جديدة', 'New group')}
                onClick={() => setNewGroup(true)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200 bg-stone-50 text-stone-700 hover:bg-amber-50 hover:border-amber-300 cursor-pointer"
              >
                <Users className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Search Bar */}
          <div className="relative">
            <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto h-4 w-4 text-stone-400" />
            <input
              className="w-full rounded-xl border border-stone-200 bg-stone-50/90 py-2 ps-9 pe-3 text-xs text-stone-900 outline-none transition focus:border-amber-600 focus:bg-white focus:ring-2 focus:ring-amber-200"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder={t('بحث في المحادثات وغرف اللايف…', 'Search chats & live rooms…')}
            />
          </div>

          {/* Clean Segmented Tabs */}
          <div className="grid grid-cols-4 gap-1 rounded-xl bg-stone-100 p-1 text-[11px] font-bold">
            {(
              [
                { id: 'all', label: t('الكل', 'All') },
                { id: 'live', label: t('لايف شات', 'Live'), count: liveChatsCount },
                { id: 'unread', label: t('غير مقروء', 'Unread'), count: unreadChatsCount },
                { id: 'groups', label: t('مجموعات', 'Groups') },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center justify-center gap-1 rounded-lg py-1.5 transition cursor-pointer whitespace-nowrap ${
                  tab === item.id ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500 hover:text-stone-800'
                }`}
              >
                <span>{item.label}</span>
                {'count' in item && item.count ? (
                  <span className={`rounded-full px-1.5 text-[10px] tabular-nums text-white ${item.id === 'live' ? 'bg-emerald-600' : 'bg-rose-600'}`}>
                    {item.count}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        </div>

        {/* Active Live Broadcasts Strip */}
        <AnimatePresence initial={false}>
          {liveRooms.length > 0 && onJoinLive && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden border-b border-rose-200/80 bg-rose-50/60 px-3 py-2.5 space-y-2"
            >
            <p className="flex items-center gap-1.5 text-[11px] font-black text-rose-800">
              <span className="h-2 w-2 animate-pulse rounded-full bg-rose-600" />
              <span>{t('بثوث حيّة جارية الآن', 'Live Broadcasts Now')}</span>
              <span className="ms-auto font-mono text-[10px] tabular-nums text-rose-700">{liveRooms.length}</span>
            </p>
            <div className="space-y-1.5">
              {liveRooms.map((stream) => (
                <button
                  key={stream.streamId}
                  type="button"
                  onClick={() => onJoinLive(stream)}
                  className="flex w-full items-center gap-2.5 rounded-xl border border-rose-200 bg-white p-2 text-start shadow-2xs hover:border-rose-400 transition cursor-pointer"
                >
                  <Avatar user={stream.host} size={34} ring />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-black text-stone-900">{stream.title}</p>
                    <p className="truncate text-[10px] text-stone-500">
                      {stream.host.name} ·{' '}
                      <span className="font-mono tabular-nums text-rose-700">
                        {stream.viewerCount} {t('مشاهد', 'watching')}
                      </span>
                    </p>
                  </div>
                  <span className="rounded-lg bg-rose-600 px-2 py-1 text-[10px] font-black text-white shrink-0">
                    {t('شاهد', 'Watch')}
                  </span>
                </button>
              ))}
            </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Chat Thread & Live Lounges List */}
        <div className="min-h-0 flex-1 overflow-y-auto divide-y divide-stone-100/70">
          {!chats ? (
            <Spinner />
          ) : (
            <>
              {shown.length === 0 && (tab !== 'live' || openLoungesToJoin.length === 0) ? (
                <Empty
                  icon={<Send className="h-9 w-9 text-amber-700" />}
                  title={
                    tab === 'live'
                      ? t('لا توجد غرف لايف شات مفتوحة', 'No live chat rooms yet')
                      : tab === 'unread'
                      ? t('لا توجد رسائل غير مقروءة', 'All caught up')
                      : t('ابدأ أول محادثة', 'Start your first chat')
                  }
                  body={
                    tab === 'live'
                      ? t('افتح غرفة لايف شات فورية ليتمكن أعضاء مجتمع شام من الانضمام والتحدث معك مباشرة.', 'Open an instant Live Chat lounge so community members can join right away.')
                      : tab === 'all'
                      ? t('راسل صانعي العطور مباشرة أو افتح غرفة لايف شات مفتوحة.', 'Message fragrance artisans directly or open a Live Chat room.')
                      : undefined
                  }
                  action={
                    tab === 'live' ? (
                      <Btn small onClick={() => setNewLiveChat(true)}>
                        <Radio className="h-3.5 w-3.5" />
                        {t('فتح لايف شات', 'Open Live Chat')}
                      </Btn>
                    ) : tab === 'all' ? (
                      <Btn small onClick={() => setNewChat(true)}>
                        {t('محادثة جديدة', 'New chat')}
                      </Btn>
                    ) : undefined
                  }
                />
              ) : (
                shown.map((c) => {
                  const other = c.kind === 'direct' ? c.members[0] : undefined;
                  const isLive = c.kind === 'live';
                  const isSelected = chatId === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => go(`messenger/${c.id}`)}
                      className={`relative flex w-full items-center gap-3 px-3.5 py-3 text-start transition-colors cursor-pointer ${
                        isSelected ? 'bg-amber-50/90' : 'hover:bg-stone-50/90'
                      }`}
                    >
                      {isSelected && (
                        <motion.span
                          layoutId="messenger-active-rail"
                          transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                          className="absolute inset-y-1.5 start-0 w-1 rounded-e-full bg-amber-700"
                        />
                      )}
                      {other ? (
                        <Avatar user={other} size={46} />
                      ) : isLive ? (
                        <LiveChatAvatar />
                      ) : (
                        <GroupAvatar members={c.members} />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span
                            className={`truncate text-sm ${
                              c.unread ? 'font-black text-stone-900' : 'font-semibold text-stone-800'
                            }`}
                          >
                            {c.title || t('محادثة', 'Chat')}
                          </span>
                          {isLive && (
                            <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[9px] font-black text-emerald-800 shrink-0">
                              {t('لايف', 'LIVE')}
                            </span>
                          )}
                          <span className="ms-auto shrink-0 text-[10px] tabular-nums text-stone-400">
                            {c.last ? timeAgo(c.last.at, lang) : ''}
                          </span>
                        </span>
                        <span className="mt-0.5 flex items-center gap-2">
                          <span
                            className={`truncate text-xs ${
                              c.typing.length
                                ? 'font-semibold text-emerald-700'
                                : c.unread
                                ? 'font-semibold text-stone-900'
                                : 'text-stone-500'
                            }`}
                          >
                            {c.typing.length
                              ? `${c.typing[0]} ${t('يكتب…', 'typing…')}`
                              : lastPreview(c, lang)}
                          </span>
                          <span className="ms-auto flex shrink-0 items-center gap-1">
                            {c.muted && <BellOff className="h-3 w-3 text-stone-400" />}
                            <Badge n={c.muted ? 0 : c.unread} />
                          </span>
                        </span>
                      </span>
                    </button>
                  );
                })
              )}

              {/* Discover Open Live Chat Lounges */}
              {openLoungesToJoin.length > 0 && (tab === 'live' || tab === 'all') && (
                <div className="bg-emerald-50/40 p-3 space-y-2 border-t border-emerald-200/70">
                  <div className="flex items-center justify-between text-[11px] font-black text-emerald-950">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-emerald-600 animate-pulse" />
                      {t('غرف لايف شات مفتوحة للانضمام', 'Open Live Chat Lounges')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setNewLiveChat(true)}
                      className="text-[10px] font-bold text-emerald-800 hover:underline cursor-pointer"
                    >
                      + {t('افتح غرفة', 'Open Room')}
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {openLoungesToJoin.map((l) => (
                      <div
                        key={l.id}
                        className="flex items-center gap-2.5 rounded-xl border border-emerald-200/80 bg-white p-2.5 shadow-2xs"
                      >
                        <LiveChatAvatar small />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-stone-900">{l.title}</p>
                          <p className="truncate text-[10px] text-stone-500">
                            {l.topic || l.host?.name || t('غرفة عامة', 'Public lounge')} ·{' '}
                            <span className="font-mono tabular-nums text-emerald-700">
                              {l.memberCount} {t('عضو', 'members')}
                            </span>
                          </p>
                        </div>
                        <Btn
                          small
                          busy={joiningId === l.id}
                          onClick={() => void joinLounge(l.id)}
                          className="shrink-0"
                        >
                          {t('دخول', 'Join')}
                        </Btn>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </aside>

      {/* Center Active Chat Area (+ Collapsible Right Details Drawer) */}
      <section className={`min-h-0 ${chatId ? 'flex' : 'hidden md:flex'} flex-col overflow-hidden bg-[#FBF9F5]`}>
        <AnimatePresence mode="wait" initial={false}>
          {chatId ? (
            <motion.div
              key={chatId}
              initial={{ opacity: 0, x: lang === 'ar' ? -18 : 18, scale: 0.994 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: lang === 'ar' ? 18 : -18, scale: 0.994 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="flex min-h-0 flex-1 flex-col"
            >
              <ChatPane
                id={chatId}
                lang={lang}
                session={session}
                go={go}
                toast={toast}
                onChanged={loadChats}
                onStartCall={onStartCall}
                wsReady={wsReady}
                subscribeChatEvent={subscribeChatEvent}
                sendTypingWs={sendTypingWs}
                liveRooms={liveRooms}
                onOpenGoLive={onOpenGoLive}
                onJoinLive={onJoinLive}
              />
            </motion.div>
          ) : (
            <motion.div
              key="messenger-empty-stage"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-1 flex-col items-center justify-center p-6 text-center"
            >
              <Empty
                icon={<Sparkles className="h-12 w-12 text-amber-700" />}
                title={t('اختر محادثة أو افتح لايف شات', 'Select a conversation or open Live Chat')}
                body={t(
                  'استمتع بمراسلة فورية مشفّرة، وغرف لايف شات مفتوحة مع المجتمع، ومكالمات صوتية ومرئية، واستوديو بث مباشر.',
                  'Enjoy encrypted chat, open Live Chat rooms with the community, HD calls, and Live Broadcast studio.',
                )}
                action={
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Btn small onClick={() => setNewLiveChat(true)}>
                      <Radio className="h-4 w-4" />
                      <span>{t('فتح غرفة لايف شات', 'Open Live Chat Room')}</span>
                    </Btn>
                    {onOpenGoLive && (
                      <Btn small variant="soft" onClick={() => onOpenGoLive()} className="border border-rose-200 text-rose-700 hover:bg-rose-50">
                        <Video className="h-4 w-4" />
                        <span>{t('استوديو البث الحي', 'Live Studio')}</span>
                      </Btn>
                    )}
                  </div>
                }
              />
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {newLiveChat && (
        <OpenLiveChatModal
          lang={lang}
          onClose={() => setNewLiveChat(false)}
          onOpenStudio={
            onOpenGoLive
              ? () => {
                  setNewLiveChat(false);
                  onOpenGoLive();
                }
              : undefined
          }
          onCreated={async (title, topic) => {
            try {
              const { id } = await cx<{ id: string }>('/community/chats/live', {
                body: { title, topic, isOpenLounge: true },
              });
              setNewLiveChat(false);
              await loadChats();
              toast(t('تم فتح غرفة اللايف شات 🎉', 'Live Chat room opened 🎉'));
              go(`messenger/${id}`);
            } catch (e) {
              toast(errorText(e, lang));
            }
          }}
        />
      )}

      {newChat && (
        <PeoplePicker
          lang={lang}
          title={t('محادثة جديدة', 'New chat')}
          single
          onClose={() => setNewChat(false)}
          onDone={async ([u]) => {
            try {
              const { id } = await cx<{ id: string }>('/community/chats/direct', { body: { userId: u.id } });
              setNewChat(false);
              go(`messenger/${id}`);
            } catch (e) {
              toast(errorText(e, lang));
            }
          }}
        />
      )}

      {newGroup && (
        <PeoplePicker
          lang={lang}
          title={t('مجموعة جديدة', 'New group')}
          friendsOnly
          withTitle
          onClose={() => setNewGroup(false)}
          onDone={async (people, title) => {
            try {
              const { id } = await cx<{ id: string }>('/community/chats/group', {
                body: { title, members: people.map((p) => p.id) },
              });
              setNewGroup(false);
              go(`messenger/${id}`);
            } catch (e) {
              toast(errorText(e, lang));
            }
          }}
        />
      )}
    </Card>
    </MotionConfig>
  );
}

function lastPreview(c: ChatSummary, lang: Lang) {
  const t = tx(lang);
  if (!c.last) return c.topic || t('محادثة جديدة', 'New chat');
  if (c.last.deleted) return t('🚫 تم حذف الرسالة', '🚫 Message deleted');
  const prefix = c.last.mine && c.last.kind !== 'system' ? t('أنت: ', 'You: ') : '';
  const body =
    c.last.kind === 'image'
      ? t('📷 صورة', '📷 Photo')
      : c.last.kind === 'voice'
      ? t('🎤 رسالة صوتية', '🎤 Voice note')
      : c.last.kind === 'recipe'
      ? t('🧪 تركيبة', '🧪 Recipe')
      : c.last.kind === 'system'
      ? systemText(c.last.text, [], lang)
      : c.last.text;
  return prefix + body;
}

function LiveChatAvatar({ small }: { small?: boolean }) {
  return (
    <span
      className={`relative flex shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-700 via-teal-800 to-stone-900 text-amber-300 shadow-xs ${
        small ? 'h-9 w-9' : 'h-12 w-12'
      }`}
    >
      <Radio className={small ? 'h-4 w-4' : 'h-5 w-5'} />
      <span className="absolute -bottom-0.5 -end-0.5 h-3 w-3 rounded-full border-2 border-white bg-emerald-500 animate-pulse" />
    </span>
  );
}

function OpenLiveChatModal({
  lang,
  onClose,
  onCreated,
  onOpenStudio,
}: {
  lang: Lang;
  onClose: () => void;
  onCreated: (title: string, topic: string) => Promise<void>;
  onOpenStudio?: () => void;
}) {
  const t = tx(lang);
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState('');
  const [busy, setBusy] = useState(false);

  return (
    <Sheet title={t('فتح غرفة لايف شات في الماسنجر', 'Open a Live Chat Room')} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-xs leading-relaxed text-stone-600">
          {t(
            'أنشئ غرفة لايف شات مفتوحة لتبادل الرسائل الفورية والتركيبات والصوتيات مع أعضاء مجتمع شام.',
            'Launch an open Live Chat room to exchange real-time messages, fragrance formulas, and audio with Sham Community members.',
          )}
        </p>

        <label className="block space-y-1.5">
          <span className="text-xs font-bold text-stone-700">{t('عنوان غرفة اللايف شات', 'Room Title')}</span>
          <input
            type="text"
            value={title}
            maxLength={80}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t('مثال: جلسة موازنة نوتات العود والورد', 'e.g. Live Oud & Rose Formula Balancing')}
            className={inputClass}
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-bold text-stone-700">{t('موضوع النقاش (اختياري)', 'Topic (Optional)')}</span>
          <input
            type="text"
            value={topic}
            maxLength={160}
            onChange={(e) => setTopic(e.target.value)}
            placeholder={t('اشرح باختصار محور النقاش…', 'Briefly describe the session focus…')}
            className={inputClass}
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          {onOpenStudio && (
            <button
              type="button"
              onClick={onOpenStudio}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-700 hover:underline cursor-pointer"
            >
              <Video className="h-3.5 w-3.5" />
              <span>{t('أو ابدأ بث فيديو/صوت تفاعلي', 'Or start Audio/Video Live Studio')}</span>
            </button>
          )}
          <div className="ms-auto flex items-center gap-2">
            <Btn variant="ghost" onClick={onClose}>
              {t('إلغاء', 'Cancel')}
            </Btn>
            <Btn
              busy={busy}
              disabled={title.trim().length < 2}
              onClick={async () => {
                setBusy(true);
                try {
                  await onCreated(title.trim(), topic.trim());
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Radio className="h-4 w-4" />
              <span>{t('فتح اللايف شات الآن', 'Open Live Chat')}</span>
            </Btn>
          </div>
        </div>
      </div>
    </Sheet>
  );
}

function GroupAvatar({ members }: { members: PublicUser[] }) {
  const [a, b] = members;
  return (
    <span className="relative h-12 w-12 shrink-0">
      {a && (
        <span className="absolute top-0 start-0">
          <Avatar user={a} size={32} />
        </span>
      )}
      {b ? (
        <span className="absolute bottom-0 end-0 rounded-full border-2 border-white">
          <Avatar user={b} size={32} />
        </span>
      ) : (
        <span className="absolute bottom-0 end-0 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-amber-100">
          <Users className="h-4 w-4 text-amber-800" />
        </span>
      )}
    </span>
  );
}

function systemText(text: string, members: PublicUser[], lang: Lang) {
  const t = tx(lang);
  const name = (id: string) => members.find((m) => m.id === id)?.name || t('عضو', 'a member');
  if (text === 'group_created') return t('أنشأ المجموعة', 'created the group');
  if (text === 'live_chat_opened') return t('🟢 افتتح غرفة اللايف شات المباشرة', '🟢 opened this Live Chat room');
  if (text === 'joined_live') return t('👋 انضم إلى اللايف شات', '👋 joined the Live Chat');
  if (text === 'left') return t('غادر المحادثة', 'left the chat');
  if (text.startsWith('renamed:')) return t(`غيّر اسم المحادثة إلى «${text.slice(8)}»`, `renamed chat to “${text.slice(8)}”`);
  if (text.startsWith('added:')) return t(`أضاف ${name(text.slice(6))}`, `added ${name(text.slice(6))}`);
  if (text === 'call_started:audio') return t('📞 بدأ مكالمة صوتية مباشرة', '📞 Started a live voice call');
  if (text === 'call_started:video') return t('📹 بدأ مكالمة فيديو مباشرة', '📹 Started a live video call');
  if (text === 'call_missed') return t('📵 مكالمة فائتة', '📵 Missed call');
  if (text === 'call_declined') return t('📵 تم رفض المكالمة', '📵 Call declined');
  if (text.startsWith('live_started:')) return t(`🔴 بدأ بثاً حياً: «${text.slice(13)}»`, `🔴 Started live broadcast: “${text.slice(13)}”`);
  if (text.startsWith('live_ended:')) return t(`⏹️ أنهى البث الحي: «${text.slice(11)}»`, `⏹️ Ended live broadcast: “${text.slice(11)}”`);
  if (text.startsWith('call_ended:')) {
    const secs = Number(text.slice(11)) || 0;
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    const dur = mins > 0 ? `${mins}:${String(rem).padStart(2, '0')}` : `${rem}s`;
    return t(`📞 انتهت المكالمة (${dur})`, `📞 Call ended (${dur})`);
  }
  return text;
}

/* ------------------------------------------------ Chat Pane ------------------------------------------------ */

function ChatPane({
  id,
  lang,
  session,
  go,
  toast,
  onChanged,
  onStartCall,
  wsReady,
  subscribeChatEvent,
  sendTypingWs,
  liveRooms = [],
  onOpenGoLive,
  onJoinLive,
}: {
  id: string;
  lang: Lang;
  session: SessionState;
  go: (r: string) => void;
  toast: (s: string) => void;
  onChanged: () => void;
  onStartCall?: StartMessengerCallFn;
  wsReady: boolean;
  subscribeChatEvent?: (listener: (ev: MessengerWsEvent) => void) => () => void;
  sendTypingWs?: (conversationId: string, active?: boolean) => void;
  liveRooms?: LiveStreamSummary[];
  onOpenGoLive?: (opts?: { conversationId?: string | null; conversationTitle?: string }) => void;
  onJoinLive?: (stream: LiveStreamSummary) => void;
}) {
  const t = tx(lang);
  const Back = lang === 'ar' ? ArrowRight : ArrowLeft;
  const [view, setView] = useState<ChatView | null>(null);
  const [error, setError] = useState('');
  const [olderDone, setOlderDone] = useState(false);
  const since = useRef('');
  const list = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const typingTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const [reply, setReply] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [headerMenu, setHeaderMenu] = useState(false);
  const [addPeople, setAddPeople] = useState(false);

  // Upgraded Workspace States
  const [showSearch, setShowSearch] = useState(false);
  const [msgSearch, setMsgSearch] = useState('');
  const [showDetails, setShowDetails] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  // Accessible In-App Confirmation / Rename Modals (Zero window.confirm/window.prompt)
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteMsg, setConfirmDeleteMsg] = useState<Message | null>(null);
  const [confirmAction, setConfirmAction] = useState<'block' | 'leave' | null>(null);

  const meId = session.me!.id;
  const knownMessageIdsRef = useRef<Set<string>>(new Set());
  const initialMountDoneRef = useRef(false);

  const merge = useCallback((incoming: Message[]) => {
    setView((v) => {
      if (!v) return v;
      const byId = new Map(v.messages.map((m) => [m.id, m]));
      for (const m of incoming) {
        byId.set(m.id, m);
      }
      return {
        ...v,
        messages: [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
      };
    });
  }, []);

  const markRead = useCallback(() => {
    if (document.visibilityState === 'visible') {
      void cx(`/community/chats/${id}/read`, { body: {} })
        .then(() => {
          void pulseNow();
        })
        .catch(() => {});
    }
  }, [id]);

  // Initial load + fallback incremental polling
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const first = await cx<ChatView>(`/community/chats/${id}/messages`);
        if (!live) return;
        knownMessageIdsRef.current = new Set(first.messages.map((m) => m.id));
        setView(first);
        since.current = first.serverTime;
        setOlderDone(first.messages.length < 40);
        markRead();
        requestAnimationFrame(() => {
          initialMountDoneRef.current = true;
        });
      } catch (e) {
        if (live) setError(errorText(e, lang));
      }
    })();

    const poll = setInterval(
      async () => {
        if (!since.current || document.visibilityState === 'hidden') return;
        try {
          const next = await cx<ChatView>(`/community/chats/${id}/messages?since=${encodeURIComponent(since.current)}`, {
            timeoutMs: 10_000,
          });
          if (!live) return;
          since.current = next.serverTime;
          setView((v) => (v ? { ...v, members: next.members, conversation: next.conversation } : v));
          if (next.messages.length) {
            merge(next.messages);
            if (next.messages.some((m) => !m.mine)) markRead();
          }
        } catch {
          // Wait for next tick
        }
      },
      wsReady ? 14_000 : 3_000,
    );

    return () => {
      live = false;
      clearInterval(poll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, wsReady]);

  // Real-time WebSocket message, edit, delete, reaction, read receipt & typing push
  useEffect(() => {
    if (!subscribeChatEvent) return;
    return subscribeChatEvent((ev) => {
      if (ev.type === 'chat:message' && ev.conversationId === id) {
        const incoming: Message = {
          ...ev.message,
          mine: ev.message.senderId === meId,
        };
        setView((v) => {
          if (!v) return v;
          const nextMsgs = v.messages.filter((m) => !m.id.startsWith('temp_') || m.text !== incoming.text);
          const byId = new Map(nextMsgs.map((m) => [m.id, m]));
          byId.set(incoming.id, incoming);
          return {
            ...v,
            messages: [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
          };
        });
        if (!incoming.mine) markRead();
        return;
      }

      if (ev.type === 'chat:message-edited' && ev.conversationId === id) {
        setView((v) =>
          v
            ? {
                ...v,
                messages: v.messages.map((m) =>
                  m.id === ev.messageId ? { ...m, text: ev.text, editedAt: ev.editedAt } : m,
                ),
              }
            : v,
        );
        return;
      }

      if (ev.type === 'chat:message-deleted' && ev.conversationId === id) {
        setView((v) =>
          v
            ? {
                ...v,
                messages: v.messages.map((m) =>
                  m.id === ev.messageId ? { ...m, deleted: true, text: '', attachment: null } : m,
                ),
              }
            : v,
        );
        return;
      }

      if (ev.type === 'chat:reaction' && ev.conversationId === id) {
        setView((v) =>
          v
            ? {
                ...v,
                messages: v.messages.map((m) =>
                  m.id === ev.messageId ? { ...m, reactions: ev.reactions } : m,
                ),
              }
            : v,
        );
        return;
      }

      if (ev.type === 'chat:pinned' && ev.conversationId === id) {
        setView((v) =>
          v ? { ...v, conversation: { ...v.conversation, pinnedMessage: ev.pinnedMessage } } : v,
        );
        return;
      }

      if (ev.type === 'presence:user') {
        setView((v) =>
          v
            ? {
                ...v,
                members: v.members.map((m) => (m.id === ev.userId ? { ...m, online: ev.online } : m)),
              }
            : v,
        );
        return;
      }

      if (ev.type === 'chat:read' && ev.conversationId === id) {
        setView((v) =>
          v
            ? {
                ...v,
                members: v.members.map((m) =>
                  m.id === ev.userId ? { ...m, lastReadAt: ev.lastReadAt } : m,
                ),
              }
            : v,
        );
        return;
      }

      if (ev.type === 'chat:typing' && ev.conversationId === id) {
        const existingTimer = typingTimersRef.current.get(ev.userId);
        if (existingTimer) clearTimeout(existingTimer);

        setView((v) =>
          v
            ? {
                ...v,
                members: v.members.map((m) => (m.id === ev.userId ? { ...m, typing: ev.active } : m)),
              }
            : v,
        );

        if (ev.active) {
          const timer = setTimeout(() => {
            setView((v) =>
              v
                ? {
                    ...v,
                    members: v.members.map((m) => (m.id === ev.userId ? { ...m, typing: false } : m)),
                  }
                : v,
            );
          }, 3800);
          typingTimersRef.current.set(ev.userId, timer);
        }
      }
    });
  }, [id, markRead, meId, subscribeChatEvent]);

  useEffect(() => {
    const timers = typingTimersRef.current;
    return () => {
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    };
  }, []);

  useEffect(() => {
    if (stick.current && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [view?.messages.length]);

  const loadOlder = async () => {
    if (!view?.messages.length) return;
    const el = list.current;
    const before = el?.scrollHeight || 0;
    try {
      const older = await cx<ChatView>(
        `/community/chats/${id}/messages?before=${encodeURIComponent(view.messages[0].createdAt)}`,
      );
      setOlderDone(older.messages.length < 40);
      stick.current = false;
      merge(older.messages);
      requestAnimationFrame(() => {
        if (el) el.scrollTop = el.scrollHeight - before;
      });
    } catch (e) {
      toast(errorText(e, lang));
    }
  };

  // Optimistic Send + Server Persistence
  const send = async (body: Record<string, unknown>) => {
    const tempId = `temp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const kind = (body.kind as Message['kind']) || 'text';
    const optimistic: Message = {
      id: tempId,
      kind,
      senderId: meId,
      mine: true,
      createdAt: new Date().toISOString(),
      editedAt: null,
      deleted: false,
      text: typeof body.text === 'string' ? body.text : '',
      attachment: typeof body.attachment === 'string' ? body.attachment : null,
      replyTo: reply ? { id: reply.id, senderId: reply.senderId, kind: reply.kind, text: reply.text } : null,
      reactions: {},
      myReaction: null,
    };

    stick.current = true;
    merge([optimistic]);
    const replyRef = reply?.id;
    setReply(null);
    sendTypingWs?.(id, false);

    try {
      const msg = await cx<Message>(`/community/chats/${id}/messages`, {
        body: { ...body, replyTo: replyRef },
        timeoutMs: 45_000,
      });
      setView((v) => {
        if (!v) return v;
        const withoutTemp = v.messages.filter((m) => m.id !== tempId);
        const byId = new Map(withoutTemp.map((m) => [m.id, m]));
        byId.set(msg.id, msg);
        return {
          ...v,
          messages: [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
        };
      });
      onChanged();
    } catch (e) {
      setView((v) => (v ? { ...v, messages: v.messages.filter((m) => m.id !== tempId) } : v));
      toast(errorText(e, lang));
    }
  };

  const edit = async (m: Message, text: string) => {
    try {
      await cx(`/community/messages/${m.id}`, { method: 'PATCH', body: { text } });
      merge([{ ...m, text, editedAt: new Date().toISOString() }]);
      setEditing(null);
    } catch (e) {
      toast(errorText(e, lang));
    }
  };

  const confirmAndDelete = async (m: Message) => {
    try {
      await cx(`/community/messages/${m.id}`, { method: 'DELETE' });
      merge([{ ...m, deleted: true, text: '', attachment: null }]);
      setConfirmDeleteMsg(null);
      onChanged();
    } catch (e) {
      toast(errorText(e, lang));
    }
  };

  const react = async (m: Message, emoji: string) => {
    setMenuFor(null);
    const next = m.myReaction === emoji ? null : emoji;
    try {
      const res = await cx<{ reactions: Record<string, number>; myReaction: string | null }>(
        `/community/messages/${m.id}/react`,
        { body: { emoji: next } },
      );
      merge([{ ...m, reactions: res.reactions, myReaction: res.myReaction }]);
    } catch (e) {
      toast(errorText(e, lang));
    }
  };

  const pinMsg = async (messageId: string | null) => {
    setMenuFor(null);
    try {
      const res = await cx<{ pinnedMessage: Message | null }>(`/community/chats/${id}/pin`, {
        body: { messageId },
      });
      setView((v) =>
        v ? { ...v, conversation: { ...v.conversation, pinnedMessage: res.pinnedMessage } } : v,
      );
      toast(messageId ? t('تم تثبيت الرسالة 📌', 'Message pinned 📌') : t('تم إلغاء التثبيت', 'Unpinned'));
    } catch (e) {
      toast(errorText(e, lang));
    }
  };

  const updateGroup = async (body: Record<string, unknown>, done?: string) => {
    try {
      await cx(`/community/chats/${id}`, { method: 'PATCH', body });
      if (done) toast(done);
      onChanged();
      setView((v) =>
        v
          ? {
              ...v,
              conversation: {
                ...v.conversation,
                ...(body.muted !== undefined ? { muted: Boolean(body.muted) } : {}),
                ...(typeof body.title === 'string' ? { title: body.title } : {}),
              },
            }
          : v,
      );
    } catch (e) {
      toast(errorText(e, lang));
    }
  };

  const handleDropImage = async (file: File) => {
    if (!file.type.startsWith('image/')) return;
    try {
      const attachment = await resizeImage(file, 1400, 0.8);
      await send({ kind: 'image', attachment, text: '' });
    } catch {
      toast(t('تعذر إرفاق هذه الصورة', 'Unable to attach this image'));
    }
  };

  const sharedMedia = useMemo(
    () => (view?.messages || []).filter((m) => !m.deleted && m.kind === 'image' && m.attachment),
    [view?.messages],
  );

  const sharedRecipes = useMemo(
    () => (view?.messages || []).filter((m) => !m.deleted && m.kind === 'recipe' && m.attachment),
    [view?.messages],
  );

  const displayedMessages = useMemo(() => {
    const msgs = view?.messages || [];
    const q = msgSearch.trim().toLowerCase();
    if (!q) return msgs;
    return msgs.filter((m) => !m.deleted && m.text.toLowerCase().includes(q));
  }, [msgSearch, view?.messages]);

  if (error) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Empty
          title={error}
          action={
            <Btn small variant="soft" onClick={() => go('messenger')}>
              {t('رجوع', 'Back')}
            </Btn>
          }
        />
      </div>
    );
  }

  if (!view) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Spinner />
      </div>
    );
  }

  const others = view.members.filter((m) => m.id !== meId);
  const direct = view.conversation.kind === 'direct';
  const isLiveChat = view.conversation.kind === 'live';
  const other = direct ? others[0] : undefined;
  const typing = others.filter((m) => m.typing);
  const status = typing.length
    ? direct
      ? t('يكتب الآن…', 'typing…')
      : `${typing.map((m) => m.name.split(' ')[0]).join('، ')} ${t('يكتب…', 'typing…')}`
    : direct
    ? other?.online
      ? t('متصل الآن', 'Active now')
      : other
      ? `${t('آخر ظهور', 'last seen')} ${timeAgo(other.lastSeen, lang)}`
      : ''
    : isLiveChat
    ? `${view.members.length} ${t('في اللايف شات', 'in Live Chat')}${view.conversation.topic ? ` · ${view.conversation.topic}` : ''}`
    : `${view.members.length} ${t('أعضاء', 'members')}`;

  const readBy = (m: Message) => others.length > 0 && others.every((o) => o.lastReadAt && o.lastReadAt >= m.createdAt);
  const nameOf = (sid: string) => view.members.find((m) => m.id === sid)?.name || '';
  const activeConversationLive = liveRooms.find((r) => r.conversationId === id);
  const pinnedMessage = view.conversation.pinnedMessage || null;

  let lastDay = '';

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      {/* Main Conversation Column */}
      <div
        className={`relative flex min-w-0 flex-1 flex-col ${dragOver ? 'ring-2 ring-inset ring-amber-500' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const f = e.dataTransfer.files?.[0];
          if (f) void handleDropImage(f);
        }}
      >
        {/* Chat Top Header */}
        <header className="flex items-center justify-between gap-2 border-b border-stone-200/80 bg-white px-3.5 py-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <button
              type="button"
              onClick={() => go('messenger')}
              className="rounded-xl p-1.5 text-stone-600 hover:bg-stone-100 md:hidden cursor-pointer shrink-0"
            >
              <Back className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => (other ? go(`u/${other.handle}`) : setShowDetails((v) => !v))}
              className="flex min-w-0 flex-1 items-center gap-3 text-start cursor-pointer"
            >
              {other ? <Avatar user={other} size={42} /> : isLiveChat ? <LiveChatAvatar /> : <GroupAvatar members={others} />}
              <span className="min-w-0">
                <span className="flex items-center gap-1.5">
                  <span className="truncate font-bold text-stone-900">
                    {direct ? other?.name : view.conversation.title}
                  </span>
                  {isLiveChat && (
                    <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-black text-emerald-800 shrink-0">
                      {t('لايف شات', 'Live Chat')}
                    </span>
                  )}
                </span>
                <span className={`block truncate text-xs ${typing.length ? 'font-semibold text-emerald-700' : 'text-stone-500'}`}>
                  {status}
                </span>
              </span>
            </button>
          </div>

          {/* Action Toolbar */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowSearch((v) => !v);
                if (showSearch) setMsgSearch('');
              }}
              title={t('بحث داخل المحادثة', 'Search in conversation')}
              className={`flex h-9 w-9 items-center justify-center rounded-xl transition cursor-pointer ${
                showSearch ? 'bg-stone-900 text-white' : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              <Search className="h-4 w-4" />
            </button>

            {onOpenGoLive && (
              <button
                type="button"
                onClick={() =>
                  activeConversationLive && onJoinLive
                    ? onJoinLive(activeConversationLive)
                    : onOpenGoLive({ conversationId: id, conversationTitle: direct ? other?.name : view.conversation.title })
                }
                title={activeConversationLive ? t('شاهد البث الحي الجاري', 'Watch active live stream') : t('بدء بث حي في هذه المحادثة', 'Go Live here')}
                className="flex h-9 items-center gap-1 rounded-xl bg-rose-50 px-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100 transition cursor-pointer whitespace-nowrap"
              >
                <Radio className={`h-4 w-4 ${activeConversationLive ? 'animate-pulse text-rose-600' : ''}`} />
                <span className="hidden lg:inline">{activeConversationLive ? t('بث جارٍ', 'Live') : t('لايف', 'Live')}</span>
              </button>
            )}

            {onStartCall && (
              <>
                <button
                  type="button"
                  onClick={() => onStartCall(id, 'audio', other, { isGroup: !direct, title: view.conversation.title })}
                  title={t('مكالمة صوتية مباشرة', 'Start live voice call')}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-800 hover:bg-amber-100 transition cursor-pointer"
                >
                  <Phone className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onStartCall(id, 'video', other, { isGroup: !direct, title: view.conversation.title })}
                  title={t('مكالمة فيديو مباشرة', 'Start live video call')}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-stone-900 text-amber-300 hover:bg-amber-900 hover:text-white transition cursor-pointer"
                >
                  <Video className="h-4 w-4" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setShowDetails((v) => !v)}
              title={t('معلومات والوسائط', 'Details & shared media')}
              className={`hidden sm:flex h-9 w-9 items-center justify-center rounded-xl transition cursor-pointer ${
                showDetails ? 'bg-amber-100 text-amber-900' : 'text-stone-600 hover:bg-stone-100'
              }`}
            >
              {showDetails ? <PanelRightClose className="h-4.5 w-4.5" /> : <PanelRightOpen className="h-4.5 w-4.5" />}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setHeaderMenu((m) => !m)}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-stone-600 hover:bg-stone-100 cursor-pointer"
              >
                <MoreVertical className="h-4.5 w-4.5" />
              </button>
              {headerMenu && (
                <div
                  className="absolute end-0 z-20 mt-1 w-56 overflow-hidden rounded-xl border border-stone-200 bg-white text-sm shadow-xl"
                  onMouseLeave={() => setHeaderMenu(false)}
                >
                  <MenuItem
                    icon={view.conversation.muted ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
                    label={view.conversation.muted ? t('إلغاء كتم الإشعارات', 'Unmute') : t('كتم الإشعارات', 'Mute')}
                    onClick={() => {
                      setHeaderMenu(false);
                      void updateGroup({ muted: !view.conversation.muted });
                    }}
                  />
                  {!direct && (
                    <MenuItem
                      icon={<UserPlus className="h-4 w-4" />}
                      label={t('إضافة أعضاء', 'Add members')}
                      onClick={() => {
                        setHeaderMenu(false);
                        setAddPeople(true);
                      }}
                    />
                  )}
                  {!direct && (
                    <MenuItem
                      icon={<Pencil className="h-4 w-4" />}
                      label={isLiveChat ? t('تغيير اسم غرفة اللايف', 'Rename Live Chat') : t('تغيير اسم المجموعة', 'Rename group')}
                      onClick={() => {
                        setHeaderMenu(false);
                        setRenameDraft(view.conversation.title);
                        setRenameOpen(true);
                      }}
                    />
                  )}
                  {direct && other && (
                    <MenuItem
                      icon={<ShieldBan className="h-4 w-4" />}
                      label={t('حظر الحساب', 'Block account')}
                      danger
                      onClick={() => {
                        setHeaderMenu(false);
                        setConfirmAction('block');
                      }}
                    />
                  )}
                  <MenuItem
                    icon={<LogOut className="h-4 w-4" />}
                    danger
                    label={
                      direct
                        ? t('إخفاء المحادثة', 'Hide chat')
                        : isLiveChat
                        ? t('مغادرة اللايف شات', 'Leave Live Chat')
                        : t('مغادرة المجموعة', 'Leave group')
                    }
                    onClick={() => {
                      setHeaderMenu(false);
                      setConfirmAction('leave');
                    }}
                  />
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Collapsible In-Chat Search */}
        <AnimatePresence initial={false}>
          {showSearch && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden border-b border-stone-200 bg-white"
            >
              <div className="flex items-center gap-2 px-3.5 py-2">
                <Search className="h-4 w-4 text-stone-400 shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={msgSearch}
                  onChange={(e) => setMsgSearch(e.target.value)}
                  placeholder={t('ابحث داخل هذه المحادثة…', 'Search messages in this chat…')}
                  className="flex-1 bg-transparent text-xs text-stone-900 outline-none"
                />
                {msgSearch && (
                  <span className="text-[11px] font-mono tabular-nums text-stone-500">
                    {displayedMessages.length} {t('نتيجة', 'found')}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMsgSearch('');
                    setShowSearch(false);
                  }}
                  className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Pinned Message Banner */}
        {pinnedMessage && (
          <div className="flex items-center justify-between gap-2 border-b border-amber-200 bg-amber-50/90 px-4 py-2 text-xs">
            <div className="flex min-w-0 items-center gap-2">
              <Pin className="h-3.5 w-3.5 text-amber-800 shrink-0" />
              <span className="font-bold text-amber-950 shrink-0">{t('رسالة مثبتة:', 'Pinned:')}</span>
              <span className="truncate text-stone-700">
                {pinnedMessage.text ||
                  (pinnedMessage.kind === 'recipe'
                    ? t('🧪 تركيبة عطرية', '🧪 Fragrance formula')
                    : pinnedMessage.kind === 'image'
                    ? t('📷 صورة', '📷 Photo')
                    : t('📎 مرفق', '📎 Attachment'))}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void pinMsg(null)}
              title={t('إلغاء تثبيت الرسالة', 'Unpin message')}
              className="rounded-lg p-1 text-amber-800 hover:bg-amber-200/60 cursor-pointer shrink-0"
            >
              <PinOff className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Active Room Live Banner inside Chat */}
        {activeConversationLive && onJoinLive && (
          <div className="flex items-center justify-between gap-2 border-b border-rose-200 bg-rose-50 px-4 py-2 text-xs">
            <div className="flex min-w-0 items-center gap-2">
              <span className="h-2 w-2 animate-pulse rounded-full bg-rose-600 shrink-0" />
              <span className="truncate font-bold text-rose-950">
                {t(`بث حي جارٍ: ${activeConversationLive.title}`, `Live now: ${activeConversationLive.title}`)}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-rose-700">
                ({activeConversationLive.viewerCount})
              </span>
            </div>
            <button
              type="button"
              onClick={() => onJoinLive(activeConversationLive)}
              className="rounded-lg bg-rose-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-rose-700 cursor-pointer shrink-0"
            >
              {t('انضمام للبث', 'Join Live')}
            </button>
          </div>
        )}

        {/* Messages Timeline */}
        <div
          ref={list}
          onScroll={(e) => {
            const el = e.currentTarget;
            stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
          }}
          className="min-h-0 flex-1 space-y-1 overflow-y-auto px-4 py-4"
        >
          {!olderDone && !msgSearch && (
            <div className="mb-2 text-center">
              <Btn small variant="soft" onClick={() => void loadOlder()}>
                {t('تحميل رسائل أقدم', 'Load older messages')}
              </Btn>
            </div>
          )}

          <AnimatePresence initial={true}>
            {displayedMessages.map((m, i) => {
              const day = new Date(m.createdAt).toDateString();
              const sep = day !== lastDay;
              lastDay = day;
              const prev = displayedMessages[i - 1];
              const grouped =
                prev &&
                prev.senderId === m.senderId &&
                prev.kind !== 'system' &&
                !sep &&
                Date.parse(m.createdAt) - Date.parse(prev.createdAt) < 5 * 60_000;

              const isFreshLiveMsg = initialMountDoneRef.current && !knownMessageIdsRef.current.has(m.id);
              const tailOffset = Math.max(0, i - Math.max(0, displayedMessages.length - 12));
              const entranceDelay = isFreshLiveMsg ? 0 : Math.min(0.18, tailOffset * 0.014);

              return (
                <motion.div
                  key={m.id}
                  layout="position"
                  initial={{
                    opacity: 0,
                    y: isFreshLiveMsg ? 12 : 10,
                    x: isFreshLiveMsg && m.kind !== 'system' ? (m.mine ? (lang === 'ar' ? -14 : 14) : (lang === 'ar' ? 14 : -14)) : 0,
                    scale: isFreshLiveMsg ? 0.96 : 0.985,
                  }}
                  animate={{ opacity: 1, y: 0, x: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={
                    isFreshLiveMsg
                      ? { type: 'spring', stiffness: 420, damping: 30, mass: 0.85 }
                      : { duration: 0.24, delay: entranceDelay, ease: [0.22, 1, 0.36, 1] }
                  }
                >
                  {sep && (
                    <div className="my-4 flex items-center gap-3">
                      <span className="h-px flex-1 bg-stone-200/80" />
                      <span className="text-[11px] font-semibold text-stone-400">
                        {new Date(m.createdAt).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', {
                          weekday: 'short',
                          day: 'numeric',
                          month: 'short',
                        })}
                      </span>
                      <span className="h-px flex-1 bg-stone-200/80" />
                    </div>
                  )}

                  {m.kind === 'system' ? (
                    <p className="my-2 text-center text-[11px] text-stone-500">
                      {!m.mine && `${nameOf(m.senderId)} `}
                      {m.mine && `${t('أنت', 'You')} `}
                      {systemText(m.text, view.members, lang)}
                    </p>
                  ) : (
                    <Bubble
                      m={m}
                      lang={lang}
                      grouped={Boolean(grouped)}
                      showName={!direct && !m.mine && !grouped}
                      name={nameOf(m.senderId)}
                      sender={view.members.find((x) => x.id === m.senderId)}
                      read={m.mine && readBy(m)}
                      pinned={pinnedMessage?.id === m.id}
                      replyName={
                        m.replyTo ? (m.replyTo.senderId === meId ? t('أنت', 'You') : nameOf(m.replyTo.senderId)) : ''
                      }
                      menuOpen={menuFor === m.id}
                      onMenu={(open) => setMenuFor(open ? m.id : null)}
                      onReply={() => {
                        setReply(m);
                        setMenuFor(null);
                      }}
                      onPin={() => void pinMsg(pinnedMessage?.id === m.id ? null : m.id)}
                      onReact={(e) => void react(m, e)}
                      onEdit={() => {
                        setEditing(m);
                        setMenuFor(null);
                      }}
                      onDelete={() => {
                        setMenuFor(null);
                        setConfirmDeleteMsg(m);
                      }}
                      onCopy={() => {
                        void navigator.clipboard?.writeText(m.text);
                        setMenuFor(null);
                        toast(t('تم النسخ', 'Copied'));
                      }}
                    />
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>

        {/* Drag-and-Drop Overlay Prompt */}
        {dragOver && (
          <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-amber-950/20 backdrop-blur-[1px]">
            <div className="rounded-2xl border border-amber-400 bg-white px-5 py-3 text-sm font-bold text-amber-900 shadow-xl">
              {t('أفلت الصورة هنا لإرسالها فوراً', 'Drop image here to send immediately')}
            </div>
          </div>
        )}

        <Composer
          key={editing?.id || 'new'}
          lang={lang}
          chatId={id}
          recentMessages={view.messages.slice(-5)}
          reply={reply}
          replyName={reply ? (reply.mine ? t('أنت', 'You') : nameOf(reply.senderId)) : ''}
          editing={editing}
          onCancel={() => {
            setReply(null);
            setEditing(null);
          }}
          onSend={send}
          onEdit={edit}
          onTyping={() => sendTypingWs?.(id, true)}
          toast={toast}
        />
      </div>

      {/* Collapsible Right Details, Media & Formulas Drawer */}
      <AnimatePresence initial={false}>
        {showDetails && (
          <motion.aside
            initial={{ opacity: 0, width: 0 }}
            animate={{ opacity: 1, width: 280 }}
            exit={{ opacity: 0, width: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="hidden lg:flex shrink-0 flex-col overflow-hidden border-s border-stone-200/80 bg-white"
          >
          <div className="border-b border-stone-100 p-4 text-center space-y-2">
            <div className="flex justify-center">
              {other ? <Avatar user={other} size={56} ring /> : <GroupAvatar members={others} />}
            </div>
            <div>
              <h3 className="text-sm font-black text-stone-900">{direct ? other?.name : view.conversation.title}</h3>
              <p className="text-[11px] text-stone-500">{status}</p>
            </div>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-3.5 text-xs">
            {/* Members */}
            <div className="space-y-2">
              <p className="text-[11px] font-bold text-stone-400">
                {t('المشاركون', 'Participants')} ({view.members.length})
              </p>
              <div className="space-y-1.5">
                {view.members.map((mem) => (
                  <button
                    key={mem.id}
                    type="button"
                    onClick={() => go(`u/${mem.handle}`)}
                    className="flex w-full items-center gap-2 rounded-xl p-1.5 text-start hover:bg-stone-50 cursor-pointer"
                  >
                    <Avatar user={mem} size={28} />
                    <span className="min-w-0 flex-1 truncate font-semibold text-stone-800">{mem.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Shared Media Grid */}
            <div className="space-y-2">
              <p className="text-[11px] font-bold text-stone-400">
                {t('الصور المتبادلة', 'Shared Media')} ({sharedMedia.length})
              </p>
              {!sharedMedia.length ? (
                <p className="text-[11px] text-stone-400">{t('لا توجد صور بعد.', 'No shared photos yet.')}</p>
              ) : (
                <div className="grid grid-cols-3 gap-1.5">
                  {sharedMedia.slice(-9).map((m) => (
                    <a
                      key={m.id}
                      href={m.attachment!}
                      target="_blank"
                      rel="noreferrer"
                      className="aspect-square overflow-hidden rounded-lg border border-stone-200 bg-stone-100"
                    >
                      <img src={m.attachment!} alt="" className="h-full w-full object-cover" />
                    </a>
                  ))}
                </div>
              )}
            </div>

            {/* Shared Fragrance Formulas */}
            <div className="space-y-2">
              <p className="text-[11px] font-bold text-stone-400">
                {t('التركيبات المشتركة', 'Shared Formulas')} ({sharedRecipes.length})
              </p>
              {!sharedRecipes.length ? (
                <p className="text-[11px] text-stone-400">{t('لم تُشارك تركيبات بعد.', 'No formulas shared yet.')}</p>
              ) : (
                <div className="space-y-1.5">
                  {sharedRecipes.slice(-6).map((m) => {
                    let title = t('تركيبة عطرية', 'Fragrance formula');
                    try {
                      title = (JSON.parse(m.attachment || '{}') as { title?: string }).title || title;
                    } catch {}
                    return (
                      <div key={m.id} className="flex items-center gap-2 rounded-xl border border-stone-200/80 bg-stone-50 px-2.5 py-2">
                        <FlaskConical className="h-3.5 w-3.5 text-amber-800 shrink-0" />
                        <span className="truncate font-semibold text-stone-800">{title}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Add Group Members */}
      {addPeople && (
        <PeoplePicker
          lang={lang}
          title={t('إضافة أعضاء', 'Add members')}
          friendsOnly
          exclude={view.members.map((m) => m.id)}
          onClose={() => setAddPeople(false)}
          onDone={async (people) => {
            setAddPeople(false);
            await updateGroup({ add: people.map((p) => p.id) }, t('تمت الإضافة', 'Added'));
          }}
        />
      )}

      {/* Rename Group Modal */}
      {renameOpen && (
        <Sheet title={t('تغيير اسم المجموعة', 'Rename Group')} onClose={() => setRenameOpen(false)}>
          <div className="space-y-4">
            <input
              type="text"
              value={renameDraft}
              maxLength={80}
              onChange={(e) => setRenameDraft(e.target.value)}
              className={inputClass}
              placeholder={t('اسم المجموعة الجديد', 'New group name')}
            />
            <div className="flex justify-end gap-2">
              <Btn variant="ghost" onClick={() => setRenameOpen(false)}>
                {t('إلغاء', 'Cancel')}
              </Btn>
              <Btn
                disabled={renameDraft.trim().length < 2}
                onClick={async () => {
                  await updateGroup({ title: renameDraft.trim() }, t('تم تحديث الاسم', 'Group renamed'));
                  setRenameOpen(false);
                }}
              >
                {t('حفظ', 'Save')}
              </Btn>
            </div>
          </div>
        </Sheet>
      )}

      {/* Delete Message Confirm Modal */}
      {confirmDeleteMsg && (
        <Sheet title={t('حذف الرسالة؟', 'Delete Message?')} onClose={() => setConfirmDeleteMsg(null)}>
          <div className="space-y-4">
            <p className="text-sm text-stone-600">
              {t('سيتم حذف هذه الرسالة نهائياً لدى جميع أطراف المحادثة.', 'This message will be removed for everyone in this chat.')}
            </p>
            <div className="flex justify-end gap-2">
              <Btn variant="ghost" onClick={() => setConfirmDeleteMsg(null)}>
                {t('إلغاء', 'Cancel')}
              </Btn>
              <Btn variant="danger" onClick={() => void confirmAndDelete(confirmDeleteMsg)}>
                {t('حذف عند الجميع', 'Delete for Everyone')}
              </Btn>
            </div>
          </div>
        </Sheet>
      )}

      {/* Block / Leave Chat Confirm Modal */}
      {confirmAction && (
        <Sheet
          title={
            confirmAction === 'block'
              ? t('حظر هذا الحساب؟', 'Block this account?')
              : direct
              ? t('إخفاء المحادثة؟', 'Hide conversation?')
              : isLiveChat
              ? t('مغادرة اللايف شات؟', 'Leave Live Chat?')
              : t('مغادرة المجموعة؟', 'Leave group?')
          }
          onClose={() => setConfirmAction(null)}
        >
          <div className="space-y-4">
            <p className="text-sm text-stone-600">
              {confirmAction === 'block'
                ? t('لن يتمكن هذا المستخدم من مراسلتك أو الاتصال بك.', 'This user will no longer be able to message or call you.')
                : direct
                ? t('ستختفي المحادثة من القائمة وتعود إذا استقبلت رسالة جديدة.', 'This thread will hide from your list until a new message arrives.')
                : isLiveChat
                ? t('يمكنك العودة والانضمام مجدداً إلى غرف اللايف المفتوحة في أي وقت.', 'You can always rejoin open Live Chat lounges anytime.')
                : t('لن تستقبل رسائل جديدة من هذه المجموعة.', 'You will stop receiving new messages from this group.')}
            </p>
            <div className="flex justify-end gap-2">
              <Btn variant="ghost" onClick={() => setConfirmAction(null)}>
                {t('إلغاء', 'Cancel')}
              </Btn>
              <Btn
                variant="danger"
                onClick={async () => {
                  const action = confirmAction;
                  setConfirmAction(null);
                  if (action === 'block' && other) {
                    await cx(`/community/blocks/${other.id}`, { body: {} });
                    toast(t('تم حظر الحساب', 'Account blocked'));
                    go('messenger');
                  } else {
                    await updateGroup({ leave: true });
                    go('messenger');
                  }
                }}
              >
                {t('تأكيد', 'Confirm')}
              </Btn>
            </div>
          </div>
        </Sheet>
      )}
    </div>
  );
}

const MenuItem = ({
  icon,
  label,
  onClick,
  danger,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`flex w-full items-center gap-2.5 px-3 py-2.5 text-start hover:bg-stone-50 cursor-pointer ${
      danger ? 'text-rose-600' : 'text-stone-700'
    }`}
  >
    {icon}
    <span>{label}</span>
  </button>
);

function Bubble({
  m,
  lang,
  grouped,
  showName,
  name,
  sender,
  read,
  pinned,
  replyName,
  menuOpen,
  onMenu,
  onReply,
  onPin,
  onReact,
  onEdit,
  onDelete,
  onCopy,
}: {
  m: Message;
  lang: Lang;
  grouped: boolean;
  showName: boolean;
  name: string;
  sender?: PublicUser;
  read: boolean;
  pinned?: boolean;
  replyName: string;
  menuOpen: boolean;
  onMenu: (open: boolean) => void;
  onReply: () => void;
  onPin?: () => void;
  onReact: (emoji: string) => void;
  onEdit: () => void;
  onDelete: () => void;
  onCopy: () => void;
}) {
  const t = tx(lang);
  const reactions = Object.entries(m.reactions).filter(([, n]) => n > 0);
  let recipe: { title: string; data: Record<string, unknown> } | null = null;
  if (m.kind === 'recipe' && m.attachment) {
    try {
      recipe = JSON.parse(m.attachment);
    } catch {
      recipe = null;
    }
  }
  const press = useRef<ReturnType<typeof setTimeout>>(undefined);
  const canEdit =
    m.mine &&
    m.kind === 'text' &&
    !m.deleted &&
    !m.id.startsWith('temp_') &&
    Date.now() - Date.parse(m.createdAt) < 24 * 3600_000;

  return (
    <div className={`group flex items-end gap-2 ${m.mine ? 'flex-row-reverse' : ''} ${grouped ? 'mt-0.5' : 'mt-2.5'}`}>
      {!m.mine && <span className="w-7 shrink-0">{!grouped && sender && <Avatar user={sender} size={28} />}</span>}
      <div className={`relative max-w-[78%] ${m.mine ? 'items-end' : 'items-start'} flex flex-col`}>
        {showName && <span className="mb-0.5 px-2 text-[11px] font-bold text-amber-800">{name}</span>}
        <div
          onContextMenu={(e) => {
            e.preventDefault();
            onMenu(true);
          }}
          onTouchStart={() => {
            press.current = setTimeout(() => onMenu(true), 450);
          }}
          onTouchEnd={() => clearTimeout(press.current)}
          onTouchMove={() => clearTimeout(press.current)}
          className={`relative rounded-2xl px-3.5 py-2 text-[14px] leading-relaxed ${
            m.deleted
              ? 'border border-dashed border-stone-300 bg-white/80 italic text-stone-400'
              : m.mine
              ? 'bg-amber-800 text-white shadow-xs'
              : 'border border-stone-200/80 bg-white text-stone-900 shadow-2xs'
          } ${m.mine ? 'rounded-ee-xs' : 'rounded-es-xs'}`}
        >
          {m.replyTo && !m.deleted && (
            <div
              className={`mb-1.5 rounded-xl px-2.5 py-1.5 text-xs ${
                m.mine ? 'bg-amber-950/30 text-amber-50' : 'bg-stone-100 text-stone-600'
              }`}
            >
              <span className="block font-bold">{replyName}</span>
              <span className="line-clamp-2">
                {m.replyTo.text ||
                  (m.replyTo.kind === 'image'
                    ? t('📷 صورة', '📷 Photo')
                    : m.replyTo.kind === 'voice'
                    ? t('🎤 رسالة صوتية', '🎤 Voice note')
                    : m.replyTo.kind === 'recipe'
                    ? t('🧪 تركيبة', '🧪 Recipe')
                    : t('رسالة محذوفة', 'deleted'))}
              </span>
            </div>
          )}

          {m.deleted ? (
            t('🚫 تم حذف هذه الرسالة', '🚫 This message was deleted')
          ) : (
            <>
              {m.kind === 'image' && m.attachment && (
                <a href={m.attachment} target="_blank" rel="noreferrer">
                  <img src={m.attachment} alt="" className="mb-1.5 max-h-72 rounded-xl object-cover" />
                </a>
              )}
              {m.kind === 'voice' && m.attachment && (
                <audio controls src={m.attachment} className="h-10 max-w-[240px]" preload="none" />
              )}
              {recipe && (
                <div className="-mx-2 text-stone-900">
                  <RecipeCard lang={lang} title={recipe.title} data={recipe.data} />
                </div>
              )}
              {m.text && <p className="whitespace-pre-wrap break-words">{m.text}</p>}
            </>
          )}

          <span
            className={`mt-1 flex items-center justify-end gap-1 text-[10px] tabular-nums ${
              m.mine && !m.deleted ? 'text-amber-200/90' : 'text-stone-400'
            }`}
          >
            {m.editedAt && !m.deleted && <span>{t('معدّلة', 'edited')}</span>}
            <span>{clock(m.createdAt, lang)}</span>
            {m.mine && !m.deleted && (
              m.id.startsWith('temp_') ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : read ? (
                <CheckCheck className="h-3.5 w-3.5 text-sky-200" />
              ) : (
                <Check className="h-3.5 w-3.5" />
              )
            )}
          </span>

          {reactions.length > 0 && (
            <span
              className={`absolute -bottom-3 ${
                m.mine ? 'start-2' : 'end-2'
              } flex items-center gap-0.5 rounded-full border border-stone-200 bg-white px-1.5 py-0.5 text-xs text-stone-700 shadow-xs`}
            >
              {reactions.map(([e]) => e).join('')}
              {reactions.reduce((s, [, n]) => s + n, 0) > 1 && (
                <span className="ms-0.5 font-mono text-[10px] tabular-nums">
                  {reactions.reduce((s, [, n]) => s + n, 0)}
                </span>
              )}
            </span>
          )}
        </div>

        {reactions.length > 0 && <span className="h-3" />}

        <AnimatePresence>
          {menuOpen && !m.deleted && !m.id.startsWith('temp_') && (
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 6 }}
              transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
              className={`absolute z-20 ${
                m.mine ? 'end-0' : 'start-0'
              } bottom-full mb-1 w-52 overflow-hidden rounded-xl border border-stone-200 bg-white text-sm text-stone-700 shadow-xl`}
              onMouseLeave={() => onMenu(false)}
            >
              <div className="flex justify-between border-b border-stone-100 px-2 py-1.5">
                {QUICK.map((e) => (
                  <button
                    key={e}
                    type="button"
                    onClick={() => onReact(e)}
                    className={`rounded-full p-1 text-xl transition hover:scale-125 cursor-pointer ${
                      m.myReaction === e ? 'bg-amber-100' : ''
                    }`}
                  >
                    {e}
                  </button>
                ))}
              </div>
              <MenuItem icon={<Reply className="h-4 w-4" />} label={t('رد', 'Reply')} onClick={onReply} />
              {onPin && (
                <MenuItem
                  icon={pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
                  label={pinned ? t('إلغاء تثبيت الرسالة', 'Unpin message') : t('تثبيت الرسالة', 'Pin message')}
                  onClick={onPin}
                />
              )}
              {m.text && <MenuItem icon={<Copy className="h-4 w-4" />} label={t('نسخ', 'Copy')} onClick={onCopy} />}
              {canEdit && <MenuItem icon={<Pencil className="h-4 w-4" />} label={t('تعديل', 'Edit')} onClick={onEdit} />}
              {m.mine && (
                <MenuItem
                  icon={<Trash2 className="h-4 w-4" />}
                  danger
                  label={t('حذف عند الجميع', 'Delete for everyone')}
                  onClick={onDelete}
                />
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {!m.deleted && !m.id.startsWith('temp_') && (
        <div className="mb-2 hidden shrink-0 gap-0.5 group-hover:flex">
          <button
            type="button"
            title={t('رد', 'Reply')}
            onClick={onReply}
            className="rounded-full p-1 text-stone-400 hover:bg-white hover:text-stone-700 cursor-pointer"
          >
            <Reply className="h-4 w-4" />
          </button>
          <button
            type="button"
            title={t('تفاعل', 'React')}
            onClick={() => onMenu(!menuOpen)}
            className="rounded-full p-1 text-stone-400 hover:bg-white hover:text-stone-700 cursor-pointer"
          >
            <Smile className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------ Composer ------------------------------------------------ */

function Composer({
  lang,
  chatId,
  recentMessages,
  reply,
  replyName,
  editing,
  onCancel,
  onSend,
  onEdit,
  onTyping,
  toast,
}: {
  lang: Lang;
  chatId: string;
  recentMessages: Message[];
  reply: Message | null;
  replyName: string;
  editing: Message | null;
  onCancel: () => void;
  onSend: (body: Record<string, unknown>) => Promise<void>;
  onEdit: (m: Message, text: string) => Promise<void>;
  onTyping?: () => void;
  toast: (s: string) => void;
}) {
  const t = tx(lang);
  const [text, setText] = useState(editing?.text || '');
  const [busy, setBusy] = useState(false);
  const [emoji, setEmoji] = useState(false);
  const [recipe, setRecipe] = useState(false);
  const [recording, setRecording] = useState<{ rec: MediaRecorder; started: number } | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState<string[]>([]);
  const file = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const lastTyping = useRef(0);

  const askReplyAi = async (mode: 'suggest' | 'polish' | 'translate') => {
    setAiBusy(true);
    try {
      const res = await cx<AiReplyAssistResult>('/community/ai/reply-assist', {
        body: {
          contextType: 'messenger',
          mode,
          draft: text,
          recentMessages: recentMessages.map((m) => ({ sender: m.mine ? 'me' : 'peer', text: m.text })),
          lang,
        },
      });
      if ((mode === 'polish' || mode === 'translate') && res.polishedDraft) {
        setText(res.polishedDraft);
      } else {
        setAiSuggestions(res.suggestions || []);
      }
    } catch {
      toast(t('تعذر تشغيل المساعد الذكي الآن', 'Smart assist unavailable'));
    } finally {
      setAiBusy(false);
    }
  };

  useEffect(() => {
    box.current?.focus();
  }, [reply, editing]);

  useEffect(() => {
    if (!recording) return;
    const id = setInterval(() => {
      const s = Math.floor((Date.now() - recording.started) / 1000);
      setElapsed(s);
      if (s >= 120) recording.rec.stop();
    }, 250);
    return () => clearInterval(id);
  }, [recording]);

  const typing = () => {
    if (Date.now() - lastTyping.current < 2200) return;
    lastTyping.current = Date.now();
    onTyping?.();
    void cx(`/community/chats/${chatId}/typing`, { body: {} }).catch(() => {});
  };

  const submit = async () => {
    const value = text.trim();
    if (!value) return;
    setBusy(true);
    setText('');
    try {
      if (editing) await onEdit(editing, value);
      else await onSend({ kind: 'text', text: value });
    } finally {
      setBusy(false);
    }
  };

  const photo = async (f: File) => {
    setBusy(true);
    try {
      await onSend({ kind: 'image', attachment: await resizeImage(f, 1400, 0.8), text: text.trim() });
      setText('');
    } catch {
      toast(t('هذه الصورة غير مدعومة', 'This image is not supported'));
    } finally {
      setBusy(false);
    }
  };

  const record = async () => {
    if (recording) {
      recording.rec.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type =
        ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find((m) =>
          MediaRecorder.isTypeSupported?.(m),
        ) || '';
      const rec = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32_000 } : undefined);
      const chunks: Blob[] = [];
      let cancelled = false;
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        setRecording(null);
        setElapsed(0);
        if (cancelled || !chunks.length) return;
        setBusy(true);
        try {
          await onSend({
            kind: 'voice',
            attachment: await blobToDataUrl(new Blob(chunks, { type: rec.mimeType || 'audio/webm' })),
          });
        } finally {
          setBusy(false);
        }
      };
      (rec as MediaRecorder & { cancel?: () => void }).cancel = () => {
        cancelled = true;
        rec.stop();
      };
      rec.start();
      setRecording({ rec, started: Date.now() });
    } catch {
      toast(t('اسمح للموقع باستخدام الميكروفون', 'Allow microphone access to record'));
    }
  };

  return (
    <div className="border-t border-stone-200/80 bg-white p-2.5">
      {(reply || editing) && (
        <div className="mb-2 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs">
          {editing ? <Pencil className="h-4 w-4 text-amber-700" /> : <Reply className="h-4 w-4 text-amber-700" />}
          <span className="min-w-0 flex-1">
            <span className="block font-bold text-amber-900">
              {editing ? t('تعديل الرسالة', 'Editing message') : `${t('رد على', 'Replying to')} ${replyName}`}
            </span>
            <span className="block truncate text-stone-600">{(editing || reply)!.text || '📎'}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              onCancel();
              if (editing) setText('');
            }}
            className="text-stone-500 hover:text-stone-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {aiSuggestions.length > 0 && (
        <div className="mb-2 flex flex-wrap items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/70 p-2">
          <span className="flex items-center gap-1 text-[11px] font-bold text-amber-900">
            <Sparkles className="h-3.5 w-3.5 text-amber-700" />
            {t('ردود شاهين:', 'Smart replies:')}
          </span>
          {aiSuggestions.map((s, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                setText(s);
                setAiSuggestions([]);
              }}
              className="rounded-lg border border-amber-200 bg-white px-2.5 py-1 text-xs text-stone-800 hover:bg-amber-100/60 transition cursor-pointer"
            >
              {s}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setAiSuggestions([])}
            className="ms-auto text-stone-400 hover:text-stone-700 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {emoji && (
        <div className="mb-2 grid grid-cols-10 gap-1 rounded-xl border border-stone-200 p-2">
          {EMOJI.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => setText((v) => v + e)}
              className="rounded p-1 text-xl hover:bg-stone-100 cursor-pointer"
            >
              {e}
            </button>
          ))}
        </div>
      )}

      {recording ? (
        <div className="flex items-center gap-3 rounded-2xl bg-rose-50 px-3 py-2">
          <span className="h-3 w-3 animate-pulse rounded-full bg-rose-600" />
          <span className="font-mono text-sm tabular-nums text-rose-700">
            {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, '0')}
          </span>
          <span className="flex-1 text-xs text-rose-700">{t('جاري تسجيل الصوت…', 'Recording audio…')}</span>
          <Btn small variant="ghost" onClick={() => (recording.rec as MediaRecorder & { cancel?: () => void }).cancel?.()}>
            {t('إلغاء', 'Cancel')}
          </Btn>
          <Btn small onClick={() => recording.rec.stop()}>
            <Square className="h-3.5 w-3.5" />
            {t('إرسال', 'Send')}
          </Btn>
        </div>
      ) : (
        <div className="flex items-end gap-1">
          {!editing && (
            <>
              <input
                ref={file}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) void photo(f);
                }}
              />
              <IconBtn title={t('إرفاق صورة', 'Photo')} onClick={() => file.current?.click()}>
                <ImagePlus className="h-4.5 w-4.5" />
              </IconBtn>
              <IconBtn title={t('مشاركة تركيبة', 'Share Formula')} onClick={() => setRecipe(true)}>
                <FlaskConical className="h-4.5 w-4.5" />
              </IconBtn>
            </>
          )}
          <IconBtn title={t('إيموجي', 'Emoji')} onClick={() => setEmoji((v) => !v)}>
            <Smile className="h-4.5 w-4.5" />
          </IconBtn>
          <IconBtn
            title={text.trim() ? t('تحسين الصياغة بالذكاء', 'Polish with AI') : t('اقتراح ردود ذكية', 'Smart reply ideas')}
            onClick={() => {
              if (!aiBusy) void askReplyAi(text.trim() ? 'polish' : 'suggest');
            }}
          >
            {aiBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : text.trim() ? (
              <Wand2 className="h-4 w-4" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
          </IconBtn>
          {text.trim() && (
            <IconBtn
              title={t('ترجمة عربي/إنجليزي', 'Translate AR/EN')}
              onClick={() => {
                if (!aiBusy) void askReplyAi('translate');
              }}
            >
              <Languages className="h-4 w-4" />
            </IconBtn>
          )}
          <textarea
            ref={box}
            rows={1}
            value={text}
            maxLength={4000}
            placeholder={t('اكتب رسالة أو الصق صورة…', 'Type a message or paste an image…')}
            onPaste={(e) => {
              const items = e.clipboardData?.items;
              if (!items) return;
              for (const item of items) {
                if (item.type.startsWith('image/')) {
                  const f = item.getAsFile();
                  if (f) {
                    e.preventDefault();
                    void photo(f);
                    return;
                  }
                }
              }
            }}
            onChange={(e) => {
              setText(e.target.value);
              typing();
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(140, e.target.scrollHeight)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void submit();
              }
              if (e.key === 'Escape') onCancel();
            }}
            className="max-h-36 min-h-[40px] flex-1 resize-none rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2 text-sm text-stone-900 outline-none focus:border-amber-600 focus:bg-white"
          />
          {text.trim() || editing ? (
            <button
              type="button"
              disabled={busy || !text.trim()}
              onClick={() => void submit()}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-800 text-white hover:bg-amber-900 disabled:opacity-50 cursor-pointer"
            >
              {editing ? <Check className="h-4.5 w-4.5" /> : <Send className="h-4.5 w-4.5 rtl:-scale-x-100" />}
            </button>
          ) : (
            <button
              type="button"
              disabled={busy}
              title={t('رسالة صوتية', 'Voice note')}
              onClick={() => void record()}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-800 text-white hover:bg-amber-900 disabled:opacity-50 cursor-pointer"
            >
              <Mic className="h-4.5 w-4.5" />
            </button>
          )}
        </div>
      )}

      {recipe && (
        <RecipePicker
          lang={lang}
          onClose={() => setRecipe(false)}
          onPick={(r) => {
            setRecipe(false);
            void onSend({ kind: 'recipe', recipeId: r.id, text: text.trim() });
            setText('');
          }}
        />
      )}
    </div>
  );
}

const IconBtn = ({
  children,
  title,
  onClick,
}: {
  children: React.ReactNode;
  title: string;
  onClick: () => void;
}) => (
  <button
    type="button"
    title={title}
    onClick={onClick}
    className="flex h-10 w-8.5 shrink-0 items-center justify-center rounded-xl text-stone-600 hover:bg-amber-50 hover:text-amber-800 cursor-pointer"
  >
    {children}
  </button>
);

/* ------------------------------------------------ People Picker ------------------------------------------------ */

function PeoplePicker({
  lang,
  title,
  single,
  friendsOnly,
  withTitle,
  exclude = [],
  onClose,
  onDone,
}: {
  lang: Lang;
  title: string;
  single?: boolean;
  friendsOnly?: boolean;
  withTitle?: boolean;
  exclude?: string[];
  onClose: () => void;
  onDone: (people: PublicUser[], title: string) => void | Promise<void>;
}) {
  const t = tx(lang);
  const [friends, setFriends] = useState<PublicUser[] | null>(null);
  const [q, setQ] = useState('');
  const [found, setFound] = useState<PublicUser[]>([]);
  const [picked, setPicked] = useState<PublicUser[]>([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void cx<{ friends: PublicUser[] }>('/community/friends')
      .then((d) => setFriends(d.friends))
      .catch(() => setFriends([]));
  }, []);

  useEffect(() => {
    if (friendsOnly || q.trim().length < 2) {
      setFound([]);
      return;
    }
    const id = setTimeout(() => {
      void cx<PublicUser[]>(`/community/people?q=${encodeURIComponent(q.trim())}`)
        .then(setFound)
        .catch(() => setFound([]));
    }, 300);
    return () => clearTimeout(id);
  }, [q, friendsOnly]);

  const pool = useMemo(() => {
    const local = (friends || []).filter(
      (f) => !q.trim() || f.name.toLowerCase().includes(q.trim().toLowerCase()) || f.handle.includes(q.trim().toLowerCase()),
    );
    const seen = new Set(local.map((f) => f.id));
    return [...local, ...found.filter((f) => !seen.has(f.id))].filter((p) => !exclude.includes(p.id));
  }, [friends, found, q, exclude]);

  const toggle = (u: PublicUser) => {
    if (single) {
      void onDone([u], '');
      return;
    }
    setPicked((list) => (list.some((p) => p.id === u.id) ? list.filter((p) => p.id !== u.id) : [...list, u]));
  };

  return (
    <Sheet title={title} onClose={onClose}>
      <div className="space-y-3">
        {withTitle && (
          <input
            className={inputClass}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            placeholder={t('اسم المجموعة', 'Group name')}
          />
        )}
        <input
          className={inputClass}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={friendsOnly ? t('ابحث في أصدقائك', 'Search your friends') : t('ابحث بالاسم أو اسم المستخدم', 'Search by name or username')}
        />
        {friendsOnly && (
          <p className="text-[11px] text-stone-500">
            {t('المجموعات تُنشأ مع الأصدقاء فقط.', 'Groups are made with friends only.')}
          </p>
        )}
        {picked.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {picked.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => toggle(p)}
                className="flex items-center gap-1 rounded-full bg-amber-100 py-1 pe-2 ps-1 text-xs font-semibold text-amber-900 cursor-pointer"
              >
                <Avatar user={p} size={20} />
                {p.name}
                <X className="h-3 w-3" />
              </button>
            ))}
          </div>
        )}
        <div className="max-h-72 space-y-1 overflow-y-auto">
          {!friends ? (
            <Spinner />
          ) : !pool.length ? (
            <p className="py-6 text-center text-sm text-stone-500">
              {friendsOnly
                ? t('أضف أصدقاء الأول من «سوشيال شام»', 'Add friends first from Sham Social')
                : t('اكتب حرفين على الأقل للبحث', 'Type at least 2 letters')}
            </p>
          ) : (
            pool.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => toggle(u)}
                className={`flex w-full items-center gap-3 rounded-xl p-2 text-start cursor-pointer ${
                  picked.some((p) => p.id === u.id) ? 'bg-amber-50' : 'hover:bg-stone-50'
                }`}
              >
                <Avatar user={u} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{u.name}</span>
                  <span className="text-[11px] text-stone-500">@{u.handle}</span>
                </span>
                {!single && (
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full border-2 ${
                      picked.some((p) => p.id === u.id) ? 'border-amber-600 bg-amber-600 text-white' : 'border-stone-300'
                    }`}
                  >
                    {picked.some((p) => p.id === u.id) && <Check className="h-3 w-3" />}
                  </span>
                )}
              </button>
            ))
          )}
        </div>
        {!single && (
          <Btn
            className="w-full"
            busy={busy}
            disabled={!picked.length || (withTitle && name.trim().length < 2)}
            onClick={async () => {
              setBusy(true);
              try {
                await onDone(picked, name.trim());
              } finally {
                setBusy(false);
              }
            }}
          >
            {withTitle ? t('إنشاء المجموعة', 'Create group') : t('إضافة', 'Add')}
          </Btn>
        )}
      </div>
    </Sheet>
  );
}
