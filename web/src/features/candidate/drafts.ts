/**
 * The candidate's code, per language, mirrored in localStorage so nothing is lost on a
 * refresh or a dropped connection. `dirty` marks code the server has not confirmed yet.
 */
import { KEYS, storage } from '@/lib/storage';

export interface Drafts {
  language: string | null;
  code: Record<string, string>;
  dirty: Record<string, boolean>;
  /** Starter template each draft was created from, to tell untouched drafts apart. */
  tpl: Record<string, string>;
}

export function loadDrafts(token: string): Drafts {
  const d = storage.get<Partial<Drafts>>(KEYS.drafts(token));
  return { language: d?.language ?? null, code: d?.code ?? {}, dirty: d?.dirty ?? {}, tpl: d?.tpl ?? {} };
}

export const saveDrafts = (token: string, drafts: Drafts) => storage.set(KEYS.drafts(token), drafts);
export const clearDrafts = (token: string) => storage.remove(KEYS.drafts(token));
export const dirtyLanguages = (d: Drafts) => Object.keys(d.dirty).filter((l) => d.dirty[l]);
