import { TestBed } from '@angular/core/testing';
import { flowPartDb } from '../database/flowpart.db';
import { ProjectStateService } from './project-state.service';

/**
 * These tests use the real browser database (IndexedDB) of the isolated test browser,
 * never the one used when you run the app yourself.
 */
describe('ProjectStateService (saving, undo, backup)', () => {
  let state: ProjectStateService;

  beforeEach(async () => {
    TestBed.configureTestingModule({});
    state = TestBed.inject(ProjectStateService);
    await state.loadAllFromIndexedDb();
    await state.clearAllLocalData();
  });

  afterAll(async () => {
    await flowPartDb.projects.clear();
    await flowPartDb.scenarios.clear();
    await flowPartDb.versions.clear();
    await flowPartDb.processDatasets.clear();
  });

  describe('creating projects', () => {
    it('saves a new project from a template and makes it the active one', async () => {
      const project = await state.createFromTemplate('software-dev', { name: 'Alpha' });
      expect(state.projects().length).toBe(1);
      expect(state.activeProject()?.id).toBe(project.id);
      expect(await flowPartDb.projects.get(project.id)).toBeDefined();
    });

    it('records an initial baseline version', async () => {
      const project = await state.createFromTemplate('product-launch');
      expect(state.activeProjectVersions().length).toBe(1);
      expect(state.activeProjectVersions()[0].projectId).toBe(project.id);
      expect(state.activeProjectVersions()[0].versionNumber).toBe(1);
    });

    it('survives a reload (data comes back from the database)', async () => {
      const project = await state.createFromTemplate('infra-deployment', { name: 'Persistent' });
      state.projects.set([]);
      await state.loadAllFromIndexedDb();
      expect(state.projects().map((p) => p.id)).toContain(project.id);
    });

    it('can create an empty project', async () => {
      const project = await state.createFromTemplate('blank', { name: 'Fresh start' });
      expect(project.tasks.length).toBe(0);
      expect(state.activeProject()?.name).toBe('Fresh start');
    });
  });

  describe('editing with undo and redo', () => {
    it('applies a change and saves it', async () => {
      const p = await state.createFromTemplate('software-dev', { name: 'Before' });
      await state.updateProject(p.id, (cur) => ({ ...cur, name: 'After' }));
      expect(state.activeProject()?.name).toBe('After');
      expect((await flowPartDb.projects.get(p.id))?.name).toBe('After');
      expect(state.saveStatus()).toBe('saved');
    });

    it('has nothing to undo right after creating a project', async () => {
      await state.createFromTemplate('software-dev');
      expect(state.canUndo()).toBeFalse();
      expect(state.canRedo()).toBeFalse();
    });

    it('undoes and redoes a change', async () => {
      const p = await state.createFromTemplate('software-dev', { name: 'One' });
      await state.updateProject(p.id, (cur) => ({ ...cur, name: 'Two' }));
      expect(state.canUndo()).toBeTrue();

      await state.undo();
      expect(state.activeProject()?.name).toBe('One');
      expect(state.canRedo()).toBeTrue();

      await state.redo();
      expect(state.activeProject()?.name).toBe('Two');
      expect(state.canRedo()).toBeFalse();
    });

    it('clears the redo list when a new change is made after an undo', async () => {
      const p = await state.createFromTemplate('software-dev', { name: 'One' });
      await state.updateProject(p.id, (cur) => ({ ...cur, name: 'Two' }));
      await state.undo();
      await state.updateProject(p.id, (cur) => ({ ...cur, name: 'Three' }));
      expect(state.canRedo()).toBeFalse();
    });

    it('keeps at most 30 steps of history', async () => {
      const p = await state.createFromTemplate('blank', { name: 'n0' });
      for (let i = 1; i <= 35; i += 1) {
        await state.updateProject(p.id, (cur) => ({ ...cur, name: `n${i}` }));
      }
      let undone = 0;
      while (state.canUndo()) {
        await state.undo();
        undone += 1;
      }
      expect(undone).toBe(30);
    });

    it('ignores edits to a project that no longer exists', async () => {
      await state.updateProject('missing-id', (cur) => ({ ...cur, name: 'x' }));
      expect(state.projects().length).toBe(0);
    });

    it('does not let a mutator change the saved copy by reference', async () => {
      const p = await state.createFromTemplate('software-dev');
      const before = state.activeProject()!.tasks.length;
      await state.updateProject(p.id, (cur) => {
        cur.tasks.pop();
        return cur;
      });
      await state.undo();
      expect(state.activeProject()!.tasks.length).toBe(before);
    });
  });

  describe('duplicate, archive and delete', () => {
    it('duplicates a project with a new id and "(Copy)" name', async () => {
      const p = await state.createFromTemplate('software-dev', { name: 'Original' });
      const copy = await state.duplicateProject(p.id);
      expect(copy).not.toBeNull();
      expect(copy!.id).not.toBe(p.id);
      expect(copy!.name).toBe('Original (Copy)');
      expect(copy!.tasks.length).toBe(p.tasks.length);
      expect(state.projects().length).toBe(2);
    });

    it('returns null when duplicating something that does not exist', async () => {
      expect(await state.duplicateProject('nope')).toBeNull();
    });

    it('archives and restores a project', async () => {
      const p = await state.createFromTemplate('software-dev');
      await state.archiveProject(p.id);
      expect(state.projects()[0].status).toBe('archived');
      await state.archiveProject(p.id, false);
      expect(state.projects()[0].status).toBe('active');
    });

    it('deletes a project together with its versions and scenarios, and picks another one', async () => {
      const a = await state.createFromTemplate('software-dev', { name: 'A' });
      const b = await state.createFromTemplate('product-launch', { name: 'B' });
      await state.deleteProject(b.id);
      expect(state.projects().map((p) => p.id)).toEqual([a.id]);
      expect(state.activeProject()?.id).toBe(a.id);
      expect(await flowPartDb.versions.where('projectId').equals(b.id).count()).toBe(0);
    });

    it('lets you delete the only project and returns to the empty state', async () => {
      const a = await state.createFromTemplate('software-dev');
      await state.deleteProject(a.id);
      expect(state.projects().length).toBe(0);
      expect(state.activeProject()).toBeNull();
    });
  });

  describe('saved versions', () => {
    it('creates numbered versions with the label you typed', async () => {
      const p = await state.createFromTemplate('software-dev');
      await state.createVersionSnapshot(p.id, 'Before client review');
      const versions = state.activeProjectVersions();
      expect(versions.map((v) => v.versionNumber)).toEqual([2, 1]);
      expect(versions[0].label).toBe('Before client review');
    });

    it('names an unnamed version automatically', async () => {
      const p = await state.createFromTemplate('software-dev');
      await state.createVersionSnapshot(p.id, '   ');
      expect(state.activeProjectVersions()[0].label).toBe('Snapshot v2');
    });

    it('restores an earlier version of the project', async () => {
      const p = await state.createFromTemplate('software-dev', { name: 'Original' });
      const baseline = state.activeProjectVersions()[0];
      await state.updateProject(p.id, (cur) => ({ ...cur, name: 'Changed' }));
      await state.restoreVersionSnapshot(baseline.id);
      expect(state.activeProject()?.name).toBe('Original');
    });
  });

  describe('backup and restore', () => {
    it('builds a backup that contains everything in the app', async () => {
      await state.createFromTemplate('software-dev');
      await state.createFromTemplate('product-launch');
      const bundle = state.buildFullBackupBundle();
      expect(bundle.application).toBe('FlowPart');
      expect(bundle.schemaVersion).toBe(1);
      expect(bundle.projects.length).toBe(2);
    });

    it('restores everything from a backup after the data was wiped', async () => {
      const a = await state.createFromTemplate('software-dev', { name: 'Keep me' });
      await state.createFromTemplate('product-launch', { name: 'Keep me too' });
      const json = JSON.stringify(state.buildFullBackupBundle());

      await state.clearAllLocalData();
      expect(state.projects().length).toBe(0);

      const result = await state.importJsonPayload(json);
      expect(result.importedProjects).toBe(2);
      expect(state.projects().length).toBe(2);
      expect(state.projects().find((p) => p.id === a.id)?.tasks.length).toBe(a.tasks.length);
    });

    it('imports a single exported project and avoids clashing with the existing copy', async () => {
      const a = await state.createFromTemplate('software-dev', { name: 'Shared' });
      const result = await state.importJsonPayload(JSON.stringify(a));
      expect(result.importedProjects).toBe(1);
      expect(state.projects().length).toBe(2);
      expect(new Set(state.projects().map((p) => p.id)).size).toBe(2);
    });

    it('explains a broken file in plain words', async () => {
      await expectAsync(state.importJsonPayload('this is { not json')).toBeRejectedWithError(/not valid JSON/i);
    });

    it('explains a file that is JSON but not a FlowPart file', async () => {
      await expectAsync(state.importJsonPayload('42')).toBeRejectedWithError(/does not contain a FlowPart/i);
      await expectAsync(state.importJsonPayload('null')).toBeRejectedWithError(/does not contain a FlowPart/i);
      await expectAsync(state.importJsonPayload('{"hello": "world"}')).toBeRejectedWithError(/Unrecognised/i);
    });

    it('leaves existing data untouched when an import fails', async () => {
      await state.createFromTemplate('software-dev');
      await expectAsync(state.importJsonPayload('oops')).toBeRejected();
      expect(state.projects().length).toBe(1);
    });

    it('wipes all local data on request', async () => {
      await state.createFromTemplate('software-dev');
      await state.clearAllLocalData();
      expect(await flowPartDb.projects.count()).toBe(0);
      expect(await flowPartDb.versions.count()).toBe(0);
      expect(state.activeProject()).toBeNull();
    });
  });

  describe('search', () => {
    it('returns nothing for an empty or whitespace query', async () => {
      await state.createFromTemplate('software-dev');
      expect(state.searchAll('')).toEqual([]);
      expect(state.searchAll('    ')).toEqual([]);
    });

    it('finds projects by name regardless of capital letters', async () => {
      await state.createFromTemplate('software-dev', { name: 'Zebra Platform' });
      const hits = state.searchAll('zEbRa');
      expect(hits.some((h) => h.entityType === 'Project' && h.title === 'Zebra Platform')).toBeTrue();
    });

    it('finds tasks, risks and team members and links each to the right page', async () => {
      const p = await state.createFromTemplate('software-dev');
      const task = state.searchAll(p.tasks[0].name.slice(0, 6)).find((h) => h.entityType === 'Task');
      expect(task?.route).toBe('/timeline-planner');
      const risk = state.searchAll(p.risks[0].name.slice(0, 6)).find((h) => h.entityType === 'Risk');
      expect(risk?.route).toBe('/risk-analysis');
      const person = state.searchAll(p.resources[0].name.slice(0, 4)).find((h) => h.entityType === 'Resource');
      expect(person?.route).toBe('/resource-planner');
    });

    it('returns an empty list when nothing matches and caps long result lists', async () => {
      await state.createFromTemplate('software-dev');
      expect(state.searchAll('qqqqzzzzxxxx')).toEqual([]);
      expect(state.searchAll('e').length).toBeLessThanOrEqual(14);
    });
  });
});
