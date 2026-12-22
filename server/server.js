// Maleton Parfum serveri: sayt + buyurtmalar + boshqaruv paneli + Telegram bot.
// Tashqi kutubxonalar kerak emas. Ishga tushirish:  node server.js   (Node 20+)
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');

const { SITE, UPLOADS, read, write, backup, dump } = require('./baza');
const K = require('./katalog'), Stat = require('./statistika');
const { Bad, clean, money, catalog } = K;
const ENV_FILE = process.env.ENV_FILE || path.join(__dirname, '.env');
const TG_API = process.env.TG_API || 'https://api.telegram.org';

// ---------- sozlamalar (.env)
function loadEnv() {
  const env = {};
  if (fs.existsSync(ENV_FILE)) for (const line of fs.readFileSync(ENV_FILE, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/); if (m) env[m[1]] = m[2];
  }
  return env;
}
const env = loadEnv();
if (!env.ADMIN_PASSWORD) {            // birinchi ishga tushirishda parol yaratiladi
  env.ADMIN_PASSWORD = crypto.randomBytes(9).toString('base64url');
  fs.appendFileSync(ENV_FILE, `${fs.existsSync(ENV_FILE) ? '\n' : ''}ADMIN_PASSWORD=${env.ADMIN_PASSWORD}\n`);
  console.log('Boshqaruv paneli uchun parol yaratildi va server/.env fayliga yozildi.');
}
const PORT = +(env.PORT || process.env.PORT || 3000);
let BOT_TOKEN = env.BOT_TOKEN || '', BOT_NAME = '', BOT_BUSY = '';   // BOT_BUSY: bot boshqa tizimga ulangan bo'lsa, uning manzili
let ADMIN_CHAT_ID = env.ADMIN_CHAT_ID || '';
const SITE_URL = (env.SITE_URL || '').replace(/\/$/, '');
const HTTPS = SITE_URL.startsWith('https://');
const seller = () => catalog().kontent.aloqa.telegram;
function setEnv(values) {                 // .env dagi qatorlarni almashtiradi, qolganiga tegmaydi
  let txt = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, 'utf8') : '';
  for (const [k, v] of Object.entries(values)) {
    env[k] = v; const line = `${k}=${v}`, re = new RegExp(`^\\s*${k}\\s*=.*$`, 'm');
    txt = re.test(txt) ? txt.replace(re, () => line) : txt.replace(/\n*$/, m => (txt ? '\n' : '') + line + '\n');
  }
  fs.writeFileSync(ENV_FILE, txt, { mode: 0o600 });
}
const orders = () => read('orders', []);

// ---------- sayt sahifasi
const escHtml = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function renderSite() {
  const c = catalog(), vis = l => l.filter(p => !p.hidden);
  const settings = { ...c.settings, delivery: Object.fromEntries(Object.entries(c.settings.delivery).filter(([, d]) => !d.off)) };
  const data = { originals: vis(c.originals), klassika: vis(c.klassika), settings, kontent: c.kontent, server: true, bot: !!BOT_NAME };
  const tpl = fs.readFileSync(path.join(SITE, 'template.html'), 'utf8').replace(/<div class="demo">[^<]*<\/div>/, '')
    .replace(/\{\{([\w.]+)\}\}/g, (_, k) => escHtml(k.split('.').reduce((v, x) => v[x], c.kontent)).replace(/\*(.+?)\*/g, '<em>$1</em>'))
    .replace('/*DATA*/', () => JSON.stringify(data).replace(/</g, '\\u003c'));
  const cut = tpl.indexOf('</style>') + '</style>'.length;
  const desc = "Maleton Parfum: mualliflik atirlari va 500 dan ortiq dunyo atirlarining kuchaytirilgan talqinlari. Toshkent, butun O'zbekiston bo'ylab yetkazib berish.";
  return `<!doctype html>
<html lang="uz"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="description" content="${desc}">
<meta name="theme-color" content="#0f3d30">
<meta property="og:type" content="website"><meta property="og:title" content="Maleton Parfum"><meta property="og:description" content="${desc}">
${SITE_URL ? `<meta property="og:url" content="${SITE_URL}/"><meta property="og:image" content="${SITE_URL}/img/og.jpg"><link rel="canonical" href="${SITE_URL}/">` : ''}
<link rel="icon" type="image/png" href="img/favicon.png">
<style>body{margin:0}img{max-width:100%}[hidden]{display:none!important}</style>
<script src="https://telegram.org/js/telegram-web-app.js"></script>
${tpl.slice(0, cut)}
</head><body>
${tpl.slice(cut)}
</body></html>`;
}

