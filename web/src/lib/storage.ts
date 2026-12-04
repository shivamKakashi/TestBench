/** JSON localStorage helpers that never throw (private mode, full storage…). */
export const storage = {
  get<T>(key: string): T | null {
    try { return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null; } catch { return null; }
  },
  set(key: string, value: unknown) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ }
  },
  remove(key: string) {
    try { localStorage.removeItem(key); } catch { /* ignore */ }
  },
};

export const KEYS = {
  adminToken: 'lc:adminToken',
  candidateToken: 'lc:candidateToken',
  customInput: 'lc:customInput',
  drafts: (token: string) => `lc:draft:${token}`,
} as const;
