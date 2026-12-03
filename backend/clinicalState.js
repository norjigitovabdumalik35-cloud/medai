import { fault } from './rateLimiter.js';

// An evaluator may finish while a patient is answering. Apply only its own
// changes to the newest revision. Never retry or repeat the provider request.
export async function updateClinicalRecord(store, snapshot, apply) {
  let current = snapshot;
  for (let attempt = 0; attempt < 4; attempt++) {
    const updated = apply(current);
    if (!updated) return false;
    try {
      await store.saveVpSession(updated);
      return true;
    } catch (error) {
      if (error.code !== 'VERSION_CONFLICT' || attempt === 3) throw error;
      current = await store.getVpSession(snapshot.sessionId, snapshot.userId);
      if (!current) throw fault(404, 'NOT_FOUND', 'Simulation not found.');
    }
  }
}

