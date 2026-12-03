# MedQR AI 2.0 sinov protokoli

**Sana** — 2026-yil 3-dekabr. **Muhit** — Windows, Node.js 26.13.1, npm 11.20.0 va Chrome 158.0.8127.89. Sinovlar to‘qima klinik ma’lumotlardan foydalandi.

## Haqiqiy konfiguratsiya va Google xizmati

2.0 kirish arxivi 37 ta fayldan iborat edi. Unda namunaviy muhit fayli, ikkala AI marshruti va mahalliy server bor edi. Server import qilgan klinik katalog va haqiqiy `.env` arxivga kiritilmagan edi. Asl 2D aktivlari, baza migratsiyasi va klinik bilim fayllari saqlandi. Kirish arxivida alohida 3D model topilmadi.

Oldingi `MedQR-AI.zip` ichidagi haqiqiy `.env` lokal loyihaga baytma-bayt ko‘chirildi. Shu konfiguratsiyadagi matn modeli **gemini-3.5-flash-lite**. Tekshiruvda kalit qiymati chiqarilmadi.

| Real sinov | Natija |
|---|---|
| Node backend va konfiguratsiya | HTTP 200, `apiConfigured=true`, asl model yuklandi |
| AI yordamchisining yangi tibbiy savoli | HTTP 503, `ENOTFOUND` |
| Virtual bemorga berilgan yangi savol | HTTP 503, `ENOTFOUND` |
| Gemini Live WebSocket sozlamalarini tasdiqlash | `VOICE_UPSTREAM_UNAVAILABLE` |
| O‘zbekcha namunani Google orqali o‘qish | HTTP 502, `VOICE_UNAVAILABLE`. WAV olinmadi, shu sabab keyingi STT bosqichi bajarilmadi. |

Node jarayoni `generativelanguage.googleapis.com` uchun DNS manzilini ola olmadi. Google autentifikatsiya yoki modelga ruxsat haqida HTTP javob qaytarmadi. Kalitning Google tomonidagi haqiqiy holati, ikki rejim javobining mazmuni va davomiy kontekst shu muhitda tasdiqlanmadi. Inglizcha, ruscha hamda o‘zbekcha real ovozning talaffuzi, ovoz-matn aniqligi va akustik kechikishi ham tasdiqlanmadi.

Google’ga chiqa oladigan kompyuterda `npm.cmd run verify:gemini` va `npm.cmd run verify:voice` bilan shu sinovlarni takrorlash mumkin. Oddiy dastur bajarilishida Gemini o‘rnini bosadigan test javoblari ishlatilmaydi.

## Windows ishga tushirish

Shaxsiy `.env`, `node_modules` va yozishmalar chiqarib tashlangan alohida loyiha nusxasida `npm.cmd install --offline --no-audit --no-fund` muvaffaqiyatli tugadi. `npm.cmd install` ham loyiha ishchi nusxasida o‘tdi. Toza nusxa avvalgi shaxsiy arxivdan konfiguratsiyani avtomatik tikladi.

| Kirish nuqtasi | Tasdiqlangan tinglash manzili |
|---|---|
| `node server.js` | 127.0.0.1:50368 |
| `npm.cmd start` | 127.0.0.1:50372 |
| `npm.cmd run dev` | 127.0.0.1:50378 |

Uchta server alohida ishlatildi va yopilgandan so‘ng portlari bo‘shagani tekshirildi. Band port bilan ishga tushirish sinovida tushunarli `EADDRINUSE` xabari va chiqish kodi 1 olindi. Windows sinov muhiti loopback manziliga kiruvchi brauzer/TCP mijoz so‘rovlarini 10013 bilan chekladi. Funksional HTTP va WebSocket sinovlari ayni Node serveri va ayni marshrutlarga Windows named pipe orqali bog‘landi. Chrome interfeysi va sintetik audio oqimi alohida sinovlardan o‘tkazildi.

## Funksional va unumdorlik tekshiruvlari

`npm.cmd test` yakuniy ishga tushirishda 12 ta asosiy regressiya va 18 ta qo‘shimcha tekshiruvdan o‘tdi. Chrome’dagi alohida integratsiya sinovi 11 ta ssenariyni qamrab oldi.

| Sinov | Kuzatuv |
|---|---|
| 100 xil savol | Chrome formasidan yuborildi. 100 ta HTTP so‘rovi va 100 ta sinov provayderi chaqirig‘i qayd etildi. |
| Takroriy tugma bosish | Bir xabar uchun beshta tez bosish bitta generatsiyani boshladi. Saqlangan so‘rov ID sini qayta yuborish yozilgan natijani berdi. |
| Uzoq javob va tarix | Markdown, kod, jadval va formula ko‘rindi. Suhbatlarni almashtirishda eski yozishmalar saqlandi. Chatning tanlab o‘lchangan oynasida ko‘pi bilan 33 ta bevosita DOM elementi bo‘ldi. |
| Bekor qilish | To‘xtatish signali sinov provayderiga yetdi. Tugallanmagan javob tarixga kirmadi. Keyingi savol yuborildi. |
| Klinik ssenariy | Bemorning birinchi xabari, klinik savol, ko‘rik hisoboti, baholash va yakuniy hisobot haqiqiy server marshrutlaridan o‘tdi. Baholash klinik aniqligi tashqi ekspert tomonidan tekshirilmagan. |
| Parallel foydalanuvchilar | Beshta alohida foydalanuvchi bir vaqtda javob oldi. Boshqa egaga tegishli suhbatga kirish rad etildi. |
| Mikrofon va uzoq seans | Chrome sintetik qurilmasida o‘nta yozuvdan keyin barcha media treklari yopildi. Tezlashtirilgan 30 virtual daqiqada 22 500 PCM paketi va 22 ta muloqot navbati ishlatildi. Mikrofon ruxsatini kutish va ochish-yopish sikllari ham tekshirildi. |
| WebSocket | Haqiqiy Node WebSocket relay va mahalliy provayder juftligi audio va transkript uzatdi. Uzilishdan keyin tegishli sessiya tiklandi, egasi boshqa tiklash belgisi qabul qilinmadi. |
| Mobil ko‘rinish va konsol | 390 px emulyatsiyada asosiy mikrofon, Live va yuborish tugmalari 44×44 px. Asosiy integratsiya sinovida JavaScript yoki brauzer konsoli xatosi kuzatilmadi. |
| Baza | Mahalliy qayta ochish, avvalgi yozuvlar migratsiyasi, parallel tahrirlar, egalar izolyatsiyasi va Supabase nusxalash navbati nazorat transportida tekshirildi. Haqiqiy Supabase bazasiga yozish uchun loyiha sozlamalari berilmagan. |

[Chrome o‘lchovlari, CPU, xotira, tarmoq va animatsiya tafsilotlari](BROWSER_PERFORMANCE.md) · [Mashina o‘qiydigan hisobot](browser-metrics.json)

## Testlarni qayta bajarish

```powershell
npm.cmd test
node tests/browser/integration.mjs . qa-results
```

Birinchi buyruq asosiy regressiyalar, so‘rov boshqaruvi, saqlash va ovoz testlarini bajaradi. Brauzer sinovi uchun Chrome kerak. Natijalar qurilma, brauzer, ayni tarmoq va modelga bog‘liq. Sinov provayderi tezligidan real Gemini kechikishi yoki barcha qurilmalardagi FPS kelib chiqmaydi.
