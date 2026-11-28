import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { format } from 'date-fns';
import { ProjectStateService } from '../../core/services/project-state.service';
import { TaskService } from '../../core/services/task.service';
import { TaskUiService } from '../../core/services/task-ui.service';
import { query, queryAll, settle, TEST_ROUTES, text, waitFor, wipeAppStorage } from '../../testing/test-helpers';
import { MyTasksComponent } from './my-tasks.component';

describe('MyTasksComponent (list, board, calendar, week)', () => {
  let fixture: ComponentFixture<MyTasksComponent>;
  let state: ProjectStateService;
  let tasks: TaskService;

  const tab = (label: string) =>
    queryAll<HTMLButtonElement>(fixture, '.fp-tabs .fp-tab').find((b) => b.textContent!.trim() === label)!;

  async function switchTo(label: string): Promise<void> {
    tab(label).click();
    await settle(fixture);
  }

  function drag(from: Element, to: Element): void {
    const opts = { bubbles: true, cancelable: true };
    from.dispatchEvent(new DragEvent('dragstart', opts));
    to.dispatchEvent(new DragEvent('dragover', opts));
    to.dispatchEvent(new DragEvent('drop', opts));
    from.dispatchEvent(new DragEvent('dragend', opts));
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideRouter(TEST_ROUTES)] });
    state = TestBed.inject(ProjectStateService);
    tasks = TestBed.inject(TaskService);
    await state.loadAllFromIndexedDb();
    await state.clearAllLocalData();
    fixture = TestBed.createComponent(MyTasksComponent);
    fixture.detectChanges();
  });

  afterAll(async () => {
    await wipeAppStorage();
  });

  it('shows a friendly empty state', () => {
    expect(query(fixture, '.fp-page-title')!.textContent).toBe('My Tasks');
    expect(text(fixture)).toContain('No tasks yet');
  });

  it('has four views to choose from', () => {
    expect(queryAll(fixture, '.fp-tabs .fp-tab').map((b) => b.textContent!.trim())).toEqual([
      'List',
      'Board',
      'Calendar',
      'Week',
    ]);
    expect(tab('List').getAttribute('aria-selected')).toBe('true');
  });

  describe('list view', () => {
    beforeEach(async () => {
      await tasks.addFromText('Old homework 2020-01-05 #uni');
      await tasks.addFromText('Water plants');
      await tasks.addFromText('Dentist tomorrow #health');
      await tasks.addFromText('Holiday booking 2099-06-01');
      await settle(fixture);
    });

    it('groups tasks by when they are due', () => {
      const headings = queryAll(fixture, '.fp-mt-heading').map((h) => h.textContent!.replace(/\s*\d+$/, '').trim());
      expect(headings).toEqual(['Overdue', 'Today', 'Next 7 days', 'Later']);
    });

    it('searches by name', async () => {
      const box = query<HTMLInputElement>(fixture, 'input[type=search]')!;
      box.value = 'dentist';
      box.dispatchEvent(new Event('input'));
      await settle(fixture);
      expect(queryAll(fixture, '.fp-tr-name').map((e) => e.textContent!.trim())).toEqual(['Dentist']);
    });

    it('says so when nothing matches', async () => {
      const box = query<HTMLInputElement>(fixture, 'input[type=search]')!;
      box.value = 'zzzz';
      box.dispatchEvent(new Event('input'));
      await settle(fixture);
      expect(text(fixture)).toContain('Nothing matches');
    });

    it('filters by tag', async () => {
      const select = query<HTMLSelectElement>(fixture, 'select[aria-label="Filter by tag"]')!;
      select.value = 'health';
      select.dispatchEvent(new Event('change'));
      await settle(fixture);
      expect(queryAll(fixture, '.fp-tr-name').map((e) => e.textContent!.trim())).toEqual(['Dentist']);
    });

    it('hides finished tasks until asked', async () => {
      const water = tasks.rows().find((r) => r.task.name === 'Water plants')!;
      await tasks.toggleDone(water.projectId, water.task.id);
      await settle(fixture);
      expect(text(fixture)).not.toContain('Water plants');
      query<HTMLInputElement>(fixture, '.fp-mt-check input')!.click();
      await settle(fixture);
      expect(text(fixture)).toContain('Water plants');
    });

    it('opens a task\'s details when it is clicked', () => {
      queryAll<HTMLButtonElement>(fixture, '.fp-tr-body')[0].click();
      expect(TestBed.inject(TaskUiService).openTask()).not.toBeNull();
    });
  });

  describe('board view', () => {
    beforeEach(async () => {
      await tasks.addFromText('Essay');
      await tasks.addFromText('Reading');
      const reading = tasks.rows().find((r) => r.task.name === 'Reading')!;
      await tasks.moveToColumn(reading.projectId, reading.task.id, 'doing');
      await switchTo('Board');
    });

    const column = (i: number) => queryAll(fixture, '.fp-mt-col')[i];
    const cards = (i: number) => queryAll(column(i), '.fp-mt-card-name').map((e) => e.textContent!.trim());

    it('shows To do, Doing and Done columns with the right tasks', () => {
      expect(queryAll(fixture, '.fp-mt-col-title').map((h) => h.textContent!.replace(/\s*\d+$/, '').trim())).toEqual([
        'To do',
        'Doing',
        'Done',
      ]);
      expect(cards(0)).toEqual(['Essay']);
      expect(cards(1)).toEqual(['Reading']);
      expect(cards(2)).toEqual([]);
    });

    it('drags a card to Doing to start it', async () => {
      drag(column(0).querySelector('.fp-mt-card')!, column(1));
      await waitFor(() => tasks.rows().find((r) => r.task.name === 'Essay')!.task.status === 'in-progress', 'moved to Doing');
      await settle(fixture);
      expect(cards(1).sort()).toEqual(['Essay', 'Reading']);
    });

    it('drags a card to Done to tick it off', async () => {
      drag(column(1).querySelector('.fp-mt-card')!, column(2));
      await waitFor(() => tasks.rows().find((r) => r.task.name === 'Reading')!.task.status === 'completed', 'moved to Done');
      await settle(fixture);
      expect(cards(2)).toEqual(['Reading']);
    });

    it('ignores a drop that did not start from a card', async () => {
      column(1).dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true }));
      await settle(fixture);
      expect(tasks.rows().find((r) => r.task.name === 'Essay')!.task.status).toBe('todo');
    });
  });

  describe('calendar view', () => {
    beforeEach(async () => {
      await tasks.addFromText('Essay');
      await switchTo('Calendar');
    });

    it('shows a month grid with weekday headings and today highlighted', () => {
      expect(queryAll(fixture, '.fp-mt-cal-head').map((e) => e.textContent!.trim())).toEqual([
        'Mon',
        'Tue',
        'Wed',
        'Thu',
        'Fri',
        'Sat',
        'Sun',
      ]);
      expect(queryAll(fixture, '.fp-mt-cell').length % 7).toBe(0);
      expect(queryAll(fixture, '.fp-mt-cell.today').length).toBe(1);
      expect(queryAll(fixture, '.fp-mt-chip').map((c) => c.textContent!.trim())).toEqual(['Essay']);
    });

    it('moves to the next and previous month and back', async () => {
      const title = () => query(fixture, '.fp-mt-nav-title')!.textContent;
      const start = title();
      query<HTMLButtonElement>(fixture, '[aria-label="Next month"]')!.click();
      await settle(fixture);
      expect(title()).not.toBe(start);
      query<HTMLButtonElement>(fixture, '[aria-label="Previous month"]')!.click();
      await settle(fixture);
      expect(title()).toBe(start);
    });

    it('drags a task to another day to reschedule it', async () => {
      const target = queryAll(fixture, '.fp-mt-cell:not(.today):not(.out)')[0];
      drag(query(fixture, '.fp-mt-chip')!, target);
      await waitFor(() => tasks.rows()[0].task.dueDate !== format(tasks.today(), 'yyyy-MM-dd'), 'rescheduled');
      await settle(fixture);
      expect(queryAll(target, '.fp-mt-chip').length).toBe(1);
    });
  });

  describe('week view', () => {
    beforeEach(async () => {
      await tasks.addFromText('Essay');
      await switchTo('Week');
    });

    it('shows seven days and a Free day note where nothing is due', () => {
      expect(queryAll(fixture, '.fp-mt-day').length).toBe(7);
      expect(queryAll(fixture, '.fp-mt-day.today').length).toBe(1);
      expect(queryAll(fixture, '.fp-mt-col-empty').length).toBe(6);
      expect(text(fixture)).toContain('Free day');
    });

    it('drags a task to another day', async () => {
      const originalDue = tasks.rows()[0].task.dueDate;
      const target = queryAll(fixture, '.fp-mt-day:not(.today)')[0];
      drag(query(fixture, '.fp-mt-day.today .fp-mt-card')!, target);
      await waitFor(() => tasks.rows()[0].task.dueDate !== originalDue, 'rescheduled');
      await settle(fixture);
      expect(queryAll(target, '.fp-mt-card').length).toBe(1);
    });

    it('goes to the next week and back to this week', async () => {
      query<HTMLButtonElement>(fixture, '[aria-label="Next week"]')!.click();
      await settle(fixture);
      expect(queryAll(fixture, '.fp-mt-day.today').length).toBe(0);
      queryAll<HTMLButtonElement>(fixture, '.fp-mt-nav .fp-btn-sm')[0].click();
      await settle(fixture);
      expect(queryAll(fixture, '.fp-mt-day.today').length).toBe(1);
    });
  });
});
