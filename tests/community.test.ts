import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import express from 'express';
import { Vault, hashPassword, verifyPassword } from '../server/community/crypto';
import { connectPglite, databaseErrorKind, databaseHints, findDatabase, migrate, type Sql } from '../server/community/db';
import * as svc from '../server/community/service';
import * as social from '../server/community/social';
import * as chat from '../server/community/messenger';
import * as admin from '../server/community/admin';
import { createCommunity, createCommunityRouter } from '../server/community/router';
import type { FxTable } from '../src/utils/pricing';

const KEY = 'test-data-key-0123456789-abcdefghijklmnop';
const FX: FxTable = { base: 'USD', updatedAt: '2026-10-01T00:00:00Z', rates: { USD: 1, EGP: 50, EUR: 0.9, SAR: 3.75 } };
let sql: Sql;
let ctx: svc.Ctx;
let seq = 0;
const email = (name: string) => `${name}.${++seq}@example.com`;
const PASSWORD = 'Sham2026pass';

before(async () => {
  sql = await connectPglite();
  await migrate(sql);
  await migrate(sql); // idempotent
  ctx = { sql, vault: new Vault(KEY), fx: async () => FX };
});
after(async () => { await sql?.close(); });

const newMember = async (name: string, extra: Record<string, unknown> = {}) => (await svc.register(ctx, { name, email: email(name.toLowerCase()), password: PASSWORD, country: 'EG', ...extra })).me;
const raw = async (query: string, params: unknown[] = []) => JSON.stringify(await sql.query(query, params));

/* --------------------------------------------- security --------------------------------------------- */

test('passwords are scrypt-hashed and private data is AES-GCM encrypted with a server key', async () => {
  const hash = await hashPassword('Secret123');
  assert.match(hash, /^scrypt\$32768\$/);
  assert.equal(await verifyPassword('Secret123', hash), true);
  assert.equal(await verifyPassword('Secret124', hash), false);
  const vault = new Vault(KEY);
  const sealed = vault.seal('رسالة سرية')!;
  assert.doesNotMatch(sealed, /رسالة/);
  assert.equal(vault.open(sealed), 'رسالة سرية');
  assert.notEqual(vault.seal('x'), vault.seal('x'), 'random IV per value');
  assert.equal(new Vault(`${KEY}-other`).open(sealed), '', 'another key cannot read it');
  const parts = sealed.split('.'); parts[3] = `${parts[3].slice(0, -2)}AA`;
  assert.equal(vault.open(parts.join('.')), '', 'tampering is detected');
  assert.equal(vault.index('A@B.com '), vault.index('a@b.com'));
  assert.throws(() => new Vault('short'));
});

test('accounts: register, log in, sessions, generic login errors, suspended accounts', async () => {
  const address = email('mona');
  const { token, me } = await svc.register(ctx, { name: 'منى', email: address, password: PASSWORD, country: 'EG', phone: '01001234567' });
  assert.equal(me.email, address);
  assert.deepEqual(me.private, { phone: '01001234567', city: '' });
  const stored = await raw(`SELECT * FROM users WHERE id = $1`, [me.id]);
  assert.doesNotMatch(stored, new RegExp(address.replace('.', '\\.')), 'the e-mail is not stored in clear');
  assert.doesNotMatch(stored, /01001234567|Sham2026pass/);
  assert.doesNotMatch(await raw(`SELECT * FROM sessions`), new RegExp(token), 'only the token hash is stored');
  assert.equal((await svc.authenticate(ctx, token))?.id, me.id);
  await assert.rejects(svc.register(ctx, { name: 'Mona', email: address.toUpperCase(), password: PASSWORD }), { code: 'EMAIL_EXISTS' });
  await assert.rejects(svc.register(ctx, { name: 'X', email: email('x'), password: 'short' }), { code: 'INVALID_FIELD' });
  await assert.rejects(svc.register(ctx, { name: 'Weak', email: email('weak'), password: 'onlyletters' }), { code: 'WEAK_PASSWORD' });
  await assert.rejects(svc.login(ctx, { email: address, password: 'Wrong2026pass' }), { code: 'INVALID_LOGIN' });
  await assert.rejects(svc.login(ctx, { email: 'nobody@example.com', password: PASSWORD }), { code: 'INVALID_LOGIN' }, 'same answer for an unknown e-mail');
  const second = await svc.login(ctx, { email: address, password: PASSWORD });
  await svc.logout(ctx, second.token);
  assert.equal(await svc.authenticate(ctx, second.token), undefined);
  assert.ok(await svc.authenticate(ctx, token), 'other sessions stay');
  await admin.setUserStatus(ctx, me.id, 'suspended');
  assert.equal(await svc.authenticate(ctx, token), undefined, 'suspension signs out everywhere');
  await assert.rejects(svc.login(ctx, { email: address, password: PASSWORD }), { code: 'ACCOUNT_SUSPENDED' });
});

/* ------------------------------------------ merchants & store ------------------------------------------ */

