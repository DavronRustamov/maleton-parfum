// Fayllar bilan ishlash: jonli ma'lumot server/data/ da, sayt/*.json faqat boshlang'ich nusxa.
'use strict';
const fs = require('fs'), path = require('path');
const SITE = path.join(__dirname, '..', 'sayt');
const DATA = process.env.DATA_DIR || path.join(__dirname, 'data');
const UPLOADS = path.join(DATA, 'yuklangan'), BACKUP = path.join(DATA, 'zaxira');
for (const d of [DATA, UPLOADS, BACKUP]) fs.mkdirSync(d, { recursive: true });

const f = n => path.join(DATA, n + '.json');
const F = { originals: f('originals'), klassika: f('klassika'), settings: f('sozlamalar'), kontent: f('kontent'), orders: f('orders'), users: f('users'), notes: f('mijoz-izohlari'), casts: f('xabarlar'), sessions: f('sessiyalar'), stats: f('statistika') };

// Fayl yo'q bo'lsa fallback; buzilgan bo'lsa xato beradi (aks holda ustidan bo'sh ro'yxat yozilib ketardi)
function read(key, fallback) {
  let raw;
  try { raw = fs.readFileSync(F[key], 'utf8'); } catch (e) { if (e.code === 'ENOENT') return fallback; throw e; }
  try { return JSON.parse(raw); } catch (e) { throw new Error(`${F[key]} buzilgan. data/zaxira dagi nusxadan tiklang.`); }
}
function write(key, value) {
  const tmp = F[key] + '.tmp', fd = fs.openSync(tmp, 'w', 0o600);
  try { fs.writeFileSync(fd, JSON.stringify(value, null, 1)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  for (let i = 0; ; i++) {                       // OneDrive yoki antivirus faylni bir lahza band qilib turishi mumkin
    try { fs.renameSync(tmp, F[key]); return; }
    catch (e) { if (i >= 20 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50); }
  }
}
for (const [key, name] of [['originals', 'originals'], ['klassika', 'klassika'], ['settings', 'sozlamalar'], ['kontent', 'kontent']])
  if (!fs.existsSync(F[key])) fs.copyFileSync(path.join(SITE, name + '.json'), F[key]);

const BACKED = ['originals', 'klassika', 'settings', 'kontent', 'orders', 'users', 'notes', 'casts', 'stats'];
function backup() {
  const now = new Date(), day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const dir = path.join(BACKUP, day);
  if (fs.existsSync(dir)) return;
  for (const k of BACKED) read(k, null);          // buzilgan fayl yaxshi nusxalarni siqib chiqarmasin
  fs.mkdirSync(dir);
  for (const k of BACKED) if (fs.existsSync(F[k])) fs.copyFileSync(F[k], path.join(dir, path.basename(F[k])));
  const old = fs.readdirSync(BACKUP).filter(d => /^\d{4}-\d\d-\d\d$/.test(d)).sort().slice(0, -14);
  for (const d of old) fs.rmSync(path.join(BACKUP, d), { recursive: true });
}
const dump = () => Object.fromEntries(BACKED.map(k => [k, read(k, null)]));
module.exports = { SITE, DATA, UPLOADS, read, write, backup, dump };
