// A small scorer for MedQR's three supported languages. Shared Latin medical
// terms and abbreviations carry no vote. Ambiguous text keeps its context.
const words = entries => new Set(entries.split(' '));
const vocabulary = {
  en: words('a an the this these that those it is are was were be have has can do does not to for from and or with in of your you he she his her they my i me please thank thanks yes no how what when where why should would may patient patients pain painful breathing breath blood pressure chest shortness fever symptoms take seek help doctor check test normal severe high'),
  ru: words('я вы мы мне мой у меня это этот эта эти ваш ваша вас как что когда почему если или но не нет да для при по у на из от с без врач врача боль боли болит пациент пациента давление дыхание дышать кровь температура симптомы нужно можно необходимо обратитесь здравствуйте спасибо хорошо'),
  uz: words("men siz u biz sizda menda mening uning bu shu va yoki ham bir uchun bilan ammo lekin agar qanday qachon qayerda nega nima kerak mumkin shifokor shifokorga bemor bemorda bemorning bemorlar qon bosimi bosimini yurak nafas og'riq og'riyapti og'riyapman ko'krak isitma alomatlar tekshiring bor yo'q ha salom rahmat yaxshi menga менга мен сиз биз сизда менда менинг унинг бу шу ва ёки ҳам бир учун билан аммо лекин агар қандай қачон қаерда нега нима керак мумкин шифокор шифокорга бемор беморда беморнинг беморлар қон босими босимини юрак нафас оғриқ оғрияпти кўкрак иситма аломатлар текширинг бор йўқ ҳа салом раҳмат яхши")
};

export function speechLanguage(text, fallback = 'uz') {
  const defaultLang = String(fallback).toLowerCase().split(/[-_]/)[0];
  const base = Object.hasOwn(vocabulary, defaultLang) ? defaultLang : 'uz';
  const normalized = String(text || '').slice(0, 10000).toLowerCase()
    .replace(/[\u2018\u2019\u201b\u02bb\u02bc`]/g, "'");
  const tokens = normalized.match(/\p{L}+(?:'\p{L}+)*/gu) || [];
  const score = { uz: 0, ru: 0, en: 0 };
  for (const word of tokens) {
    for (const lang of ['uz', 'ru', 'en']) {
      if (vocabulary[lang].has(word)) score[lang] += word.length < 3 ? 1 : 3;
    }
    if (/[ўқғҳ]|[og]'/.test(word)) score.uz += 3;
    else if (/(?:ingiz|ning|larni|lardan|yapti|moqda|ингиз|нинг|ларни|лардан|япти|моқда)$/u.test(word)) score.uz++;
    else if (/[ыщъ]|(?:ость|ение|ется|айте|уйте|ться|ются|ного|ными)$/u.test(word)) score.ru += 2;
  }
  const [first, second] = Object.keys(score).sort((a, b) => score[b] - score[a]);
  return score[first] >= 2 && score[first] - score[second] >= 2 ? first : base;
}

// Keep adjacent sentences together when they use the same language. End the
// utterance at a language change so the next request can use its own locale.
export function speechSpan(candidate, fallback) {
  let start = 0, lang;
  for (const match of candidate.matchAll(/[.!?。！？](?:\s+|$)|$/gu)) {
    const end = match.index + match[0].length;
    const sentence = candidate.slice(start, end);
    if (!sentence.trim()) continue;
    const detected = speechLanguage(sentence, lang || fallback);
    if (lang && detected !== lang) return { text: candidate.slice(0, start), lang };
    lang = detected;
    start = end;
  }
  return { text: candidate, lang: lang || fallback };
}
