import { computed, inject, Injectable, signal } from '@angular/core';
import { v4 as uuidv4 } from 'uuid';
import { simulateScenario } from '../algorithms/scenario.algorithm';
import { flowPartDb } from '../database/flowpart.db';
import {
  ProcessDataset,
  Project,
  ProjectVersionSnapshot,
  Scenario,
  VisualWorkspaceState,
} from '../models/project.model';
import { createProjectFromTemplate } from '../utilities/project-templates.util';
import {
  applyWorkspaceChangesToProject,
  syncWorkspaceFromProject,
} from '../utilities/workspace-sync.util';
import { PreferencesService } from './preferences.service';
import { ToastService } from './toast.service';

export type SaveStatus = 'saved' | 'saving' | 'error';

export interface SearchHit {
  projectId: string;
  projectName: string;
  entityType: 'Project' | 'Task' | 'Milestone' | 'Risk' | 'Resource' | 'Lifecycle';
  title: string;
  subtitle: string;
  route: string;
}

export interface FullBackupBundle {
  application: 'FlowPart';
  schemaVersion: 1;
  exportedAt: string;
  projects: Project[];
  scenarios: Scenario[];
  processDatasets: ProcessDataset[];
}

@Injectable({ providedIn: 'root' })
export class ProjectStateService {
  private readonly prefsService = inject(PreferencesService);
  private readonly toast = inject(ToastService);

  readonly initialized = signal<boolean>(false);
  readonly projects = signal<Project[]>([]);
  readonly activeProjectId = signal<string | null>(null);
  readonly scenarios = signal<Scenario[]>([]);
  readonly processDatasets = signal<ProcessDataset[]>([]);
  readonly versions = signal<ProjectVersionSnapshot[]>([]);
  readonly saveStatus = signal<SaveStatus>('saved');
  readonly lastSavedAt = signal<string | null>(null);
  readonly storageBytesUsed = signal<number>(0);
  readonly storageQuotaBytes = signal<number>(0);
  readonly createProjectModalOpen = signal<boolean>(false);
  /** Template to highlight when the create dialog opens (for example from an empty screen). */
  readonly createProjectPreselect = signal<string | null>(null);

  // Per-project Undo/Redo history stacks
  private readonly undoStacks = new Map<string, Project[]>();
  private readonly redoStacks = new Map<string, Project[]>();
  private readonly historyRevision = signal<number>(0);

  readonly activeProject = computed<Project | null>(() => {
    const id = this.activeProjectId();
    const list = this.projects();
    if (!id) return list.find((p) => p.status !== 'archived') ?? list[0] ?? null;
    return list.find((p) => p.id === id) ?? list[0] ?? null;
  });

  readonly activeProjectScenarios = computed<Scenario[]>(() => {
    const active = this.activeProject();
    if (!active) return [];
    return this.scenarios().filter((s) => s.projectId === active.id);
  });

  readonly activeProjectVersions = computed<ProjectVersionSnapshot[]>(() => {
    const active = this.activeProject();
    if (!active) return [];
    return this.versions()
      .filter((v) => v.projectId === active.id)
      .sort((a, b) => b.versionNumber - a.versionNumber);
  });

  readonly canUndo = computed<boolean>(() => {
    this.historyRevision();
    const active = this.activeProject();
    if (!active) return false;
    return (this.undoStacks.get(active.id)?.length ?? 0) > 0;
  });

  readonly canRedo = computed<boolean>(() => {
    this.historyRevision();
    const active = this.activeProject();
    if (!active) return false;
    return (this.redoStacks.get(active.id)?.length ?? 0) > 0;
  });

  constructor() {
    void this.loadAllFromIndexedDb();
  }

