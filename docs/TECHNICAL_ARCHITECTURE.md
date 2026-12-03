# MedQR AI 2.0 texnik arxitekturasi

MedQR brauzer interfeysi va Node.js serverini bitta manzilda ishga tushiradi. Standart manzil `http://localhost:3000`. `server.js` faqat `public/` ichidagi veb-resurslarni uzatadi. Gemini bilan HTTPS va WebSocket aloqalarini backend ochadi. Node.js 22.12 yoki undan yangi versiya talab qilinadi.

## Ikki rejim

| Rejim | Server konteksti | Saqlanadigan natijalar |
| --- | --- | --- |
| Virtual bemor | Tanlangan o‘quv holati, bemorning yashirin profili, suhbat tili va oldingi savol-javoblar | Bemor bilan suhbat, tekshiruvlar, talaba qadamlari bahosi va yakuniy hisobot |
| AI yordamchi | Tibbiy ta’lim uchun alohida ko‘rsatma, suhbat tili va shu suhbatning savol-javoblari | Yordamchi bilan alohida suhbat va uning tarixi |

`backend/promptBuilder.js` bemor, tekshiruv generatori, baholovchi va yordamchi uchun mustaqil ko‘rsatmalar tuzadi. `AI_KNOWLEDGE/` dagi qoidalar ishga tushishda o‘qiladi. `backend/data/` klinik katalog va profillarni saqlaydi. Bemor holatini ochganda birinchi xabar ko‘rinadi. Yordamchi tibbiyotga aloqasiz savolga qanday javob berishini uning tizim ko‘rsatmasi belgilaydi.

`backend/geminiClient.js` ikkala rejim uchun `GEMINI_MODEL` bilan ishlaydi. Oddiy javob uchun `generateContent`, oqimli javob uchun `streamGenerateContent` chaqiriladi. Server matn oqimini UTF-8 bo‘yicha yig‘adi va modelning javob qismlarini uzatadi. Barcha haqiqiy matnli savollar Gemini’ga yuboriladi. Saqlangan bir xil xabarni qayta yetkazishda avvalgi javob qaytariladi.

## HTTP va WebSocket

| So‘rov | Vazifa |
| --- | --- |
| `GET /api/health` | Server, model, kalitning mavjudligi va bilimlar bazasi holati. Brauzer seansini o‘rnatadi. |
| `GET /api/vp/catalog`, `POST /api/vp/session/start` | Klinik yo‘nalish, holat va boshlang‘ich bemor xabari. |
| `POST /api/vp/message`, `POST /api/assistant/message` | Yangi matnli xabar. `stream:true` yoki `Accept: text/event-stream` oqimni yoqadi. |
| `POST /api/vp/examine`, `/api/vp/evaluate`, `/api/vp/finish` | Simulyatsion tekshiruv, klinik qadamni baholash, yakuniy hisobot. |
| `GET /api/vp/history`, `GET /api/vp/history/{id}` | Shu brauzer seansiga tegishli klinik tarix. |
| `GET` yoki `POST /api/assistant/conversations` | Suhbatlar ro‘yxati yoki yangi suhbat. |
| `GET` yoki `DELETE /api/assistant/conversations/{id}` | Tanlangan suhbat tarixi yoki o‘chirish. |
| `POST /api/voice/transcribe`, `POST /api/voice/speak` | Qisqa yozuvni matnga aylantirish va matnni ovozga aylantirish. |
| `WS /api/live` | Gemini Live bilan ikki tomonlama ovozli muloqot. |
| `GET /api/monitoring/usage` | Jarayon bo‘yicha jamlangan chaqiruvlar, kvota va kechikish hisoblagichlari. |