test('merchants: review before publishing, private source links, +50 % price, no contacts on the public page', async () => {
  const seller = await newMember('Seller');
  await assert.rejects(svc.createProduct(ctx, seller.id, { name: 'x', price: 1, currency: 'EGP' }), { code: 'NOT_MERCHANT' });
  const store = await svc.applyMerchant(ctx, seller.id, {
    storeName: 'Oud House', about: 'Best oud. Call 01001234567 or visit https://oudhouse.example.com', country: 'EG', currency: 'USD',
    legal: { legalName: 'Oud House LLC', phone: '+20 100 123 4567', taxId: 'TAX-1' }, payout: { method: 'bank', iban: 'EG380019000500000000263180002' },
  });
  assert.equal(store.status, 'pending');
  assert.equal(store.payout.iban, 'EG380019000500000000263180002');
  assert.doesNotMatch(await raw(`SELECT * FROM merchants WHERE user_id = $1`, [seller.id]), /EG3800190005|TAX-1/, 'legal and payout data are encrypted');

  const product = await svc.createProduct(ctx, seller.id, {
    name: 'Royal Oud 50ml', description: 'Rich oud. WhatsApp +201001234567, shop at www.oudhouse.example.com', category: 'perfume', price: 20, currency: 'USD', stock: 5,
    images: ['https://cdn.example.com/oud.jpg'], source: { links: 'https://supplier.example.com/oud?id=7', notes: 'warehouse B' },
  });
  assert.equal(product.status, 'pending');
  assert.doesNotMatch(product.description, /\+?201001234567|www\./, 'contacts are stripped from what buyers read');
  assert.deepEqual(product.source, { links: ['https://supplier.example.com/oud?id=7'], notes: 'warehouse B' });
  assert.doesNotMatch(await raw(`SELECT * FROM merchant_products WHERE id = $1`, [product.id]), /supplier\.example/, 'source links are encrypted');

  await assert.rejects(svc.storePage(ctx, store.slug), { code: 'NOT_FOUND' }, 'not public before approval');
  await admin.reviewMerchant(ctx, seller.id, { status: 'approved' });
  assert.equal((await svc.storePage(ctx, store.slug)).products.length, 0, 'a pending product is not published');
  await admin.reviewProduct(ctx, product.id, { status: 'approved' });
  const page = await svc.storePage(ctx, store.slug);
  assert.equal(page.products.length, 1);
  assert.equal(page.products[0].priceEgp, 1500, '20 USD × 50 EGP × 1.5');
  assert.equal(svc.sellingPriceEgp(20, 'USD', FX), 1500);
  const pageJson = JSON.stringify(page);
  assert.doesNotMatch(pageJson, /supplier|warehouse|01001234567|oudhouse|IBAN|EG3800|"price":20/, 'no source, contact, payout or merchant price in public');
  assert.ok((await svc.storeDirectory(ctx)).some((s) => s.slug === store.slug));
  const arabic = await newMember('Musk');
  const musk = await svc.applyMerchant(ctx, arabic.id, { storeName: 'بيت المسك', legal: { phone: '01000000001' } });
  assert.match(musk.slug, /^[a-z0-9-]+-store$/, 'an Arabic store name gets an address from the owner’s username');

  // Changing what buyers see sends the product back to review; stock alone does not.
  assert.equal((await svc.updateProduct(ctx, seller.id, product.id, { stock: 9 })).status, 'approved');
  assert.equal((await svc.updateProduct(ctx, seller.id, product.id, { price: 25 })).status, 'pending');
  await admin.reviewProduct(ctx, product.id, { status: 'approved' });
  const notes = await social.notifications(ctx, seller.id);
  assert.ok(notes.some((n) => n.kind === 'merchant_approved') && notes.some((n) => n.kind === 'product_approved'));

  // Checkout: server-side price, one order per merchant, stock reserved when paid, buyer address encrypted.
  const buyer = await newMember('Buyer');
  const [priced] = await svc.productsForCheckout(ctx, [product.id, 'mp_unknownproduct1']);
  assert.equal(priced.price, 1900, '25 USD × 50 × 1.5 = 1875, rounded up to a tidy price like the rest of the store');
  assert.equal(await svc.recordCheckout(ctx, { ref: 'SP-TEST-1', buyerId: buyer.id, country: 'EG', items: [{ sku: product.id, qty: 2 }],
    address: { name: 'Buyer', phone: '01112223334', city: 'Giza', line: '12 Pyramids St' }, shippingUsd: 18, total: 4650, currency: 'EGP' }), 1);
  assert.equal((await svc.merchantOrders(ctx, seller.id)).length, 0, 'unpaid orders are not shown to the merchant');
  assert.doesNotMatch(await raw(`SELECT * FROM orders`), /Pyramids|01112223334/);
  assert.equal(await svc.markPaid(ctx, 'SP-TEST-1'), 1);
  assert.equal(await svc.markPaid(ctx, 'SP-TEST-1'), 0, 'idempotent');
  const [order] = await svc.merchantOrders(ctx, seller.id);
  assert.equal(order.amount, 50, 'the merchant sees their own price × qty');
  assert.equal(JSON.stringify(order).includes('Pyramids'), false, 'not the buyer address');
  assert.equal((await svc.myProducts(ctx, seller.id))[0].stock, 7);
  assert.equal((await svc.myOrders(ctx, buyer.id))[0].store, 'Oud House');
  const [adminOrder] = await admin.orders(ctx);
  assert.equal(adminOrder.address.line, '12 Pyramids St');
  assert.equal(adminOrder.marginEgp, 1300, 'the site margin (2 × (1900 − 1250 EGP)) is recorded for the administration');
  await svc.merchantOrderReady(ctx, seller.id, order.id);
  await admin.setOrderStatus(ctx, order.id, 'shipped');
  assert.equal((await svc.myOrders(ctx, buyer.id))[0].status, 'shipped');

  // One payment with a merchant's product and the site's own product: two orders, the total shown once.
  assert.equal(await svc.recordCheckout(ctx, { ref: 'SP-TEST-2', buyerId: buyer.id, country: 'EG', items: [{ sku: product.id, qty: 1 }, { sku: 'sham-oud-1', qty: 1 }],
    catalog: [{ sku: 'sham-oud-1', qty: 1, price: 900, name: 'عود شام', image: 'https://example.com/oud.jpg' }],
    address: { name: 'Buyer', city: 'Giza', line: 'x' }, shippingUsd: 18, total: 3700, currency: 'EGP' }), 1);
  assert.equal(await svc.markPaid(ctx, 'SP-TEST-2'), 1, 'only the merchant order notifies a merchant');
  const second = (await svc.myOrders(ctx, buyer.id)).filter((o) => o.status === 'paid');
  assert.deepEqual(second.map((o) => o.store).sort(), ['Oud House', svc.SITE_STORE].sort());
  assert.equal(second.filter((o) => o.total === 3700).length, 1, 'the payment total appears once');
  assert.ok((await admin.orders(ctx)).some((o) => o.storeName === svc.SITE_STORE && o.items.some((i: { sku: string }) => i.sku === 'sham-oud-1')));
});

/* ------------------------------------------- user portal ------------------------------------------- */

