import { addDays, format } from 'date-fns';
import { v4 as uuidv4 } from 'uuid';
import {
  PriorityLevel,
  Project,
  ProjectCategory,
  ProjectPhase,
  ProjectTask,
  RecurrenceRule,
} from '../models/project.model';

export type TemplateAudience = 'student' | 'work' | 'project' | 'blank';

interface SimpleTaskSpec {
  name: string;
  /** Days after the start date. */
  day: number;
  priority?: PriorityLevel;
  tags?: string[];
  repeat?: RecurrenceRule;
  steps?: string[];
  /** Index of the phase this task belongs to. */
  phase: number;
  /** The last task of the plan is also shown as a milestone. */
  milestone?: boolean;
}

interface SimpleTemplateSpec {
  id: string;
  name: string;
  audience: Exclude<TemplateAudience, 'project' | 'blank'>;
  icon: string;
  summary: string;
  highlights: string[];
  description: string;
  tags: string[];
  phases: { name: string; from: number; to: number; color: string }[];
  tasks: SimpleTaskSpec[];
}

const SIMPLE_TEMPLATES: SimpleTemplateSpec[] = [
  {
    id: 'student-exam-prep',
    name: 'Exam Preparation',
    audience: 'student',
    icon: 'graduation-cap',
    summary: 'A two-week study plan: gather material, study one topic at a time, practise past papers and revise.',
    highlights: ['15 days', 'Study blocks', 'Past papers'],
    description: 'Study plan that builds up to exam day with practice papers and revision.',
    tags: ['exam', 'study'],
    phases: [
      { name: 'Get ready', from: 0, to: 1, color: '#4776A8' },
      { name: 'Study', from: 2, to: 11, color: '#4F0606' },
      { name: 'Revise and sit the exam', from: 12, to: 15, color: '#26845B' },
    ],
    tasks: [
      { name: 'Collect syllabus, notes and past papers', day: 0, phase: 0, priority: 'high' },
      { name: 'List every topic and rate how confident you feel', day: 1, phase: 0 },
      { name: 'Study topic 1', day: 3, phase: 1, steps: ['Read notes', 'Write a one-page summary', 'Test yourself'] },
      { name: 'Study topic 2', day: 5, phase: 1, steps: ['Read notes', 'Write a one-page summary', 'Test yourself'] },
      { name: 'Study topic 3', day: 7, phase: 1, steps: ['Read notes', 'Write a one-page summary', 'Test yourself'] },
      { name: 'Do a past paper under timed conditions', day: 9, phase: 1, priority: 'high' },
      { name: 'Review the questions you got wrong', day: 11, phase: 1 },
      { name: 'Do a second past paper', day: 12, phase: 2, priority: 'high' },
      { name: 'Final revision of weak topics', day: 14, phase: 2, priority: 'high' },
      { name: 'Exam day: pack your bag the night before', day: 15, phase: 2, priority: 'critical', milestone: true },
    ],
  },
  {
    id: 'student-assignment',
    name: 'Assignment or Essay',
    audience: 'student',
    icon: 'pencil-line',
    summary: 'Break a big assignment into small steps: understand it, research, outline, draft, revise and submit.',
    highlights: ['14 days', 'Draft and revise', 'Submit on time'],
    description: 'Step-by-step plan for an assignment, essay or report.',
    tags: ['assignment'],
    phases: [
      { name: 'Plan', from: 0, to: 4, color: '#4776A8' },
      { name: 'Write', from: 5, to: 10, color: '#4F0606' },
      { name: 'Finish', from: 11, to: 13, color: '#26845B' },
    ],
    tasks: [
      { name: 'Read the question and the marking guide', day: 0, phase: 0, priority: 'high' },
      { name: 'Find and save 5 good sources', day: 2, phase: 0, steps: ['Search library or online', 'Save links', 'Note key quotes'] },
      { name: 'Write an outline with headings', day: 4, phase: 0 },
      { name: 'Write the first draft', day: 8, phase: 1, priority: 'high', steps: ['Introduction', 'Main sections', 'Conclusion'] },
      { name: 'Ask a friend or tutor for feedback', day: 10, phase: 1 },
      { name: 'Revise using the feedback', day: 11, phase: 2 },
      { name: 'Check references and formatting', day: 12, phase: 2 },
      { name: 'Proofread and submit', day: 13, phase: 2, priority: 'critical', milestone: true },
    ],
  },
  {
    id: 'student-semester',
    name: 'Semester Planner',
    audience: 'student',
    icon: 'calendar-range',
    summary: 'Keep a whole term under control: weekly routines plus the big deadlines for each course.',
    highlights: ['Weekly habits', 'Deadlines', '12 weeks'],
    description: 'Weekly routines and key deadlines for a term.',
    tags: ['semester'],
    phases: [
      { name: 'Set up', from: 0, to: 6, color: '#4776A8' },
      { name: 'Term time', from: 7, to: 70, color: '#4F0606' },
      { name: 'Finals', from: 71, to: 84, color: '#26845B' },
    ],
    tasks: [
      { name: 'Add all course deadlines from your syllabi', day: 1, phase: 0, priority: 'high' },
      { name: 'Plan the week ahead', day: 6, phase: 0, repeat: 'weekly', tags: ['routine'] },
      { name: 'Review this week’s notes', day: 5, phase: 1, repeat: 'weekly', tags: ['routine'] },
      { name: 'Assignment 1 due', day: 21, phase: 1, priority: 'high' },
      { name: 'Midterm exam', day: 35, phase: 1, priority: 'critical' },
      { name: 'Assignment 2 due', day: 49, phase: 1, priority: 'high' },
      { name: 'Group project presentation', day: 63, phase: 1, priority: 'high' },
      { name: 'Start final exam revision', day: 71, phase: 2, priority: 'high' },
      { name: 'Final exams finish', day: 84, phase: 2, priority: 'critical', milestone: true },
    ],
  },
  {
    id: 'work-weekly-plan',
    name: 'My Work Week',
    audience: 'work',
    icon: 'calendar-check',
    summary: 'Plan the week on Monday, clear the daily basics, and wrap up with a status update on Friday.',
    highlights: ['Weekly routine', 'Daily basics', 'Friday wrap-up'],
    description: 'A repeatable weekly routine for focused work.',
    tags: ['work'],
    phases: [{ name: 'This week', from: 0, to: 6, color: '#4F0606' }],
    tasks: [
      { name: 'Plan the week: pick your top 3 outcomes', day: 0, phase: 0, priority: 'high', repeat: 'weekly' },
      { name: 'Reply to important emails and messages', day: 0, phase: 0, repeat: 'weekdays' },
      { name: 'Work on top priority #1', day: 1, phase: 0, priority: 'high' },
      { name: 'Work on top priority #2', day: 2, phase: 0, priority: 'high' },
      { name: 'Prepare for next week’s meetings', day: 3, phase: 0 },
      { name: 'Send your weekly status update', day: 4, phase: 0, priority: 'high', repeat: 'weekly', milestone: true },
      { name: 'Tidy your inbox and to-do list', day: 4, phase: 0, repeat: 'weekly' },
    ],
  },
  {
    id: 'work-meeting-followups',
    name: 'Meeting Follow-ups',
    audience: 'work',
    icon: 'messages-square',
    summary: 'Never lose an action item: send notes, share owners, chase blockers and book the next meeting.',
    highlights: ['Notes sent', 'Owners clear', 'Next steps'],
    description: 'Follow-up tasks after an important meeting.',
    tags: ['meeting'],
    phases: [{ name: 'After the meeting', from: 0, to: 7, color: '#4776A8' }],
    tasks: [
      { name: 'Send meeting notes to everyone', day: 0, phase: 0, priority: 'high' },
      { name: 'Share action items with an owner and a date for each', day: 1, phase: 0, priority: 'high' },
      { name: 'Follow up on anything blocking progress', day: 3, phase: 0 },
      { name: 'Book the next meeting', day: 4, phase: 0 },
      { name: 'Check progress on action items', day: 7, phase: 0, priority: 'high', milestone: true },
    ],
  },
  {
    id: 'work-job-search',
    name: 'Job Search',
    audience: 'work',
    icon: 'briefcase-business',
    summary: 'Stay organised while applying: polish your CV, apply every week, reach out and prepare for interviews.',
    highlights: ['Weekly applications', 'Networking', 'Interview prep'],
    description: 'A steady plan for finding your next role.',
    tags: ['career'],
    phases: [
      { name: 'Prepare', from: 0, to: 3, color: '#4776A8' },
      { name: 'Apply and connect', from: 4, to: 14, color: '#4F0606' },
    ],
    tasks: [
      { name: 'Update your CV', day: 0, phase: 0, priority: 'high', steps: ['Add recent work', 'Check spelling', 'Save as PDF'] },
      { name: 'Write a cover letter you can adapt', day: 1, phase: 0 },
      { name: 'List 10 companies you would love to work for', day: 2, phase: 0 },
      { name: 'Apply to 3 jobs', day: 4, phase: 1, priority: 'high', repeat: 'weekly' },
      { name: 'Message 2 people in your network', day: 5, phase: 1, repeat: 'weekly' },
      { name: 'Practise common interview questions', day: 7, phase: 1 },
      { name: 'Follow up on earlier applications', day: 10, phase: 1, priority: 'high', milestone: true },
    ],
  },
];