SSE hodisalari `chunk`, `done` va `error` ko‘rinishida keladi. `done` vaqtida server saqlangan xabarlarni identifikatorlari bilan qaytaradi. Shaxsiy javoblarga `Cache-Control: no-store` qo‘yiladi. Har ikki rejimning tarix detail so‘rovlarida `?limit=24&before=48` kabi sahifalash ishlaydi. `before` ko‘rsatilgan indeksni sahifaga kiritmaydi. Javobda `startIndex` va `totalMessages` bor. Avvalgi API mijozlari parametrsiz ham ishlaydi.

## So‘rovlar va bekor qilish

- `public/requests.js` o‘zgartirish so‘rovlariga `Idempotency-Key` beradi. Server `X-Request-Id` qaytaradi. Bir suhbatda muvaffaqiyatli yakunlangan bir xil matnli so‘rov shu ID bilan qaytarilsa, server yozilgan natijani beradi. ID boshqa matn yoki tilga ishlatilsa, HTTP 409 qaytadi.
- Hozir bajarilayotgan dublikat 409 oladi. Bir xil matn boshqa ID bilan tugma ketma-ket bosilishi natijasida kelsa, qisqa muddatli foydalanuvchi va suhbatga bog‘langan HMAC izi takrorni ushlaydi. Bu jadval xabar matnini saqlamaydi. Turli savollar alohida so‘rov sifatida ishlanadi.
- `backend/rateLimiter.js` IP manzili, brauzer egasi va yo‘nalish bo‘yicha limitlarni yuritadi. Qisqa vaqt ichidagi oqim, faol suhbat va umumiy parallel ishlar uchun alohida nazorat bor. HTTP 429 javobidagi `Retry-After` kutish vaqtini bildiradi. Nusxa va limit jadvallari chegaralangan. Kunlik kvota hisoblagichi server jarayoni doirasida ishlaydi.
- Brauzerning `AbortController` signali so‘rovni yopadi. Server ulanishni kuzatib Gemini chaqiruvini bekor qiladi. Bajarilmagan xabar juftligi tarixga yozilmaydi. Server provayder vaqtini cheklaydi va oqim yozishda mijoz qabul qila oladigan tezlikni hisobga oladi.
- Bitta suhbatga kiruvchi matnli yoki ovozli ishlar tartib bilan yuradi. Talabaning oldingi savolini baholash keyingi bemor savoliga parallel ishlashi mumkin. Reviziya nazorati eskirgan bahoni yangi suhbat ustiga yozishdan saqlaydi. Mavjud tekshiruv hisoboti aynan shu bemor seansi, tekshiruv turi va til uchun qayta ishlatiladi.

## Ovoz va brauzer

`public/voice*.js` va `pcm-worklet.js` mikrofonni olish, tinglash, ijro, pauza, to‘xtatish va resurslarni bo‘shatishni boshqaradi. Brauzer imkoniyatiga qarab mahalliy nutq funksiyalari yoki server orqali audio ishlatiladi. Gemini Live ulanishida brauzer faqat MedQR WebSocket manziliga ulanadi. `backend/voice.js` brauzer cookie’si va Origin qiymatini tekshiradi, suhbatga egalikni tekshiradi va server nomidan Google bilan alohida TLS ulanishini ochadi. Davom ettirish identifikatori foydalanuvchi, suhbat va rejimga bog‘langan.

`backend/voiceMedia.js` yozuv turi va hajmini tekshiradi. Masalan, o‘qish so‘rovi 4 000 belgigacha matn qabul qiladi. `GEMINI_LIVE_MODEL`, `GEMINI_TTS_MODEL` va ixtiyoriy `GEMINI_STT_MODEL` server sozlamalaridir. Audio imkoniyatlari tanlangan modelning ruxsati, brauzer mikrofon ruxsati va qurilmadagi ovoz xizmatiga bog‘liq. Mikrofonga localhost yoki HTTPS orqali kiriladi.

Chatda matn xavfsiz DOM elementlari bilan chiqariladi. Murakkab formulalar uchun mahalliy KaTeX moduli kerakli paytda yuklanadi. Eski xabarlar sahifalab olinadi. Oqim paytidagi vaqtinchalik matn yakunda formatlanadi. Harakatni kamaytirish sozlamasi va ko‘rinmayotgan oynadagi animatsiyalar boshqaruvi `public/` ichidagi CSS hamda frontend modullarida.

