// Avtomatik sinov: node --test server/test.js   (haqiqiy data/ va .env ga tegmaydi)
'use strict';
const test = require('node:test'), assert = require('node:assert'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'maleton-')), PORT = 3917, TGPORT = 3918, U = `http://127.0.0.1:${PORT}`, TOKEN = '123456:' + 'A'.repeat(30);
let hook = '', srv, tgs, updates = [], uid = 1, slow = 0; const sent = [];
const jar = () => { const c = {}; const f = async (p, body, raw) => {
  const r = await fetch(U + p, { method: body !== undefined ? 'POST' : 'GET', headers: { cookie: Object.entries(c).map(([k, v]) => `${k}=${v}`).join('; ') }, body: raw ? body : body !== undefined ? JSON.stringify(body) : undefined });
  for (const s of r.headers.getSetCookie()) { const [k, v] = s.split(';')[0].split('='); c[k] = v; }
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch (e) { j = t; } return { s: r.status, j }; }; return f; };
const wait = async (fn, ms = 6000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error('kutish vaqti tugadi'); await new Promise(r => setTimeout(r, 50)); } };
const boot = async () => { srv = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: { ...process.env, DATA_DIR: path.join(DIR, 'data'), ENV_FILE: path.join(DIR, '.env'), TG_API: `http://127.0.0.1:${TGPORT}` }, stdio: ['ignore', 'ignore', 'inherit'] }); await wait(() => fetch(U + '/healthz').then(r => r.ok, () => false)); };
const stop = () => new Promise(r => { srv.once('exit', r); srv.kill(); });
const order = (o = {}) => ({ name: 'Aziz', phone: '+998901234567', ship: { mode: 'city', addr: 'Chilonzor' }, items: [{ id: 'k1', ml: '20', qty: 2, b: 'standart' }], ...o });
const page = async () => (await fetch(U + '/')).text();
const admin = jar();
test.before(async () => {
  fs.writeFileSync(path.join(DIR, '.env'), `PORT=${PORT}\nADMIN_PASSWORD=sinov-parol-1\nTRUST_PROXY=0`);
  tgs = http.createServer((q, r) => { let b = ''; q.on('data', c => b += c).on('end', async () => { const m = q.url.split('/').pop(); let p; try { p = JSON.parse(b || '{}'); } catch (e) { p = { multipart: b, chat_id: +/name="chat_id"\r\n\r\n(\d+)/.exec(b)[1] }; } let result = true, ok = q.url.includes(TOKEN);
    if (p.chat_id === 13) return r.end(JSON.stringify({ ok: false, error_code: 403, description: 'blocked' }));
    if (p.chat_id === 14 && !slow++) return r.end(JSON.stringify({ ok: false, error_code: 429, parameters: { retry_after: 0.1 } }));
    if (m === 'getWebhookInfo') result = { url: hook }; else if (m === 'getMe') result = { username: 'maleton_test_bot' }; else if (m === 'getUpdates') { for (let i = 0; i < 20 && !updates.length; i++) await new Promise(x => setTimeout(x, 25)); if (r.destroyed) return; result = updates.splice(0); } else { sent.push({ m, ...p }); if (m === 'sendMessage') result = { message_id: sent.length }; if (m === 'sendPhoto') result = { photo: [{ file_id: 'kichik' }, { file_id: 'katta' }] }; }
    r.end(JSON.stringify({ ok, result })); }); }).listen(TGPORT);
  await boot();
});
test.after(async () => { await stop(); tgs.closeAllConnections(); tgs.close(); fs.rmSync(DIR, { recursive: true, force: true }); });

