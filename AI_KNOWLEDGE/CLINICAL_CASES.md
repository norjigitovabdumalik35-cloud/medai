# CLINICAL CASES — Virtual Bemorlar va Klinik Holatlar Bazasi

> Eslatma: Server ishga tushganda ushbu fayldagi JSON bloklarni avtomatik o‘qiydi. Yangi klinik holat qo‘shish yoki mavjudini tahrirlash uchun quyidagi tuzilmani saqlang.

```json
[
  {
    "id": "case-cardio-01",
    "title": "Ko‘krak qafasidagi bosuvchi og‘riq",
    "specialty": "Kardiologiya",
    "difficulty": "O‘rta",
    "avatar": "/assets/patient/patient-male.svg",
    "patientName": "Rustam Karimov",
    "age": 54,
    "gender": "Erkak",
    "chiefComplaintBrief": "3 kundan beri ko‘krakning chap tomonida bosuvchi og‘riq va yurganida nafas qisilishi",
    "vitalsSummary": "Qon bosimi: 155/95 mm sim. ust. | Puls: 94/min | Harorat: 36.6°C | SpO2: 96%",
    "trueDiagnosis": "O‘tkir koronar sindrom (Nostabil stenokardiya / Miokard infarkti xavfi)",
    "profile": {
      "yoshi": "54 yosh",
      "jinsi": "Erkak",
      "asosiy_shikoyati": "Ko‘krakning chap tomonida kuchli bosuvchi og‘riq",
      "kasallik_tarixi": "3 kundan beri davom etmoqda. Avvaliga faqat tez yurganda va zinadan ko‘tarilganda yengil bezovta qilgan, bugun ertalabdan esa tinch holatda ham 15–20 daqiqa davom etadigan kuchli og‘riq paydo bo‘lgan.",
      "simptomlar": "Ko‘krak chap tomonida siquvchi-bosuvchi og‘riq, tez charchash, yurganida havo yetishmasligi",
      "boshlanish_vaqti": "3 kun oldin kechqurun boshlangan, bugun ertalab soat 7:00 da keskin kuchaygan",
      "ogriq_xususiyatlari": "Bosuvchi va siquvchi xarakterda, go‘yo ko‘krak ustiga og‘ir tosh qo‘yilgandek. Ba'zan chap qo‘lga va chap yelka sohasiga tarqaladi. 1 dan 10 gacha shkalada taxminan 7 ball. Jismoniy harakatda kuchayadi, dam olganda biroz pasayadi.",
      "hamroh_belgilar": "Sovuq ter bosishi, biroz hansirash va ichki xavotir, yurak tez urishi. Harorat ko‘tarilmagan, yo‘tal yo‘q.",
      "oldingi_kasalliklar": "6 yildan beri arterial gipertenziya (qon bosimi tez-tez 150–160 gacha ko‘tariladi). 2 yil oldin qonda xolesterin yuqori chiqqan.",
      "qabul_qilayotgan_dorilar": "Enalapril 10 mg ichishi kerak edi, lekin oxirgi 2 oyda tartibsiz ichgan, ba'zan unutib qo‘ygan. Bugun og‘riq uchun oddiy og‘riq qoldiruvchi (analgin) ichgan, foyda qilmagan.",
      "allergiyalar": "Dori va oziq-ovqatga ma'lum allergiyasi yo‘q.",
      "irsiy_anamnez": "Otasi 60 yoshida miokard infarktidan vafot etgan. Onasida 2-tur qandli diabet bor.",
      "hayot_anamnezi": "20 yildan beri kuniga taxminan 1 quti sigaret chekadi. Haydovchi bo‘lib ishlaydi, kam harakatli turmush tarzi, yog‘li va sho‘r ovqatlarni yoqtiradi. Alkogol kamdan-kam ichadi."
    },
    "criticalCheckpoints": [
      "Og‘riqning aniq joylashuvi va xarakteri (bosuvchi/siquvchi)",
      "Og‘riqning boshlanish vaqti va dinamikasi (3 kun, bugun tinch holatda kuchaygani)",
      "Og‘riqning chap qo‘l/yelkaga tarqalishi (irradiatsiya)",
      "Og‘riq intensivligi (7/10) va harakat/dam olishga bog‘liqligi",
      "Hamroh xavfli belgilar (sovuq ter, hansirash)",
      "Oldingi kasalliklar (arterial gipertenziya, yuqori xolesterin)",
      "Qabul qilayotgan dorilar va rejimga rioya qilmaslik",
      "Allergologik anamnez",
      "Irsiy anamnez (otasida infarkt)",
      "Hayot anamnezi (20 yillik chekish)"
    ],
    "redFlags": [
      "Tinch holatda 15-20 daqiqa davom etuvchi bosuvchi ko‘krak og‘rig‘i",
      "Chap qo‘lga irradiatsiya va sovuq ter",
      "Shoshilinch EKG va kardiologik yordam ko‘rsatmasdan uyga jo‘natish xavfli"
    ]
  },
  {
    "id": "case-surg-02",
    "title": "Qorinning o‘ng pastki qismidagi og‘riq",
    "specialty": "Jarrohlik",
    "difficulty": "O‘rta",
    "avatar": "/assets/patient/patient-male.svg",
    "patientName": "Javohir Tursunov",
    "age": 24,
    "gender": "Erkak",
    "chiefComplaintBrief": "Kechadan beri qorinda og‘riq, ko‘ngil aynishi va ishtaha yo‘qolishi",
    "vitalsSummary": "Qon bosimi: 118/75 mm sim. ust. | Puls: 98/min | Harorat: 37.8°C | SpO2: 99%",
    "trueDiagnosis": "O‘tkir appenditsit",
    "profile": {
      "yoshi": "24 yosh",
      "jinsi": "Erkak",
      "asosiy_shikoyati": "Qorinning o‘ng pastki qismida kuchayib borayotgan og‘riq",
      "kasallik_tarixi": "Kecha kechqurun (taxminan 18 soat oldin) kindik atrofida noaniq simillovchi og‘riq boshlangan. Bugun ertalabga kelib og‘riq qorinning o‘ng pastki qismiga ko‘chgan va ancha kuchaygan.",
      "simptomlar": "O‘ng yonbosh sohasida doimiy og‘riq, ishtaha yo‘qligi, ko‘ngil aynishi",
      "boshlanish_vaqti": "Kecha kechqurun soat 19:00 lar atrofida boshlangan",
      "ogriq_xususiyatlari": "Doimiy, sanchuvchi-simillovchi og‘riq, 10 ballik shkalada 6–7 ball. Yurganda, yo‘talganda yoki keskin harakat qilganda kuchayadi. O‘ng yonboshlab oyoqlarini bukib yotsa biroz yengilroq bo‘ladi. Boshqa joyga tarqalmaydi.",
      "hamroh_belgilar": "Ertalab 1 marta qayt qilgan (ovqat qoldiqlari bilan), tana harorati 37.8°C, og‘iz qurishi. Ich ketishi yoki siyishda achishish yo‘q.",
      "oldingi_kasalliklar": "Surunkali kasalliklari yo‘q, oldin jarrohlik amaliyoti o‘tkazmagan.",
      "qabul_qilayotgan_dorilar": "Hech qanday doimiy dori ichmaydi. Kecha kechasi og‘riq uchun bir stakan iliq choy ichgan, og‘riq qoldiruvchi ichmagan.",
      "allergiyalar": "Penitsillin guruhi antibiotiklariga teri toshmasi chiqqan (bolaligida).",
      "irsiy_anamnez": "Ota-onasi sog‘lom, irsiy kasalliklar yo‘q.",
      "hayot_anamnezi": "Talaba, chekmaydi, alkogol ichmaydi. Oxirgi kunlarda buzilgan ovqat yemagan."
    },
    "criticalCheckpoints": [
      "Og‘riqning kindik atrofidan o‘ng yonboshga ko‘chishi (Koxer belgisi)",
      "Og‘riq davomiyligi (18 soat) va harakat/yo‘talda kuchayishi",
      "Ko‘ngil aynishi, 1 marta qayt qilish va ishtaha yo‘qolishi",
      "Subfebril harorat (37.8°C)",
      "Siyish va ich kelishi haqida so‘rash (differensial diagnostika)",
      "Penitsillinga allergiya borligini aniqlash",
      "Og‘riq qoldiruvchi yoki issiq grelka ishlatmaslik haqida ogohlantirish"
    ],
    "redFlags": [
      "O‘tkir qorin belgisi — jarroh ko‘rigi shart",
      "Issiq grelka qo‘yish yoki og‘riq qoldiruvchi berish perforatsiya xavfini oshiradi",
      "Penitsillin allergiyasini aniqlamaslik xavfli"
    ]
  },
  {
    "id": "case-pulmo-03",
    "title": "Yuqori isitma va balg‘amli yo‘tal",
    "specialty": "Pulmonologiya",
    "difficulty": "Oson",
    "avatar": "/assets/patient/patient-female.svg",
    "patientName": "Dilnoza Akhmedova",
    "age": 38,
    "gender": "Ayol",
    "chiefComplaintBrief": "4 kundan beri yuqori isitma, yo‘tal va nafas olganda ko‘krak o‘ng tomonida og‘riq",
    "vitalsSummary": "Qon bosimi: 112/70 mm sim. ust. | Puls: 102/min | Harorat: 38.7°C | SpO2: 94%",
    "trueDiagnosis": "Kasalxonadan tashqari o‘ng tomonlama pnevmoniya",
    "profile": {
      "yoshi": "38 yosh",
      "jinsi": "Ayol",
      "asosiy_shikoyati": "Yuqori isitma, balg‘amli yo‘tal va ko‘krakning o‘ng tomonida sanchuvchi og‘riq",
      "kasallik_tarixi": "4 kun oldin qattiq sovqotib qolgach, et uvishishi va 38.5–39°C gacha isitma ko‘tarilgan. 2 kundan beri yo‘tal kuchayib, sarg‘ish-zangsimon balg‘am ajrala boshlagan.",
      "simptomlar": "Balg‘amli yo‘tal, yuqori isitma, kuchli holsizlik, nafas qisilishi",
      "boshlanish_vaqti": "4 kun oldin to‘satdan et uvishishi bilan boshlangan",
      "ogriq_xususiyatlari": "Ko‘krakning o‘ng pastki qismida sanchuvchi og‘riq, chuqur nafas olganda va yo‘talganda kuchayadi (6/10). O‘ng tomonga yonboshlab yotsa biroz kamayadi.",
      "hamroh_belgilar": "Tunda kuchli terlash, ishtaha pasayishi, bosh og‘rig‘i, tez nafas olish. Qon tupurish yo‘q.",
      "oldingi_kasalliklar": "Surunkali kasalliklari yo‘q. Sil bilan kasallanmagan va bemorlar bilan aloqada bo‘lmagan.",
      "qabul_qilayotgan_dorilar": "Uyda paratsetamol ichgan, harorat 3–4 soatga pasayib, yana ko‘tarilgan. Antibiotik ichmagan.",
      "allergiyalar": "Dori va oziq-ovqatga allergiyasi yo‘q.",
      "irsiy_anamnez": "Onasida qon bosimi bor, o‘pka kasalliklari yo‘q.",
      "hayot_anamnezi": "Maktab o‘qituvchisi, chekmaydi, zararli odatlari yo‘q."
    },
    "criticalCheckpoints": [
      "Isitma darajasi (38.7°C) va et uvishishi bilan boshlanishi",
      "Yo‘tal xarakteri va balg‘am rangi (sarg‘ish-zangsimon)",
      "Chuqur nafas olish va yo‘talda kuchayuvchi o‘ng ko‘krak og‘rig‘i",
      "Nafas qisilishi va SpO2 pasayishi",
      "Uyda qabul qilgan dorilar (paratsetamol, antibiotik ichmagan)",
      "Allergiya va silga oid epidemiologik anamnez"
    ],
    "redFlags": [
      "SpO2 94% va taxikardiya — ko‘krak rentgenografiyasi va shifokor nazorati zarur",
      "Antibiotikni tekshiruvsiz va allergiyani so‘ramay tayinlash xato"
    ]
  },
  {
    "id": "case-gastro-04",
    "title": "Och qoringa kuchayuvchi me'da og‘rig‘i",
    "specialty": "Gastroenterologiya",
    "difficulty": "O‘rta",
    "avatar": "/assets/patient/patient-male.svg",
    "patientName": "Sherzod Alimov",
    "age": 42,
    "gender": "Erkak",
    "chiefComplaintBrief": "2 haftadan beri qorin yuqori qismida achishuvchi og‘riq va zarda qaynashi",
    "vitalsSummary": "Qon bosimi: 125/80 mm sim. ust. | Puls: 78/min | Harorat: 36.7°C | SpO2: 98%",
    "trueDiagnosis": "O‘n ikki barmoq ichak yara kasalligi (NSAID qo‘zg‘atgan)",
    "profile": {
      "yoshi": "42 yosh",
      "jinsi": "Erkak",
      "asosiy_shikoyati": "To‘sh osti (epigastral) sohada achishuvchi va kemiruvchi og‘riq",
      "kasallik_tarixi": "2 haftadan beri och qoringa va kechasi soat 2–3 larda uyg‘otib yuboradigan og‘riq bezovta qiladi. Ovqat yegach yoki sut ichgach og‘riq 20–30 daqiqada tinchiydi, keyin 2–3 soat o‘tib yana boshlanadi.",
      "simptomlar": "Epigastral og‘riq, kuchli zarda qaynashi, nordon kekirish",
      "boshlanish_vaqti": "2 hafta oldin asta-sekin boshlangan",
      "ogriq_xususiyatlari": "Achishuvchi va kemiruvchi xarakterda, 5–6/10. Och qoringa va tunda kuchayadi, ovqatdan keyin yengillashadi. Orqaga tarqalmaydi.",
      "hamroh_belgilar": "Zarda qaynashi, nordon kekirish, ba'zan ko‘ngil aynishi. Qora axlat (melena) yo‘q, qon qusmagan, vazn yo‘qotmagan.",
      "oldingi_kasalliklar": "1 oy oldin tizza bo‘g‘imi og‘riganligi sababli 3 hafta davomida har kuni diklofenak (NSAID) ichgan.",
      "qabul_qilayotgan_dorilar": "Oxirgi 3 kunda zarda uchun uyda choy sodasi ichib turgan, vaqtincha yordam bergan.",
      "allergiyalar": "Allergiyasi yo‘q.",
      "irsiy_anamnez": "Akasida ham oshqozon yarasi bo‘lgan.",
      "hayot_anamnezi": "Ofisda ishlaydi, ko‘pincha tushlikni o‘tkazib yuboradi, achchiq ovqat va qahvani ko‘p ichadi. Kuniga 5–6 dona sigaret chekadi."
    },
    "criticalCheckpoints": [
      "Og‘riqning ovqatlanishga bog‘liqligi (och qoringa va tungi og‘riq, ovqatdan keyin yengillashishi)",
      "Zarda qaynashi va nordon kekirish",
      "NSAID (diklofenak) qabul qilish tarixi",
      "Qon ketish belgilarini inkor etish (qora axlat, qon qusish, vazn yo‘qotish)",
      "Ovqatlanish tartibi, chekish va irsiy anamnez",
      "Choy sodasi ichishning zararini tushuntirish"
    ],
    "redFlags": [
      "NSAID qabulini davom ettirish qon ketish va perforatsiya xavfini oshiradi",
      "Qora axlat (melena) va qon qusishni so‘ramaslik muhim klinik bo‘shliq"
    ]
  },
  {
    "id": "case-neuro-05",
    "title": "Bir tomonlama kuchli bosh og‘rig‘i",
    "specialty": "Nevrologiya",
    "difficulty": "O‘rta",
    "avatar": "/assets/patient/patient-female.svg",
    "patientName": "Malika Qodirova",
    "age": 29,
    "gender": "Ayol",
    "chiefComplaintBrief": "Ertalabdan beri boshning o‘ng yarmida kuchli lo‘qillab og‘rish va yorug‘likdan qo‘rqish",
    "vitalsSummary": "Qon bosimi: 115/72 mm sim. ust. | Puls: 82/min | Harorat: 36.6°C | SpO2: 99%",
    "trueDiagnosis": "Aura bilan kechuvchi migren",
    "profile": {
      "yoshi": "29 yosh",
      "jinsi": "Ayol",
      "asosiy_shikoyati": "Boshning o‘ng yarmida kuchli pulsatsiyalanuvchi og‘riq",
      "kasallik_tarixi": "Bugun ertalab soat 8:00 da bosh og‘rig‘i boshlanishidan 20 daqiqa oldin ko‘z oldida yaltiroq zigzag chiziqlar paydo bo‘lgan. So‘ng boshning o‘ng chakka va peshona sohasida kuchli lo‘qillovchi og‘riq boshlangan. Oxirgi 1 yilda oyiga 2–3 marta shunday xurujlar bo‘lib turadi.",
      "simptomlar": "Bir tomonlama bosh og‘rig‘i, ko‘z oldida chaqnashlar, ko‘ngil aynishi, yorug‘lik va shovqinga chidamsizlik",
      "boshlanish_vaqti": "Bugun ertalab soat 8:00 dan beri (taxminan 5 soat)",
      "ogriq_xususiyatlari": "Lo‘qillab (pulsatsiyalanib) og‘riydi, 8/10. Yorqin yorug‘lik, baland ovoz va boshni egish og‘riqni kuchaytiradi. Qorong‘u, sokin xonada yotish yengillashtiradi.",
      "hamroh_belgilar": "Ko‘ngil aynishi (qayt qilmagan), yorug‘lik va shovqindan bezovtalik. Isitma yo‘q, bo‘yin qotishi yo‘q, qo‘l-oyoqda holsizlik yoki nutq buzilishi yo‘q.",
      "oldingi_kasalliklar": "Bosh jarohati bo‘lmagan, qon bosimi odatda me'yorda.",
      "qabul_qilayotgan_dorilar": "Og‘riq boshlanganda ibuprofen 400 mg ichgan, deyarli ta'sir qilmagan.",
      "allergiyalar": "Allergiyasi yo‘q.",
      "irsiy_anamnez": "Onasida ham yoshligidan shunday kuchli bosh og‘riqlari bo‘lgan.",
      "hayot_anamnezi": "Dizayner bo‘lib ishlaydi, kompyuter oldida ko‘p o‘tiradi. Oxirgi hafta uyqusi kamaygan va stress ko‘p bo‘lgan. Chekmaydi."
    },
    "criticalCheckpoints": [
      "Bosh og‘rig‘ining bir tomonlama va pulsatsiyalanuvchi xarakteri",
      "Vizual aura (og‘riqdan 20 daqiqa oldin zigzag chiziqlar)",
      "Fotofobiya, fonofobiya va ko‘ngil aynishi",
      "Xavfli nevrologik belgilarni inkor etish (isitma, ensa qotishi, falajlik, nutq buzilishi, to‘satdan chaqmoqdek og‘riq)",
      "Xurujlar davriyligi va qo‘zg‘atuvchi omillar (uyqusizlik, stress)",
      "Irsiy anamnez (onasida migren)"
    ],
    "redFlags": [
      "Meningit yoki insult belgilarini tekshirmasdan xulosa chiqarish xato"
    ]
  },
  {
    "id": "case-pedia-06",
    "title": "Bolada xirillashli yo‘tal va nafas qiyinlashuvi",
    "specialty": "Pediatriya",
    "difficulty": "Qiyin",
    "avatar": "/assets/patient/patient-child.svg",
    "patientName": "Amirbek (5 yosh, onasi Nilufar opa)",
    "age": 5,
    "gender": "O‘g‘il bola (onasi javob beradi)",
    "chiefComplaintBrief": "3 kundan beri quruq xurujli yo‘tal va nafas chiqarishda hushtaksimon xirillash",
    "vitalsSummary": "Nafas soni: 32/min | Puls: 118/min | Harorat: 37.5°C | SpO2: 95%",
    "trueDiagnosis": "O‘tkir obstruktiv bronxit",
    "profile": {
      "yoshi": "5 yoshli o‘g‘il bola (suhbatda onasi Nilufar opa javob beradi)",
      "jinsi": "O‘g‘il bola",
      "asosiy_shikoyati": "Quruq xurujli yo‘tal va nafas chiqarayotganda ko‘kragidan hushtaksimon xirillash eshitilishi",
      "kasallik_tarixi": "3 kun oldin burun oqishi va yengil aksirish bilan boshlangan. Kecha kechqurundan boshlab yo‘tal kuchaygan va tunda nafas chiqarishi biroz qiyinlashib, uzoqdan ham xirillash ovozi eshitila boshlagan.",
      "simptomlar": "Xurujli yo‘tal, ekspirator xirillash (hushtaksimon), burun bitishi, biroz bezovtalik",
      "boshlanish_vaqti": "3 kun oldin O‘RVI belgilari bilan boshlangan, kecha tunda xirillash qo‘shilgan",
      "ogriq_xususiyatlari": "Bola ko‘krak og‘rig‘idan shikoyat qilmayapti, lekin yo‘talganda charchab qolmoqda. Tunda va yugurganda yo‘tal kuchayadi.",
      "hamroh_belgilar": "Harorati 37.5°C. Suyuqlikni yaxshi ichyapti, lablari ko‘karmagan, hushyor va o‘ynab turibdi, lekin tez charchaydi.",
      "oldingi_kasalliklar": "1 yil oldin ham shamollaganda xuddi shunday xirillashli bronxit bo‘lgan. Chaqaloqligida yuzida diatez (atopik dermatit) bo‘lgan.",
      "qabul_qilayotgan_dorilar": "Uyda faqat iliq choy va burunga fiziologik eritma tomizilgan. Ingalyatsiya yoki dori berilmagan.",
      "allergiyalar": "Sitrus mevalar va uy changiga yengil allergik toshma bo‘lgan.",
      "irsiy_anamnez": "Bolasining amakisida bronxial astma bor.",
      "hayot_anamnezi": "Bog‘chaga boradi, oxirgi hafta guruhida bir nechta bola shamollagan. Emlashlari kalendar bo‘yicha to‘liq olingan."
    },
    "criticalCheckpoints": [
      "O‘RVI belgilari bilan boshlanib, keyin xirillash qo‘shilishi",
      "Xirillashning nafas chiqarishda (ekspirator) va tunda kuchayishi",
      "Shoshilinch pediatrik xavf belgilarini tekshirish (suyuqlik ichishi, sianoz/ko‘karish, nafas soni)",
      "Oldin shunday holat bo‘lganmi va atopik fon (diatez, allergiya)",
      "Irsiy anamnez (amakisida astma)",
      "Emlash va bog‘chadagi epidemiologik anamnez"
    ],
    "redFlags": [
      "Bolada sianoz, suyuqlik icha olmaslik yoki og‘ir nafas yetishmovchiligini tekshirmaslik",
      "5 yoshli bolaga ruxsatsiz kattalar dorisi yoki asossiz yo‘tal bostiruvchi berish xavfli"
    ]
  }
]
```