// ---------- buyurtma hisobi (narxlar faqat serverda hisoblanadi)
const KITS = { namuna: { pick: 3, name: "Namuna to'plami", ml: '2' }, quti: { pick: 3, ml: '30', name: 'Maleton qutisi' }, juftlik: { pick: 2, ml: '50', name: "Juftlik to'plami" }, sertifikat: { name: "Sovg'a sertifikati" } };
const fmt = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + " so'm";
function buildOrder(body, tgUser) {
  const c = catalog(), s = c.settings;
  const all = [...c.originals, ...c.klassika].filter(p => !p.hidden && !p.tugagan);
  const byId = Object.fromEntries(all.map(p => [p.id, p]));
  const name = clean(body.name, 60), digits = String(body.phone || '').replace(/\D/g, '');
  if (name.length < 2) throw new Bad('Ismingizni yozing.');
  if (!/^998\d{9}$/.test(digits)) throw new Bad("Telefon raqamini to'liq yozing.");
  if (!Array.isArray(body.items) || !body.items.length || body.items.length > 30) throw new Bad("Savat bo'sh.");
  const mode = (body.ship && body.ship.mode) || 'pickup';
  const del = s.delivery && s.delivery[mode]; if (!del || del.off) throw new Bad("Qabul qilish usulini tanlang.");
  const region = clean(body.ship && body.ship.region, 40); if (mode === 'region' && !region) throw new Bad('Viloyatni tanlang.');
  const items = [];
  for (const it of body.items) {
    if (!it || typeof it !== 'object') throw new Bad("Savat noto'g'ri.");
    const qty = Math.max(1, Math.min(20, parseInt(it.qty, 10) || 1));
    if (it.kit) {
      const k = Object.hasOwn(KITS, it.kit) && KITS[it.kit], g = c.kontent.sovgalar.find(x => x.id === it.kit); if (!k || !g || g.hidden) throw new Bad("Noma'lum sovg'a turi.");
      if (it.kit === 'sertifikat') {
        const amount = +it.amount; if (!(s.gifts.sertifikat || []).includes(amount)) throw new Bad("Sertifikat summasi noto'g'ri.");
        items.push({ title: g.name, detail: clean(it.sub, 200), price: amount, qty });
      } else {
        const picks = [...new Set(Array.isArray(it.picks) ? it.picks : [])].map(id => byId[id]);
        if (picks.length !== k.pick || picks.some(p => !p)) throw new Bad(`${k.name}: ${k.pick} ta turli atir tanlang.`);
        const price = it.kit === 'namuna' ? s.gifts.namuna : picks.reduce((a, p) => a + (p.prices[k.ml] || NaN), 0);
        if (!Number.isFinite(price)) throw new Bad(`${k.name}: tanlangan atirlardan biri bu hajmda yo'q.`);
        items.push({ title: g.name, detail: picks.map(p => p.name).join(', ') + ' · ' + k.ml + ' ml', price, qty });
      }
    } else {
      const p = byId[it.id]; const base = p && p.prices[it.ml];
      if (!base) throw new Bad("Savatdagi atirlardan biri endi sotuvda yo'q. Sahifani yangilang.");
      const b = (s.bottles || []).find(x => x.id === it.b) || { id: 'standart', name: '', price: 0, min: 0 };
      const bp = +it.ml >= (b.min || 0) ? b.price : 0;
      items.push({ id: p.id, ml: String(it.ml), b: b.id, title: p.name, detail: it.ml + ' ml' + (b.id !== 'standart' && b.name ? ' · ' + b.name : ''), price: base + bp, qty });
    }
  }
  const sub = items.reduce((a, i) => a + i.price * i.qty, 0);
  const list = orders();
  const no = 'MT-' + (list.reduce((a, o) => Math.max(a, +o.no.slice(3) || 0), 1000) + 1);
  const order = { no, ts: new Date().toISOString(), status: 'yangi', name, phone: '+' + digits,
    ship: { mode, label: del.label, region, addr: clean(body.ship && body.ship.addr, 160), price: del.price },
    note: clean(body.note, 300), items, sub, total: sub + del.price, tg: tgUser ? { id: tgUser.id, username: tgUser.username || '' } : null };
  list.push(order); write('orders', list);
  return order;
}
const phonePretty = p => p.replace(/^(\+\d{3})(\d{2})(\d{3})(\d{2})(\d{2})$/, '$1 $2 $3 $4 $5');
function orderText(o) {
  return [`Buyurtma ${o.no}`, `Mijoz: ${o.name}, ${phonePretty(o.phone)}`,
    ...o.items.map(i => `• ${i.title} (${i.detail}) × ${i.qty} = ${fmt(i.price * i.qty)}`),
    `Qabul: ${o.ship.label}${o.ship.region ? ' (' + o.ship.region + ')' : ''}${o.ship.addr ? ', ' + o.ship.addr : ''}`,
    `Yetkazish: ${o.ship.price ? fmt(o.ship.price) : 'bepul'}`, o.chegirma ? `Chegirma: -${fmt(o.chegirma)}` : '', `Jami: ${fmt(o.total)}`, o.note ? `Izoh: ${o.note}` : ''].filter(Boolean).join('\n');
}

// ---------- Telegram
const STATUS = { yangi: 'Yangi', tasdiqlandi: 'Tasdiqlandi', yetkazildi: 'Yetkazildi', bekor: 'Bekor qilindi' };
async function tgRaw(method, params, form, token = BOT_TOKEN) {   // Telegram javobi to'liq; aloqa yo'q bo'lsa null
  if (!token) return null;
  try {
    const r = await fetch(`${TG_API}/bot${token}/${method}`, { method: 'POST', ...(form ? { body: form } : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(params) }), signal: AbortSignal.timeout(40000) });
    const j = await r.json(); if (!j.ok) console.log('Telegram xatosi:', method, j.description); return j;
  } catch (e) { if (method !== 'getUpdates') console.log('Telegram bilan aloqa yo\'q:', e.message); return null; }
}
const tg = async (method, params, token) => { const j = await tgRaw(method, params, null, token); return j && j.ok ? j.result : null; };
const Xabar = require('./xabar')({ tg: tgRaw, ready: () => !!BOT_NAME, siteUrl: SITE_URL });
function verifyInitData(initData, maxAge = 86400) {       // Mini App'dan kelgan foydalanuvchini imzo bo'yicha tekshirish
  if (!BOT_TOKEN || !initData) return null;
  try {
    const q = new URLSearchParams(initData); const hash = q.get('hash'); q.delete('hash');
    const check = [...q.entries()].map(([k, v]) => `${k}=${v}`).sort().join('\n');
    const secret = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
    const sig = crypto.createHmac('sha256', secret).update(check).digest('hex');
    if (!hash || hash.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(sig))) return null;
    if (Date.now() / 1000 - (+q.get('auth_date') || 0) > maxAge) return null;
    return JSON.parse(q.get('user') || 'null');
  } catch (e) { return null; }
}
const adminButtons = o => o.status === 'yangi' ? [[{ text: '✅ Tasdiqlash', callback_data: `s:${o.no}:tasdiqlandi` }, { text: '❌ Bekor qilish', callback_data: `s:${o.no}:bekor` }]]
  : o.status === 'tasdiqlandi' ? [[{ text: '📦 Yetkazildi', callback_data: `s:${o.no}:yetkazildi` }, { text: '❌ Bekor qilish', callback_data: `s:${o.no}:bekor` }]] : [];
