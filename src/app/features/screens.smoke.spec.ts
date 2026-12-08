import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { flowPartDb } from '../core/database/flowpart.db';
import { ProjectStateService } from '../core/services/project-state.service';
import { DashboardComponent } from './dashboard/dashboard.component';
import { DependencyExplorerComponent } from './dependency-explorer/dependency-explorer.component';
import { HelpCenterComponent } from './help/help-center.component';
import { LifecycleManagerComponent } from './lifecycle-manager/lifecycle-manager.component';
import { MoreComponent } from './more/more.component';
import { MyTasksComponent } from './my-tasks/my-tasks.component';
import { ProcessIntelligenceComponent } from './process-intelligence/process-intelligence.component';
import { ProjectsComponent } from './projects/projects.component';
import { ReportsComponent } from './reports/reports.component';
import { ResourcePlannerComponent } from './resource-planner/resource-planner.component';
import { RiskAnalysisComponent } from './risk-analysis/risk-analysis.component';
import { ScenarioLabComponent } from './scenario-lab/scenario-lab.component';
import { SettingsComponent } from './settings/settings.component';
import { TimelinePlannerComponent } from './timeline-planner/timeline-planner.component';
import { TodayComponent } from './today/today.component';
import { VisualWorkspaceComponent } from './visual-workspace/visual-workspace.component';

interface ScreenCase {
  name: string;
  component: Type<unknown>;
  /** Plain-English title shown at the top of the page, when the page has one. */
  title?: string;
}

const SCREENS: ScreenCase[] = [
  { name: 'Today', component: TodayComponent, title: 'Today' },
  { name: 'My Tasks', component: MyTasksComponent, title: 'My Tasks' },
  { name: 'More', component: MoreComponent, title: 'More' },
  { name: 'How it works', component: HelpCenterComponent, title: 'How FlowPart works' },
  { name: 'Dashboard', component: DashboardComponent },
  { name: 'Projects and Tasks', component: ProjectsComponent, title: 'Projects and Tasks' },
  { name: 'Visual Workspace', component: VisualWorkspaceComponent },
  { name: 'Lifecycle Manager', component: LifecycleManagerComponent, title: 'Lifecycle Manager' },
  { name: 'Timeline Planner', component: TimelinePlannerComponent, title: 'Timeline Planner' },
  { name: 'Dependency Explorer', component: DependencyExplorerComponent, title: 'Dependency Explorer' },
  { name: 'Scenario Lab', component: ScenarioLabComponent, title: 'Scenario Lab' },
  { name: 'Resource Planner', component: ResourcePlannerComponent, title: 'Resource Planner' },
  { name: 'Risk Analysis', component: RiskAnalysisComponent, title: 'Risk Analysis' },
  { name: 'Process Intelligence', component: ProcessIntelligenceComponent, title: 'Process Intelligence' },
  { name: 'Reports and Backups', component: ReportsComponent, title: 'Reports and Backups' },
  { name: 'Settings', component: SettingsComponent, title: 'Settings' },
];

const BAD_TOKENS = ['NaN', 'undefined', '[object Object]', 'null', 'Infinity'];

async function settle(fixture: ComponentFixture<unknown>): Promise<void> {
  fixture.detectChanges();
  // Charts and number count-ups keep animating, so never wait for "stable" for more than a moment.
  await Promise.race([fixture.whenStable(), new Promise((r) => setTimeout(r, 1200))]);
  await new Promise((r) => setTimeout(r, 60));
  fixture.detectChanges();
}

function visibleText(fixture: ComponentFixture<unknown>): string {
  return ((fixture.nativeElement as HTMLElement).innerText || '').replace(/\s+/g, ' ').trim();
}

