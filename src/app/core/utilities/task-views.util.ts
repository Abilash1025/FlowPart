import {
  addDays,
  differenceInCalendarDays,
  endOfMonth,
  endOfWeek,
  format,
  isValid,
  parseISO,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import { PriorityLevel, Project, ProjectTask } from '../models/project.model';
import { BoardColumnId, columnForStatus } from './task-actions.util';

export interface TaskRow {
  projectId: string;
  projectName: string;
  task: ProjectTask;
}

export interface TodayGroups {
  overdue: TaskRow[];
  today: TaskRow[];
  /** Due in the next 7 days, after today. */
  upcoming: TaskRow[];
  doneToday: TaskRow[];
}

export interface ListGroup {
  key: 'overdue' | 'today' | 'week' | 'later' | 'done';
  title: string;
  rows: TaskRow[];
}

export interface BoardColumn {
  id: BoardColumnId;
  title: string;
  rows: TaskRow[];
}

export interface CalendarDay {
  date: string;
  dayOfMonth: number;
  inMonth: boolean;
  isToday: boolean;
  rows: TaskRow[];
}

export interface TaskFilter {
  projectId: string | null;
  tag: string | null;
  search: string;
  showDone: boolean;
}

const PRIORITY_WEIGHT: Record<PriorityLevel, number> = { critical: 4, high: 3, medium: 2, low: 1 };

export function toIsoDay(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

function day(value: string | undefined): string {
  return (value ?? '').slice(0, 10);
}

/**
 * The calendar day (yyyy-MM-dd) a finish timestamp falls on in the user's own timezone.
 * Timestamps are saved in UTC, so slicing the text would give yesterday's date for
 * anything finished before the UTC day rolls over.
 */
export function localDayOf(timestamp: string | undefined): string {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime()) ? '' : toIsoDay(date);
}

/** The day a task belongs to in lists: when it was finished, or else when it is due. */
function activityDay(task: ProjectTask): string {
  return task.completedAt ? localDayOf(task.completedAt) : day(task.dueDate);
}

export function isDone(task: ProjectTask): boolean {
  return task.status === 'completed';
}

/** Every task of every non-archived project as one flat list. */
export function collectTaskRows(projects: Project[]): TaskRow[] {
  const rows: TaskRow[] = [];
  for (const project of projects) {
    if (project.status === 'archived') continue;
    for (const task of project.tasks) {
      rows.push({ projectId: project.id, projectName: project.name, task });
    }
  }
  return rows;
}

export function sortRows(rows: TaskRow[]): TaskRow[] {
  return [...rows].sort((a, b) => {
    const byDue = day(a.task.dueDate).localeCompare(day(b.task.dueDate));
    if (byDue !== 0) return byDue;
    const byPriority = PRIORITY_WEIGHT[b.task.priority] - PRIORITY_WEIGHT[a.task.priority];
    if (byPriority !== 0) return byPriority;
    return a.task.name.localeCompare(b.task.name);
  });
}

export function groupForToday(rows: TaskRow[], today: Date): TodayGroups {
  const todayIso = toIsoDay(today);
  const weekAheadIso = toIsoDay(addDays(today, 7));
  const groups: TodayGroups = { overdue: [], today: [], upcoming: [], doneToday: [] };

  for (const row of rows) {
    const due = day(row.task.dueDate);
    if (isDone(row.task)) {
      if (localDayOf(row.task.completedAt) === todayIso) groups.doneToday.push(row);
      continue;
    }
    if (due < todayIso) groups.overdue.push(row);
    else if (due === todayIso) groups.today.push(row);
    else if (due <= weekAheadIso) groups.upcoming.push(row);
  }

  groups.overdue = sortRows(groups.overdue);
  groups.today = sortRows(groups.today);
  groups.upcoming = sortRows(groups.upcoming);
  return groups;
}

/** Groups tasks into Overdue / Today / Next 7 days / Later / Done. Empty groups are left out. */
export function groupForList(rows: TaskRow[], today: Date): ListGroup[] {
  const todayIso = toIsoDay(today);
  const weekAheadIso = toIsoDay(addDays(today, 7));
  const groups: ListGroup[] = [
    { key: 'overdue', title: 'Overdue', rows: [] },
    { key: 'today', title: 'Today', rows: [] },
    { key: 'week', title: 'Next 7 days', rows: [] },
    { key: 'later', title: 'Later', rows: [] },
    { key: 'done', title: 'Done', rows: [] },
  ];
  for (const row of rows) {
    const due = day(row.task.dueDate);
    const key: ListGroup['key'] = isDone(row.task)
      ? 'done'
      : due < todayIso
        ? 'overdue'
        : due === todayIso
          ? 'today'
          : due <= weekAheadIso
            ? 'week'
            : 'later';
    groups.find((g) => g.key === key)?.rows.push(row);
  }
  for (const g of groups) {
    g.rows =
      g.key === 'done'
        ? [...g.rows].sort((a, b) => activityDay(b.task).localeCompare(activityDay(a.task)))
        : sortRows(g.rows);
  }
  return groups.filter((g) => g.rows.length > 0);
}

export function filterRows(rows: TaskRow[], filter: TaskFilter): TaskRow[] {
  const q = filter.search.trim().toLowerCase();
  return rows.filter((r) => {
    if (!filter.showDone && isDone(r.task)) return false;
    if (filter.projectId && r.projectId !== filter.projectId) return false;
    if (filter.tag && !(r.task.tags ?? []).includes(filter.tag)) return false;
    if (q) {
      const hay = `${r.task.name} ${r.task.description} ${(r.task.tags ?? []).join(' ')} ${r.projectName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function allTags(rows: TaskRow[]): string[] {
  const set = new Set<string>();
  rows.forEach((r) => (r.task.tags ?? []).forEach((t) => set.add(t)));
  return [...set].sort((a, b) => a.localeCompare(b));
}

export function buildBoard(rows: TaskRow[]): BoardColumn[] {
  const columns: BoardColumn[] = [
    { id: 'todo', title: 'To do', rows: [] },
    { id: 'doing', title: 'Doing', rows: [] },
    { id: 'done', title: 'Done', rows: [] },
  ];
  for (const row of rows) {
    columns.find((c) => c.id === columnForStatus(row.task.status))?.rows.push(row);
  }
  columns[0].rows = sortRows(columns[0].rows);
  columns[1].rows = sortRows(columns[1].rows);
  columns[2].rows = [...columns[2].rows].sort((a, b) => activityDay(b.task).localeCompare(activityDay(a.task)));
  return columns;
}

function dayCell(date: Date, today: Date, inMonth: boolean, rows: TaskRow[]): CalendarDay {
  const iso = toIsoDay(date);
  return {
    date: iso,
    dayOfMonth: date.getDate(),
    inMonth,
    isToday: iso === toIsoDay(today),
    rows: sortRows(rows.filter((r) => day(r.task.dueDate) === iso)),
  };
}

/** Weeks (Monday first) that cover the whole month of the anchor date. */
export function buildMonthGrid(rows: TaskRow[], anchor: Date, today: Date): CalendarDay[][] {
  const first = startOfWeek(startOfMonth(anchor), { weekStartsOn: 1 });
  const last = endOfWeek(endOfMonth(anchor), { weekStartsOn: 1 });
  const total = differenceInCalendarDays(last, first) + 1;
  const weeks: CalendarDay[][] = [];
  for (let i = 0; i < total; i += 7) {
    weeks.push(
      Array.from({ length: 7 }, (_, d) => {
        const date = addDays(first, i + d);
        return dayCell(date, today, date.getMonth() === anchor.getMonth(), rows);
      })
    );
  }
  return weeks;
}

/** Seven days (Monday first) of the week that contains the anchor date. */
export function buildWeek(rows: TaskRow[], anchor: Date, today: Date): CalendarDay[] {
  const monday = startOfWeek(anchor, { weekStartsOn: 1 });
  return Array.from({ length: 7 }, (_, d) => dayCell(addDays(monday, d), today, true, rows));
}

/** "Today", "Tomorrow", "3 days overdue", "Fri 5 Dec"... */
export function friendlyDue(dueDate: string, today: Date): string {
  const due = parseISO(day(dueDate));
  if (!isValid(due)) return 'No date';
  const diff = differenceInCalendarDays(due, today);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  if (diff < -1) return `${Math.abs(diff)} days overdue`;
  if (diff <= 6) return format(due, 'EEEE');
  return format(due, due.getFullYear() === today.getFullYear() ? 'EEE d MMM' : 'd MMM yyyy');
}

export function isOverdue(task: ProjectTask, today: Date): boolean {
  return !isDone(task) && day(task.dueDate) < toIsoDay(today);
}

export function subtaskProgress(task: ProjectTask): { done: number; total: number } | null {
  const subtasks = task.subtasks ?? [];
  if (subtasks.length === 0) return null;
  return { done: subtasks.filter((s) => s.done).length, total: subtasks.length };
}
