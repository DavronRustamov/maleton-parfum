# Maleton Parfum sayti: qo'llanma

## Papkalar

| Papka / fayl | Nima |
|---|---|
| `server/data/` | **Jonli baza**: katalog, narxlar, matnlar, buyurtmalar, mijozlar, yuklangan rasmlar. Kunlik nusxalar `zaxira/` ichida |
| `server/.env` | Maxfiy sozlamalar (parol, bot tokeni). Hech kimga bermang |
| `server/server.js`, `katalog.js`, `baza.js` | Server |
| `server/admin.html` | Boshqaruv paneli |
| `sayt/template.html` | Saytning dizayni va mantig'i |
| `sayt/*.json` | Boshlang'ich ma'lumot. Faqat `server/data/` bo'sh bo'lganda o'qiladi, keyin panel ishlatiladi |
| `sayt/img/` | Dastlabki rasmlar va videolar |

## Kompyuterda ishga tushirish

`ishga-tushirish.bat` faylini ikki marta bosing. Keyin brauzerda:

- Sayt: http://localhost:3000/
- Panel: http://localhost:3000/admin (parol `server/.env` faylida, `ADMIN_PASSWORD` qatorida)

## Telegram botni ulash

1. Telegramda @BotFather ga `/newbot` deb yozing. U token beradi.
2. Panel → **Telegram** bo'limiga tokenni qo'yib saqlang.
3. Buyurtmalar keladigan odam (yoki bot qo'shilgan guruh) botga `/id` deb yozadi.
4. Bot aytgan raqamni o'sha bo'limdagi "Chat raqami" ga yozing. Bot sinov xabarini yuboradi.

**Mijozga vaqtincha ko'rsatish (bepul):** `mijozga-korsatish.bat` ni oching (`ishga-tushirish.bat` yopiq bo'lsin). Oynada `https://....trycloudflare.com` havolasi chiqadi,
bot tugmalari ham shunga ulanadi. Havola har safar yangi bo'ladi va kompyuter yoqiq turgandagina ishlaydi. Bir marta `cloudflared` o'rnatish kerak.

**Mini app:** sayt HTTPS domenga chiqib, `server/.env` da `SITE_URL=https://maleton.uz` yozilgach, botda **Katalog** tugmasi o'zi paydo bo'ladi va sayt Telegram ichida ochiladi. Localhost'da u ishlamaydi, bu Telegram talabi.

Shundan keyin har bir yangi buyurtma Telegramga keladi. Xabar ostidagi tugmalar bilan
"Tasdiqlash", "Yetkazildi" yoki "Bekor qilish" mumkin. Mijoz saytni bot ichidan ochgan bo'lsa,
holat o'zgarganda unga ham xabar boradi.

Bot buyruqlari: `/start` (xush kelibsiz va tugmalar), `/id` (chat raqami), `/buyurtmalar` (ochiq buyurtmalar, faqat admin chatida).

## Internetga chiqarish

`deploy/VPSga-chiqarish.md` da.

## Kundalik ishlar (hammasi panelda)

| Ish | Bo'lim |
|---|---|
| Buyurtma holati, to'lov, chegirma, ichki izoh | Buyurtmalar |
| Xarid tarixi, mijoz haqida izoh, CSV | Mijozlar |
| Bugungi holat va kutayotgan ishlar | Bosh sahifa |
| Savdo, mahsulot, mijoz va sayt tashriflari | Analitika |
| Atir qo'shish, tahrirlash, tartib, yashirish, "Tugagan", narxni foizga o'zgartirish | Katalog |
| Qo'shimcha filtrlar | Toifalar |
| Yetkazish, idishlar, hajmlar, sertifikat summalari | Narx va yetkazish |
| Bosh sahifa matnlari, bo'limni yashirish, telefon va manzil | Sayt mazmuni |
| Mijoz manzilni Yandex Xaritadan tanlashi uchun kalit | Narx va yetkazish |
| Buyurtma holati | Buyurtmalar |
| Mijoz sharhlarini tasdiqlash va javob yozish | Sharhlar |

**Buyurtma holatlari:** Qabul qilindi → Tayyorlanmoqda → Yetkazilmoqda → Yetkazildi (olib ketishda: Olib ketishga tayyor → Topshirildi).
Har o'zgarishda mijozga bot xabar yuboradi. Yetkazilgach mijoz "Qabul qilib oldim" ni bosadi va buyurtmadagi har bir atirni 1 dan 5 gacha baholaydi (botda yoki saytda).

**Sharhlar:** har bir sharh avval panelning Sharhlar bo'limiga "Kutilmoqda" bo'lib tushadi. Admin "Saytga chiqarish" ni bossa, atir sahifasida
hammaga ko'rinadi: yulduz, izoh, mijoz ismi va sana (telefon va familiya chiqmaydi). Admin javob yozishi mumkin.
Mijoz sharhini o'zgartirsa, u qaytadan tasdiq kutadi.

**Rollar:** Admin hamma narsani boshqaradi, holatni orqaga qaytaradi va buyurtmani o'chira oladi. Sotuvchi faqat buyurtmalar, buyurtma bergan
mijozlar va "Tugadi" belgisi bilan ishlaydi. Guruhdagi tugmalarni ham faqat roli bor odam bosa oladi.
| Sovg'a matni va rasmi | Sovg'alar |
| Mijozlar videolari | Videolar |
| Rol berish (Admin, Sotuvchi), zaxira parol, zaxira nusxa | Foydalanuvchilar |
| Mijozlarni filtrlab bot orqali xabar yuborish | Xabar yuborish |

**Birinchi admin:** panelga zaxira parol bilan kiring (`server/.env`, `ADMIN_PASSWORD`), Telegram bo'limida botni ulang. Keyin bo'lajak admin botda **Start** ni bosadi, siz unga Foydalanuvchilar bo'limida rol berasiz. Shundan keyin u panelga "Telegram orqali kirish" bilan kiradi: sahifadagi raqamni botda tanlaydi.

Xabarlar har birining tagida "/stop" eslatmasi bilan boradi. /stop yozganlarga va botni bloklaganlarga xabar ketmaydi, buyurtma holati haqidagi xabarlar esa boraveradi.

Parol faqat bot ishlamay qolganda kerak. Unutilsa, shu fayldagi `ADMIN_PASSWORD` ni o'zgartirib, serverni qayta ishga tushiring.

## Namoyish sahifasi va GitHub

- Kod: https://github.com/DavronRustamov/maleton-parfum (ommaviy repo)
- Sayt ko'rinishi: https://davronrustamov.github.io/maleton-parfum/

`sayt/` papkasida `python build.py` buyrug'i ikkala `index.html` ni yig'adi. O'zgarish havolada ko'rinishi uchun
`git add -A`, `git commit`, `git push` qilish kerak. Namoyish sahifasida buyurtma serverga yuborilmaydi,
faqat ekranda ko'rsatiladi.

Repoga tushmaydigan narsalar (`.gitignore`): `server/.env`, `server/data/`, IT taklif PDF, Telegram eksporti, xom rasmlar.

Namoyish sahifasi `sayt/*.json` dan yig'iladi: panelda qilingan o'zgarishlar unga o'tmaydi.
