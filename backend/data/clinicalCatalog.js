import { randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';

const multilingual = (uz, ru, en) => ({ uz, ru, en });

export const CLINICAL_CATEGORIES = [
  ['cardio', '♥', 'Yurak-qon tomir tizimi', 'Сердечно-сосудистая система', 'Cardiovascular system'],
  ['digestive', '◈', 'Ovqat hazm qilish tizimi', 'Пищеварительная система', 'Digestive system'],
  ['resp', '◌', 'Nafas olish tizimi', 'Дыхательная система', 'Respiratory system'],
  ['urinary', '◒', 'Siydik ajratish tizimi', 'Мочевыделительная система', 'Urinary system'],
  ['neuro', '⌁', 'Asab tizimi', 'Нервная система', 'Nervous system'],
  ['blood', '◇', 'Qon yaratish tizimi', 'Кроветворная система', 'Hematopoietic system'],
  ['skin', '▦', 'Dermatologiya va venerologiya', 'Дерматовенерология', 'Dermatology and venereology']
].map(([id, icon, ...names]) => ({ id, icon, names: multilingual(...names) }));

export const EXAMINATION_TYPES = [
  ['physical', 'physical', "Fizikal ko‘rik", 'Физикальный осмотр', 'Physical examination'],
  ['ecg', 'instrumental', 'Elektrokardiografiya', 'Электрокардиография', 'Electrocardiography'],
  ['xray', 'imaging', 'Rentgenografiya', 'Рентгенография', 'X-ray'],
  ['ultrasound', 'imaging', 'Ultratovush tekshiruvi', 'Ультразвуковое исследование', 'Ultrasound'],
  ['echo', 'imaging', 'Exokardiografiya', 'Эхокардиография', 'Echocardiography'],
  ['mri', 'imaging', 'Magnit-rezonans tomografiya', 'Магнитно-резонансная томография', 'MRI'],
  ['ct', 'imaging', 'Kompyuter tomografiyasi', 'Компьютерная томография', 'CT'],
  ['cbc', 'laboratory', 'Qonning umumiy tahlili', 'Общий анализ крови', 'Complete blood count'],
  ['urinalysis', 'laboratory', 'Siydikning umumiy tahlili', 'Общий анализ мочи', 'Urinalysis'],
  ['biochemistry', 'laboratory', 'Qonning biokimyoviy tahlili', 'Биохимический анализ крови', 'Blood chemistry'],
  ['coagulation', 'laboratory', 'Koagulogramma', 'Коагулограмма', 'Coagulation studies']
].map(([id, category, ...names]) => ({ id, category, names: multilingual(...names), hasImaging: category === 'imaging' }));

// Six supplied cases contain the original individually authored anamnesis and
// assessment checkpoints. The translated index also includes additional cases.
const knowledge = readFileSync(new URL('../../AI_KNOWLEDGE/CLINICAL_CASES.md', import.meta.url), 'utf8');
const block = knowledge.match(/```json\s*([\s\S]*?)\s*```/);
if (!block) throw new Error('Clinical knowledge file has no JSON block.');
const original = new Map(JSON.parse(block[1]).map(c => [c.id, c]));
const index = JSON.parse(readFileSync(new URL('./caseProfiles.json', import.meta.url), 'utf8'));
const genders = {
  M: multilingual('Erkak', 'Мужчина', 'Male'),
  F: multilingual('Ayol', 'Женщина', 'Female'),
  child: multilingual('O‘g‘il bola', 'Мальчик', 'Boy')
};
const avatarBySex = { M: '/assets/patient/patient-male.svg', F: '/assets/patient/patient-female.svg' };
const moderate = multilingual('O‘rta', 'Средняя', 'Intermediate');
const advanced = multilingual('Murakkab', 'Высокая', 'Advanced');
const unknown = 'Not recorded. If asked, the simulated patient is unsure; do not invent details.';

function originalVitals(value) {
  return value.replace('Qon bosimi: ', 'BP ').replace(' mm sim. ust.', ' mmHg')
    .replace('Nafas soni: ', 'RR ').replace('Puls: ', 'HR ')
    .replace('Harorat: ', 'T ').replace('SpO2: ', 'SpO₂ ').replaceAll(' | ', ' · ');
}

function createCase(entry) {
  const base = original.get(entry.sourceCase);
  if (entry.sourceCase && !base) throw new Error('Missing original clinical case: ' + entry.sourceCase);
  const sex = base ? (base.avatar.endsWith('child.svg') ? 'child' : base.avatar.endsWith('female.svg') ? 'F' : 'M') : entry.sex;
  return {
    id: entry.id, categoryId: entry.categoryId, title: entry.title,
    diseaseNames: entry.diseaseNames,
    trueDiagnosis: base?.trueDiagnosis || entry.diseaseNames.en,
    patientName: base?.patientName || entry.patientName, age: base?.age || entry.age,
    avatar: base?.avatar || avatarBySex[sex], gender: genders[sex],
    difficulty: base?.difficulty === 'Qiyin' || entry.id === 'cardio-acs' ? advanced : moderate,
    chiefComplaintBrief: entry.title, vitalsSummary: base ? originalVitals(base.vitalsSummary) : entry.vitals,
    profile: base?.profile || {
      asosiy_shikoyati: entry.title.en, kasallik_tarixi: entry.history,
      simptomlar: entry.features, boshlanish_vaqti: entry.onset,
      ogriq_xususiyatlari: 'Use only pain characteristics stated in the symptom or history fields.',
      hamroh_belgilar: 'Use the associated symptoms and relevant negatives recorded in the history.',
      oldingi_kasalliklar: entry.background, qabul_qilayotgan_dorilar: entry.medications,
      allergiyalar: unknown, irsiy_anamnez: entry.family, hayot_anamnezi: entry.social
    },
    criticalCheckpoints: base?.criticalCheckpoints || entry.criteria,
    redFlags: base?.redFlags || ['Assess urgent features relevant to this presentation. Do not assume an unasked negative.']
  };
}
export const CLINICAL_CASES = index.map(createCase);
const byId = new Map(CLINICAL_CASES.map(c => [c.id, c]));
for (const entry of index.filter(x => x.sourceCase)) byId.set(entry.sourceCase, byId.get(entry.id));
export const getCaseById = (id) => byId.get(id) || null;
export const getCategoryById = (id) => CLINICAL_CATEGORIES.find(c => c.id === id) || null;

export function pickRandomCase({ categoryId = null, excludeIds = [] } = {}) {
  const pool = categoryId ? CLINICAL_CASES.filter(c => c.categoryId === categoryId) : CLINICAL_CASES;
  if (!pool.length) throw Object.assign(new Error('Unknown clinical category.'), { status: 400 });
  const excluded = new Set(excludeIds);
  const unseen = pool.filter(c => !excluded.has(c.id));
  if (unseen.length) return unseen[randomInt(unseen.length)];
  // Recent IDs are newest first. Reuse the least recently seen case when all
  // choices in one category have been exhausted.
  return pool.reduce((oldest, c) => excludeIds.indexOf(c.id) > excludeIds.indexOf(oldest.id) ? c : oldest);
}
