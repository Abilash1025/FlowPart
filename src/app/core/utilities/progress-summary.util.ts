import { addDays, endOfWeek, format, startOfWeek, subDays } from 'date-fns';
import { isDone, TaskRow, toIsoDay } from './task-views.util';

export interface ProgressSummary {
  doneToday: number;
  /** Tasks due this week (Monday to Sunday), finished or not. */
  weekTotal: number;
  weekDone: number;
  /** Consecutive days with at least one finished task, counting back from today (or yesterday). */
  streakDays: number;
  /** A short, friendly sentence. */
  headline: string;
}

function completedDay(row: TaskRow): string {
  return (row.task.completedAt ?? '').slice(0, 10);
}

export function greetingFor(now: Date): string {
  const hour = now.getHours();
  if (hour < 5) return 'Working late';
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function summariseProgress(rows: TaskRow[], now: Date): ProgressSummary {
  const todayIso = toIsoDay(now);
  const weekStart = toIsoDay(startOfWeek(now, { weekStartsOn: 1 }));
  const weekEnd = toIsoDay(endOfWeek(now, { weekStartsOn: 1 }));

  const doneToday = rows.filter((r) => isDone(r.task) && completedDay(r) === todayIso).length;
  const dueThisWeek = rows.filter((r) => {
    const due = r.task.dueDate.slice(0, 10);
    return due >= weekStart && due <= weekEnd;
  });
  const weekTotal = dueThisWeek.length;
  const weekDone = dueThisWeek.filter((r) => isDone(r.task)).length;

  const completionDays = new Set(rows.filter((r) => isDone(r.task)).map(completedDay));
  let cursor = completionDays.has(todayIso) ? now : subDays(now, 1);
  let streakDays = 0;
  while (completionDays.has(toIsoDay(cursor))) {
    streakDays += 1;
    cursor = subDays(cursor, 1);
  }

  let headline: string;
  if (weekTotal === 0) {
    headline = 'Nothing is due this week. Add a task to get started.';
  } else if (weekDone === weekTotal) {
    headline =
      weekTotal === 1
        ? 'The task due this week is done. Nice work.'
        : `All ${weekTotal} tasks due this week are done. Nice work.`;
  } else {
    headline =
      weekTotal === 1
        ? `${weekDone} of 1 task due this week is done.`
        : `${weekDone} of ${weekTotal} tasks due this week are done.`;
  }

  return { doneToday, weekTotal, weekDone, streakDays, headline };
}

/** Text for a once-a-day browser notification, or null when there is nothing to say. */
export function buildReminderMessage(rows: TaskRow[], now: Date): { title: string; body: string } | null {
  const todayIso = toIsoDay(now);
  const open = rows.filter((r) => !isDone(r.task));
  const overdue = open.filter((r) => r.task.dueDate.slice(0, 10) < todayIso);
  const dueToday = open.filter((r) => r.task.dueDate.slice(0, 10) === todayIso);
  if (overdue.length === 0 && dueToday.length === 0) return null;

  const parts: string[] = [];
  if (dueToday.length > 0) parts.push(`${dueToday.length} due today`);
  if (overdue.length > 0) parts.push(`${overdue.length} overdue`);
  const first = dueToday[0] ?? overdue[0];
  return {
    title: `FlowPart: ${parts.join(', ')}`,
    body: `Start with "${first.task.name}". ${format(addDays(now, 0), 'EEEE d MMMM')}.`,
  };
}
