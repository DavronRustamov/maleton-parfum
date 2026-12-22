# VPS'ga chiqarish

Bu qadamlar hali haqiqiy serverda sinalmagan. Kerak: Ubuntu 24.04 VPS (1 GB RAM yetadi), Node.js 20+, Caddy.

1. **Dasturlar.** Node.js 20+ (nodesource.com) va Caddy (caddyserver.com/docs/install) ni rasmiy qo'llanmasi bo'yicha o'rnating.
2. **Foydalanuvchi:** `sudo useradd --system --shell /usr/sbin/nologin maleton`
3. **Fayllar.** `sayt/` va `server/` ni `/opt/maleton/` ga ko'chiring. Kompyuterda panelda kiritilgan hamma narsa
   `server/data/` da, uni ham ko'chiring (sinov buyurtmalari bo'lsa, `orders.json` ni qoldirib keting).
   `sayt/img/reels/` dagi katta asl videolar kerak emas. So'ng: `sudo chown -R maleton: /opt/maleton/server`
4. **`/opt/maleton/server/.env`:**
   ```
   PORT=3000
   HOST=127.0.0.1
   TRUST_PROXY=1
   SITE_URL=https://maleton.uz
   ADMIN_PASSWORD=<yangi kuchli parol>
   ```
   Bot tokenini keyin paneldan kiritasiz. Bitta token bir vaqtda faqat bitta joyda ishlaydi: kompyuterdagi serverni to'xtating.
5. **Xizmat:** `maleton.service` ni `/etc/systemd/system/` ga qo'ying, so'ng `sudo systemctl enable --now maleton`.
   Tekshirish: `curl http://127.0.0.1:3000/healthz` → `{"ok":true}`
6. **DNS.** maleton.uz nameserverlari hozir Vercel'da (2026-12-22 holati). Vercel → Domains → maleton.uz → DNS Records:
   `A @` va `A www` yozuvlarini VPS IP manziliga qo'shing, domenni eski "Tez kunda" loyihasidan uzing. ahost yoki Netlify'da o'zgartirish ta'sir qilmaydi.
7. **HTTPS:** `Caddyfile` ni `/etc/caddy/Caddyfile` ga qo'ying, `sudo systemctl reload caddy`. Sertifikatni Caddy o'zi oladi (DNS yangilangandan keyin).
8. **Firewall:** faqat 22, 80 va 443 portlar ochiq bo'lsin.
9. **Bot.** Panel → Telegram: token va chat. @BotFather → Bot Settings → Menu Button: `https://maleton.uz`
10. **Qabul:** telefondan sinov buyurtmasi, Telegram xabari, holat tugmalari, "Kirish", panelda rasm yuklash.

**Yangilash:** `sayt/` va `server/*.js`, `server/admin.html` ni almashtiring, `sudo systemctl restart maleton`. `server/data/` va `.env` ga tegmang.

**Zaxira:** kunlik nusxalar shu serverning o'zida turadi. Haftada bir marta panel → Foydalanuvchilar → "Yuklab olish" qiling, `server/data/yuklangan/` ni ham boshqa joyga ko'chirib turing.
