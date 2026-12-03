# MedQR AI 2.0

Med-Akson jamoasining tibbiy ta’lim platformasi. **Virtual bemor** orqali talaba anamnez yig‘adi, tekshiruv tanlaydi, tashxis va klinik fikrlashini baholatadi. **AI yordamchi** tibbiy savollarni alohida suhbatda tushuntiradi. Ikkala rejim o‘zbek, rus va ingliz tillarida ishlashga mo‘ljallangan.

## Windows’da ishga tushirish

1. Arxivni to‘liq chiqaring. Visual Studio Code ichida **File → Open Folder** orqali `server.js` va `package.json` turgan **MedQR-AI-2.0** papkasini oching.
2. **Terminal → New Terminal** ni tanlang. Node.js 22.12 yoki yangiroq versiyasini tekshiring.
3. Quyidagi buyruqlarni PowerShell yoki CMD oynasida bajaring.

```powershell
node -v
npm.cmd -v
npm.cmd install
npm.cmd start
```

Brauzerda [http://localhost:3000](http://localhost:3000) ni oching. Dastur bir port orqali sayt va backendni ishga tushiradi. Server ishlayotgan terminalni ochiq qoldiring. To‘xtatish uchun **Ctrl+C** bosing.

| Maqsad | Buyruq |
|---|---|
| Oddiy ishga tushirish | `npm.cmd start` yoki `node server.js` |
| Kod tahririda avtomatik qayta yuklash | `npm.cmd run dev` |
| Mahalliy regressiya sinovlari | `npm.cmd test` |
| Ikkala rejimdan Gemini’ga haqiqiy nazorat savollari | `npm.cmd run verify:gemini` |
| Jonli ulanish hamda uch tilda ovoz yaratish va matnga qaytarish | `npm.cmd run verify:voice` |

Oxirgi ikki buyruq Google API kvotasini sarflaydi. Ular alohida vaqtinchalik suhbat bilan ishlaydi. `verify:voice` avval matnli sinovni ham bajaradi. Server orqali Google xizmatiga bog‘lanish uchun internet kerak.

## Kalitning avtomatik ko‘chirilishi

Sizning avvalgi **MedQR-AI.zip** loyihangiz ichida haqiqiy `MedQR-AI/.env` topildi. Ishchi lokal loyihaga shu konfiguratsiya aynan ko‘chirildi, matn modeli **gemini-3.5-flash-lite**. Tarqatiladigan ZIP maxfiy sozlamalardan xoli.

Yangi nusxa ishga tushganda backend avval o‘z `.env`, `.env.local` fayllari va server muhitini o‘qiydi. Kalit yetishmasa, foydalanuvchining `Downloads` papkasi va loyiha yonidagi avvalgi MedQR papkalari yoki arxivlaridan haqiqiy konfiguratsiyani avtomatik topadi. Aniqlangan fayl yangi loyiha ichida maxfiy `.env` sifatida saqlanadi. Oldingi fayl saqlanadi. `.env.example` faqat o‘zgaruvchilarni tavsiflaydi.

Boshqa kompyuterga o‘tayotganda eski **shaxsiy** `MedQR-AI.zip` faylini o‘sha foydalanuvchining `Downloads` papkasiga ko‘chirish yetarli. Mavjud xususiy konfiguratsiya boshqa joyda bo‘lsa, administrator `MEDQR_ENV_FILE` orqali uning joylashuvini ko‘rsatishi mumkin. Eski arxivning o‘zida kalit borligi sabab uni shaxsiy saqlang.

## Suhbat va ovoz

- **AI yordamchi** oynasida matn yozing yoki mikrofon orqali diktovka qiling. Diktovka natijasini tahrirlab, yuborishni o‘zingiz tasdiqlaysiz. Javob bo‘laklab keladi. Javob tugmasidan ijroni boshlash, pauza qilish va to‘xtatish mumkin.
- **Virtual bemor** oynasida tasodifiy holatni yoki yo‘nalish va kasallikni tanlang. Bemorning birinchi shikoyatidan so‘ng savol bering. Ko‘rik va tekshiruvlar o‘quv simulyatsiyasi sifatida saqlanadi. Yakunda tashxisingizni kiritib, klinik bahoni oching.
- **Jonli ovozli suhbat** tugmasi mikrofon ruxsatini so‘raydi. Mikrofon ovozini o‘chirish, gap bilan javobni bo‘lish va seansni tugatish mumkin. Yakunlangan ovozli replikalar ayni suhbat tarixida saqlanadi. Sahifa fon rejimiga o‘tganda mikrofon va ijro resurslari bo‘shatiladi.
- Matnli suhbat, diktovka, ovozli o‘qish va Live alohida imkoniyatlar. Google hisobining modellarga ruxsati, brauzer va qurilmadagi ovozlar natijaga ta’sir qiladi. O‘zbekcha talaffuz sifati haqiqiy qurilmada tinglab tekshirilishi kerak.
- Bu dastur klinik **ta’lim va simulyatsiya** uchun. O‘quv holatlarida shaxsiy bemor ma’lumotlari o‘rniga to‘qima ma’lumotlardan foydalaning.

## Qo‘llanmalar

- [O‘rnatish va nosozliklarni aniqlash](docs/INSTALL_GUIDE.md)
- [Sinov natijalari va tekshirilmagan sharoitlar](docs/TEST_RESULTS.md)
- [Brauzer va unumdorlik o‘lchovlari](docs/BROWSER_PERFORMANCE.md)
- [Tarix, zaxiralash, Supabase va klinik katalog](docs/DATA_AND_CASES.md)
- [Texnik arxitektura](docs/TECHNICAL_ARCHITECTURE.md)
