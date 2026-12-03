# SCORING RULES — 100 Ballik Klinik Baholash Tizimi

## 1. Mezonlar Taqsimoti (Jami: 100 ball)

| № | Mezon | Maksimal ball | Asosiy ko‘rsatkichlar |
|---|-------|---------------|----------------------|
| 1 | **Tibbiy to‘g‘rilik** | **25 ball** | Savollar va klinik mulohazalarning ilmiy-tibbiy asoslanganligi, xavfli xulosa yoki noto‘g‘ri tavsiya yo‘qligi, differensial diagnostika yo‘nalishi to‘g‘riligi. |
| 2 | **Savolning o‘rinliligi** | **20 ball** | Savollarning aniq, maqsadli, keraksiz takrorlarsiz va kasallik manzarasiga mos bo‘lishi; ochiq va yopiq savollar balansi. |
| 3 | **Klinik fikrlash** | **25 ball** | Tizimli anamnez (asosiy shikoyat -> SOCRATES -> hamroh belgilar -> hayot/dori/allergiya/irsiy anamnez), xavfli belgilarni (red flags) tekshirish, mantiqiy ketma-ketlik. |
| 4 | **Muloqot madaniyati** | **15 ball** | Salomlashish, o‘zini tanishtirish, hurmat bilan murojaat, empatiya, bemorga tushunarli sodda o‘zbek tili. |
| 5 | **Muhim ma'lumotlarni aniqlash** | **15 ball** | Klinik holatdagi hal qiluvchi ma'lumotlar (og‘riq xarakteri, davomiyligi, tarqalishi, hamroh belgilar, oldingi kasalliklar, dorilar, allergiya, irsiy/hayot anamnezi) qanchalik to‘liq aniqlangani. |

## 2. Ballash Bosqichlari (Progressiv Baholash)
- **0–39 ball (Qoniqarsiz):** Muloqot juda qisqa, tizimsiz, jiddiy tibbiy xato yoki xavfli tavsiya mavjud.
- **40–59 ball (Boshlang‘ich):** Faqat asosiy shikoyat so‘ralgan, lekin ko‘plab muhim anamnez bo‘limlari o‘tkazib yuborilgan.
- **60–74 ball (Qoniqarli):** Asosiy shikoyat va kasallik tarixi qisman yig‘ilgan, lekin allergiya, dorilar, irsiy anamnez yoki xavfli belgilar to‘liq tekshirilmagan.
- **75–89 ball (Yaxshi):** Tizimli anamnez, hurmatli muloqot, aksariyat muhim ma'lumotlar aniqlangan, jiddiy xato yo‘q.
- **90–100 ball (A'lo):** To‘liq va izchil anamnez, barcha muhim klinik va xavfsizlik savollari berilgan, yuksak empatiya va aniq klinik fikrlash.

## 3. Qat'iy Cheklovlar
- Har bir mezon balli butun son (integer) bo‘lib, `0` dan o‘z maksimal chegarasigacha bo‘lishi shart.
- `umumiy_ball` har doim 5 ta mezon ballarining aniq yig‘indisiga teng bo‘lishi shart.
- Agar suhbatda shifokor atigi 1–2 ta xabar yozgan bo‘lsa, `muhim_malumotlarni_aniqlash` va `klinik_fikrlash` ballari proporsional ravishda past bo‘lishi lozim (masalan, 1 ta salomlashish savoli uchun jami ball 10–18 dan oshmasligi kerak).
