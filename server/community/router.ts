/**
 * «مجتمع شام» HTTP API.
 *
 *   /api/community/*        members (Bearer session token): accounts, portals, social, messenger
 *   /api/community/stores*  public store pages (published products only, no source links, no contacts)
 *   /api/admin/community/*  the administration (Bearer SHAM_ADMIN_TOKEN): everything, decrypted, audited
 *
 * Needs one server setting — a PostgreSQL database (Vercel → Storage → Neon → Connect adds DATABASE_URL).
 * SHAM_DATA_KEY is optional: without it the server creates its own data key in the database; set it later to
 * wrap that key (see loadDataKey). Without a database the API answers 503 COMMUNITY_NOT_CONFIGURED and the site
 * keeps its local accounts.
 */
import express from 'express';
import { timingSafeEqual } from 'node:crypto';
import { RateLimiter, clientKey } from '../core/rateLimit';
import type { FxTable } from '../../src/utils/pricing';
import { Vault } from './crypto';
import { DataKeyError, connectPglite, connectPostgres, databaseErrorKind, databaseHints, findDatabase, loadDataKey, migrate, type KeyMode, type Sql } from './db';
import * as svc from './service';
import * as social from './social';
import * as chat from './messenger';
import * as admin from './admin';
import * as communityAi from './ai';
import type { EngineId } from '../core/types';
import { seedCommunity } from './seed';

type Env = Record<string, string | undefined>;
type Handler = (req: express.Request, res: express.Response) => Promise<unknown>;

export interface CommunityOptions {
  env?: Env;
  /** Tests / local dev: an already-connected database. */
  sql?: Sql;
  fx?: () => Promise<FxTable>;
}

export interface Community {
  /** The context when the database and key are configured (connects and migrates once). */
  ready(): Promise<svc.Ctx | undefined>;
  status(): Promise<{
    enabled: boolean; reason?: 'database' | 'key' | 'error'; store?: string; keyMode?: KeyMode;
    /** The setting the database came from (name only), or — when none — the database-looking setting names found. */
    databaseVar?: string; found?: string[]; errorKind?: ReturnType<typeof databaseErrorKind>; vercelEnv?: string;
  }>;
  /** The signed-in member of a request (for the checkout), if any. */
  userFrom(req: express.Request): Promise<svc.SessionUser | undefined>;
}

export function createCommunity(options: CommunityOptions = {}): Community {
  const env = options.env || process.env;
  let ctx: Promise<svc.Ctx | undefined> | undefined;
  let reason: 'database' | 'key' | 'error' | undefined;
  let keyMode: KeyMode | undefined;
  let databaseVar: string | undefined;
  let errorKind: ReturnType<typeof databaseErrorKind> | undefined;
  const ready = () => (ctx ||= (async () => {
    const key = env.SHAM_DATA_KEY?.trim() || '';
    let sql = options.sql;
    if (!sql) {
      const db = findDatabase(env);
      databaseVar = db.name;
      if (db.url) sql = await connectPostgres(db.url);
      else if (env.SHAM_COMMUNITY_DEV_DB && !env.VERCEL && !env.SHAM_SERVERLESS) {
        try {
          const dataDir = env.SHAM_COMMUNITY_DEV_DB !== 'memory' ? env.SHAM_COMMUNITY_DEV_DB : undefined;
          sql = await connectPglite(dataDir);
        } catch (e) {
          console.error('[community] pglite fallback failed:', e);
        }
      }
    }
    if (!sql) { reason = 'database'; return undefined; }
    await migrate(sql);
    errorKind = undefined;
    try {
      const { secret, mode } = await loadDataKey(sql, key, (s) => new Vault(s));
      keyMode = mode;
      const vault = new Vault(secret);
      await seedCommunity(sql, vault).catch((err) => console.error('[community seed]', err));
      return { sql, vault, fx: options.fx };
    } catch (error) {
      if (!(error instanceof DataKeyError)) throw error;
      console.error('[community]', error.message);
      reason = 'key'; // fixed by setting the right SHAM_DATA_KEY (a redeploy restarts the server)
      return undefined;
    }
  })().catch((error) => {
    console.error('[community] database unavailable:', error instanceof Error ? error.message : error);
    reason = 'error'; errorKind = databaseErrorKind(error); ctx = undefined; // retry on the next request
    return undefined;
  }));
  return {
    ready,
    async status() {
      const s = await statusOf();
      return Object.fromEntries(Object.entries(s).filter(([, v]) => v !== undefined)) as typeof s; // no empty fields
    },
    async userFrom(req) {
      const c = await ready();
      return c ? svc.authenticate(c, bearer(req)) : undefined;
    },
  };
  async function statusOf(): ReturnType<Community['status']> {
    const c = await ready();
    if (c) return { enabled: true, store: c.sql.kind, keyMode, databaseVar };
    const vercelEnv = env.VERCEL_ENV || undefined;
    if (reason === 'database') return { enabled: false, reason, found: databaseHints(env), vercelEnv };
    if (reason === 'error') return { enabled: false, reason, databaseVar, errorKind, vercelEnv };
    return { enabled: false, reason, databaseVar, vercelEnv };
  }
}

