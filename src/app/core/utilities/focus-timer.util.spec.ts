import {
  BREAK_MINUTES,
  FOCUS_MINUTES,
  formatClock,
  phaseProgress,
  phaseSeconds,
  remainingSeconds,
} from './focus-timer.util';

describe('Focus timer maths', () => {
  it('uses 25 minutes of focus and a 5 minute break', () => {
    expect(FOCUS_MINUTES).toBe(25);
    expect(BREAK_MINUTES).toBe(5);
    expect(phaseSeconds('focus')).toBe(1500);
    expect(phaseSeconds('break')).toBe(300);
    expect(phaseSeconds('idle')).toBe(1500);
  });

  it('formats seconds as mm:ss', () => {
    expect(formatClock(1500)).toBe('25:00');
    expect(formatClock(61)).toBe('01:01');
    expect(formatClock(9)).toBe('00:09');
    expect(formatClock(0)).toBe('00:00');
  });

  it('never shows negative or fractional time', () => {
    expect(formatClock(-5)).toBe('00:00');
    expect(formatClock(59.9)).toBe('00:59');
  });

  it('rounds the remaining time up so the clock does not show 00:00 early', () => {
    expect(remainingSeconds(10_000, 9_001)).toBe(1);
    expect(remainingSeconds(10_000, 10_000)).toBe(0);
    expect(remainingSeconds(10_000, 12_000)).toBe(0);
  });

  it('reports progress between 0 and 1', () => {
    expect(phaseProgress(1500, 1500)).toBe(0);
    expect(phaseProgress(750, 1500)).toBe(0.5);
    expect(phaseProgress(0, 1500)).toBe(1);
    expect(phaseProgress(-10, 1500)).toBe(1);
    expect(phaseProgress(5000, 1500)).toBe(0);
    expect(phaseProgress(0, 0)).toBe(0);
  });
});
