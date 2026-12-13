import "server-only";

const windowMs = 60_000;
const requestsPerMinute = 30;

// Local guard only. Other instances share Groq's quota, so 429s also apply.
const windows = new Map<string, { attempts: number[]; blockedUntil: number }>();

function modelWindow(model: string) {
  const current = windows.get(model) ?? { attempts: [], blockedUntil: 0 };
  windows.set(model, current);
  return current;
}

// Reserve synchronously before each attempt, including retries.
export function reserveRequest(model: string): number {
  const now = Date.now();
  const state = modelWindow(model);
  state.attempts = state.attempts.filter(time => time > now - windowMs);
  const next = state.attempts.length >= requestsPerMinute ? state.attempts[0] + windowMs : 0;
  const wait = Math.max(next, state.blockedUntil) - now;
  if (wait > 0) return Math.ceil(wait / 1000);
  state.attempts.push(now);
  return 0;
}

export function recordRateLimit(model: string, retryAfter: string | null): number {
  const seconds = Number(retryAfter);
  const delay = Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : 60;
  const state = modelWindow(model);
  const now = Date.now();
  state.blockedUntil = Math.max(state.blockedUntil, now + delay * 1000);
  return Math.ceil((state.blockedUntil - now) / 1000);
}
