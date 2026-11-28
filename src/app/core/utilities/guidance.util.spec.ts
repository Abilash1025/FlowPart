import { routes } from '../../app.routes';
import {
  buildGettingStartedSteps,
  DEFAULT_PAGE_HELP,
  helpForUrl,
  PAGE_HELP,
} from './guidance.util';
import { createProjectFromTemplate } from './project-templates.util';

describe('Page help', () => {
  const pagePaths = routes
    .map((r) => r.path)
    .filter((p): p is string => !!p && p !== '**')
    .map((p) => `/${p}`);

  it('covers every page in the app so no screen is left without a guide', () => {
    expect(pagePaths.length).toBeGreaterThanOrEqual(12);
    for (const path of pagePaths) {
      expect(PAGE_HELP[path]).withContext(`help for ${path}`).toBeDefined();
    }
  });

  it('gives every page a summary and at least two clear steps', () => {
    for (const [path, help] of Object.entries(PAGE_HELP)) {
      expect(help.title.trim().length).withContext(`${path} title`).toBeGreaterThan(2);
      expect(help.summary.trim().length).withContext(`${path} summary`).toBeGreaterThan(20);
      expect(help.steps.length).withContext(`${path} steps`).toBeGreaterThanOrEqual(2);
      help.steps.forEach((s) => expect(s.trim().length).withContext(`${path} step`).toBeGreaterThan(10));
    }
  });

  it('avoids jargon in guidance text', () => {
    const banned = [/\bWBS\b/, /\bCPM\b/, /deterministic/i, /topological/i, /heuristic/i];
    for (const [path, help] of Object.entries(PAGE_HELP)) {
      const text = [help.title, help.summary, ...help.steps, help.tip ?? ''].join(' ');
      banned.forEach((rx) => expect(rx.test(text)).withContext(`${path} contains ${rx}`).toBeFalse());
    }
  });

  it('finds help for a URL and ignores query strings and fragments', () => {
    expect(helpForUrl('/timeline-planner?zoom=week#today')).toBe(PAGE_HELP['/timeline-planner']);
  });

  it('falls back to a welcome guide for unknown pages', () => {
    expect(helpForUrl('/not-a-page')).toBe(DEFAULT_PAGE_HELP);
    expect(helpForUrl('')).toBe(PAGE_HELP['/dashboard']);
  });
});

describe('Getting started checklist', () => {
  it('starts with nothing done and opens the create dialog first', () => {
    const steps = buildGettingStartedSteps({ project: null, scenarioCount: 0, lastBackupAt: null });
    expect(steps.every((s) => !s.done)).toBeTrue();
    expect(steps[0].route).toBeNull();
    expect(steps.map((s) => s.id)).toEqual([
      'create-project',
      'add-tasks',
      'link-tasks',
      'assign-team',
      'note-risks',
      'try-scenario',
      'save-backup',
    ]);
  });

  it('ticks steps only from real project data', () => {
    const project = createProjectFromTemplate('software-dev');
    const steps = buildGettingStartedSteps({ project, scenarioCount: 0, lastBackupAt: null });
    const byId = Object.fromEntries(steps.map((s) => [s.id, s.done]));
    expect(byId['create-project']).toBeTrue();
    expect(byId['add-tasks']).toBe(project.tasks.length >= 3);
    expect(byId['link-tasks']).toBe(project.dependencies.length > 0);
    expect(byId['assign-team']).toBe(project.tasks.some((t) => t.assignedResourceIds.length > 0));
    expect(byId['note-risks']).toBe(project.risks.length > 0);
    expect(byId['try-scenario']).toBeFalse();
    expect(byId['save-backup']).toBeFalse();
  });

  it('un-ticks task steps when the project is blank', () => {
    const blank = createProjectFromTemplate('blank');
    const steps = buildGettingStartedSteps({ project: blank, scenarioCount: 0, lastBackupAt: null });
    const byId = Object.fromEntries(steps.map((s) => [s.id, s.done]));
    expect(byId['create-project']).toBeTrue();
    expect(byId['add-tasks']).toBeFalse();
    expect(byId['link-tasks']).toBeFalse();
  });

  it('completes the scenario and backup steps from their own data', () => {
    const project = createProjectFromTemplate('software-dev');
    const steps = buildGettingStartedSteps({ project, scenarioCount: 2, lastBackupAt: '2026-01-01T00:00:00Z' });
    expect(steps.find((s) => s.id === 'try-scenario')?.done).toBeTrue();
    expect(steps.find((s) => s.id === 'save-backup')?.done).toBeTrue();
  });

  it('sends each unfinished step to a page that exists', () => {
    const known = new Set(routes.map((r) => `/${r.path}`));
    const steps = buildGettingStartedSteps({ project: null, scenarioCount: 0, lastBackupAt: null });
    steps.filter((s) => s.route !== null).forEach((s) => expect(known.has(s.route as string)).withContext(s.id).toBeTrue());
  });

  it('writes every step in plain language with a clear button label', () => {
    const steps = buildGettingStartedSteps({ project: null, scenarioCount: 0, lastBackupAt: null });
    steps.forEach((s) => {
      expect(s.title.length).toBeGreaterThan(5);
      expect(s.description.length).toBeGreaterThan(15);
      expect(s.actionLabel.length).toBeGreaterThan(3);
    });
  });
});