const bearer = (req: express.Request) => (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();

function sendError(res: express.Response, error: unknown) {
  if (res.headersSent) return;
  if (error instanceof svc.CommunityError) {
    res.status(error.status).json({ error: error.message, code: error.code });
    return;
  }
  console.error('[community]', error);
  res.status(500).json({ error: 'Something went wrong, please try again', code: 'FAILED' });
}

export function createCommunityRouter(
  community: Community,
  options: { env?: Env; getEnginePolicy?: () => Promise<EngineId[]> } = {}
) {
  const env = options.env || process.env;
  const aiOpts: communityAi.CommunityAiOptions = { env, getEnginePolicy: options.getEnginePolicy };
  const router = express.Router();
  const authLimiter = new RateLimiter(Number(env.SHAM_AUTH_RATE_PER_MIN) || 10, 60_000);
  const memberLimiter = new RateLimiter(Number(env.SHAM_COMMUNITY_RATE_PER_MIN) || 300, 60_000);
  const publicLimiter = new RateLimiter(120, 60_000);

  // Large bodies only here (pictures, voice notes); the rest of the API keeps its 128 kB limit.
  router.use(['/community', '/admin/community'], express.json({ limit: '3mb' }));
  router.use(['/community', '/admin/community'], (_req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });

  const notConfigured = async (res: express.Response) => {
    const s = await community.status();
    res.status(503).json({ error: 'The community is not configured on this server yet', code: 'COMMUNITY_NOT_CONFIGURED', reason: s.reason });
  };

  /** Public route (no account): stores and status. */
  const open = (handler: (ctx: svc.Ctx, req: express.Request, res: express.Response) => Promise<unknown>): Handler => async (req, res) => {
    if (!publicLimiter.allow(clientKey(req))) { res.status(429).json({ error: 'Too many requests', code: 'RATE_LIMITED' }); return; }
    try {
      const ctx = await community.ready();
      if (!ctx) { await notConfigured(res); return; }
      const out = await handler(ctx, req, res);
      if (!res.headersSent) res.json(out ?? { ok: true });
    } catch (error) { sendError(res, error); }
  };

  /** Member route: a valid session is required. */
  const member = (handler: (ctx: svc.Ctx, user: svc.SessionUser, req: express.Request, res: express.Response) => Promise<unknown>): Handler => async (req, res) => {
    try {
      const ctx = await community.ready();
      if (!ctx) { await notConfigured(res); return; }
      const user = await svc.authenticate(ctx, bearer(req));
      if (!user) { res.status(401).json({ error: 'Please sign in', code: 'UNAUTHENTICATED' }); return; }
      if (!memberLimiter.allow(user.id)) { res.status(429).json({ error: 'Too many requests', code: 'RATE_LIMITED' }); return; }
      const out = await handler(ctx, user, req, res);
      if (!res.headersSent) res.json(out ?? { ok: true });
    } catch (error) { sendError(res, error); }
  };

  /** Optional member route: authenticated if token present, guest ('guest') otherwise. */
  const optional = (handler: (ctx: svc.Ctx, viewerId: string, req: express.Request, res: express.Response) => Promise<unknown>): Handler => async (req, res) => {
    try {
      const ctx = await community.ready();
      if (!ctx) { await notConfigured(res); return; }
      const token = bearer(req);
      const user = token ? await svc.authenticate(ctx, token) : undefined;
      const out = await handler(ctx, user?.id || 'guest', req, res);
      if (!res.headersSent) res.json(out ?? { ok: true });
    } catch (error) { sendError(res, error); }
  };

  const adminToken = env.SHAM_ADMIN_TOKEN?.trim() || '';
  /** Administration route: the server's admin token (same as the dashboard). */
  const boss = (handler: (ctx: svc.Ctx, req: express.Request, res: express.Response) => Promise<unknown>): Handler => async (req, res) => {
    if (adminToken.length < 12) { res.status(503).json({ error: 'Admin is disabled. Set SHAM_ADMIN_TOKEN on the server.', code: 'ADMIN_NOT_CONFIGURED' }); return; }
    const given = Buffer.from(bearer(req)); const expected = Buffer.from(adminToken);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) { res.status(401).json({ error: 'Invalid admin token', code: 'UNAUTHORIZED' }); return; }
    try {
      const ctx = await community.ready();
      if (!ctx) { await notConfigured(res); return; }
      const out = await handler(ctx, req, res);
      if (!res.headersSent) res.json(out ?? { ok: true });
    } catch (error) { sendError(res, error); }
  };

  const p = (req: express.Request, name: string) => String(req.params[name] || '');
  const agent = (req: express.Request) => String(req.headers['user-agent'] || '').slice(0, 200);

  /* ------------------------------------------ status & accounts ------------------------------------------ */
  router.get('/community/status', async (_req, res) => { res.json(await community.status()); });

  const limitedAuth = (handler: Handler): Handler => async (req, res) => {
    if (!authLimiter.allow(clientKey(req))) { res.status(429).json({ error: 'Too many attempts, please wait a minute', code: 'RATE_LIMITED' }); return; }
    return handler(req, res);
  };
  router.post('/community/auth/register', limitedAuth(open((ctx, req) => svc.register(ctx, req.body || {}, agent(req)))));
  router.post('/community/auth/login', limitedAuth(open((ctx, req) => svc.login(ctx, req.body || {}, agent(req)))));
  router.post('/community/auth/logout', member(async (ctx, _u, req) => { await svc.logout(ctx, bearer(req), req.body?.everywhere === true); }));

  router.get('/community/me', member((ctx, u) => svc.me(ctx, u.id)));
  router.patch('/community/me', member((ctx, u, req) => svc.updateProfile(ctx, u.id, req.body || {})));
  router.post('/community/me/password', member(async (ctx, u, req) => { await svc.changePassword(ctx, u.id, req.body || {}); }));
  router.delete('/community/me', member(async (ctx, u, req) => { await svc.deleteAccount(ctx, u.id, req.body?.password); }));
  router.get('/community/me/export', member((ctx, u) => svc.exportMyData(ctx, u.id)));

  /* ---------------------------------------------- user portal ---------------------------------------------- */
  router.get('/community/me/recipes', member((ctx, u) => svc.myRecipes(ctx, u.id)));
  router.post('/community/me/recipes', member((ctx, u, req) => svc.saveRecipe(ctx, u.id, req.body || {})));
  router.delete('/community/me/recipes/:id', member(async (ctx, u, req) => { await svc.deleteRecipe(ctx, u.id, p(req, 'id')); }));
  router.get('/community/recipes/:id', member((ctx, u, req) => svc.getRecipe(ctx, u.id, p(req, 'id'))));
  router.get('/community/me/learning', member((ctx, u) => svc.myLearning(ctx, u.id)));
  router.post('/community/me/learning', member((ctx, u, req) => svc.saveLearning(ctx, u.id, req.body || {})));
  router.get('/community/me/orders', member((ctx, u) => svc.myOrders(ctx, u.id)));

  /* -------------------------------------------- merchants' portal -------------------------------------------- */
  router.post('/community/merchant/apply', member((ctx, u, req) => svc.applyMerchant(ctx, u.id, req.body || {})));
  router.get('/community/merchant', member((ctx, u) => svc.myMerchant(ctx, u.id)));
  router.patch('/community/merchant', member((ctx, u, req) => svc.updateMerchant(ctx, u.id, req.body || {})));
  router.get('/community/merchant/products', member((ctx, u) => svc.myProducts(ctx, u.id)));
  router.post('/community/merchant/products', member((ctx, u, req) => svc.createProduct(ctx, u.id, req.body || {})));
  router.patch('/community/merchant/products/:id', member((ctx, u, req) => svc.updateProduct(ctx, u.id, p(req, 'id'), req.body || {})));
  router.delete('/community/merchant/products/:id', member(async (ctx, u, req) => { await svc.deleteProduct(ctx, u.id, p(req, 'id')); }));
  router.get('/community/merchant/orders', member((ctx, u) => svc.merchantOrders(ctx, u.id)));
  router.post('/community/merchant/orders/:id/ready', member(async (ctx, u, req) => { await svc.merchantOrderReady(ctx, u.id, p(req, 'id')); }));

  router.get('/community/stores', open((ctx) => svc.storeDirectory(ctx)));
  router.get('/community/stores/items', open((ctx, req) => svc.storeItems(ctx, String(req.query.skus || '').split(',').filter(Boolean))));
  router.get('/community/stores/:slug', open((ctx, req) => svc.storePage(ctx, p(req, 'slug'))));

  /* ------------------------------------------------- social ------------------------------------------------- */
  router.get('/community/feed', optional((ctx, viewerId, req) => social.feed(ctx, viewerId, { before: req.query.before, scope: req.query.scope, groupId: req.query.groupId })));
  router.post('/community/posts', member((ctx, u, req) => social.createPost(ctx, u.id, req.body || {})));
  router.get('/community/posts/:id', optional((ctx, viewerId, req) => social.getPost(ctx, viewerId, p(req, 'id'))));
  router.patch('/community/posts/:id', member((ctx, u, req) => social.editPost(ctx, u.id, p(req, 'id'), req.body || {})));
  router.post('/community/posts/:id/pin', member((ctx, u, req) => social.pinPost(ctx, u.id, p(req, 'id'))));
  router.delete('/community/posts/:id', member(async (ctx, u, req) => { await social.deletePost(ctx, u.id, p(req, 'id')); }));
  router.post('/community/posts/:id/react', member((ctx, u, req) => social.react(ctx, u.id, p(req, 'id'), req.body?.kind ?? null)));
  router.post('/community/posts/:id/vote', member((ctx, u, req) => social.votePoll(ctx, u.id, p(req, 'id'), req.body?.optionIndex)));
  router.post('/community/posts/:id/bookmark', member((ctx, u, req) => social.toggleBookmark(ctx, u.id, p(req, 'id'))));
  router.get('/community/posts/:id/comments', optional((ctx, viewerId, req) => social.comments(ctx, viewerId, p(req, 'id'))));
  router.post('/community/posts/:id/comments', member((ctx, u, req) => social.addComment(ctx, u.id, p(req, 'id'), req.body?.body, req.body?.parentId)));
  router.post('/community/comments/:id/like', member((ctx, u, req) => social.toggleCommentLike(ctx, u.id, p(req, 'id'))));
  router.delete('/community/comments/:id', member(async (ctx, u, req) => { await social.deleteComment(ctx, u.id, p(req, 'id')); }));

  /* -------------------------------------------- stories / groups / events ----------------------------------- */
  router.get('/community/stories', optional((ctx, viewerId) => social.listStories(ctx, viewerId)));
  router.post('/community/stories', member((ctx, u, req) => social.createStory(ctx, u.id, req.body || {})));
  router.post('/community/stories/:id/react', member((ctx, u, req) => social.reactStory(ctx, u.id, p(req, 'id'), req.body?.reaction ?? req.body?.emoji)));
  router.delete('/community/stories/:id', member(async (ctx, u, req) => { await social.deleteStory(ctx, u.id, p(req, 'id')); }));

  router.get('/community/groups', optional((ctx, viewerId, req) => social.listGroups(ctx, viewerId, { category: req.query.category, mine: req.query.mine })));
  router.post('/community/groups', member((ctx, u, req) => social.createGroup(ctx, u.id, req.body || {})));
  router.get('/community/groups/:id', optional((ctx, viewerId, req) => social.getGroup(ctx, viewerId, p(req, 'id'))));
  router.post('/community/groups/:id/join', member((ctx, u, req) => social.joinGroup(ctx, u.id, p(req, 'id'))));
  router.delete('/community/groups/:id/join', member((ctx, u, req) => social.leaveGroup(ctx, u.id, p(req, 'id'))));

  router.get('/community/events', optional((ctx, viewerId, req) => social.listEvents(ctx, viewerId, { filter: req.query.filter })));
  router.post('/community/events', member((ctx, u, req) => social.createEvent(ctx, u.id, req.body || {})));
  router.post('/community/events/:id/rsvp', member((ctx, u, req) => social.rsvpEvent(ctx, u.id, p(req, 'id'), req.body?.status ?? null)));
  router.delete('/community/events/:id', member(async (ctx, u, req) => { await social.deleteEvent(ctx, u.id, p(req, 'id')); }));

  /* -------------------------------------------- salon discussions ------------------------------------------- */
  router.get('/community/discussions', optional((ctx, viewerId, req) => social.listDiscussions(ctx, viewerId, { category: req.query.category, q: req.query.q })));
  router.post('/community/discussions', member((ctx, u, req) => social.createDiscussion(ctx, u.id, req.body || {})));
  router.get('/community/discussions/:id', optional((ctx, viewerId, req) => social.getDiscussion(ctx, viewerId, p(req, 'id'))));
  router.delete('/community/discussions/:id', member(async (ctx, u, req) => { await social.deleteDiscussion(ctx, u.id, p(req, 'id')); }));
  router.post('/community/discussions/:id/vote', member((ctx, u, req) => social.voteDiscussion(ctx, u.id, 'discussion', p(req, 'id'))));
  router.post('/community/discussions/:id/replies', member((ctx, u, req) => social.addDiscussionReply(ctx, u.id, p(req, 'id'), req.body?.content)));
  router.post('/community/discussion-replies/:id/vote', member((ctx, u, req) => social.voteDiscussion(ctx, u.id, 'reply', p(req, 'id'))));
  router.post('/community/discussions/:id/replies/:replyId/accept', member((ctx, u, req) => social.acceptDiscussionReply(ctx, u.id, p(req, 'id'), p(req, 'replyId'))));

  /* ---------------------------------------------- community ai --------------------------------------------- */
  router.post('/community/ai/compose', optional(async (_ctx, _v, req) => communityAi.aiCompose(req.body || {}, aiOpts)));
  router.post('/community/ai/analyze-post', optional(async (_ctx, _v, req) => communityAi.aiAnalyzePost(req.body || {}, aiOpts)));
  router.post('/community/ai/reply-assist', optional(async (_ctx, _v, req) => communityAi.aiReplyAssist(req.body || {}, aiOpts)));
  router.post('/community/ai/search', optional((ctx, viewerId, req) => communityAi.aiSearch(ctx, viewerId, req.body?.query, req.body?.lang, aiOpts)));
  router.get('/community/ai/matchmaking', optional((ctx, viewerId, req) => communityAi.aiMatchmaking(ctx, viewerId, req.query.lang, aiOpts)));
  router.get('/community/ai/profile/:handle', optional((ctx, viewerId, req) => communityAi.aiProfileSummary(ctx, viewerId, p(req, 'handle'), req.query.lang, aiOpts)));

  router.get('/community/people', optional((ctx, viewerId, req) => social.searchPeople(ctx, viewerId, req.query.q)));
  router.get('/community/people/suggestions', optional((ctx, viewerId) => social.suggestions(ctx, viewerId)));
  router.get('/community/profile/:handle', optional((ctx, viewerId, req) => social.profile(ctx, viewerId, p(req, 'handle'))));
  router.post('/community/poke/:id', member((ctx, u, req) => social.pokeUser(ctx, u.id, p(req, 'id'))));
  router.get('/community/friends', member((ctx, u) => social.friends(ctx, u.id)));
  router.post('/community/friends/:id', member(async (ctx, u, req) => ({ relation: await social.requestFriend(ctx, u.id, p(req, 'id')) })));
  router.delete('/community/friends/:id', member(async (ctx, u, req) => ({ relation: await social.removeFriend(ctx, u.id, p(req, 'id')) })));
  router.get('/community/blocks', member((ctx, u) => social.blockedList(ctx, u.id)));
  router.post('/community/blocks/:id', member(async (ctx, u, req) => { await social.block(ctx, u.id, p(req, 'id')); }));
  router.delete('/community/blocks/:id', member(async (ctx, u, req) => { await social.unblock(ctx, u.id, p(req, 'id')); }));
  router.post('/community/reports', member(async (ctx, u, req) => { await social.report(ctx, u.id, req.body || {}); }));
  router.get('/community/notifications', member((ctx, u) => social.notifications(ctx, u.id)));
  router.post('/community/notifications/read', member(async (ctx, u) => { await social.readNotifications(ctx, u.id); }));

  /* ------------------------------------------------ messenger ------------------------------------------------ */
  router.get('/community/pulse', member((ctx, u) => chat.pulse(ctx, u.id)));
  router.get('/community/chats', member((ctx, u) => chat.conversations(ctx, u.id)));
  router.get('/community/chats/live', optional((ctx, viewerId) => chat.liveLounges(ctx, viewerId)));
  router.post('/community/chats/live', member(async (ctx, u, req) => ({ id: await chat.createLiveChat(ctx, u.id, req.body || {}) })));
  router.post('/community/chats/direct', member(async (ctx, u, req) => ({ id: await chat.openDirect(ctx, u.id, String(req.body?.userId || '')) })));
  router.post('/community/chats/group', member(async (ctx, u, req) => ({ id: await chat.createGroup(ctx, u.id, req.body || {}) })));
  router.post('/community/groups/:id/chat', member(async (ctx, u, req) => ({ id: await chat.openGroupChat(ctx, u.id, p(req, 'id')) })));
  router.post('/community/events/:id/chat', member(async (ctx, u, req) => ({ id: await chat.openEventChat(ctx, u.id, p(req, 'id')) })));
  router.post('/community/chats/:id/join', member(async (ctx, u, req) => ({ id: await chat.joinLiveChat(ctx, u.id, p(req, 'id')) })));
  router.post('/community/chats/:id/pin', member((ctx, u, req) => chat.pinMessage(ctx, u.id, p(req, 'id'), req.body?.messageId ? String(req.body.messageId) : null)));
  router.patch('/community/chats/:id', member(async (ctx, u, req) => { await chat.updateGroup(ctx, u.id, p(req, 'id'), req.body || {}); }));
  router.get('/community/chats/:id/messages', member((ctx, u, req) => chat.messages(ctx, u.id, p(req, 'id'), { before: req.query.before, since: req.query.since })));
  router.post('/community/chats/:id/messages', member((ctx, u, req) => chat.send(ctx, u.id, p(req, 'id'), req.body || {})));
  router.post('/community/chats/:id/read', member(async (ctx, u, req) => { await chat.markRead(ctx, u.id, p(req, 'id')); }));
  router.post('/community/chats/:id/typing', member(async (ctx, u, req) => { await chat.typing(ctx, u.id, p(req, 'id')); }));
  router.patch('/community/messages/:id', member(async (ctx, u, req) => { await chat.editMessage(ctx, u.id, p(req, 'id'), req.body?.text); }));
  router.delete('/community/messages/:id', member(async (ctx, u, req) => { await chat.deleteMessage(ctx, u.id, p(req, 'id')); }));
  router.post('/community/messages/:id/react', member(async (ctx, u, req) => { await chat.reactMessage(ctx, u.id, p(req, 'id'), req.body?.emoji ?? null); }));

  /* ---------------------------------------------- administration ---------------------------------------------- */
  const A = '/admin/community';
  router.get(`${A}/overview`, boss(async (ctx) => ({ ...(await admin.overview(ctx)), store: ctx.sql.kind })));
  router.get(`${A}/users`, boss((ctx, req) => admin.users(ctx, req.query)));
  router.get(`${A}/users/:id`, boss((ctx, req) => admin.userFile(ctx, p(req, 'id'))));
  router.post(`${A}/users/:id/status`, boss(async (ctx, req) => { await admin.setUserStatus(ctx, p(req, 'id'), req.body?.status, String(req.body?.note || '')); }));
  router.post(`${A}/users/:id/signout`, boss(async (ctx, req) => { await admin.signOutEverywhere(ctx, p(req, 'id')); }));
  router.delete(`${A}/users/:id`, boss(async (ctx, req) => { await admin.deleteUser(ctx, p(req, 'id'), String(req.body?.note || '')); }));
  router.get(`${A}/merchants`, boss((ctx, req) => admin.merchants(ctx, req.query.status)));
  router.post(`${A}/merchants/:id/review`, boss(async (ctx, req) => { await admin.reviewMerchant(ctx, p(req, 'id'), req.body || {}); }));
  router.get(`${A}/products`, boss((ctx, req) => admin.products(ctx, req.query.status)));
  router.post(`${A}/products/:id/review`, boss(async (ctx, req) => { await admin.reviewProduct(ctx, p(req, 'id'), req.body || {}); }));
  router.get(`${A}/orders`, boss((ctx, req) => admin.orders(ctx, req.query.status)));
  router.post(`${A}/orders/:id/status`, boss(async (ctx, req) => { await admin.setOrderStatus(ctx, p(req, 'id'), req.body?.status, String(req.body?.note || '')); }));
  router.get(`${A}/posts`, boss((ctx, req) => admin.posts(ctx, req.query)));
  router.post(`${A}/posts/:id/moderate`, boss(async (ctx, req) => { await admin.moderate(ctx, 'post', p(req, 'id'), req.body?.status, String(req.body?.note || '')); }));
  router.post(`${A}/comments/:id/moderate`, boss(async (ctx, req) => { await admin.moderate(ctx, 'comment', p(req, 'id'), req.body?.status, String(req.body?.note || '')); }));
  router.get(`${A}/reports`, boss((ctx, req) => admin.reports(ctx, req.query.status)));
  router.post(`${A}/reports/:id`, boss(async (ctx, req) => { await admin.resolveReport(ctx, p(req, 'id'), req.body || {}); }));
  router.post(`${A}/conversations/:id/read`, boss((ctx, req) => admin.readConversation(ctx, p(req, 'id'), req.body?.reason)));
  router.get(`${A}/audit`, boss((ctx) => admin.auditLog(ctx)));

  return router;
}
