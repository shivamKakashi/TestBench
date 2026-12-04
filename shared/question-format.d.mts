/** Types for shared/question-format.mjs (question JSON → problem + tests). */
import type { Signature } from './signature.mjs';

export interface NormalizedProblem {
  title: string;
  description: string;
  inputFormat: string;
  outputFormat: string;
  constraints: string;
  examples: string;
  timeLimitMs: number;
  memoryLimitMb: number;
  signature: Signature | null;
}

export interface NormalizedTest { input: string; expected: string; hidden: boolean }

export interface NormalizedQuestion { problem: NormalizedProblem; tests: NormalizedTest[] }

export const MAX_TESTS: number;
/** Find and parse the JSON object in pasted text. */
export function extractJson(text: string): unknown;
/** Convert a parsed question object; throws an Error with a readable message. */
export function normalizeQuestion(obj: unknown): NormalizedQuestion;
/** extractJson + normalizeQuestion. */
export function parseQuestionJson(text: string): NormalizedQuestion;
