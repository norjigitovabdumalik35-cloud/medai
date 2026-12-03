import fs from 'fs';
import path from 'path';
import { ROOT_DIR } from './config.js';
import { CLINICAL_CATEGORIES, CLINICAL_CASES, EXAMINATION_TYPES } from './data/clinicalCatalog.js';

const KNOWLEDGE_DIR = path.join(ROOT_DIR, 'AI_KNOWLEDGE');
const REQUIRED_MD_FILES = [
  'SYSTEM_IDENTITY.md',
  'PATIENT_BEHAVIOR.md',
  'MEDICAL_KNOWLEDGE.md',
  'PATIENT_MEMORY.md',
  'DOCTOR_EVALUATION.md',
  'SCORING_RULES.md',
  'UZBEK_LANGUAGE.md',
  'SAFETY_RULES.md',
  'AI_ASSISTANT_RULES.md'
];

const state = {
  loaded: false,
  loadedAt: null,
  files: {},
  mtimes: {},
  missingFiles: [],
  error: null
};

export function loadKnowledgeBase(force = false) {
  if (!force && state.loaded) return state;
  try {
    if (!fs.existsSync(KNOWLEDGE_DIR)) {
      state.loaded = false;
      state.error = 'AI_KNOWLEDGE directory not found';
      return state;
    }

    const missing = [];
    let needsReload = force || !state.loaded;

    for (const f of REQUIRED_MD_FILES) {
      const fullPath = path.join(KNOWLEDGE_DIR, f);
      if (!fs.existsSync(fullPath)) {
        missing.push(f);
        continue;
      }
      const stat = fs.statSync(fullPath);
      if (state.mtimes[f] !== stat.mtimeMs) needsReload = true;
    }

    if (missing.length > 0) {
      state.loaded = false;
      state.missingFiles = missing;
      state.error = `Missing knowledge files: ${missing.join(', ')}`;
      return state;
    }

    if (!needsReload) return state;

    const files = {};
    const mtimes = {};
    for (const f of REQUIRED_MD_FILES) {
      const fullPath = path.join(KNOWLEDGE_DIR, f);
      mtimes[f] = fs.statSync(fullPath).mtimeMs;
      files[f] = fs.readFileSync(fullPath, 'utf8').trim();
    }

    state.loaded = true;
    state.loadedAt = new Date().toISOString();
    state.files = files;
    state.mtimes = mtimes;
    state.missingFiles = [];
    state.error = null;
    return state;
  } catch (err) {
    state.loaded = false;
    state.error = err?.message || 'Knowledge base load failed';
    return state;
  }
}

export function getCatalogSummary() {
  return {
    categories: CLINICAL_CATEGORIES,
    cases: CLINICAL_CASES,
    examinations: EXAMINATION_TYPES
  };
}

loadKnowledgeBase(true);
