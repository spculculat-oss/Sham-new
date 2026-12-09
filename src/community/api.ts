/**
 * «مجتمع شام» in the browser: the session token and every call to /api/community.
 * The token is the only thing kept on the device (no password, no private data); the server holds the
 * account, encrypted. Pages (GitHub) and Vercel use the same API through apiUrl().
 */
import { apiUrl, isStaticHosting } from '../utils/api';

export const SESSION_KEY = 'sham_community_session_v1';

export class CommunityApiError extends Error {
  constructor(public status: number, public code: string, public field?: string) { super(code); }
}

export function getSessionToken(): string {
  try { return localStorage.getItem(SESSION_KEY) || ''; } catch { return ''; }
}
export function setSessionToken(token: string) {
  try { if (token) localStorage.setItem(SESSION_KEY, token); else localStorage.removeItem(SESSION_KEY); } catch { /* storage blocked */ }
  window.dispatchEvent(new Event('sham-community-session'));
}

type Body = Record<string, unknown> | unknown[] | undefined;

export async function cx<T>(path: string, init: { method?: string; body?: Body; signal?: AbortSignal; timeoutMs?: number; token?: string } = {}): Promise<T> {
  if (isStaticHosting) throw new CommunityApiError(503, 'COMMUNITY_NOT_CONFIGURED');
  const token = init.token ?? getSessionToken();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), init.timeoutMs ?? 30_000);
  init.signal?.addEventListener('abort', () => controller.abort(), { once: true });
  try {
    const response = await fetch(apiUrl(`/api${path}` as `/api/${string}`), {
      method: init.method || (init.body !== undefined ? 'POST' : 'GET'),
      headers: { ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: controller.signal,
    });
    const data = (response.headers.get('content-type') || '').includes('application/json') ? await response.json() : null;
    if (!response.ok) {
      if (response.status === 401 && token && !path.startsWith('/community/auth/')) setSessionToken('');
      throw new CommunityApiError(response.status, data?.code || 'HTTP_ERROR', data?.code === 'INVALID_FIELD' ? data?.error : undefined);
    }
    return data as T;
  } catch (error) {
    if (error instanceof CommunityApiError) throw error;
    throw new CommunityApiError(0, controller.signal.aborted ? 'TIMEOUT' : 'NETWORK');
  } finally {
    clearTimeout(timer);
  }
}

/* --------------------------------------------- types --------------------------------------------- */

