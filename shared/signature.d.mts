/** Types for shared/signature.mjs (function-mode helpers shared by the server and the web app). */
export type ParamType = 'int' | 'long' | 'bool' | 'string' | 'int[]' | 'long[]' | 'string[]' | 'int[][]';
export interface Param { name: string; type: ParamType }
export interface Signature { functionName: string; returnType: ParamType; params: Param[] }
export type LanguageId = 'c' | 'cpp' | 'java' | 'javascript' | 'python';

export const TYPES: ParamType[];
export const TYPE_LABELS: Record<ParamType, string>;
export const MAX_PARAMS: number;
export function normalizeSignature(raw: unknown): Signature;
export function sameSignature(a: Signature | null, b: Signature | null): boolean;
export function parseInput(sig: Signature, text: string): unknown[];
export function parseOutput(sig: Signature, text: string): unknown;
export function serializeArgs(sig: Signature, args: Record<string, unknown> | unknown[]): string;
export function serializeReturn(sig: Signature, value: unknown): string;
export function formatArgs(sig: Signature, input: string): string;
export function formatReturn(sig: Signature, expected: string): string;
export function signatureText(sig: Signature): string;
export function describeInputFormat(sig: Signature): string;
export function stub(sig: Signature, lang: string): string;
export function stubs(sig: Signature): Record<string, string>;
export function buildSource(sig: Signature, lang: string, code: string): string;
