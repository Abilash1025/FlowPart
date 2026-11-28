import { addDays, addMonths, addWeeks, format, getDay, isValid, parseISO, startOfWeek } from 'date-fns';
import { PriorityLevel, RecurrenceRule } from '../models/project.model';

export interface QuickAddResult {
  /** The task title with dates, priorities and tags removed. */
  name: string;
  /** yyyy-MM-dd, or null when the text had no date. */
  dueDate: string | null;
  priority: PriorityLevel | null;
  tags: string[];
  recurrence: RecurrenceRule;
}

const WEEKDAYS: { names: string[]; day: number }[] = [
  // "sun" is not accepted as a short form: "Buy sun cream" is not a Sunday task.
  { names: ['sunday'], day: 0 },
  { names: ['monday', 'mon'], day: 1 },
  { names: ['tuesday', 'tues', 'tue'], day: 2 },
  { names: ['wednesday', 'weds', 'wed'], day: 3 },
  { names: ['thursday', 'thurs', 'thur', 'thu'], day: 4 },
  // "sat" is deliberately not accepted: it is far more likely to mean the SAT exam.
  { names: ['saturday'], day: 6 },
  { names: ['friday', 'fri'], day: 5 },
];

const WEEKDAY_PATTERN = WEEKDAYS.flatMap((w) => w.names).join('|');
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_PATTERN =
  'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const LEAD = '(?:\\b(?:by|on|due|before|until)\\s+)?';

function weekdayNumber(name: string): number {
  const key = name.toLowerCase();
  return WEEKDAYS.find((w) => w.names.includes(key))?.day ?? 1;
}