export interface PublicUser {
  id: string; handle: string; name: string; avatar: string | null; cover?: string | null; bio: string; country: string; craftLevel: string; role: string;
  merchant?: { slug: string; storeName: string } | null; online: boolean; lastSeen: string; createdAt?: string | null; mutual?: number;
}
export interface Me {
  id: string; handle: string; name: string; email: string; role: 'user' | 'merchant'; status: string; country: string; lang: string;
  craftLevel: string; bio: string; avatar: string | null; cover?: string | null; private: { phone?: string; city?: string; address?: string }; createdAt: string;
  merchant: { slug: string; storeName: string; status: 'pending' | 'approved' | 'suspended' | 'rejected'; note: string } | null;
  counts: { recipes: number; friends: number; orders: number; posts: number };
}
export interface TaggedPerson {
  id: string;
  name: string;
  handle: string;
}
export interface SharedPostEmbed {
  id: string;
  body: string;
  image: string | null;
  location?: string;
  bgStyle?: string;
  createdAt: string;
  author: PublicUser;
  recipe: { id: string; title: string; data: Record<string, unknown> } | null;
}
export interface Post {
  id: string; body: string; image: string | null; visibility: 'public' | 'friends'; createdAt: string; editedAt: string | null;
  author: PublicUser; mine: boolean; comments: number; shareCount?: number;
  reactions: Record<string, number>; myReaction: string | null;
  pollVotes?: Record<string, number>; myPollVote?: number | null; bookmarked?: boolean;
  location?: string; bgStyle?: string; pinned?: boolean; taggedUsers?: TaggedPerson[];
  group?: { id: string; name: string; privacy: 'public' | 'closed' } | null;
  sharedPostId?: string | null;
  sharedPost?: SharedPostEmbed | null;
  recipe: { id: string; title: string; data: Record<string, unknown> } | null;
}
export interface StoryRecord {
  id: string;
  title: string;
  caption: string;
  image: string;
  scentTag: string;
  bgStyle: string;
  createdAt: string;
  expiresAt: string;
  user: PublicUser;
  mine: boolean;
  views: number;
  viewedByMe: boolean;
  myReaction: string;
  reactions: Record<string, number>;
}
export interface CommunityGroup {
  id: string;
  name: string;
  description: string;
  category: string;
  privacy: 'public' | 'closed';
  cover: string;
  createdAt: string;
  memberCount: number;
  postCount: number;
  joined: boolean;
  myRole: 'admin' | 'member' | null;
  mine: boolean;
  creator: PublicUser | null;
}
export interface GroupDetail {
  group: CommunityGroup;
  locked: boolean;
  members: (PublicUser & { groupRole?: string })[];
  posts: Post[];
}
export interface CommunityEvent {
  id: string;
  title: string;
  description: string;
  location: string;
  isOnline: boolean;
  startsAt: string;
  cover: string;
  category: string;
  createdAt: string;
  goingCount: number;
  interestedCount: number;
  myRsvp: 'going' | 'interested' | null;
  mine: boolean;
  creator: PublicUser;
}
export interface AiComposeResult {
  result: string;
  hashtags: string[];
  pollSuggestion?: { question: string; options: string[] };
  storyMeta?: { title: string; scentTag: string; caption: string };
  suggestedCircle?: string;
}
export interface AiPostAnalysis {
  summary: string;
  circle: string;
  detectedNotes: { top: string[]; heart: string[]; base: string[] };
  craftTip: string;
  suggestedReplies: string[];
}
export interface AiReplyAssistResult {
  suggestions: string[];
  polishedDraft?: string;
  summary?: string;
}
export interface AiSearchResult {
  answer: string;
  posts: Post[];
  people: PublicUser[];
  recipes: { id: string; title: string; ownerName: string; ownerHandle: string }[];
  relatedTags: string[];
}
export interface AiMatchItem {
  user: PublicUser;
  sharedInterests: string[];
  reason: string;
  sharedCircle: string;
}
export interface AiMatchmakingResult {
  matches: AiMatchItem[];
  circleSpotlights: { id: string; nameAr: string; nameEn: string; reason: string }[];
}
export interface AiProfileInsight {
  headline: string;
  summary: string;
  topNotes: string[];
  collabIdea: string;
}
export interface Comment {
  id: string;
  parentId?: string | null;
  body: string;
  createdAt: string;
  author: PublicUser;
  mine: boolean;
  likes?: number;
  likedByMe?: boolean;
}
export interface Notification { id: string; kind: string; ref: string; createdAt: string; read: boolean; actor: PublicUser | null }
export interface Recipe { id: string; title: string; data: Record<string, any>; notes: string; visibility: 'private' | 'friends' | 'public'; createdAt: string; updatedAt: string }
export interface Learning { itemId: string; kind: string; title: string; progress: number; updatedAt: string }
export interface Order {
  id: string; number: string; status: string; createdAt: string; country: string; items: { sku: string; name: string; qty: number; image?: string; unit?: number }[];
  total?: number; amount?: number; currency: string; store?: string;
}
export interface Pulse { messages: number; notifications: number; requests: number; lastAt: string | null; serverTime: string }
export interface ChatSummary {
  id: string; kind: 'direct' | 'group' | 'live'; title: string; topic?: string; isOpenLounge?: boolean;
  linkedGroupId?: string | null; linkedEventId?: string | null; memberCount?: number;
  muted: boolean; unread: number; lastAt: string; members: PublicUser[]; typing: string[];
  last: { kind: string; text: string; mine: boolean; deleted: boolean; at: string } | null;
}
export interface LiveLounge {
  id: string;
  title: string;
  topic: string;
  joined: boolean;
  memberCount: number;
  activeOnline: number;
  lastAt: string | null;
  host: PublicUser | null;
  last: { kind: string; text: string; deleted: boolean; at: string } | null;
}
export interface Message {
  id: string; kind: 'text' | 'image' | 'voice' | 'recipe' | 'system'; senderId: string; mine: boolean; createdAt: string; editedAt: string | null; deleted: boolean;
  text: string; attachment: string | null; replyTo: { id: string; senderId: string; kind: string; text: string } | null;
  reactions: Record<string, number>; myReaction: string | null;
}
export interface ChatView {
  conversation: {
    id: string; kind: 'direct' | 'group' | 'live'; title: string; topic?: string; isOpenLounge?: boolean;
    linkedGroupId?: string | null; linkedEventId?: string | null; pinnedMessage?: Message | null; muted: boolean;
  };
  members: (PublicUser & { role: string; lastReadAt: string; typing: boolean })[];
  messages: Message[]; serverTime: string;
}
export interface DiscussionReply {
  id: string;
  author: PublicUser;
  mine: boolean;
  content: string;
  upvotes: number;
  userVoted: boolean;
  isAccepted: boolean;
  createdAt: string;
}
export interface DiscussionThread {
  id: string;
  author: PublicUser;
  mine: boolean;
  category: string;
  categoryName: { ar: string; en: string };
  title: string;
  content: string;
  tags: string[];
  upvotes: number;
  userVoted: boolean;
  repliesCount: number;
  solved: boolean;
  pinned: boolean;
  createdAt: string;
  replies: DiscussionReply[];
}
export interface MerchantFile {
  slug: string; storeName: string; about: string; logo: string | null; country: string; currency: string; status: string; note: string;
  legal: Record<string, string>; payout: Record<string, string>; createdAt: string; reviewedAt: string | null;
  stats: { products: number; published: number; pending: number; orders: number; earnings: number };
}
export interface MerchantProduct {
  id: string; name: string; description: string; category: string; images: string[]; price: number; currency: string; stock: number;
  status: 'pending' | 'approved' | 'rejected' | 'paused'; reviewNote: string; createdAt: string; updatedAt: string; source?: { links: string[]; notes: string };
}
export interface StoreSummary { slug: string; name: string; about: string; logo: string | null; country: string; products: number }
export interface StoreProduct { sku: string; id: string; name: string; description: string; category: string; images: string[]; priceEgp: number; inStock: boolean; store?: { slug: string; name: string } }
export interface StorePage { store: { slug: string; name: string; about: string; logo: string | null; country: string; since: string }; products: StoreProduct[] }
export interface AuthResult { token: string; expiresAt: string; me: Me }

