import { Project } from '../models/project.model';
import { buildReminderMessage, greetingFor, summariseProgress } from './progress-summary.util';
import { createProjectFromTemplate } from './project-templates.util';
import { parseQuickAdd } from './quick-add.util';
import { addTaskToProject, completeTask, createQuickTask } from './task-actions.util';
import { collectTaskRows } from './task-views.util';

// Wednesday 2 December 2026
const NOW = new Date(2026, 11, 2, 10, 0);

function build(sentences: string[], finishedOn: Record<string, Date> = {}): Project {
  let p = createProjectFromTemplate('blank', { name: 'P' });
  for (const s of sentences) p = addTaskToProject(p, createQuickTask(parseQuickAdd(s, NOW), NOW));
  for (const [name, when] of Object.entries(finishedOn)) {
    const task = p.tasks.find((t) => t.name === name)!;
    p = completeTask(p, task.id, when).project;
  }
  return p;
}

const rows = (p: Project) => collectTaskRows([p]);

describe('Progress summary', () => {
  it('says there is nothing to show when no task is due this week', () => {
    const s = summariseProgress([], NOW);
    expect(s.weekTotal).toBe(0);
    expect(s.headline).toContain('Nothing is due this week');
  });

  it('counts tasks due this week (Monday to Sunday) and how many are done', () => {
    const p = build(['A', 'B friday', 'C 2026-12-06', 'Next week 2026-12-07', 'Last week 2026-11-29'], {
      A: NOW,
    });
    const s = summariseProgress(rows(p), NOW);
    expect(s.weekTotal).toBe(3);
    expect(s.weekDone).toBe(1);
    expect(s.headline).toBe('1 of 3 tasks due this week are done.');
  });

  it('celebrates when everything due this week is done', () => {
    const p = build(['A', 'B'], { A: NOW, B: NOW });
    expect(summariseProgress(rows(p), NOW).headline).toBe('All 2 tasks due this week are done. Nice work.');
  });

  it('uses singular wording for one task', () => {
    const p = build(['Only'], { Only: NOW });
    expect(summariseProgress(rows(p), NOW).headline).toBe('The task due this week is done. Nice work.');
    expect(summariseProgress(rows(build(['Only'])), NOW).headline).toBe('0 of 1 task due this week is done.');
  });

  it('counts tasks finished today', () => {
    const p = build(['A', 'B', 'C'], { A: NOW, B: new Date(2026, 11, 1, 12) });
    expect(summariseProgress(rows(p), NOW).doneToday).toBe(1);
  });

  it('counts a task finished just after midnight as finished today, in the user timezone', () => {
    // Finish times are saved in UTC; the day must be read in the user's own timezone.
    const p = build(['Late night'], { 'Late night': new Date(2026, 11, 2, 0, 30) });
    expect(summariseProgress(rows(p), new Date(2026, 11, 2, 9, 0)).doneToday).toBe(1);
  });

  describe('streak', () => {
    it('is zero when nothing was finished recently', () => {
      expect(summariseProgress(rows(build(['A'])), NOW).streakDays).toBe(0);
    });

    it('counts consecutive days ending today', () => {
      const p = build(['A', 'B', 'C'], {
        A: new Date(2026, 11, 2, 9),
        B: new Date(2026, 11, 1, 9),
        C: new Date(2026, 10, 30, 9),
      });
      expect(summariseProgress(rows(p), NOW).streakDays).toBe(3);
    });

    it('keeps the streak alive if you finished something yesterday but not yet today', () => {
      const p = build(['A', 'B'], { A: new Date(2026, 11, 1, 9), B: new Date(2026, 10, 30, 9) });
      expect(summariseProgress(rows(p), NOW).streakDays).toBe(2);
    });

    it('breaks after a missed day', () => {
      const p = build(['A', 'B'], { A: new Date(2026, 11, 2, 9), B: new Date(2026, 10, 29, 9) });
      expect(summariseProgress(rows(p), NOW).streakDays).toBe(1);
    });

    it('counts a day once however many tasks were finished', () => {
      const p = build(['A', 'B', 'C'], { A: NOW, B: NOW, C: NOW });
      expect(summariseProgress(rows(p), NOW).streakDays).toBe(1);
    });
  });
});

describe('Greeting', () => {
  it('changes with the time of day', () => {
    expect(greetingFor(new Date(2026, 11, 2, 3))).toBe('Working late');
    expect(greetingFor(new Date(2026, 11, 2, 9))).toBe('Good morning');
    expect(greetingFor(new Date(2026, 11, 2, 14))).toBe('Good afternoon');
    expect(greetingFor(new Date(2026, 11, 2, 20))).toBe('Good evening');
  });
});

describe('Daily reminder message', () => {
  it('says nothing when nothing is due', () => {
    expect(buildReminderMessage(rows(build(['Later 2027-01-01'])), NOW)).toBeNull();
    expect(buildReminderMessage([], NOW)).toBeNull();
  });

  it('mentions how many tasks are due and overdue, and which one to start with', () => {
    const msg = buildReminderMessage(rows(build(['Pay rent', 'Late one 2026-11-30'])), NOW)!;
    expect(msg.title).toBe('FlowPart: 1 due today, 1 overdue');
    expect(msg.body).toContain('Start with "Pay rent"');
    expect(msg.body).toContain('Wednesday 2 December');
  });

  it('starts with the overdue task when nothing else is due today', () => {
    const msg = buildReminderMessage(rows(build(['Late one 2026-11-30'])), NOW)!;
    expect(msg.title).toBe('FlowPart: 1 overdue');
    expect(msg.body).toContain('Late one');
  });

  it('ignores finished tasks', () => {
    expect(buildReminderMessage(rows(build(['Finished job'], { 'Finished job': NOW })), NOW)).toBeNull();
  });
});
