// Mijozga vaqtincha ko'rsatish: saytni shu kompyuterda ishga tushirib, Cloudflare Tunnel orqali bepul HTTPS havola beradi.
// Havola har safar yangi, kompyuter o'chsa ishlamaydi. Doimiy ish uchun VPS: deploy/VPSga-chiqarish.md
'use strict';
const { spawn, spawnSync } = require('child_process'), fs = require('fs'), path = require('path'), net = require('net');
const envFile = process.env.ENV_FILE || path.join(__dirname, '.env');
const PORT = +((fs.existsSync(envFile) && /^\s*PORT\s*=\s*(\d+)/m.exec(fs.readFileSync(envFile, 'utf8')) || [])[1] || process.env.PORT || 3000);
const CF = [process.env.CLOUDFLARED, 'cloudflared', 'C:\\Program Files (x86)\\cloudflared\\cloudflared.exe', 'C:\\Program Files\\cloudflared\\cloudflared.exe'].filter(Boolean).find(f => !spawnSync(f, ['--version']).error);
const kids = new Set(), run = (cmd, args, opt) => { const k = spawn(cmd, args, opt); kids.add(k); k.on('exit', () => kids.delete(k)); return k; };
const stop = () => kids.forEach(k => k.kill());
process.on('exit', stop); for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit());
const busy = () => new Promise(r => { const c = net.connect(PORT, '127.0.0.1', () => { c.destroy(); r(true); }); c.on('error', () => r(false)); });

async function start() {
  if (!CF) { console.log("cloudflared dasturi topilmadi. O'rnatish: winget install Cloudflare.cloudflared\nKeyin bu oynani yopib, qayta oching."); process.exit(1); }
  if (await busy()) { console.log(`${PORT}-port band: sayt boshqa oynada ishlab turibdi. ishga-tushirish.bat oynasini yoping va qayta urining.`); process.exit(1); }
  console.log('Havola olinmoqda...');
  const t = run(CF, ['tunnel', '--no-autoupdate', '--url', `http://localhost:${PORT}`], { stdio: ['ignore', 'ignore', 'pipe'] }); let log = '', url = '';
  const slow = setTimeout(() => { if (!url) { console.log("Havola olinmadi, internetni tekshiring.\n" + log.slice(-600)); t.kill(); } }, 45000);
  t.stderr.on('data', d => {
    if (url) return; log += d; const m = /https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/.exec(log); if (!m) return;
    url = m[0]; clearTimeout(slow);
    const s = run(process.execPath, [path.join(__dirname, 'server.js')], { stdio: 'inherit', env: { ...process.env, SITE_URL: url, TRUST_PROXY: '1' } });
    s.on('exit', () => process.exit(1));
    console.log(`\nMijozga yuboriladigan havola (10-20 soniyada ochiladi):\n\n   ${url}\n\nPanel: ${url}/admin\nBu oynani yopmang va kompyuterni uxlatmang, aks holda sayt o'chadi.\n`);
    t.on('exit', () => { console.log("Aloqa uzildi. Oynani yopib, qayta oching, yangi havola chiqadi."); process.exit(1); });
  });
  t.on('exit', () => { if (!url) process.exit(1); });
}
start();