async function notifyAdmin(o) {
  if (!ADMIN_CHAT_ID) return;
  const m = await tg('sendMessage', { chat_id: ADMIN_CHAT_ID, text: `🆕 ${orderText(o)}\n\nHolat: ${STATUS[o.status]}`, reply_markup: { inline_keyboard: adminButtons(o) } });
  if (m) { const list = orders(); const x = list.find(v => v.no === o.no); if (x) { x.adminMsg = m.message_id; write('orders', list); } }
}
const refreshAdminMsg = o => { if (ADMIN_CHAT_ID && o.adminMsg) tg('editMessageText', { chat_id: ADMIN_CHAT_ID, message_id: o.adminMsg, text: `${orderText(o)}\n\nHolat: ${STATUS[o.status]}`, reply_markup: { inline_keyboard: adminButtons(o) } }); };
const addLog = (o, who, what) => { (o.log = o.log || []).push({ ts: new Date().toISOString(), who, what }); };
async function setStatus(no, status, who) {
  if (!Object.hasOwn(STATUS, status)) return null;
  const list = orders(); const o = list.find(v => v.no === no); if (!o) return null;
  if (o.status === status) return o;
  addLog(o, who, `Holat: ${STATUS[status]}`); o.status = status; o.statusTs = new Date().toISOString(); write('orders', list);
  refreshAdminMsg(o);
  if (o.tg && o.tg.id) {
    const msg = { tasdiqlandi: `Buyurtmangiz ${o.no} tasdiqlandi. Tez orada yetkazamiz.`, yetkazildi: `Buyurtmangiz ${o.no} yetkazildi. Xaridingiz uchun rahmat!`, bekor: `Buyurtmangiz ${o.no} bekor qilindi. Savol bo'lsa @${seller()} ga yozing.` }[status];
    if (msg) tg('sendMessage', { chat_id: o.tg.id, text: msg, ...ordersButton() });
  }
  return o;
}
// Bot tugmasi: HTTPS bo'lsa sayt Telegram ichida (mini app) ochiladi, aks holda oddiy havola
const appButton = (text, sahifa = '') => { if (!SITE_URL) return null; const url = SITE_URL + '/' + (sahifa ? '?sahifa=' + sahifa : ''); return HTTPS ? { text, web_app: { url } } : { text, url }; };
const ordersButton = () => { const b = appButton('Buyurtmalarim', 'buyurtmalar'); return b ? { reply_markup: { inline_keyboard: [[b]] } } : {}; };
async function setupApp(token) {           // chat pastidagi menyu tugmasi va buyruqlar ro'yxati
  if (HTTPS) await tg('setChatMenuButton', { menu_button: { type: 'web_app', text: 'Katalog', web_app: { url: SITE_URL + '/' } } }, token);
  await tg('setMyCommands', { scope: { type: 'all_private_chats' }, commands: [{ command: 'start', description: 'Katalogni ochish' }, { command: 'buyurtmalarim', description: 'Buyurtmalarim va holati' }, { command: 'stop', description: "Yangilik xabarlarini to'xtatish" }] }, token);
}
async function busyHost(token) {           // webhook bor bo'lsa bot boshqa tizimda ishlayapti: unga tegmaymiz
  const w = await tg('getWebhookInfo', {}, token); if (!w || !w.url) return '';
  try { return new URL(w.url).host; } catch (e) { return "boshqa tizim"; }
}
function startKeyboard() {
  const open = appButton('🛍 Katalogni ochish');
  return { inline_keyboard: [open ? [open] : [], [{ text: '💬 Sotuvchi bilan bog\'lanish', url: `https://t.me/${seller()}` }], [{ text: '📍 Do\'kon manzili', url: catalog().kontent.aloqa.map }]].filter(r => r.length) };
}
// Buyurtmani tahrirlash (sotuvchi yakuniy tafsilotlarni kelishadi)
const PAY = { '': "To'lanmagan", naqd: 'Naqd', karta: 'Karta', click: 'Click', payme: 'Payme' };
function editOrder(b, who) {
  const list = orders(), o = list.find(v => v.no === b.no); if (!o) throw new Bad('Buyurtma topilmadi.');
  const ch = [], set = (obj, k, v, label, show = x => x || "bo'sh") => { if ((obj[k] || '') !== (v || '')) { ch.push(`${label}: ${show(v)}`); obj[k] = v; } };
  if (b.tolov != null) { if (!Object.hasOwn(PAY, b.tolov)) throw new Bad("To'lov turi noto'g'ri."); set(o, 'tolov', b.tolov, "To'lov", x => PAY[x]); }
  if (b.addr != null) set(o.ship, 'addr', clean(b.addr, 160), 'Manzil');
  if (b.izoh != null) set(o, 'izoh', clean(b.izoh, 500), 'Ichki izoh');
  if (b.yetkazish != null) set(o.ship, 'price', money(b.yetkazish), 'Yetkazish', fmt);
  if (b.chegirma != null) { const v = money(b.chegirma); if (v > o.sub) throw new Bad("Chegirma mahsulotlar summasidan katta bo'lmasin."); set(o, 'chegirma', v, 'Chegirma', fmt); }
  o.total = o.sub - (o.chegirma || 0) + o.ship.price;
  if (ch.length) { addLog(o, who, ch.join('; ')); write('orders', list); refreshAdminMsg(o); }
  return o;
}

