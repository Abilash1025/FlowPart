import { TestBed } from '@angular/core/testing';
import { format } from 'date-fns';
import { flowPartDb } from '../database/flowpart.db';
import { wipeAppStorage } from '../../testing/test-helpers';
import { DialogService } from './dialog.service';
import { ProjectStateService } from './project-state.service';
import { TaskService } from './task.service';

const todayIso = () => format(new Date(), 'yyyy-MM-dd');

describe('TaskService (everyday tasks across projects)', () => {
  let tasks: TaskService;
  let state: ProjectStateService;
  let dialog: DialogService;

  beforeEach(async () => {
    TestBed.configureTestingModule({});
    state = TestBed.inject(ProjectStateService);
    tasks = TestBed.inject(TaskService);
    dialog = TestBed.inject(DialogService);
    await state.loadAllFromIndexedDb();
    await state.clearAllLocalData();
    localStorage.removeItem('flowpart.preferences.v1');
  });

  afterAll(async () => {
    await wipeAppStorage();
  });

  describe('adding tasks by typing', () => {
    it('creates a "My Tasks" project automatically for a first-time user', async () => {
      expect(state.projects().length).toBe(0);
      const task = await tasks.addFromText('Buy a notebook');
      expect(task).not.toBeNull();
      expect(state.projects().length).toBe(1);
      expect(state.projects()[0].name).toBe('My Tasks');
      expect(state.projects()[0].tasks.map((t) => t.name)).toEqual(['Buy a notebook']);
    });

    it('is due today when no date is typed', async () => {
      const task = await tasks.addFromText('Call the bank');
      expect(task!.dueDate).toBe(todayIso());
    });

    it('reads the date, priority and tags from the sentence', async () => {
      const task = await tasks.addFromText('Physics assignment tomorrow !high #uni');
      expect(task!.name).toBe('Physics assignment');
      expect(task!.priority).toBe('high');
      expect(task!.tags).toEqual(['uni']);
      expect(task!.dueDate > todayIso()).toBeTrue();
    });

    it('adds to the active project once there is one', async () => {
      await tasks.addFromText('First');
      await tasks.addFromText('Second');
      expect(state.projects().length).toBe(1);
      expect(state.projects()[0].tasks.length).toBe(2);
    });

    it('adds to the chosen project', async () => {
      const a = await state.createFromTemplate('blank', { name: 'A' });
      const b = await state.createFromTemplate('blank', { name: 'B' });
      await tasks.addFromText('For A', a.id);
      await tasks.addFromText('For B', b.id);
      expect(state.projects().find((p) => p.id === a.id)!.tasks.map((t) => t.name)).toEqual(['For A']);
      expect(state.projects().find((p) => p.id === b.id)!.tasks.map((t) => t.name)).toEqual(['For B']);
    });

    it('falls back to the active project when the chosen one is unknown', async () => {
      const a = await state.createFromTemplate('blank', { name: 'A' });
      await tasks.addFromText('Lost task', 'does-not-exist');
      expect(state.projects().find((p) => p.id === a.id)!.tasks.length).toBe(1);
    });

    it('does nothing for empty text', async () => {
      expect(await tasks.addFromText('   ')).toBeNull();
      expect(state.projects().length).toBe(0);
    });

    it('survives a reload from the database', async () => {
      await tasks.addFromText('Stays after reload');
      state.projects.set([]);
      await state.loadAllFromIndexedDb();
      expect(tasks.rows().map((r) => r.task.name)).toEqual(['Stays after reload']);
    });
  });

  describe('finishing tasks', () => {
    it('ticks a task off and back on', async () => {
      const task = (await tasks.addFromText('Tick me'))!;
      const projectId = state.projects()[0].id;
      await tasks.toggleDone(projectId, task.id);
      expect(tasks.rows()[0].task.status).toBe('completed');
      expect(tasks.rows()[0].task.completedAt).toBeDefined();
      await tasks.toggleDone(projectId, task.id);
      expect(tasks.rows()[0].task.status).toBe('todo');
    });

    it('creates the next copy of a repeating task', async () => {
      const task = (await tasks.addFromText('Review notes weekly'))!;
      await tasks.toggleDone(state.projects()[0].id, task.id);
      const names = tasks.rows().map((r) => r.task.name);
      expect(names).toEqual(['Review notes', 'Review notes']);
      const open = tasks.rows().filter((r) => r.task.status !== 'completed');
      expect(open.length).toBe(1);
      expect(open[0].task.dueDate > todayIso()).toBeTrue();
    });

    it('saves the change to the database', async () => {
      const task = (await tasks.addFromText('Persist me'))!;
      const projectId = state.projects()[0].id;
      await tasks.toggleDone(projectId, task.id);
      const saved = await flowPartDb.projects.get(projectId);
      expect(saved!.tasks[0].status).toBe('completed');
    });
  });

  describe('editing tasks', () => {
    it('moves a task between board columns', async () => {
      const task = (await tasks.addFromText('Board task'))!;
      const projectId = state.projects()[0].id;
      await tasks.moveToColumn(projectId, task.id, 'doing');
      expect(tasks.rows()[0].task.status).toBe('in-progress');
      await tasks.moveToColumn(projectId, task.id, 'done');
      expect(tasks.rows()[0].task.status).toBe('completed');
    });

    it('reschedules a task', async () => {
      const task = (await tasks.addFromText('Move me'))!;
      await tasks.reschedule(state.projects()[0].id, task.id, '2030-05-04');
      expect(tasks.rows()[0].task.dueDate).toBe('2030-05-04');
    });

    it('updates details', async () => {
      const task = (await tasks.addFromText('Old name'))!;
      await tasks.update(state.projects()[0].id, task.id, { name: 'New name', priority: 'critical', notes: 'Hello' });
      const t = tasks.rows()[0].task;
      expect(t.name).toBe('New name');
      expect(t.priority).toBe('critical');
      expect(t.notes).toBe('Hello');
    });

    it('adds, ticks and removes steps', async () => {
      const task = (await tasks.addFromText('With steps'))!;
      const projectId = state.projects()[0].id;
      await tasks.addSubtask(projectId, task.id, 'Step one');
      await tasks.addSubtask(projectId, task.id, 'Step two');
      const steps = tasks.rows()[0].task.subtasks!;
      expect(steps.length).toBe(2);
      await tasks.toggleSubtask(projectId, task.id, steps[0].id);
      expect(tasks.rows()[0].task.completionPercentage).toBe(50);
      await tasks.removeSubtask(projectId, task.id, steps[1].id);
      expect(tasks.rows()[0].task.subtasks!.length).toBe(1);
      expect(tasks.rows()[0].task.completionPercentage).toBe(100);
    });

    it('undo restores the previous state of the active project', async () => {
      const task = (await tasks.addFromText('Undo me'))!;
      await tasks.toggleDone(state.projects()[0].id, task.id);
      expect(tasks.rows()[0].task.status).toBe('completed');
      await state.undo();
      expect(tasks.rows()[0].task.status).toBe('todo');
    });
  });

  describe('deleting tasks', () => {
    it('asks first and deletes when confirmed', async () => {
      const task = (await tasks.addFromText('Delete me'))!;
      spyOn(dialog, 'confirm').and.resolveTo(true);
      expect(await tasks.remove(state.projects()[0].id, task.id)).toBeTrue();
      expect(tasks.rows().length).toBe(0);
    });

    it('keeps the task when the user cancels', async () => {
      const task = (await tasks.addFromText('Keep me'))!;
      spyOn(dialog, 'confirm').and.resolveTo(false);
      expect(await tasks.remove(state.projects()[0].id, task.id)).toBeFalse();
      expect(tasks.rows().length).toBe(1);
    });

    it('does nothing for a task that does not exist', async () => {
      const spy = spyOn(dialog, 'confirm').and.resolveTo(true);
      expect(await tasks.remove('x', 'y')).toBeFalse();
      expect(spy).not.toHaveBeenCalled();
    });
  });

  describe('across projects', () => {
    it('lists tasks from every active project but not archived ones', async () => {
      const a = await state.createFromTemplate('blank', { name: 'A' });
      const b = await state.createFromTemplate('blank', { name: 'B' });
      await tasks.addFromText('In A', a.id);
      await tasks.addFromText('In B', b.id);
      expect(tasks.rows().length).toBe(2);
      await state.archiveProject(b.id);
      expect(tasks.rows().map((r) => r.task.name)).toEqual(['In A']);
    });

    it('finds a task by ids', async () => {
      const task = (await tasks.addFromText('Find me'))!;
      const projectId = state.projects()[0].id;
      expect(tasks.findTask(projectId, task.id)?.task.name).toBe('Find me');
      expect(tasks.findTask(projectId, 'nope')).toBeNull();
    });
  });

  describe('keeping "today" fresh', () => {
    it('only changes when the calendar day changes', () => {
      const before = tasks.today();
      tasks.refreshToday();
      expect(tasks.today()).toBe(before);
    });
  });
});