  async loadAllFromIndexedDb(): Promise<void> {
    try {
      const [projects, scenarios, datasets, versions] = await Promise.all([
        flowPartDb.projects.orderBy('updatedAt').reverse().toArray(),
        flowPartDb.scenarios.toArray(),
        flowPartDb.processDatasets.orderBy('importedAt').reverse().toArray(),
        flowPartDb.versions.toArray(),
      ]);

      this.projects.set(projects);
      this.scenarios.set(scenarios);
      this.processDatasets.set(datasets);
      this.versions.set(versions);

      const savedId = this.prefsService.prefs().lastActiveProjectId;
      if (savedId && projects.some((p) => p.id === savedId)) {
        this.activeProjectId.set(savedId);
      } else if (projects.length > 0) {
        const firstActive = projects.find((p) => p.status !== 'archived') ?? projects[0];
        this.activeProjectId.set(firstActive.id);
      }

      await this.refreshStorageEstimate();
    } catch (err) {
      this.saveStatus.set('error');
      this.toast.error(
        'Local Database Error',
        err instanceof Error ? err.message : 'Unable to read IndexedDB storage.'
      );
    } finally {
      this.initialized.set(true);
    }
  }

  selectProject(projectId: string): void {
    if (!this.projects().some((p) => p.id === projectId)) return;
    this.activeProjectId.set(projectId);
    this.prefsService.update({ lastActiveProjectId: projectId });
  }

  openCreateProjectModal(templateId?: string): void {
    this.createProjectPreselect.set(templateId ?? null);
    this.createProjectModalOpen.set(true);
  }

  closeCreateProjectModal(): void {
    this.createProjectModalOpen.set(false);
  }

  async createFromTemplate(
    templateId: string,
    overrides?: {
      name?: string;
      description?: string;
      owner?: string;
      startDate?: string;
      priority?: Project['priority'];
    }
  ): Promise<Project> {
    const project = createProjectFromTemplate(templateId, overrides);
    await this.persistProject(project, false);
    await this.createVersionSnapshot(project.id, 'Initial project baseline');
    this.selectProject(project.id);
    this.toast.success('Project Created', `"${project.name}" saved to browser storage.`);
    return project;
  }

  async updateProject(
    projectId: string,
    mutator: (current: Project) => Project,
    options?: { syncFromWorkspace?: boolean; recordUndo?: boolean }
  ): Promise<void> {
    const existing = this.projects().find((p) => p.id === projectId);
    if (!existing) return;

    if (options?.recordUndo !== false) {
      this.pushUndoState(existing);
    }

    let next = mutator(JSON.parse(JSON.stringify(existing)) as Project);
    next.updatedAt = new Date().toISOString();

    if (!options?.syncFromWorkspace) {
      next.workspace = syncWorkspaceFromProject(next);
    }

    await this.persistProject(next, true);
  }

  async updateWorkspace(
    projectId: string,
    workspace: VisualWorkspaceState,
    recordUndo = true
  ): Promise<void> {
    await this.updateProject(
      projectId,
      (curr) => applyWorkspaceChangesToProject(curr, workspace),
      { syncFromWorkspace: true, recordUndo }
    );
  }

  private pushUndoState(snapshot: Project): void {
    const stack = this.undoStacks.get(snapshot.id) ?? [];
    stack.push(JSON.parse(JSON.stringify(snapshot)) as Project);
    if (stack.length > 30) stack.shift();
    this.undoStacks.set(snapshot.id, stack);
    this.redoStacks.set(snapshot.id, []);
    this.historyRevision.update((v) => v + 1);
  }

  async undo(): Promise<void> {
    const active = this.activeProject();
    if (!active) return;
    const stack = this.undoStacks.get(active.id) ?? [];
    const previous = stack.pop();
    if (!previous) return;

    const redo = this.redoStacks.get(active.id) ?? [];
    redo.push(JSON.parse(JSON.stringify(active)) as Project);
    this.redoStacks.set(active.id, redo);
    this.undoStacks.set(active.id, stack);
    this.historyRevision.update((v) => v + 1);

    previous.updatedAt = new Date().toISOString();
    await this.persistProject(previous, true);
    this.toast.info('Change Undone', `Restored previous state of "${previous.name}".`);
  }

