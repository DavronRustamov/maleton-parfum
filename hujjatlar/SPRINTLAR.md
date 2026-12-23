# Maleton Parfum: sprintlar

Tartib: avval hammasi kompyuterda (localhost) yig'iladi va sinaladi, keyin VPS va maleton.uz ga chiqariladi.
Belgilar: `[x]` bajarildi va tekshirildi, `[ ]` qolgan.

## Sprint 1. Ma'lumotlar poydevori

Natija: panelda qilingan o'zgarish kod yangilanganda yo'qolmaydi.

- [x] Jonli ma'lumot `server/data/` ga ko'chadi, `sayt/*.json` faqat boshlang'ich nusxa bo'lib qoladi
- [x] Buzilgan fayl bo'sh deb o'qilmaydi va ustidan yozilmaydi
- [x] Har kunlik zaxira nusxa (oxirgi 14 kun) va paneldan yuklab olish
- [x] Rasm va video yuklash (fayl turi serverda tekshiriladi)

## Sprint 2. Katalogni paneldan boshqarish

Natija: katalogdagi hamma narsa kodga tegmasdan o'zgaradi.

- [x] Klassika va mualliflik atirlari: qo'shish, tahrirlash, yashirish, o'chirish
- [x] Mualliflik atirining idish rasmi va tarkib rasmlari
- [x] Tartibni o'zgartirish, "Yangi" va "Tugagan" belgilari, hid oilasi
- [x] Toifalar: yangi toifa ochish va atirlarni unga biriktirish (saytda filtr bo'lib chiqadi)
- [x] Narxlarni birdaniga foizga o'zgartirish
- [x] Hajmlar ro'yxati, idishlar va yetkazish usullari

## Sprint 3. Sayt mazmunini paneldan boshqarish

Natija: matn, kontakt, sovg'a va videolar paneldan o'zgaradi.

- [x] Bosh sahifa va bo'limlar matni, bo'limni yashirish
- [x] Telefon, manzil, Telegram, Instagram, xarita
- [x] Sovg'alar matni, rasmi va narxi
- [x] Mijozlar videolari (reels)

## Sprint 4. Buyurtma, mijoz va xodimlar

- [x] Buyurtma: qidiruv, to'lov holati, chegirma, yetkazish narxi, ichki izoh, o'zgarishlar tarixi
- [x] Mijozlar: xarid tarixi, izoh, CSV
- [x] Hisobot: savdo, o'rtacha chek, ko'p sotilgan atirlar
- [x] Panel Maleton dizayn tizimida: Solar ikonkali menyu, bosh sahifa, telefon ko'rinishi
- [x] Analitika: savdo, mahsulotlar, mijozlar va sayt tashriflari, oldingi davr bilan solishtirish
- [x] Rollar: Telegram orqali kirgan foydalanuvchiga beriladi. Admin hamma narsani, Sotuvchi buyurtma, buyurtma bergan mijozlar va qoldiq belgisini

## Sprint 5. Telegram

- [x] Bot tokeni va buyurtmalar chati paneldan ulanadi
- [x] Mijoz saytga Telegram orqali kiradi, buyurtmalari va ma'lumotlarini ko'radi
- [x] Panelga ham Telegram orqali kirish (raqamni tanlab tasdiqlash), parol faqat zaxira yo'l
- [x] Foydalanuvchilarni filtrlab bot orqali xabar yuborish: rasm, tugma, sinov, to'xtatish, natija; /stop bilan rad etish
- [x] Mini app: menyu tugmasi, avtomatik kirish, raqamni bir bosishda qo'yish, ortga tugmasi, buyurtma tasdig'i, panelga o'tish
- [x] Kirish, akkaunt va savat alohida sahifalarda; joylashuv Yandex Xarita yoki bot orqali
- [x] Holatlar: qabul qilindi, tayyorlanmoqda, yetkazilmoqda, yetkazildi; mijoz tasdig'i va baholash (bot va saytda)
- [x] Sharhlar: har bir atirga alohida baho, admin tasdig'i va javobi, atir sahifasida ko'rinishi
- [x] Rollar chegarasi: sotuvchi faqat sotuv, guruhdagi tugmalar ham rol bilan
- [x] Soxta Telegram serveri bilan sinov
- [ ] Haqiqiy bot bilan sinov (token kerak)

## Sprint 6. Lokal qabul va VPS tayyorgarligi

- [x] Avtomatik testlar
- [x] Brauzerda sinov: kompyuter va telefon o'lchami
- [x] VPS fayllari (systemd, Caddy) va qo'llanma: `deploy/`
- [ ] Mijoz panelda haqiqiy nom, nota va narxlarni kiritadi

## Sprint 7. Internetga chiqarish

- [ ] VPS olish, fayllarni ko'chirish, `server/.env` ni to'ldirish
- [ ] maleton.uz DNS yozuvini **Vercel** panelida VPS manziliga o'zgartirish
- [ ] HTTPS, bot tugmasi, haqiqiy sinov buyurtmasi

## Keyingi navbat (hozir qilinmaydi)

Click/Payme (shartnoma kerak), rus tili, AI maslahatchi, bonuslar, QR orqali qayta buyurtma, ombor va tannarx.
