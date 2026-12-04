import type { Timer } from './types';

/** Milliseconds left on a running timer, or null when there is no countdown. */
export function timeLeft(timer: Timer, now: number): number | null {
  if (timer.status !== 'live' || !timer.endsAt) return null;
  return timer.endsAt - now;
}

/** Server time minus local time, so countdowns agree across devices. */
export const clockOffsetOf = (timer: Timer) => timer.serverNow - Date.now();
