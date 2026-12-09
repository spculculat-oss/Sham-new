import { useState } from 'react';
import {
  MessageSquare,
  Sparkles,
  CheckCircle2,
  ThumbsUp,
  Plus,
  Search,
  X,
  Send,
  Coffee,
  ChevronUp,
  Loader2,
  Wand2,
  Trash2,
  MessageCircle,
} from 'lucide-react';
import { Avatar, Btn, Card, Empty, Sheet, Spinner, errorText, timeAgo, tx, useLoad, type Lang } from './ui';
import {
  cx,
  type AiComposeResult,
  type AiReplyAssistResult,
  type DiscussionReply,
  type DiscussionThread,
} from './api';
import type { SessionState } from './session';

const CATEGORIES = [
  { id: 'all', icon: '🌟', ar: 'كل النقاشات', en: 'All Topics' },
  { id: 'maceration', icon: '🔬', ar: 'تقنيات المعمل والتعتيق', en: 'Lab & Maceration' },
  { id: 'materials', icon: '🌿', ar: 'المواد الخام والزيوت النادرة', en: 'Raw Materials & Oils' },
  { id: 'cafe', icon: '☕', ar: 'قهوة العطارين واستشارات حرة', en: 'Artisan Cafe' },
  { id: 'review', icon: '💡', ar: 'نقد وتحليل التركيبات العطرية', en: 'Formula Reviews' },
  { id: 'sourcing', icon: '🛒', ar: 'مصادر الشراء والزجاجات والتغليف', en: 'Sourcing & Bottles' },
];

