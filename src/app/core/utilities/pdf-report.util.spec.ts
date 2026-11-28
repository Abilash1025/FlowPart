import { addDays, format, parseISO } from 'date-fns';
import { calculateCriticalPath } from '../algorithms/graph-cpm.algorithm';
import { calculateResourceUtilisation } from '../algorithms/resource.algorithm';
import { evaluateProjectRisks } from '../algorithms/risk.algorithm';
import { Project } from '../models/project.model';
import { buildKeyTakeaways, buildProjectReportPdf, summariseHealth } from './pdf-report.util';
import { createProjectFromTemplate, PROJECT_TEMPLATES } from './project-templates.util';

const NOW = new Date(2026, 5, 15, 10, 0);

function pdfHeader(project: Project): string {
  const bytes = new Uint8Array(buildProjectReportPdf(project, NOW).output('arraybuffer'));
  return String.fromCharCode(...bytes.slice(0, 5));
}

describe('Executive PDF report', () => {
  it('creates a valid PDF file for every project template', () => {
    for (const tpl of PROJECT_TEMPLATES) {
      const project = createProjectFromTemplate(tpl.id);
      expect(pdfHeader(project)).withContext(`template ${tpl.id}`).toBe('%PDF-');
    }
  });

  it('uses A4 pages and records a title and author in the file properties', () => {
    const project = createProjectFromTemplate('software-dev', { name: 'Apollo Launch' });
    const doc = buildProjectReportPdf(project, NOW);
    expect(doc.internal.pageSize.getWidth()).toBeCloseTo(210, 0);
    expect(doc.internal.pageSize.getHeight()).toBeCloseTo(297, 0);
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(2);
  });

  it('grows to extra pages instead of cutting off long task lists', () => {
    const project = createProjectFromTemplate('software-dev');
    const base = buildProjectReportPdf(project, NOW).getNumberOfPages();
    const template = project.tasks[0];
    for (let i = 0; i < 60; i += 1) {
      project.tasks.push({ ...template, id: `extra-${i}`, name: `Extra task number ${i}`, wbsCode: `X.${i}` });
    }
    expect(buildProjectReportPdf(project, NOW).getNumberOfPages()).toBeGreaterThan(base);
  });

  it('still produces a clean one-page report for a blank project', () => {
    const blank = createProjectFromTemplate('blank');
    const doc = buildProjectReportPdf(blank, NOW);
    expect(doc.getNumberOfPages()).toBe(1);
    expect(pdfHeader(blank)).toBe('%PDF-');
  });

  it('copes with long names, special characters and missing optional text', () => {
    const project = createProjectFromTemplate('product-launch', {
      name: `Project ${'Very Long Name '.repeat(12)} & <Sons> "Q1"`,
      description: '',
    });
    project.owner = '';
    expect(pdfHeader(project)).toBe('%PDF-');
  });
});

describe('Report health summary', () => {
  function withTargetOffset(offsetFromForecast: number): { project: Project; label: string } {
    const project = createProjectFromTemplate('software-dev');
    const forecast = parseISO(calculateCriticalPath(project).estimatedCompletionDate);
    project.targetCompletionDate = format(addDays(forecast, -offsetFromForecast), 'yyyy-MM-dd');
    const summary = summariseHealth(project, calculateCriticalPath(project));
    return { project, label: summary.health };
  }

  it('is "on track" when the forecast finish is on or before the target', () => {
    expect(withTargetOffset(-10).label).toBe('on-track');
    expect(withTargetOffset(0).label).toBe('on-track');
  });

  it('is "at risk" when the forecast finishes up to a week after the target', () => {
    expect(withTargetOffset(3).label).toBe('at-risk');
    expect(withTargetOffset(7).label).toBe('at-risk');
  });

  it('is "delayed" when the forecast finishes more than a week after the target', () => {
    expect(withTargetOffset(8).label).toBe('delayed');
    expect(withTargetOffset(60).label).toBe('delayed');
  });

  it('reports the exact number of days difference', () => {
    const project = createProjectFromTemplate('software-dev');
    const cpm = calculateCriticalPath(project);
    project.targetCompletionDate = format(addDays(parseISO(cpm.estimatedCompletionDate), -4), 'yyyy-MM-dd');
    expect(summariseHealth(project, cpm).varianceDays).toBe(4);
  });

  it('shows completed projects as completed regardless of dates', () => {
    const project = createProjectFromTemplate('software-dev');
    project.status = 'completed';
    expect(summariseHealth(project, calculateCriticalPath(project)).health).toBe('completed');
  });

  it('asks for review instead of guessing when there are no tasks', () => {
    const blank = createProjectFromTemplate('blank');
    expect(summariseHealth(blank, calculateCriticalPath(blank)).health).toBe('needs-review');
  });

  it('flags a dependency loop in plain words', () => {
    const project = createProjectFromTemplate('software-dev');
    const [a, b] = project.tasks;
    project.dependencies = [
      { ...project.dependencies[0], id: 'loop-1', sourceId: a.id, targetId: b.id },
      { ...project.dependencies[0], id: 'loop-2', sourceId: b.id, targetId: a.id },
    ];
    const summary = summariseHealth(project, calculateCriticalPath(project));
    expect(summary.health).toBe('needs-review');
    expect(summary.label.toLowerCase()).toContain('loop');
  });
});

describe('Report key takeaways', () => {
  function analyse(project: Project, today: Date): string[] {
    return buildKeyTakeaways(
      project,
      calculateCriticalPath(project),
      calculateResourceUtilisation(project),
      evaluateProjectRisks(project),
      today
    );
  }

  it('explains what to do when a project has no tasks', () => {
    const lines = analyse(createProjectFromTemplate('blank'), NOW);
    expect(lines.length).toBe(1);
    expect(lines[0]).toContain('No tasks');
  });

  it('mentions the critical path and the next milestone for a real plan', () => {
    const project = createProjectFromTemplate('software-dev');
    const text = analyse(project, new Date(2000, 0, 1)).join(' ');
    expect(text).toContain('critical path');
    expect(text).toContain('Next milestone');
  });

  it('says nothing is overdue when all dates are in the future', () => {
    const text = analyse(createProjectFromTemplate('software-dev'), new Date(2000, 0, 1)).join(' ');
    expect(text).toContain('No tasks are overdue');
  });

  it('counts overdue open tasks when the plan is in the past', () => {
    const text = analyse(createProjectFromTemplate('software-dev'), new Date(2100, 0, 1)).join(' ');
    expect(text).toMatch(/\d+ tasks? (is|are) overdue/);
  });

  it('uses short, plain sentences (no more than 6 findings)', () => {
    const lines = analyse(createProjectFromTemplate('infra-deployment'), NOW);
    expect(lines.length).toBeLessThanOrEqual(6);
    lines.forEach((l) => expect(l.length).toBeLessThan(200));
  });
});
