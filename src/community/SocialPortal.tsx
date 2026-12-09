/**
 * «سوشيال شام»: Facebook-style community hub infused with Dar Sham's luxury fragrance house identity.
 * 3-column classic Facebook layout:
 * - Left: Navigation shortcuts, perfumer profile preview, lab tools shortcuts
 * - Center: Stories carousel, Composer with scent-feeling picker & formula attachment, filter tabs, rich posts with Facebook reaction bar & recipe cards
 * - Right: Online contacts with 1-click docked messenger, trending salon topics, friend suggestions, featured creation
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Check,
  FlaskConical,
  Globe2,
  ImagePlus,
  Lock,
  MessageCircle,
  MoreHorizontal,
  Search,
  Send,
  UserCheck,
  UserPlus,
  Users,
  X,
  Share2,
  Bookmark,
  Sparkles,
  Flame,
  Layers,
  Store,
  Radio,
  Maximize2,
  RefreshCw,
  Trash2,
  Camera,
  ZoomIn,
  Crop,
  RotateCw,
  FlipHorizontal,
  FlipVertical,
  Palette,
  ChevronDown,
  RotateCcw,
  Wand2,
  BarChart2,
  Languages,
  Hash,
  Compass,
  Plus,
  Loader2,
  Lightbulb,
  MapPin,
  Pin,
  Calendar,
  Film,
  Heart,
  CornerDownRight,
  Copy,
  Repeat2,
  Clock,
  Tag,
} from 'lucide-react';
import {
  cx,
  resizeImage,
  type AiComposeResult,
  type AiMatchmakingResult,
  type AiPostAnalysis,
  type AiReplyAssistResult,
  type Comment,
  type CommunityEvent,
  type DiscussionThread,
  type Notification,
  type Post,
  type PublicUser,
  type Recipe,
} from './api';
import { pulseNow, type SessionState } from './session';
import { Avatar, Btn, Card, Empty, Sheet, Spinner, errorText, inputClass, timeAgo, tx, useLoad, type Lang } from './ui';
import { StoriesBar } from './StoriesBar';
import { GeneralNewsPeriodic } from './GeneralNewsPeriodic';
import { ConcentrationInspector } from './ConcentrationInspector';
import { ImageCropperModal } from './ImageCropperModal';
import { CURATED_LOCATIONS, POST_BG_STYLES, resolveSceneSrc } from './scenes';

import labHarvestImg from '../assets/images/botanical_harvest_raw_1791968832488.jpg';
import labCompoundingImg from '../assets/images/perfume_lab_compounding_1791692420116.jpg';
import grasseRoseImg from '../assets/images/grasse_rose_harvest_1791696039244.jpg';
import luxuryFlaconImg from '../assets/images/hero_luxury_perfume_1791692409081.jpg';

export { ProfilePage } from './ProfilePage';

export const REACTIONS: { id: string; emoji: string; ar: string; en: string }[] = [
  { id: 'like', emoji: '👍', ar: 'أعجبني', en: 'Like' },
  { id: 'love', emoji: '❤️', ar: 'أحببته', en: 'Love' },
  { id: 'fire', emoji: '🔥', ar: 'فواح / نار', en: 'Fire' },
  { id: 'wow', emoji: '😮', ar: 'واو', en: 'Wow' },
  { id: 'haha', emoji: '😂', ar: 'هههه', en: 'Haha' },
  { id: 'sad', emoji: '😢', ar: 'حزين', en: 'Sad' },
];

export const SCENT_FEELINGS = [
  { id: 'fresh', icon: '🌿', ar: 'ينعش حواسه مع الحمضيات والبرغموت', en: 'feeling fresh with bergamot' },
  { id: 'oud', icon: '🪵', ar: 'يعيش أجواء الفخامة مع دهن العود المعتق', en: 'feeling regal with aged oud' },
  { id: 'rose', icon: '🌹', ar: 'يتأمل جمال الورد الدمشقي والياسمين', en: 'inspired by damask rose' },
  { id: 'warm', icon: '🔥', ar: 'يختبر تركيزاً شتوياً دافئاً بالعنبر والتوباكو', en: 'experimenting warm amber' },
  { id: 'lab', icon: '🧪', ar: 'في ورشة المعمل يوازن الهرم العطري', en: 'in lab balancing pyramid' },
  { id: 'question', icon: '💡', ar: 'يبحث عن مشورة في التعتيق والمثبتات', en: 'seeking maceration advice' },
];

type Go = (route: string) => void;
interface Props {
  lang: Lang;
  session: SessionState;
  go: Go;
  toast: (text: string) => void;
  onOpenMessenger?: (userId: string) => void;
}

/* ------------------------------------------------- Feed ------------------------------------------------- */

const OLFACTORY_CIRCLES: {
  id: 'all' | 'oud' | 'floral' | 'lab' | 'niche';
  ar: string;
  en: string;
  matcher?: RegExp;
}[] = [
  { id: 'all', ar: 'كل دوائر الصنعة', en: 'All Craft Circles' },
  { id: 'oud', ar: 'عود وبخور', en: 'Oud & Incense', matcher: /عود|كمبودي|هندي|بخور|معتق|oud|agarwood|incense/i },
  { id: 'floral', ar: 'ورد وتقطير نقي', en: 'Floral & Distillation', matcher: /ورد|ياسمين|زهر|غراس|تقطير|قطفة|rose|jasmine|distill/i },
  { id: 'lab', ar: 'معمل وتعتيق', en: 'Lab & Maceration', matcher: /تعتيق|تركيز|مثبت|كحول|هيديون|أمبروكسان|maceration|concentration|hedione|ifra/i },
  { id: 'niche', ar: 'نيش وتواقيع', en: 'Niche & Signatures', matcher: /نيش|توباكو|عنبر|فانيليا|جلود|صندل|مسك|niche|amber|tobacco|musk|signature/i },
];

function extractPollBlock(rawBody: string): { textBody: string; poll: { q: string; options: string[] } | null } {
  const match = rawBody.match(/\[poll\]([\s\S]*?)\[\/poll\]/);
  if (!match) return { textBody: rawBody, poll: null };
  try {
    const parsed = JSON.parse(match[1]) as { q?: string; options?: string[] };
    const options = Array.isArray(parsed.options)
      ? parsed.options.map((o) => String(o).trim()).filter(Boolean).slice(0, 4)
      : [];
    if (parsed.q && options.length >= 2) {
      return {
        textBody: rawBody.replace(match[0], '').trim(),
        poll: { q: String(parsed.q).trim(), options },
      };
    }
  } catch {
    // Ignore malformed poll JSON
  }
  return { textBody: rawBody, poll: null };
}

function smartPostScore(p: Post): number {
  const reactions = Object.values(p.reactions).reduce((s, n) => s + n, 0);
  const pollTotal = p.pollVotes ? Object.values(p.pollVotes).reduce((s, n) => s + n, 0) : 0;
  const ageHours = Math.max(1, (Date.now() - new Date(p.createdAt).getTime()) / 3_600_000);
  const craftBoost =
    (p.recipe ? 8 : 0) +
    (/\[poll\]/.test(p.body) ? 5 : 0) +
    (p.image ? 3 : 0) +
    (p.author.craftLevel === 'master_lab' ? 4 : 0) +
    (/[؟?]/.test(p.body) ? 3 : 0);
  return (craftBoost + reactions * 2 + p.comments * 3 + pollTotal * 2) / Math.pow(ageHours + 2, 0.45);
}

