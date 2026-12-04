import { twMerge } from 'tailwind-merge';

/** Join class names, skipping falsy values; later Tailwind classes override earlier ones (e.g. w-full → w-auto). */
export const cn = (...parts: Array<string | false | null | undefined>) => twMerge(parts.filter(Boolean).join(' '));
