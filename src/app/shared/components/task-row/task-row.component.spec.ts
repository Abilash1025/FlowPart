import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ProjectStateService } from '../../../core/services/project-state.service';
import { TaskService } from '../../../core/services/task.service';
import { TaskUiService } from '../../../core/services/task-ui.service';
import { TaskRow } from '../../../core/utilities/task-views.util';
import { query, settle, TEST_ROUTES, text, waitFor, wipeAppStorage } from '../../../testing/test-helpers';
import { TaskRowComponent } from './task-row.component';

describe('TaskRowComponent', () => {
  let fixture: ComponentFixture<TaskRowComponent>;
  let state: ProjectStateService;
  let tasks: TaskService;

  function show(row: TaskRow, showProject = false): void {
    fixture.componentRef.setInput('row', row);
    fixture.componentRef.setInput('showProject', showProject);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideRouter(TEST_ROUTES)] });
    state = TestBed.inject(ProjectStateService);
    tasks = TestBed.inject(TaskService);
    await state.loadAllFromIndexedDb();
    await state.clearAllLocalData();
    fixture = TestBed.createComponent(TaskRowComponent);
  });

  afterAll(async () => {
    await wipeAppStorage();
  });

  it('shows the name, due label, priority and tags', async () => {
    await tasks.addFromText('Lab report !high #biology');
    show(tasks.rows()[0]);
    const content = text(fixture);
    expect(content).toContain('Lab report');
    expect(content).toContain('Today');
    expect(content).toContain('#biology');
    expect(query(fixture, '.fp-tr-prio')!.getAttribute('aria-label')).toBe('high priority');
  });

  it('shows the project name only when asked', async () => {
    await tasks.addFromText('Anything');
    show(tasks.rows()[0], false);
    expect(query(fixture, '.fp-tr-project')).toBeNull();
    show(tasks.rows()[0], true);
    expect(query(fixture, '.fp-tr-project')!.textContent).toContain('My Tasks');
  });

  it('describes the tick button for screen readers', async () => {
    await tasks.addFromText('Hand in form');
    show(tasks.rows()[0]);
    const check = query(fixture, '.fp-tr-check')!;
    expect(check.getAttribute('aria-label')).toBe('Mark Hand in form as done');
    expect(check.getAttribute('aria-pressed')).toBe('false');
  });

  it('ticks the task off when the circle is clicked', async () => {
    await tasks.addFromText('Hand in form');
    show(tasks.rows()[0]);
    query<HTMLButtonElement>(fixture, '.fp-tr-check')!.click();
    await waitFor(() => tasks.rows()[0].task.status === 'completed', 'task completed');
    show(tasks.rows()[0]);
    await settle(fixture);
    expect(query(fixture, '.fp-tr')!.classList).toContain('done');
    expect(query(fixture, '.fp-tr-check')!.getAttribute('aria-pressed')).toBe('true');
  });

  it('opens the details panel when the name is clicked', async () => {
    await tasks.addFromText('Open me');
    const ui = TestBed.inject(TaskUiService);
    show(tasks.rows()[0]);
    query<HTMLButtonElement>(fixture, '.fp-tr-body')!.click();
    expect(ui.openTask()?.taskId).toBe(tasks.rows()[0].task.id);
  });

  it('marks overdue tasks', async () => {
    await tasks.addFromText('Late one 2020-01-05');
    show(tasks.rows()[0]);
    expect(query(fixture, '.fp-tr')!.classList).toContain('overdue');
  });

  it('shows step progress and repeat', async () => {
    await tasks.addFromText('Study daily');
    const row = tasks.rows()[0];
    await tasks.addSubtask(row.projectId, row.task.id, 'One');
    show(tasks.rows()[0]);
    const content = text(fixture);
    expect(content).toContain('0/1');
    expect(content.toLowerCase()).toContain('every day');
  });
});