export function SocialFeed({ lang, session, go, toast, onOpenMessenger }: Props) {
  const t = tx(lang);
  const [scope, setScope] = useState<'all' | 'smart' | 'recipes' | 'concentrations' | 'polls' | 'friends' | 'media' | 'memories' | 'bookmarks' | 'trending' | 'general-news'>('all');
  const [circle, setCircle] = useState<'all' | 'oud' | 'floral' | 'lab' | 'niche'>('all');
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(true);
  const [error, setError] = useState('');

  const me = session.me;

  const load = async (before?: string) => {
    if (scope === 'general-news') return;
    if (scope === 'concentrations' && posts.length > 0 && !before) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const queryScope =
        scope === 'friends'
          ? 'friends'
          : scope === 'bookmarks'
          ? 'bookmarks'
          : scope === 'memories'
          ? 'memories'
          : scope === 'media'
          ? 'media'
          : 'all';
      const list = await cx<Post[]>(
        `/community/feed?scope=${queryScope}${before ? `&before=${encodeURIComponent(before)}` : ''}`
      );
      setPosts((prev) => (before ? [...prev, ...list] : list));
      setMore(list.length >= 20);
      setError('');
    } catch (e) {
      setError(errorText(e, lang));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [scope]);

  const visiblePosts = useMemo(() => {
    let list = [...posts];
    if (scope === 'recipes') {
      list = list.filter((p) => Boolean(p.recipe));
    } else if (scope === 'polls') {
      list = list.filter((p) => Boolean(extractPollBlock(p.body).poll));
    } else if (scope === 'bookmarks') {
      list = list.filter((p) => Boolean(p.bookmarked));
    } else if (scope === 'media') {
      list = list.filter((p) => Boolean(p.image));
    } else if (scope === 'trending') {
      list.sort(
        (a, b) =>
          Object.values(b.reactions).reduce((s, n) => s + n, 0) +
          b.comments +
          (b.shareCount || 0) -
          (Object.values(a.reactions).reduce((s, n) => s + n, 0) + a.comments + (a.shareCount || 0))
      );
    } else if (scope === 'smart') {
      list.sort((a, b) => smartPostScore(b) - smartPostScore(a));
    }

    const activeCircle = OLFACTORY_CIRCLES.find((c) => c.id === circle);
    if (activeCircle?.matcher) {
      list = list.filter((p) => {
        if (circle === 'lab' && p.recipe) return true;
        return activeCircle.matcher!.test(`${p.body} ${p.recipe?.title || ''}`);
      });
    }
    return list;
  }, [posts, scope, circle]);

  const replace = (p: Post) => setPosts((list) => list.map((x) => (x.id === p.id ? p : x)));
  const remove = (id: string) => setPosts((list) => list.filter((x) => x.id !== id));

  return (
    <div className="community-feed grid grid-cols-1 gap-5 xl:grid-cols-[260px_minmax(0,1fr)_320px] lg:grid-cols-[minmax(0,1fr)_320px]">
      {/* Left Column (Atelier Profile, Navigation & Olfactory Circles) */}
      <aside className="hidden xl:block space-y-4">
        {me && (
          <Card className="p-4 space-y-3">
            <button
              type="button"
              onClick={() => go(`u/${me.handle}`)}
              className="flex items-center gap-3 text-start w-full cursor-pointer group"
            >
              <Avatar user={me} size={44} ring />
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold text-sm text-stone-900 group-hover:text-amber-800">
                  {me.name}
                </p>
                <p className="truncate text-xs text-stone-500">@{me.handle}</p>
              </div>
            </button>
            <div className="pt-2.5 border-t border-stone-100 flex items-center justify-between text-xs text-stone-600 tabular-nums">
              <span>{t('أصدقاء', 'Friends')} <strong className="text-stone-900">{me.counts?.friends || 0}</strong></span>
              <span className="text-stone-300">·</span>
              <span>{t('تركيبات', 'Formulas')} <strong className="text-stone-900">{me.counts?.recipes || 0}</strong></span>
            </div>
          </Card>
        )}

        {/* Navigation Menu */}
        <Card className="p-2 space-y-1">
          <button
            type="button"
            onClick={() => setScope('smart')}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-bold transition cursor-pointer ${
              scope === 'smart'
                ? 'bg-stone-900 text-amber-300'
                : 'text-stone-800 bg-amber-50/70 hover:bg-amber-100/70'
            }`}
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-200/70 text-amber-950 shrink-0">
              <Sparkles className="h-4 w-4" />
            </span>
            <span className="flex-1 text-start">{t('الموجز الذكي لاهتماماتك', 'AI Smart Feed')}</span>
          </button>

          <button
            type="button"
            onClick={() => go('groups')}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-bold text-stone-800 hover:bg-stone-50 transition cursor-pointer"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-100 text-sky-800 shrink-0">
              <Users className="h-4 w-4" />
            </span>
            <span className="flex-1 text-start">{t('المجموعات العطرية', 'Groups')}</span>
          </button>

          <button
            type="button"
            onClick={() => go('events')}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-bold text-stone-800 hover:bg-stone-50 transition cursor-pointer"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-100 text-rose-700 shrink-0">
              <Calendar className="h-4 w-4" />
            </span>
            <span className="flex-1 text-start">{t('الفعاليات والورش', 'Events')}</span>
          </button>

          <button
            type="button"
            onClick={() => go('watch')}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-bold text-stone-800 hover:bg-stone-50 transition cursor-pointer"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-100 text-indigo-800 shrink-0">
              <Film className="h-4 w-4" />
            </span>
            <span className="flex-1 text-start">{t('فيديو وريلز المعمل (Watch)', 'Watch & Reels')}</span>
          </button>

          <button
            type="button"
            onClick={() => go('general-news')}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-bold text-stone-800 hover:bg-stone-50 transition cursor-pointer"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-100 text-rose-700 shrink-0">
              <Radio className="h-4 w-4" />
            </span>
            <div className="flex-1 text-start min-w-0">
              <p className="font-bold text-stone-900 truncate">{t('أخبار العامة الدورية', 'General News')}</p>
              <p className="text-[10px] text-stone-500 truncate">{t('النشرة العطرية الحية', 'Live industry bulletin')}</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => go('discussions')}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-stone-100 text-stone-700 shrink-0">
              <Users className="h-4 w-4" />
            </span>
            <span className="flex-1 text-start">{t('مجلس النقاش العام', 'Public Salon')}</span>
          </button>

          <button
            type="button"
            onClick={() => go('messenger')}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-100 text-amber-800 shrink-0">
              <MessageCircle className="h-4 w-4" />
            </span>
            <span className="flex-1 text-start">{t('ماسنجر شام', 'Messenger')}</span>
          </button>

          <button
            type="button"
            onClick={() => setScope('memories')}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-bold cursor-pointer transition ${
              scope === 'memories' ? 'bg-stone-900 text-amber-300' : 'text-stone-700 hover:bg-stone-50'
            }`}
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-stone-100 text-stone-700 shrink-0">
              <Clock className="h-4 w-4" />
            </span>
            <span className="flex-1 text-start">{t('ذكريات شام', 'Memories')}</span>
          </button>

          <button
            type="button"
            onClick={() => setScope('bookmarks')}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-bold cursor-pointer transition ${
              scope === 'bookmarks' ? 'bg-stone-900 text-amber-300' : 'text-stone-700 hover:bg-stone-50'
            }`}
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-stone-100 text-stone-700 shrink-0">
              <Bookmark className="h-4 w-4" />
            </span>
            <span className="flex-1 text-start">{t('المنشورات المحفوظة', 'Saved Bookmarks')}</span>
          </button>

          <button
            type="button"
            onClick={() => go('me/recipes')}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-stone-100 text-stone-700 shrink-0">
              <FlaskConical className="h-4 w-4" />
            </span>
            <span className="flex-1 text-start">{t('مكتبة التركيبات', 'Perfume Recipes')}</span>
          </button>

          <button
            type="button"
            onClick={() => go('stores')}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-stone-100 text-stone-700 shrink-0">
              <Store className="h-4 w-4" />
            </span>
            <span className="flex-1 text-start">{t('سوق ومتاجر شام', 'Marketplace')}</span>
          </button>
        </Card>

        {/* Interactive Olfactory Circles Filter */}
        <Card className="p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-stone-500">
              {t('دوائر الصنعة العطرية', 'Olfactory Circles')}
            </p>
            {circle !== 'all' && (
              <button
                type="button"
                onClick={() => setCircle('all')}
                className="text-[11px] font-bold text-amber-800 hover:underline cursor-pointer"
              >
                {t('عرض الكل', 'Reset')}
              </button>
            )}
          </div>
          <div className="space-y-1 text-xs">
            {OLFACTORY_CIRCLES.map((c) => {
              const active = circle === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCircle(c.id)}
                  className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-start cursor-pointer transition font-semibold ${
                    active
                      ? 'bg-amber-900 text-white'
                      : 'text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  <span>{lang === 'ar' ? c.ar : c.en}</span>
                  {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
        </Card>

        {/* Shortcuts to Lab Tools */}
        <Card className="p-3.5 space-y-2">
          <p className="text-[11px] font-bold text-stone-500">
            {t('اختصارات المعمل السريعة', 'Lab Quick Tools')}
          </p>
          <div className="space-y-1 text-xs">
            <button
              type="button"
              onClick={() => go('../concentration')}
              className="flex w-full items-center gap-2 rounded-lg p-2 text-stone-700 hover:bg-stone-50 text-start cursor-pointer font-semibold"
            >
              <FlaskConical className="h-4 w-4 text-amber-700 shrink-0" />
              <span>{t('حاسبة التراكيز والزيوت', 'Concentration Calculator')}</span>
            </button>
            <button
              type="button"
              onClick={() => go('../maceration_simulator')}
              className="flex w-full items-center gap-2 rounded-lg p-2 text-stone-700 hover:bg-stone-50 text-start cursor-pointer font-semibold"
            >
              <Sparkles className="h-4 w-4 text-emerald-700 shrink-0" />
              <span>{t('محاكي التعتيق والنضج', 'Maceration Simulator')}</span>
            </button>
            <button
              type="button"
              onClick={() => go('../pyramid')}
              className="flex w-full items-center gap-2 rounded-lg p-2 text-stone-700 hover:bg-stone-50 text-start cursor-pointer font-semibold"
            >
              <Layers className="h-4 w-4 text-sky-700 shrink-0" />
              <span>{t('الهرم العطري والنوتات', 'Olfactory Pyramid')}</span>
            </button>
          </div>
        </Card>
      </aside>

      {/* Center Column: Ticker, Stories, AI Composer, Smart Tabs, Posts */}
      <div className="space-y-4 min-w-0">
        <GeneralNewsPeriodic lang={lang} go={go} toast={toast} compactTickerOnly />

        <StoriesBar
          lang={lang}
          currentUser={me || undefined}
          onOpenMessenger={onOpenMessenger}
          toast={toast}
        />

        <Composer
          lang={lang}
          session={session}
          onPosted={(p) => setPosts((list) => [p, ...list])}
          toast={toast}
          go={go}
        />

        {/* Feed Filter & AI Sort Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {[
            { id: 'all', label: t('كل المجتمع', 'Everyone') },
            { id: 'smart', label: t('الذكية لك ✨', 'For You ✨') },
            { id: 'recipes', label: t('تركيبات المعمل', 'Formulas') },
            { id: 'concentrations', label: t('التراكيز الكيميائية', 'Concentrations') },
            { id: 'polls', label: t('استطلاعات الرأي', 'Polls') },
            { id: 'friends', label: t('الأصدقاء', 'Friends') },
            { id: 'media', label: t('الصور', 'Photos') },
            { id: 'memories', label: t('الذكريات', 'Memories') },
            { id: 'bookmarks', label: t('المحفوظات', 'Saved') },
            { id: 'trending', label: t('الأكثر تفاعلاً', 'Trending') },
            { id: 'general-news', label: t('أخبار العامة', 'General News') },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setScope(tab.id as typeof scope)}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                scope === tab.id
                  ? 'bg-stone-900 text-amber-300 shadow-xs'
                  : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-50 hover:text-stone-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Active Circle Indicator on mobile/desktop */}
        {circle !== 'all' && scope !== 'general-news' && scope !== 'concentrations' && (
          <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2 text-xs">
            <span className="font-bold text-amber-950">
              {t('تصفية حسب الدائرة:', 'Filtered by circle:')}{' '}
              {lang === 'ar'
                ? OLFACTORY_CIRCLES.find((c) => c.id === circle)?.ar
                : OLFACTORY_CIRCLES.find((c) => c.id === circle)?.en}
            </span>
            <button
              type="button"
              onClick={() => setCircle('all')}
              className="font-bold text-amber-900 hover:underline cursor-pointer"
            >
              {t('إلغاء التصفية', 'Clear')}
            </button>
          </div>
        )}

        {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}

        {/* Posts Stream, Chemical Concentration Inspector, or General News View */}
        {scope === 'general-news' ? (
          <GeneralNewsPeriodic lang={lang} go={go} toast={toast} />
        ) : scope === 'concentrations' ? (
          <ConcentrationInspector
            lang={lang}
            posts={posts}
            onOpenLabCalculator={() => go('../concentration')}
          />
        ) : (
          <div className="space-y-4">
            {visiblePosts.map((p) => (
              <PostCard
                key={p.id}
                post={p}
                lang={lang}
                go={go}
                onChange={replace}
                onRemove={remove}
                onCreated={(np) => setPosts((list) => [np, ...list])}
                toast={toast}
                onOpenMessenger={onOpenMessenger}
              />
            ))}
          </div>
        )}

        {loading && scope !== 'general-news' && scope !== 'concentrations' && <Spinner />}

        {!loading && scope !== 'general-news' && scope !== 'concentrations' && !visiblePosts.length && !error && (
          <Card>
            <Empty
              icon={<Users className="h-10 w-10 text-stone-300" />}
              title={
                scope === 'bookmarks'
                  ? t('لم تحفظ أي منشورات بعد', 'No saved posts yet')
                  : t('لا توجد منشورات مطابقة حالياً', 'No matching posts right now')
              }
              body={
                scope === 'bookmarks'
                  ? t('اضغط على زر الحفظ في أي منشور لتكوين مرجعك العطري الخاص.', 'Bookmark posts to build your perfumery reference.')
                  : t('شارك أول تجربة عطرية أو اطرح سؤالاً أو استطلاعاً لزملائك.', 'Share your first scent formulation, question, or poll.')
              }
            />
          </Card>
        )}

        {!loading && more && posts.length > 0 && scope !== 'general-news' && scope !== 'concentrations' && (
          <Btn
            variant="soft"
            className="w-full py-3 font-bold"
            onClick={() => void load(posts[posts.length - 1].createdAt)}
          >
            {t('عرض المزيد من المنشورات', 'Load more posts')}
          </Btn>
        )}
      </div>

      {/* Right Column: Online Contacts, AI Matchmaking, Friend Requests, Trending Salon */}
      <aside className="space-y-4">
        <PeoplePanel
          lang={lang}
          go={go}
          toast={toast}
          onOpenMessenger={onOpenMessenger}
        />
      </aside>
    </div>
  );
}

/* ------------------------------------------------- Composer ------------------------------------------------- */

const CURATED_LAB_PHOTOS = [
  { id: 'compounding', src: labCompoundingImg, titleAr: 'معمل خلط وتركيب العطور', titleEn: 'Perfume Compounding Lab' },
  { id: 'harvest', src: labHarvestImg, titleAr: 'حصاد المواد الخام والمستخلصات', titleEn: 'Botanical Harvest & Extracts' },
  { id: 'rose', src: grasseRoseImg, titleAr: 'موسم قطاف ورد غراس الطبيعي', titleEn: 'Grasse Rose Harvest' },
  { id: 'flacon', src: luxuryFlaconImg, titleAr: 'زجاجة عطر فاخرة بإضاءة سينمائية', titleEn: 'Luxury Crystal Flacon' },
];

export type CssFilterType = 'none' | 'grayscale' | 'warm' | 'bright';

export const CSS_FILTER_MAP: Record<CssFilterType, string> = {
  none: 'none',
  grayscale: 'grayscale(100%) contrast(108%)',
  warm: 'sepia(45%) saturate(140%) brightness(105%)',
  bright: 'brightness(120%) contrast(108%) saturate(110%)',
};

export function Composer({
  lang,
  session,
  onPosted,
  toast,
  go,
  groupId,
  groupName,
}: {
  lang: Lang;
  session: SessionState;
  onPosted: (p: Post) => void;
  toast: (s: string) => void;
  go: Go;
  groupId?: string;
  groupName?: string;
}) {
  const t = tx(lang);
  const me = session.me;
  const [body, setBody] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [imageMeta, setImageMeta] = useState<{ name: string; size: string } | null>(null);
  const [activeCssFilter, setActiveCssFilter] = useState<CssFilterType>('none');
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [showZoomModal, setShowZoomModal] = useState(false);
  const [showCropperModal, setShowCropperModal] = useState(false);
  const [showSampleGallery, setShowSampleGallery] = useState(false);
  const [visibility, setVisibility] = useState<'public' | 'friends'>('public');
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [pickRecipe, setPickRecipe] = useState(false);
  const [feeling, setFeeling] = useState<string | null>(null);
  const [showFeelings, setShowFeelings] = useState(false);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  // Facebook Composer Extras: Check-in Location, Tag Friends, Colored Status Theme
  const [location, setLocation] = useState('');
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [bgStyle, setBgStyle] = useState<(typeof POST_BG_STYLES)[number]['id']>('');
  const [showBgPicker, setShowBgPicker] = useState(false);
  const [taggedFriends, setTaggedFriends] = useState<PublicUser[]>([]);
  const [showTagPicker, setShowTagPicker] = useState(false);
  const [friendCandidates, setFriendCandidates] = useState<PublicUser[]>([]);

  // AI Studio & Poll Builder state
  const [aiTone, setAiTone] = useState<'luxury' | 'scientific' | 'warm'>('luxury');
  const [aiBusyMode, setAiBusyMode] = useState<string | null>(null);
  const [suggestedCircle, setSuggestedCircle] = useState<string>('');
  const [showPollBuilder, setShowPollBuilder] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);

  useEffect(() => {
    if (!showTagPicker || !me || friendCandidates.length > 0) return;
    cx<{ friends: PublicUser[] }>('/community/friends')
      .then((res) => setFriendCandidates(res.friends || []))
      .catch(() => {});
  }, [showTagPicker, me, friendCandidates.length]);

  useEffect(() => {
    const applyPrefill = () => {
      try {
        const raw = localStorage.getItem('sham_composer_prefill');
        if (!raw) return;
        const parsed = JSON.parse(raw) as { content?: string };
        if (parsed?.content) {
          setBody(parsed.content);
        }
        localStorage.removeItem('sham_composer_prefill');
      } catch {
        // Ignore storage errors
      }
    };
    applyPrefill();
    window.addEventListener('sham-composer-prefill', applyPrefill);
    return () => window.removeEventListener('sham-composer-prefill', applyPrefill);
  }, []);

  const runAiCompose = async (mode: 'polish' | 'draft' | 'hashtags' | 'translate' | 'poll_ideas') => {
    setAiBusyMode(mode);
    try {
      const res = await cx<AiComposeResult>('/community/ai/compose', {
        body: {
          mode,
          text: body,
          topic: body.trim() || undefined,
          tone: aiTone,
          lang,
        },
      });
      if (mode === 'poll_ideas' && res.pollSuggestion) {
        setShowPollBuilder(true);
        setPollQuestion(res.pollSuggestion.question);
        setPollOptions(res.pollSuggestion.options.slice(0, 4));
        toast(t('اقترح شاهين استطلاعاً عطريةً جاهزاً للنقاش ✨', 'Sham crafted a perfumery poll ✨'));
      } else if (res.result) {
        setBody(res.result);
        toast(
          mode === 'translate'
            ? t('تمت ترجمة المسودة بالذكاء العطري', 'Draft translated')
            : mode === 'hashtags'
            ? t('تمت إضافة الوسوم العطرية المناسبة', 'Curated hashtags appended')
            : t('تمت الصياغة والتحسين عبر ذكاء شام ✨', 'Polished with Sham Intelligence ✨')
        );
      }
      if (res.suggestedCircle) setSuggestedCircle(res.suggestedCircle);
    } catch (e) {
      toast(errorText(e, lang));
    } finally {
      setAiBusyMode(null);
    }
  };

  if (!me) {
    return (
      <Card className="p-4 text-center space-y-2">
        <p className="text-sm font-bold text-stone-800">
          {t('انضم إلى مجتمع دار شام للعطور', 'Join Dar Sham Perfumers Community')}
        </p>
        <p className="text-xs text-stone-500">
          {t('سجّل دخولك لمشاركة التركيبات والتفاعل مع صانعي العطور والماسنجر', 'Sign in to post recipes, interact and chat')}
        </p>
        <Btn small onClick={() => go('login')}>
          {t('تسجيل الدخول / إنشاء حساب', 'Sign in / Register')}
        </Btn>
      </Card>
    );
  }

  const handleImageFile = async (f: File) => {
    if (!f.type.startsWith('image/')) {
      toast(t('الملف المختار ليس صورة صالحة (يرجى اختيار JPG أو PNG)', 'Selected file is not an image (JPG/PNG)'));
      return;
    }
    try {
      const resized = await resizeImage(f);
      setImage(resized);
      const sizeKb = Math.round(f.size / 1024);
      const sizeStr = sizeKb > 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`;
      setImageMeta({ name: f.name, size: sizeStr });
      setActiveCssFilter('none');
      setFlipH(false);
      setFlipV(false);
      setRotation(0);
      setShowSampleGallery(false);
      toast(t('تم تجهيز الصورة ومعاينتها قبل النشر بنجاح 📷', 'Image ready with preview before posting 📷'));
    } catch {
      toast(t('تعذر معالجة الصورة، يرجى تجربة صورة أخرى', 'Failed to process image'));
    }
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const f = items[i].getAsFile();
        if (f) {
          e.preventDefault();
          await handleImageFile(f);
          break;
        }
      }
    }
  };

  const handleSelectSamplePhoto = async (sampleSrc: string, sampleTitle: string) => {
    setImage(sampleSrc);
    setImageMeta({ name: sampleTitle, size: t('صورة منتقاة من معمل شام', 'Curated Lab Photo') });
    setActiveCssFilter('none');
    setFlipH(false);
    setFlipV(false);
    setRotation(0);
    setShowSampleGallery(false);
    toast(t('تم إرفاق صورة المعمل بنجاح وتجهيز المعاينة 🌿', 'Lab photo attached with preview! 🌿'));
  };

  const handleQuickRotate = () => {
    setRotation((r) => (r + 90) % 360);
  };

  const handleQuickFlipH = () => {
    setFlipH((f) => !f);
  };

  const handleQuickFlipV = () => {
    setFlipV((f) => !f);
  };

  const handleResetEdits = () => {
    setActiveCssFilter('none');
    setFlipH(false);
    setFlipV(false);
    setRotation(0);
    toast(t('تمت إعادة ضبط التعديلات على الصورة', 'Edits reset to original'));
  };

  const handleOpenCropper = async () => {
    if (activeCssFilter !== 'none' || flipH || flipV || rotation !== 0) {
      if (image) {
        const baked = await bakeImageEdits(image);
        setImage(baked);
        setActiveCssFilter('none');
        setFlipH(false);
        setFlipV(false);
        setRotation(0);
      }
    }
    setShowCropperModal(true);
  };

  const bakeImageEdits = async (sourceUrl: string): Promise<string> => {
    if (activeCssFilter === 'none' && !flipH && !flipV && rotation === 0) {
      return sourceUrl;
    }
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const isRotated90 = rotation % 180 !== 0;
        const naturalW = img.naturalWidth || img.width;
        const naturalH = img.naturalHeight || img.height;
        const canvas = document.createElement('canvas');
        canvas.width = isRotated90 ? naturalH : naturalW;
        canvas.height = isRotated90 ? naturalW : naturalH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(sourceUrl);
          return;
        }

        const filterCss = CSS_FILTER_MAP[activeCssFilter];
        if (filterCss && filterCss !== 'none') {
          try {
            ctx.filter = filterCss;
          } catch {}
        }
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((rotation * Math.PI) / 180);
        ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
        ctx.drawImage(img, -naturalW / 2, -naturalH / 2);
        resolve(canvas.toDataURL('image/jpeg', 0.9));
      };
      img.onerror = () => resolve(sourceUrl);
      img.src = sourceUrl;
    });
  };

  const cleanPollOptions = pollOptions.map((o) => o.trim()).filter(Boolean).slice(0, 4);
  const hasValidPoll = showPollBuilder && Boolean(pollQuestion.trim()) && cleanPollOptions.length >= 2;

  const submit = async () => {
    setBusy(true);
    try {
      let fullBody = feeling ? `[شعور: ${feeling}]\n\n${body}` : body;
      if (hasValidPoll) {
        const pollPayload = JSON.stringify({ q: pollQuestion.trim(), options: cleanPollOptions });
        fullBody = `${fullBody.trim()}\n[poll]${pollPayload}[/poll]`.trim();
      }
      const finalImage = image ? await bakeImageEdits(image) : null;
      const post = await cx<Post>('/community/posts', {
        body: {
          body: fullBody,
          image: finalImage,
          visibility,
          recipeId: recipe?.id,
          groupId: groupId || undefined,
          location: location.trim() || undefined,
          bgStyle: !finalImage && !recipe && !hasValidPoll ? bgStyle : '',
          taggedUsers: taggedFriends.map((u) => u.id),
        },
      });
      onPosted(post);
      setBody('');
      setImage(null);
      setImageMeta(null);
      setActiveCssFilter('none');
      setFlipH(false);
      setFlipV(false);
      setRotation(0);
      setRecipe(null);
      setFeeling(null);
      setLocation('');
      setBgStyle('');
      setTaggedFriends([]);
      setShowLocationPicker(false);
      setShowBgPicker(false);
      setShowTagPicker(false);
      setShowPollBuilder(false);
      setPollQuestion('');
      setPollOptions(['', '']);
      setSuggestedCircle('');
      setShowZoomModal(false);
      toast(t('تم نشر المنشور في مجتمع شام 🎉', 'Post published! 🎉'));
    } catch (e) {
      toast(errorText(e, lang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card
      className={`relative p-4 shadow-sm border-stone-200 transition-all ${
        isDraggingOver ? 'ring-2 ring-amber-500 bg-amber-50/40' : ''
      }`}
      onDragOver={(e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsDraggingOver(true);
      }}
      onDragLeave={(e: React.DragEvent<HTMLDivElement>) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsDraggingOver(false);
        }
      }}
      onDrop={async (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsDraggingOver(false);
        const f = e.dataTransfer.files?.[0];
        if (f) await handleImageFile(f);
      }}
    >
      {/* Drag & Drop Indicator Overlay */}
      {isDraggingOver && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-amber-500 bg-amber-50/95 backdrop-blur-xs p-6 text-center pointer-events-none">
          <ImagePlus className="h-10 w-10 text-amber-600 animate-bounce mb-2" />
          <p className="text-sm font-black text-amber-900">
            {t('أفلت الصورة هنا لمعاينتها وإرفاقها بالمنشور', 'Drop image here to attach and preview')}
          </p>
          <p className="text-xs text-amber-700 mt-1">
            {t('يدعم JPG و PNG وصور العطور والمعمل', 'Supports JPG, PNG, and perfume lab photos')}
          </p>
        </div>
      )}

      <div className="flex gap-3 items-start">
        <Avatar user={me} size={44} ring />
        <div className="flex-1 min-w-0">
          {groupName && (
            <p className="mb-1.5 text-[11px] font-bold text-amber-800">
              {t('النشر داخل مجموعة:', 'Posting in group:')} {groupName}
            </p>
          )}
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onPaste={handlePaste}
            rows={body ? 3 : 2}
            maxLength={5000}
            placeholder={t(
              `بم تفكّر اليوم يا ${me.name.split(' ')[0]}؟ شارك سر تركيبة، تجربة تعتيق، أو صورة معملك…`,
              `What's on your mind, ${me.name.split(' ')[0]}? Share a formula, maceration tip or lab photo…`
            )}
            className={`w-full resize-none rounded-2xl px-4 py-3 text-sm outline-none transition ${
              bgStyle && !image && !recipe
                ? `${POST_BG_STYLES.find((b) => b.id === bgStyle)?.cardClass || ''} min-h-[110px] text-center font-bold placeholder:text-white/75 focus:ring-2 focus:ring-amber-300`
                : 'bg-stone-50 text-stone-900 focus:bg-white focus:ring-2 focus:ring-amber-200'
            }`}
          />

          {(feeling || location || taggedFriends.length > 0) && (
            <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-3 py-1.5 text-xs text-amber-950 font-semibold">
              {feeling && (
                <span className="inline-flex items-center gap-1">
                  {feeling}
                  <button type="button" onClick={() => setFeeling(null)} className="text-stone-400 hover:text-stone-700 cursor-pointer">
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}
              {location && (
                <span className="inline-flex items-center gap-1 text-rose-800">
                  <MapPin className="h-3 w-3" />
                  {location}
                  <button type="button" onClick={() => setLocation('')} className="text-stone-400 hover:text-stone-700 cursor-pointer">
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}
              {taggedFriends.length > 0 && (
                <span className="inline-flex items-center gap-1 text-sky-900">
                  <Tag className="h-3 w-3" />
                  {t('مع', 'with')} {taggedFriends.map((f) => f.name.split(' ')[0]).join('، ')}
                  <button type="button" onClick={() => setTaggedFriends([])} className="text-stone-400 hover:text-stone-700 cursor-pointer">
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Attached Image Preview Card with Editing Toolbar before Publishing */}
      {image && (
        <div className="relative mt-3 rounded-2xl overflow-hidden border border-amber-500/30 bg-stone-900 shadow-xs">
          {/* Top Bar with Preview Notice & Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-gradient-to-r from-stone-900 via-stone-800 to-amber-950 text-white border-b border-stone-800">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
              <Camera className="h-4 w-4 text-emerald-400" />
              <span>{t('معاينة الصورة المرفقة قبل النشر', 'Attached Image Preview Before Publishing')}</span>
              <span className="rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 px-2 py-0.5 text-[10px]">
                {t('جاهزة للنشر', 'Ready')}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleOpenCropper()}
                title={t('قص وتعديل أبعاد الصورة', 'Crop & adjust dimensions')}
                className="inline-flex items-center gap-1 rounded-lg bg-amber-500/25 hover:bg-amber-500/40 text-amber-300 border border-amber-400/40 px-2.5 py-1 text-[11px] font-bold transition cursor-pointer shadow-xs"
              >
                <Crop className="h-3.5 w-3.5 text-amber-400" />
                <span>{t('قص وتعديل', 'Crop')}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowZoomModal(true)}
                title={t('تكبير لمعاينة كاملة', 'Full size preview')}
                className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-2 py-1 text-[11px] font-semibold text-white transition cursor-pointer"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t('تكبير', 'Zoom')}</span>
              </button>
              <button
                type="button"
                onClick={() => file.current?.click()}
                title={t('تغيير الصورة', 'Change image')}
                className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-2 py-1 text-[11px] font-semibold text-white transition cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t('تغيير', 'Replace')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setImage(null);
                  setImageMeta(null);
                  setActiveCssFilter('none');
                  setFlipH(false);
                  setFlipV(false);
                  setRotation(0);
                }}
                title={t('إزالة الصورة', 'Remove image')}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600/80 hover:bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white transition cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t('إزالة', 'Remove')}</span>
              </button>
            </div>
          </div>

          {/* Editing Toolbar directly above the image: CSS Filters Dropdown, Flip H/V & Rotate */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-stone-900/95 border-b border-stone-800 text-xs">
            {/* Dropdown Menu for CSS Filters (طبيعي، رمادي، دافئ، ساطع) */}
            <div className="flex items-center gap-2">
              <label htmlFor="composer-css-filter-select" className="flex items-center gap-1 text-[11px] text-amber-300 font-bold shrink-0">
                <Palette className="h-3.5 w-3.5 text-amber-400" />
                <span>{t('فلتر الصورة:', 'CSS Filter:')}</span>
              </label>
              <div className="relative">
                <select
                  id="composer-css-filter-select"
                  value={activeCssFilter}
                  onChange={(e) => setActiveCssFilter(e.target.value as CssFilterType)}
                  className="appearance-none rounded-lg bg-stone-800 hover:bg-stone-750 text-white text-xs font-semibold ps-2.5 pe-7 py-1 border border-stone-700 outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400 transition cursor-pointer"
                >
                  <option value="none">{t('طبيعي (بدون فلتر)', 'Normal (None)')}</option>
                  <option value="grayscale">{t('رمادي (أبيض وأسود)', 'Grayscale (B&W)')}</option>
                  <option value="warm">{t('دافئ (عنبري)', 'Warm (Amber)')}</option>
                  <option value="bright">{t('ساطع (إشراقة)', 'Bright (Vibrant)')}</option>
                </select>
                <ChevronDown className="pointer-events-none absolute end-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-stone-400" />
              </div>

              {activeCssFilter !== 'none' && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30 font-medium hidden sm:inline-block">
                  {activeCssFilter === 'grayscale'
                    ? t('فلتر رمادي مفعّل', 'Grayscale Active')
                    : activeCssFilter === 'warm'
                    ? t('فلتر دافئ مفعّل', 'Warm Active')
                    : t('فلتر ساطع مفعّل', 'Bright Active')}
                </span>
              )}
            </div>

            {/* Quick Orientation & Flip Buttons: Flip H, Flip V, 90° Rotate */}
            <div className="flex items-center gap-1.5 shrink-0">
              {/* Flip Horizontal */}
              <button
                type="button"
                onClick={handleQuickFlipH}
                title={t('قلب الصورة أفقياً (مرآة)', 'Flip horizontal (mirror)')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold border transition cursor-pointer ${
                  flipH
                    ? 'bg-amber-500/25 border-amber-400/60 text-amber-300 shadow-xs'
                    : 'bg-stone-800 hover:bg-stone-700 border-stone-700 text-stone-200'
                }`}
              >
                <FlipHorizontal className={`h-3.5 w-3.5 ${flipH ? 'text-amber-400' : 'text-stone-300'}`} />
                <span>{t('قلب أفقي', 'Flip H')}</span>
              </button>

              {/* Flip Vertical */}
              <button
                type="button"
                onClick={handleQuickFlipV}
                title={t('قلب الصورة عمودياً (رأس على عقب)', 'Flip vertical')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold border transition cursor-pointer ${
                  flipV
                    ? 'bg-amber-500/25 border-amber-400/60 text-amber-300 shadow-xs'
                    : 'bg-stone-800 hover:bg-stone-700 border-stone-700 text-stone-200'
                }`}
              >
                <FlipVertical className={`h-3.5 w-3.5 ${flipV ? 'text-amber-400' : 'text-stone-300'}`} />
                <span>{t('قلب رأسي', 'Flip V')}</span>
              </button>

              {/* Rotate 90° */}
              <button
                type="button"
                onClick={handleQuickRotate}
                title={t('تدوير الصورة 90 درجة مع عقارب الساعة', 'Rotate 90° clockwise')}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold border transition cursor-pointer ${
                  rotation !== 0
                    ? 'bg-amber-500/25 border-amber-400/60 text-amber-300 shadow-xs'
                    : 'bg-stone-800 hover:bg-stone-700 border-stone-700 text-stone-200'
                }`}
              >
                <RotateCw className={`h-3.5 w-3.5 ${rotation !== 0 ? 'text-amber-400' : 'text-stone-300'}`} />
                <span>{rotation !== 0 ? `${rotation}°` : t('تدوير 90°', 'Rotate')}</span>
              </button>

              {/* Reset Edits if modified */}
              {(activeCssFilter !== 'none' || flipH || flipV || rotation !== 0) && (
                <button
                  type="button"
                  onClick={handleResetEdits}
                  title={t('إعادة ضبط الفلاتر والتدوير والقلب', 'Reset all edits')}
                  className="inline-flex items-center gap-1 rounded-lg bg-stone-800 hover:bg-stone-700 border border-stone-700 px-2 py-1 text-xs text-stone-300 hover:text-white transition cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span className="hidden md:inline">{t('إعادة ضبط', 'Reset')}</span>
                </button>
              )}
            </div>
          </div>

          {/* Interactive Image Display with Live CSS Filter and Transforms */}
          <div
            className="relative group cursor-pointer overflow-hidden bg-stone-950 flex items-center justify-center min-h-56 max-h-88"
            onClick={() => setShowZoomModal(true)}
          >
            <img
              src={image}
              alt="Attached preview"
              style={{
                filter: CSS_FILTER_MAP[activeCssFilter] || 'none',
                transform: `rotate(${rotation}deg) scaleX(${flipH ? -1 : 1}) scaleY(${flipV ? -1 : 1})`,
              }}
              className="max-h-88 w-full object-contain transition duration-200 group-hover:opacity-95"
            />
            <div className="absolute inset-0 bg-stone-950/30 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
              <span className="bg-stone-900/90 text-white text-xs font-bold px-3 py-1.5 rounded-full shadow-lg backdrop-blur-xs flex items-center gap-1.5 border border-stone-700">
                <ZoomIn className="h-4 w-4 text-amber-400" />
                {t('انقر للمعاينة بالحجم الكامل قبل النشر', 'Click to view full preview')}
              </span>
            </div>
          </div>

          {/* Metadata Footer */}
          {imageMeta && (
            <div className="px-3 py-1.5 bg-stone-950 border-t border-stone-800/80 flex items-center justify-between text-[11px] text-stone-400">
              <span className="truncate max-w-[220px] sm:max-w-xs font-medium">📷 {imageMeta.name}</span>
              <div className="flex items-center gap-2">
                {activeCssFilter !== 'none' && (
                  <span className="text-[10px] text-amber-400 font-mono">
                    🎨 {activeCssFilter === 'grayscale' ? t('رمادي', 'Grayscale') : activeCssFilter === 'warm' ? t('دافئ', 'Warm') : t('ساطع', 'Bright')}
                  </span>
                )}
                {(flipH || flipV) && (
                  <span className="text-[10px] text-amber-400 font-mono">
                    ⇄ {flipH && flipV ? t('قلب H+V', 'H+V') : flipH ? t('قلب H', 'H') : t('قلب V', 'V')}
                  </span>
                )}
                {rotation !== 0 && (
                  <span className="text-[10px] text-amber-400 font-mono">
                    ⟳ {rotation}°
                  </span>
                )}
                <span className="text-stone-400 font-mono text-[10px] bg-stone-800 px-1.5 py-0.5 rounded border border-stone-700">
                  {imageMeta.size}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {recipe && (
        <div className="mt-3 flex items-center justify-between rounded-2xl bg-gradient-to-r from-amber-50 to-amber-100/50 p-3 text-sm border border-amber-200">
          <span className="flex items-center gap-2 font-bold text-amber-900">
            <FlaskConical className="h-4 w-4 text-amber-700" />
            {recipe.title}
          </span>
          <button
            type="button"
            onClick={() => setRecipe(null)}
            className="text-stone-400 hover:text-stone-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Interactive Poll Builder Drawer */}
      {showPollBuilder && (
        <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50/40 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-bold text-amber-950">
              <BarChart2 className="h-4 w-4 text-amber-700" />
              {t('استطلاع رأي تفاعلي لصانعي العطور', 'Interactive Perfumers Poll')}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={Boolean(aiBusyMode)}
                onClick={() => void runAiCompose('poll_ideas')}
                className="inline-flex items-center gap-1 rounded-lg bg-stone-900 px-2.5 py-1 text-[11px] font-bold text-amber-300 hover:bg-stone-800 cursor-pointer disabled:opacity-50"
              >
                {aiBusyMode === 'poll_ideas' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                {t('اقترح استطلاعاً بالذكاء', 'AI Poll Idea')}
              </button>
              <button
                type="button"
                onClick={() => setShowPollBuilder(false)}
                className="text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <input
            type="text"
            value={pollQuestion}
            onChange={(e) => setPollQuestion(e.target.value)}
            placeholder={t('سؤال الاستطلاع (مثال: أفضل نسبة لتعتيق العود في الصيف؟)', 'Poll question…')}
            className="w-full rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs text-stone-900 outline-none focus:border-amber-600"
          />

          <div className="grid gap-1.5 sm:grid-cols-2">
            {pollOptions.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-1">
                <input
                  type="text"
                  value={opt}
                  onChange={(e) =>
                    setPollOptions((prev) => prev.map((x, i) => (i === idx ? e.target.value : x)))
                  }
                  placeholder={t(`الخيار ${idx + 1}`, `Option ${idx + 1}`)}
                  className="flex-1 rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-900 outline-none focus:border-amber-600"
                />
                {pollOptions.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setPollOptions((prev) => prev.filter((_, i) => i !== idx))}
                    className="rounded-lg p-1 text-stone-400 hover:text-rose-600 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {pollOptions.length < 4 && (
            <button
              type="button"
              onClick={() => setPollOptions((prev) => [...prev, ''])}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 hover:underline cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              {t('إضافة خيار آخر', 'Add option')}
            </button>
          )}
        </div>
      )}

      {/* AI Writing Studio Bar */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200/80 bg-[#FBF9F5] px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="flex items-center gap-1 text-[11px] font-bold text-stone-800 me-1">
            <Sparkles className="h-3.5 w-3.5 text-amber-700" />
            {t('مساعد الصياغة:', 'Sham AI:')}
          </span>
          <button
            type="button"
            disabled={Boolean(aiBusyMode)}
            onClick={() => void runAiCompose('draft')}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-bold text-stone-800 hover:border-amber-400 hover:bg-amber-50 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            {aiBusyMode === 'draft' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3 text-amber-700" />}
            {t('إنشاء مسودة', 'Draft')}
          </button>
          <button
            type="button"
            disabled={Boolean(aiBusyMode) || !body.trim()}
            onClick={() => void runAiCompose('polish')}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-bold text-stone-800 hover:border-amber-400 hover:bg-amber-50 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40"
          >
            {aiBusyMode === 'polish' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3 text-amber-700" />}
            {t('تحسين وإثراء', 'Polish')}
          </button>
          <button
            type="button"
            disabled={Boolean(aiBusyMode)}
            onClick={() => void runAiCompose('hashtags')}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-bold text-stone-800 hover:border-amber-400 hover:bg-amber-50 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Hash className="h-3 w-3 text-amber-700" />
            {t('وسوم', 'Tags')}
          </button>
          <button
            type="button"
            disabled={Boolean(aiBusyMode) || !body.trim()}
            onClick={() => void runAiCompose('translate')}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-bold text-stone-800 hover:border-amber-400 hover:bg-amber-50 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40"
          >
            <Languages className="h-3 w-3 text-amber-700" />
            {t('ترجمة', 'Translate')}
          </button>
        </div>

        <div className="flex items-center gap-2">
          {suggestedCircle && (
            <span className="text-[10px] font-semibold text-amber-900 hidden sm:inline">
              {suggestedCircle}
            </span>
          )}
          <select
            value={aiTone}
            onChange={(e) => setAiTone(e.target.value as typeof aiTone)}
            className="rounded-lg border border-stone-200 bg-white px-2 py-1 text-[11px] font-semibold text-stone-700 outline-none cursor-pointer"
          >
            <option value="luxury">{t('أسلوب دار فاخرة', 'Editorial')}</option>
            <option value="scientific">{t('مخبري علمي', 'Scientific')}</option>
            <option value="warm">{t('مجتمعي دافئ', 'Warm')}</option>
          </select>
        </div>
      </div>

      {/* Scent feeling drawer */}
      {showFeelings && (
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 border-t border-stone-100 pt-3">
          {SCENT_FEELINGS.map((sf) => (
            <button
              key={sf.id}
              type="button"
              onClick={() => {
                setFeeling(`${sf.icon} ${lang === 'ar' ? sf.ar : sf.en}`);
                setShowFeelings(false);
              }}
              className="flex items-center gap-2 rounded-xl p-2 text-start text-xs font-semibold text-stone-700 hover:bg-amber-50 hover:text-amber-900 transition cursor-pointer"
            >
              <span className="text-base">{sf.icon}</span>
              <span>{lang === 'ar' ? sf.ar : sf.en}</span>
            </button>
          ))}
        </div>
      )}

      {/* Curated Lab Sample Photos Drawer */}
      {showSampleGallery && (
        <div className="mt-3 border-t border-stone-100 pt-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-stone-800">
              {t('اختر صورة معمل عطرية منتقاة للمنشور:', 'Choose a curated lab photo for your post:')}
            </span>
            <button
              type="button"
              onClick={() => setShowSampleGallery(false)}
              className="text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {CURATED_LAB_PHOTOS.map((photo) => (
              <button
                key={photo.id}
                type="button"
                onClick={() =>
                  handleSelectSamplePhoto(
                    photo.src,
                    lang === 'ar' ? photo.titleAr : photo.titleEn
                  )
                }
                className="group relative rounded-xl overflow-hidden border border-stone-200 hover:border-amber-500 transition text-start cursor-pointer aspect-video bg-stone-100"
              >
                <img
                  src={photo.src}
                  alt={photo.titleEn}
                  className="w-full h-full object-cover group-hover:scale-105 transition"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex items-end p-1.5">
                  <span className="text-[10px] text-white font-bold leading-tight line-clamp-1">
                    {lang === 'ar' ? photo.titleAr : photo.titleEn}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Check-in Location Drawer */}
      {showLocationPicker && (
        <div className="mt-3 space-y-2 border-t border-stone-100 pt-3">
          <div className="flex items-center justify-between text-xs font-bold text-stone-800">
            <span>{t('تسجيل الموقع أو المعمل (Check-in)', 'Check-in Location')}</span>
            <button type="button" onClick={() => setShowLocationPicker(false)} className="text-stone-400 hover:text-stone-700 cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>
          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder={t('اكتب المدينة أو اسم المعمل…', 'Enter city or atelier…')}
            className="w-full rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs outline-none focus:border-amber-600 focus:bg-white"
          />
          <div className="flex flex-wrap gap-1.5">
            {CURATED_LOCATIONS.map((loc) => {
              const label = lang === 'ar' ? loc.ar : loc.en;
              return (
                <button
                  key={loc.en}
                  type="button"
                  onClick={() => {
                    setLocation(label);
                    setShowLocationPicker(false);
                  }}
                  className="rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-700 hover:border-amber-500 hover:bg-amber-50 cursor-pointer"
                >
                  📍 {label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Tag Friends Drawer */}
      {showTagPicker && (
        <div className="mt-3 space-y-2 border-t border-stone-100 pt-3">
          <div className="flex items-center justify-between text-xs font-bold text-stone-800">
            <span>{t('الإشارة إلى أصدقاء (Tag Friends)', 'Tag Friends in Post')}</span>
            <button type="button" onClick={() => setShowTagPicker(false)} className="text-stone-400 hover:text-stone-700 cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>
          {!friendCandidates.length ? (
            <p className="text-xs text-stone-500">
              {t('أضف أصدقاء أولاً لتتمكن من الإشارة إليهم في منشوراتك.', 'Add friends first to tag them in your posts.')}
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {friendCandidates.map((fr) => {
                const picked = taggedFriends.some((x) => x.id === fr.id);
                return (
                  <button
                    key={fr.id}
                    type="button"
                    onClick={() =>
                      setTaggedFriends((prev) =>
                        picked ? prev.filter((x) => x.id !== fr.id) : [...prev, fr].slice(0, 8)
                      )
                    }
                    className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                      picked ? 'border-amber-600 bg-amber-100 text-amber-950' : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                    }`}
                  >
                    <Avatar user={fr} size={18} />
                    <span>{fr.name.split(' ')[0]}</span>
                    {picked && <Check className="h-3 w-3 text-amber-700" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Colored Background Card Picker */}
      {showBgPicker && !image && !recipe && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3">
          <span className="text-[11px] font-bold text-stone-700">{t('خلفية المنشور النصي:', 'Status Card Color:')}</span>
          {POST_BG_STYLES.map((st) => (
            <button
              key={st.id || 'default'}
              type="button"
              title={lang === 'ar' ? st.ar : st.en}
              onClick={() => setBgStyle(st.id)}
              className={`h-7 w-7 rounded-lg border-2 transition cursor-pointer ${st.swatchClass} ${
                bgStyle === st.id ? 'ring-2 ring-amber-600 scale-110' : 'opacity-80 hover:opacity-100'
              }`}
            />
          ))}
        </div>
      )}

      {/* Composer Action Toolbar */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-stone-100 pt-3">
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) await handleImageFile(f);
          }}
        />

        <Btn
          variant="ghost"
          small
          onClick={() => file.current?.click()}
          className={image ? 'text-emerald-700 bg-emerald-50 border border-emerald-200' : ''}
        >
          <ImagePlus className="h-4 w-4 text-emerald-600" />
          {image ? t('تغيير الصورة', 'Photo') : t('صورة', 'Photo')}
        </Btn>

        <Btn
          variant="ghost"
          small
          onClick={() => setShowSampleGallery((v) => !v)}
          className={showSampleGallery ? 'text-amber-800 bg-amber-50' : ''}
        >
          <Camera className="h-4 w-4 text-amber-600" />
          {t('المعمل', 'Lab')}
        </Btn>

        <Btn variant="ghost" small onClick={() => setPickRecipe(true)}>
          <FlaskConical className="h-4 w-4 text-amber-600" />
          {t('تركيبة', 'Recipe')}
        </Btn>

        <Btn
          variant="ghost"
          small
          onClick={() => setShowPollBuilder((v) => !v)}
          className={showPollBuilder ? 'text-amber-900 bg-amber-50 border border-amber-200' : ''}
        >
          <BarChart2 className="h-4 w-4 text-amber-700" />
          {t('استطلاع', 'Poll')}
        </Btn>

        <Btn
          variant="ghost"
          small
          onClick={() => setShowFeelings((v) => !v)}
          className={feeling ? 'text-amber-800 bg-amber-50' : ''}
        >
          <Sparkles className="h-4 w-4 text-rose-600" />
          {t('نوتة', 'Feeling')}
        </Btn>

        <Btn
          variant="ghost"
          small
          onClick={() => setShowLocationPicker((v) => !v)}
          className={location ? 'text-rose-800 bg-rose-50' : ''}
        >
          <MapPin className="h-4 w-4 text-rose-600" />
          {t('موقع', 'Location')}
        </Btn>

        <Btn
          variant="ghost"
          small
          onClick={() => setShowTagPicker((v) => !v)}
          className={taggedFriends.length ? 'text-sky-800 bg-sky-50' : ''}
        >
          <Tag className="h-4 w-4 text-sky-600" />
          {t('إشارة', 'Tag')}
        </Btn>

        {!image && !recipe && (
          <Btn
            variant="ghost"
            small
            onClick={() => setShowBgPicker((v) => !v)}
            className={bgStyle ? 'text-amber-900 bg-amber-50' : ''}
            title={t('تلوين خلفية المنشور', 'Background color')}
          >
            <Palette className="h-4 w-4 text-amber-700" />
          </Btn>
        )}

        <select
          value={visibility}
          onChange={(e) => setVisibility(e.target.value as 'public' | 'friends')}
          className="rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-700 outline-none"
        >
          <option value="public">{t('عام للجميع', 'Public')}</option>
          <option value="friends">{t('الأصدقاء فقط', 'Friends only')}</option>
        </select>

        <Btn
          className="ms-auto"
          small
          busy={busy}
          disabled={!body.trim() && !image && !recipe && !feeling && !hasValidPoll}
          onClick={() => void submit()}
        >
          <Send className="h-3.5 w-3.5" />
          {t('نشر', 'Post')}
        </Btn>
      </div>

      {/* Full Size Image Preview Modal */}
      {showZoomModal && image && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs animate-fade-in"
          onClick={() => setShowZoomModal(false)}
        >
          <div
            className="relative max-w-3xl w-full bg-stone-900 rounded-3xl overflow-hidden shadow-2xl border border-stone-700"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b border-stone-800 text-white">
              <div className="flex items-center gap-2">
                <Camera className="h-4 w-4 text-amber-400" />
                <h3 className="text-sm font-bold">
                  {t('معاينة الصورة المرفقة قبل النشر', 'Attached Image Full Preview')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowZoomModal(false)}
                className="rounded-full p-1.5 text-stone-400 hover:text-white hover:bg-stone-800 transition cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-[65vh] overflow-auto flex items-center justify-center p-3 bg-stone-950">
              <img
                src={image}
                alt="Full preview"
                style={{
                  filter: CSS_FILTER_MAP[activeCssFilter] || 'none',
                  transform: `rotate(${rotation}deg) scaleX(${flipH ? -1 : 1}) scaleY(${flipV ? -1 : 1})`,
                }}
                className="max-h-[60vh] max-w-full rounded-xl object-contain shadow-md transition duration-200"
              />
            </div>

            <div className="p-4 bg-stone-900 flex flex-wrap items-center justify-between gap-3 border-t border-stone-800">
              <div className="text-xs text-stone-400">
                {imageMeta ? `${imageMeta.name} (${imageMeta.size})` : t('صورة مرفقة', 'Attached image')}
              </div>
              <div className="flex items-center gap-2">
                <Btn
                  variant="soft"
                  small
                  className="bg-amber-500/20 text-amber-300 border-amber-400/30 hover:bg-amber-500/30"
                  onClick={() => {
                    setShowZoomModal(false);
                    void handleOpenCropper();
                  }}
                >
                  <Crop className="h-3.5 w-3.5" />
                  {t('قص وتدوير الصورة', 'Crop & Rotate')}
                </Btn>
                <Btn
                  variant="ghost"
                  small
                  className="text-stone-300 hover:text-white"
                  onClick={() => setShowZoomModal(false)}
                >
                  {t('إغلاق المعاينة', 'Close Preview')}
                </Btn>
                <Btn
                  small
                  busy={busy}
                  onClick={() => {
                    setShowZoomModal(false);
                    void submit();
                  }}
                >
                  <Send className="h-3.5 w-3.5" />
                  {t('تأكيد ونشر المنشور', 'Confirm & Post')}
                </Btn>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Image Cropper & Rotation Modal */}
      {showCropperModal && image && (
        <ImageCropperModal
          isOpen={showCropperModal}
          imageUrl={image}
          lang={lang}
          onClose={() => setShowCropperModal(false)}
          onApply={(croppedUrl) => {
            setImage(croppedUrl);
            setImageMeta((prev) => (prev ? { ...prev, size: t('صورة معدّلة', 'Edited image') } : null));
            toast(t('تم قص وتدوير الصورة وتحديث المعاينة بنجاح ✂️', 'Image cropped, rotated & updated! ✂️'));
          }}
        />
      )}

      {pickRecipe && (
        <RecipePicker
          lang={lang}
          onClose={() => setPickRecipe(false)}
          onPick={(r) => {
            setRecipe(r);
            setPickRecipe(false);
          }}
        />
      )}
    </Card>
  );
}

/* ------------------------------------------------- Recipe Picker ------------------------------------------------- */

export function RecipePicker({
  lang,
  onClose,
  onPick,
}: {
  lang: Lang;
  onClose: () => void;
  onPick: (r: Recipe) => void;
}) {
  const t = tx(lang);
  const { data, loading } = useLoad(() => cx<Recipe[]>('/community/me/recipes'));
  return (
    <Sheet title={t('اختر تركيبة من مكتبتك العطرية', 'Pick a fragrance recipe')} onClose={onClose}>
      {loading ? (
        <Spinner />
      ) : !data?.length ? (
        <Empty
          title={t('لا توجد تركيبات محفوظة بعد', 'No saved recipes')}
          body={t(
            'يمكنك حفظ تركيباتك من حاسبة المعمل أو «بوابتي».',
            'Save recipes from the lab calculator or your portal.'
          )}
        />
      ) : (
        <div className="space-y-2">
          {data.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onPick(r)}
              className="flex w-full items-center gap-3 rounded-2xl border border-stone-200 p-3.5 text-start hover:border-amber-500 hover:bg-amber-50/40 transition cursor-pointer"
            >
              <FlaskConical className="h-5 w-5 text-amber-600" />
              <div>
                <span className="block font-bold text-sm text-stone-900">{r.title}</span>
                <span className="text-xs text-stone-500">{timeAgo(r.updatedAt, lang)}</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </Sheet>
  );
}

/* ------------------------------------------------- Post Card ------------------------------------------------- */

export function PostCard({
  post,
  lang,
  go,
  onChange,
  onRemove,
  onCreated,
  toast,
  onOpenMessenger,
}: {
  post: Post;
  lang: Lang;
  go: Go;
  onChange: (p: Post) => void;
  onRemove: (id: string) => void;
  onCreated?: (p: Post) => void;
  toast: (s: string) => void;
  onOpenMessenger?: (userId: string) => void;
}) {
  const t = tx(lang);
  const [showComments, setShowComments] = useState(false);
  const [commentPrefill, setCommentPrefill] = useState('');
  const [menu, setMenu] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(post.body);
  const [picker, setPicker] = useState(false);
  const [shareMenu, setShareMenu] = useState(false);
  const [showQuoteModal, setShowQuoteModal] = useState(false);
  const [quoteText, setQuoteText] = useState('');
  const [shareBusy, setShareBusy] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // AI Olfactory Analysis state
  const [showAnalysis, setShowAnalysis] = useState(false);
  const [analysis, setAnalysis] = useState<AiPostAnalysis | null>(null);
  const [analyzing, setAnalyzing] = useState(false);

  const total = Object.values(post.reactions).reduce((s, n) => s + n, 0);
  const top = Object.entries(post.reactions)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k]) => REACTIONS.find((r) => r.id === k)?.emoji);
  const mine = REACTIONS.find((r) => r.id === post.myReaction);

  const react = async (kind: string | null) => {
    setPicker(false);
    try {
      onChange(await cx<Post>(`/community/posts/${post.id}/react`, { body: { kind } }));
    } catch (e) {
      toast(errorText(e, lang));
    }
  };

  const toggleBookmark = async () => {
    try {
      const updated = await cx<Post>(`/community/posts/${post.id}/bookmark`, { body: {} });
      onChange(updated);
      toast(
        updated.bookmarked
          ? t('تم حفظ المنشور في مراجعك العطرية', 'Saved to your references')
          : t('تمت إزالة المنشور من المحفوظات', 'Removed from saved')
      );
    } catch (e) {
      toast(errorText(e, lang));
    }
  };

  const votePoll = async (optionIndex: number) => {
    try {
      const updated = await cx<Post>(`/community/posts/${post.id}/vote`, { body: { optionIndex } });
      onChange(updated);
      toast(t('تم تسجيل تصويتك في الاستطلاع', 'Vote recorded'));
    } catch (e) {
      toast(errorText(e, lang));
    }
  };

  const runAnalysis = async () => {
    if (showAnalysis && analysis) {
      setShowAnalysis(false);
      return;
    }
    setShowAnalysis(true);
    if (analysis || analyzing) return;
    setAnalyzing(true);
    try {
      const res = await cx<AiPostAnalysis>('/community/ai/analyze-post', {
        body: { body: post.body, recipeTitle: post.recipe?.title, lang },
      });
      setAnalysis(res);
    } catch (e) {
      toast(errorText(e, lang));
      setShowAnalysis(false);
    } finally {
      setAnalyzing(false);
    }
  };

  const save = async () => {
    try {
      onChange(
        await cx<Post>(`/community/posts/${post.id}`, { method: 'PATCH', body: { body: draft } })
      );
      setEditing(false);
    } catch (e) {
      toast(errorText(e, lang));
    }
  };

  const del = async () => {
    try {
      await cx(`/community/posts/${post.id}`, { method: 'DELETE' });
      onRemove(post.id);
    } catch (e) {
      toast(errorText(e, lang));
    }
  };

  const togglePin = async () => {
    setMenu(false);
    try {
      const updated = await cx<Post>(`/community/posts/${post.id}/pin`, { body: {} });
      onChange(updated);
      toast(
        updated.pinned
          ? t('تم تثبيت المنشور أعلى ملفك الشخصي 📌', 'Post pinned to top of timeline 📌')
          : t('تم إلغاء تثبيت المنشور', 'Post unpinned')
      );
    } catch (e) {
      toast(errorText(e, lang));
    }
  };

  const shareNow = async () => {
    setShareMenu(false);
    setShareBusy(true);
    try {
      const targetId = post.sharedPost?.id || post.id;
      const created = await cx<Post>('/community/posts', {
        body: { body: '', sharedPostId: targetId, visibility: 'public' },
      });
      onCreated?.(created);
      onChange({ ...post, shareCount: (post.shareCount || 0) + 1 });
      toast(t('تمت مشاركة المنشور على يومياتك 🔄', 'Shared to your timeline 🔄'));
    } catch (e) {
      toast(errorText(e, lang));
    } finally {
      setShareBusy(false);
    }
  };

  const shareWithQuote = async () => {
    setShareBusy(true);
    try {
      const targetId = post.sharedPost?.id || post.id;
      const created = await cx<Post>('/community/posts', {
        body: { body: quoteText.trim(), sharedPostId: targetId, visibility: 'public' },
      });
      onCreated?.(created);
      onChange({ ...post, shareCount: (post.shareCount || 0) + 1 });
      setShowQuoteModal(false);
      setQuoteText('');
      toast(t('تم نشر المشاركة مع تعليقك بنجاح ✨', 'Quoted post shared! ✨'));
    } catch (e) {
      toast(errorText(e, lang));
    } finally {
      setShareBusy(false);
    }
  };

  const handleCopyLink = () => {
    navigator.clipboard?.writeText(window.location.href);
    setShareMenu(false);
    setMenu(false);
    toast(t('تم نسخ رابط المنشور بنجاح 📋', 'Post link copied! 📋'));
  };

  // Parse scent feeling & interactive poll if present
  const feelingMatch = post.body.match(/^\[شعور:\s*([^\]]+)\]\s*\n*/);
  const feelingTag = feelingMatch ? feelingMatch[1] : null;
  const bodyWithoutFeeling = feelingMatch ? post.body.slice(feelingMatch[0].length) : post.body;
  const { textBody: cleanBody, poll } = extractPollBlock(bodyWithoutFeeling);
  const pollTotalVotes = poll
    ? poll.options.reduce((sum, _, idx) => sum + Number(post.pollVotes?.[String(idx)] || 0), 0)
    : 0;
  const bgTheme =
    post.bgStyle && !post.image && !post.recipe && !post.sharedPost && !poll && cleanBody
      ? POST_BG_STYLES.find((b) => b.id === post.bgStyle)
      : undefined;

  return (
    <Card className="overflow-hidden border-stone-200">
      {/* Pinned Banner */}
      {post.pinned && (
        <div className="flex items-center gap-1.5 border-b border-amber-200/70 bg-amber-50/70 px-4 py-1.5 text-[11px] font-bold text-amber-900">
          <Pin className="h-3 w-3 text-amber-700" />
          <span>{t('منشور مثبّت أعلى اليوميات', 'Pinned post')}</span>
        </div>
      )}

      {/* Post Header */}
      <div className="flex items-start gap-3 p-4 pb-2">
        <button
          type="button"
          onClick={() => go(`u/${post.author.handle}`)}
          className="cursor-pointer shrink-0"
        >
          <Avatar user={post.author} size={44} ring />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => go(`u/${post.author.handle}`)}
              className="font-bold text-stone-900 hover:text-amber-800 cursor-pointer"
            >
              {post.author.name}
            </button>
            {post.group && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-stone-600">
                <span>▸</span>
                <button
                  type="button"
                  onClick={() => go(`groups/${post.group!.id}`)}
                  className="font-bold text-amber-900 hover:underline cursor-pointer"
                >
                  {post.group.name}
                </button>
              </span>
            )}
            {post.author.craftLevel === 'master_lab' && (
              <span className="text-[11px] font-bold text-amber-800">
                · {t('معمل معتمد', 'Master Lab')}
              </span>
            )}
            {post.author.merchant && (
              <span className="text-[11px] font-bold text-emerald-800">
                · {post.author.merchant.storeName}
              </span>
            )}
            {post.taggedUsers && post.taggedUsers.length > 0 && (
              <span className="text-xs text-stone-500">
                {t('مع', 'is with')}{' '}
                {post.taggedUsers.map((tu, i) => (
                  <span key={tu.id}>
                    {i > 0 && '، '}
                    <button
                      type="button"
                      onClick={() => go(`u/${tu.handle}`)}
                      className="font-bold text-stone-800 hover:underline cursor-pointer"
                    >
                      {tu.name}
                    </button>
                  </span>
                ))}
              </span>
            )}
            {post.location && (
              <span className="inline-flex items-center gap-1 text-xs text-stone-500">
                <MapPin className="h-3 w-3 text-rose-600" />
                <span className="font-semibold text-stone-700">{post.location}</span>
              </span>
            )}
          </div>
          <p className="flex items-center gap-1 text-[11px] text-stone-500">
            {timeAgo(post.createdAt, lang)}
            {post.editedAt && ` · ${t('معدّل', 'edited')}`} ·{' '}
            {post.visibility === 'public' ? (
              <Globe2 className="h-3 w-3" />
            ) : (
              <Lock className="h-3 w-3" />
            )}
          </p>
        </div>

        {/* AI Analyze Button + Bookmark + 3-dots Menu */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => void runAnalysis()}
            title={t('تحليل شاهين العطري والردود الذكية', 'Sham Olfactory AI Analysis')}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
              showAnalysis
                ? 'border-stone-900 bg-stone-900 text-amber-300'
                : 'border-amber-200 bg-amber-50/80 text-amber-900 hover:bg-amber-100'
            }`}
          >
            {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{t('تحليل شاهين', 'Analyze')}</span>
          </button>

          <button
            type="button"
            onClick={() => void toggleBookmark()}
            title={post.bookmarked ? t('إزالة من المحفوظات', 'Remove bookmark') : t('حفظ للمرجع', 'Save bookmark')}
            className={`rounded-xl p-2 transition cursor-pointer ${
              post.bookmarked
                ? 'text-amber-700 bg-amber-50'
                : 'text-stone-400 hover:bg-stone-100 hover:text-stone-700'
            }`}
          >
            <Bookmark className={`h-4 w-4 ${post.bookmarked ? 'fill-amber-600' : ''}`} />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setMenu((m) => !m);
                setConfirmDelete(false);
              }}
              className="rounded-xl p-2 text-stone-400 hover:bg-stone-100 hover:text-stone-700 cursor-pointer"
            >
              <MoreHorizontal className="h-4.5 w-4.5" />
            </button>
            {menu && (
              <div className="absolute end-0 z-20 mt-1 w-56 overflow-hidden rounded-2xl border border-stone-200 bg-white text-xs shadow-xl">
                {post.mine ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void togglePin()}
                      className="flex w-full items-center gap-2 px-4 py-2.5 text-start hover:bg-stone-50 cursor-pointer font-semibold text-stone-700"
                    >
                      <Pin className="h-3.5 w-3.5 text-amber-700" />
                      {post.pinned ? t('إلغاء تثبيت المنشور', 'Unpin post') : t('تثبيت أعلى اليوميات', 'Pin post to top')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(true);
                        setMenu(false);
                      }}
                      className="block w-full px-4 py-2.5 text-start hover:bg-stone-50 cursor-pointer font-semibold text-stone-700"
                    >
                      {t('تعديل المنشور', 'Edit Post')}
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="block w-full px-4 py-2.5 text-start hover:bg-stone-50 cursor-pointer font-semibold text-stone-700"
                    >
                      {t('نسخ الرابط', 'Copy link')}
                    </button>
                    {confirmDelete ? (
                      <button
                        type="button"
                        onClick={() => void del()}
                        className="block w-full px-4 py-2.5 text-start bg-rose-600 text-white hover:bg-rose-700 cursor-pointer font-bold border-t border-stone-100"
                      >
                        {t('تأكيد الحذف نهائياً؟', 'Confirm Delete?')}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="block w-full px-4 py-2.5 text-start text-rose-600 hover:bg-rose-50 cursor-pointer font-semibold border-t border-stone-100"
                      >
                        {t('حذف المنشور', 'Delete')}
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="block w-full px-4 py-2.5 text-start hover:bg-stone-50 cursor-pointer font-semibold text-stone-700"
                    >
                      {t('نسخ الرابط', 'Copy link')}
                    </button>
                    {onOpenMessenger && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenMessenger(post.author.id);
                          setMenu(false);
                        }}
                        className="block w-full px-4 py-2.5 text-start hover:bg-stone-50 cursor-pointer font-semibold text-stone-700"
                      >
                        {t('مراسلة الناشر في الماسنجر', 'Message author')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        toast(t('وصل البلاغ لإدارة المنصة، شكراً لحرصك', 'Report received'));
                        setMenu(false);
                      }}
                      className="block w-full px-4 py-2.5 text-start hover:bg-stone-50 cursor-pointer font-semibold text-stone-700"
                    >
                      {t('إبلاغ الإدارة', 'Report')}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Scent feeling note */}
      {feelingTag && (
        <p className="px-4 pb-1 text-xs font-semibold text-amber-800">
          {feelingTag}
        </p>
      )}

      {/* Post Text (supports Colored Facebook Status Backgrounds) */}
      <div className="px-4">
        {editing ? (
          <div className="space-y-2">
            <textarea
              className={inputClass}
              rows={4}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            <div className="flex gap-2">
              <Btn small onClick={() => void save()}>
                {t('حفظ', 'Save')}
              </Btn>
              <Btn
                small
                variant="ghost"
                onClick={() => {
                  setEditing(false);
                  setDraft(post.body);
                }}
              >
                {t('إلغاء', 'Cancel')}
              </Btn>
            </div>
          </div>
        ) : (
          cleanBody &&
          (bgTheme ? (
            <div
              className={`mt-1 flex min-h-[160px] items-center justify-center rounded-2xl p-6 text-center shadow-inner ${bgTheme.cardClass}`}
            >
              <p className="whitespace-pre-wrap break-words text-lg font-black leading-relaxed sm:text-xl">
                {cleanBody}
              </p>
            </div>
          ) : (
            <p className="whitespace-pre-wrap break-words text-[14px] leading-relaxed text-stone-800">
              {cleanBody.split(/(#[^\s#]+)/g).map((part, i) =>
                part.startsWith('#') ? (
                  <span key={i} className="font-bold text-amber-800">
                    {part}
                  </span>
                ) : (
                  part
                )
              )}
            </p>
          ))
        )}
      </div>

      {/* Interactive Poll Block */}
      {poll && (
        <div className="mx-4 mt-3 rounded-2xl border border-stone-200 bg-[#FBF9F5] p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-bold text-stone-900">
              <BarChart2 className="h-4 w-4 text-amber-700 shrink-0" />
              {poll.q}
            </p>
            <span className="text-[11px] font-semibold text-stone-500 tabular-nums shrink-0">
              {pollTotalVotes} {t('صوت', 'votes')}
            </span>
          </div>
          <div className="space-y-1.5">
            {poll.options.map((opt, idx) => {
              const votes = Number(post.pollVotes?.[String(idx)] || 0);
              const pct = pollTotalVotes > 0 ? Math.round((votes / pollTotalVotes) * 100) : 0;
              const selected = post.myPollVote === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => void votePoll(idx)}
                  className={`relative w-full overflow-hidden rounded-xl border px-3 py-2 text-start transition cursor-pointer ${
                    selected
                      ? 'border-amber-600 bg-amber-50/70'
                      : 'border-stone-200 bg-white hover:border-amber-300'
                  }`}
                >
                  <span
                    className={`absolute inset-y-0 start-0 transition-all duration-300 ${
                      selected ? 'bg-amber-200/50' : 'bg-stone-100'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                  <span className="relative z-10 flex items-center justify-between gap-2 text-xs">
                    <span className={`font-semibold ${selected ? 'text-amber-950 font-bold' : 'text-stone-800'}`}>
                      {selected ? '✓ ' : ''}
                      {opt}
                    </span>
                    <span className="font-mono text-[11px] font-bold text-stone-600 tabular-nums">
                      {pct}% ({votes})
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Sham Olfactory AI Post Analysis Drawer */}
      {showAnalysis && (
        <div className="mx-4 mt-3 rounded-2xl border border-amber-200 bg-amber-50/45 p-3.5 space-y-3">
          {analyzing ? (
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 py-2">
              <Loader2 className="h-4 w-4 animate-spin text-amber-700" />
              {t('جاري قراءة الهرم العطري وصياغة التوصيات…', 'Analyzing olfactory profile & craft insights…')}
            </div>
          ) : analysis ? (
            <>
              <div className="flex items-center justify-between gap-2 border-b border-amber-200/60 pb-2">
                <span className="flex items-center gap-1.5 text-xs font-bold text-amber-950">
                  <Sparkles className="h-4 w-4 text-amber-700" />
                  {t('قراءة شاهين العطرية', 'Sham Olfactory Reading')}
                </span>
                <span className="text-[11px] font-semibold text-amber-800">{analysis.circle}</span>
              </div>

              <p className="text-xs leading-relaxed text-stone-800">{analysis.summary}</p>

              {(analysis.detectedNotes.top.length > 0 ||
                analysis.detectedNotes.heart.length > 0 ||
                analysis.detectedNotes.base.length > 0) && (
                <div className="grid grid-cols-3 gap-2 rounded-xl border border-amber-200/70 bg-white/85 p-2.5 text-[11px]">
                  <div>
                    <p className="font-bold text-stone-500">{t('الافتتاحية', 'Top')}</p>
                    <p className="mt-0.5 font-semibold text-stone-900">
                      {analysis.detectedNotes.top.join(' · ') || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="font-bold text-stone-500">{t('القلب', 'Heart')}</p>
                    <p className="mt-0.5 font-semibold text-stone-900">
                      {analysis.detectedNotes.heart.join(' · ') || '—'}
                    </p>
                  </div>
                  <div>
                    <p className="font-bold text-stone-500">{t('القاعدة', 'Base')}</p>
                    <p className="mt-0.5 font-semibold text-stone-900">
                      {analysis.detectedNotes.base.join(' · ') || '—'}
                    </p>
                  </div>
                </div>
              )}

              <div className="flex items-start gap-2 rounded-xl bg-white/80 p-2.5 text-xs text-stone-700 border border-stone-200/60">
                <Lightbulb className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                <span>{analysis.craftTip}</span>
              </div>

              {analysis.suggestedReplies.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold text-stone-600">
                    {t('ردود ذكية جاهزة للتعليق:', 'One-click smart replies:')}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {analysis.suggestedReplies.map((reply, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setCommentPrefill(reply);
                          setShowComments(true);
                        }}
                        className="rounded-xl border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-stone-800 hover:border-amber-500 hover:bg-amber-50 text-start cursor-pointer transition"
                      >
                        {reply}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>
      )}

      {/* Fragrance Recipe Card Attachment */}
      {post.recipe && (
        <div className="mx-4 mt-3">
          <RecipeCard lang={lang} title={post.recipe.title} data={post.recipe.data} />
          <div className="mt-2 flex justify-end">
            <button
              type="button"
              onClick={() => {
                toast(t('تم تحميل التركيبة في حاسبة المعمل بنجاح ✨', 'Formula loaded in Lab! ✨'));
                go('../concentration');
              }}
              className="flex items-center gap-1.5 rounded-xl bg-stone-900 px-3.5 py-1.5 text-xs font-bold text-amber-300 hover:bg-stone-800 cursor-pointer shadow-xs"
            >
              <FlaskConical className="h-3.5 w-3.5" />
              {t('استيراد للآلة الحاسبة', 'Import into Lab')}
            </button>
          </div>
        </div>
      )}

      {/* Shared / Reposted Quote Card */}
      {post.sharedPost && (
        <div className="mx-4 mt-3 overflow-hidden rounded-2xl border border-stone-200 bg-stone-50/70">
          <div className="flex items-center gap-2.5 border-b border-stone-200/70 bg-white/80 px-3.5 py-2.5">
            <button
              type="button"
              onClick={() => go(`u/${post.sharedPost!.author.handle}`)}
              className="shrink-0 cursor-pointer"
            >
              <Avatar user={post.sharedPost.author} size={32} />
            </button>
            <div className="min-w-0 flex-1">
              <button
                type="button"
                onClick={() => go(`u/${post.sharedPost!.author.handle}`)}
                className="block truncate text-xs font-bold text-stone-900 hover:underline cursor-pointer"
              >
                {post.sharedPost.author.name}
              </button>
              <p className="text-[10px] text-stone-500">
                {timeAgo(post.sharedPost.createdAt, lang)}
                {post.sharedPost.location ? ` · ${post.sharedPost.location}` : ''}
              </p>
            </div>
          </div>
          {post.sharedPost.body && (
            <p className="px-3.5 py-2.5 whitespace-pre-wrap text-xs leading-relaxed text-stone-800">
              {post.sharedPost.body}
            </p>
          )}
          {post.sharedPost.recipe && (
            <div className="px-3.5 pb-3">
              <RecipeCard lang={lang} title={post.sharedPost.recipe.title} data={post.sharedPost.recipe.data} />
            </div>
          )}
          {post.sharedPost.image && (
            <img
              src={post.sharedPost.image}
              alt=""
              loading="lazy"
              className="max-h-72 w-full object-cover"
            />
          )}
        </div>
      )}

      {/* Attached Image (opens fullscreen lightbox) */}
      {post.image && (
        <div
          onClick={() => setLightboxOpen(true)}
          className="mt-3 overflow-hidden bg-stone-100 cursor-zoom-in"
        >
          <img
            src={post.image}
            alt=""
            loading="lazy"
            className="max-h-[520px] w-full object-cover transition hover:scale-[1.01]"
          />
        </div>
      )}

      {/* Reactions Summary & Comments / Shares Counter */}
      <div className="flex items-center justify-between px-4 py-2.5 text-xs text-stone-500 border-b border-stone-100">
        <div className="flex items-center gap-1.5">
          {total > 0 && (
            <>
              <span className="flex -space-x-1 rtl:space-x-reverse">{top.join(' ')}</span>
              <span className="font-semibold text-stone-700 tabular-nums">{total}</span>
            </>
          )}
        </div>
        <div className="flex items-center gap-3 tabular-nums">
          {post.comments > 0 && (
            <button
              type="button"
              onClick={() => setShowComments(true)}
              className="hover:underline cursor-pointer"
            >
              {post.comments} {t('تعليق', 'comments')}
            </button>
          )}
          {(post.shareCount || 0) > 0 && (
            <span>
              {post.shareCount} {t('مشاركة', 'shares')}
            </span>
          )}
        </div>
      </div>

      {/* Reactions & Actions Toolbar */}
      <div className="relative grid grid-cols-4 text-xs font-bold text-stone-600">
        {/* Like / React Button */}
        <div
          className="relative"
          onMouseEnter={() => setPicker(true)}
          onMouseLeave={() => setPicker(false)}
        >
          <button
            type="button"
            onClick={() => void react(post.myReaction ? null : 'like')}
            className={`flex w-full items-center justify-center gap-1.5 py-2.5 hover:bg-stone-50 cursor-pointer ${
              mine ? 'text-amber-800 font-black' : ''
            }`}
          >
            <span className="text-base">{mine ? mine.emoji : '👍'}</span>
            <span>{mine ? (lang === 'ar' ? mine.ar : mine.en) : t('أعجبني', 'Like')}</span>
          </button>

          {picker && (
            <div className="absolute -top-12 start-2 z-30 flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3 py-1.5 shadow-2xl">
              {REACTIONS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  title={lang === 'ar' ? r.ar : r.en}
                  onClick={() => void react(r.id)}
                  className="text-2xl transition hover:scale-135 cursor-pointer transform duration-150"
                >
                  {r.emoji}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Comment Button */}
        <button
          type="button"
          onClick={() => setShowComments((s) => !s)}
          className="flex items-center justify-center gap-1.5 py-2.5 hover:bg-stone-50 cursor-pointer"
        >
          <MessageCircle className="h-4 w-4" />
          <span>{t('تعليق', 'Comment')}</span>
        </button>

        {/* Facebook Share Menu */}
        <div className="relative">
          <button
            type="button"
            disabled={shareBusy}
            onClick={() => setShareMenu((s) => !s)}
            className="flex w-full items-center justify-center gap-1.5 py-2.5 hover:bg-stone-50 cursor-pointer disabled:opacity-50"
          >
            <Share2 className="h-4 w-4" />
            <span>{t('مشاركة', 'Share')}</span>
          </button>

          {shareMenu && (
            <div className="absolute bottom-full end-0 z-30 mb-1 w-60 overflow-hidden rounded-2xl border border-stone-200 bg-white text-xs shadow-2xl">
              <button
                type="button"
                onClick={() => void shareNow()}
                className="flex w-full items-center gap-2.5 px-4 py-2.5 text-start font-bold text-stone-800 hover:bg-amber-50 cursor-pointer"
              >
                <Repeat2 className="h-4 w-4 text-amber-700" />
                {t('مشاركة الآن على يومياتك', 'Share now to your feed')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShareMenu(false);
                  setShowQuoteModal(true);
                }}
                className="flex w-full items-center gap-2.5 px-4 py-2.5 text-start font-semibold text-stone-800 hover:bg-stone-50 cursor-pointer"
              >
                <MessageCircle className="h-4 w-4 text-stone-600" />
                {t('مشاركة مع تعليق (اقتباس)', 'Share with comment')}
              </button>
              {onOpenMessenger && (
                <button
                  type="button"
                  onClick={() => {
                    setShareMenu(false);
                    onOpenMessenger(post.author.id);
                  }}
                  className="flex w-full items-center gap-2.5 px-4 py-2.5 text-start font-semibold text-stone-800 hover:bg-stone-50 cursor-pointer"
                >
                  <Send className="h-4 w-4 text-sky-700" />
                  {t('إرسال في ماسنجر شام', 'Send in Messenger')}
                </button>
              )}
              <button
                type="button"
                onClick={handleCopyLink}
                className="flex w-full items-center gap-2.5 border-t border-stone-100 px-4 py-2.5 text-start font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
              >
                <Copy className="h-4 w-4 text-stone-500" />
                {t('نسخ رابط المنشور', 'Copy post link')}
              </button>
            </div>
          )}
        </div>

        {/* Bookmark Button */}
        <button
          type="button"
          onClick={() => void toggleBookmark()}
          className={`flex items-center justify-center gap-1.5 py-2.5 hover:bg-stone-50 cursor-pointer ${
            post.bookmarked ? 'text-amber-800' : ''
          }`}
        >
          <Bookmark className={`h-4 w-4 ${post.bookmarked ? 'fill-amber-600' : ''}`} />
          <span>{post.bookmarked ? t('محفوظ', 'Saved') : t('حفظ', 'Save')}</span>
        </button>
      </div>

      {/* Comments Drawer */}
      {showComments && (
        <Comments
          post={post}
          lang={lang}
          go={go}
          toast={toast}
          prefillComment={commentPrefill}
          onCount={(n) => onChange({ ...post, comments: n })}
        />
      )}

      {/* Quote Share Modal */}
      {showQuoteModal && (
        <Sheet
          title={t('مشاركة المنشور مع رأيك', 'Share post with your thoughts')}
          onClose={() => setShowQuoteModal(false)}
        >
          <div className="space-y-4">
            <textarea
              className={inputClass}
              rows={3}
              value={quoteText}
              onChange={(e) => setQuoteText(e.target.value)}
              placeholder={t('أضف تعليقك العطري على هذه المشاركة…', 'Say something about this post…')}
            />
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs text-stone-700">
              <p className="font-bold text-stone-900">{post.author.name}</p>
              <p className="mt-1 line-clamp-3">{cleanBody || post.recipe?.title || t('مشاركة عطرية', 'Fragrance post')}</p>
            </div>
            <div className="flex justify-end gap-2">
              <Btn variant="ghost" onClick={() => setShowQuoteModal(false)}>
                {t('إلغاء', 'Cancel')}
              </Btn>
              <Btn busy={shareBusy} onClick={() => void shareWithQuote()}>
                <Repeat2 className="h-4 w-4" />
                {t('نشر المشاركة', 'Share Now')}
              </Btn>
            </div>
          </div>
        </Sheet>
      )}

      {/* Photo Lightbox */}
      {lightboxOpen && post.image && (
        <div
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/92 p-4 backdrop-blur-sm"
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            className="absolute top-4 end-4 rounded-full bg-white/15 p-2.5 text-white hover:bg-white/25 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={post.image}
            alt=""
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] max-w-[94vw] rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
    </Card>
  );
}

/* ------------------------------------------------- Recipe Card ------------------------------------------------- */

export function RecipeCard({
  lang,
  title,
  data,
}: {
  lang: Lang;
  title: string;
  data: Record<string, unknown>;
}) {
  const t = tx(lang);
  const d = data as {
    ingredients?: { name?: string; percent?: number; grams?: number }[];
    pyramidNotes?: { nameAr?: string; nameEn?: string; percentageOfOil?: number }[];
    formulation?: { concentrationPercent?: number; bottleVolumeMl?: number };
  };
  const lines = Array.isArray(d.pyramidNotes)
    ? d.pyramidNotes.slice(0, 8).map((n) => ({
        name: (lang === 'ar' ? n.nameAr : n.nameEn) || n.nameAr || n.nameEn,
        percent: n.percentageOfOil,
      }))
    : Array.isArray(d.ingredients)
    ? d.ingredients.slice(0, 8)
    : [];

  return (
    <div className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50/80 via-white to-amber-50/30 p-3.5 shadow-inner">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-2 font-black text-amber-950 text-sm">
          <FlaskConical className="h-4 w-4 text-amber-700" />
          {title}
        </p>
        {d.formulation?.concentrationPercent != null && (
          <span className="rounded-full bg-amber-200/60 px-2.5 py-0.5 text-[10px] font-bold text-amber-950">
            {t('تركيز', 'Concentration')} {d.formulation.concentrationPercent}% ·{' '}
            {d.formulation.bottleVolumeMl} ml
          </span>
        )}
      </div>

      {lines.length > 0 ? (
        <div className="mt-2.5 grid gap-1.5 text-xs text-stone-700 sm:grid-cols-2">
          {lines.map((l, i) => (
            <div
              key={i}
              className="flex justify-between items-center gap-2 rounded-xl bg-white/90 px-2.5 py-1.5 border border-stone-200/60"
            >
              <span className="font-semibold text-stone-800">{l.name}</span>
              <span className="font-mono font-bold text-amber-800">
                {l.percent != null ? `${l.percent}%` : ''}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-1 text-xs text-stone-500">
          {t('تركيبة محفوظة من مكتبة المعمل', 'Formula from member library')}
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------- Comments ------------------------------------------------- */

function Comments({
  post,
  lang,
  go,
  toast,
  prefillComment,
  onCount,
}: {
  post: Post;
  lang: Lang;
  go: Go;
  toast: (s: string) => void;
  prefillComment?: string;
  onCount: (n: number) => void;
}) {
  const t = tx(lang);
  const { data, setData, loading } = useLoad(
    () => cx<Comment[]>(`/community/posts/${post.id}/comments`),
    [post.id]
  );
  const [body, setBody] = useState(prefillComment || '');
  const [replyTo, setReplyTo] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [aiReplies, setAiReplies] = useState<string[]>([]);
  const [aiBusy, setAiBusy] = useState(false);

  useEffect(() => {
    if (prefillComment) {
      setBody(prefillComment);
    }
  }, [prefillComment]);

  const loadSmartReplies = async () => {
    setAiBusy(true);
    try {
      const res = await cx<AiReplyAssistResult>('/community/ai/reply-assist', {
        body: {
          contextType: 'comment',
          text: post.body,
          recentMessages: (data || []).slice(-3).map((c) => c.body),
          lang,
        },
      });
      setAiReplies(res.suggestions || []);
    } catch (e) {
      toast(errorText(e, lang));
    } finally {
      setAiBusy(false);
    }
  };

  const add = async () => {
    setBusy(true);
    try {
      const next = await cx<Comment[]>(`/community/posts/${post.id}/comments`, {
        body: { body, parentId: replyTo?.id },
      });
      setData(next);
      onCount(next.length);
      setBody('');
      setReplyTo(null);
    } catch (e) {
      toast(errorText(e, lang));
    } finally {
      setBusy(false);
    }
  };

  const toggleLike = async (commentId: string) => {
    try {
      const res = await cx<{ likes: number; likedByMe: boolean }>(`/community/comments/${commentId}/like`, {
        body: {},
      });
      setData((prev) =>
        (prev || []).map((c) => (c.id === commentId ? { ...c, likes: res.likes, likedByMe: res.likedByMe } : c))
      );
    } catch (e) {
      toast(errorText(e, lang));
    }
  };

  const del = async (id: string) => {
    try {
      await cx(`/community/comments/${id}`, { method: 'DELETE' });
      const next = (data || []).filter((c) => c.id !== id && c.parentId !== id);
      setData(next);
      onCount(next.length);
    } catch (e) {
      toast(errorText(e, lang));
    }
  };

  const allComments = data || [];
  const rootComments = allComments.filter((c) => !c.parentId);
  const repliesByParent = new Map<string, Comment[]>();
  for (const c of allComments) {
    if (c.parentId) {
      const arr = repliesByParent.get(c.parentId) || [];
      arr.push(c);
      repliesByParent.set(c.parentId, arr);
    }
  }

  const renderComment = (c: Comment, isReply = false) => (
    <div key={c.id} className={`group flex gap-2.5 items-start ${isReply ? 'ms-9 mt-2' : ''}`}>
      <button
        type="button"
        onClick={() => go(`u/${c.author.handle}`)}
        className="cursor-pointer shrink-0 mt-0.5"
      >
        <Avatar user={c.author} size={isReply ? 28 : 34} />
      </button>
      <div className="min-w-0 flex-1">
        <div className="inline-block max-w-full rounded-2xl bg-white border border-stone-200/80 px-3.5 py-2 shadow-2xs">
          <button
            type="button"
            onClick={() => go(`u/${c.author.handle}`)}
            className="text-xs font-bold text-stone-900 hover:underline cursor-pointer block text-start"
          >
            {c.author.name}
          </button>
          <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-stone-800 mt-0.5">
            {c.body}
          </p>
        </div>
        <div className="mt-1 flex items-center gap-3 px-2 text-[11px] text-stone-500">
          <span>{timeAgo(c.createdAt, lang)}</span>
          <button
            type="button"
            onClick={() => void toggleLike(c.id)}
            className={`cursor-pointer font-bold transition ${
              c.likedByMe ? 'text-amber-800' : 'hover:text-stone-800'
            }`}
          >
            {t('أعجبني', 'Like')}
            {(c.likes || 0) > 0 && <span className="ms-1 tabular-nums">· ❤️ {c.likes}</span>}
          </button>
          <button
            type="button"
            onClick={() =>
              setReplyTo({ id: c.parentId || c.id, name: c.author.name })
            }
            className="cursor-pointer font-bold hover:text-amber-800"
          >
            {t('رد', 'Reply')}
          </button>
          {(c.mine || post.mine) && (
            <button
              type="button"
              onClick={() => void del(c.id)}
              className="hover:text-rose-600 cursor-pointer font-semibold"
            >
              {t('حذف', 'Delete')}
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-3 border-t border-stone-100 bg-[#FBF9F5] p-4">
      {loading ? (
        <Spinner />
      ) : (
        rootComments.map((root) => (
          <div key={root.id}>
            {renderComment(root, false)}
            {(repliesByParent.get(root.id) || []).map((reply) => renderComment(reply, true))}
          </div>
        ))
      )}

      {/* AI Smart Comment Suggestions */}
      <div className="space-y-1.5 pt-1">
        <div className="flex items-center justify-between">
          <button
            type="button"
            disabled={aiBusy}
            onClick={() => void loadSmartReplies()}
            className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-50 cursor-pointer disabled:opacity-50"
          >
            {aiBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3 text-amber-700" />}
            {t('اقترح رداً ذكياً ✨', 'Suggest Smart Reply ✨')}
          </button>
        </div>

        {aiReplies.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {aiReplies.map((s, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setBody(s)}
                className="rounded-xl border border-stone-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-800 hover:border-amber-500 hover:bg-amber-50 text-start cursor-pointer"
              >
                {s}
              </button>
            ))}
          </div>
        )}
      </div>

      {replyTo && (
        <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-1.5 text-[11px] font-bold text-amber-900">
          <span className="flex items-center gap-1.5">
            <CornerDownRight className="h-3.5 w-3.5 text-amber-700" />
            {t('الرد على:', 'Replying to:')} {replyTo.name}
          </span>
          <button
            type="button"
            onClick={() => setReplyTo(null)}
            className="text-stone-500 hover:text-stone-800 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Comment Input */}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (body.trim()) void add();
        }}
      >
        <input
          className={`${inputClass} rounded-full text-xs py-2 bg-white`}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={2000}
          placeholder={
            replyTo
              ? t(`اكتب رداً على ${replyTo.name}…`, `Write a reply to ${replyTo.name}…`)
              : t('اكتب تعليقاً أو رأياً عطرياً…', 'Write a comment…')
          }
        />
        <Btn type="submit" small busy={busy} disabled={!body.trim()} className="rounded-full">
          <Send className="h-3.5 w-3.5" />
        </Btn>
      </form>
    </div>
  );
}

/* ------------------------------------------------- People Panel (Right Sidebar) ------------------------------------------------- */

export function PeoplePanel({
  lang,
  go,
  toast,
  onOpenMessenger,
}: {
  lang: Lang;
  go: Go;
  toast: (s: string) => void;
  onOpenMessenger?: (userId: string) => void;
}) {
  const t = tx(lang);
  const friends = useLoad(() =>
    cx<{ friends: PublicUser[]; incoming: PublicUser[]; outgoing: PublicUser[] }>('/community/friends')
  );
  const suggestions = useLoad(() => cx<PublicUser[]>('/community/people/suggestions'));
  const upcomingEvents = useLoad(() => cx<CommunityEvent[]>('/community/events'));
  const trendingTopics = useLoad(() => cx<DiscussionThread[]>('/community/discussions'));
  const matchmaking = useLoad(
    () => cx<AiMatchmakingResult>(`/community/ai/matchmaking?lang=${lang}`),
    [lang]
  );
  const [q, setQ] = useState('');
  const [found, setFound] = useState<PublicUser[] | null>(null);

  useEffect(() => {
    if (q.trim().length < 2) {
      setFound(null);
      return;
    }
    const id = setTimeout(() => {
      void cx<PublicUser[]>(`/community/people?q=${encodeURIComponent(q.trim())}`)
        .then(setFound)
        .catch(() => setFound([]));
    }, 300);
    return () => clearTimeout(id);
  }, [q]);

  const act = async (fn: () => Promise<unknown>, done: string) => {
    try {
      await fn();
      toast(done);
      void friends.reload(true);
      void suggestions.reload(true);
      void matchmaking.reload(true);
      void pulseNow();
    } catch (e) {
      toast(errorText(e, lang));
    }
  };

  return (
    <>
      {/* People Search */}
      <Card className="p-3.5">
        <div className="relative">
          <Search className="absolute inset-y-0 start-3 my-auto h-4 w-4 text-stone-400" />
          <input
            className={`${inputClass} ps-9 py-2 text-xs`}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('ابحث عن صناع العطور بالاسم أو المعرف…', 'Search perfumers…')}
          />
        </div>
        {found && (
          <div className="mt-3 space-y-2 max-h-60 overflow-y-auto">
            {found.length ? (
              found.map((u) => <PersonRow key={u.id} u={u} lang={lang} go={go} />)
            ) : (
              <p className="text-xs text-stone-500 py-2 text-center">{t('لا توجد نتائج', 'No results')}</p>
            )}
          </div>
        )}
      </Card>

      {/* AI Artisan Matchmaking Card */}
      {Boolean(matchmaking.data?.matches?.length) && (
        <Card className="p-4 space-y-3 border-amber-200 bg-amber-50/35">
          <div className="flex items-center justify-between border-b border-amber-200/60 pb-2">
            <h3 className="font-bold text-xs text-amber-950 flex items-center gap-1.5">
              <Compass className="h-4 w-4 text-amber-700" />
              {t('توافق الأنوف العطرية ✨', 'AI Olfactory Matchmaking ✨')}
            </h3>
            <span className="text-[10px] font-bold text-amber-800">{t('شاهين', 'Sham')}</span>
          </div>

          <div className="space-y-2.5">
            {matchmaking.data!.matches.slice(0, 3).map((m) => (
              <div key={m.user.id} className="rounded-xl border border-amber-200/70 bg-white p-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <PersonRow u={m.user} lang={lang} go={go} />
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Btn
                      small
                      variant="soft"
                      title={t('إضافة صديق', 'Add friend')}
                      onClick={() =>
                        void act(
                          () => cx(`/community/friends/${m.user.id}`, { body: {} }),
                          t('تم إرسال طلب الصداقة ✨', 'Request sent ✨')
                        )
                      }
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                    </Btn>
                    {onOpenMessenger && (
                      <Btn
                        small
                        variant="ghost"
                        title={t('مراسلة', 'Message')}
                        onClick={() => onOpenMessenger(m.user.id)}
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                      </Btn>
                    )}
                  </div>
                </div>
                <p className="text-[11px] leading-snug text-stone-700">{m.reason}</p>
                {m.sharedInterests.length > 0 && (
                  <p className="text-[10px] font-semibold text-amber-900">
                    {m.sharedCircle} · {m.sharedInterests.slice(0, 3).join(' · ')}
                  </p>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Online Contacts & Friends */}
      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-stone-100 pb-2">
          <h3 className="font-bold text-xs text-stone-900 flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-600" />
            {t('جهات الاتصال المتصلة الآن', 'Contacts Online')}
          </h3>
          <span className="text-[11px] font-semibold text-stone-400 tabular-nums">
            {(friends.data?.friends || []).filter((f) => f.online).length || (friends.data?.friends.length || 0)}
          </span>
        </div>

        <div className="space-y-2">
          {!friends.data?.friends.length ? (
            <p className="text-xs text-stone-500 py-2">
              {t('أضف أصدقاء لتراهم متصلين وتتواصل معهم فوراً.', 'Add friends to see them online.')}
            </p>
          ) : (
            friends.data.friends.slice(0, 8).map((u) => (
              <div
                key={u.id}
                className="flex items-center justify-between gap-2 p-1.5 rounded-xl hover:bg-stone-50 transition cursor-pointer"
                onClick={() => (onOpenMessenger ? onOpenMessenger(u.id) : go(`messenger`))}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span className="relative">
                    <Avatar user={u} size={34} />
                    <span className={`absolute bottom-0 end-0 h-2.5 w-2.5 rounded-full border border-white ${u.online ? 'bg-emerald-600' : 'bg-stone-300'}`} />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-stone-900">{u.name}</p>
                    <p className="truncate text-[10px] text-stone-400">@{u.handle}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void act(
                        () => cx(`/community/poke/${u.id}`, { body: {} }),
                        t(`أرسلت تحية عطرية لـ ${u.name} 👋`, `Waved at ${u.name} 👋`)
                      );
                    }}
                    className="rounded-full p-1.5 text-stone-400 hover:bg-amber-100 hover:text-amber-900 cursor-pointer text-xs"
                    title={t('إرسال تحية (نكز)', 'Wave / Poke')}
                  >
                    👋
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (onOpenMessenger) onOpenMessenger(u.id);
                      else go('messenger');
                    }}
                    className="rounded-full p-1.5 text-stone-400 hover:bg-amber-100 hover:text-amber-900 cursor-pointer"
                    title={t('محادثة ماسنجر سريعة', 'Instant Chat')}
                  >
                    <MessageCircle className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </Card>

      {/* Upcoming Community Events Widget */}
      {Boolean(upcomingEvents.data?.length) && (
        <Card className="p-4 space-y-2.5">
          <div className="flex items-center justify-between border-b border-stone-100 pb-2">
            <h3 className="font-bold text-xs text-stone-900 flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-amber-700" />
              {t('الفعاليات القادمة', 'Upcoming Events')}
            </h3>
            <button
              type="button"
              onClick={() => go('events')}
              className="text-[10px] font-bold text-amber-800 hover:underline cursor-pointer"
            >
              {t('كل الفعاليات', 'See all')}
            </button>
          </div>
          <div className="space-y-2">
            {upcomingEvents.data!.slice(0, 2).map((ev) => (
              <button
                key={ev.id}
                type="button"
                onClick={() => go('events')}
                className="flex w-full items-center gap-2.5 rounded-xl border border-stone-100 bg-stone-50/70 p-2 text-start hover:border-amber-300 hover:bg-amber-50/30 transition cursor-pointer"
              >
                <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-xl bg-amber-900 text-amber-100">
                  <span className="text-[9px] font-bold uppercase">
                    {new Date(ev.startsAt).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', { month: 'short' })}
                  </span>
                  <span className="text-xs font-black tabular-nums leading-none">
                    {new Date(ev.startsAt).getDate()}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-stone-900">{ev.title}</p>
                  <p className="truncate text-[10px] text-stone-500">
                    {ev.isOnline ? t('بث مباشر أونلاين', 'Live Online') : ev.location} · {ev.goingCount}{' '}
                    {t('حاضر', 'going')}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </Card>
      )}

      {/* Friend Requests */}
      {!!friends.data?.incoming.length && (
        <Card className="p-4 border-amber-300 bg-amber-50/30">
          <p className="mb-3 font-bold text-xs text-amber-950 flex items-center justify-between">
            <span>{t('طلبات الصداقة الواردة', 'Friend requests')}</span>
            <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white tabular-nums">
              {friends.data.incoming.length}
            </span>
          </p>
          <div className="space-y-3">
            {friends.data.incoming.map((u) => (
              <div key={u.id} className="space-y-2 rounded-xl bg-white p-2.5 border border-amber-200">
                <PersonRow u={u} lang={lang} go={go} />
                <div className="flex gap-2 pt-1">
                  <Btn
                    small
                    className="flex-1 text-[11px]"
                    onClick={() =>
                      void act(
                        () => cx(`/community/friends/${u.id}`, { body: {} }),
                        t('أصبحتم أصدقاء الآن 🎉', 'You are now friends 🎉')
                      )
                    }
                  >
                    <Check className="h-3.5 w-3.5" />
                    {t('قبول', 'Accept')}
                  </Btn>
                  <Btn
                    small
                    variant="ghost"
                    className="flex-1 text-[11px]"
                    onClick={() =>
                      void act(
                        () => cx(`/community/friends/${u.id}`, { method: 'DELETE' }),
                        t('تم رفض الطلب', 'Declined')
                      )
                    }
                  >
                    {t('رفض', 'Decline')}
                  </Btn>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Trending Salon Topics */}
      <Card className="p-4 space-y-2.5">
        <div className="flex items-center justify-between border-b border-stone-100 pb-2">
          <h3 className="font-bold text-xs text-stone-900 flex items-center gap-1.5">
            <Flame className="h-3.5 w-3.5 text-amber-700" />
            {t('المناقشات الرائجة في الصالون', 'Trending Salon Topics')}
          </h3>
          <button
            type="button"
            onClick={() => go('discussions')}
            className="text-[10px] font-bold text-amber-800 hover:underline cursor-pointer"
          >
            {t('عرض الكل', 'View all')}
          </button>
        </div>

        <div className="space-y-2 text-xs">
          {trendingTopics.loading ? (
            <Spinner />
          ) : !trendingTopics.data?.length ? (
            <p className="text-[11px] text-stone-400 py-2 text-center">
              {t('لا توجد مناقشات بعد', 'No salon discussions yet')}
            </p>
          ) : (
            [...trendingTopics.data]
              .sort((a, b) => (b.upvotes + b.repliesCount * 2) - (a.upvotes + a.repliesCount * 2))
              .slice(0, 3)
              .map((topic) => (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => go('discussions')}
                  className="block w-full text-start p-2 rounded-xl hover:bg-stone-50 transition cursor-pointer space-y-0.5"
                >
                  <p className="font-bold text-stone-900 line-clamp-1">{topic.title}</p>
                  <p className="text-[10px] text-stone-400 flex items-center justify-between tabular-nums">
                    <span>#{topic.tags[0] || topic.category}</span>
                    <span>{topic.repliesCount} {t('ردود', 'replies')}</span>
                  </p>
                </button>
              ))
          )}
        </div>
      </Card>

      {/* People You May Know */}
      <Card className="p-4 space-y-3">
        <p className="font-bold text-xs text-stone-900">
          {t('صناع عطور قد تعرفهم', 'Perfumers you may know')}
        </p>
        {suggestions.loading ? (
          <Spinner />
        ) : !suggestions.data?.length ? (
          <p className="text-xs text-stone-500">
            {t('ستظهر الاقتراحات مع توسع مجتمع صانعي العطور.', 'Suggestions will appear.')}
          </p>
        ) : (
          <div className="space-y-2.5">
            {suggestions.data.slice(0, 5).map((u) => (
              <div key={u.id} className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <PersonRow u={u} lang={lang} go={go} />
                </div>
                <Btn
                  small
                  variant="soft"
                  onClick={() =>
                    void act(
                      () => cx(`/community/friends/${u.id}`, { body: {} }),
                      t('تم إرسال طلب الصداقة ✨', 'Request sent ✨')
                    )
                  }
                >
                  <UserPlus className="h-3.5 w-3.5" />
                </Btn>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Featured Perfume House Spotlight */}
      <Card className="overflow-hidden border-amber-300 bg-gradient-to-br from-amber-950 to-stone-900 p-4 text-white">
        <span className="text-[10px] font-bold text-amber-300">
          {t('عطر الأسبوع المختار من دار شام', 'Curated Creation of the Week')}
        </span>
        <h4 className="mt-1 text-sm font-bold text-white">«سلطان العود والباتشولي الملكي»</h4>
        <p className="mt-1 text-[11px] leading-relaxed text-stone-300">
          {t(
            'تركيبة ملكية تعتمد على العود الكمبودي المعتق والباتشولي بتركيز 28% Extrait de Parfum.',
            'Royal formulation with aged Cambodian oud & Indonesian patchouli at 28% Extrait.'
          )}
        </p>
        <button
          type="button"
          onClick={() => go('stores')}
          className="mt-3 flex items-center gap-1.5 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-500 cursor-pointer"
        >
          <Store className="h-3.5 w-3.5" />
          {t('استكشف في متجر الدار', 'View in Store')}
        </button>
      </Card>
    </>
  );
}

export function PersonRow({ u, lang, go }: { u: PublicUser; lang: Lang; go: Go }) {
  const t = tx(lang);
  return (
    <button
      type="button"
      onClick={() => go(`u/${u.handle}`)}
      className="flex w-full min-w-0 items-center gap-2.5 text-start cursor-pointer group"
    >
      <Avatar user={u} size={38} />
      <span className="min-w-0">
        <span className="block truncate text-xs font-bold text-stone-900 group-hover:text-amber-800">
          {u.name}
        </span>
        <span className="block truncate text-[10px] text-stone-500">
          @{u.handle}
          {u.mutual ? ` · ${u.mutual} ${t('صديق مشترك', 'mutual')}` : ''}
          {u.merchant ? ` · ${u.merchant.storeName}` : ''}
        </span>
      </span>
    </button>
  );
}

/* ------------------------------------------------- Friends Page ------------------------------------------------- */

export function FriendsPage({
  lang,
  go,
  toast,
  onOpenMessenger,
}: Omit<Props, 'session'>) {
  const t = tx(lang);
  const { data, loading, reload } = useLoad(() =>
    cx<{ friends: PublicUser[]; incoming: PublicUser[]; outgoing: PublicUser[] }>('/community/friends')
  );
  const blocked = useLoad(() => cx<PublicUser[]>('/community/blocks'));

  if (loading) return <Spinner />;

  const section = (
    title: string,
    list: PublicUser[],
    extra: (u: PublicUser) => React.ReactNode
  ) => (
    <Card className="p-4 space-y-3">
      <div className="flex items-center justify-between border-b border-stone-100 pb-2">
        <h3 className="font-black text-sm text-stone-900">
          {title} ({list.length})
        </h3>
      </div>
      {!list.length ? (
        <p className="text-xs text-stone-400 py-3 text-center">—</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {list.map((u) => (
            <div
              key={u.id}
              className="flex items-center justify-between gap-2.5 rounded-2xl border border-stone-100 bg-stone-50/50 p-2.5 hover:bg-white transition"
            >
              <div className="min-w-0 flex-1">
                <PersonRow u={u} lang={lang} go={go} />
              </div>
              {extra(u)}
            </div>
          ))}
        </div>
      )}
    </Card>
  );

  const act = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      void reload(true);
      void blocked.reload(true);
      void pulseNow();
    } catch (e) {
      toast(errorText(e, lang));
    }
  };

  return (
    <div className="space-y-4">
      {section(t('طلبات الصداقة الواردة', 'Incoming requests'), data?.incoming || [], (u) => (
        <div className="flex gap-1">
          <Btn
            small
            onClick={() =>
              void act(() => cx(`/community/friends/${u.id}`, { body: {} }))
            }
          >
            <UserCheck className="h-3.5 w-3.5" />
          </Btn>
          <Btn
            small
            variant="ghost"
            onClick={() =>
              void act(() => cx(`/community/friends/${u.id}`, { method: 'DELETE' }))
            }
          >
            <X className="h-3.5 w-3.5" />
          </Btn>
        </div>
      ))}

      {section(t('أصدقاء المنصة', 'Platform Friends'), data?.friends || [], (u) => (
        <div className="flex gap-1">
          <Btn
            small
            variant="soft"
            onClick={() => {
              if (onOpenMessenger) onOpenMessenger(u.id);
              else void act(async () => {
                const { id } = await cx<{ id: string }>('/community/chats/direct', {
                  body: { userId: u.id },
                });
                go(`messenger/${id}`);
              });
            }}
          >
            <MessageCircle className="h-4 w-4" />
          </Btn>
        </div>
      ))}

      {section(t('طلبات أرسلتها', 'Sent requests'), data?.outgoing || [], (u) => (
        <Btn
          small
          variant="ghost"
          onClick={() =>
            void act(() => cx(`/community/friends/${u.id}`, { method: 'DELETE' }))
          }
        >
          <X className="h-4 w-4" />
        </Btn>
      ))}

      {section(t('المحظورون', 'Blocked'), blocked.data || [], (u) => (
        <Btn
          small
          variant="ghost"
          onClick={() =>
            void act(() => cx(`/community/blocks/${u.id}`, { method: 'DELETE' }))
          }
        >
          {t('إلغاء الحظر', 'Unblock')}
        </Btn>
      ))}
    </div>
  );
}

/* ------------------------------------------------- Notifications Page ------------------------------------------------- */

export function NotificationsPage({ lang, go }: { lang: Lang; go: Go }) {
  const t = tx(lang);
  const { data, loading } = useLoad(() => cx<Notification[]>('/community/notifications'));

  useEffect(() => {
    void cx('/community/notifications/read', { body: {} })
      .then(() => pulseNow())
      .catch(() => {});
  }, []);

  const text = (n: Notification) => {
    const who = n.actor?.name || t('الإدارة', 'The administration');
    const map: Record<string, [string, string, string?]> = {
      friend_request: [`${who} أرسل لك طلب صداقة`, `${who} sent you a friend request`, n.actor ? `u/${n.actor.handle}` : 'friends'],
      friend_accepted: [`${who} قبل طلب صداقتك 🎉`, `${who} accepted your friend request 🎉`, n.actor ? `u/${n.actor.handle}` : 'friends'],
      reaction: [`${who} تفاعل مع منشورك العطري ✨`, `${who} reacted to your post ✨`, ''],
      comment: [`${who} علّق على منشورك 💬`, `${who} commented on your post 💬`, ''],
      comment_reply: [`${who} ردّ على تعليقك ↩️`, `${who} replied to your comment ↩️`, ''],
      comment_like: [`أُعجب ${who} بتعليقك ❤️`, `${who} liked your comment ❤️`, ''],
      share: [`${who} أعاد مشاركة منشورك العطري 🔄`, `${who} shared your post 🔄`, ''],
      tag: [`أشار ${who} إليك في منشور جديد 🏷️`, `${who} tagged you in a post 🏷️`, ''],
      poke: [`${who} أرسل لك تحية عطرية سريعة 👋`, `${who} waved at you 👋`, n.actor ? `u/${n.actor.handle}` : ''],
      story_reaction: [`تفاعل ${who} مع قصتك العطرية ✨`, `${who} reacted to your story ✨`, ''],
      group_join: [`انضم ${who} إلى مجموعتك في مجتمع شام 👥`, `${who} joined your group 👥`, n.ref ? `groups/${n.ref}` : 'groups'],
      event_rsvp: [`أكد ${who} حضوره لفعاليتك 📅`, `${who} RSVPed to your event 📅`, 'events'],
      discussion_reply: [`${who} أضاف رداً على موضوعك في الصالون 💬`, `${who} replied to your salon discussion 💬`, 'discussions'],
      order_paid: ['طلب جديد مدفوع في متجرك 🎉', 'A new paid order in your store 🎉', 'merchant/orders'],
      merchant_approved: ['تمت الموافقة على متجرك — مبروك! 🎉', 'Your store was approved 🎉', 'merchant'],
      merchant_rejected: ['الإدارة طلبت تعديلات على ملف متجرك', 'The administration asked for changes', 'merchant'],
      merchant_suspended: ['تم إيقاف متجرك مؤقتاً', 'Your store was suspended', 'merchant'],
      product_approved: ['تم نشر منتجك في المتجر ✅', 'Your product is live ✅', 'merchant/products'],
      product_rejected: ['منتجك يحتاج مراجعة', 'Your product needs changes', 'merchant/products'],
      order_shipped: [`طلبك ${n.ref} تم شحنه 🚚`, `Your order ${n.ref} shipped 🚚`, 'me/orders'],
      order_delivered: [`طلبك ${n.ref} تم تسليمه بنجاح ✅`, `Your order was delivered ✅`, 'me/orders'],
      order_cancelled: [`طلبك ${n.ref} تم إلغاؤه`, `Your order was cancelled`, 'me/orders'],
    };
    return map[n.kind] || [n.kind, n.kind, ''];
  };

  return (
    <Card className="divide-y divide-stone-100 shadow-sm border-stone-200">
      <div className="flex items-center gap-2 p-4 font-black text-stone-900">
        <Bell className="h-5 w-5 text-amber-600" />
        <span>{t('مركز الإشعارات والتنبيهات', 'Notifications Center')}</span>
      </div>
      {loading ? (
        <Spinner />
      ) : !data?.length ? (
        <Empty title={t('لا توجد إشعارات جديدة', 'No notifications')} />
      ) : (
        data.map((n) => {
          const [ar, en, route] = text(n);
          return (
            <button
              key={n.id}
              type="button"
              onClick={() => route && go(route)}
              className={`flex w-full items-center gap-3 p-4 text-start hover:bg-stone-50 cursor-pointer ${
                n.read ? '' : 'bg-amber-50/60'
              }`}
            >
              {n.actor ? (
                <Avatar user={n.actor} size={40} />
              ) : (
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-lg">
                  🔔
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block text-xs sm:text-sm font-semibold text-stone-800">
                  {lang === 'ar' ? ar : en}
                </span>
                <span className="text-[11px] text-stone-400">{timeAgo(n.createdAt, lang)}</span>
              </span>
              {!n.read && <span className="h-2.5 w-2.5 rounded-full bg-amber-600" />}
            </button>
          );
        })
      )}
    </Card>
  );
}
