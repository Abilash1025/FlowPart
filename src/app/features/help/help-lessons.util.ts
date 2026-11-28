/** The animated picture shown for a lesson. */
export type DemoKind =
  | 'type'
  | 'tick'
  | 'today'
  | 'board'
  | 'calendar'
  | 'focus'
  | 'starters'
  | 'modes'
  | 'backup'
  | 'timeline';

export interface HelpLesson {
  id: string;
  title: string;
  /** One friendly sentence about what the lesson shows. */
  summary: string;
  steps: string[];
  tip?: string;
  demo: DemoKind;
  /** Page to open for "Try it now". */
  tryRoute: string;
  tryLabel: string;
  /** Advanced lessons cover the planning tools that Simple mode hides. */
  advanced: boolean;
}

/** How long the guided tour stays on each lesson. */
export const TOUR_SECONDS = 10;

export const HELP_LESSONS: HelpLesson[] = [
  {
    id: 'add-tasks',
    title: 'Add a task by typing',
    summary: 'Write the task the way you would say it. FlowPart finds the date, priority and tags for you.',
    steps: [
      'Click the box at the top of Today or My Tasks and type, for example: Read chapter 4 friday !high #biology',
      'Watch the small labels under the box. They show the date, priority and tag it understood.',
      'Press Enter. The task appears in your list straight away.',
    ],
    tip: 'No date means the task is due today. Words like tomorrow, next monday or in 3 days all work.',
    demo: 'type',
    tryRoute: '/today',
    tryLabel: 'Add a task on Today',
    advanced: false,
  },
  {
    id: 'finish-tasks',
    title: 'Tick it off, and repeat it',
    summary: 'Finish a task with one click. Tasks that repeat create the next one for you.',
    steps: [
      'Click the circle on the left of a task to mark it done.',
      'Type "every friday" or "daily" when you add a task, or pick Repeat in the task panel, and the next copy appears when you finish this one.',
      'Made a mistake? Press Ctrl + Z or use Undo in the top bar.',
    ],
    tip: 'Click a task name to open its panel: add steps, notes, a new date or tags. It saves as you type.',
    demo: 'tick',
    tryRoute: '/my-tasks',
    tryLabel: 'Open My Tasks',
    advanced: false,
  },
  {
    id: 'today',
    title: 'Your day on one screen',
    summary: 'Today shows what is late, what is due now and what is coming, plus how your week is going.',
    steps: [
      'Overdue tasks sit at the top so nothing slips by.',
      'Below that you see today, then the next 7 days.',
      'The Your week card shows how much you finished and your day streak.',
    ],
    tip: 'Tasks from every project show up here, so you never have to hunt for them.',
    demo: 'today',
    tryRoute: '/today',
    tryLabel: 'Go to Today',
    advanced: false,
  },
  {
    id: 'board',
    title: 'See it as a board',
    summary: 'Drag cards between To do, Doing and Done to show how far each task has come.',
    steps: [
      'Open My Tasks and choose Board at the top right.',
      'Drag a card to the next column when you start or finish it.',
      'Cards dropped in Done are ticked off automatically.',
    ],
    tip: 'Prefer the keyboard? Click a card and change Progress in the task panel instead.',
    demo: 'board',
    tryRoute: '/my-tasks',
    tryLabel: 'Open the board',
    advanced: false,
  },
  {
    id: 'calendar',
    title: 'Plan on a calendar',
    summary: 'Move a task to another day by dragging it. Use Calendar for the month and Week for a closer look.',
    steps: [
      'Open My Tasks and choose Calendar or Week.',
      'Drag a task onto another day to change its due date.',
      'Use the arrows to move between months or weeks, and Today to jump back.',
    ],
    demo: 'calendar',
    tryRoute: '/my-tasks',
    tryLabel: 'Open the calendar',
    advanced: false,
  },
  {
    id: 'focus',
    title: 'Focus for 25 minutes',
    summary: 'The focus timer helps you work in short, calm bursts with a break in between.',
    steps: [
      'On Today, choose what you are working on, then press Start.',
      'Work until the ring fills. You will see a message when 25 minutes are up.',
      'Take the 5 minute break. The timer counts how many sessions you finished today.',
    ],
    tip: 'Pause or Reset any time. Nothing is lost if you stop early.',
    demo: 'focus',
    tryRoute: '/today',
    tryLabel: 'Start a focus session',
    advanced: false,
  },
  {
    id: 'starters',
    title: 'Start from a ready-made plan',
    summary: 'Pick a plan for studying, work or a full project and get a list of tasks in seconds.',
    steps: [
      'Press New Project or choose a starter plan on an empty Today screen.',
      'Pick a group: For students, For work or Full projects, then choose a plan.',
      'Press Create project. Change, add or delete any task afterwards.',
    ],
    tip: 'Plans for students and work start today, so every date is already useful.',
    demo: 'starters',
    tryRoute: '/projects',
    tryLabel: 'Open Projects',
    advanced: false,
  },
  {
    id: 'modes',
    title: 'Simple or Advanced',
    summary: 'Simple shows only the everyday tools. Advanced adds timelines, risks, scenarios and more.',
    steps: [
      'Find the Simple and Advanced switch at the bottom of the left menu.',
      'Switch to Advanced when you want deeper planning tools.',
      'Switch back any time. Nothing you made is ever deleted.',
    ],
    tip: 'You can also change this in Settings under How you use FlowPart.',
    demo: 'modes',
    tryRoute: '/settings',
    tryLabel: 'Open Settings',
    advanced: false,
  },
  {
    id: 'backup',
    title: 'Keep your work safe',
    summary: 'Everything is saved inside this browser. Download a backup file now and then, and make reports to share.',
    steps: [
      'Open Reports and choose Download backup to save one file with everything in it.',
      'Use the PDF, spreadsheet and image buttons to share your plan with others.',
      'To restore, open Settings and choose your backup file.',
    ],
    tip: 'Clearing your browser data erases FlowPart too, so keep a recent backup.',
    demo: 'backup',
    tryRoute: '/reports',
    tryLabel: 'Open Reports',
    advanced: false,
  },
  {
    id: 'timeline',
    title: 'Timeline and critical path',
    summary: 'For bigger projects, see every task as a bar on a calendar and which tasks decide your finish date.',
    steps: [
      'Open Timeline Planner to see tasks as bars from start date to due date.',
      'Drag a bar to move it, or drag its edge to make it longer or shorter.',
      'The dark red bars are the critical path. If one slips, the whole project finishes later.',
    ],
    tip: 'Dependency Explorer lists these tasks and shows how much spare time the others have.',
    demo: 'timeline',
    tryRoute: '/timeline-planner',
    tryLabel: 'Open Timeline Planner',
    advanced: true,
  },
];

export function nextLessonIndex(index: number, total: number): number {
  return total <= 0 ? 0 : (index + 1) % total;
}

export function previousLessonIndex(index: number, total: number): number {
  return total <= 0 ? 0 : (index - 1 + total) % total;
}

/** Keeps a requested lesson number inside the list. */
export function clampLessonIndex(index: number, total: number): number {
  if (total <= 0 || !Number.isFinite(index)) return 0;
  return Math.min(Math.max(Math.trunc(index), 0), total - 1);
}
