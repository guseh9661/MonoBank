export interface PlayerSession { roomId: string; playerId: string; token: string }
export interface HostSession { roomId: string; hostToken: string }

const safe = {
  get(k: string) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
  del(k: string) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

function read<T>(k: string): T | null {
  const v = safe.get(k);
  if (!v) return null;
  try { return JSON.parse(v) as T; } catch { return null; }
}

export const playerStore = {
  get: (code: string) => read<PlayerSession>(`monobank:player:${code}`),
  set: (code: string, s: PlayerSession) => safe.set(`monobank:player:${code}`, JSON.stringify(s)),
  clear: (code: string) => safe.del(`monobank:player:${code}`),
};

export const hostStore = {
  get: (code: string) => read<HostSession>(`monobank:host:${code}`),
  set: (code: string, s: HostSession) => safe.set(`monobank:host:${code}`, JSON.stringify(s)),
  clear: (code: string) => safe.del(`monobank:host:${code}`),
};

export const prefStore = {
  get: <T,>(k: string, d: T): T => read<T>(`monobank:pref:${k}`) ?? d,
  set: (k: string, v: unknown) => safe.set(`monobank:pref:${k}`, JSON.stringify(v)),
};

export function newToken(): string {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID() + c.randomUUID();
  return Array.from({ length: 48 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
}
