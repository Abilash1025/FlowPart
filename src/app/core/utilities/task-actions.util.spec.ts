import { Project } from '../models/project.model';
import { calculateCriticalPath } from '../algorithms/graph-cpm.algorithm';
import { parseQuickAdd } from './quick-add.util';
import { createProjectFromTemplate } from './project-templates.util';
import {
  addSubtask,
  addTaskToProject,
  columnForStatus,
  completeTask,
  createQuickTask,
  deleteTask,
  moveTaskToColumn,
  nextOccurrence,
  recurrenceLabel,
  removeSubtask,
  reopenTask,
  rescheduleTask,
  toggleSubtask,
  toggleTaskDone,
  updateTaskFields,
} from './task-actions.util';

// Wednesday 2 December 2026
const NOW = new Date(2026, 11, 2, 10, 0);

function blankWith(sentence: string): { project: Project; taskId: string } {
  const project = createProjectFromTemplate('blank', { name: 'Test' });
  const task = createQuickTask(parseQuickAdd(sentence, NOW), NOW);
  return { project: addTaskToProject(project, task), taskId: task.id };
}

describe('Task actions', () => {
  describe('creating a quick task', () => {
    it('is due today when no date is typed', () => {
      const t = createQuickTask(parseQuickAdd('Read a book', NOW), NOW);
      expect(t.dueDate).toBe('2026-12-02');
      expect(t.startDate).toBe('2026-12-02');
    });

    it('uses the typed date, priority, tags and repeat', () => {
      const t = createQuickTask(parseQuickAdd('Essay friday !high #uni weekly', NOW), NOW);
      expect(t.name).toBe('Essay');
      expect(t.dueDate).toBe('2026-12-04');
      expect(t.priority).toBe('high');
      expect(t.tags).toEqual(['uni']);
      expect(t.recurrence).toBe('weekly');
    });

    it('is a one-day, unfinished task with no assignee', () => {
      const t = createQuickTask(parseQuickAdd('Call bank', NOW), NOW);
      expect(t.durationDays).toBe(1);
      expect(t.status).toBe('todo');
      expect(t.completionPercentage).toBe(0);
      expect(t.assignedResourceIds).toEqual([]);
      expect(t.priority).toBe('medium');
    });

    it('gets a unique id every time', () => {
      const a = createQuickTask(parseQuickAdd('Same', NOW), NOW);
      const b = createQuickTask(parseQuickAdd('Same', NOW), NOW);
      expect(a.id).not.toBe(b.id);
    });

    it('keeps the project schedule valid so the rest of the app still works', () => {
      const { project } = blankWith('Plan trip next week');
      const cpm = calculateCriticalPath(project);
      expect(cpm.hasCycle).toBeFalse();
      expect(cpm.valid).toBeTrue();
    });
  });

  describe('finishing and reopening', () => {
    it('marks a task done, 100% and stamps the time', () => {
      const { project, taskId } = blankWith('Task');
      const { project: next, spawned } = completeTask(project, taskId, NOW);
      const t = next.tasks[0];
      expect(t.status).toBe('completed');
      expect(t.completionPercentage).toBe(100);
      expect(t.completedAt).toBe(NOW.toISOString());
      expect(spawned).toBeNull();
    });

    it('does not change the original project object', () => {
      const { project, taskId } = blankWith('Task');
      completeTask(project, taskId, NOW);
      expect(project.tasks[0].status).toBe('todo');
    });

    it('completing twice changes nothing the second time', () => {
      const { project, taskId } = blankWith('Task daily');
      const once = completeTask(project, taskId, NOW).project;
      const twice = completeTask(once, taskId, NOW);
      expect(twice.project).toBe(once);
      expect(twice.project.tasks.length).toBe(2);
    });

    it('ignores an unknown task id', () => {
      const { project } = blankWith('Task');
      const result = completeTask(project, 'missing', NOW);
      expect(result.project).toBe(project);
      expect(result.spawned).toBeNull();
    });

    it('reopening clears the finished state', () => {
      const { project, taskId } = blankWith('Task');
      const done = completeTask(project, taskId, NOW).project;
      const reopened = reopenTask(done, taskId).tasks[0];
      expect(reopened.status).toBe('todo');
      expect(reopened.completedAt).toBeUndefined();
      expect(reopened.completionPercentage).toBe(0);
    });

    it('toggle finishes an open task and reopens a finished one', () => {
      const { project, taskId } = blankWith('Task');
      const done = toggleTaskDone(project, taskId, NOW).project;
      expect(done.tasks[0].status).toBe('completed');
      const open = toggleTaskDone(done, taskId, NOW).project;
      expect(open.tasks[0].status).toBe('todo');
    });
  });

  describe('repeating tasks', () => {
    it('daily: next copy is due tomorrow', () => {
      expect(nextOccurrence('2026-12-02', 'daily')).toBe('2026-12-03');
    });

    it('weekly: next copy is due in 7 days', () => {
      expect(nextOccurrence('2026-12-02', 'weekly')).toBe('2026-12-09');
    });

    it('monthly: keeps the day, and clamps at month end', () => {
      expect(nextOccurrence('2026-12-15', 'monthly')).toBe('2027-01-15');
      expect(nextOccurrence('2026-01-31', 'monthly')).toBe('2026-02-28');
    });

    it('weekdays: skips the weekend', () => {
      expect(nextOccurrence('2026-12-04', 'weekdays')).toBe('2026-12-07'); // Friday -> Monday
      expect(nextOccurrence('2026-12-02', 'weekdays')).toBe('2026-12-03');
    });

    it('none: returns the same date', () => {
      expect(nextOccurrence('2026-12-02', 'none')).toBe('2026-12-02');
    });

    it('finishing a repeating task schedules the next one with fresh steps', () => {
      const { project, taskId } = blankWith('Review notes weekly');
      const withSteps = addSubtask(addSubtask(project, taskId, 'Read'), taskId, 'Summarise');
      const stepIds = withSteps.tasks[0].subtasks!.map((s) => s.id);
      const doneSteps = toggleSubtask(withSteps, taskId, stepIds[0]);

      const { project: next, spawned } = completeTask(doneSteps, taskId, NOW);
      expect(next.tasks.length).toBe(2);
      expect(spawned).not.toBeNull();
      expect(spawned!.id).not.toBe(taskId);
      expect(spawned!.dueDate).toBe('2026-12-09');
      expect(spawned!.startDate).toBe('2026-12-09');
      expect(spawned!.status).toBe('todo');
      expect(spawned!.completedAt).toBeUndefined();
      expect(spawned!.recurrence).toBe('weekly');
      expect(spawned!.subtasks!.every((s) => !s.done)).toBeTrue();
      expect(spawned!.subtasks!.map((s) => s.id)).not.toEqual(stepIds);
      expect(next.tasks[0].status).toBe('completed');
    });

    it('a one-off task never spawns a copy', () => {
      const { project, taskId } = blankWith('One off');
      expect(completeTask(project, taskId, NOW).project.tasks.length).toBe(1);
    });

    it('reopening a repeating task does not delete the copy that was already scheduled', () => {
      const { project, taskId } = blankWith('Standup daily');
      const done = completeTask(project, taskId, NOW).project;
      expect(reopenTask(done, taskId).tasks.length).toBe(2);
    });
  });

  describe('board columns', () => {
    it('maps every status to a column', () => {
      expect(columnForStatus('todo')).toBe('todo');
      expect(columnForStatus('blocked')).toBe('todo');
      expect(columnForStatus('in-progress')).toBe('doing');
      expect(columnForStatus('review')).toBe('doing');
      expect(columnForStatus('completed')).toBe('done');
    });

    it('moving to Doing sets in progress', () => {
      const { project, taskId } = blankWith('Task');
      expect(moveTaskToColumn(project, taskId, 'doing', NOW).project.tasks[0].status).toBe('in-progress');
    });

    it('moving to Done finishes (and repeats) the task', () => {
      const { project, taskId } = blankWith('Task daily');
      const result = moveTaskToColumn(project, taskId, 'done', NOW);
      expect(result.project.tasks[0].status).toBe('completed');
      expect(result.spawned).not.toBeNull();
    });

    it('moving out of Done reopens it', () => {
      const { project, taskId } = blankWith('Task');
      const done = completeTask(project, taskId, NOW).project;
      const back = moveTaskToColumn(done, taskId, 'todo', NOW).project.tasks[0];
      expect(back.status).toBe('todo');
      expect(back.completedAt).toBeUndefined();
    });

    it('dropping into the same column changes nothing', () => {
      const { project, taskId } = blankWith('Task');
      expect(moveTaskToColumn(project, taskId, 'todo', NOW).project).toBe(project);
    });
  });

  describe('changing details', () => {
    it('rescheduling shifts both dates and keeps the length', () => {
      const { project, taskId } = blankWith('Task tomorrow');
      const next = rescheduleTask(project, taskId, '2026-12-10').tasks[0];
      expect(next.dueDate).toBe('2026-12-10');
      expect(next.startDate).toBe('2026-12-10');
      expect(next.durationDays).toBe(1);
    });

    it('rescheduling a multi-day task keeps its length', () => {
      const project = createProjectFromTemplate('software-dev');
      const task = project.tasks[0];
      const next = rescheduleTask(project, task.id, '2030-01-15').tasks[0];
      const before = new Date(task.dueDate).getTime() - new Date(task.startDate).getTime();
      const after = new Date(next.dueDate).getTime() - new Date(next.startDate).getTime();
      expect(after).toBe(before);
    });

    it('updates the name, priority, tags and notes', () => {
      const { project, taskId } = blankWith('Task');
      const next = updateTaskFields(project, taskId, {
        name: '  New name  ',
        priority: 'critical',
        tags: ['a', 'b'],
        notes: 'remember',
      }).tasks[0];
      expect(next.name).toBe('New name');
      expect(next.priority).toBe('critical');
      expect(next.tags).toEqual(['a', 'b']);
      expect(next.notes).toBe('remember');
    });

    it('never blanks the name', () => {
      const { project, taskId } = blankWith('Keep me');
      expect(updateTaskFields(project, taskId, { name: '   ' }).tasks[0].name).toBe('Keep me');
    });

    it('changing the status to Done finishes the task', () => {
      const { project, taskId } = blankWith('Task');
      const next = updateTaskFields(project, taskId, { status: 'completed' }).tasks[0];
      expect(next.status).toBe('completed');
      expect(next.completedAt).toBeDefined();
    });

    it('keeps the exact status when it is In review or Blocked', () => {
      const { project, taskId } = blankWith('Task');
      expect(updateTaskFields(project, taskId, { status: 'blocked' }).tasks[0].status).toBe('blocked');
      expect(updateTaskFields(project, taskId, { status: 'review' }).tasks[0].status).toBe('review');
    });

    it('sets a repeat rule', () => {
      const { project, taskId } = blankWith('Task');
      expect(updateTaskFields(project, taskId, { recurrence: 'monthly' }).tasks[0].recurrence).toBe('monthly');
    });

    it('describes repeat rules in plain words', () => {
      expect(recurrenceLabel('none')).toBe('Does not repeat');
      expect(recurrenceLabel(undefined)).toBe('Does not repeat');
      expect(recurrenceLabel('weekdays')).toBe('Every weekday');
    });
  });

  describe('steps inside a task', () => {
    it('adds steps and tracks progress as a percentage', () => {
      const { project, taskId } = blankWith('Task');
      let p = addSubtask(project, taskId, 'One');
      p = addSubtask(p, taskId, 'Two');
      p = addSubtask(p, taskId, 'Three');
      p = addSubtask(p, taskId, 'Four');
      const ids = p.tasks[0].subtasks!.map((s) => s.id);
      p = toggleSubtask(p, taskId, ids[0]);
      expect(p.tasks[0].completionPercentage).toBe(25);
      p = toggleSubtask(p, taskId, ids[1]);
      expect(p.tasks[0].completionPercentage).toBe(50);
      p = toggleSubtask(p, taskId, ids[1]);
      expect(p.tasks[0].completionPercentage).toBe(25);
    });

    it('ignores empty steps', () => {
      const { project, taskId } = blankWith('Task');
      expect(addSubtask(project, taskId, '   ')).toBe(project);
    });

    it('removing a step updates progress', () => {
      const { project, taskId } = blankWith('Task');
      let p = addSubtask(addSubtask(project, taskId, 'A'), taskId, 'B');
      const ids = p.tasks[0].subtasks!.map((s) => s.id);
      p = toggleSubtask(p, taskId, ids[0]);
      p = removeSubtask(p, taskId, ids[1]);
      expect(p.tasks[0].subtasks!.length).toBe(1);
      expect(p.tasks[0].completionPercentage).toBe(100);
    });

    it('does not lower a finished task when a new step is added', () => {
      const { project, taskId } = blankWith('Task');
      const done = completeTask(project, taskId, NOW).project;
      expect(addSubtask(done, taskId, 'Extra').tasks[0].completionPercentage).toBe(100);
    });
  });

  describe('deleting', () => {
    it('removes the task and everything pointing at it', () => {
      const project = createProjectFromTemplate('software-dev');
      const victim = project.dependencies[0].sourceId;
      const next = deleteTask(project, victim);
      expect(next.tasks.some((t) => t.id === victim)).toBeFalse();
      expect(next.dependencies.some((d) => d.sourceId === victim || d.targetId === victim)).toBeFalse();
      next.milestones.forEach((m) => expect(m.linkedTaskIds).not.toContain(victim));
      next.risks.forEach((r) => expect(r.relatedTaskIds).not.toContain(victim));
    });

    it('leaves a schedule that still calculates', () => {
      const project = createProjectFromTemplate('software-dev');
      const next = deleteTask(project, project.tasks[3].id);
      expect(calculateCriticalPath(next).hasCycle).toBeFalse();
    });
  });
});