test('recipes and learning belong to their owner; sharing follows the chosen visibility', async () => {
  const a = await newMember('Amal'); const b = await newMember('Badr');
  const recipe = await svc.saveRecipe(ctx, a.id, { title: 'عود ملكي', data: { oils: [{ name: 'Oud', pct: 20 }] }, visibility: 'private' });
  await assert.rejects(svc.getRecipe(ctx, b.id, recipe.id), { code: 'NOT_FOUND' });
  await svc.saveRecipe(ctx, a.id, { id: recipe.id, title: 'عود ملكي', data: recipe.data, visibility: 'friends' });
  await assert.rejects(svc.getRecipe(ctx, b.id, recipe.id), { code: 'NOT_FOUND' });
  await social.requestFriend(ctx, b.id, a.id); await social.acceptFriend(ctx, a.id, b.id);
  assert.equal((await svc.getRecipe(ctx, b.id, recipe.id)).title, 'عود ملكي');
  await assert.rejects(svc.saveRecipe(ctx, b.id, { id: recipe.id, title: 'stolen' }), { code: 'NOT_FOUND' });
  await svc.saveLearning(ctx, a.id, { itemId: 'guide:fixatives', kind: 'guide', title: 'المثبتات', progress: 60 });
  const learning = await svc.saveLearning(ctx, a.id, { itemId: 'guide:fixatives', kind: 'guide', title: 'المثبتات', progress: 30 });
  assert.equal(learning[0].progress, 60, 'progress never goes back');
  const exported = await svc.exportMyData(ctx, a.id);
  assert.equal(exported.recipes.length, 1);
  assert.equal(exported.learning.length, 1);
});

/* ------------------------------------------------ social ------------------------------------------------ */

test('social: public and friends-only posts, reactions, comments, friend requests, blocking, reports', async () => {
  const sara = await newMember('Sara'); const omar = await newMember('Omar'); const lina = await newMember('Lina');
  const pub = await social.createPost(ctx, sara.id, { body: 'أول تجربة عود 🌹', visibility: 'public' });
  const priv = await social.createPost(ctx, sara.id, { body: 'للأصدقاء فقط', visibility: 'friends' });
  let omarFeed = await social.feed(ctx, omar.id);
  assert.ok(omarFeed.some((p) => p.id === pub.id));
  assert.ok(!omarFeed.some((p) => p.id === priv.id), 'friends-only is hidden from non-friends');
  await assert.rejects(social.getPost(ctx, omar.id, priv.id), { code: 'NOT_FOUND' });

  assert.equal(await social.requestFriend(ctx, omar.id, sara.id), 'requested');
  assert.equal(await social.relation(ctx, sara.id, omar.id), 'incoming');
  assert.equal((await social.friends(ctx, sara.id)).incoming[0].id, omar.id);
  assert.equal(await social.acceptFriend(ctx, sara.id, omar.id), 'friends');
  omarFeed = await social.feed(ctx, omar.id);
  assert.ok(omarFeed.some((p) => p.id === priv.id), 'friends see it');
  assert.equal((await social.feed(ctx, omar.id, { scope: 'friends' })).every((p) => p.author.id === sara.id || p.author.id === omar.id), true);

  const reacted = await social.react(ctx, omar.id, pub.id, 'love');
  assert.deepEqual(reacted.reactions, { love: 1 });
  assert.equal(reacted.myReaction, 'love');
  await assert.rejects(social.react(ctx, omar.id, pub.id, 'angry-bird'), { code: 'INVALID_REACTION' });
  const thread = await social.addComment(ctx, omar.id, pub.id, 'رائع!');
  assert.equal(thread.length, 1);
  await social.deleteComment(ctx, sara.id, thread[0].id); // the post's author may remove comments
  assert.equal((await social.comments(ctx, omar.id, pub.id)).length, 0);
  const kinds = (await social.notifications(ctx, sara.id)).map((n) => n.kind);
  assert.ok(kinds.includes('friend_request') && kinds.includes('reaction') && kinds.includes('comment'));

  const profile = await social.profile(ctx, lina.id, sara.handle);
  assert.equal(profile.relation, 'none');
  assert.ok(profile.posts.every((p) => p.visibility === 'public'));
  assert.ok((await social.searchPeople(ctx, lina.id, 'sar')).some((u) => u.id === sara.id));
  assert.ok((await social.suggestions(ctx, lina.id)).length > 0);

  await social.block(ctx, sara.id, lina.id);
  assert.ok(!(await social.feed(ctx, lina.id)).some((p) => p.author.id === sara.id), 'blocked people disappear from the feed');
  assert.ok(!(await social.searchPeople(ctx, lina.id, 'sar')).some((u) => u.id === sara.id));
  await assert.rejects(social.profile(ctx, lina.id, sara.handle), { code: 'NOT_FOUND' });
  await assert.rejects(social.requestFriend(ctx, lina.id, sara.id), { code: 'NOT_FOUND' });
  await social.report(ctx, lina.id, { kind: 'post', id: pub.id, reason: 'spam' });
  assert.equal((await admin.reports(ctx)).filter((r) => r.targetId === pub.id).length, 1);
  await admin.moderate(ctx, 'post', pub.id, 'hidden', 'reported');
  assert.ok(!(await social.feed(ctx, omar.id)).some((p) => p.id === pub.id), 'hidden by the administration');
});

/* ----------------------------------------------- messenger ----------------------------------------------- */