/* -------------------------------------------- helpers -------------------------------------------- */

/** Compresses a canvas to a JPEG data URL guaranteed to stay within `maxKb` (server limits: 250 KB avatar, 450 KB cover/post). */
export function compressCanvasToLimit(sourceCanvas: HTMLCanvasElement, maxKb = 420, initialQuality = 0.84): string {
  const maxChars = Math.max(20, maxKb) * 1350;
  let canvas = sourceCanvas;
  const qualities = [initialQuality, 0.74, 0.64, 0.52, 0.4];

  for (let pass = 0; pass < 4; pass++) {
    for (const q of qualities) {
      const out = canvas.toDataURL('image/jpeg', q);
      if (out.length <= maxChars) return out;
    }
    const nextW = Math.max(160, Math.round(canvas.width * 0.76));
    const nextH = Math.max(120, Math.round(canvas.height * 0.76));
    if (nextW === canvas.width && nextH === canvas.height) break;
    const scaled = document.createElement('canvas');
    scaled.width = nextW;
    scaled.height = nextH;
    const ctx = scaled.getContext('2d');
    if (!ctx) break;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, nextW, nextH);
    ctx.drawImage(canvas, 0, 0, nextW, nextH);
    canvas = scaled;
  }
  return canvas.toDataURL('image/jpeg', 0.35);
}

/** Resizes a picture in the browser before upload (JPEG, longest side `max`), fitting inside `maxKb` so uploads never hit 400/413 limits. */
export function resizeImage(file: File, max = 1280, quality = 0.82, maxKb = 420): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith('image/')) {
      reject(new CommunityApiError(400, 'INVALID_IMAGE'));
      return;
    }
    if (file.size > 30 * 1024 * 1024) {
      reject(new CommunityApiError(413, 'TOO_LARGE'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new CommunityApiError(400, 'INVALID_IMAGE'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new CommunityApiError(400, 'INVALID_IMAGE'));
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h) {
          reject(new CommunityApiError(400, 'INVALID_IMAGE'));
          return;
        }
        const scale = Math.min(1, max / Math.max(w, h));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const c2d = canvas.getContext('2d');
        if (!c2d) {
          reject(new CommunityApiError(400, 'INVALID_IMAGE'));
          return;
        }
        c2d.fillStyle = '#fff';
        c2d.fillRect(0, 0, canvas.width, canvas.height);
        c2d.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(compressCanvasToLimit(canvas, maxKb, quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(blob);
  });
}
