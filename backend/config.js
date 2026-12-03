import fs from 'fs';
import path from 'path';
import { parseEnv } from 'node:util';
import { decodeEnv, findLegacyConfig, usableKey } from './migrateConfig.js';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, '..');

export const PRODUCT_NAME = 'MedQR AI';
export const PRODUCT_VERSION = '2.0.0';
export const DEVELOPER_NAME = 'Med-Akson jamoasi';
export const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
export const SUPPORTED_LANGUAGES = ['uz', 'ru', 'en'];

export const MAX_MESSAGE_LENGTH = 2500;
export const MAX_HISTORY_MESSAGES = 60;

export const SCORE_LIMITS = {
  tibbiy_togrilik: 25,
  savol_orinliligi: 20,
  klinik_fikrlash: 25,
  muloqot_madaniyati: 15,
  muhim_malumotlar: 15
};

const ENV_NAME = /^(?:GEMINI_[A-Z0-9_]+|GOOGLE_API_KEY|PORT|MAIN_SITE_URL|API_TIMEOUT_MS|RATE_LIMIT_[A-Z0-9_]+|BURST_LIMIT_[A-Z0-9_]+|DAILY_API_BUDGET_REQUESTS|SUPABASE_[A-Z0-9_]+)$/;

export function loadEnvConfig() {
  function apply(bytes) {
    const fields = parseEnv(decodeEnv(bytes));
    for (const [name, value] of Object.entries(fields)) {
      if (!ENV_NAME.test(name)) continue;
      if (name === 'GEMINI_API_KEY' && !usableKey(value)) continue;
      if (!process.env[name] || (name === 'GEMINI_API_KEY' && !usableKey(process.env[name]))) process.env[name] = value;
    }
  }
  for (const filename of ['.env', '.env.local']) {
    const candidate = path.join(ROOT_DIR, filename);
    if (fs.existsSync(candidate)) apply(fs.readFileSync(candidate));
  }
  if (!usableKey(process.env.GEMINI_API_KEY) && usableKey(process.env.GOOGLE_API_KEY)) process.env.GEMINI_API_KEY = process.env.GOOGLE_API_KEY;
  if (usableKey(process.env.GEMINI_API_KEY)) return;
  const previous = findLegacyConfig(ROOT_DIR);
  if (!previous) return;
  apply(previous);
  const filename = fs.existsSync(path.join(ROOT_DIR, '.env')) ? '.env.local' : '.env';
  try {
    fs.writeFileSync(path.join(ROOT_DIR, filename), previous, {flag:'wx', mode:0o600});
  } catch (e) {
    if (!['EEXIST','EROFS','EACCES','EPERM'].includes(e.code)) throw e;
  }
}

loadEnvConfig();

export function getPort() {
  return Number(process.env.PORT) || 3000;
}

export function getApiKey() {
  const key = (process.env.GEMINI_API_KEY || '').trim().replace(/^['"]+|['"]+$/g, '');
  if (!usableKey(key)) {
    return null;
  }
  return key;
}

export function getConfiguredModel() {
  const raw = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim().replace(/^models\//i, '');
  return raw || 'gemini-2.5-flash';
}

export function getApiTimeoutMs() {
  const ms = Number(process.env.API_TIMEOUT_MS);
  return Number.isFinite(ms) && ms >= 5000 ? ms : 45000;
}

export function getMainSiteUrl() {
  return (process.env.MAIN_SITE_URL || '').trim();
}

export function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return {
    enabled: Boolean(url && serviceKey),
    url,
    serviceKey
  };
}

export function getRateLimitConfig() {
  return {
    windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 60000,
    maxPerIp: Number(process.env.RATE_LIMIT_MAX_PER_IP) || 40,
    maxPerUser: Number(process.env.RATE_LIMIT_MAX_PER_USER) || 30,
    burstWindowMs: Number(process.env.BURST_LIMIT_WINDOW_MS) || 1000,
    burstMax: Number(process.env.BURST_LIMIT_MAX) || 8,
    dailyBudget: Number(process.env.DAILY_API_BUDGET_REQUESTS) || 5000
  };
}

export function normalizeLang(lang) {
  const v = String(lang || 'uz').toLowerCase().trim();
  return SUPPORTED_LANGUAGES.includes(v) ? v : 'uz';
}

export function redactSensitive(text) {
  if (!text) return 'Unknown error';
  let out = String(text);
  const key = getApiKey();
  if (key && key.length > 6) {
    out = out.split(key).join('[REDACTED_KEY]');
  }
  const sb = getSupabaseConfig();
  if (sb.serviceKey && sb.serviceKey.length > 6) {
    out = out.split(sb.serviceKey).join('[REDACTED_KEY]');
  }
  out = out.replace(/AIza[0-9A-Za-z\-_]{10,}/g, '[REDACTED_KEY]');
  out = out.replace(/AQ\.[0-9A-Za-z\-_]{10,}/g, '[REDACTED_KEY]');
  out = out.replace(/eyJ[0-9A-Za-z\-_]+\.[0-9A-Za-z\-_]+\.[0-9A-Za-z\-_]+/g, '[REDACTED_JWT]');
  return out;
}