test('messenger: encrypted messages, replies, edits, delete for everyone, reactions, receipts, typing, polling', async () => {
  const hana = await newMember('Hana'); const karim = await newMember('Karim'); const zaid = await newMember('Zaid');
  const id = await chat.openDirect(ctx, hana.id, karim.id);
  assert.equal(await chat.openDirect(ctx, karim.id, hana.id), id, 'one conversation per pair');
  const first = await chat.send(ctx, hana.id, id, { text: 'أهلاً كريم، عندك عود كمبودي؟' });
  assert.doesNotMatch(await raw(`SELECT * FROM messages`), /كمبودي/, 'the database holds ciphertext only');
  const reply = await chat.send(ctx, karim.id, id, { text: 'أيوه، عندي 12 جرام', replyTo: first.id });
  await assert.rejects(chat.messages(ctx, zaid.id, id), { code: 'NOT_FOUND' }, 'only members can read');

  let inbox = await chat.conversations(ctx, hana.id);
  assert.equal(inbox[0].unread, 1);
  assert.equal(inbox[0].last?.text, 'أيوه، عندي 12 جرام');
  assert.equal((await chat.pulse(ctx, hana.id)).messages, 1);
  const view = await chat.messages(ctx, hana.id, id);
  assert.equal(view.messages.length, 2);
  assert.equal(view.messages[1].replyTo?.text, 'أهلاً كريم، عندك عود كمبودي؟');
  await chat.markRead(ctx, hana.id, id);
  assert.equal((await chat.pulse(ctx, hana.id)).messages, 0);
  const karimView = await chat.messages(ctx, karim.id, id);
  const hanaMember = karimView.members.find((m) => m.id === hana.id)!;
  assert.ok(new Date(hanaMember.lastReadAt!) >= new Date(karimView.messages[1].createdAt!), 'read receipt (✓✓)');

  await chat.typing(ctx, karim.id, id);
  assert.equal((await chat.messages(ctx, hana.id, id)).members.find((m) => m.id === karim.id)?.typing, true);
  assert.deepEqual((await chat.conversations(ctx, hana.id))[0].typing, ['Karim']);

  // Polling sees edits, reactions and deletions since the last look.
  const since = view.serverTime!;
  await chat.reactMessage(ctx, hana.id, reply.id, '🔥');
  await chat.editMessage(ctx, hana.id, first.id, 'أهلاً كريم، عندك عود هندي؟');
  await assert.rejects(chat.editMessage(ctx, karim.id, first.id, 'hack'), { code: 'NOT_FOUND' });
  let changes = (await chat.messages(ctx, karim.id, id, { since })).messages;
  assert.deepEqual(changes.map((m) => m.id).sort(), [first.id, reply.id].sort());
  assert.deepEqual(changes.find((m) => m.id === reply.id)?.reactions, { '🔥': 1 });
  assert.equal(changes.find((m) => m.id === first.id)?.text, 'أهلاً كريم، عندك عود هندي؟');
  await chat.deleteMessage(ctx, hana.id, first.id);
  changes = (await chat.messages(ctx, karim.id, id, { since })).messages;
  const gone = changes.find((m) => m.id === first.id)!;
  assert.equal(gone.deleted, true);
  assert.equal(gone.text, '');
  const [stored] = await sql.query(`SELECT body_enc FROM messages WHERE id = $1`, [first.id]);
  assert.equal(stored.body_enc, null, 'deleted for everyone = erased');

  // Pictures and voice notes; recipes; size and type checks.
  const png = `data:image/png;base64,${Buffer.from('fake-png').toString('base64')}`;
  assert.equal((await chat.send(ctx, karim.id, id, { kind: 'image', attachment: png })).attachment, png);
  const voice = `data:audio/webm;codecs=opus;base64,${Buffer.from('opus').toString('base64')}`;
  assert.equal((await chat.send(ctx, karim.id, id, { kind: 'voice', attachment: voice })).kind, 'voice');
  await assert.rejects(chat.send(ctx, karim.id, id, { kind: 'image', attachment: 'javascript:alert(1)' }), { code: 'INVALID_IMAGE' });
  const recipe = await svc.saveRecipe(ctx, hana.id, { title: 'مسك أبيض', data: { musk: 30 } });
  const shared = await chat.send(ctx, hana.id, id, { kind: 'recipe', recipeId: recipe.id });
  assert.equal(JSON.parse(shared.attachment!).title, 'مسك أبيض');

  // Groups need friends; blocking stops a direct chat.
  await assert.rejects(chat.createGroup(ctx, hana.id, { title: 'صناع العطور', members: [karim.id] }), { code: 'NOT_FRIENDS' });
  await social.requestFriend(ctx, hana.id, karim.id); await social.acceptFriend(ctx, karim.id, hana.id);
  await social.requestFriend(ctx, hana.id, zaid.id); await social.acceptFriend(ctx, zaid.id, hana.id);
  const group = await chat.createGroup(ctx, hana.id, { title: 'صناع العطور', members: [karim.id] });
  await chat.updateGroup(ctx, hana.id, group, { add: [zaid.id], title: 'صناع العطور 🌹' });
  await chat.send(ctx, zaid.id, group, { text: 'سلام عليكم' });
  assert.equal((await chat.conversations(ctx, karim.id)).find((c) => c.id === group)?.title, 'صناع العطور 🌹');
  await chat.updateGroup(ctx, karim.id, group, { muted: true });
  await chat.markRead(ctx, karim.id, id); // Hana's shared recipe in the direct chat
  assert.equal((await chat.pulse(ctx, karim.id)).messages, 0, 'muted chats do not count');
  await social.block(ctx, karim.id, hana.id);
  await assert.rejects(chat.send(ctx, hana.id, id, { text: 'hello?' }), { code: 'BLOCKED' });

  // The administration reads a conversation only with a reason, and it is audited.
  await assert.rejects(admin.readConversation(ctx, id, ''), { code: 'REASON_REQUIRED' });
  const file = await admin.readConversation(ctx, id, 'بلاغ عن احتيال');
  assert.ok(file.messages.some((m) => m.text === 'أيوه، عندي 12 جرام'));
  assert.ok((await admin.auditLog(ctx)).some((a) => a.action === 'read_conversation' && a.detail === 'بلاغ عن احتيال'));
});

/* ---------------------------------------------- HTTP API ---------------------------------------------- */

