import { getRateLimitConfig } from './config.js';

// ============================================================================
// MedQR AI 2.0 — Ikkala AI rejimi uchun alohida API sarfi va monitoring
// ============================================================================

function createModeBucket() {
  return {
    totalRequests: 0,
    successRequests: 0,
    errorRequests: 0,
    rateLimitedRequests: 0,
    totalPromptChars: 0,
    totalResponseChars: 0,
    estimatedTokens: 0,
    avgLatencyMs: 0,
    lastRequestAt: null,
    byOperation: {}
  };
}

const monitorState = {
  startedAt: new Date().toISOString(),
  dayKey: new Date().toISOString().slice(0, 10),
  dailyTotalRequests: 0,
  modes: {
    virtual_patient: createModeBucket(),
    ai_assistant: createModeBucket()
  }
};

function rollDayIfNeeded() {
  const today = new Date().toISOString().slice(0, 10);
  if (monitorState.dayKey !== today) {
    monitorState.dayKey = today;
    monitorState.dailyTotalRequests = 0;
  }
}

export function isDailyBudgetAvailable() {
  rollDayIfNeeded();
  const { dailyBudget } = getRateLimitConfig();
  return monitorState.dailyTotalRequests < dailyBudget;
}

export function reserveApiUsage() {
  if (!isDailyBudgetAvailable()) return false;
  monitorState.dailyTotalRequests++;
  return true;
}

export function recordRateLimited(mode) {
  const bucket = monitorState.modes[mode];
  if (bucket) {
    bucket.rateLimitedRequests += 1;
  }
}

export function recordApiUsage({ mode, operation, ok, latencyMs = 0, promptChars = 0, responseChars = 0 }) {
  rollDayIfNeeded();
  const bucket = monitorState.modes[mode] || monitorState.modes.virtual_patient;
  bucket.totalRequests += 1;


  if (ok) {
    bucket.successRequests += 1;
  } else {
    bucket.errorRequests += 1;
  }

  bucket.totalPromptChars += promptChars;
  bucket.totalResponseChars += responseChars;
  bucket.estimatedTokens += Math.ceil((promptChars + responseChars) / 4);

  const prevTotal = bucket.totalRequests - 1;
  bucket.avgLatencyMs = Math.round(((bucket.avgLatencyMs * prevTotal) + latencyMs) / bucket.totalRequests);
  bucket.lastRequestAt = new Date().toISOString();

  bucket.byOperation[operation] = (bucket.byOperation[operation] || 0) + 1;
}

export function getUsageSummary() {
  rollDayIfNeeded();
  const { dailyBudget } = getRateLimitConfig();
  return {
    startedAt: monitorState.startedAt,
    dayKey: monitorState.dayKey,
    dailyTotalRequests: monitorState.dailyTotalRequests,
    dailyBudget,
    budgetRemaining: Math.max(0, dailyBudget - monitorState.dailyTotalRequests),
    modes: monitorState.modes
  };
}