  async redo(): Promise<void> {
    const active = this.activeProject();
    if (!active) return;
    const redo = this.redoStacks.get(active.id) ?? [];
    const nextState = redo.pop();
    if (!nextState) return;

    const stack = this.undoStacks.get(active.id) ?? [];
    stack.push(JSON.parse(JSON.stringify(active)) as Project);
    this.undoStacks.set(active.id, stack);
    this.redoStacks.set(active.id, redo);
    this.historyRevision.update((v) => v + 1);

    nextState.updatedAt = new Date().toISOString();
    await this.persistProject(nextState, true);
    this.toast.info('Change Redone', `Re-applied change to "${nextState.name}".`);
  }

  private async persistProject(project: Project, isUpdate: boolean): Promise<void> {
    this.saveStatus.set('saving');
    try {
      await flowPartDb.projects.put(project);
      this.projects.update((list) => {
        if (!isUpdate && !list.some((p) => p.id === project.id)) {
          return [project, ...list];
        }
        return list.map((p) => (p.id === project.id ? project : p));
      });
      this.saveStatus.set('saved');
      this.lastSavedAt.set(new Date().toISOString());
      await this.refreshStorageEstimate();
    } catch (err) {
      this.saveStatus.set('error');
      this.toast.error(
        'Save Failed',
        err instanceof Error ? err.message : 'Unable to persist project to IndexedDB.'
      );
    }
  }

  async duplicateProject(projectId: string): Promise<Project | null> {
    const src = this.projects().find((p) => p.id === projectId);
    if (!src) return null;
    const now = new Date().toISOString();
    const copy: Project = {
      ...(JSON.parse(JSON.stringify(src)) as Project),
      id: uuidv4(),
      name: `${src.name} (Copy)`,
      createdAt: now,
      updatedAt: now,
    };
    await this.persistProject(copy, false);
    this.selectProject(copy.id);
    this.toast.success('Project Duplicated', `Created "${copy.name}".`);
    return copy;
  }

  async archiveProject(projectId: string, archive = true): Promise<void> {
    await this.updateProject(projectId, (curr) => ({
      ...curr,
      status: archive ? 'archived' : 'active',
    }));
    this.toast.info(archive ? 'Project Archived' : 'Project Restored');
  }

  async deleteProject(projectId: string): Promise<void> {
    const target = this.projects().find((p) => p.id === projectId);
    if (!target) return;
    await flowPartDb.transaction(
      'rw',
      flowPartDb.projects,
      flowPartDb.scenarios,
      flowPartDb.versions,
      async () => {
        await flowPartDb.projects.delete(projectId);
        await flowPartDb.scenarios.where('projectId').equals(projectId).delete();
        await flowPartDb.versions.where('projectId').equals(projectId).delete();
      }
    );

    this.projects.update((list) => list.filter((p) => p.id !== projectId));
    this.scenarios.update((list) => list.filter((s) => s.projectId !== projectId));
    this.versions.update((list) => list.filter((v) => v.projectId !== projectId));
    this.undoStacks.delete(projectId);
    this.redoStacks.delete(projectId);

    if (this.activeProjectId() === projectId) {
      const fallback = this.projects()[0]?.id ?? null;
      this.activeProjectId.set(fallback);
      this.prefsService.update({ lastActiveProjectId: fallback });
    }
    await this.refreshStorageEstimate();
    this.toast.success('Project Deleted', `"${target.name}" removed from browser storage.`);
  }

  // Version History Snapshots
  async createVersionSnapshot(projectId: string, label: string): Promise<void> {
    const proj = this.projects().find((p) => p.id === projectId);
    if (!proj) return;
    const currentVersions = this.versions().filter((v) => v.projectId === projectId);
    const nextNum =
      currentVersions.reduce((max, v) => Math.max(max, v.versionNumber), 0) + 1;

    const snap: ProjectVersionSnapshot = {
      id: uuidv4(),
      projectId,
      versionNumber: nextNum,
      label: label.trim() || `Snapshot v${nextNum}`,
      createdAt: new Date().toISOString(),
      snapshot: JSON.parse(JSON.stringify(proj)) as Project,
    };

    await flowPartDb.versions.put(snap);
    this.versions.update((list) => [snap, ...list]);
    await this.refreshStorageEstimate();
  }

