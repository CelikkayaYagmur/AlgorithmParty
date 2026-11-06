import type { Session } from "@shared/types";

// The current tab's seat in a room. sessionStorage is per tab and survives a
// refresh, so each tab can be a different player. Failures (private mode,
// blocked storage) just mean no reconnect after a refresh.
const KEY = "algoparty:session";

let cachedRaw: string | null = null;
let cached: Session | null = null;
const listeners = new Set<() => void>();

export function readSession(): Session | null {
  let raw: string | null = null;
  try {
    raw = sessionStorage.getItem(KEY);
  } catch {}
  // Same object while the stored value is unchanged (required by useSyncExternalStore).
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = parse(raw);
  }
  return cached;
}

export function writeSession(session: Session | null) {
  try {
    if (session) sessionStorage.setItem(KEY, JSON.stringify(session));
    else sessionStorage.removeItem(KEY);
  } catch {}
  listeners.forEach((l) => l());
}

export function subscribeSession(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function parse(raw: string | null): Session | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as Partial<Session>;
    return typeof s.code === "string" && typeof s.playerId === "string" && typeof s.token === "string"
      ? { code: s.code, playerId: s.playerId, token: s.token }
      : null;
  } catch {
    return null;
  }
}
