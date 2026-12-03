# Windows va Visual Studio Code

## Dasturlar va birinchi ishga tushirish

Windows uchun Node.js 22.12 yoki undan yangi LTS versiyasini rasmiy o‘rnatuvchidan o‘rnating. O‘rnatuvchida npm va PATH sozlamalarini yoqilgan holda qoldiring. Visual Studio Code terminali avvaldan ochiq bo‘lsa, yangi terminal oching.

[Rasmiy Node.js yuklamalari](https://nodejs.org/en/download) · [Visual Studio Code](https://code.visualstudio.com/download)

ZIP faylni ochib, **Extract All** ni tanlang. **File → Open Folder** orqali `package.json` turgan ichki **MedQR-AI-2.0** papkasini tanlang. **Terminal → New Terminal** da tekshiring.

```powershell
node -v
npm.cmd -v
dir package.json
npm.cmd install
npm.cmd start
```

CMD oynasida ham shu buyruqlar ishlaydi. PowerShell `npm.ps1` bajarilishini cheklasa, yuqoridagi `npm.cmd` yozuvi yetarli. Loyiha o‘z WebSocket bog‘liqligini mahalliy paket sifatida olib keladi. Bir xil paket versiyalari `package-lock.json` da ko‘rsatilgan.

Server yozgan manzilni brauzerda oching. Standart manzil [http://localhost:3000](http://localhost:3000). VS Code’ning **Run and Debug** oynasidan ham Node konfiguratsiyasini tanlash mumkin. `node server.js` va `npm.cmd run dev` muqobil ishga tushirish usullari. Bir vaqtda bittasini ishlating.

## Gemini va lokal konfiguratsiya

Backend mavjud `GEMINI_API_KEY` va `GEMINI_MODEL` ni o‘qiydi. Yangi ZIPni o‘zingizning kompyuteringizda ochganda `Downloads/MedQR-AI.zip` ichidagi asl `MedQR-AI/.env` avtomatik taniladi. Avval ishlatilgan raqamli arxiv nusxalari va chiqarilgan `MedQR-AI` papkasi ham qo‘llanadi. Mavjud loyiha konfiguratsiyasi yoki jarayon muhiti ustuvor. `GEMINI_LIVE_MODEL` va `GEMINI_TTS_MODEL` ovoz uchun alohida tanlanadi.

`/api/health` serverning va sozlamaning mavjudligini bildiradi. Masofadagi Gemini javobini tekshirish uchun `npm.cmd run verify:gemini` ni bajaring. U yangi assistent suhbatini va klinik seansni ochadi, har biriga savol yuboradi. Javob olgandan keyin oldingi mavzuga bog‘liq ikkinchi savolni yuboradi. `npm.cmd run verify:voice` qo‘shimcha ravishda Live ulanishi va ovoz-matn aylanishini sinaydi. Haqiqiy javoblar va xizmat kodlari terminalga chiqadi.

## Ovoz

Chrome yoki Edge’da localhost sahifasidan foydalaning. Mikrofon tugmasini bosganda shu saytga mikrofon ruxsatini bering. Diktovka tugagach, matnni ko‘rib tahrirlang va yuboring. Jonli rejim uchun ovoz to‘lqini belgisini tanlang. Jonli suhbat davomida mikrofonni vaqtincha o‘chirishingiz va sessiyani yakunlashingiz mumkin. Oldingi matnli javobni tinglash uchun uning pastidagi ijro tugmasidan foydalaning.

Ovoz uchun xizmatga ruxsat, brauzerning audio imkoniyatlari va tanlangan tizim ovozlari alohida ahamiyatga ega. Google modeli ovozni qaytara olmasa, mavjud brauzer TTS imkoniyati ishlatilishi mumkin. Tizimda mos ovoz bo‘lmasa, matn oynada o‘qish uchun qoladi.

## Tezkor tashxis

| Belgisi | Nima qilish kerak |
|---|---|
| `node` tanilmadi | Node o‘rnatuvchisida PATH sozlamasini tekshiring. VS Code’ni qayta oching. |
| `package.json` topilmadi | Terminalni arxivdan chiqarilgan loyiha papkasida oching. |
| O‘rnatish uzildi yoki fayl yetishmaydi | ZIPni to‘liq yangi papkaga chiqaring. Shu papkada `npm.cmd ci` ni bajaring. |
| `EADDRINUSE` | Oldingi server terminalida Ctrl+C bosing yoki quyidagi misoldagi kabi bo‘sh port tanlang. |
| `ENOTFOUND` yoki `EAI_AGAIN` | Server kompyuterida `Resolve-DnsName generativelanguage.googleapis.com` bilan DNS’ni tekshiring. Tarmoq administratori bilan HTTPS va WSS chiqishiga ruxsatni tekshiring. Keyin nazorat sinovini qayta ishga tushiring. |
| Google 401 yoki 403 | AI Studio’da mavjud kalitga tegishli loyiha, cheklovlar va model ruxsatini tekshiring. |
| Google 404 | Serverda sozlangan model identifikatori ushbu Google loyiha uchun ochiqligini tekshiring. |
| 429 | Biroz kutib qayta yuboring. Terminaldagi sinov kodi mahalliy limit va Google kvotasini farqlashga yordam beradi. |
| Mikrofon ochilmaydi | Sayt yonidagi ruxsatlar menyusini va Windows **Privacy & security → Microphone** sozlamasini tekshiring. |
| Bir brauzerda avvalgi tarix ochilmadi | Oldingi brauzer profilidan hamda o‘sha server ma’lumot papkasidan foydalaning. |

PowerShell’da boshqa port bilan ishga tushirish misoli.

```powershell
$env:PORT = '3010'
npm.cmd start
```

CMD uchun quyidagi buyruqlardan foydalaning.

```bat
set PORT=3010
npm.cmd start
```

Supabase ixtiyoriy. Lokal rejim avtomatik ishlaydi. Server uchun Supabase sozlamalari, migratsiyalar tartibi va zaxiralash yo‘riqnomasi [ma’lumotlar qo‘llanmasida](DATA_AND_CASES.md) berilgan.
