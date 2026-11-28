import { Project, ProjectTask } from '../models/project.model';
import { createProjectFromTemplate } from './project-templates.util';
import { parseQuickAdd } from './quick-add.util';
import { addTaskToProject, completeTask, createQuickTask } from './task-actions.util';
import {
  allTags,
  buildBoard,
  buildMonthGrid,
  buildWeek,
  collectTaskRows,
  filterRows,
  friendlyDue,
  groupForList,
  groupForToday,
  isOverdue,
  sortRows,
  subtaskProgress,
  TaskRow,
} from './task-views.util';

// Wednesday 2 December 2026
const NOW = new Date(2026, 11, 2, 10, 0);

function project(name: string, sentences: string[]): Project {
  let p = createProjectFromTemplate('blank', { name });
  for (const s of sentences) p = addTaskToProject(p, createQuickTask(parseQuickAdd(s, NOW), NOW));
  return p;
}

function rowsOf(...projects: Project[]): TaskRow[] {
  return collectTaskRows(projects);
}

function finish(p: Project, name: string, when: Date): Project {
  const task = p.tasks.find((t) => t.name === name) as ProjectTask;
  return completeTask(p, task.id, when).project;
}

describe('Task views', () => {
  describe('collecting tasks from all projects', () => {
    it('merges the tasks of every project and remembers where each came from', () => {
      const rows = rowsOf(project('A', ['One', 'Two']), project('B', ['Three']));
      expect(rows.length).toBe(3);
      expect(rows.map((r) => r.projectName)).toEqual(['A', 'A', 'B']);
    });

    it('skips archived projects', () => {
      const archived = { ...project('Old', ['Hidden']), status: 'archived' as const };
      expect(rowsOf(archived, project('Live', ['Shown'])).map((r) => r.task.name)).toEqual(['Shown']);
    });

    it('handles no projects', () => {
      expect(collectTaskRows([])).toEqual([]);
    });
  });

  describe('Today groups', () => {
    const sentences = [
      'Late task 2026-11-30',
      'Water plants',
      'Dentist tomorrow',
      'Gym friday',
      'Next week task 2026-12-09',
      'Far away task 2027-03-01',
    ];

    it('splits tasks into overdue, today and the next 7 days', () => {
      const g = groupForToday(rowsOf(project('P', sentences)), NOW);
      expect(g.overdue.map((r) => r.task.name)).toEqual(['Late task']);
      expect(g.today.map((r) => r.task.name)).toEqual(['Water plants']);
      expect(g.upcoming.map((r) => r.task.name)).toEqual(['Dentist', 'Gym', 'Next week task']);
    });

    it('leaves out tasks that are more than a week away', () => {
      const g = groupForToday(rowsOf(project('P', sentences)), NOW);
      const all = [...g.overdue, ...g.today, ...g.upcoming].map((r) => r.task.name);
      expect(all).not.toContain('Far away task');
    });

    it('lists tasks finished today separately', () => {
      let p = project('P', ['Do it']);
      p = finish(p, 'Do it', new Date(2026, 11, 2, 8, 0));
      const g = groupForToday(rowsOf(p), NOW);
      expect(g.doneToday.map((r) => r.task.name)).toEqual(['Do it']);
      expect(g.today.length).toBe(0);
    });

    it('does not list tasks finished on earlier days', () => {
      let p = project('P', ['Done earlier']);
      p = finish(p, 'Done earlier', new Date(2026, 11, 1, 8, 0));
      const g = groupForToday(rowsOf(p), NOW);
      expect(g.doneToday.length).toBe(0);
      expect(g.overdue.length).toBe(0);
    });

    it('counts a task finished just after midnight as done that day, in the user timezone', () => {
      // Finish times are stored in UTC. Reading the date straight from that text gives the wrong
      // day in timezones ahead of UTC (for example India between midnight and 5:30 am).
      let p = project('P', ['Early finish']);
      p = finish(p, 'Early finish', new Date(2026, 11, 2, 0, 30));
      const g = groupForToday(rowsOf(p), new Date(2026, 11, 2, 9, 0));
      expect(g.doneToday.map((r) => r.task.name)).toEqual(['Early finish']);
    });

    it('puts the most important task first within a day', () => {
      const g = groupForToday(rowsOf(project('P', ['Low one !low', 'Critical one !!!', 'High one !high'])), NOW);
      expect(g.today.map((r) => r.task.name)).toEqual(['Critical one', 'High one', 'Low one']);
    });
  });

  describe('List groups', () => {
    it('groups by overdue, today, next 7 days, later and done, and drops empty groups', () => {
      let p = project('P', ['Late 2026-11-01', 'Now', 'Soon friday', 'Later 2027-01-01', 'Finished']);
      p = finish(p, 'Finished', NOW);
      const groups = groupForList(rowsOf(p), NOW);
      expect(groups.map((g) => g.key)).toEqual(['overdue', 'today', 'week', 'later', 'done']);
      expect(groupForList(rowsOf(project('P', ['Only today'])), NOW).map((g) => g.key)).toEqual(['today']);
    });

    it('shows the most recently finished tasks first', () => {
      let p = project('P', ['First', 'Second']);
      p = finish(p, 'First', new Date(2026, 11, 1));
      p = finish(p, 'Second', new Date(2026, 11, 2));
      const done = groupForList(rowsOf(p), NOW).find((g) => g.key === 'done')!;
      expect(done.rows.map((r) => r.task.name)).toEqual(['Second', 'First']);
    });
  });

  describe('Board', () => {
    it('places tasks in To do, Doing and Done', () => {
      let p = project('P', ['A', 'B', 'C']);
      p = { ...p, tasks: p.tasks.map((t) => (t.name === 'B' ? { ...t, status: 'in-progress' as const } : t)) };
      p = finish(p, 'C', NOW);
      const board = buildBoard(rowsOf(p));
      expect(board.map((c) => c.id)).toEqual(['todo', 'doing', 'done']);
      expect(board[0].rows.map((r) => r.task.name)).toEqual(['A']);
      expect(board[1].rows.map((r) => r.task.name)).toEqual(['B']);
      expect(board[2].rows.map((r) => r.task.name)).toEqual(['C']);
    });

    it('always returns three columns, even with no tasks', () => {
      expect(buildBoard([]).map((c) => c.rows.length)).toEqual([0, 0, 0]);
    });
  });

  describe('Calendar and week', () => {
    it('builds whole weeks that start on Monday and cover the month', () => {
      const weeks = buildMonthGrid([], new Date(2026, 11, 15), NOW);
      expect(weeks.length).toBe(5);
      weeks.forEach((w) => expect(w.length).toBe(7));
      expect(weeks[0][0].date).toBe('2026-11-30');
      expect(weeks[4][6].date).toBe('2027-01-03');
      expect(weeks[0][0].inMonth).toBeFalse();
      expect(weeks[0][2].inMonth).toBeTrue();
    });

    it('marks today', () => {
      const days = buildMonthGrid([], NOW, NOW).flat();
      expect(days.filter((d) => d.isToday).map((d) => d.date)).toEqual(['2026-12-02']);
    });

    it('puts each task on its due day', () => {
      const days = buildMonthGrid(rowsOf(project('P', ['Plan 2026-12-10', 'Plan B 2026-12-10', 'Elsewhere 2026-12-20'])), NOW, NOW).flat();
      expect(days.find((d) => d.date === '2026-12-10')!.rows.length).toBe(2);
      expect(days.find((d) => d.date === '2026-12-20')!.rows.length).toBe(1);
    });

    it('handles months that need six weeks', () => {
      expect(buildMonthGrid([], new Date(2026, 7, 10), NOW).length).toBe(6); // August 2026
    });

    it('builds a Monday to Sunday week', () => {
      const week = buildWeek(rowsOf(project('P', ['Midweek job', 'End job friday'])), NOW, NOW);
      expect(week.map((d) => d.date)).toEqual([
        '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06',
      ]);
      expect(week[2].rows.map((r) => r.task.name)).toEqual(['Midweek job']);
      expect(week[4].rows.map((r) => r.task.name)).toEqual(['End job']);
    });
  });

  describe('filters', () => {
    const base = rowsOf(
      project('School', ['Essay #uni', 'Lab report #uni #bio']),
      project('Work', ['Send invoice #money'])
    );
    const none = { projectId: null, tag: null, search: '', showDone: true };

    it('keeps everything when no filter is set', () => {
      expect(filterRows(base, none).length).toBe(3);
    });

    it('filters by project', () => {
      const id = base.find((r) => r.projectName === 'Work')!.projectId;
      expect(filterRows(base, { ...none, projectId: id }).map((r) => r.task.name)).toEqual(['Send invoice']);
    });

    it('filters by tag', () => {
      expect(filterRows(base, { ...none, tag: 'bio' }).map((r) => r.task.name)).toEqual(['Lab report']);
    });

    it('searches names, tags and project names without caring about capitals', () => {
      expect(filterRows(base, { ...none, search: 'INVOICE' }).length).toBe(1);
      expect(filterRows(base, { ...none, search: 'uni' }).length).toBe(2);
      expect(filterRows(base, { ...none, search: 'school' }).length).toBe(2);
      expect(filterRows(base, { ...none, search: 'nothing here' }).length).toBe(0);
    });

    it('hides finished tasks unless asked', () => {
      let p = project('P', ['Open one', 'Done one']);
      p = finish(p, 'Done one', NOW);
      expect(filterRows(rowsOf(p), { ...none, showDone: false }).map((r) => r.task.name)).toEqual(['Open one']);
      expect(filterRows(rowsOf(p), none).length).toBe(2);
    });

    it('lists tags once, in order', () => {
      expect(allTags(base)).toEqual(['bio', 'money', 'uni']);
    });
  });

  describe('labels', () => {
    it('describes due dates in plain words', () => {
      expect(friendlyDue('2026-12-02', NOW)).toBe('Today');
      expect(friendlyDue('2026-12-03', NOW)).toBe('Tomorrow');
      expect(friendlyDue('2026-12-01', NOW)).toBe('Yesterday');
      expect(friendlyDue('2026-11-29', NOW)).toBe('3 days overdue');
      expect(friendlyDue('2026-12-05', NOW)).toBe('Saturday');
      expect(friendlyDue('2026-12-20', NOW)).toBe('Sun 20 Dec');
      expect(friendlyDue('2027-02-03', NOW)).toBe('3 Feb 2027');
      expect(friendlyDue('not a date', NOW)).toBe('No date');
    });

    it('knows what is overdue', () => {
      const [late, today] = rowsOf(project('P', ['Late 2026-11-30', 'Now']));
      expect(isOverdue(late.task, NOW)).toBeTrue();
      expect(isOverdue(today.task, NOW)).toBeFalse();
    });

    it('does not call finished tasks overdue', () => {
      const p = finish(project('P', ['Late 2026-11-30']), 'Late', NOW);
      expect(isOverdue(p.tasks[0], NOW)).toBeFalse();
    });

    it('summarises step progress', () => {
      const task = { ...createQuickTask(parseQuickAdd('T', NOW), NOW), subtasks: [
        { id: '1', title: 'a', done: true },
        { id: '2', title: 'b', done: false },
      ] };
      expect(subtaskProgress(task)).toEqual({ done: 1, total: 2 });
      expect(subtaskProgress({ ...task, subtasks: [] })).toBeNull();
    });

    it('sorts by date, then priority, then name', () => {
      const sorted = sortRows(rowsOf(project('P', ['B tomorrow', 'A tomorrow', 'C tomorrow !high', 'Z 2026-12-01'])));
      expect(sorted.map((r) => r.task.name)).toEqual(['Z', 'C', 'A', 'B']);
    });
  });
});