// ---------- mijoz akkaunti: hujjatlar/telegram-orqali-kirish.md
const logins = new Map();                  // kod -> {secret, status, exp, tgId}
const waiting = new Map();                 // chat -> kod (telefon kutilmoqda)
const users = () => read('users', []);
const LOGIN_TEXT = "Maleton saytiga kirishni tasdiqlaysizmi?\n\nAgar kirishni o'zingiz boshlamagan bo'lsangiz, tasdiqlamang.";
const PANEL_TEXT = "Diqqat: Maleton BOSHQARUV PANELIGA kirish so'ralmoqda.\n\nPanel sahifasida ko'rinib turgan raqamni tanlang. Kirishni o'zingiz boshlamagan bo'lsangiz, bekor qiling.";
function panelButtons(code, num) {         // uchta raqamdan bittasi to'g'ri: begona odam yuborgan havola tasodifan tasdiqlanmasin
  const nums = new Set([num]); while (nums.size < 3) nums.add(crypto.randomInt(10, 100));
  return { inline_keyboard: [[...nums].sort((a, b) => a - b).map(n => ({ text: String(n), callback_data: `l:ok:${code}:${n}` })), [{ text: '❌ Bekor qilish', callback_data: `l:no:${code}` }]] };
}
const loginButtons = code => ({ inline_keyboard: [[{ text: '✅ Tasdiqlash', callback_data: `l:ok:${code}` }, { text: '❌ Bekor qilish', callback_data: `l:no:${code}` }]] });
const liveLogin = code => { const l = logins.get(code); return l && l.exp > Date.now() ? l : null; };
function upsertUser(from, { phone, login = true, fromBot = true } = {}) {
  const list = users(), now = new Date().toISOString(); let u = list.find(x => x.tgId === from.id);
  if (!u) { u = { tgId: from.id, name: clean(from.first_name, 60) || 'Mijoz', phone: '', address: '', created: now }; list.push(u); }
  u.username = from.username || ''; if (login) u.lastLogin = now; if (phone) u.phone = phone; if (fromBot) delete u.blocked;
  write('users', list); return u;
}
async function handleLogin(u) {            // true: xabar kirish jarayoniga tegishli edi
  const m = u.message;
  if (m && m.chat.type === 'private' && /^\/start login_[\w-]+$/.test(m.text || '')) {
    const code = m.text.slice(13), l = liveLogin(code);
    if (!l || l.status !== 'pending' || (l.tgId && l.tgId !== m.from.id)) { await tg('sendMessage', { chat_id: m.chat.id, text: 'Havola eskirgan. Saytda "Kirish" tugmasini qayta bosing.' }); return true; }
    l.tgId = m.from.id;
    if (l.panel) {
      if (!roleOf(m.from.id)) { l.status = 'norole'; upsertUser(m.from, { login: false }); await tg('sendMessage', { chat_id: m.chat.id, text: "Sizda boshqaruv paneliga ruxsat yo'q. Admin sizga rol berishi kerak: panel → Foydalanuvchilar." }); }
      else await tg('sendMessage', { chat_id: m.chat.id, text: PANEL_TEXT, reply_markup: panelButtons(code, l.num) });
      return true;
    }
    const known = users().find(x => x.tgId === m.from.id);
    if (known && known.phone) await tg('sendMessage', { chat_id: m.chat.id, text: LOGIN_TEXT, reply_markup: loginButtons(code) });
    else { waiting.set(m.chat.id, code); await tg('sendMessage', { chat_id: m.chat.id, text: "Buyurtmalaringizni topishimiz uchun telefon raqamingizni yuboring. Pastdagi tugmani bosing.", reply_markup: { keyboard: [[{ text: '📱 Telefon raqamni yuborish', request_contact: true }]], resize_keyboard: true, one_time_keyboard: true } }); }
    return true;
  }
  if (m && m.contact) {
    const code = waiting.get(m.chat.id), l = code && liveLogin(code);
    if (m.contact.user_id !== m.from.id) { await tg('sendMessage', { chat_id: m.chat.id, text: "Faqat o'zingizning raqamingizni tugma orqali yuboring." }); return true; }
    waiting.delete(m.chat.id);
    upsertUser(m.from, { phone: '+' + String(m.contact.phone_number).replace(/\D/g, '') });
    await tg('sendMessage', { chat_id: m.chat.id, text: 'Raqam saqlandi.', reply_markup: { remove_keyboard: true } });
    if (l && l.status === 'pending') await tg('sendMessage', { chat_id: m.chat.id, text: LOGIN_TEXT, reply_markup: loginButtons(code) });
    return true;
  }
  const cq = u.callback_query, c = cq && /^l:(ok|no):([\w-]+)(?::(\d+))?$/.exec(cq.data || '');
  if (!c) return false;
  const l = liveLogin(c[2]), own = l && l.tgId === cq.from.id && l.status === 'pending';
  const yes = own && c[1] === 'ok' && (!l.panel || +c[3] === l.num);
  if (own) { l.status = yes ? 'ok' : 'denied'; if (yes) upsertUser(cq.from); }
  await tg('answerCallbackQuery', { callback_query_id: cq.id });
  if (cq.message) await tg('editMessageText', { chat_id: cq.message.chat.id, message_id: cq.message.message_id, text: !own ? 'Havola eskirgan. Saytda qayta urining.' : yes ? 'Kirdingiz. Saytga qaytishingiz mumkin.' : c[1] === 'ok' ? "Raqam mos kelmadi, kirish bekor qilindi." : 'Kirish bekor qilindi.' });
  return true;
}
const setUser = (id, patch) => { const list = users(), u = list.find(x => x.tgId === id); if (u) { Object.assign(u, patch); write('users', list); } return u; };
const ordersOf = u => orders().filter(o => (o.tg && o.tg.id === u.tgId) || (u.phone && o.phone === u.phone)).reverse();
const roleOf = id => (users().find(x => x.tgId === id) || {}).role || '';
async function handleUpdate(u) {
  if (await handleLogin(u)) return;
  if (u.message && u.message.text) {
    const chat = u.message.chat.id, t = u.message.text.trim();
    if (u.message.chat.type === 'private') {
      if (/^\/stop\b/.test(t)) { upsertUser(u.message.from, { login: false }); setUser(chat, { stop: true }); return tg('sendMessage', { chat_id: chat, text: "Yangilik va takliflar endi kelmaydi. Buyurtma holati haqidagi xabarlar kelaveradi. Qayta yoqish: /start" }); }
      if (t.startsWith('/start')) { upsertUser(u.message.from, { login: false }); setUser(chat, { stop: undefined }); }
    }
    if (t.startsWith('/start')) return tg('sendMessage', { chat_id: chat, text: "Assalomu alaykum! Maleton Parfum botiga xush kelibsiz.\n\nMualliflik atirlari va 500 dan ortiq dunyo atirlari talqinlari. Katalogni oching, buyurtma bering yoki sotuvchiga yozing.", reply_markup: startKeyboard() });
    if (/^\/buyurtmalarim\b/.test(t) && u.message.chat.type === 'private') {
      const me = users().find(x => x.tgId === chat), mine = me ? ordersOf(me).slice(0, 5) : [];
      return tg('sendMessage', { chat_id: chat, text: mine.length ? 'Oxirgi buyurtmalaringiz:\n\n' + mine.map(o => `${o.no} · ${STATUS[o.status]} · ${fmt(o.total)}`).join('\n') : "Hali buyurtmangiz yo'q.", ...(mine.length ? ordersButton() : { reply_markup: startKeyboard() }) });
    }
    if (t.startsWith('/id')) return tg('sendMessage', { chat_id: chat, text: `Bu chat ID: ${chat}\nBuyurtmalar shu chatga kelishi uchun panel → Telegram bo'limida shu raqamni yozing.` });
    if (t.startsWith('/buyurtmalar') && String(chat) === String(ADMIN_CHAT_ID)) {
      const fresh = orders().filter(o => o.status === 'yangi' || o.status === 'tasdiqlandi').slice(-10);
      return tg('sendMessage', { chat_id: chat, text: fresh.length ? fresh.map(o => `${o.no} · ${STATUS[o.status]} · ${o.name} · ${fmt(o.total)}`).join('\n') : 'Ochiq buyurtmalar yo\'q.' });
    }
    return tg('sendMessage', { chat_id: chat, text: 'Katalogni ochish yoki sotuvchiga yozish uchun tugmalardan foydalaning.', reply_markup: startKeyboard() });
  }
  if (u.callback_query) {
    const cq = u.callback_query, m = /^s:(MT-\d+):(\w+)$/.exec(cq.data || '');
    if (!m || String(cq.message && cq.message.chat.id) !== String(ADMIN_CHAT_ID)) return tg('answerCallbackQuery', { callback_query_id: cq.id, text: 'Ruxsat yo\'q' });
    const o = await setStatus(m[1], m[2], 'Telegram: ' + (cq.from.first_name || cq.from.id));
    return tg('answerCallbackQuery', { callback_query_id: cq.id, text: o ? `${o.no}: ${STATUS[o.status]}` : 'Buyurtma topilmadi' });
  }
}
let pollRun = 0;                           // token almashsa eski sikl to'xtaydi
async function poll() {
  const run = ++pollRun, token = BOT_TOKEN; let offset = 0;
  BOT_NAME = BOT_BUSY = ''; if (!token) return;
  while (run === pollRun && !BOT_NAME) {
    const me = await tg('getMe', {}, token);
    if (run !== pollRun) return;
    const busy = me && await busyHost(token); if (run !== pollRun) return;
    if (busy) { if (BOT_BUSY !== busy) console.log(`Bot @${me.username} ${busy} ga ulangan, shuning uchun bu yerda ishlatilmaydi.`); BOT_BUSY = busy; await new Promise(r => setTimeout(r, 30000)); if (run !== pollRun) return; continue; }
    BOT_BUSY = '';
    if (me) { BOT_NAME = me.username; console.log(`Telegram bot ishlayapti: @${me.username}` + (ADMIN_CHAT_ID ? '' : "  (chat ko'rsatilmagan: botga /id deb yozing)")); }
    else { console.log('Bot javob bermadi, 30 soniyadan keyin qayta uriniladi.'); await new Promise(r => setTimeout(r, 30000)); }
  }
  await setupApp(token); Xabar.pump();
  while (run === pollRun) {
    const ups = await tg('getUpdates', { offset, timeout: 25, allowed_updates: ['message', 'callback_query'] }, token);
    if (run !== pollRun) return;
    if (!ups) { await new Promise(r => setTimeout(r, 3000)); continue; }
    for (const u of ups) { offset = u.update_id + 1; try { await handleUpdate(u); } catch (e) { console.log('Update xatosi:', e.message); } }
  }
}