  async restoreVersionSnapshot(versionId: string): Promise<void> {
    const snap = this.versions().find((v) => v.id === versionId);
    if (!snap) return;
    const restored: Project = {
      ...(JSON.parse(JSON.stringify(snap.snapshot)) as Project),
      updatedAt: new Date().toISOString(),
    };
    await this.persistProject(restored, true);
    this.toast.success('Version Restored', `Restored v${snap.versionNumber}: ${snap.label}`);
  }

  // Scenario Lab CRUD
  async saveScenario(scenario: Scenario): Promise<void> {
    const updated = { ...scenario, updatedAt: new Date().toISOString() };
    await flowPartDb.scenarios.put(updated);
    this.scenarios.update((list) => {
      const exists = list.some((s) => s.id === updated.id);
      return exists
        ? list.map((s) => (s.id === updated.id ? updated : s))
        : [updated, ...list];
    });
    await this.refreshStorageEstimate();
  }

  async duplicateScenario(scenarioId: string): Promise<Scenario | null> {
    const src = this.scenarios().find((s) => s.id === scenarioId);
    if (!src) return null;
    const now = new Date().toISOString();
    const copy: Scenario = {
      ...(JSON.parse(JSON.stringify(src)) as Scenario),
      id: uuidv4(),
      name: `${src.name} (Copy)`,
      createdAt: now,
      updatedAt: now,
    };
    await this.saveScenario(copy);
    this.toast.success('Scenario Duplicated', copy.name);
    return copy;
  }

  async deleteScenario(scenarioId: string): Promise<void> {
    await flowPartDb.scenarios.delete(scenarioId);
    this.scenarios.update((list) => list.filter((s) => s.id !== scenarioId));
    await this.refreshStorageEstimate();
  }

  async promoteScenarioToBaseline(scenarioId: string): Promise<void> {
    const scenario = this.scenarios().find((s) => s.id === scenarioId);
    if (!scenario) return;
    const baseline = this.projects().find((p) => p.id === scenario.projectId);
    if (!baseline) return;

    await this.createVersionSnapshot(
      baseline.id,
      `Pre-promotion backup before "${scenario.name}"`
    );

    const output = simulateScenario(baseline, scenario);
    const promoted: Project = {
      ...output.simulatedProject,
      id: baseline.id,
      updatedAt: new Date().toISOString(),
    };
    promoted.workspace = syncWorkspaceFromProject(promoted);
    this.pushUndoState(baseline);
    await this.persistProject(promoted, true);
    this.toast.success(
      'Scenario Promoted',
      `"${scenario.name}" is now the active project baseline.`
    );
  }

  // Process Datasets
  async saveProcessDataset(dataset: ProcessDataset): Promise<void> {
    await flowPartDb.processDatasets.put(dataset);
    this.processDatasets.update((list) => {
      const exists = list.some((d) => d.id === dataset.id);
      return exists
        ? list.map((d) => (d.id === dataset.id ? dataset : d))
        : [dataset, ...list];
    });
    await this.refreshStorageEstimate();
  }

  async deleteProcessDataset(datasetId: string): Promise<void> {
    await flowPartDb.processDatasets.delete(datasetId);
    this.processDatasets.update((list) => list.filter((d) => d.id !== datasetId));
    await this.refreshStorageEstimate();
  }

  // Import Project or Full Backup JSON
  async importJsonPayload(jsonText: string): Promise<{ importedProjects: number }> {
    let parsed: Partial<FullBackupBundle & Project>;
    try {
      parsed = JSON.parse(jsonText) as Partial<FullBackupBundle & Project>;
    } catch {
      throw new Error('That file is not valid JSON. Choose a FlowPart backup or project file (.json).');
    }
    if (parsed === null || typeof parsed !== 'object') {
      throw new Error('That file does not contain a FlowPart project or backup.');
    }

    if (parsed.application === 'FlowPart' && Array.isArray(parsed.projects)) {
      for (const proj of parsed.projects) {
        if (proj?.id && proj?.name) {
          proj.workspace = syncWorkspaceFromProject(proj);
          await flowPartDb.projects.put(proj);
        }
      }
      for (const scen of parsed.scenarios ?? []) {
        if (scen?.id) await flowPartDb.scenarios.put(scen);
      }
      for (const ds of parsed.processDatasets ?? []) {
        if (ds?.id) await flowPartDb.processDatasets.put(ds);
      }
      await this.loadAllFromIndexedDb();
      return { importedProjects: parsed.projects.length };
    }

    if (parsed.name && Array.isArray(parsed.tasks)) {
      const importedProj: Project = {
        ...(parsed as Project),
        id: this.projects().some((p) => p.id === parsed.id)
          ? uuidv4()
          : parsed.id || uuidv4(),
        updatedAt: new Date().toISOString(),
      };
      importedProj.workspace = syncWorkspaceFromProject(importedProj);
      await this.persistProject(importedProj, false);
      this.selectProject(importedProj.id);
      return { importedProjects: 1 };
    }

    throw new Error('Unrecognised FlowPart JSON file structure.');
  }