function iso(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

function atMidnight(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** The next time a weekday occurs strictly after today (1 to 7 days ahead). */
function nextWeekday(today: Date, day: number): Date {
  const diff = ((day - getDay(today) + 6) % 7) + 1;
  return addDays(today, diff);
}

/** The given weekday inside next calendar week (Monday to Sunday). */
function weekdayOfNextWeek(today: Date, day: number): Date {
  const nextMonday = addWeeks(startOfWeek(today, { weekStartsOn: 1 }), 1);
  return addDays(nextMonday, (day + 6) % 7);
}

function monthIndex(text: string): number {
  return MONTHS.indexOf(text.slice(0, 3).toLowerCase());
}

function dateFromMonthDay(today: Date, month: number, day: number): Date | null {
  let candidate = new Date(today.getFullYear(), month, day);
  if (candidate.getMonth() !== month) return null; // e.g. 31 Feb
  if (candidate < today) {
    candidate = new Date(today.getFullYear() + 1, month, day);
    if (candidate.getMonth() !== month) return null;
  }
  return candidate;
}

/** Removes the first match of a pattern and returns what was captured. */
function take(state: { text: string }, pattern: RegExp): RegExpMatchArray | null {
  const match = state.text.match(pattern);
  if (!match || match.index === undefined) return null;
  state.text = `${state.text.slice(0, match.index)} ${state.text.slice(match.index + match[0].length)}`;
  return match;
}

/**
 * Turns a sentence like "Physics assignment friday !high #course" into a task.
 * Understands: today, tomorrow, weekdays, "next week", "in 3 days", "5 dec", "2026-03-04",
 * "!high" / "!!" priorities, "#tags" and repeats such as "every monday" or "daily".
 */
export function parseQuickAdd(input: string, now: Date = new Date()): QuickAddResult {
  const today = atMidnight(now);
  const state = { text: ` ${input} ` };
  const tags: string[] = [];
  let priority: PriorityLevel | null = null;
  let recurrence: RecurrenceRule = 'none';
  let due: Date | null = null;

  // Tags
  for (;;) {
    const m = take(state, /(?<=\s)#([\p{L}\p{N}_-]+)(?=\s)/u);
    if (!m) break;
    const tag = m[1].toLowerCase();
    if (!tags.includes(tag)) tags.push(tag);
  }

  // Priority
  const pr = take(state, /(?<=\s)(!!!|!!|!(?:low|medium|med|high|critical|urgent))(?=\s)/i);
  if (pr) {
    const key = pr[1].toLowerCase();
    if (key === '!!!' || key === '!critical' || key === '!urgent') priority = 'critical';
    else if (key === '!!' || key === '!high') priority = 'high';
    else if (key === '!low') priority = 'low';
    else priority = 'medium';
  }

  // Repeats ("every monday" also sets the first date)
  const everyDay = take(state, new RegExp(`\\bevery\\s+(${WEEKDAY_PATTERN})\\b`, 'i'));
  if (everyDay) {
    recurrence = 'weekly';
    due = nextWeekday(today, weekdayNumber(everyDay[1]));
  } else if (take(state, /\bevery\s+weekday\b|\bweekdays\b/i)) {
    recurrence = 'weekdays';
  } else if (take(state, /\bevery\s+day\b|\bdaily\b/i)) {
    recurrence = 'daily';
  } else if (take(state, /\bevery\s+week\b|\bweekly\b/i)) {
    recurrence = 'weekly';
  } else if (take(state, /\bevery\s+month\b|\bmonthly\b/i)) {
    recurrence = 'monthly';
  }

  // Dates (first match wins; a repeat's own date is kept if no explicit date is given)
  let m: RegExpMatchArray | null;
  const explicit: Date | null = (() => {
    if ((m = take(state, new RegExp(`${LEAD}\\b(\\d{4}-\\d{2}-\\d{2})\\b`, 'i')))) {
      const parsed = parseISO(m[1]);
      return isValid(parsed) ? parsed : null;
    }
    if (take(state, new RegExp(`${LEAD}\\b(?:today|tonight|tod)\\b`, 'i'))) return today;
    if (take(state, new RegExp(`${LEAD}\\b(?:tomorrow|tmrw|tmr)\\b`, 'i'))) return addDays(today, 1);
    if ((m = take(state, new RegExp(`${LEAD}\\bin\\s+(\\d{1,3})\\s+(day|days|week|weeks|month|months)\\b`, 'i')))) {
      const amount = Number(m[1]);
      const unit = m[2].toLowerCase();
      if (unit.startsWith('day')) return addDays(today, amount);
      if (unit.startsWith('week')) return addWeeks(today, amount);
      return addMonths(today, amount);
    }
    if (take(state, new RegExp(`${LEAD}\\bnext\\s+week\\b`, 'i'))) return weekdayOfNextWeek(today, 1);
    if (take(state, new RegExp(`${LEAD}\\bnext\\s+month\\b`, 'i'))) return addMonths(today, 1);
    if ((m = take(state, new RegExp(`${LEAD}\\bnext\\s+(${WEEKDAY_PATTERN})\\b`, 'i')))) {
      return weekdayOfNextWeek(today, weekdayNumber(m[1]));
    }
    if ((m = take(state, new RegExp(`${LEAD}\\b(?:this\\s+)?(${WEEKDAY_PATTERN})\\b`, 'i')))) {
      return nextWeekday(today, weekdayNumber(m[1]));
    }
    if ((m = take(state, new RegExp(`${LEAD}\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH_PATTERN})\\b`, 'i')))) {
      return dateFromMonthDay(today, monthIndex(m[2]), Number(m[1]));
    }
    if ((m = take(state, new RegExp(`${LEAD}\\b(${MONTH_PATTERN})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'i')))) {
      return dateFromMonthDay(today, monthIndex(m[1]), Number(m[2]));
    }
    return null;
  })();
  if (explicit) due = explicit;

  const cleaned = state.text
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s,;:\-–—]+|[\s,;:\-–—]+$/g, '')
    .trim();

  return {
    name: cleaned || input.trim(),
    dueDate: due ? iso(due) : null,
    priority,
    tags,
    recurrence,
  };
}
