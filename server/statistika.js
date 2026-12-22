// Saytga tashriflar hisobi. Faqat kunlik sonlar saqlanadi: IP, ism yoki telefon yozilmaydi.
'use strict';
const { read, write } = require('./baza');
const EV = ['visit', 'view', 'cart'], SRC = ['telegram', 'instagram', 'google', 'boshqa', 'togridan'];
const KEEP = 800;                          // kun
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Tashkent' });
let data = null, dirty = false;
const load = () => data || (data = read('stats', {}));
// {e: hodisa, u: shu qurilmada bugun birinchi marta, id: atir, src: qayerdan, m: telefon}
function hit(b, known) {
  if (!b || !EV.includes(b.e)) return;
  const all = load(), d = today(), t = all[d] || (all[d] = { n: {}, u: {}, src: {}, tel: 0, p: {} });
  t.n[b.e] = (t.n[b.e] || 0) + 1;
  if (b.u) t.u[b.e] = (t.u[b.e] || 0) + 1;
  if (b.e === 'visit') { if (b.u) { const s = SRC.includes(b.src) ? b.src : 'boshqa'; t.src[s] = (t.src[s] || 0) + 1; if (b.m) t.tel++; } }
  else if (typeof b.id === 'string' && known(b.id)) { const x = t.p[b.id] || (t.p[b.id] = [0, 0]); x[b.e === 'view' ? 0 : 1]++; }
  dirty = true;
}
function flush() {
  if (!dirty) return;
  for (const k of Object.keys(data).sort().slice(0, -KEEP)) delete data[k];
  write('stats', data); dirty = false;
}
const safe = () => { try { flush(); } catch (e) { console.error('Statistika yozilmadi:', e.message); } };
setInterval(safe, 10000).unref();
for (const s of ['SIGINT', 'SIGTERM']) process.once(s, () => { safe(); process.exit(0); });
module.exports = { hit, flush, all: load };