// ---------- HTTP
const DAY = 864e5, sha = v => crypto.createHash('sha256').update(v).digest('hex');
const cookie = req => Object.fromEntries((req.headers.cookie || '').split(';').map(v => v.trim().split('=')).filter(v => v[0]));
const setCookie = (res, name, val, sec, same) => res.appendHeader('Set-Cookie', `${name}=${val}; HttpOnly; SameSite=${same}; Path=/; Max-Age=${sec}${HTTPS ? '; Secure' : ''}`);
// Sessiyalar faylda (tokenning faqat xeshi) turadi, server qayta ishga tushsa ham kirish saqlanadi
function openSession(res, name, who, days, same) {
  const token = crypto.randomBytes(24).toString('base64url'), all = read('sessions', {});
  for (const k in all) if (all[k].exp < Date.now()) delete all[k];
  all[sha(token)] = { who, kind: name, exp: Date.now() + days * DAY }; write('sessions', all);
  setCookie(res, name, token, days * 86400, same);
}
function session(req, name) { const t = cookie(req)[name], s = t && read('sessions', {})[sha(t)]; return s && s.kind === name && s.exp > Date.now() ? s.who : null; }
function closeSessions(test) { const all = read('sessions', {}); for (const k in all) if (test(all[k], k)) delete all[k]; write('sessions', all); }
const hits = new Map();                    // so'rov cheklovi: kalit -> vaqtlar
function limited(key, max, ms) { const now = Date.now(), a = (hits.get(key) || []).filter(t => now - t < ms); if (a.length >= max) return true; a.push(now); hits.set(key, a); return false; }
setInterval(() => { const now = Date.now(); for (const [k, a] of hits) if (now - a[a.length - 1] > 36e5) hits.delete(k); for (const [k, l] of logins) if (l.exp < now) logins.delete(k); }, 6e5).unref();
const ipOf = req => env.TRUST_PROXY === '1' ? String(req.headers['x-forwarded-for'] || '').split(',').pop().trim() || req.socket.remoteAddress : req.socket.remoteAddress;

