import { routes } from '../../app.routes';
import {
  clampLessonIndex,
  DemoKind,
  HELP_LESSONS,
  nextLessonIndex,
  previousLessonIndex,
  TOUR_SECONDS,
} from './help-lessons.util';

describe('Help lessons', () => {
  it('teaches every part of the app in one list, with no separate advanced lessons', () => {
    expect(HELP_LESSONS.length).toBe(10);
    expect(HELP_LESSONS.map((l) => l.id)).toContain('modes');
    expect(HELP_LESSONS.map((l) => l.id)).toContain('timeline');
  });

  it('has a unique id and a unique animated picture for every lesson', () => {
    expect(new Set(HELP_LESSONS.map((l) => l.id)).size).toBe(HELP_LESSONS.length);
    const kinds: DemoKind[] = HELP_LESSONS.map((l) => l.demo);
    expect(new Set(kinds).size).toBe(kinds.length);
  });

  it('writes every lesson in plain words with clear steps', () => {
    for (const l of HELP_LESSONS) {
      expect(l.title.length).withContext(`${l.id} title`).toBeGreaterThan(8);
      expect(l.summary.length).withContext(`${l.id} summary`).toBeGreaterThan(30);
      expect(l.steps.length).withContext(`${l.id} steps`).toBeGreaterThanOrEqual(3);
      l.steps.forEach((s) => expect(s.length).withContext(`${l.id} step`).toBeGreaterThan(20));
      expect(l.tryLabel.length).withContext(`${l.id} button`).toBeGreaterThan(5);
    }
  });

  it('avoids jargon', () => {
    const banned = [/\bWBS\b/, /\bCPM\b/, /deterministic/i, /topological/i, /heuristic/i, /IndexedDB/i];
    for (const l of HELP_LESSONS) {
      const text = [l.title, l.summary, ...l.steps, l.tip ?? ''].join(' ');
      banned.forEach((rx) => expect(rx.test(text)).withContext(`${l.id} contains ${rx}`).toBeFalse());
    }
  });

  it('sends "Try it now" to pages that exist', () => {
    const known = new Set(routes.map((r) => `/${r.path}`));
    for (const l of HELP_LESSONS) {
      expect(known.has(l.tryRoute)).withContext(`${l.id} -> ${l.tryRoute}`).toBeTrue();
    }
  });

  it('keeps the tour at a comfortable pace', () => {
    expect(TOUR_SECONDS).toBeGreaterThanOrEqual(8);
    expect(TOUR_SECONDS).toBeLessThanOrEqual(20);
  });

  describe('moving between lessons', () => {
    it('goes forward and wraps to the start', () => {
      expect(nextLessonIndex(0, 10)).toBe(1);
      expect(nextLessonIndex(9, 10)).toBe(0);
    });

    it('goes back and wraps to the end', () => {
      expect(previousLessonIndex(3, 10)).toBe(2);
      expect(previousLessonIndex(0, 10)).toBe(9);
    });

    it('copes with an empty list', () => {
      expect(nextLessonIndex(0, 0)).toBe(0);
      expect(previousLessonIndex(0, 0)).toBe(0);
      expect(clampLessonIndex(4, 0)).toBe(0);
    });

    it('keeps a chosen number inside the list', () => {
      expect(clampLessonIndex(-3, 10)).toBe(0);
      expect(clampLessonIndex(99, 10)).toBe(9);
      expect(clampLessonIndex(4.8, 10)).toBe(4);
      expect(clampLessonIndex(Number.NaN, 10)).toBe(0);
    });
  });
});