export function DiscussionsPage({
  lang,
  session,
  go,
  toast,
  onOpenMessenger,
}: {
  lang: Lang;
  session?: SessionState;
  go: (route: string) => void;
  toast: (s: string) => void;
  onOpenMessenger?: (userId: string) => void;
}) {
  const t = tx(lang);
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const { data: loadedThreads, setData: setThreads, loading, error, reload } = useLoad(
    () => cx<DiscussionThread[]>(`/community/discussions?category=${encodeURIComponent(category)}`),
    [category]
  );
  const threads = loadedThreads || [];

  const [activeThread, setActiveThread] = useState<DiscussionThread | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [confirmDeleteThread, setConfirmDeleteThread] = useState<DiscussionThread | null>(null);

  // New discussion form
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newCategory, setNewCategory] = useState('maceration');
  const [newTags, setNewTags] = useState('');
  const [busyCreate, setBusyCreate] = useState(false);

  // Reply & AI state
  const [replyText, setReplyText] = useState('');
  const [busyReply, setBusyReply] = useState(false);
  const [aiThreadAssist, setAiThreadAssist] = useState<AiReplyAssistResult | null>(null);
  const [aiThreadBusy, setAiThreadBusy] = useState(false);
  const [aiComposeBusy, setAiComposeBusy] = useState(false);

  const requireMember = () => {
    if (session && !session.me) {
      toast(t('سجّل دخولك أولاً للمشاركة في الصالون', 'Sign in first to participate'));
      go('login');
      return false;
    }
    return true;
  };

  const runThreadAi = async (th: DiscussionThread) => {
    setAiThreadBusy(true);
    try {
      const res = await cx<AiReplyAssistResult>('/community/ai/reply-assist', {
        body: {
          contextType: 'discussion',
          threadTitle: th.title,
          threadBody: th.content,
          recentMessages: th.replies.map((r) => ({ sender: r.author.name, text: r.content })),
          lang,
        },
      });
      setAiThreadAssist(res);
    } catch {
      toast(t('تعذر تحليل النقاش الآن', 'Analysis unavailable'));
    } finally {
      setAiThreadBusy(false);
    }
  };

  const runAiTopicDraft = async () => {
    if (!newTitle.trim() && !newContent.trim()) {
      toast(t('اكتب عنواناً مبدئياً أولاً', 'Enter a topic title first'));
      return;
    }
    setAiComposeBusy(true);
    try {
      const res = await cx<AiComposeResult>('/community/ai/compose', {
        body: {
          mode: newContent.trim() ? 'polish' : 'draft',
          topic: newTitle.trim(),
          text: newContent.trim(),
          tone: 'scientific',
          lang,
        },
      });
      if (res.result) setNewContent(res.result);
      if (res.hashtags?.length && !newTags.trim()) {
        setNewTags(res.hashtags.map((h) => h.replace(/^#/, '')).join(', '));
      }
    } finally {
      setAiComposeBusy(false);
    }
  };

  const filtered = threads.filter((th) => {
    const matchCat = category === 'all' || th.category === category;
    const matchSearch =
      !search.trim() ||
      th.title.toLowerCase().includes(search.toLowerCase()) ||
      th.content.toLowerCase().includes(search.toLowerCase()) ||
      th.tags.some((tg) => tg.toLowerCase().includes(search.toLowerCase()));
    return matchCat && matchSearch;
  });

  const handleUpvote = async (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!requireMember()) return;
    try {
      const res = await cx<{ id: string; upvotes: number; userVoted: boolean }>(
        `/community/discussions/${encodeURIComponent(id)}/vote`,
        { body: {} }
      );
      setThreads((prev) =>
        (prev || []).map((th) =>
          th.id === id ? { ...th, upvotes: res.upvotes, userVoted: res.userVoted } : th
        )
      );
      setActiveThread((prev) =>
        prev?.id === id ? { ...prev, upvotes: res.upvotes, userVoted: res.userVoted } : prev
      );
    } catch (err) {
      toast(errorText(err, lang));
    }
  };

  const handleReplyVote = async (replyId: string) => {
    if (!requireMember() || !activeThread) return;
    try {
      const res = await cx<{ id: string; upvotes: number; userVoted: boolean }>(
        `/community/discussion-replies/${encodeURIComponent(replyId)}/vote`,
        { body: {} }
      );
      const patchReplies = (reps: DiscussionReply[]) =>
        reps.map((r) => (r.id === replyId ? { ...r, upvotes: res.upvotes, userVoted: res.userVoted } : r));
      const updated = { ...activeThread, replies: patchReplies(activeThread.replies) };
      setActiveThread(updated);
      setThreads((prev) => (prev || []).map((th) => (th.id === updated.id ? updated : th)));
    } catch (err) {
      toast(errorText(err, lang));
    }
  };

  const handleAcceptReply = async (replyId: string) => {
    if (!requireMember() || !activeThread) return;
    try {
      const updated = await cx<DiscussionThread>(
        `/community/discussions/${encodeURIComponent(activeThread.id)}/replies/${encodeURIComponent(replyId)}/accept`,
        { body: {} }
      );
      setActiveThread(updated);
      setThreads((prev) => (prev || []).map((th) => (th.id === updated.id ? updated : th)));
      toast(
        updated.solved
          ? t('تم اعتماد الإجابة كأفضل حل ✅', 'Solution marked as accepted ✅')
          : t('تم إلغاء اعتماد الإجابة', 'Accepted status cleared')
      );
    } catch (err) {
      toast(errorText(err, lang));
    }
  };

  const handleCreateDiscussion = async () => {
    if (!requireMember() || !newTitle.trim() || !newContent.trim()) return;
    setBusyCreate(true);
    try {
      const tags = newTags
        .split(',')
        .map((s) => s.trim().replace(/^#/, ''))
        .filter(Boolean);
      const created = await cx<DiscussionThread>('/community/discussions', {
        body: {
          category: newCategory,
          title: newTitle.trim(),
          content: newContent.trim(),
          tags,
        },
      });
      setThreads((prev) => [created, ...(prev || [])]);
      setShowCreateModal(false);
      setNewTitle('');
      setNewContent('');
      setNewTags('');
      toast(t('تم نشر موضوع النقاش في الصالون العطري 🎉', 'Discussion published! 🎉'));
    } catch (err) {
      toast(errorText(err, lang));
    } finally {
      setBusyCreate(false);
    }
  };

  const handleAddReply = async () => {
    if (!requireMember() || !replyText.trim() || !activeThread) return;
    setBusyReply(true);
    try {
      const updated = await cx<DiscussionThread>(
        `/community/discussions/${encodeURIComponent(activeThread.id)}/replies`,
        { body: { content: replyText.trim() } }
      );
      setActiveThread(updated);
      setThreads((prev) => (prev || []).map((th) => (th.id === updated.id ? updated : th)));
      setReplyText('');
      toast(t('تمت إضافة ردك على النقاش 💬', 'Reply added 💬'));
    } catch (err) {
      toast(errorText(err, lang));
    } finally {
      setBusyReply(false);
    }
  };

  const handleDeleteThread = async (th: DiscussionThread) => {
    try {
      await cx(`/community/discussions/${encodeURIComponent(th.id)}`, { method: 'DELETE' });
      setConfirmDeleteThread(null);
      if (activeThread?.id === th.id) setActiveThread(null);
      setThreads((prev) => (prev || []).filter((x) => x.id !== th.id));
      toast(t('تم حذف النقاش', 'Discussion deleted'));
    } catch (err) {
      toast(errorText(err, lang));
    }
  };

  return (
    <div className="space-y-4">
      {/* Salon Header Hero */}
      <Card className="relative overflow-hidden border-amber-200 bg-gradient-to-br from-stone-900 via-amber-950 to-stone-900 p-6 text-white shadow-md">
        <div className="relative z-10 flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-300 border border-amber-500/30">
              <Coffee className="h-3.5 w-3.5 text-amber-400" />
              {t('مجلس النقاش العام والأسئلة العطرية', 'Public Fragrance Salon & Forum')}
            </span>
            <h1 className="text-2xl font-black text-white sm:text-3xl">
              {t('صالون دار شام لصناع وخبراء العطور', 'Sham Perfumers Salon & Discussions')}
            </h1>
            <p className="max-w-2xl text-xs leading-relaxed text-stone-300 sm:text-sm">
              {t(
                'مساحة للنقاش الحر وتبادل الخبرات بين صانعي العطور، حل مشكلات التعتيق والفوحان، مراجعة تركيبات الأعضاء، والتعرف على مصادر المواد الخام الموثوقة.',
                'Open discussion space for perfume artisans to exchange trade secrets, solve maceration and sillage issues, critique formulas, and discover vetted raw material sources.'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!requireMember()) return;
              setShowCreateModal(true);
            }}
            className="flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-600 to-amber-700 px-5 py-3 text-sm font-bold text-white shadow-lg transition hover:scale-105 hover:from-amber-500 hover:to-amber-600 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            {t('طرح سؤال أو بدء نقاش جديد', 'Start a discussion / Ask question')}
          </button>
        </div>
      </Card>

      {/* Filter and Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
                category === cat.id
                  ? 'bg-amber-800 text-white shadow-sm'
                  : 'bg-white text-stone-700 border border-stone-200 hover:bg-stone-50'
              }`}
            >
              <span>{cat.icon}</span>
              <span>{lang === 'ar' ? cat.ar : cat.en}</span>
            </button>
          ))}
        </div>

        <div className="relative min-w-[240px]">
          <Search className="absolute inset-y-0 start-3 my-auto h-4 w-4 text-stone-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('بحث في مواضيع الصالون…', 'Search discussions…')}
            className="w-full rounded-xl border border-stone-200 bg-white py-2 ps-9 pe-3 text-xs text-stone-900 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
          />
        </div>
      </div>

      {/* Discussion List */}
      {Boolean(error) && (
        <p className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">
          {errorText(error, lang)}{' '}
          <button type="button" onClick={() => void reload()} className="underline font-bold cursor-pointer">
            {t('إعادة المحاولة', 'Retry')}
          </button>
        </p>
      )}

      <div className="space-y-3">
        {loading && !threads.length ? (
          <Spinner />
        ) : !filtered.length ? (
          <Card className="p-8 text-center text-stone-500">
            <Empty
              icon={<MessageSquare className="h-12 w-12 text-stone-300" />}
              title={t('لا توجد نقاشات تطابق بحثك', 'No discussions found')}
              body={t('كن أول من يطرح سؤالاً في هذا القسم!', 'Be the first to start a conversation here!')}
            />
          </Card>
        ) : (
          filtered.map((th) => (
            <Card
              key={th.id}
              onClick={() => {
                setActiveThread(th);
                setAiThreadAssist(null);
              }}
              className={`group flex cursor-pointer gap-4 p-4 transition hover:border-amber-300 hover:shadow-md ${
                th.pinned ? 'border-amber-300/80 bg-amber-50/20' : ''
              }`}
            >
              {/* Upvote Column */}
              <button
                type="button"
                onClick={(e) => void handleUpvote(th.id, e)}
                className={`flex h-20 w-12 shrink-0 flex-col items-center justify-center rounded-xl border transition cursor-pointer ${
                  th.userVoted
                    ? 'border-amber-400 bg-amber-100/70 text-amber-900'
                    : 'border-stone-200 bg-stone-50 text-stone-600 hover:bg-stone-100 hover:border-amber-300'
                }`}
              >
                <ChevronUp className="h-5 w-5" />
                <span className="text-xs font-black tabular-nums">{th.upvotes}</span>
                <span className="text-[9px] text-stone-400">{t('صوت', 'votes')}</span>
              </button>

              {/* Main Content */}
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  {th.pinned && (
                    <span className="flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                      📌 {t('مثبّت من الخبراء', 'Pinned')}
                    </span>
                  )}
                  <span className="rounded-md bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-stone-700">
                    {lang === 'ar' ? th.categoryName.ar : th.categoryName.en}
                  </span>
                  {th.solved && (
                    <span className="flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                      <CheckCircle2 className="h-3 w-3" />
                      {t('إجابة معتمدة', 'Solved')}
                    </span>
                  )}
                  <span className="ms-auto text-[11px] text-stone-400">{timeAgo(th.createdAt, lang)}</span>
                </div>

                <h3 className="text-base font-bold text-stone-900 group-hover:text-amber-800">
                  {th.title}
                </h3>
                <p className="line-clamp-2 text-xs leading-relaxed text-stone-600">
                  {th.content}
                </p>

                {/* Tags and Footer info */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-stone-100">
                  <div className="flex flex-wrap gap-1.5">
                    {th.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] text-stone-600"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center gap-3 text-xs text-stone-500">
                    <span className="flex items-center gap-1.5">
                      <Avatar user={th.author} size={22} />
                      <span className="font-semibold text-stone-800">
                        {th.author.name.split(' ')[0]}
                      </span>
                    </span>
                    <span className="flex items-center gap-1 font-bold text-amber-800 tabular-nums">
                      <MessageSquare className="h-3.5 w-3.5" />
                      {th.repliesCount} {t('ردود', 'replies')}
                    </span>
                  </div>
                </div>
              </div>
            </Card>
          ))
        )}
      </div>

      {/* Thread Details Modal */}
      {activeThread && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/80 p-3 sm:p-4 backdrop-blur-sm">
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-stone-200 bg-white shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-stone-100 bg-stone-50 px-5 py-4">
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">
                  {lang === 'ar'
                    ? activeThread.categoryName.ar
                    : activeThread.categoryName.en}
                </span>
                <span className="text-xs text-stone-400">{timeAgo(activeThread.createdAt, lang)}</span>
              </div>
              <div className="flex items-center gap-1.5">
                {activeThread.mine && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteThread(activeThread)}
                    title={t('حذف الموضوع', 'Delete discussion')}
                    className="rounded-full p-1.5 text-rose-500 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="h-4.5 w-4.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveThread(null)}
                  className="rounded-full p-1.5 text-stone-400 hover:bg-stone-200 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Scrollable Thread Content */}
            <div className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
              {/* Question / Post */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveThread(null);
                        go(`u/${activeThread.author.handle}`);
                      }}
                      className="flex items-center gap-3 text-start cursor-pointer group"
                    >
                      <Avatar user={activeThread.author} size={44} ring />
                      <div>
                        <h4 className="font-bold text-stone-900 group-hover:text-amber-800">
                          {activeThread.author.name}
                        </h4>
                        <p className="text-[11px] text-stone-500">
                          @{activeThread.author.handle} · {t('صانع عطور', 'Perfumer')}
                        </p>
                      </div>
                    </button>
                    {!activeThread.mine && onOpenMessenger && (
                      <button
                        type="button"
                        onClick={() => onOpenMessenger(activeThread.author.id)}
                        title={t('مراسلة الكاتب', 'Message author')}
                        className="rounded-xl border border-stone-200 p-1.5 text-stone-600 hover:bg-stone-100 cursor-pointer"
                      >
                        <MessageCircle className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleUpvote(activeThread.id)}
                    className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                      activeThread.userVoted
                        ? 'bg-amber-100 text-amber-900 border border-amber-300'
                        : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                    }`}
                  >
                    <ChevronUp className="h-4 w-4" />
                    <span className="tabular-nums">
                      {activeThread.upvotes} {t('صوت مفيد', 'Helpful')}
                    </span>
                  </button>
                </div>

                <h2 className="text-lg font-black text-stone-900 sm:text-xl">
                  {activeThread.title}
                </h2>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-stone-800">
                  {activeThread.content}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <div className="flex flex-wrap gap-2 text-xs text-amber-800 font-semibold">
                    {activeThread.tags.map((tag) => (
                      <span key={tag}>#{tag}</span>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={aiThreadBusy}
                    onClick={() => void runThreadAi(activeThread)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-950 hover:bg-amber-100 transition cursor-pointer disabled:opacity-50"
                  >
                    {aiThreadBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-amber-700" />}
                    <span>{t('تلخيص واستشارة شاهين', 'Sham AI Synthesis & Replies')}</span>
                  </button>
                </div>

                {aiThreadAssist && (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 space-y-2.5">
                    {aiThreadAssist.summary && (
                      <p className="text-xs leading-relaxed text-stone-800 font-medium">
                        {aiThreadAssist.summary}
                      </p>
                    )}
                    {aiThreadAssist.suggestions.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <span className="text-[11px] font-bold text-amber-900">
                          {t('مسودات ردود ذكية بنقرة واحدة:', 'One-click expert reply drafts:')}
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {aiThreadAssist.suggestions.map((s, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => setReplyText(s)}
                              className="rounded-xl border border-amber-200 bg-white px-2.5 py-1.5 text-start text-xs text-stone-800 hover:bg-amber-100/60 transition cursor-pointer"
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Replies Section */}
              <div className="space-y-3 border-t border-stone-200 pt-5">
                <h3 className="flex items-center gap-2 font-black text-stone-900">
                  <MessageSquare className="h-4 w-4 text-amber-600" />
                  {t('إجابات ومشاركات صانعي العطور', 'Artisan Answers & Replies')} (
                  {activeThread.replies.length})
                </h3>

                {!activeThread.replies.length ? (
                  <p className="rounded-xl bg-stone-50 p-4 text-center text-xs text-stone-500">
                    {t(
                      'لا توجد إجابات بعد. كن أول من يشارك خبرته في هذا النقاش!',
                      'No replies yet. Be the first to share your expert perspective!'
                    )}
                  </p>
                ) : (
                  activeThread.replies.map((rep) => (
                    <div
                      key={rep.id}
                      className={`rounded-2xl border p-4 ${
                        rep.isAccepted
                          ? 'border-emerald-300 bg-emerald-50/30'
                          : 'border-stone-200 bg-white'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveThread(null);
                            go(`u/${rep.author.handle}`);
                          }}
                          className="flex items-center gap-2.5 text-start cursor-pointer"
                        >
                          <Avatar user={rep.author} size={34} />
                          <div>
                            <span className="block text-xs font-bold text-stone-900">
                              {rep.author.name}
                            </span>
                            <span className="text-[10px] text-stone-400">
                              {timeAgo(rep.createdAt, lang)}
                            </span>
                          </div>
                        </button>

                        <div className="flex items-center gap-2">
                          {rep.isAccepted && (
                            <span className="flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {t('إجابة مقبولة من السائل', 'Accepted Solution')}
                            </span>
                          )}
                          {activeThread.mine && (
                            <button
                              type="button"
                              onClick={() => void handleAcceptReply(rep.id)}
                              className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                                rep.isAccepted
                                  ? 'border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50'
                                  : 'border border-stone-200 bg-stone-50 text-stone-700 hover:bg-emerald-50 hover:text-emerald-800'
                              }`}
                            >
                              {rep.isAccepted
                                ? t('إلغاء الاعتماد', 'Unmark')
                                : t('اعتماد كأفضل حل', 'Accept Solution')}
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="mt-2.5 whitespace-pre-wrap text-xs leading-relaxed text-stone-800 sm:text-sm">
                        {rep.content}
                      </p>

                      <div className="mt-3 flex items-center gap-2 pt-2 border-t border-stone-100">
                        <button
                          type="button"
                          onClick={() => void handleReplyVote(rep.id)}
                          className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
                            rep.userVoted
                              ? 'bg-amber-100 text-amber-900'
                              : 'text-stone-500 hover:bg-stone-100 hover:text-amber-800'
                          }`}
                        >
                          <ThumbsUp className="h-3.5 w-3.5" />
                          <span className="tabular-nums">
                            {rep.upvotes} {t('مفيد', 'Helpful')}
                          </span>
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Reply Composer Box */}
            <div className="border-t border-stone-200 bg-stone-50 p-3 sm:p-4">
              {session && !session.me ? (
                <div className="flex items-center justify-between gap-3 rounded-xl bg-amber-50/80 px-3 py-2 text-xs">
                  <span className="font-semibold text-amber-950">
                    {t('سجّل دخولك لإضافة رد والمشاركة في النقاش.', 'Sign in to reply and participate.')}
                  </span>
                  <Btn small onClick={() => go('login')}>
                    {t('دخول', 'Sign in')}
                  </Btn>
                </div>
              ) : (
                <div className="flex gap-2">
                  <textarea
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    rows={2}
                    placeholder={t(
                      'اكتب إجابتك أو خبرتك لمساعدة صانع العطور…',
                      'Write your advice or answer to help fellow perfumers…'
                    )}
                    className="flex-1 resize-none rounded-xl border border-stone-200 bg-white p-2.5 text-xs text-stone-900 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200"
                  />
                  <button
                    type="button"
                    disabled={!replyText.trim() || busyReply}
                    onClick={() => void handleAddReply()}
                    className="flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-amber-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-amber-800 disabled:opacity-40 cursor-pointer"
                  >
                    {busyReply ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                    <span className="hidden sm:inline">{t('إرسال الرد', 'Reply')}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Thread Confirm Sheet */}
      {confirmDeleteThread && (
        <Sheet
          title={t('حذف النقاش من الصالون؟', 'Delete salon discussion?')}
          onClose={() => setConfirmDeleteThread(null)}
        >
          <div className="space-y-4">
            <p className="text-sm text-stone-600">
              {t('سيتم حذف هذا النقاش وجميع ردوده نهائياً.', 'This discussion and all of its replies will be permanently removed.')}
            </p>
            <div className="flex justify-end gap-2">
              <Btn variant="ghost" onClick={() => setConfirmDeleteThread(null)}>
                {t('إلغاء', 'Cancel')}
              </Btn>
              <Btn variant="danger" onClick={() => void handleDeleteThread(confirmDeleteThread)}>
                {t('حذف نهائياً', 'Delete')}
              </Btn>
            </div>
          </div>
        </Sheet>
      )}

      {/* Start Discussion Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-3xl border border-stone-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <h3 className="text-base font-black text-stone-900 sm:text-lg">
                {t('طرح سؤال أو موضوع نقاش في الصالون العطري', 'Start New Discussion in Salon')}
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-full p-1.5 text-stone-400 hover:bg-stone-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="mb-1 block font-bold text-stone-700">
                  {t('قسم النقاش', 'Category')}
                </label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="w-full rounded-xl border border-stone-200 bg-stone-50 p-2.5 text-xs text-stone-900 outline-none focus:border-amber-500 focus:bg-white"
                >
                  {CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.icon} {lang === 'ar' ? c.ar : c.en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block font-bold text-stone-700">
                  {t('عنوان السؤال أو النقاش بوضوح', 'Discussion Title')}
                </label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder={t(
                    'مثال: ما هو أفضل تركيز للعود مع الورد؟ أو تجربة في الفوحان…',
                    'e.g. Best ratio for Oud and Rose? Or sillage advice…'
                  )}
                  className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs text-stone-900 outline-none focus:border-amber-500 focus:bg-white"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="block font-bold text-stone-700">
                    {t('تفاصيل الموضوع أو السؤال والخبرة المطلوب الاستفسار عنها', 'Details & Context')}
                  </label>
                  <button
                    type="button"
                    disabled={aiComposeBusy}
                    onClick={() => void runAiTopicDraft()}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100 cursor-pointer disabled:opacity-50"
                  >
                    {aiComposeBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3 text-amber-700" />}
                    <span>{t('صياغة وتنسيق بالذكاء', 'AI Format')}</span>
                  </button>
                </div>
                <textarea
                  value={newContent}
                  onChange={(e) => setNewContent(e.target.value)}
                  rows={4}
                  placeholder={t(
                    'اشرح تجربتك، المشكلة التي تواجهها في المعمل، أو فكرة التركيبة التي تود مناقشتها مع زملائك…',
                    'Describe your formulation experiment, lab challenge, or topic you want to discuss…'
                  )}
                  className="w-full resize-none rounded-xl border border-stone-200 bg-stone-50 p-2.5 text-xs text-stone-900 outline-none focus:border-amber-500 focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1 block font-bold text-stone-700">
                  {t('كلمات دلالية / هاشتاجات (مفصولة بفواصل)', 'Tags (comma separated)')}
                </label>
                <input
                  type="text"
                  value={newTags}
                  onChange={(e) => setNewTags(e.target.value)}
                  placeholder={t('مثال: تعتيق, عود, برغموت, فوحان', 'e.g. Maceration, Oud, Bergamot, Sillage')}
                  className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs text-stone-900 outline-none focus:border-amber-500 focus:bg-white"
                />
              </div>

              <div className="flex gap-2 pt-3">
                <button
                  type="button"
                  disabled={!newTitle.trim() || !newContent.trim() || busyCreate}
                  onClick={() => void handleCreateDiscussion()}
                  className="flex-1 rounded-xl bg-amber-700 py-2.5 font-bold text-white transition hover:bg-amber-800 disabled:opacity-50 cursor-pointer"
                >
                  {busyCreate ? t('جاري النشر…', 'Publishing…') : t('نشر النقاش الآن في الصالون ✨', 'Publish Discussion ✨')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-xl border border-stone-200 px-4 py-2.5 font-semibold text-stone-600 hover:bg-stone-50 cursor-pointer"
                >
                  {t('إلغاء', 'Cancel')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
