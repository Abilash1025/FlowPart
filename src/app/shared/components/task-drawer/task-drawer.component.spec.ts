import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DialogService } from '../../../core/services/dialog.service';
import { ProjectStateService } from '../../../core/services/project-state.service';
import { TaskService } from '../../../core/services/task.service';
import { TaskUiService } from '../../../core/services/task-ui.service';
import { query, queryAll, settle, TEST_ROUTES, text, waitFor, wipeAppStorage } from '../../../testing/test-helpers';
import { TaskDrawerComponent } from './task-drawer.component';

describe('TaskDrawerComponent', () => {
  let fixture: ComponentFixture<TaskDrawerComponent>;
  let state: ProjectStateService;
  let tasks: TaskService;
  let ui: TaskUiService;
  let projectId: string;
  let taskId: string;

  const current = () => tasks.rows()[0].task;

  async function openTask(input = 'Write essay friday'): Promise<void> {
    const created = (await tasks.addFromText(input))!;
    projectId = state.projects()[0].id;
    taskId = created.id;
    ui.open(projectId, taskId);
    await settle(fixture);
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideRouter(TEST_ROUTES)] });
    state = TestBed.inject(ProjectStateService);
    tasks = TestBed.inject(TaskService);
    ui = TestBed.inject(TaskUiService);
    await state.loadAllFromIndexedDb();
    await state.clearAllLocalData();
    fixture = TestBed.createComponent(TaskDrawerComponent);
    fixture.detectChanges();
  });

  afterAll(async () => {
    await wipeAppStorage();
  });

  it('is hidden until a task is opened', () => {
    expect(query(fixture, '.fp-td')).toBeNull();
  });

  it('shows the task details once opened', async () => {
    await openTask();
    expect(query(fixture, '.fp-td')!.getAttribute('role')).toBe('dialog');
    expect(query<HTMLInputElement>(fixture, '#td-name')!.value).toBe('Write essay');
    expect(text(fixture)).toContain('Changes save automatically');
  });

  it('saves a renamed task straight away', async () => {
    await openTask();
    const box = query<HTMLInputElement>(fixture, '#td-name')!;
    box.value = 'Write long essay';
    box.dispatchEvent(new Event('blur'));
    await waitFor(() => current().name === 'Write long essay', 'rename saved');
  });

  it('ignores an empty name', async () => {
    await openTask();
    const box = query<HTMLInputElement>(fixture, '#td-name')!;
    box.value = '   ';
    box.dispatchEvent(new Event('blur'));
    await settle(fixture);
    expect(current().name).toBe('Write essay');
  });

  it('saves the date, priority, repeat and progress', async () => {
    await openTask();
    const due = query<HTMLInputElement>(fixture, '#td-due')!;
    due.value = '2031-02-03';
    due.dispatchEvent(new Event('change'));
    await waitFor(() => current().dueDate === '2031-02-03', 'date saved');

    const prio = query<HTMLSelectElement>(fixture, '#td-prio')!;
    prio.value = 'critical';
    prio.dispatchEvent(new Event('change'));
    await waitFor(() => current().priority === 'critical', 'priority saved');

    const repeat = query<HTMLSelectElement>(fixture, '#td-repeat')!;
    repeat.value = 'weekly';
    repeat.dispatchEvent(new Event('change'));
    await waitFor(() => current().recurrence === 'weekly', 'repeat saved');

    const status = query<HTMLSelectElement>(fixture, '#td-status')!;
    status.value = 'in-progress';
    status.dispatchEvent(new Event('change'));
    await waitFor(() => current().status === 'in-progress', 'progress saved');
  });

  it('turns typed tags into a clean list', async () => {
    await openTask();
    const tags = query<HTMLInputElement>(fixture, '#td-tags')!;
    tags.value = '#Biology, lab , biology,, ';
    tags.dispatchEvent(new Event('blur'));
    await waitFor(() => (current().tags ?? []).length === 2, 'tags saved');
    expect(current().tags).toEqual(['biology', 'lab']);
  });

  it('adds, ticks and removes steps', async () => {
    await openTask();
    const box = query<HTMLInputElement>(fixture, '#td-sub')!;
    box.value = 'Outline';
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await waitFor(() => (current().subtasks ?? []).length === 1, 'step added');
    expect(box.value).toBe('');
    await settle(fixture);
    expect(queryAll(fixture, '.fp-td-steps li').length).toBe(1);

    query<HTMLButtonElement>(fixture, '.fp-td-step-check')!.click();
    await waitFor(() => current().subtasks![0].done, 'step ticked');
    await settle(fixture);
    expect(text(fixture)).toContain('1/1 done');

    query<HTMLButtonElement>(fixture, '.fp-td-step-remove')!.click();
    await waitFor(() => (current().subtasks ?? []).length === 0, 'step removed');
  });

  it('does not add an empty step', async () => {
    await openTask();
    const box = query<HTMLInputElement>(fixture, '#td-sub')!;
    box.value = '   ';
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await settle(fixture);
    expect(current().subtasks ?? []).toEqual([]);
  });

  it('saves notes', async () => {
    await openTask();
    const notes = query<HTMLTextAreaElement>(fixture, '#td-notes')!;
    notes.value = 'Ask the tutor about the word limit';
    notes.dispatchEvent(new Event('blur'));
    await waitFor(() => current().notes === 'Ask the tutor about the word limit', 'notes saved');
  });

  it('closes with the close button, the backdrop and the Escape key', async () => {
    await openTask();
    query<HTMLButtonElement>(fixture, '[aria-label="Close task details"]')!.click();
    expect(ui.openTask()).toBeNull();

    ui.open(projectId, taskId);
    await settle(fixture);
    query<HTMLElement>(fixture, '.fp-td-backdrop')!.click();
    expect(ui.openTask()).toBeNull();

    ui.open(projectId, taskId);
    await settle(fixture);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(ui.openTask()).toBeNull();
  });

  it('deletes the task after the user agrees, then closes', async () => {
    await openTask();
    spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(true);
    query<HTMLButtonElement>(fixture, '.fp-btn-danger')!.click();
    await waitFor(() => tasks.rows().length === 0, 'task deleted');
    expect(ui.openTask()).toBeNull();
  });

  it('keeps everything when the user says no to deleting', async () => {
    await openTask();
    spyOn(TestBed.inject(DialogService), 'confirm').and.resolveTo(false);
    query<HTMLButtonElement>(fixture, '.fp-btn-danger')!.click();
    await settle(fixture);
    expect(tasks.rows().length).toBe(1);
    expect(ui.openTask()).not.toBeNull();
  });
});
