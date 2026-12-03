# Brauzer va unumdorlik sinovi

2026-yil 3-dekabrda Windows, Chrome 158.0.8127.89 va Node.js 26.13.1 bilan 11 ta integratsion ssenariy bajarildi. Hammasi o‘tdi.

## Sinov sharoiti

Brauzer loyihadagi HTML, JavaScript va CSS fayllarini yukladi. So‘rovlarni Node serverining haqiqiy marshrutlari qabul qildi. Windows sinov muhitida mahalliy TCP ulanishiga ruxsat cheklangani uchun brauzer va server orasida DevTools hamda Windows named pipe orqali HTTP baytlari, oqim bo‘laklari va bekor qilish signali uzatildi. API kaliti ishlatilmagan. Gemini o‘rnida deterministik test provayderi javob berdi. Ilova vaqtinchalik ma’lumot katalogiga yozdi. Masofaviy ma’lumot sinxronizatsiyasi o‘chirildi.

100 xabarli ssenariyni bir necha soniyada takrorlash uchun faqat test serveridagi chastota limitlari oshirildi. Standart limitlar loyiha backend regressiya testlarida tekshiriladi. Bu yerda qayd etilgan javob vaqtlari mahalliy oqim, server va sinov transportining umumiy vaqtini ko‘rsatadi. Haqiqiy Gemini javob vaqti, apparat mikrofoni va akustik kechikish alohida o‘lchovni talab qiladi.

## O‘lchovlar

| Ko‘rsatkich | Kuzatilgan qiymat |
| --- | --- |
| 100 turli savol, foydalanuvchi formasi orqali | 6 996 ms, 100 HTTP so‘rovi, 100 provayder chaqirig‘i |
| Har o‘ninchi xabardagi eng katta chat ro‘yxati | 33 ta bevosita DOM elementi, sahifalash boshqaruvi bilan |
| So‘rov boshlanishidan HTTP sarlavhalarigacha | p50 3,57 ms, p95 5,76 ms |
| Mahalliy oqimli javobning tugashi | p95 53,24 ms |
| Node serveri va sinov jarayoni birgalikdagi CPU vaqti | 1 250 ms |
| Jarayonning resident xotirasi (RSS) | 63 864 832 → 68 571 136 bayt |
| Chrome JavaScript heap, majburiy GC dan keyin | 883 800 → 1 037 880 bayt |
| Chrome qayd etgan DOM tugunlari | 1 255 → 1 663 |
| 5 mustaqil foydalanuvchi | Test provayderida bir vaqtda 5 faol so‘rov |
| Mobil ekran, 390 × 844 CSS piksel | Sahifa kengligi 390 px, ovoz, mikrofon va yuborish tugmalari 44 × 44 px |
| Faol mobil oynada 31 ta kadr oralig‘i | p50 16,7 ms, p95 16,8 ms |
| Chrome sintetik mikrofonini ochish | 10 sikl, p50 12,4 ms, p95 330,1 ms. Har bir trek yakunda `ended` |
| Brauzer JavaScript/konsol xatolari | 0 |

Kadr o‘lchovi faol headless Chrome oynasida olingan. Xotira qiymatlari bitta 100 xabarli yugurish boshidagi va oxiridagi ikki nuqtani ko‘rsatadi.

## Funksional tekshiruvlar

- 75 paragrafli javobda jadval, kod bloki va formula render qilindi.
- Bir xabar besh marta tez yuborilganda bitta HTTP so‘rov va bitta generatsiya bajarildi. Turli savollar ketma-ket yuborildi.
- To‘xtatish tugmasi backend orqali provayder signalini bekor qildi. Keyingi mustaqil savol javob oldi.
- Ikkita suhbat orasida almashish, eski xabarlar sahifasini ochish va ikkinchi suhbat matnini birinchi suhbatdan ajratish tekshirildi.
- Virtual bemorda tasodifiy holat ochildi, bemor savolga javob berdi, shifokor harakati baholandi, ko‘rik natijasi ko‘rsatildi va yakuniy hisobot ochildi.
- Bir foydalanuvchi boshqa foydalanuvchining suhbatini o‘qishga uringanda server so‘rovni rad etdi.
- Oqim davomida mobil indikator harakatlandi. Kamaytirilgan harakat sozlamasi yoqilganda indikator animatsiyasi to‘xtadi.
- Mikrofonni o‘n marta ochish va yopish haqiqiy Chrome media API hamda sintetik qurilmada bajarildi. Ovozli sessiya, uzoq suhbat va WebSocket qayta ulanishi uchun asosiy test hisobotiga qarang.

## Takrorlash

Loyiha ildizidan quyidagi buyruqni bajaring. Chrome yoki Edge boshqa katalogda o‘rnatilgan bo‘lsa, `CHROME_PATH` shu brauzer dasturini ko‘rsatishi mumkin.

```sh
node tests/browser/integration.mjs . qa-results
```

Sinov uchun bo‘sh brauzer profili va vaqtinchalik ma’lumot ombori ishlatiladi. Natija va mobil skrinshot `qa-results/` katalogiga yoziladi. Ushbu yugurishning mashina o‘qiydigan natijasi `docs/browser-metrics.json` faylida.
