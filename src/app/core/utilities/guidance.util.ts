import { Project } from '../models/project.model';

export interface PageHelp {
  title: string;
  /** One sentence, no jargon: what is this page for? */
  summary: string;
  /** Short numbered steps for first-time users. */
  steps: string[];
  /** Optional extra hint. */
  tip?: string;
}

export const DEFAULT_PAGE_HELP: PageHelp = {
  title: 'Welcome to FlowPart',
  summary: 'Plan a project, see how the pieces connect, and share a clear report. Everything stays in your browser.',
  steps: [
    'Create a project from a ready-made template, or start blank.',
    'Open a page from the left menu. Each page has a Help button for a short guide.',
    'Use Export in the top bar to download a PDF report or a backup.',
  ],
};

/** Plain-language guidance for each page, keyed by route path. */
export const PAGE_HELP: Record<string, PageHelp> = {
  '/today': {
    title: 'Today',
    summary: 'See what to do today, what is overdue, and how your week is going.',
    steps: [
      'Type a task in the box and press Enter. Words like "friday" or "tomorrow" set the date for you.',
      'Tick the circle to finish a task, or click a task to add steps, notes and a repeat.',
      'Use the focus timer to work for 25 minutes, then rest for 5.',
    ],
    tip: 'No date means the task is due today. Add "!high" for a high priority or "#course" for a tag.',
  },
  '/my-tasks': {
    title: 'My Tasks',
    summary: 'Every task from every project in one place, as a list, a board, a month calendar or a week.',
    steps: [
      'Pick List, Board, Calendar or Week at the top right.',
      'On the Board, drag a card to To do, Doing or Done. On the Calendar or Week, drag a task to another day.',
      'Search, or filter by project or tag, to find what you need.',
    ],
    tip: 'Tasks that repeat create the next one automatically when you finish them.',
  },
  '/dashboard': {
    title: 'Dashboard',
    summary: 'Your whole portfolio at a glance: what is on track, what is late, and what is coming next.',
    steps: [
      'Check the big numbers at the top for a quick health check.',
      'Click a project card to make it the active project.',
      'Use the buttons on a card to jump straight to its diagram, timeline or critical path.',
    ],
    tip: 'Finish the Getting started checklist to unlock every feature.',
  },
  '/projects': {
    title: 'Projects and tasks',
    summary: 'Create projects and manage their phases, tasks, milestones, team and risks in one place.',
    steps: [
      'Click New Project to create a project from a template.',
      'Add phases, then add tasks with start and due dates.',
      'Mark tasks as in progress or completed as work happens.',
    ],
    tip: 'Changes save automatically. Use Undo in the top bar if you make a mistake.',
  },
  '/visual-workspace': {
    title: 'Visual workspace',
    summary: 'See your project as a diagram. Boxes are tasks and milestones, arrows show what depends on what.',
    steps: [
      'Drag boxes to move them. Scroll to zoom, drag the background to pan.',
      'Pick the Connect tool, then click two boxes to draw an arrow between them.',
      'Click Auto-Layout to tidy everything up in one click.',
    ],
    tip: 'Export as PNG or SVG to drop the diagram into a slide or document.',
  },
  '/lifecycle-manager': {
    title: 'Lifecycle manager',
    summary: 'Pick the stages your project moves through (for example Plan, Build, Test, Release) and set the checks between them.',
    steps: [
      'Choose a standard lifecycle or build your own stages.',
      'Set the approval checks and owner for each stage.',
      'Export the lifecycle as a PNG or SVG picture for your team.',
    ],
  },
  '/timeline-planner': {
    title: 'Timeline planner',
    summary: 'A calendar view of every task as a bar. Longer bars take more days.',
    steps: [
      'Drag a bar to move a task. Drag its edge to change the length.',
      'Switch between Day, Week, Month and Quarter zoom.',
      'Red bars are on the critical path: delays there move your finish date.',
    ],
    tip: 'The red line marks today.',
  },
  '/dependency-explorer': {
    title: 'Dependency explorer',
    summary: 'Find out which tasks decide your finish date, and what happens if one slips.',
    steps: [
      'Look at the Critical path: these tasks have no spare time.',
      'Pick a task and enter a delay to see which other tasks and milestones move.',
      'Fix any warnings about loops or broken links.',
    ],
  },
  '/scenario-lab': {
    title: 'Scenario lab',
    summary: 'Ask what-if questions safely. Your real plan never changes unless you choose to apply a scenario.',
    steps: [
      'Create a scenario, for example "Testing takes 5 days longer".',
      'Run it and compare the new finish date with your plan.',
      'If you like the result, promote it to become the new plan.',
    ],
  },
  '/resource-planner': {
    title: 'Resource planner',
    summary: 'See who is overloaded and who has spare time, week by week.',
    steps: [
      'Use Add Resource to add a team member and set their weekly hours.',
      'Give people tasks from the Projects page.',
      'Red cells in the heatmap mean someone has more work than time.',
    ],
  },
  '/risk-analysis': {
    title: 'Risk analysis',
    summary: 'Write down what could go wrong and rank it by how likely and how damaging it is.',
    steps: [
      'Add a risk, then rate its probability and impact.',
      'Write what you will do to reduce it.',
      'Check the matrix: top-right squares need attention first.',
    ],
  },
  '/process-intelligence': {
    title: 'Process intelligence',
    summary: 'Upload a spreadsheet of past work (a CSV file) to find where things get stuck.',
    steps: [
      'Download the sample CSV to see the format.',
      'Upload your file and match your columns to Case, Activity and Time.',
      'Read the bottleneck list: the slowest steps appear first.',
    ],
  },
  '/reports': {
    title: 'Reports and backups',
    summary: 'Create polished files to share: PDF report, spreadsheets and diagram images.',
    steps: [
      'Use the PDF button for a ready-to-send executive report.',
      'Use the CSV buttons to open task, risk or resource lists in Excel.',
      'Download a full backup now and then. Your data lives only in this browser.',
    ],
  },
  '/help': {
    title: 'How FlowPart works',
    summary: 'Short animated lessons that show each part of FlowPart in action.',
    steps: [
      'Pick a lesson on the left to watch it play. Use Pause or Replay if you want a second look.',
      'Press Play the whole tour to see every lesson in order without clicking.',
      'Press the button under a lesson to try that feature for real.',
    ],
    tip: 'Use the left and right arrow keys to move between lessons.',
  },
  '/more': {
    title: 'More',
    summary: 'A phone-friendly menu for the screens that are not in the bottom tabs.',
    steps: [
      'Open Plan for the dashboard, timeline and lifecycle tools.',
      'Open Insights for dependencies, scenarios, people, risks and process tools.',
      'Open Share and settings for reports, How it works, and backups.',
    ],
  },
  '/settings': {
    title: 'Settings',
    summary: 'See how much space your projects use, restore a backup, or clear local data.',
    steps: [
      'Use Download Full Backup to save everything to a file.',
      'Use Restore Backup JSON to load a backup file back in.',
      'Reset Local Database erases everything and cannot be undone. Download a backup first.',
    ],
  },
};

