# Suhbatlar va klinik katalog

## Lokal tarix

Server har bir brauzer uchun uzoq muddatli `HttpOnly` sessiya cookie faylini beradi. Bitta kompyuterda alohida talabalar alohida brauzer profillaridan foydalanishi kerak. Maxfiy oynani yopish, cookie faylini o‘chirish yoki boshqa brauzerga o‘tish yangi profil ochadi. Bu lokal profil Supabase Auth hisobidan mustaqil.

Suhbatlar `data/records-v2/assistantConversations/` ichida, bemor sessiyalari esa `data/records-v2/virtualPatientSessions/` ichida saqlanadi. Bemor yozuviga profil, yozishmalar, tekshiruvlar, baholash va yakuniy hisobot kiradi. Fayl yozish muvaffaqiyatli tugagach o‘zgarish tasdiqlanadi. Nizo bo‘lsa, saqlangan suhbatni qayta oching. Bir ma’lumot papkasini bitta ishlayotgan Node server boshqaradi. `MEDQR_DATA_DIR` alohida ma’lumot papkasini tanlaydi.

Zaxiralash uchun serverni to‘xtating va butun `data` papkasini himoyalangan joyga nusxalang. Suhbat matnlari lokal diskda ochiq matn ko‘rinishida saqlanadi. Windows hisobiga kirish huquqi va disk himoyasini maxfiylik talablariga mos sozlang.

Oldingi versiyaning `data/medqr_store.json` fayli avtomatik import qilinadi va tiklash uchun asl holatda qoladi. Undagi eski brauzer identifikatori saqlangan profil o‘z tarixiga ko‘chirilishi mumkin. Noma’lum egali yoki umumiy profil yozuvlarini server yangi foydalanuvchiga taqsimlamaydi. Oldingi nusxa, jumladan keyin o‘chirilgan suhbatlar ham, zaxira saqlash muddatiga bo‘ysunadi.

## Supabase

Lokal saqlash o‘rnatilgandan keyin ishlaydi. Ixtiyoriy Supabase nusxasi uchun `001_medqr_ai_2_0.sql` qo‘llanmagan bo‘lsa bir marta qo‘llang, so‘ng `002_private_local_mirror.sql` migratsiyasini bajaring. Server konfiguratsiyasidagi `SUPABASE_URL` va `SUPABASE_SERVICE_ROLE_KEY` nusxalashni yoqadi. Tarmoq uzilganda yozishmalar lokal saqlanadi. Server ulanishni tiklaganda kutilayotgan o‘zgarishlar qayta yuboriladi.

`medqr_local_records` jadvali har bir yozuvning egasi, turi, versiyasi va tarkibini saqlaydi. RLS va jadval ruxsatlari brauzerning anonim yoki oddiy foydalanuvchi kaliti bilan ushbu jadvalni o‘qishni yopadi. Asl Supabase Auth jadvallari saqlangan. Ikkinchi migratsiya yangi xabar va tekshiruv egasini ota-sessiya egasiga bog‘laydi. Avvaldan mavjud qatorlar o‘chirilmaydi.

Bulut nusxasi bitta lokal serverga tegishli. Ikki mustaqil server bitta sessiyani bir vaqtning o‘zida tahrirlashi uchun sinxronizatsiya mo‘ljallanmagan. Yangi kompyuterga to‘liq ko‘chishda lokal `data` papkasining zaxira nusxasidan foydalaning.

## Klinik ssenariylarni kengaytirish

`backend/data/caseProfiles.json` har bir holatning bo‘limi, uch tildagi nomlari va shikoyatini beradi. Oltita asl holat `sourceCase` orqali `AI_KNOWLEDGE/CLINICAL_CASES.md` faylidagi batafsil profilga ulanadi. Qo‘shimcha holatlar shaxs, vaqt ketma-ketligi, anamnez, hayotiy ko‘rsatkichlar va baholash mezonlarini o‘zida saqlaydi. Yangilangan katalog server qayta ishga tushganda yuklanadi. Avvalgi sessiya o‘sha paytda tanlangan profil nusxasini saqlaydi.

Katalogda yetti yo‘nalishning har birida beshtadan holat mavjud. Ko‘rikdan tashqari EKG, rentgen, UTT, exokardiografiya, MRT, KT, qon, siydik, biokimyo va koagulogramma tanlanadi. Hisobotlar o‘quv simulyatsiyasi uchun generatsiya qilinadi. Har bir natijani talaba yoki o‘qituvchi o‘quv vaziyatiga mos baholashi kerak.

O‘quv mavzularini tekshirish uchun [MedlinePlus Health Topics](https://medlineplus.gov/healthtopics.html).
