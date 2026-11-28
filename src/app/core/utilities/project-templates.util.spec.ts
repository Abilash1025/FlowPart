import { addDays, format, isValid, parseISO } from 'date-fns';
import { calculateCriticalPath } from '../algorithms/graph-cpm.algorithm';
import { createProjectFromTemplate, generateSampleProcessCsv, PROJECT_TEMPLATES } from './project-templates.util';

describe('Project templates', () => {
  const ready = PROJECT_TEMPLATES.filter((t) => t.id !== 'blank');

  it('offers templates for students, working people and project managers, plus a blank one', () => {
    expect(ready.filter((t) => t.audience === 'student').length).toBeGreaterThanOrEqual(3);
    expect(ready.filter((t) => t.audience === 'work').length).toBeGreaterThanOrEqual(3);
    expect(ready.filter((t) => t.audience === 'project').length).toBeGreaterThanOrEqual(5);
    expect(PROJECT_TEMPLATES.some((t) => t.id === 'blank')).toBeTrue();
  });

  for (const tpl of PROJECT_TEMPLATES) {
    describe(`"${tpl.name}"`, () => {
      const project = createProjectFromTemplate(tpl.id);
      const isBlank = tpl.id === 'blank';

      it('has a name, an owner and valid start and target dates', () => {
        expect(project.name.trim().length).toBeGreaterThan(2);
        expect(project.owner.trim().length).toBeGreaterThan(0);
        expect(isValid(parseISO(project.startDate))).toBeTrue();
        expect(isValid(parseISO(project.targetCompletionDate))).toBeTrue();
        expect(project.targetCompletionDate >= project.startDate).toBeTrue();
      });

      it('has unique ids across tasks, phases, milestones, resources and risks', () => {
        const ids = [
          ...project.tasks.map((t) => t.id),
          ...project.phases.map((p) => p.id),
          ...project.milestones.map((m) => m.id),
          ...project.resources.map((r) => r.id),
          ...project.risks.map((r) => r.id),
        ];
        expect(new Set(ids).size).toBe(ids.length);
      });

      if (isBlank) {
        it('starts empty so people can build from scratch', () => {
          expect(project.tasks.length).toBe(0);
          expect(project.dependencies.length).toBe(0);
        });
        return;
      }

      if (tpl.audience === 'student' || tpl.audience === 'work') {
        it('is a simple personal plan: phases, 5+ small tasks, a milestone and a plain-language summary', () => {
          expect(project.phases.length).toBeGreaterThanOrEqual(1);
          expect(project.tasks.length).toBeGreaterThanOrEqual(5);
          expect(project.milestones.length).toBe(1);
          expect(tpl.summary.length).toBeGreaterThan(30);
        });

        it('starts today so the first tasks appear on the Today screen', () => {
          expect(project.startDate).toBe(format(new Date(), 'yyyy-MM-dd'));
          expect(project.tasks.some((t) => t.dueDate <= format(addDays(new Date(), 2), 'yyyy-MM-dd'))).toBeTrue();
        });

        it('has valid tasks: one-day tasks, no dependency loops, a working forecast', () => {
          project.tasks.forEach((t) => {
            expect(t.durationDays).toBe(1);
            expect(t.dueDate >= t.startDate).toBeTrue();
            expect(['none', 'daily', 'weekdays', 'weekly', 'monthly']).toContain(t.recurrence as string);
          });
          const cpm = calculateCriticalPath(project);
          expect(cpm.hasCycle).toBeFalse();
          expect(isValid(parseISO(cpm.estimatedCompletionDate))).toBeTrue();
        });

        it('writes steps for study and writing tasks', () => {
          if (tpl.id === 'student-exam-prep' || tpl.id === 'student-assignment' || tpl.id === 'work-job-search') {
            expect(project.tasks.some((t) => (t.subtasks ?? []).length > 0)).toBeTrue();
          }
        });

        it('has a visual workspace diagram so the Advanced view is not empty', () => {
          expect(project.workspace.nodes.length).toBeGreaterThan(0);
        });
        return;
      }
      it('contains phases, tasks, milestones, a team and risks to explore', () => {
        expect(project.phases.length).toBeGreaterThanOrEqual(3);
        expect(project.tasks.length).toBeGreaterThanOrEqual(6);
        expect(project.milestones.length).toBeGreaterThanOrEqual(1);
        expect(project.resources.length).toBeGreaterThanOrEqual(2);
        expect(project.risks.length).toBeGreaterThanOrEqual(1);
      });

      it('has well-formed tasks (valid dates, due after start, progress 0-100, known phase)', () => {
        const phaseIds = new Set(project.phases.map((p) => p.id));
        for (const t of project.tasks) {
          expect(isValid(parseISO(t.startDate))).withContext(t.name).toBeTrue();
          expect(isValid(parseISO(t.dueDate))).withContext(t.name).toBeTrue();
          expect(t.dueDate >= t.startDate).withContext(`${t.name} due >= start`).toBeTrue();
          expect(t.completionPercentage).withContext(t.name).toBeGreaterThanOrEqual(0);
          expect(t.completionPercentage).withContext(t.name).toBeLessThanOrEqual(100);
          expect(t.durationDays).withContext(t.name).toBeGreaterThan(0);
          if (t.phaseId) expect(phaseIds.has(t.phaseId)).withContext(`${t.name} phase`).toBeTrue();
        }
      });

      it('links tasks only to tasks that exist and has no circular dependencies', () => {
        const taskIds = new Set(project.tasks.map((t) => t.id));
        for (const d of project.dependencies) {
          expect(taskIds.has(d.sourceId) || project.milestones.some((m) => m.id === d.sourceId)).toBeTrue();
          expect(taskIds.has(d.targetId) || project.milestones.some((m) => m.id === d.targetId)).toBeTrue();
        }
        const cpm = calculateCriticalPath(project);
        expect(cpm.hasCycle).toBeFalse();
        expect(cpm.valid).toBeTrue();
      });

      it('produces a finish-date forecast and a non-empty critical path', () => {
        const cpm = calculateCriticalPath(project);
        expect(isValid(parseISO(cpm.estimatedCompletionDate))).toBeTrue();
        expect(cpm.totalDurationDays).toBeGreaterThan(0);
        expect(cpm.criticalNodeIds.length).toBeGreaterThan(0);
      });

      it('assigns every risk a score scale, an owner and a mitigation plan', () => {
        for (const r of project.risks) {
          expect(r.probability).toBeGreaterThanOrEqual(1);
          expect(r.impact).toBeGreaterThanOrEqual(1);
          expect(r.owner.trim().length).toBeGreaterThan(0);
          expect(r.mitigationStrategy.trim().length).toBeGreaterThan(5);
        }
      });
    });
  }

  it('applies name, owner and description overrides', () => {
    const p = createProjectFromTemplate('software-dev', {
      name: 'My App',
      owner: 'Asha',
      description: 'Custom text',
    });
    expect(p.name).toBe('My App');
    expect(p.owner).toBe('Asha');
    expect(p.description).toBe('Custom text');
  });

  it('creates a different id each time so projects never collide', () => {
    expect(createProjectFromTemplate('software-dev').id).not.toBe(createProjectFromTemplate('software-dev').id);
  });

  it('provides a sample process CSV with a header and several rows', () => {
    const lines = generateSampleProcessCsv().trim().split(/\r?\n/);
    expect(lines.length).toBeGreaterThan(10);
    expect(lines[0].split(',').length).toBeGreaterThanOrEqual(3);
  });
});
