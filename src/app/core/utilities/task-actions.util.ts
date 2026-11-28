import { addDays, addMonths, differenceInCalendarDays, format, getDay, parseISO } from 'date-fns';
import { v4 as uuidv4 } from 'uuid';
import {
  PriorityLevel,
  Project,
  ProjectTask,
  RecurrenceRule,
  TaskStatus,
  TaskSubtask,
} from '../models/project.model';
import { QuickAddResult } from './quick-add.util';

export type BoardColumnId = 'todo' | 'doing' | 'done';

export interface CompleteResult {
  project: Project;
  /** The next copy of a repeating task, when one was scheduled. */
  spawned: ProjectTask | null;
}

export interface TaskPatch {
  name?: string;
  description?: string;
  notes?: string;
  priority?: PriorityLevel;
  status?: TaskStatus;
  dueDate?: string;
  tags?: string[];
  recurrence?: RecurrenceRule;
}

function iso(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

/** The date the next copy of a repeating task is due. */
export function nextOccurrence(dueDate: string, rule: RecurrenceRule): string {
  const due = parseISO(dueDate);
  switch (rule) {
    case 'none':
      return dueDate;
    case 'daily':
      return iso(addDays(due, 1));
    case 'weekdays': {
      let next = addDays(due, 1);
      while (getDay(next) === 0 || getDay(next) === 6) next = addDays(next, 1);
      return iso(next);
    }
    case 'weekly':
      return iso(addDays(due, 7));
    case 'monthly':
      return iso(addMonths(due, 1));
    default: {
      const exhaustive: never = rule;
      return exhaustive;
    }
  }
}

export function recurrenceLabel(rule: RecurrenceRule | undefined): string {
  const value: RecurrenceRule = rule ?? 'none';
  switch (value) {
    case 'none':
      return 'Does not repeat';
    case 'daily':
      return 'Every day';
    case 'weekdays':
      return 'Every weekday';
    case 'weekly':
      return 'Every week';
    case 'monthly':
      return 'Every month';
    default: {
      const exhaustive: never = value;
      return exhaustive;
    }
  }
}

/** Builds a new simple task. A task without a date is due today. */
export function createQuickTask(parsed: QuickAddResult, today: Date): ProjectTask {
  const due = parsed.dueDate ?? iso(today);
  return {
    id: uuidv4(),
    name: parsed.name.trim(),
    description: '',
    status: 'todo',
    priority: parsed.priority ?? 'medium',
    startDate: due,
    dueDate: due,
    durationDays: 1,
    assignedResourceIds: [],
    allocationPercent: 100,
    completionPercentage: 0,
    tags: [...parsed.tags],
    subtasks: [],
    recurrence: parsed.recurrence,
  };
}

function mapTask(project: Project, taskId: string, change: (task: ProjectTask) => ProjectTask): Project {
  return { ...project, tasks: project.tasks.map((t) => (t.id === taskId ? change(t) : t)) };
}

function percentFromSubtasks(subtasks: TaskSubtask[], fallback: number): number {
  if (subtasks.length === 0) return fallback;
  return Math.round((subtasks.filter((s) => s.done).length / subtasks.length) * 100);
}

export function addTaskToProject(project: Project, task: ProjectTask): Project {
  return { ...project, tasks: [...project.tasks, task] };
}

/** Marks a task done. A repeating task schedules its next copy. */
export function completeTask(project: Project, taskId: string, now: Date): CompleteResult {
  const original = project.tasks.find((t) => t.id === taskId);
  if (!original) return { project, spawned: null };
  if (original.status === 'completed') return { project, spawned: null };

  let next = mapTask(project, taskId, (t) => ({
    ...t,
    status: 'completed',
    completionPercentage: 100,
    completedAt: now.toISOString(),
  }));

  const rule = original.recurrence ?? 'none';
  if (rule === 'none') return { project: next, spawned: null };

  const newDue = nextOccurrence(original.dueDate, rule);
  const shift = differenceInCalendarDays(parseISO(newDue), parseISO(original.dueDate));
  const spawned: ProjectTask = {
    ...original,
    id: uuidv4(),
    status: 'todo',
    completionPercentage: 0,
    completedAt: undefined,
    dueDate: newDue,
    startDate: iso(addDays(parseISO(original.startDate), shift)),
    subtasks: (original.subtasks ?? []).map((s) => ({ ...s, id: uuidv4(), done: false })),
  };
  next = addTaskToProject(next, spawned);
  return { project: next, spawned };
}

export function reopenTask(project: Project, taskId: string): Project {
  return mapTask(project, taskId, (t) => ({
    ...t,
    status: 'todo',
    completionPercentage: percentFromSubtasks(t.subtasks ?? [], 0),
    completedAt: undefined,
  }));
}

export function toggleTaskDone(project: Project, taskId: string, now: Date): CompleteResult {
  const task = project.tasks.find((t) => t.id === taskId);
  if (!task) return { project, spawned: null };
  if (task.status === 'completed') return { project: reopenTask(project, taskId), spawned: null };
  return completeTask(project, taskId, now);
}

export function columnForStatus(status: TaskStatus): BoardColumnId {
  switch (status) {
    case 'todo':
    case 'blocked':
      return 'todo';
    case 'in-progress':
    case 'review':
      return 'doing';
    case 'completed':
      return 'done';
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

/** Moves a task to a board column, finishing it (and repeating it) when it lands in Done. */
export function moveTaskToColumn(project: Project, taskId: string, column: BoardColumnId, now: Date): CompleteResult {
  const task = project.tasks.find((t) => t.id === taskId);
  if (!task) return { project, spawned: null };
  if (columnForStatus(task.status) === column) return { project, spawned: null };

  if (column === 'done') return completeTask(project, taskId, now);

  const status: TaskStatus = column === 'doing' ? 'in-progress' : 'todo';
  return {
    project: mapTask(project, taskId, (t) => ({
      ...t,
      status,
      completedAt: undefined,
      completionPercentage:
        t.status === 'completed' ? percentFromSubtasks(t.subtasks ?? [], 0) : t.completionPercentage,
    })),
    spawned: null,
  };
}

/** Changes the due date and shifts the start date by the same amount. */
export function rescheduleTask(project: Project, taskId: string, newDueDate: string): Project {
  return mapTask(project, taskId, (t) => {
    const shift = differenceInCalendarDays(parseISO(newDueDate), parseISO(t.dueDate));
    return {
      ...t,
      dueDate: newDueDate,
      startDate: iso(addDays(parseISO(t.startDate), shift)),
    };
  });
}

export function updateTaskFields(project: Project, taskId: string, patch: TaskPatch): Project {
  let next = project;
  const { dueDate, status, ...rest } = patch;
  if (Object.keys(rest).length > 0) {
    next = mapTask(next, taskId, (t) => ({
      ...t,
      ...rest,
      name: rest.name !== undefined ? rest.name.trim() || t.name : t.name,
    }));
  }
  if (dueDate !== undefined) next = rescheduleTask(next, taskId, dueDate);
  if (status !== undefined) {
    const column = columnForStatus(status);
    next = moveTaskToColumn(next, taskId, column, new Date()).project;
    if (column !== 'done') next = mapTask(next, taskId, (t) => ({ ...t, status }));
  }
  return next;
}

export function addSubtask(project: Project, taskId: string, title: string): Project {
  const clean = title.trim();
  if (!clean) return project;
  return mapTask(project, taskId, (t) => {
    const subtasks = [...(t.subtasks ?? []), { id: uuidv4(), title: clean, done: false }];
    return {
      ...t,
      subtasks,
      completionPercentage: t.status === 'completed' ? t.completionPercentage : percentFromSubtasks(subtasks, 0),
    };
  });
}

export function toggleSubtask(project: Project, taskId: string, subtaskId: string): Project {
  return mapTask(project, taskId, (t) => {
    const subtasks = (t.subtasks ?? []).map((s) => (s.id === subtaskId ? { ...s, done: !s.done } : s));
    return {
      ...t,
      subtasks,
      completionPercentage: t.status === 'completed' ? t.completionPercentage : percentFromSubtasks(subtasks, 0),
    };
  });
}

export function removeSubtask(project: Project, taskId: string, subtaskId: string): Project {
  return mapTask(project, taskId, (t) => {
    const subtasks = (t.subtasks ?? []).filter((s) => s.id !== subtaskId);
    return {
      ...t,
      subtasks,
      completionPercentage: t.status === 'completed' ? t.completionPercentage : percentFromSubtasks(subtasks, 0),
    };
  });
}

/** Removes a task and everything that pointed at it. */
export function deleteTask(project: Project, taskId: string): Project {
  return {
    ...project,
    tasks: project.tasks.filter((t) => t.id !== taskId),
    dependencies: project.dependencies.filter((d) => d.sourceId !== taskId && d.targetId !== taskId),
    milestones: project.milestones.map((m) => ({
      ...m,
      linkedTaskIds: m.linkedTaskIds.filter((id) => id !== taskId),
    })),
    risks: project.risks.map((r) => ({
      ...r,
      relatedTaskIds: r.relatedTaskIds.filter((id) => id !== taskId),
    })),
  };
}