/** Returns help for a router URL, ignoring query strings and fragments. */
export function helpForUrl(url: string): PageHelp {
  const clean = (url || '/today').split('?')[0].split('#')[0];
  return PAGE_HELP[clean] ?? DEFAULT_PAGE_HELP;
}

export interface GettingStartedStep {
  id: string;
  title: string;
  description: string;
  done: boolean;
  /** Route to open, or null when the action is opening the "create project" dialog. */
  route: string | null;
  actionLabel: string;
}

export interface GettingStartedInput {
  project: Project | null;
  scenarioCount: number;
  lastBackupAt: string | null;
}

/**
 * Builds the dashboard checklist from real data, so a step is only ticked when
 * the user has actually done it.
 */
export function buildGettingStartedSteps(input: GettingStartedInput): GettingStartedStep[] {
  const p = input.project;
  const hasAssignee = !!p && p.tasks.some((t) => t.assignedResourceIds.length > 0);
  return [
    {
      id: 'create-project',
      title: 'Create a project',
      description: 'Start from a template. It comes with phases, tasks and risks you can edit.',
      done: !!p,
      route: null,
      actionLabel: 'Create project',
    },
    {
      id: 'add-tasks',
      title: 'Add your tasks',
      description: 'Add at least 3 tasks with start and due dates.',
      done: !!p && p.tasks.length >= 3,
      route: '/projects',
      actionLabel: 'Open tasks',
    },
    {
      id: 'link-tasks',
      title: 'Link tasks that depend on each other',
      description: 'Draw arrows so FlowPart can work out your critical path.',
      done: !!p && p.dependencies.length > 0,
      route: '/visual-workspace',
      actionLabel: 'Open diagram',
    },
    {
      id: 'assign-team',
      title: 'Assign people to tasks',
      description: 'Add team members, then give each task an owner.',
      done: hasAssignee,
      route: '/resource-planner',
      actionLabel: 'Open team',
    },
    {
      id: 'note-risks',
      title: 'Note what could go wrong',
      description: 'Add at least one risk and how you will handle it.',
      done: !!p && p.risks.length > 0,
      route: '/risk-analysis',
      actionLabel: 'Open risks',
    },
    {
      id: 'try-scenario',
      title: 'Try a what-if scenario',
      description: 'See the effect of a delay without touching your real plan.',
      done: input.scenarioCount > 0,
      route: '/scenario-lab',
      actionLabel: 'Open scenario lab',
    },
    {
      id: 'save-backup',
      title: 'Download a backup',
      description: 'Your data lives in this browser only. A backup file keeps it safe.',
      done: !!input.lastBackupAt,
      route: '/reports',
      actionLabel: 'Open reports',
    },
  ];
}
