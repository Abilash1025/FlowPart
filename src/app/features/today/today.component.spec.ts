import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PreferencesService } from '../../core/services/preferences.service';
import { ProjectStateService } from '../../core/services/project-state.service';
import { TaskService } from '../../core/services/task.service';
import { query, queryAll, settle, TEST_ROUTES, text, waitFor, wipeAppStorage } from '../../testing/test-helpers';
import { TodayComponent } from './today.component';

describe('TodayComponent (everyday home screen)', () => {
  let fixture: ComponentFixture<TodayComponent>;
  let state: ProjectStateService;
  let tasks: TaskService;

  const sectionNames = () => queryAll(fixture, 'section[aria-label]').map((s) => s.getAttribute('aria-label'));
  const rowNames = (label: string) =>
    queryAll(fixture, `section[aria-label="${label}"] .fp-tr-name`).map((e) => e.textContent!.trim());

  beforeEach(async () => {
    localStorage.removeItem('flowpart.preferences.v1');
    TestBed.configureTestingModule({ providers: [provideRouter(TEST_ROUTES)] });
    state = TestBed.inject(ProjectStateService);
    tasks = TestBed.inject(TaskService);
    await state.loadAllFromIndexedDb();
    await state.clearAllLocalData();
    fixture = TestBed.createComponent(TodayComponent);
    fixture.detectChanges();
  });

  afterAll(async () => {
    await wipeAppStorage();
  });

  describe('for a brand new user', () => {
    it('greets them and shows the title', () => {
      expect(query(fixture, '.fp-page-title')!.textContent).toBe('Today');
      expect(text(fixture)).toMatch(/Good (morning|afternoon|evening)|Working late/);
    });

    it('offers starter plans instead of an empty page', () => {
      expect(text(fixture)).toContain('Start with a plan, or add your first task');
      expect(queryAll(fixture, '.fp-today-starter').length).toBe(3);
    });

    it('opens the create dialog on the chosen starter plan', () => {
      queryAll<HTMLButtonElement>(fixture, '.fp-today-starter')[0].click();
      expect(state.createProjectModalOpen()).toBeTrue();
      expect(state.createProjectPreselect()).toBe('student-assignment');
    });

    it('suggests plans that match the person', async () => {
      TestBed.inject(PreferencesService).update({ audience: 'work' });
      await settle(fixture);
      const names = queryAll(fixture, '.fp-today-starter strong').map((e) => e.textContent!.trim());
      expect(names).toEqual(['My Work Week', 'Meeting Follow-ups', 'Job Search']);
    });

    it('lets them add a first task straight from the page', async () => {
      const input = query<HTMLInputElement>(fixture, 'input.fp-qa-input')!;
      input.value = 'Pay electricity bill';
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
      query<HTMLFormElement>(fixture, 'form')!.dispatchEvent(new Event('submit'));
      await waitFor(() => tasks.rows().length === 1, 'first task saved');
      await settle(fixture);
      expect(rowNames('Tasks for today')).toEqual(['Pay electricity bill']);
      expect(text(fixture)).not.toContain('Start with a plan');
    });
  });

  describe('with tasks', () => {
    beforeEach(async () => {
      await tasks.addFromText('Old homework 2020-01-05');
      await tasks.addFromText('Water plants');
      await tasks.addFromText('Dentist tomorrow');
      await tasks.addFromText('Holiday booking 2099-06-01');
      await settle(fixture);
    });

    it('puts each task in the right section', () => {
      expect(rowNames('Overdue tasks')).toEqual(['Old homework']);
      expect(rowNames('Tasks for today')).toEqual(['Water plants']);
      expect(rowNames('Coming up')).toEqual(['Dentist']);
    });

    it('leaves out tasks that are far in the future', () => {
      expect(text(fixture)).not.toContain('Holiday booking');
    });

    it('moves a ticked task into "Done today"', async () => {
      query<HTMLButtonElement>(fixture, 'section[aria-label="Tasks for today"] .fp-tr-check')!.click();
      await waitFor(() => tasks.rows().some((r) => r.task.name === 'Water plants' && r.task.status === 'completed'), 'ticked');
      await settle(fixture);
      expect(rowNames('Tasks for today')).toEqual([]);
      expect(sectionNames()).toContain('Finished today');
      expect(text(fixture)).toContain('Nothing else is due today');
    });

    it('shows how the week is going', async () => {
      expect(text(fixture)).toContain('Your week');
      expect(text(fixture)).toContain('done today');
      expect(text(fixture)).toContain('day streak');
      expect(query(fixture, '[role=progressbar]')).not.toBeNull();
    });

    it('includes the focus timer with today\'s tasks to choose from', () => {
      const options = queryAll(fixture, 'app-focus-timer option').map((o) => o.textContent!.trim());
      expect(options.join('|')).toContain('Water plants');
      expect(options.join('|')).toContain('Old homework');
    });
  });

  it('says nothing is due when only later tasks exist', async () => {
    await tasks.addFromText('Holiday booking 2099-06-01');
    await settle(fixture);
    expect(text(fixture)).toContain('Nothing is due today');
  });
});