  buildFullBackupBundle(): FullBackupBundle {
    return {
      application: 'FlowPart',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      projects: this.projects(),
      scenarios: this.scenarios(),
      processDatasets: this.processDatasets(),
    };
  }

  async clearAllLocalData(): Promise<void> {
    await flowPartDb.transaction(
      'rw',
      flowPartDb.projects,
      flowPartDb.scenarios,
      flowPartDb.versions,
      flowPartDb.processDatasets,
      async () => {
        await flowPartDb.projects.clear();
        await flowPartDb.scenarios.clear();
        await flowPartDb.versions.clear();
        await flowPartDb.processDatasets.clear();
      }
    );
    this.projects.set([]);
    this.scenarios.set([]);
    this.versions.set([]);
    this.processDatasets.set([]);
    this.activeProjectId.set(null);
    this.undoStacks.clear();
    this.redoStacks.clear();
    await this.refreshStorageEstimate();
  }

  searchAll(query: string): SearchHit[] {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const hits: SearchHit[] = [];

    for (const p of this.projects()) {
      if (p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)) {
        hits.push({
          projectId: p.id,
          projectName: p.name,
          entityType: 'Project',
          title: p.name,
          subtitle: `${p.category} • ${p.status}`,
          route: '/projects',
        });
      }
      for (const t of p.tasks) {
        if (t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q)) {
          hits.push({
            projectId: p.id,
            projectName: p.name,
            entityType: 'Task',
            title: t.name,
            subtitle: `${p.name} • Due ${t.dueDate}`,
            route: '/timeline-planner',
          });
        }
      }
      for (const m of p.milestones) {
        if (m.name.toLowerCase().includes(q)) {
          hits.push({
            projectId: p.id,
            projectName: p.name,
            entityType: 'Milestone',
            title: m.name,
            subtitle: `${p.name} • Target ${m.targetDate}`,
            route: '/timeline-planner',
          });
        }
      }
      for (const r of p.risks) {
        if (r.name.toLowerCase().includes(q) || r.mitigationStrategy.toLowerCase().includes(q)) {
          hits.push({
            projectId: p.id,
            projectName: p.name,
            entityType: 'Risk',
            title: r.name,
            subtitle: `${p.name} • P${r.probability}×I${r.impact}`,
            route: '/risk-analysis',
          });
        }
      }
      for (const res of p.resources) {
        if (res.name.toLowerCase().includes(q)) {
          hits.push({
            projectId: p.id,
            projectName: p.name,
            entityType: 'Resource',
            title: res.name,
            subtitle: `${p.name} • ${res.type}`,
            route: '/resource-planner',
          });
        }
      }
    }

    return hits.slice(0, 14);
  }

  async refreshStorageEstimate(): Promise<void> {
    try {
      const approxJsonBytes = new Blob([
        JSON.stringify({
          p: this.projects(),
          s: this.scenarios(),
          d: this.processDatasets(),
        }),
      ]).size;

      if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
        const est = await navigator.storage.estimate();
        this.storageBytesUsed.set(Math.max(approxJsonBytes, est.usage ?? approxJsonBytes));
        this.storageQuotaBytes.set(est.quota ?? 0);
      } else {
        this.storageBytesUsed.set(approxJsonBytes);
      }
    } catch {
      // Fallback silently
    }
  }
}
