// Bot orqali foydalanuvchilarga filtrlab xabar yuborish. Navbat faylda turadi: server o'chib yonsa, qolgan joyidan davom etadi.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { UPLOADS, read, write } = require('./baza');
const { Bad, clean, catalog } = require('./katalog');
const DAY = 864e5, sleep = ms => new Promise(r => setTimeout(r, ms));
const WHO = ['hammasi', 'xaridor', 'xaridsiz', 'doimiy', 'yaqinda', 'uzoq'], STOP = "\n\nXabarlarni to'xtatish: /stop";
const list = () => read('casts', []);
const intOf = (v, max) => Math.max(0, Math.min(max, parseInt(v, 10) || 0));

function filterOf(f = {}) {
  f = f || {}; const c = catalog(), all = [...c.originals, ...c.klassika];
  if (!WHO.includes(f.who)) throw new Bad('Kimga yuborilishini tanlang.');
  if (f.atir && !all.some(p => p.id === f.atir)) throw new Bad('Tanlangan atir topilmadi.');
  return { who: f.who, kun: intOf(f.kun, 3650) || 60, min: intOf(f.min, 1e10), atir: f.atir || '', jins: ['erkak', 'ayol', 'uniseks'].includes(f.jins) ? f.jins : '', hudud: ['toshkent', 'viloyat'].includes(f.hudud) ? f.hudud : '' };
}
const ordersOf = (u, orders) => orders.filter(o => o.status !== 'bekor' && ((o.tg && o.tg.id === u.tgId) || (u.phone && o.phone === u.phone)));
function match(f) {
  const users = read('users', []), orders = read('orders', []), c = catalog(), sex = Object.fromEntries([...c.originals, ...c.klassika].map(p => [p.id, p.gender]));
  const fit = users.filter(u => {
    const o = ordersOf(u, orders), last = o.length ? Math.max(...o.map(x => +new Date(x.ts))) : 0, old = Date.now() - last > f.kun * DAY, items = o.flatMap(x => x.items);
    if (!{ hammasi: true, xaridor: o.length > 0, xaridsiz: !o.length, doimiy: o.length > 1, yaqinda: last && !old, uzoq: last && old }[f.who]) return false;
    if (f.min && o.reduce((a, x) => a + x.total, 0) < f.min) return false;
    if (f.atir && !items.some(i => i.id === f.atir)) return false;
    if (f.jins && !items.some(i => i.id && sex[i.id] === f.jins)) return false;
    if (f.hudud && !o.some(x => x.ship.mode !== 'pickup' && (x.ship.mode === 'region') === (f.hudud === 'viloyat'))) return false;
    return true;
  });
  return { to: fit.filter(u => !u.blocked && !u.stop), blocked: fit.filter(u => u.blocked).length, stop: fit.filter(u => !u.blocked && u.stop).length };
}
const preview = b => { const m = match(filterOf(b)); return { n: m.to.length, blocked: m.blocked, stop: m.stop, names: m.to.slice(0, 5).map(u => u.name) }; };
function messageOf(b) {
  const text = String(b.text || '').replace(/\r/g, '').replace(/[\u0000-\u0009\u000b-\u001f]/g, '').trim(), img = b.img || '', btn = clean(b.btn, 40), url = clean(b.url, 500);
  if (!text) throw new Bad('Xabar matnini yozing.');
  if (text.length > (img ? 900 : 3500)) throw new Bad(img ? 'Rasmli xabar matni 900 belgidan oshmasin.' : 'Matn 3500 belgidan oshmasin.');
  if (img && (!/^img\/yuklangan\/[a-f0-9]+\.(jpg|png)$/.test(img) || !fs.existsSync(path.join(UPLOADS, path.basename(img))))) throw new Bad('Rasm topilmadi, qayta yuklang.');
  if (!btn !== !url) throw new Bad('Tugma uchun matn ham, havola ham kerak.');
  if (url) { let u; try { u = new URL(url); } catch (e) { /* pastda */ } if (!u || u.protocol !== 'https:') throw new Bad("Havola https:// bilan boshlansin."); }
  return { text, img, btn, url };
}
// tg(method, params, form) -> {ok, result, error_code, parameters} yoki aloqa yo'q bo'lsa null
module.exports = ({ tg, ready, siteUrl }) => {
  async function deliver(b, u) {
    const p = { chat_id: u.tgId }, text = b.text.replace(/\{ism\}/g, () => u.name || 'mijoz') + STOP;
    if (b.btn) { let url = b.url, app = false; if (siteUrl && url.startsWith(siteUrl)) { const x = new URL(url); x.searchParams.set('utm_source', 'telegram');
        if (x.origin === new URL(siteUrl).origin && x.pathname === '/') { if (x.hash) { x.searchParams.set('sahifa', x.hash.slice(1)); x.hash = ''; } app = true; }   // o'z saytimiz mini app bo'lib ochiladi
        url = x.href; }
      p.reply_markup = { inline_keyboard: [[app ? { text: b.btn, web_app: { url } } : { text: b.btn, url }]] }; }
    if (!b.img) return tg('sendMessage', { ...p, text });
    if (b.file) return tg('sendPhoto', { ...p, photo: b.file, caption: text });
    const form = new FormData(); form.set('chat_id', String(u.tgId)); form.set('caption', text); if (p.reply_markup) form.set('reply_markup', JSON.stringify(p.reply_markup));
    form.set('photo', new Blob([fs.readFileSync(path.join(UPLOADS, path.basename(b.img)))]), path.basename(b.img));
    const r = await tg('sendPhoto', null, form), ph = r && r.ok && r.result && r.result.photo; if (ph && ph.length) b.file = ph[ph.length - 1].file_id;
    return r;
  }
  async function attempt(b, u) {
    for (let i = 0; i < 5; i++) {
      const r = await deliver(b, u);
      if (r && r.ok) return 'ok';
      if (!r) await sleep(3000); else if (r.error_code === 429) await sleep(((r.parameters && r.parameters.retry_after) || 5) * 1000); else return r.error_code === 403 ? 'blocked' : 'fail';
    }
    return 'fail';
  }
  let busy = false;
  async function pump() {
    if (busy || !ready()) return; busy = true;
    try {
      for (;;) {
        const all = list(), b = all.find(x => x.status === 'ketmoqda'); if (!b || !ready()) break;
        const ids = b.ids.slice(b.i, b.i + 5);
        if (!ids.length) { b.status = 'tugadi'; b.end = new Date().toISOString(); write('casts', all); continue; }
        b.i += ids.length; write('casts', all);          // avval belgilanadi: server uzilsa hech kimga ikki marta ketmaydi
        const res = { ok: 0, fail: 0, blocked: [] };
        for (const id of ids) {
          const u = read('users', []).find(x => x.tgId === id); if (!u || u.stop) { res.fail++; continue; }
          const r = await attempt(b, u); if (r === 'blocked') res.blocked.push(id); else res[r]++;
          await sleep(50);                                // Telegram cheklovi: soniyada 30 tagacha
        }
        const now = list(), x = now.find(v => v.id === b.id); if (x) { x.ok += res.ok; x.fail += res.fail; x.blocked += res.blocked.length; x.file = b.file; write('casts', now); }
        if (res.blocked.length) { const us = read('users', []); for (const u of us) if (res.blocked.includes(u.tgId)) u.blocked = true; write('users', us); }
      }
    } catch (e) { console.error('Xabar yuborishda xato:', e.message); } finally { busy = false; }
  }
  setInterval(pump, 30000).unref();
  return {
    preview, pump,
    async test(b, to) { const m = messageOf(b); if (!ready()) throw new Bad('Bot ulanmagan.'); if (!to) throw new Bad("Sinov uchun panelga Telegram orqali kiring yoki Telegram bo'limida chat raqamini yozing."); if (await attempt(m, to) !== 'ok') throw new Bad("Telegram sinov xabarini qabul qilmadi. Botga /start yozganingizni tekshiring."); return { ok: true }; },
    create(b, who) {
      if (!ready()) throw new Bad("Bot ulanmagan. Avval Telegram bo'limida tokenni kiriting.");
      const m = messageOf(b), filter = filterOf(b.filter), to = match(filter).to; if (!to.length) throw new Bad("Bu filtrga mos odam yo'q.");
      const all = list(), x = { id: crypto.randomBytes(5).toString('hex'), ts: new Date().toISOString(), who, ...m, filter, ids: to.map(u => u.tgId), i: 0, ok: 0, fail: 0, blocked: 0, status: 'ketmoqda' };
      all.push(x); write('casts', all.slice(-300)); pump(); return { n: to.length };
    },
    stop(id) { const all = list(), x = all.find(v => v.id === id && v.status === 'ketmoqda'); if (!x) throw new Bad('Bu xabar allaqachon tugagan.'); x.status = 'toxtatildi'; write('casts', all); return { ok: true }; },
    // Ro'yxat: har bir xabar olganlardan 7 kun ichida nechta buyurtma kelgani bilan
    history() {
      const orders = read('orders', []), users = new Map(read('users', []).map(u => [u.tgId, u]));
      return list().slice(-50).reverse().map(({ ids, file, ...x }) => { const a = +new Date(x.ts), near = orders.filter(o => { const t = +new Date(o.ts); return t >= a && t < a + 7 * DAY; }), hit = new Set();
        if (near.length) for (const id of ids.slice(0, x.i)) { const u = users.get(id); if (u) for (const o of ordersOf(u, near)) hit.add(o); }
        return { ...x, n: ids.length, buyurtma: hit.size, summa: [...hit].reduce((s, o) => s + o.total, 0) }; });
    }
  };
};