## Ma’lumot va maxfiy konfiguratsiya

`backend/config.js` jarayon muhiti, loyiha `.env` va `.env.local` sozlamalarini o‘qiydi. `backend/migrateConfig.js` avvalgi MedQR konfiguratsiyasini tanilgan mahalliy manzillar va asl ZIP ichidan topa oladi. Migratsiya mavjud faylni ustidan yozmaydi. `.env.example` o‘zgaruvchi nomlarini hujjatlashtiradi. Kalit mavjudligi tekshirilganda faqat holat va model nomi ko‘rsatiladi. Kalit Google’ga backend chaqiruvi sarlavhasida beriladi.

Brauzer egasi tasodifiy `HttpOnly; SameSite=Strict` cookie orqali aniqlanadi. Diskdagi egasi identifikatori tokenning xeshidir. Eski versiyaning brauzerdagi talaba identifikatori o‘tgan tarixni biriktirish uchun ishlatilishi mumkin. Cookie o‘chirilsa, yangi brauzer seansi ochiladi. Server tashkilot akkauntlari yoki yagona kirish tizimini amalga oshirmaydi.

`backend/storage.js` suhbatlarni `data/records-v2/` ichidagi alohida fayllarga atomar yozadi. Eski `data/medqr_store.json` mavjud bo‘lsa, yozuvlari ko‘chiriladi. Suhbatlar xotirada doimiy to‘liq nusxada turmaydi. Supabase ulanadigan joylarda `002_private_local_mirror.sql` va serverga tegishli sozlamalar ixtiyoriy nusxalashni yoqadi. Lokal yozuv birlamchi hisoblanadi. Uzilgan nusxalash qayta urinish bilan tiklanadi.

Bitta ma’lumot papkasidan bitta Node jarayoni foydalanadi. Bir nechta mustaqil serverga ko‘chirilganda egalar, kvota, bir martalik so‘rovlar va reviziya nazorati uchun umumiy saqlash qatlami zarur. Tarqatiladigan manba ZIPiga shaxsiy suhbatlar, ishchi `.env` va `node_modules` qo‘shilmaydi. Mahalliy `vendor/ws` va KaTeX nusxalari litsenziyalari bilan birga keladi.

## Ovoz tili

O‘qib berishda tizim javobdagi o‘zbekcha (lotin yoki kirill), ruscha va inglizcha so‘zlarga qarab ovoz tilini tanlaydi. Til gaplar orasida almashsa, keyingi gap uchun tegishli ovoz tanlanadi. Qisqartma yoki noaniq matn uchun suhbat tilidan foydalaniladi. Gemini transkripsiyasi yozuvdagi suhbat tilini saqlaydi. Brauzerning zaxira SpeechRecognition xizmati tanlangan suhbat tilini qabul qiladi. Shu zaxira rejimida tan olinadigan tillar va talaffuz qurilmadagi nutq xizmatiga, mahalliy o‘qib berish esa o‘rnatilgan ovozlarga bog‘liq.

## Tekshirish

`tests/run-tests.mjs` mavjud ikki rejim, katalog, tillar, saqlash, tarix ajratilishi va interfeysni tekshiradi. `tests/request-management.test.mjs` bir martalik qayta yetkazish, parallel foydalanuvchi, bekor qilish, SSE paketlari va sahifalashni sinaydi. `tests/storage.test.mjs` va `tests/voice-relay.test.mjs` saqlash hamda ovoz uzatish yo‘llarini tekshiradi. Bu sinovlarda tanlangan provayder o‘rniga boshqariladigan test javobi ishlatilishi mumkin. Jonli Gemini va brauzer o‘lchovlari alohida `TEST_RESULTS.md` da qayd etilgan.