test('sahifa va himoya', async () => {
  const h = await page(); assert.match(h, /<em>noyob<\/em>/); assert.doesNotMatch(h, /\{\{|\/\*DATA\*\/|Demo prototip/);
  assert.equal((await jar()('/api/admin/state')).s, 401); assert.equal((await jar()('/api/admin/product', {})).s, 401);
  for (const p of ['/img/..%2f..%2fserver%2f.env', '/img/yuklangan/..%2f..%2forders.json', '/img/%E0%A4%A']) assert.equal((await fetch(U + p)).status, 404);
  assert.equal((await admin('/api/admin/login', { password: 'xato' })).s, 401); assert.equal((await admin('/api/admin/login', { login: 'admin', password: 'sinov-parol-1' })).s, 200);
});
test('buyurtma: narx serverda, tahrir va tarix', async () => {
  const c = jar(), S = (await admin('/api/admin/state')).j, k1 = S.klassika.find(p => p.id === 'k1');
  const r = await c('/api/order', order({ items: [{ id: 'k1', ml: '20', qty: 2, b: 'premium', price: 1 }] })); assert.equal(r.j.no, 'MT-1001');
  for (const bad of [{ items: [] }, { items: [null] }, { ship: null, items: [{ kit: 'constructor' }] }, { items: [{ id: 'yoq', ml: '20' }] }, { phone: '12' }]) assert.equal((await c('/api/order', order(bad))).s, 400);
  let o = (await admin('/api/admin/state')).j.orders[0]; assert.equal(o.total, k1.prices[20] * 2 + 30000);
  o = (await admin('/api/admin/order-edit', { no: o.no, chegirma: 10000, yetkazish: 0, tolov: 'click', izoh: 'x' })).j; assert.equal(o.total, k1.prices[20] * 2 - 10000); assert.equal(o.log.length, 1);
  assert.equal((await admin('/api/admin/order-edit', { no: o.no, chegirma: 1e8 })).s, 400);
  assert.equal((await admin('/api/admin/order-status', { no: o.no, status: 'tasdiqlandi' })).j.status, 'tasdiqlandi'); assert.equal((await admin('/api/admin/order-status', { no: o.no, status: 'constructor' })).s, 400);
});
test("katalog: rasm, qo'shish, tartib, tugagan, o'chirish", async () => {
  assert.equal((await admin('/api/admin/upload', Buffer.from('<script>alert(1)</script>'), true)).s, 400);
  const png = Buffer.concat([Buffer.from([0x89, 80, 78, 71, 13, 10, 26, 10]), Buffer.alloc(40)]), up = (await admin('/api/admin/upload', png, true)).j.path;
  assert.equal((await fetch(`${U}/${up}`)).status, 200);
  const patch = { name: "Yangi O'zbek", prices: { 20: 100000 }, notes: [{ n: 'Oud', img: 'oud' }, { n: 'Sirli', img: '' }], img: up };
  assert.equal((await admin('/api/admin/product', { kind: 'originals', patch: { ...patch, img: 'img/../../server/.env' } })).s, 400);
  const p = (await admin('/api/admin/product', { kind: 'originals', patch })).j; assert.equal(p.id, 'yangi_ozbek'); assert.deepEqual(p.ing, ['oud', '']); assert.match(await page(), /yangi_ozbek/);
  await admin('/api/admin/product-move', { kind: 'originals', id: p.id, dir: 1 }); assert.equal((await admin('/api/admin/state')).j.originals[1].id, p.id);
  await admin('/api/admin/product', { kind: 'originals', id: p.id, patch: { tugagan: true } }); assert.equal((await jar()('/api/order', order({ items: [{ id: p.id, ml: '20', qty: 1 }] }))).s, 400);
  const before = (await admin('/api/admin/state')).j.klassika[0].prices[20]; await admin('/api/admin/bulk-price', { kind: 'klassika', percent: 10, ids: ['k1'] });
  const now = (await admin('/api/admin/state')).j.klassika; assert.equal(now[0].prices[20], Math.round(before * 1.1 / 1000) * 1000);
  assert.equal((await admin('/api/admin/product-delete', { kind: 'originals', id: p.id })).s, 200); assert.doesNotMatch(await page(), /yangi_ozbek/);
});
test('sozlama, mazmun, toifa', async () => {
  const S = (await admin('/api/admin/state')).j;
  assert.equal((await admin('/api/admin/settings', { sizes: [20, 30, 50], bottles: [...S.settings.bottles, { name: 'Kristall', price: 90000, min: 50 }], delivery: { region: { label: 'BTS', price: 1, off: true } } })).s, 200);
  assert.equal((await jar()('/api/order', order({ ship: { mode: 'region', region: 'Buxoro' } }))).s, 400); assert.equal((await admin('/api/admin/settings', { sizes: [7] })).s, 400);
  const c = (await admin('/api/admin/kontent', { hero: { title: '<b>Salom</b> *dunyo*' }, toifalar: [{ name: 'Yozgi' }], yashirin: ['refil'] })).j; assert.equal(c.toifalar[0].id, 'yozgi');
  await admin('/api/admin/product', { kind: 'klassika', id: 'k1', patch: { toifa: ['yozgi', 'yoq'] } }); let k1 = (await admin('/api/admin/state')).j.klassika[0]; assert.deepEqual(k1.toifa, ['yozgi']); assert.equal(k1.prices[10], undefined);
  assert.match(await page(), /&lt;b&gt;Salom&lt;\/b&gt; <em>dunyo<\/em>/);
  await admin('/api/admin/kontent', { toifalar: [] }); k1 = (await admin('/api/admin/state')).j.klassika[0]; assert.deepEqual(k1.toifa, []);
  assert.equal((await admin('/api/admin/kontent', { aloqa: { map: 'javascript:alert(1)' } })).s, 400);
});
test('Telegram: ulash, xabar, mijoz kirishi', async () => {
  assert.equal((await admin('/api/admin/bot', { token: '999999:' + 'B'.repeat(30), chat: '' })).s, 400); assert.equal((await admin('/api/admin/bot', { token: TOKEN, chat: '-100500' })).s, 200);
  await wait(async () => (await admin('/api/admin/state')).j.bot.on);
  const c = jar(), thief = jar(), a = (await c('/api/auth/start', {})).j, from = { id: 77, first_name: 'Aziz', username: 'aziz' }, chat = { id: 77, type: 'private' }; await thief('/api/auth/start', {});
  updates.push({ update_id: uid++, message: { chat, from, text: '/start login_' + a.code } }); await wait(() => sent.some(m => m.reply_markup?.keyboard));
  updates.push({ update_id: uid++, message: { chat, from, contact: { user_id: 5, phone_number: '998900000000' } } }); await wait(() => sent.some(m => /Faqat o'zingiz/.test(m.text)));
  updates.push({ update_id: uid++, message: { chat, from, contact: { user_id: 77, phone_number: '998901234567' } } }); await wait(() => sent.some(m => /tasdiqlaysizmi/.test(m.text)));
  updates.push({ update_id: uid++, callback_query: { id: '1', from: { id: 88 }, data: 'l:ok:' + a.code } }); await wait(() => sent.some(m => m.m === 'answerCallbackQuery'));
  assert.equal((await c('/api/auth/status?code=' + a.code)).j.status, 'pending');
  updates.push({ update_id: uid++, callback_query: { id: '2', from, data: 'l:ok:' + a.code, message: { chat, message_id: 9 } } }); await wait(() => sent.some(m => /Kirdingiz/.test(m.text)));
  assert.equal((await thief('/api/auth/status?code=' + a.code)).j.status, 'expired'); assert.equal((await c('/api/auth/status?code=' + a.code)).j.status, 'ok'); assert.equal((await c('/api/auth/status?code=' + a.code)).j.status, 'expired');
  const me = (await c('/api/me')).j.user; assert.equal(me.orders[0].no, 'MT-1001'); assert.equal(me.orders[0].izoh, undefined); assert.equal((await thief('/api/me')).s, 401);
  const o = (await c('/api/order', order())).j; const msg = await wait(() => sent.find(m => m.chat_id === '-100500' && m.text.includes(o.no))); assert.ok(msg.reply_markup.inline_keyboard.length);
  updates.push({ update_id: uid++, callback_query: { id: '3', from: { id: 1, first_name: 'Sotuvchi' }, data: `s:${o.no}:tasdiqlandi`, message: { chat: { id: -100500 }, message_id: 1 } } });
  await wait(() => sent.some(m => m.chat_id === 77 && /tasdiqlandi/.test(m.text)));
});
test('rollar: Telegram foydalanuvchisiga beriladi, panelga raqam bilan kiriladi', async () => {
  await stop(); await boot(); await wait(async () => (await admin('/api/admin/state')).j.bot.on);   // kirish cheklovi (daqiqada 5 ta) yangidan boshlansin
  const from = { id: 77, first_name: 'Aziz', username: 'aziz' }, chat = { id: 77, type: 'private' }, state = async () => (await admin('/api/admin/state')).j;
  const enter = async (j, f, pick) => { const a = (await j('/api/auth/start', { panel: true })).j; assert.ok(a.num >= 10 && a.num < 100); const at = sent.length;
    updates.push({ update_id: uid++, message: { chat: { id: f.id, type: 'private' }, from: f, text: '/start login_' + a.code } }); const m = await wait(() => sent.slice(at).find(x => x.chat_id === f.id));
    if (!m.reply_markup) return (await j('/api/auth/status?code=' + a.code)).j.status;
    const nums = m.reply_markup.inline_keyboard[0].map(x => +x.text); assert.equal(nums.length, 3); assert.ok(nums.includes(a.num));
    updates.push({ update_id: uid++, callback_query: { id: 'p', from: f, data: `l:ok:${a.code}:${pick ? a.num : nums.find(n => n !== a.num)}`, message: { chat, message_id: 1 } } });
    return wait(async () => { const s = (await j('/api/auth/status?code=' + a.code)).j.status; return s !== 'pending' && s; }); };
  assert.equal(await enter(jar(), { id: 90, first_name: 'Begona' }, true), 'norole');
  assert.equal((await admin('/api/admin/role', { tgId: 77, role: 'constructor' })).s, 400); assert.equal((await admin('/api/admin/role', { tgId: 5, role: 'ega' })).s, 400);
  assert.equal((await admin('/api/admin/role', { tgId: 77, role: 'sotuvchi' })).s, 200);
  const st = jar(); assert.equal(await enter(st, from, false), 'denied'); assert.equal((await st('/api/admin/state')).s, 401);
  assert.equal(await enter(st, from, true), 'ok'); const s = (await st('/api/admin/state')).j; assert.equal(s.who.role, 'sotuvchi'); assert.equal(s.klassika, undefined); assert.equal(s.xabarlar, undefined); assert.equal((await st('/api/me')).j.user.panel, true);
  for (const p of ['product', 'settings', 'kontent', 'upload', 'role', 'bot', 'password', 'xabar', 'xabar-soni', 'xabar-sinov', 'xabar-toxtat']) assert.equal((await st('/api/admin/' + p, {})).s, 403);
  for (const p of ['backup', 'stats']) assert.equal((await st('/api/admin/' + p)).s, 403);
  await admin('/api/admin/role', { tgId: 77, role: 'ega' }); assert.equal((await st('/api/admin/stats')).s, 200); assert.equal((await st('/api/admin/role', { tgId: 77, role: '' })).s, 400);
  // oddiy sayt kirishi rol egasi uchun ham panel ochmaydi
  const c = jar(), a = (await c('/api/auth/start', {})).j; updates.push({ update_id: uid++, message: { chat, from, text: '/start login_' + a.code } }); updates.push({ update_id: uid++, callback_query: { id: 'q', from, data: 'l:ok:' + a.code, message: { chat, message_id: 1 } } });
  await wait(async () => (await c('/api/auth/status?code=' + a.code)).j.status === 'ok'); assert.equal((await c('/api/me')).s, 200); assert.equal((await c('/api/admin/state')).s, 401);
  await admin('/api/admin/role', { tgId: 77, role: '' }); assert.equal((await st('/api/admin/state')).s, 401); assert.equal((await state()).users.find(u => u.tgId === 77).role, undefined);
});
test('xabar: filtr, yuborish, /stop, bloklash', async () => {
  const start = (id, text = '/start') => updates.push({ update_id: uid++, message: { chat: { id, type: 'private' }, from: { id, first_name: 'U' + id }, text } }), state = async () => (await admin('/api/admin/state')).j, soni = async f => (await admin('/api/admin/xabar-soni', f)).j;
  for (const id of [13, 14, 15]) start(id); start(16); start(16, '/stop'); await wait(async () => (await state()).users.find(u => u.tgId === 16)?.stop);
  assert.equal((await soni({ who: 'hammasi' })).stop, 1); assert.deepEqual((await soni({ who: 'xaridor' })).names, ['Aziz']); assert.equal((await soni({ who: 'xaridsiz' })).n, 4); assert.equal((await soni({ who: 'doimiy' })).n, 1); assert.equal((await soni({ who: 'uzoq', kun: 30 })).n, 0); assert.equal((await soni({ who: 'yaqinda', kun: 7 })).n, 1);
  assert.equal((await soni({ who: 'hammasi', atir: 'k1' })).n, 1); assert.equal((await soni({ who: 'hammasi', atir: 'k2' })).n, 0); assert.equal((await soni({ who: 'hammasi', hudud: 'toshkent' })).n, 1); assert.equal((await soni({ who: 'hammasi', hudud: 'viloyat' })).n, 0); assert.equal((await soni({ who: 'hammasi', min: 1e9 })).n, 0);
  assert.equal((await admin('/api/admin/xabar-soni', { who: 'constructor' })).s, 400);
  const x = { text: 'Salom, {ism}!', btn: 'Ochish', url: 'https://maleton.uz/', filter: { who: 'xaridsiz' } };
  for (const bad of [{ text: '' }, { url: 'http://a.uz' }, { url: 'javascript:alert(1)' }, { btn: '' }, { img: 'img/../.env' }, { filter: { who: 'uzoq', kun: 30 } }]) assert.equal((await admin('/api/admin/xabar', { ...x, ...bad })).s, 400);
  assert.equal((await admin('/api/admin/xabar', x)).j.n, 4); let h = await wait(async () => { const v = (await state()).xabarlar[0]; return v.status === 'tugadi' && v; }, 9000);
  assert.deepEqual([h.ok, h.blocked, h.fail, h.ids], [3, 1, 0, undefined]); const got = sent.filter(m => /^Salom, /.test(m.text || '')); assert.deepEqual(got.map(m => m.chat_id).sort(), [14, 15, 90]); assert.match(got.find(m => m.chat_id === 15).text, /^Salom, U15![^]*\/stop$/);
  assert.equal((await soni({ who: 'xaridsiz' })).blocked, 1);
  const up = (await admin('/api/admin/upload', Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40)]), true)).j.path;
  await admin('/api/admin/xabar', { ...x, img: up }); await wait(async () => (await state()).xabarlar[0].status === 'tugadi'); const ph = sent.filter(m => m.m === 'sendPhoto'); assert.equal(ph.length, 3); assert.ok(ph[0].multipart); assert.equal(ph[1].photo, 'katta');
});
test('mini app: imzo, avtomatik kirish, panel, bot tugmalari', async () => {
  const crypto = require('crypto'), hmac = (k, v) => crypto.createHmac('sha256', k).update(v).digest();
  const init = (user, age = 0, token = TOKEN) => { const q = { auth_date: String(Math.floor(Date.now() / 1000) - age), query_id: 'q', user: JSON.stringify(user) }; q.hash = hmac(hmac('WebAppData', token), Object.keys(q).sort().map(k => k + '=' + q[k]).join('\n')).toString('hex'); return new URLSearchParams(q).toString(); };
  const env = path.join(DIR, '.env'), old = fs.readFileSync(env, 'utf8'); await stop(); fs.writeFileSync(env, old.replace(/^SITE_URL=.*$/m, '') + '\nSITE_URL=https://maleton.uz\n'); const at = sent.length; await boot();
  await wait(() => sent.slice(at).some(m => m.m === 'setMyCommands')); assert.equal(sent.slice(at).find(m => m.m === 'setChatMenuButton').menu_button.web_app.url, 'https://maleton.uz/');
  const ali = { id: 501, first_name: 'Ali' }, c = jar();
  for (const bad of [init(ali, 0, '1:B'), init(ali, 90000), init(ali).replace('Ali', 'Vali'), '']) assert.equal((await c('/api/auth/telegram', { tg: bad })).s, 400);
  assert.equal((await c('/api/me')).s, 401); assert.equal((await c('/api/auth/telegram', { tg: init(ali) })).s, 200); assert.equal((await c('/api/me')).j.user.name, 'Ali');
  const me = h => fetch(U + '/api/me', { headers: { 'x-tg-init': h } }).then(r => r.status); assert.equal(await me(init(ali)), 200); assert.equal(await me(init(ali, 0, '1:B')), 401);
  assert.equal((await c('/api/auth/telegram', { tg: init(ali), panel: true })).s, 403); await admin('/api/admin/login', { password: (/^ADMIN_PASSWORD=(.*)$/m.exec(old) || [])[1] });
  assert.equal((await admin('/api/admin/role', { tgId: 501, role: 'sotuvchi' })).s, 200);
  assert.equal((await c('/api/auth/telegram', { tg: init(ali, 7200), panel: true })).s, 400); assert.equal((await c('/api/admin/state')).s, 401);
  assert.equal((await c('/api/auth/telegram', { tg: init(ali), panel: true })).s, 200); assert.equal((await c('/api/admin/state')).j.who.role, 'sotuvchi');
  const o = (await jar()('/api/order', order({ phone: '+998907654321', tg: init(ali) }))).j; const m = await wait(() => sent.find(x => x.chat_id === 501 && /qabul qilindi/.test(x.text || '')));
  assert.match(m.text, new RegExp(o.no)); assert.equal(m.reply_markup.inline_keyboard[0][0].web_app.url, 'https://maleton.uz/?sahifa=buyurtmalar');
  updates.push({ update_id: uid++, message: { chat: { id: 501, type: 'private' }, from: ali, text: '/buyurtmalarim' } }); assert.match((await wait(() => sent.find(x => x.chat_id === 501 && /^Oxirgi/.test(x.text || '')))).text, new RegExp(o.no));
  await admin('/api/admin/role', { tgId: 501, role: 'ega' }); const n = sent.length;
  for (const [url, want] of [['https://maleton.uz/#atir-olmazor', { web_app: { url: 'https://maleton.uz/?utm_source=telegram&sahifa=atir-olmazor' } }], ['https://t.me/x', { url: 'https://t.me/x' }]]) { assert.equal((await c('/api/admin/xabar-sinov', { text: 'S', btn: 'B', url })).s, 200); const b = sent.at(-1).reply_markup.inline_keyboard[0][0]; assert.deepEqual(b, { text: 'B', ...want }); }
  assert.ok(sent.length > n); await stop(); fs.writeFileSync(env, old); await boot();
});
test("bot boshqa tizimga ulangan bo'lsa unga tegilmaydi", async () => {
  hook = 'https://boshqa.uz/hook/maxfiy'; await stop(); const at = sent.length; await boot(); const bot = async () => (await admin('/api/admin/state')).j.bot;
  await wait(async () => (await bot()).busy === 'boshqa.uz'); assert.equal((await bot()).on, false); assert.equal(sent.length, at);
  const r = await admin('/api/admin/bot', { token: TOKEN, chat: '' }); assert.equal(r.s, 400); assert.match(r.j.error, /boshqa\.uz/); assert.doesNotMatch(r.j.error, /maxfiy/);
  hook = ''; await stop(); await boot(); await wait(async () => (await bot()).on);
});
test('tashriflar hisobi', async () => {
  const c = jar(), h = b => c('/api/hit', b), days = async () => Object.values((await admin('/api/admin/stats')).j);
  await h({ e: 'visit', u: true, src: 'telegram', m: true }); await h({ e: 'visit', u: false }); await h({ e: 'view', u: true, id: 'k1' }); await h({ e: 'cart', u: true, id: 'k1' });
  await h({ e: 'view', id: '__proto__' }); await h({ e: 'constructor' }); await h({ e: 'visit', u: true, src: '__proto__' }); await h(null);
  const before = JSON.stringify(await days()); await admin('/api/hit', { e: 'visit', u: true }); assert.equal(JSON.stringify(await days()), before);
  const d = (await days())[0]; assert.deepEqual(d.n, { visit: 3, view: 2, cart: 1 }); assert.deepEqual(d.u, { visit: 2, view: 1, cart: 1 }); assert.deepEqual(d.src, { telegram: 1, boshqa: 1 }); assert.equal(d.tel, 1); assert.deepEqual(d.p, { k1: [1, 1] });
  assert.equal((await jar()('/api/admin/stats')).s, 401);
});
test("qayta ishga tushirish, parol, buzilgan fayl", async () => {
  await stop(); await boot(); assert.equal((await admin('/api/admin/state')).j.orders.length, 3);
  assert.equal((await admin('/api/admin/password', { old: 'sinov-parol-1', password: 'yangi-parol-2' })).s, 200); assert.equal((await admin('/api/admin/state')).s, 200); assert.match(fs.readFileSync(path.join(DIR, '.env'), 'utf8'), /^ADMIN_PASSWORD=yangi-parol-2$/m);
  assert.equal((await admin('/api/admin/backup')).j.orders.length, 3); assert.equal(fs.readdirSync(path.join(DIR, 'data', 'zaxira')).length, 1);
  const f = path.join(DIR, 'data', 'orders.json'); fs.writeFileSync(f, '[{"no":'); assert.equal((await jar()('/api/order', order())).s, 500); assert.equal(fs.readFileSync(f, 'utf8'), '[{"no":');
});