export const SIMPLE_TEMPLATE_META = SIMPLE_TEMPLATES.map((t) => ({
  id: t.id,
  name: t.name,
  category: 'General Project' as ProjectCategory,
  summary: t.summary,
  icon: t.icon,
  highlights: t.highlights,
  audience: t.audience as TemplateAudience,
}));

export function isSimpleTemplate(templateId: string): boolean {
  return SIMPLE_TEMPLATES.some((t) => t.id === templateId);
}

function iso(base: Date, days: number): string {
  return format(addDays(base, days), 'yyyy-MM-dd');
}

/** Fills a blank project with the tasks, phases and milestone of a simple template. */
export function populateSimpleTemplate(project: Project, templateId: string, base: Date, descriptionOverride?: string): Project {
  const spec = SIMPLE_TEMPLATES.find((t) => t.id === templateId);
  if (!spec) return project;

  const phases: ProjectPhase[] = spec.phases.map((p, index) => ({
    id: uuidv4(),
    name: p.name,
    description: '',
    order: index + 1,
    startDate: iso(base, p.from),
    endDate: iso(base, p.to),
    color: p.color,
    completionPercentage: 0,
  }));

  const tasks: ProjectTask[] = spec.tasks.map((t) => ({
    id: uuidv4(),
    phaseId: phases[t.phase]?.id,
    name: t.name,
    description: '',
    status: 'todo',
    priority: t.priority ?? 'medium',
    startDate: iso(base, t.day),
    dueDate: iso(base, t.day),
    durationDays: 1,
    assignedResourceIds: [],
    allocationPercent: 100,
    completionPercentage: 0,
    tags: [...(t.tags ?? [])],
    subtasks: (t.steps ?? []).map((title) => ({ id: uuidv4(), title, done: false })),
    recurrence: t.repeat ?? 'none',
  }));

  const lastDay = Math.max(...spec.tasks.map((t) => t.day));
  const milestoneTask = tasks[spec.tasks.findIndex((t) => t.milestone)];

  return {
    ...project,
    description: descriptionOverride?.trim() || spec.description,
    category: 'General Project',
    startDate: iso(base, 0),
    targetCompletionDate: iso(base, lastDay),
    status: 'active',
    tags: [...spec.tags],
    phases,
    tasks,
    milestones: milestoneTask
      ? [
          {
            id: uuidv4(),
            phaseId: milestoneTask.phaseId,
            name: milestoneTask.name,
            description: '',
            targetDate: milestoneTask.dueDate,
            completed: false,
            linkedTaskIds: [milestoneTask.id],
          },
        ]
      : [],
  };
}
