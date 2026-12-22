// Panel orqali o'zgaradigan hamma narsa: atirlar, sozlamalar, sayt mazmuni.
'use strict';
const fs = require('fs'), path = require('path');
const { SITE, UPLOADS, read, write } = require('./baza');
class Bad extends Error {}
const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const money = v => { const x = Math.round(+v); if (!(x >= 0 && x < 1e9)) throw new Bad("Narx noto'g'ri."); return x; };
const FAMILIES = ['sitrus', 'gulli', 'yogoch', 'sharq', 'shirin'];
const slug = s => clean(s, 80).toLowerCase().replace(/[ʻʼ'‘’`]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30);
function freeId(base, taken) { let id = base, n = 2; while (taken.has(id)) id = `${base}_${n++}`; return id; }

// "img/..." yo'li faqat saytdagi yoki yuklangan haqiqiy faylni ko'rsatishi mumkin
const imgFile = p => p.startsWith('img/yuklangan/') ? path.join(UPLOADS, p.slice(14)) : path.join(SITE, p);
function media(v, video) {
  const p = clean(v, 200);
  const ok = video ? /^img\/[\w/-]+\.mp4$/ : /^img\/[\w/-]+\.(jpe?g|png|webp)$/;
  if (!ok.test(p) || !fs.existsSync(imgFile(p))) throw new Bad(video ? 'Video fayl topilmadi. Qaytadan yuklang.' : 'Rasm topilmadi. Qaytadan yuklang.');
  return p;
}
const catalog = () => ({ originals: read('originals', []), klassika: read('klassika', []), settings: read('settings', {}), kontent: read('kontent', {}) });
const kindOf = k => { if (k !== 'originals' && k !== 'klassika') throw new Bad("Katalog turi noto'g'ri."); return k; };

function saveProduct({ kind, id, patch: d = {} }) {
  kindOf(kind);
  const c = catalog(), list = c[kind], old = id ? list.find(x => x.id === id) : null;
  if (id && !old) throw new Bad("Bu atir topilmadi. Sahifani yangilang.");
  const p = old ? structuredClone(old) : { id: '', name: '', gender: 'uniseks', notes: [], prices: {}, desc: '' };
  if (d.name != null) p.name = clean(d.name, 80);
  if (!p.name) throw new Bad('Atir nomini yozing.');
  for (const [k, max] of [['brand', 80], ['country', 60], ['perfumer', 80], ['desc', 900]]) if (d[k] != null) p[k] = clean(d[k], max);
  if (d.year != null) p.year = /^\d{4}$/.test(String(d.year)) ? +d.year : null;
  if (['erkak', 'ayol', 'uniseks'].includes(d.gender)) p.gender = d.gender;
  if (d.oila != null) { if (FAMILIES.includes(d.oila)) p.oila = d.oila; else delete p.oila; }
  if (Array.isArray(d.notes)) {                  // [{n:'Oud', img:'oud' | 'img/...' | ''}]
    const rows = d.notes.map(r => ({ n: clean(r && r.n, 40), img: clean(r && r.img, 200) })).filter(r => r.n).slice(0, 16);
    p.notes = rows.map(r => r.n);
    if (kind === 'originals') p.ing = rows.map(r => !r.img ? '' : r.img.startsWith('img/') ? media(r.img) : (media(`img/notes/${r.img}.webp`), r.img));
  }
  if (d.prices) {
    const pr = {}; for (const ml of c.settings.sizes) if (+d.prices[ml] > 0) pr[ml] = money(d.prices[ml]);
    p.prices = pr;
  }
  if (!Object.keys(p.prices).length) throw new Bad('Kamida bitta hajm uchun narx yozing.');
  if (Array.isArray(d.toifa)) p.toifa = (c.kontent.toifalar || []).map(t => t.id).filter(t => d.toifa.includes(t));
  for (const k of ['hidden', 'yangi', 'tugagan']) if (typeof d[k] === 'boolean') { if (d[k]) p[k] = true; else delete p[k]; }
  if (d.img) p.img = media(d.img);
  if (!old) {
    if (!p.img) throw new Bad('Yangi atir uchun rasm yuklang.');
    const taken = new Set([...c.originals, ...c.klassika].map(x => x.id));
    // o'chirilgan atirning raqami qayta ishlatilmasin: eski savatlar boshqa atirga ulanib qolardi
    p.id = freeId(kind === 'originals' ? slug(p.name) || 'atir' : 'k' + Date.now().toString(36), taken);
    if (kind === 'klassika') list.push(p); else list.unshift(p);
  } else list[list.indexOf(old)] = p;
  write(kind, list); return p;
}
function deleteProduct({ kind, id }) {
  const list = read(kindOf(kind), []), next = list.filter(x => x.id !== id);
  if (next.length === list.length) throw new Bad('Bu atir topilmadi.');
  if (kind === 'klassika' && !next.length) throw new Bad("Oxirgi atirni o'chirib bo'lmaydi. Yashirib qo'ying.");
  write(kind, next); return { ok: true };
}
function moveProduct({ kind, id, dir }) {
  const list = read(kindOf(kind), []), i = list.findIndex(x => x.id === id), j = i + (dir > 0 ? 1 : -1);
  if (i < 0 || !list[j]) return { ok: false };
  [list[i], list[j]] = [list[j], list[i]]; write(kind, list); return { ok: true };
}
function bulkPrice({ kind, percent, ids }) {
  const pc = +percent; if (!(pc >= -90 && pc <= 300) || !pc) throw new Bad("Foiz -90 dan 300 gacha bo'lsin.");
  const list = read(kindOf(kind), []); let n = 0;
  for (const p of list) if (!Array.isArray(ids) || ids.includes(p.id)) { n++; for (const ml in p.prices) p.prices[ml] = Math.max(1000, Math.round(p.prices[ml] * (1 + pc / 100) / 1000) * 1000); }
  write(kind, list); return { n };
}

function saveSettings(n) {
  const s = read('settings', {});
  if (Array.isArray(n.sizes)) {
    const a = [...new Set(n.sizes.map(Number).filter(v => Number.isInteger(v) && v > 0 && v <= 1000))].sort((x, y) => x - y).slice(0, 8);
    if (!a.length) throw new Bad('Kamida bitta hajm kerak.');
    const c = catalog(), lost = s.sizes.filter(v => !a.includes(v));
    const orphan = [...c.originals, ...c.klassika].find(p => !a.some(v => p.prices[v]));
    if (orphan) throw new Bad(`${lost.join(', ')} ml olib tashlansa, "${orphan.name}" narxsiz qoladi.`);
    for (const k of ['originals', 'klassika']) { for (const p of c[k]) for (const v of lost) delete p.prices[v]; if (lost.length) write(k, c[k]); }
    s.sizes = a;
  }
  if (n.delivery) for (const k of Object.keys(s.delivery)) { const d = n.delivery[k]; if (!d) continue;
    s.delivery[k] = { label: clean(d.label, 50) || s.delivery[k].label, price: money(d.price), ...(d.off ? { off: true } : {}) }; }
  if (Object.values(s.delivery).every(d => d.off)) throw new Bad('Kamida bitta qabul qilish usuli yoqilgan bo\'lsin.');
  if (Array.isArray(n.bottles)) {
    const taken = new Set(['standart']), out = [];
    for (const b of n.bottles.slice(0, 8)) {
      const name = clean(b.name, 40); if (!name) throw new Bad('Idish nomini yozing.');
      const known = s.bottles.find(x => x.id === b.id && !out.some(o => o.id === x.id));
      const id = known ? known.id : freeId(slug(name) || 'idish', taken); taken.add(id);
      out.push({ id, name, note: clean(b.note, 80), price: money(b.price), min: money(b.min || 0) });
    }
    const std = out.find(b => b.id === 'standart') || s.bottles.find(b => b.id === 'standart');
    s.bottles = [std, ...out.filter(b => b !== std)];
  }
  if (n.namuna != null) s.gifts.namuna = money(n.namuna);
  if (Array.isArray(n.sertifikat)) { const a = n.sertifikat.map(money).filter(v => v > 0).slice(0, 6); if (!a.length) throw new Bad('Kamida bitta sertifikat summasi kerak.'); s.gifts.sertifikat = a; }
  write('settings', s); return s;
}

const TEXTS = { hero: ['eyebrow', 'title', 'lead'], mualliflik: ['eyebrow', 'title', 'text'], sovga: ['eyebrow', 'title', 'text', 'page'], maslahat: ['eyebrow', 'title'], klassika: ['eyebrow', 'title', 'text'], refil: ['eyebrow', 'title', 'text'], fikrlar: ['eyebrow', 'title', 'text'], aloqa: ['about', 'phone1', 'phone2', 'telegram', 'instagram', 'map', 'address', 'landmark', 'hours', 'pay'] };
const SECTIONS = ['mualliflik', 'sovgalar', 'maslahat', 'klassika', 'refil', 'fikrlar'];
function saveKontent(n) {
  const c = read('kontent', {});
  for (const k in TEXTS) if (n[k]) for (const t of TEXTS[k]) if (n[k][t] != null) c[k][t] = clean(n[k][t], 600);
  if (!c.hero.title) throw new Bad('Bosh sahifa sarlavhasi bo\'sh bo\'lmasin.');
  if (n.aloqa) {
    c.aloqa.telegram = c.aloqa.telegram.replace(/^(https?:\/\/)?(t\.me\/)?@?/, '');
    if (!/^\w{4,32}$/.test(c.aloqa.telegram)) throw new Bad("Telegram username noto'g'ri.");
    for (const k of ['instagram', 'map']) if (!/^https:\/\/[^\s"'<>]+$/.test(c.aloqa[k])) throw new Bad('Instagram va xarita havolasi https:// bilan boshlansin.');
  }
  const pairs = a => a.map(x => ({ b: clean(x.b, 80), t: clean(x.t, 160) })).filter(x => x.b || x.t).slice(0, 4);
  if (Array.isArray(n.facts)) c.facts = pairs(n.facts);
  if (n.refil && Array.isArray(n.refil.steps)) c.refil.steps = pairs(n.refil.steps);
  if (n.hero && Array.isArray(n.hero.shelf)) c.hero.shelf = n.hero.shelf.map(x => clean(x, 40)).filter(Boolean).slice(0, 3);
  if (Array.isArray(n.yashirin)) c.yashirin = SECTIONS.filter(s => n.yashirin.includes(s));
  if (Array.isArray(n.sovgalar)) for (const g of n.sovgalar) {
    const o = c.sovgalar.find(x => x.id === g.id); if (!o) continue;
    for (const [k, m] of [['name', 60], ['meta', 80], ['sub', 120], ['cta', 30], ['note', 200]]) if (g[k] != null) o[k] = clean(g[k], m);
    if (!o.name) throw new Bad("Sovg'a nomini yozing.");
    if (Array.isArray(g.how)) o.how = g.how.map(h => clean(h, 160)).filter(Boolean).slice(0, 3);
    if (g.img) o.img = media(g.img);
    if (g.hidden) o.hidden = true; else delete o.hidden;
  }
  if (Array.isArray(n.reels)) c.reels = n.reels.slice(0, 12).map(r => { const name = clean(r.name, 60); if (!name) throw new Bad('Videodagi odam ismini yozing.'); return { name, role: clean(r.role, 60), video: media(r.video, true), poster: media(r.poster) }; });
  if (Array.isArray(n.toifalar)) {
    const taken = new Set(), out = [];
    for (const t of n.toifalar.slice(0, 20)) { const name = clean(t.name, 40); if (!name) continue;
      const known = c.toifalar.some(x => x.id === t.id) && !taken.has(t.id);
      const id = known ? t.id : freeId(slug(name) || 'toifa', new Set([...taken, ...c.toifalar.map(x => x.id)])); taken.add(id); out.push({ id, name }); }
    c.toifalar = out;
    const list = read('klassika', []); let ch = false;
    for (const p of list) if (p.toifa && p.toifa.some(t => !taken.has(t))) { p.toifa = p.toifa.filter(t => taken.has(t)); ch = true; }
    if (ch) write('klassika', list);
  }
  write('kontent', c); return c;
}
const noteImages = () => fs.readdirSync(path.join(SITE, 'img', 'notes')).filter(n => n.endsWith('.webp')).map(n => n.slice(0, -5)).sort();
module.exports = { Bad, clean, money, catalog, saveProduct, deleteProduct, moveProduct, bulkPrice, saveSettings, saveKontent, noteImages };
