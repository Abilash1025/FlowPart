import { computed, inject, Injectable, signal } from '@angular/core';
import { format, parseISO } from 'date-fns';
import { Project, ProjectTask } from '../models/project.model';
import { parseQuickAdd } from '../utilities/quick-add.util';
import {
  addSubtask,
  addTaskToProject,
  BoardColumnId,
  createQuickTask,
  deleteTask,
  moveTaskToColumn,
  removeSubtask,
  rescheduleTask,
  TaskPatch,
  toggleSubtask,
  toggleTaskDone,
  updateTaskFields,
} from '../utilities/task-actions.util';
import { collectTaskRows, TaskRow } from '../utilities/task-views.util';
import { DialogService } from './dialog.service';
import { ProjectStateService } from './project-state.service';
import { ToastService } from './toast.service';

/** Everyday task operations that work across all projects. */
@Injectable({ providedIn: 'root' })
export class TaskService {
  private readonly state = inject(ProjectStateService);
  private readonly toast = inject(ToastService);
  private readonly dialog = inject(DialogService);

  /** The current day. Refreshed when the tab regains focus so "Today" never goes stale. */
  readonly today = signal<Date>(new Date());

  readonly rows = computed<TaskRow[]>(() => collectTaskRows(this.state.projects()));

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', () => this.refreshToday());
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) this.refreshToday();
      });
    }
  }

  refreshToday(): void {
    const now = new Date();
    if (format(now, 'yyyy-MM-dd') !== format(this.today(), 'yyyy-MM-dd')) this.today.set(now);
  }

  /** Adds a task from a sentence such as "Read chapter 4 friday !high #biology". */
  async addFromText(text: string, projectId?: string | null): Promise<ProjectTask | null> {
    const now = new Date();
    const parsed = parseQuickAdd(text, now);
    if (!parsed.name.trim()) return null;

    const targetId = await this.resolveProjectId(projectId);
    const task = createQuickTask(parsed, now);
    await this.state.updateProject(targetId, (project) => addTaskToProject(project, task));
    this.toast.success('Task added', `${task.name} • ${this.dueText(task.dueDate)}`);
    return task;
  }

  async toggleDone(projectId: string, taskId: string): Promise<void> {
    let spawned: ProjectTask | null = null;
    let nowDone = false;
    await this.state.updateProject(projectId, (project) => {
      const result = toggleTaskDone(project, taskId, new Date());
      spawned = result.spawned;
      nowDone = result.project.tasks.find((t) => t.id === taskId)?.status === 'completed';
      return result.project;
    });
    const next = spawned as ProjectTask | null;
    if (next) {
      this.toast.success('Done. See you next time', `The next one is due ${this.dueText(next.dueDate)}.`);
    } else if (nowDone) {
      this.toast.success('Task done', 'Nice work.');
    }
  }

  async moveToColumn(projectId: string, taskId: string, column: BoardColumnId): Promise<void> {
    let spawned: ProjectTask | null = null;
    await this.state.updateProject(projectId, (project) => {
      const result = moveTaskToColumn(project, taskId, column, new Date());
      spawned = result.spawned;
      return result.project;
    });
    const next = spawned as ProjectTask | null;
    if (next) this.toast.success('Done. See you next time', `The next one is due ${this.dueText(next.dueDate)}.`);
  }

  async reschedule(projectId: string, taskId: string, dueDate: string): Promise<void> {
    await this.state.updateProject(projectId, (project) => rescheduleTask(project, taskId, dueDate));
  }

  async update(projectId: string, taskId: string, patch: TaskPatch): Promise<void> {
    await this.state.updateProject(projectId, (project) => updateTaskFields(project, taskId, patch));
  }

  async addSubtask(projectId: string, taskId: string, title: string): Promise<void> {
    await this.state.updateProject(projectId, (project) => addSubtask(project, taskId, title));
  }

  async toggleSubtask(projectId: string, taskId: string, subtaskId: string): Promise<void> {
    await this.state.updateProject(projectId, (project) => toggleSubtask(project, taskId, subtaskId));
  }

  async removeSubtask(projectId: string, taskId: string, subtaskId: string): Promise<void> {
    await this.state.updateProject(projectId, (project) => removeSubtask(project, taskId, subtaskId));
  }

  /** Asks first, then deletes. Returns true when the task was removed. */
  async remove(projectId: string, taskId: string): Promise<boolean> {
    const task = this.state.projects().find((p) => p.id === projectId)?.tasks.find((t) => t.id === taskId);
    if (!task) return false;
    const confirmed = await this.dialog.confirm({
      title: 'Delete this task?',
      message: `"${task.name}" will be removed. You can undo this with the Undo button in the top bar.`,
      confirmLabel: 'Delete task',
      danger: true,
    });
    if (!confirmed) return false;
    await this.state.updateProject(projectId, (project) => deleteTask(project, taskId));
    return true;
  }

  findTask(projectId: string, taskId: string): { project: Project; task: ProjectTask } | null {
    const project = this.state.projects().find((p) => p.id === projectId);
    const task = project?.tasks.find((t) => t.id === taskId);
    return project && task ? { project, task } : null;
  }

  /** Uses the chosen project, else the active one, else creates a "My Tasks" project. */
  private async resolveProjectId(projectId?: string | null): Promise<string> {
    if (projectId && this.state.projects().some((p) => p.id === projectId)) return projectId;
    const active = this.state.activeProject();
    if (active && active.status !== 'archived') return active.id;
    const created = await this.state.createFromTemplate('blank', {
      name: 'My Tasks',
      owner: 'Me',
      description: 'Your everyday tasks.',
    });
    return created.id;
  }

  private dueText(dueDate: string): string {
    return format(parseISO(dueDate), 'EEE d MMM');
  }
}