async function withApi(env: Record<string, string>, run: (base: string) => Promise<void>, withDb = true) {
  const app = express();
  app.use(['/api/community', '/api/admin/community'], express.json({ limit: '3mb' }));
  app.use(express.json({ limit: '128kb' }));
  const community = createCommunity({ env, sql: withDb ? sql : undefined, fx: async () => FX });
  app.use('/api', createCommunityRouter(community, { env }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((done) => server.once('listening', done));
  try { await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api`); } finally { await new Promise((done) => server.close(done)); }
}
const call = async (base: string, path: string, init: { method?: string; body?: unknown; token?: string } = {}) => {
  const res = await fetch(`${base}${path}`, {
    method: init.method || (init.body ? 'POST' : 'GET'),
    headers: { 'content-type': 'application/json', ...(init.token ? { authorization: `Bearer ${init.token}` } : {}) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  return { status: res.status, data: await res.json().catch(() => null) as any };
};

test('HTTP: not configured without a database or key; members, public stores and the administration', async () => {
  await withApi({}, async (base) => {
    assert.deepEqual((await call(base, '/community/status')).data, { enabled: false, reason: 'database', found: [] });
    assert.equal((await call(base, '/community/auth/login', { body: { email: 'a@b.co', password: 'x' } })).data.code, 'COMMUNITY_NOT_CONFIGURED');
  }, false);
  await withApi({ SHAM_DATA_KEY: KEY }, async (base) => {
    assert.deepEqual((await call(base, '/community/status')).data, { enabled: false, reason: 'database', found: [] });
  }, false);

  await withApi({ SHAM_DATA_KEY: KEY, SHAM_ADMIN_TOKEN: 'admin-token-for-tests' }, async (base) => {
    assert.equal((await call(base, '/community/status')).data.enabled, true);
    const address = email('http');
    const reg = await call(base, '/community/auth/register', { body: { name: 'Http User', email: address, password: PASSWORD } });
    assert.equal(reg.status, 200);
    const token = reg.data.token as string;
    assert.equal((await call(base, '/community/me')).status, 401);
    assert.equal((await call(base, '/community/me', { token })).data.email, address);
    const post = await call(base, '/community/posts', { token, body: { body: 'مرحبا مجتمع شام', image: `data:image/jpeg;base64,${'A'.repeat(200_000)}` } });
    assert.equal(post.status, 200, 'pictures fit (larger body limit on community routes)');
    assert.equal((await call(base, '/community/feed', { token })).data[0].body, 'مرحبا مجتمع شام');
    assert.equal((await call(base, '/community/pulse', { token })).data.messages, 0);
    assert.ok(Array.isArray((await call(base, '/community/stores')).data), 'stores are public');

    assert.equal((await call(base, '/admin/community/overview')).status, 401);
    assert.equal((await call(base, '/admin/community/overview', { token })).status, 401, 'a member token is not an admin token');
    const overview = await call(base, '/admin/community/overview', { token: 'admin-token-for-tests' });
    assert.ok(overview.data.users >= 1);
    const found = await call(base, `/admin/community/users?q=${encodeURIComponent(address)}`, { token: 'admin-token-for-tests' });
    assert.equal(found.data[0].email, address, 'the administration finds a member by e-mail (blind index)');
    const file = await call(base, `/admin/community/users/${found.data[0].id}`, { token: 'admin-token-for-tests' });
    assert.equal(file.data.account.email, address);
    assert.equal((await call(base, '/community/auth/logout', { token, body: {} })).status, 200);
    assert.equal((await call(base, '/community/me', { token })).status, 401);
  });
});

test('data key: a database alone is enough (auto key), SHAM_DATA_KEY added later wraps it, a wrong one is refused', async () => {
  const fresh = await connectPglite();
  try {
    const open = async (env: Record<string, string>) => createCommunity({ env, sql: fresh, fx: async () => FX });
    const auto = await open({});
    assert.deepEqual(await auto.status(), { enabled: true, store: 'pglite', keyMode: 'auto' });
    const ctx = (await auto.ready())!;
    const reg = await svc.register(ctx, { name: 'Auto Key', email: 'auto@key.test', password: PASSWORD }, 'test');
    const [stored] = await fresh.query(`SELECT value FROM community_meta WHERE key = 'data_key'`);
    assert.match(stored.value, /^plain:/);

    const wrapped = await open({ SHAM_DATA_KEY: KEY });
    assert.equal((await wrapped.status()).keyMode, 'wrapped');
    const [after] = await fresh.query(`SELECT value FROM community_meta WHERE key = 'data_key'`);
    assert.match(after.value, /^wrapped:/, 'the key is no longer readable from the database alone');
    const ctx2 = (await wrapped.ready())!;
    const login = await svc.login(ctx2, { email: 'auto@key.test', password: PASSWORD }, 'test');
    assert.equal(login.me.id, reg.me.id, 'members created before the key was wrapped still sign in');
    assert.equal((await svc.me(ctx2, reg.me.id)).email, 'auto@key.test', 'and their encrypted data still opens');

    assert.deepEqual(await (await open({ SHAM_DATA_KEY: 'a-completely-different-key-0123456789' })).status(), { enabled: false, reason: 'key' });
    assert.deepEqual(await (await open({})).status(), { enabled: false, reason: 'key' });
  } finally {
    await fresh.close();
  }
});

test('database setting: found under any name the dashboard gives it; status lists names only', () => {
  const url = 'postgresql://u:p@ep-x.neon.tech/db?sslmode=require';
  assert.deepEqual(findDatabase({}), { url: '' });
  assert.deepEqual(findDatabase({ DATABASE_URL: url }), { url, name: 'DATABASE_URL' });
  assert.deepEqual(findDatabase({ POSTGRES_URL: url, SHAM_DATABASE_URL: 'postgres://a/b' }), { url: 'postgres://a/b', name: 'SHAM_DATABASE_URL' });
  // a custom prefix from Vercel → Storage → Connect; the pooled URL wins over the unpooled one
  assert.deepEqual(findDatabase({ STORAGE_DATABASE_URL_UNPOOLED: 'postgres://direct/db', STORAGE_DATABASE_URL: url }), { url, name: 'STORAGE_DATABASE_URL' });
  assert.deepEqual(findDatabase({ sham_POSTGRES_URL: url }), { url, name: 'sham_POSTGRES_URL' });
  assert.equal(findDatabase({ STORAGE_DATABASE_URL: 'not a url' }).url, '');
  // Neon's separate parts
  const parts = findDatabase({ NEON_PGHOST: 'ep-x.neon.tech', NEON_PGUSER: 'me', NEON_PGPASSWORD: 'p@ss', NEON_PGDATABASE: 'neondb' });
  assert.equal(parts.url, 'postgresql://me:p%40ss@ep-x.neon.tech/neondb?sslmode=require');
  // any setting holding a postgres URL
  assert.equal(findDatabase({ MY_DB: url, GEMINI_API_KEY: 'x' }).name, 'MY_DB');
  assert.deepEqual(databaseHints({ GEMINI_API_KEY: 'x', NEON_PROJECT_ID: 'y', STORAGE_PGHOST: 'z', DATABASE_URL: '' }), ['DATABASE_URL', 'NEON_PROJECT_ID', 'STORAGE_PGHOST']);
  assert.equal(databaseErrorKind(new Error('password authentication failed for user "x"')), 'auth');
  assert.equal(databaseErrorKind(Object.assign(new Error('getaddrinfo ENOTFOUND ep-x'), { code: 'ENOTFOUND' })), 'network');
});

test('community AI, interactive polls, and persistent bookmarks work end-to-end without external API keys', async () => {
  await withApi({ SHAM_DATA_KEY: KEY }, async (base) => {
    const a = await call(base, '/community/auth/register', { body: { name: 'سالم العطار', email: email('ai_a'), password: PASSWORD } });
    const b = await call(base, '/community/auth/register', { body: { name: 'نورا الغراس', email: email('ai_b'), password: PASSWORD } });
    const tokenA = a.data.token as string;
    const tokenB = b.data.token as string;
    await call(base, '/community/me', { method: 'PATCH', token: tokenA, body: { bio: 'متخصص دهن العود المعتق والورد الدمشقي' } });
    await call(base, '/community/me', { method: 'PATCH', token: tokenB, body: { bio: 'خبيرة العود الملكي والعنبر والتركيبات الشرقية' } });

    // 1. AI Compose (poll_ideas + draft + translate)
    const composed = await call(base, '/community/ai/compose', { token: tokenA, body: { mode: 'poll_ideas', text: 'عود معتق', lang: 'ar' } });
    assert.equal(composed.status, 200);
    assert.ok(composed.data.pollSuggestion?.question);
    assert.ok(composed.data.pollSuggestion?.options.length >= 2);
    assert.doesNotMatch(JSON.stringify(composed.data), /gemini|openai|chatgpt|claude|deepseek|openrouter/i);

    // 2. Post with interactive poll + voting + bookmarks
    const pollPost = await call(base, '/community/posts', {
      token: tokenA,
      body: { body: `استطلاع اليوم\n[poll]${JSON.stringify({ q: 'أفضل افتتاحية للعود؟', options: ['برغموت', 'زعفران', 'ورد دمشقي'] })}[/poll]` },
    });
    assert.equal(pollPost.status, 200);

    const voted = await call(base, `/community/posts/${pollPost.data.id}/vote`, { token: tokenB, body: { optionIndex: 1 } });
    assert.equal(voted.status, 200);
    assert.equal(voted.data.myPollVote, 1);
    assert.equal(voted.data.pollVotes['1'], 1);

    const bookmarked = await call(base, `/community/posts/${pollPost.data.id}/bookmark`, { token: tokenB, body: {} });
    assert.equal(bookmarked.status, 200);
    assert.equal(bookmarked.data.bookmarked, true);
    const savedFeed = await call(base, '/community/feed?scope=bookmarks', { token: tokenB });
    assert.ok(savedFeed.data.some((p: { id: string }) => p.id === pollPost.data.id));

    // 3. AI Analyze Post, Reply Assist, Semantic Search, Matchmaking & Profile Insight
    const analysis = await call(base, '/community/ai/analyze-post', {
      token: tokenB,
      body: { body: 'خلطت برغموت مع ورد دمشقي ودهن عود معتق وعنبر', lang: 'ar' },
    });
    assert.equal(analysis.status, 200);
    assert.ok(analysis.data.detectedNotes.top.length > 0 && analysis.data.detectedNotes.base.length > 0);
    assert.ok(analysis.data.suggestedReplies.length >= 2);

    const replyAssist = await call(base, '/community/ai/reply-assist', {
      token: tokenB,
      body: { contextType: 'messenger', text: 'كم نسبة العود المناسبة؟', lang: 'ar' },
    });
    assert.equal(replyAssist.status, 200);
    assert.ok(replyAssist.data.suggestions.length >= 2);

    const search = await call(base, '/community/ai/search', {
      token: tokenB,
      body: { query: 'عود', lang: 'ar' },
    });
    assert.equal(search.status, 200);
    assert.ok(search.data.answer);
    assert.ok(search.data.people.length >= 1);

    const match = await call(base, '/community/ai/matchmaking?lang=ar', { token: tokenA });
    assert.equal(match.status, 200);
    assert.ok(Array.isArray(match.data.matches) && match.data.matches.length >= 1);
    assert.equal('score' in match.data.matches[0], false, 'no fabricated match percentages');

    const profileAi = await call(base, `/community/ai/profile/${b.data.me.handle}?lang=ar`, { token: tokenA });
    assert.equal(profileAi.status, 200);
    assert.ok(profileAi.data.headline);
  });
});

test('Facebook features: stories, groups (public/closed privacy), events RSVP, shares/quotes, comment likes & nested replies, location/tags/pin, cover & poke', async () => {
  await withApi({ SHAM_DATA_KEY: KEY }, async (base) => {
    const a = await call(base, '/community/auth/register', { body: { name: 'زيد العود', email: email('fb_a'), password: PASSWORD } });
    const b = await call(base, '/community/auth/register', { body: { name: 'ريم الورد', email: email('fb_b'), password: PASSWORD } });
    const tokenA = a.data.token as string;
    const tokenB = b.data.token as string;
    const userB = b.data.me;

    // 1. Profile cover persistence + Poke / Wave
    const updatedMe = await call(base, '/community/me', { method: 'PATCH', token: tokenA, body: { cover: 'scene:rose' } });
    assert.equal(updatedMe.status, 200);
    assert.equal(updatedMe.data.cover, 'scene:rose');
    const profA = await call(base, `/community/profile/${a.data.me.handle}`, { token: tokenB });
    assert.equal(profA.data.user.cover, 'scene:rose');

    const poked = await call(base, `/community/poke/${userB.id}`, { token: tokenA, body: {} });
    assert.equal(poked.status, 200);
    const notifsB = await call(base, '/community/notifications', { token: tokenB });
    assert.ok(notifsB.data.some((n: { kind: string }) => n.kind === 'poke'));

    // 2. Persistent 24h Stories + Reactions + Deletion
    const storyRes = await call(base, '/community/stories', {
      token: tokenA,
      body: { title: 'تعتيق دهن عود هندي', caption: 'اليوم 45 في المختبر', image: 'scene:compounding', scentTag: 'عود' },
    });
    assert.equal(storyRes.status, 200);
    const createdStory = storyRes.data.find((s: { title: string }) => s.title === 'تعتيق دهن عود هندي');
    assert.ok(createdStory);
    const storiesList = await call(base, '/community/stories', { token: tokenB });
    assert.ok(storiesList.data.some((s: { id: string }) => s.id === createdStory.id));
    const reactedStory = await call(base, `/community/stories/${createdStory.id}/react`, { token: tokenB, body: { reaction: '🔥' } });
    assert.equal(reactedStory.status, 200);
    assert.equal(reactedStory.data.myReaction, '🔥');
    assert.equal(reactedStory.data.views, 1);
    const delStory = await call(base, `/community/stories/${createdStory.id}`, { method: 'DELETE', token: tokenA });
    assert.equal(delStory.status, 200);

    // 3. Closed Group privacy enforcement + Group Wall posts
    const grp = await call(base, '/community/groups', {
      token: tokenA,
      body: { name: 'مجموعة تركيبات النيش السرية', description: 'مختبر مغلق', category: 'niche', privacy: 'closed', cover: 'scene:niche' },
    });
    assert.equal(grp.status, 200);
    const lockedDetail = await call(base, `/community/groups/${grp.data.id}`, { token: tokenB });
    assert.equal(lockedDetail.data.locked, true);
    const forbiddenPost = await call(base, '/community/posts', {
      token: tokenB,
      body: { body: 'تسلل', groupId: grp.data.id },
    });
    assert.equal(forbiddenPost.status, 403);
    assert.equal(forbiddenPost.data.code, 'NOT_GROUP_MEMBER');

    await call(base, `/community/groups/${grp.data.id}/join`, { token: tokenB, body: {} });
    const memberPost = await call(base, '/community/posts', {
      token: tokenB,
      body: { body: 'أهلاً بزملاء النيش في المجموعة المغلقة', groupId: grp.data.id },
    });
    assert.equal(memberPost.status, 200);
    const unlockedDetail = await call(base, `/community/groups/${grp.data.id}`, { token: tokenB });
    assert.equal(unlockedDetail.data.locked, false);
    assert.ok(unlockedDetail.data.posts.some((p: { id: string }) => p.id === memberPost.data.id));

    // 4. Events + Going / Interested RSVP
    const ev = await call(base, '/community/events', {
      token: tokenA,
      body: {
        title: 'ورشة تقطير الورد الدمشقي',
        description: 'جلسة تطبيقية مباشرة',
        location: 'دمشق — معمل التقطير',
        isOnline: false,
        startsAt: new Date(Date.now() + 86_400_000).toISOString(),
        cover: 'scene:rose',
      },
    });
    assert.equal(ev.status, 200);
    const rsvpEv = await call(base, `/community/events/${ev.data.id}/rsvp`, { token: tokenB, body: { status: 'going' } });
    assert.equal(rsvpEv.status, 200);
    assert.equal(rsvpEv.data.myRsvp, 'going');
    assert.equal(rsvpEv.data.goingCount, 2);

    // 5. Location, Colored Background, Tagged Friends, Pin, Share/Quote & Comment Likes/Replies
    const p1 = await call(base, '/community/posts', {
      token: tokenA,
      body: {
        body: 'جلسة تقييم ثبات العنبر الملكي',
        location: 'دمشق — معمل التقطير والورد',
        bgStyle: 'amber',
        taggedUsers: [userB.id],
      },
    });
    assert.equal(p1.status, 200);
    assert.equal(p1.data.location, 'دمشق — معمل التقطير والورد');
    assert.equal(p1.data.bgStyle, 'amber');
    assert.equal(p1.data.taggedUsers[0].id, userB.id);

    const pinned = await call(base, `/community/posts/${p1.data.id}/pin`, { token: tokenA, body: {} });
    assert.equal(pinned.status, 200);
    assert.equal(pinned.data.pinned, true);

    const shared = await call(base, '/community/posts', {
      token: tokenB,
      body: { body: 'توصية رائعة تستحق التجربة!', sharedPostId: p1.data.id },
    });
    assert.equal(shared.status, 200);
    assert.equal(shared.data.sharedPost?.id, p1.data.id);

    const rootComment = await call(base, `/community/posts/${p1.data.id}/comments`, {
      token: tokenB,
      body: { body: 'ما نسبة المثبت؟' },
    });
    assert.equal(rootComment.status, 200);
    const parentId = rootComment.data[0].id as string;
    const replyComment = await call(base, `/community/posts/${p1.data.id}/comments`, {
      token: tokenA,
      body: { body: '4% أمبروكسان نقي', parentId },
    });
    assert.equal(replyComment.status, 200);
    assert.equal(replyComment.data[1].parentId, parentId);

    const likedComment = await call(base, `/community/comments/${parentId}/like`, { token: tokenA, body: {} });
    assert.equal(likedComment.status, 200);
    assert.equal(likedComment.data.likes, 1);
    assert.equal(likedComment.data.likedByMe, true);

    const notifsAfter = await call(base, '/community/notifications', { token: tokenA });
    const kindsA = notifsAfter.data.map((n: { kind: string }) => n.kind);
    assert.ok(kindsA.includes('share'));
    const notifsBAfter = await call(base, '/community/notifications', { token: tokenB });
    const kindsB = notifsBAfter.data.map((n: { kind: string }) => n.kind);
    assert.ok(kindsB.includes('tag') && kindsB.includes('comment_reply') && kindsB.includes('comment_like'));
  });
});

test('profile editing: saves fields, merges partial private data, uploads/resets banner & avatar, rejects oversized images, exposes createdAt', async () => {
  const userA = await newMember('ProfileA', { phone: '01099887766', city: 'Cairo' });
  const userB = await newMember('ProfileB');

  // Seed address and city
  const withPrivate = await svc.updateProfile(ctx, userA.id, {
    name: 'أحمد العطار',
    bio: 'مطور عطور شرقية ونيش',
    craftLevel: 'perfumer',
    country: 'SA',
    private: { phone: '01099887766', city: 'Riyadh', address: 'Al Olaya 15' },
  });
  assert.equal(withPrivate.name, 'أحمد العطار');
  assert.equal(withPrivate.country, 'SA');
  assert.deepEqual(withPrivate.private, { phone: '01099887766', city: 'Riyadh', address: 'Al Olaya 15' });

  // Partial private update preserves city & address
  const partialPrivate = await svc.updateProfile(ctx, userA.id, {
    private: { phone: '0551122334' },
  });
  assert.deepEqual(partialPrivate.private, { phone: '0551122334', city: 'Riyadh', address: 'Al Olaya 15' });

  // Cover preset scene & valid data-URL banner + avatar upload
  const tinyJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP///w==';
  const sceneUpdated = await svc.updateProfile(ctx, userA.id, { cover: 'scene:rose' });
  assert.equal(sceneUpdated.cover, 'scene:rose');

  const bannerUpdated = await svc.updateProfile(ctx, userA.id, { cover: tinyJpeg, avatar: tinyJpeg });
  assert.equal(bannerUpdated.cover, tinyJpeg);
  assert.equal(bannerUpdated.avatar, tinyJpeg);

  // Reset banner & avatar to null
  const cleared = await svc.updateProfile(ctx, userA.id, { cover: null, avatar: null });
  assert.equal(cleared.cover, null);
  assert.equal(cleared.avatar, null);

  // Reject invalid handles, duplicate handles, and oversized images
  await assert.rejects(svc.updateProfile(ctx, userA.id, { handle: 'ab' }), { code: 'INVALID_HANDLE' });
  await assert.rejects(svc.updateProfile(ctx, userA.id, { handle: userB.handle }), { code: 'HANDLE_TAKEN' });

  const hugeCover = `data:image/jpeg;base64,${'A'.repeat(451 * 1370)}`;
  await assert.rejects(svc.updateProfile(ctx, userA.id, { cover: hugeCover }), { code: 'INVALID_IMAGE' });

  const hugeAvatar = `data:image/jpeg;base64,${'A'.repeat(251 * 1370)}`;
  await assert.rejects(svc.updateProfile(ctx, userA.id, { avatar: hugeAvatar }), { code: 'INVALID_IMAGE' });

  // Public profile exposes createdAt
  const publicView = await social.profile(ctx, userB.id, withPrivate.handle);
  assert.ok(publicView.user.createdAt, 'public user includes createdAt timestamp');
});

test('messenger live chat: open lounges, join/create, history visibility, pinned messages, group & event live chat', async () => {
  const amal = await newMember('AmalLive');
  const tarek = await newMember('TarekLive');
  const outsider = await newMember('OutsiderLive');

  // 1. Create open Live Chat lounge
  const loungeId = await chat.createLiveChat(ctx, amal.id, {
    title: 'سهرة العود الملكي',
    topic: 'موازنة العنبر والعود',
    isOpenLounge: true,
  });
  const loungesForTarek = await chat.liveLounges(ctx, tarek.id);
  const foundLounge = loungesForTarek.find((l) => l.id === loungeId);
  assert.ok(foundLounge, 'open lounge is discoverable');
  assert.equal(foundLounge.joined, false);
  assert.equal(foundLounge.topic, 'موازنة العنبر والعود');

  // Non-member cannot send before joining
  await assert.rejects(chat.send(ctx, tarek.id, loungeId, { text: 'مرحباً' }), { code: 'NOT_FOUND' });

  // Send message before Tarek joins, then Tarek joins and sees room history
  const firstMsg = await chat.send(ctx, amal.id, loungeId, { text: 'أهلاً بالجميع في غرفة اللايف شات ✨' });
  await chat.joinLiveChat(ctx, tarek.id, loungeId);

  const tarekView = await chat.messages(ctx, tarek.id, loungeId);
  assert.equal(tarekView.conversation.kind, 'live');
  assert.ok(tarekView.messages.some((m) => m.id === firstMsg.id), 'new live chat member sees room history');

  // Pin & unpin message
  const pinnedRes = await chat.pinMessage(ctx, amal.id, loungeId, firstMsg.id);
  assert.equal(pinnedRes.pinnedMessage?.id, firstMsg.id);
  assert.equal((await chat.messages(ctx, tarek.id, loungeId)).conversation.pinnedMessage?.id, firstMsg.id);
  await chat.pinMessage(ctx, amal.id, loungeId, null);
  assert.equal((await chat.messages(ctx, tarek.id, loungeId)).conversation.pinnedMessage, null);

  // 2. Group Live Chat access control
  const grp = await social.createGroup(ctx, amal.id, {
    name: 'مختبر النيش الخاص',
    description: 'جلسات التقييم المباشرة',
    category: 'niche',
    privacy: 'closed',
  });
  await assert.rejects(chat.openGroupChat(ctx, outsider.id, grp.id), { code: 'NOT_GROUP_MEMBER' });
  const groupChatId = await chat.openGroupChat(ctx, amal.id, grp.id);
  await social.joinGroup(ctx, outsider.id, grp.id);
  assert.equal(await chat.openGroupChat(ctx, outsider.id, grp.id), groupChatId);

  // 3. Event Live Chat
  const evt = await social.createEvent(ctx, amal.id, {
    title: 'لقاء العطارين المباشر',
    description: 'حوار مفتوح',
    isOnline: true,
    startsAt: new Date(Date.now() + 86_400_000).toISOString(),
  });
  const evtChatA = await chat.openEventChat(ctx, amal.id, evt.id);
  const evtChatB = await chat.openEventChat(ctx, tarek.id, evt.id);
  assert.equal(evtChatA, evtChatB);
});

test('salon discussions & event deletion: persistent threads, replies, votes, accept solution, delete permissions', async () => {
  const writer = await newMember('SalonWriter');
  const helper = await newMember('SalonHelper');

  const created = await social.createDiscussion(ctx, writer.id, {
    category: 'maceration',
    title: 'اختبار التعتيق البارد للعطور الشرقية',
    content: 'هل 45 يوم على 15 درجة كافية؟',
    tags: ['تعتيق', '#عود'],
  });
  assert.equal(created.upvotes, 1);
  assert.deepEqual(created.tags, ['تعتيق', 'عود']);

  const listed = await social.listDiscussions(ctx, helper.id, { category: 'maceration' });
  assert.ok(listed.some((d) => d.id === created.id));

  // Voting toggles cleanly
  const voted = await social.voteDiscussion(ctx, helper.id, 'discussion', created.id);
  assert.equal(voted.upvotes, 2);
  assert.equal(voted.userVoted, true);

  // Helper replies and notifies writer
  const afterReply = await social.addDiscussionReply(ctx, helper.id, created.id, 'نعم، مع زجاج عسلي معتم النتائج ممتازة');
  assert.equal(afterReply.repliesCount, 1);
  assert.equal(afterReply.replies.length, 1);
  const replyId = afterReply.replies[0].id;
  const writerNotifs = await social.notifications(ctx, writer.id);
  assert.ok(writerNotifs.some((n) => n.kind === 'discussion_reply'));

  // Upvote reply
  const replyVote = await social.voteDiscussion(ctx, writer.id, 'reply', replyId);
  assert.equal(replyVote.upvotes, 1);
  assert.equal(replyVote.userVoted, true);

  // Only thread owner can accept a solution
  await assert.rejects(social.acceptDiscussionReply(ctx, helper.id, created.id, replyId), { code: 'FORBIDDEN' });
  const accepted = await social.acceptDiscussionReply(ctx, writer.id, created.id, replyId);
  assert.equal(accepted.solved, true);
  assert.equal(accepted.replies[0].isAccepted, true);

  // Only author can delete discussion or event
  await assert.rejects(social.deleteDiscussion(ctx, helper.id, created.id), { code: 'NOT_FOUND' });
  await social.deleteDiscussion(ctx, writer.id, created.id);
  assert.ok(!(await social.listDiscussions(ctx, writer.id, { category: 'maceration' })).some((d) => d.id === created.id));

  const evt = await social.createEvent(ctx, writer.id, { title: 'فعالية مؤقتة', isOnline: true });
  await assert.rejects(social.deleteEvent(ctx, helper.id, evt.id), { code: 'NOT_FOUND' });
  await social.deleteEvent(ctx, writer.id, evt.id);
  assert.ok(!(await social.listEvents(ctx, writer.id)).some((e) => e.id === evt.id));
});