// ---------- panelga kirish: rol berilgan foydalanuvchi Telegram orqali, zaxira yo'l esa .env dagi "admin" paroli
const same = (a, b) => crypto.timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));
function adminOf(req) {
  const login = session(req, 'mt_admin'); if (!login) return null;
  if (login === 'admin') return { login, name: 'Admin', role: 'ega' };
  const id = +String(login).slice(3), x = users().find(u => u.tgId === id); return x && x.role ? { login, tgId: id, name: x.name, role: x.role } : null;
}
const goodPw = v => { const p = String(v || ''); if (p.length < 8 || p.length > 100 || /[\r\n]/.test(p) || p !== p.trim()) throw new Bad("Parol kamida 8 ta belgi bo'lsin."); return p; };
const ROLES = { '': 'Mijoz', sotuvchi: 'Sotuvchi', ega: 'Admin' };
function setRole(b, who) {
  const id = +b.tgId, role = String(b.role || ''), u = users().find(x => x.tgId === id);
  if (!u) throw new Bad('Foydalanuvchi topilmadi.'); if (!Object.hasOwn(ROLES, role)) throw new Bad("Rol noto'g'ri.");
  if (who.tgId === id) throw new Bad("O'z rolingizni o'zgartira olmaysiz. Buni boshqa admin qiladi.");
  if ((u.role || '') === role) return { ok: true };
  setUser(id, { role: role || undefined });
  if (!role) closeSessions(s => s.kind === 'mt_admin' && s.who === 'tg:' + id);
  tg('sendMessage', { chat_id: id, text: role ? `Sizga Maleton boshqaruv panelida "${ROLES[role]}" roli berildi.${SITE_URL ? '\nPanel: ' + SITE_URL + '/admin' : ''}` : 'Maleton boshqaruv panelidagi rolingiz olib tashlandi.' });
  return { ok: true };
}
async function saveBot(b) {
  const token = clean(b.token, 100), chat = clean(b.chat, 30);
  if (chat && !/^-?\d+$/.test(chat)) throw new Bad("Chat raqami faqat raqamlardan iborat (guruhda oldida minus bo'ladi).");
  if (token) {
    if (!/^\d+:[\w-]{20,}$/.test(token)) throw new Bad("Token noto'g'ri ko'rinishda.");
    if (!await tg('getMe', {}, token)) throw new Bad("Telegram bu tokenni qabul qilmadi yoki internet yo'q.");
    const busy = await busyHost(token); if (busy) throw new Bad(`Bu bot ${busy} ga ulangan. Do'kon uchun @BotFather'da alohida bot oching yoki avval botni u yerdan uzing.`);
    BOT_TOKEN = token; setEnv({ BOT_TOKEN: token }); poll();
  }
  ADMIN_CHAT_ID = chat; setEnv({ ADMIN_CHAT_ID: chat });
  if (chat && BOT_TOKEN && !await tg('sendMessage', { chat_id: chat, text: 'Maleton: yangi buyurtmalar shu chatga keladi.' })) throw new Bad("Saqlandi, lekin bot bu chatga yoza olmadi. Avval botga /start yozing yoki botni guruhga qo'shing.");
  return { ok: true };
}

