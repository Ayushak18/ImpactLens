import "server-only";

import { createHmac, randomBytes } from "node:crypto";

const salt = randomBytes(32);
const maxWindows = 2048;

// Only a process-specific fingerprint enters the limiter, never the credential.
export function quotaScope(model: string, apiKey: string) {
  return createHmac("sha256", salt).update(model).update(":").update(apiKey).digest("hex");
}

const windowMs = 60_000;
const requestsPerMinute = 30;

// Local guard only. Other instances share Groq's quota, so 429s also apply.
const windows = new Map<string, { attempts: number[]; blockedUntil: number }>();

function modelWindow(scope: string) {
  const current = windows.get(scope) ?? { attempts: [], blockedUntil: 0 };
  if (!windows.has(scope) && windows.size >= maxWindows) {
    const now = Date.now();
    for (const [id, state] of windows) {
      if (state.blockedUntil <= now && (state.attempts.at(-1) ?? 0) <= now - windowMs) windows.delete(id);
    }
    if (windows.size >= maxWindows) return null;
  }
  windows.set(scope, current);
  return current;
}

// Reserve synchronously before each attempt, including retries.
export function reserveRequest(scope: string): number {
  const now = Date.now();
  const state = modelWindow(scope);
  if (!state) return 60;
  state.attempts = state.attempts.filter(time => time > now - windowMs);
  const next = state.attempts.length >= requestsPerMinute ? state.attempts[0] + windowMs : 0;
  const wait = Math.max(next, state.blockedUntil) - now;
  if (wait > 0) return Math.ceil(wait / 1000);
  state.attempts.push(now);
  return 0;
}

export function recordRateLimit(scope: string, retryAfter: string | null): number {
  const seconds = Number(retryAfter);
  const delay = Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : 60;
  const state = modelWindow(scope);
  if (!state) return delay;
  const now = Date.now();
  state.blockedUntil = Math.max(state.blockedUntil, now + delay * 1000);
  return Math.ceil((state.blockedUntil - now) / 1000);
}
