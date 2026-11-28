export type FocusPhase = 'idle' | 'focus' | 'break';

export const FOCUS_MINUTES = 25;
export const BREAK_MINUTES = 5;

/** Whole seconds left until `endAt` (never negative). */
export function remainingSeconds(endAt: number, now: number): number {
  return Math.max(0, Math.ceil((endAt - now) / 1000));
}

/** 1500 -> "25:00". */
export function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/** 0 to 1: how much of the phase has passed. */
export function phaseProgress(remaining: number, totalSeconds: number): number {
  if (totalSeconds <= 0) return 0;
  return Math.min(1, Math.max(0, 1 - remaining / totalSeconds));
}

export function phaseSeconds(phase: FocusPhase): number {
  switch (phase) {
    case 'focus':
      return FOCUS_MINUTES * 60;
    case 'break':
      return BREAK_MINUTES * 60;
    case 'idle':
      return FOCUS_MINUTES * 60;
    default: {
      const exhaustive: never = phase;
      return exhaustive;
    }
  }
}