// ---------- fayl yuklash
const SNIFF = { jpg: b => b[0] === 0xff && b[1] === 0xd8, png: b => b.toString('latin1', 1, 4) === 'PNG', webp: b => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP', mp4: b => b.toString('latin1', 4, 8) === 'ftyp' };
function upload(req) {
  return new Promise((resolve, reject) => {
    const tmp = path.join(UPLOADS, crypto.randomBytes(8).toString('hex')), out = fs.createWriteStream(tmp + '.tmp'); let n = 0, head = Buffer.alloc(0), dead = false;
    const fail = msg => { if (dead) return; dead = true; req.unpipe(out); req.resume(); out.destroy(); out.once('close', () => fs.rm(tmp + '.tmp', { force: true }, () => {})); reject(new Bad(msg)); };
    req.on('data', c => { n += c.length; if (head.length < 16) head = Buffer.concat([head, c]).subarray(0, 16); if (n > 80e6) fail('Fayl 80 MB dan kichik bo\'lsin.'); });
    req.on('aborted', () => fail('Yuklash uzildi.')); out.on('error', () => fail('Faylni saqlab bo\'lmadi.'));
    out.on('finish', () => { if (dead) return;
      const ext = head.length >= 12 && Object.keys(SNIFF).find(k => SNIFF[k](head));
      if (!ext) return fail('Rasm JPG, PNG, WEBP, video MP4 bo\'lishi kerak.');
      if (ext !== 'mp4' && n > 8e6) return fail('Rasm 8 MB dan kichik bo\'lsin.');
      fs.renameSync(tmp + '.tmp', `${tmp}.${ext}`); resolve({ path: `img/yuklangan/${path.basename(tmp)}.${ext}` }); });
    req.pipe(out);
  });
}
function send(res, code, body, type) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
  res.writeHead(code, { 'Content-Type': type || 'application/json; charset=utf-8', 'Content-Length': buf.length, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Cache-Control': 'no-store' });
  res.end(buf);
}
function readBody(req, limit) {
  return new Promise((resolve, reject) => { let n = 0; const parts = [];
    req.on('data', c => { n += c.length; if (n > limit) { reject(new Bad('Juda katta so\'rov.')); req.destroy(); } else parts.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(parts).toString('utf8') || '{}')); } catch (e) { reject(new Bad('Noto\'g\'ri so\'rov.')); } });
    req.on('error', reject); });
}
const TYPES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.mp4': 'video/mp4', '.ico': 'image/x-icon' };
function serveStatic(req, res, urlPath) {
  let rel; try { rel = path.normalize(decodeURIComponent(urlPath)).replace(/^([/\\])+/, ''); } catch (e) { return send(res, 404, { error: 'Topilmadi' }); }
  const up = path.join('img', 'yuklangan') + path.sep, isUp = rel.startsWith(up), root = isUp ? UPLOADS : path.join(SITE, 'img');
  const file = isUp ? path.join(UPLOADS, rel.slice(up.length)) : path.join(SITE, rel), type = TYPES[path.extname(file).toLowerCase()];
  if (!type || !file.startsWith(root + path.sep) || !fs.existsSync(file)) return send(res, 404, { error: 'Topilmadi' });
  const size = fs.statSync(file).size, range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  const head = { 'Content-Type': type, 'Cache-Control': 'public, max-age=86400', 'Accept-Ranges': 'bytes' };
  if (range && (range[1] || range[2])) {
    let start = range[1] ? +range[1] : size - +range[2], end = range[1] && range[2] ? +range[2] : size - 1;
    if (start < 0) start = 0; if (end >= size) end = size - 1;
    if (start > end) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return res.end(); }
    res.writeHead(206, { ...head, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
    return fs.createReadStream(file, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...head, 'Content-Length': size }); fs.createReadStream(file).pipe(res);
}
const STAFF_API = {
  'GET state': (req, who) => { const c = catalog(), base = { who, orders: orders(), users: users(), notes: read('notes', {}), bot: { on: !!BOT_NAME, set: !!BOT_TOKEN, busy: BOT_BUSY, name: BOT_NAME, chat: ADMIN_CHAT_ID } };
    return who.role === 'ega' ? { ...base, ...c, noteImages: K.noteImages(), siteUrl: SITE_URL, xabarlar: Xabar.history() } : base; },
  'POST order-status': async (req, who) => { const b = await readBody(req, 2000), o = await setStatus(b.no, b.status, who.name); if (!o) throw new Bad("Buyurtma yoki holat noto'g'ri."); return o; },
  'POST order-edit': async (req, who) => editOrder(await readBody(req, 5000), who.name),
  'POST customer-note': async req => { const b = await readBody(req, 5000), n = read('notes', {}), ph = String(b.phone || ''); if (!/^\+\d{9,15}$/.test(ph)) throw new Bad("Telefon noto'g'ri."); const t = clean(b.note, 500); if (t) n[ph] = t; else delete n[ph]; write('notes', n); return { ok: true }; },
  'POST logout': req => { const h = sha(cookie(req).mt_admin); closeSessions((s, k) => k === h); return { ok: true }; }
};
const OWNER_API = {
  'POST product': async req => K.saveProduct(await readBody(req, 50000)),
  'POST product-delete': async req => K.deleteProduct(await readBody(req, 2000)),
  'POST product-move': async req => K.moveProduct(await readBody(req, 2000)),
  'POST bulk-price': async req => K.bulkPrice(await readBody(req, 50000)),
  'POST settings': async req => K.saveSettings(await readBody(req, 20000)),
  'POST kontent': async req => K.saveKontent(await readBody(req, 100000)),
  'POST upload': req => upload(req),
  'GET stats': () => Stat.all(),
  'POST role': async (req, who) => setRole(await readBody(req, 1000), who),
  'POST xabar-soni': async req => Xabar.preview(await readBody(req, 5000)),
  'POST xabar-sinov': async (req, who) => Xabar.test(await readBody(req, 20000), who.tgId ? { tgId: who.tgId, name: who.name } : ADMIN_CHAT_ID ? { tgId: ADMIN_CHAT_ID, name: who.name } : null),
  'POST xabar': async (req, who) => Xabar.create(await readBody(req, 20000), who.name),
  'POST xabar-toxtat': async req => Xabar.stop((await readBody(req, 1000)).id),
  'POST bot': async req => saveBot(await readBody(req, 5000)),
  'POST password': async (req, who, res) => { const b = await readBody(req, 2000);
    if (!same(String(b.old || ''), env.ADMIN_PASSWORD)) throw new Bad("Hozirgi parol noto'g'ri.");
    setEnv({ ADMIN_PASSWORD: goodPw(b.password) }); closeSessions(s => s.kind === 'mt_admin' && s.who === 'admin'); if (who.login === 'admin') openSession(res, 'mt_admin', 'admin', 7, 'Strict'); return { ok: true }; },
  'GET backup': (req, who, res) => { res.setHeader('Content-Disposition', `attachment; filename="maleton-${new Date().toISOString().slice(0, 10)}.json"`); return dump(); }
};
async function customerApi(req, res, p, url) {
  const route = `${req.method} ${p}`;
  if (route === 'POST /api/auth/start') {
    if (!BOT_NAME) throw new Bad("Kirish hozircha ishlamaydi.");
    if (limited('l' + ipOf(req), 5, 6e4)) return send(res, 429, { error: "Juda ko'p urinish. Bir daqiqadan keyin qayta urining." });
    const code = crypto.randomBytes(12).toString('base64url'), secret = crypto.randomBytes(18).toString('base64url');
    const panel = !!(await readBody(req, 500)).panel, num = crypto.randomInt(10, 100);
    logins.set(code, { secret, panel, num, status: 'pending', exp: Date.now() + 3e5 }); setCookie(res, 'mt_login', secret, 300, 'Lax');
    return send(res, 200, { code, link: `https://t.me/${BOT_NAME}?start=login_${code}`, expires: 300, ...(panel ? { num } : {}) });
  }
  if (route === 'GET /api/auth/status') {
    const code = url.searchParams.get('code'), l = liveLogin(code);
    if (!l || !same(l.secret, cookie(req).mt_login || '')) return send(res, 200, { status: 'expired' });
    if (l.status !== 'pending') logins.delete(code);
    if (l.status === 'ok') { openSession(res, 'mt_user', l.tgId, 30, 'Lax'); if (l.panel && roleOf(l.tgId)) openSession(res, 'mt_admin', 'tg:' + l.tgId, 7, 'Strict'); }
    return send(res, 200, { status: l.status });
  }
  if (route === 'POST /api/auth/telegram') {
    const b = await readBody(req, 10000), u = verifyInitData(b.tg); if (!u) throw new Bad('Telegram tasdiqlanmadi. Oynani yopib, bot orqali qayta oching.');
    if (b.panel) {                          // mini app ichidan panelga: ma'lumot yangi (1 soat) va odamning roli bo'lishi shart
      if (!verifyInitData(b.tg, 3600)) throw new Bad('Vaqt o\'tib ketdi. Oynani yopib, bot orqali qayta oching.');
      if (!roleOf(u.id)) return send(res, 403, { error: "Sizda panelga ruxsat yo'q." });
      openSession(res, 'mt_admin', 'tg:' + u.id, 7, 'Strict'); return send(res, 200, { ok: true });
    }
    upsertUser(u, { fromBot: false }); openSession(res, 'mt_user', u.id, 30, 'Lax'); return send(res, 200, { ok: true });
  }
  if (route === 'POST /api/auth/logout') { const t = cookie(req).mt_user; if (t) { const h = sha(t); closeSessions((s, k) => k === h); } setCookie(res, 'mt_user', '', 0, 'Lax'); return send(res, 200, { ok: true }); }
  if (p === '/api/me') {
    // Telegram Web'da sahifa iframe ichida, cookie kelmaydi: u yerda imzolangan initData'ning o'zi yetarli
    const id = session(req, 'mt_user') || (verifyInitData(req.headers['x-tg-init']) || {}).id, list = users(), u = id && list.find(x => x.tgId === id);
    if (!u) return send(res, 401, { error: 'Kirish kerak.' });
    if (req.method === 'POST') { const b = await readBody(req, 5000), name = clean(b.name, 60); if (name.length < 2) throw new Bad('Ismingizni yozing.'); u.name = name; u.address = clean(b.address, 160); write('users', list); return send(res, 200, { ok: true }); }
    const mine = ordersOf(u).slice(0, 50)
      .map(o => ({ no: o.no, ts: o.ts, status: STATUS[o.status], total: o.total, items: o.items.map(i => ({ title: i.title, detail: i.detail, qty: i.qty })), again: o.items.filter(i => i.id).map(i => ({ id: i.id, ml: i.ml, qty: i.qty, b: i.b })) }));
    return send(res, 200, { user: { name: u.name, phone: u.phone, address: u.address, panel: !!u.role, orders: mine } });
  }
  send(res, 404, { error: 'Topilmadi' });
}
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x'); const p = url.pathname;
    if (req.method === 'GET' && (p === '/' || p === '/index.html')) return send(res, 200, renderSite(), 'text/html; charset=utf-8');
    if (req.method === 'GET' && p === '/healthz') return send(res, 200, { ok: true });
    if (req.method === 'GET' && p === '/robots.txt') return send(res, 200, 'User-agent: *\nDisallow: /admin\nDisallow: /api/\n', 'text/plain; charset=utf-8');
    if (p === '/admin') res.setHeader('X-Frame-Options', 'DENY');
    if (req.method === 'GET' && p === '/admin') return send(res, 200, fs.readFileSync(path.join(__dirname, 'admin.html'), 'utf8').replace('data-bot=""', `data-bot="${BOT_NAME ? 1 : ''}"`), 'text/html; charset=utf-8');
    if (req.method === 'GET' && p.startsWith('/img/')) return serveStatic(req, res, p);
    if (req.method === 'POST' && p === '/api/order') {
      if (limited('o' + ipOf(req), 10, 6e5)) return send(res, 429, { error: "Juda ko'p urinish." });
      const body = await readBody(req, 100000), acc = session(req, 'mt_user');
      const order = buildOrder(body, verifyInitData(body.tg) || (acc && users().find(u => u.tgId === acc) && { id: acc, username: users().find(u => u.tgId === acc).username }));
      notifyAdmin(order);
      if (order.tg && order.tg.id) tg('sendMessage', { chat_id: order.tg.id, text: `Buyurtmangiz qabul qilindi.\n\n${orderText(order)}\n\nHolat o'zgarsa, shu yerga yozamiz.`, ...ordersButton() });
      return send(res, 200, { no: order.no, text: orderText(order) });
    }
    if (req.method === 'POST' && p === '/api/hit') {
      const b = await readBody(req, 500), bot = /bot|crawl|spider|preview|headless/i.test(req.headers['user-agent'] || 'bot');
      if (!bot && !limited('h' + ipOf(req), 120, 6e4) && !(cookie(req).mt_admin && adminOf(req))) Stat.hit(b, id => { const c = catalog(); return [...c.originals, ...c.klassika].some(x => x.id === id); });
      return send(res, 200, { ok: true });
    }
    if (p.startsWith('/api/auth/') || p === '/api/me') return await customerApi(req, res, p, url);
    if (req.method === 'POST' && p === '/api/admin/login') {
      const key = 'a' + ipOf(req);
      if (limited(key, 5, 6e4)) return send(res, 429, { error: "Juda ko'p urinish. Bir daqiqadan keyin qayta urining." });
      const b = await readBody(req, 2000), ok = same(String(b.password || ''), env.ADMIN_PASSWORD);
      if (!ok) return send(res, 401, { error: "Parol noto'g'ri." });
      hits.delete(key); openSession(res, 'mt_admin', 'admin', 7, 'Strict');
      return send(res, 200, { ok: true });
    }
    if (p.startsWith('/api/admin/')) {
      const who = adminOf(req); if (!who) return send(res, 401, { error: 'Kirish kerak.' });
      const route = `${req.method} ${p.slice(11)}`;
      if (Object.hasOwn(STAFF_API, route)) return send(res, 200, await STAFF_API[route](req, who, res));
      if (Object.hasOwn(OWNER_API, route)) return who.role === 'ega' ? send(res, 200, await OWNER_API[route](req, who, res)) : send(res, 403, { error: 'Bu amal faqat admin uchun.' });
    }
    send(res, 404, { error: 'Topilmadi' });
  } catch (e) {
    if (e instanceof Bad) return send(res, 400, { error: e.message });
    console.error(e); send(res, 500, { error: 'Serverda xato.' });
  }
});
const safeBackup = () => { try { backup(); } catch (e) { console.error('Zaxira nusxa olinmadi:', e.message); } };
safeBackup(); setInterval(safeBackup, 36e5).unref();
server.listen(PORT, env.HOST || undefined, () => {
  console.log(`Maleton sayti: http://localhost:${PORT}/   ·   Boshqaruv paneli: http://localhost:${PORT}/admin`);
  if (BOT_TOKEN) poll(); else console.log('Telegram bot o\'chiq: paneldagi Telegram bo\'limida token kiriting.');
});