/** Form controls with no name a screen reader could announce (no label, aria-label, or aria-labelledby). */
function unnamedControls(root: HTMLElement): string[] {
  const SKIPPED_INPUT_TYPES = ['hidden', 'button', 'submit', 'reset', 'image'];
  const controls = Array.from(root.querySelectorAll<HTMLElement>('input, select, textarea')).filter(
    (el) => !(el instanceof HTMLInputElement && SKIPPED_INPUT_TYPES.includes(el.type)),
  );
  return controls
    .filter((el) => {
      if (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')) return false;
      if (el.id && root.querySelector(`label[for="${el.id}"]`)) return false;
      return !el.closest('label');
    })
    .map((el) => `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}.${el.className}`);
}

function expectNoBrokenText(text: string, label: string): void {
  for (const token of BAD_TOKENS) {
    expect(text.includes(token)).withContext(`${label} shows "${token}"`).toBeFalse();
  }
}

describe('Every screen opens cleanly', () => {
  let state: ProjectStateService;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    state = TestBed.inject(ProjectStateService);
    await state.loadAllFromIndexedDb();
    await state.clearAllLocalData();
  });

  afterAll(async () => {
    await flowPartDb.projects.clear();
    await flowPartDb.versions.clear();
    await flowPartDb.scenarios.clear();
    await flowPartDb.processDatasets.clear();
  });

  describe('with no project yet (first-time visitor)', () => {
    for (const screen of SCREENS) {
      it(`${screen.name} shows a friendly page with no broken text`, async () => {
        const fixture = TestBed.createComponent(screen.component);
        await settle(fixture);
        const text = visibleText(fixture);
        expect(text.length).withContext(`${screen.name} should not be blank`).toBeGreaterThan(15);
        expectNoBrokenText(text, `${screen.name} (empty)`);
        fixture.destroy();
      });
    }
  });

  describe('with a ready-made project', () => {
    beforeEach(async () => {
      await state.createFromTemplate('software-dev', { name: 'Smoke Test Project' });
    });

    for (const screen of SCREENS) {
      it(`${screen.name} shows real content with no broken text`, async () => {
        const fixture = TestBed.createComponent(screen.component);
        await settle(fixture);
        const text = visibleText(fixture);
        expect(text.length).withContext(`${screen.name} should have content`).toBeGreaterThan(40);
        expectNoBrokenText(text, `${screen.name} (project)`);
        if (screen.title) {
          const heading = (fixture.nativeElement as HTMLElement).querySelector('.fp-page-title');
          expect(heading?.textContent?.trim()).withContext(`${screen.name} title`).toBe(screen.title);
        }
        fixture.destroy();
      });
    }

    const NAMED_CONTROL_SCREENS: { name: string; component: Type<unknown> }[] = [
      { name: 'Today', component: TodayComponent },
      { name: 'My Tasks', component: MyTasksComponent },
      { name: 'Projects and Tasks', component: ProjectsComponent },
      { name: 'Settings', component: SettingsComponent },
    ];
    for (const screen of NAMED_CONTROL_SCREENS) {
      it(`${screen.name}: every field and filter has a name a screen reader can announce`, async () => {
        const fixture = TestBed.createComponent(screen.component);
        await settle(fixture);
        expect(unnamedControls(fixture.nativeElement as HTMLElement))
          .withContext(`${screen.name} unnamed controls`)
          .toEqual([]);
        fixture.destroy();
      });
    }

    it('Dashboard greets the user, shows the project name and the getting-started checklist', async () => {
      const fixture = TestBed.createComponent(DashboardComponent);
      await settle(fixture);
      const text = visibleText(fixture);
      expect(text).toContain('Smoke Test Project');
      expect(text.toLowerCase()).toContain('getting started');
    });

    it('Reports offers PDF, spreadsheet, image and backup downloads in plain words', async () => {
      const fixture = TestBed.createComponent(ReportsComponent);
      await settle(fixture);
      const text = visibleText(fixture).toLowerCase();
      expect(text).toContain('pdf');
      expect(text).toContain('csv');
      expect(text).toContain('backup');
    });
  });

  describe('with each student and work starter plan', () => {
    const STARTERS = [
      'student-exam-prep',
      'student-assignment',
      'student-semester',
      'work-weekly-plan',
      'work-meeting-followups',
      'work-job-search',
    ];

    for (const templateId of STARTERS) {
      it(`${templateId}: Today, My Tasks and Projects show real content`, async () => {
        await state.createFromTemplate(templateId);
        const screens: Type<unknown>[] = [TodayComponent, MyTasksComponent, ProjectsComponent];
        for (const screen of screens) {
          const fixture = TestBed.createComponent(screen);
          await settle(fixture);
          const text = visibleText(fixture);
          expect(text.length).withContext(`${templateId} ${screen.name}`).toBeGreaterThan(40);
          expectNoBrokenText(text, `${templateId} ${screen.name}`);
          fixture.destroy();
        }
      });
    }
  });

  describe('with a blank project', () => {
    beforeEach(async () => {
      await state.createFromTemplate('blank', { name: 'Empty Plan' });
    });

    for (const screen of SCREENS) {
      it(`${screen.name} handles a project with no tasks`, async () => {
        const fixture = TestBed.createComponent(screen.component);
        await settle(fixture);
        const text = visibleText(fixture);
        expect(text.length).toBeGreaterThan(15);
        expectNoBrokenText(text, `${screen.name} (blank project)`);
        fixture.destroy();
      });
    }
  });
});
