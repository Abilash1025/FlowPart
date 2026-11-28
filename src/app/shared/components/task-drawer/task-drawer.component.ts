import { ChangeDetectionStrategy, Component, computed, HostListener, inject } from '@angular/core';
import { PriorityLevel, RecurrenceRule, TaskStatus } from '../../../core/models/project.model';
import { TaskService } from '../../../core/services/task.service';
import { TaskUiService } from '../../../core/services/task-ui.service';
import { IconComponent } from '../icon/icon.component';

const PRIORITIES: PriorityLevel[] = ['low', 'medium', 'high', 'critical'];
const REPEATS: { value: RecurrenceRule; label: string }[] = [
  { value: 'none', label: 'Does not repeat' },
  { value: 'daily', label: 'Every day' },
  { value: 'weekdays', label: 'Every weekday' },
  { value: 'weekly', label: 'Every week' },
  { value: 'monthly', label: 'Every month' },
];
const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'Not started',
  'in-progress': 'In progress',
  review: 'In review',
  blocked: 'Blocked',
  completed: 'Done',
};

/** Side panel to view and edit one task. Every change is saved straight away. */
@Component({
  selector: 'app-task-drawer',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (current(); as c) {
      <div class="fp-td-backdrop" (click)="close()"></div>
      <aside class="fp-td" role="dialog" aria-modal="true" aria-label="Task details">
        <header class="fp-td-head">
          <span class="fp-td-project">{{ c.project.name }}</span>
          <button type="button" class="fp-btn fp-btn-icon" (click)="close()" aria-label="Close task details">
            <app-icon name="x" [size]="16" />
          </button>
        </header>

        <div class="fp-td-body">
          <label class="fp-label" for="td-name">What needs to be done?</label>
          <input
            #nameBox
            id="td-name"
            class="fp-input fp-td-name"
            [value]="c.task.name"
            maxlength="200"
            (blur)="saveName(nameBox.value)"
            (keydown.enter)="nameBox.blur()"
          />

          <div class="row g-3 mt-0">
            <div class="col-6">
              <label class="fp-label" for="td-due">Due date</label>
              <input
                #dueBox
                id="td-due"
                type="date"
                class="fp-input"
                [value]="c.task.dueDate.slice(0, 10)"
                (change)="saveDue(dueBox.value)"
              />
            </div>
            <div class="col-6">
              <label class="fp-label" for="td-status">Progress</label>
              <select #statusBox id="td-status" class="fp-select" (change)="saveStatus(statusBox.value)">
                @for (s of statusOptions(); track s) {
                  <option [value]="s" [selected]="s === c.task.status">{{ statusLabel(s) }}</option>
                }
              </select>
            </div>
            <div class="col-6">
              <label class="fp-label" for="td-prio">Priority</label>
              <select #prioBox id="td-prio" class="fp-select" (change)="savePriority(prioBox.value)">
                @for (p of priorities; track p) {
                  <option [value]="p" [selected]="p === c.task.priority">{{ p[0].toUpperCase() + p.slice(1) }}</option>
                }
              </select>
            </div>
            <div class="col-6">
              <label class="fp-label" for="td-repeat">Repeat</label>
              <select #repeatBox id="td-repeat" class="fp-select" (change)="saveRepeat(repeatBox.value)">
                @for (r of repeats; track r.value) {
                  <option [value]="r.value" [selected]="r.value === (c.task.recurrence ?? 'none')">{{ r.label }}</option>
                }
              </select>
            </div>
          </div>

          <label class="fp-label mt-3" for="td-tags">Tags (separate with commas)</label>
          <input
            #tagsBox
            id="td-tags"
            class="fp-input"
            [value]="(c.task.tags ?? []).join(', ')"
            placeholder="for example: biology, lab"
            (blur)="saveTags(tagsBox.value)"
            (keydown.enter)="tagsBox.blur()"
          />

          <div class="d-flex align-items-center justify-content-between mt-3 mb-1">
            <label class="fp-label m-0" for="td-sub">Steps</label>
            @if (c.task.subtasks && c.task.subtasks.length > 0) {
              <span class="fp-td-count">{{ doneSteps() }}/{{ c.task.subtasks.length }} done</span>
            }
          </div>
          <ul class="fp-td-steps">
            @for (s of c.task.subtasks ?? []; track s.id) {
              <li>
                <button
                  type="button"
                  class="fp-td-step-check"
                  [class.checked]="s.done"
                  [attr.aria-label]="(s.done ? 'Mark not done: ' : 'Mark done: ') + s.title"
                  [attr.aria-pressed]="s.done"
                  (click)="toggleStep(s.id)"
                >
                  @if (s.done) {
                    <app-icon name="check" [size]="11" [strokeWidth]="3" />
                  }
                </button>
                <span [class.done]="s.done">{{ s.title }}</span>
                <button type="button" class="fp-td-step-remove" (click)="removeStep(s.id)" [attr.aria-label]="'Remove step ' + s.title">
                  <app-icon name="x" [size]="13" />
                </button>
              </li>
            }
          </ul>
          <input
            #stepBox
            id="td-sub"
            class="fp-input"
            placeholder="Add a step and press Enter"
            maxlength="120"
            (keydown.enter)="addStep(stepBox)"
          />

          <label class="fp-label mt-3" for="td-notes">Notes</label>
          <textarea
            #notesBox
            id="td-notes"
            class="fp-textarea"
            style="min-height: 90px"
            [value]="c.task.notes ?? ''"
            placeholder="Links, ideas or anything you want to remember"
            (blur)="saveNotes(notesBox.value)"
          ></textarea>
        </div>

        <footer class="fp-td-foot">
          <button type="button" class="fp-btn fp-btn-danger" (click)="remove()">
            <app-icon name="trash-2" [size]="15" />
            <span>Delete task</span>
          </button>
          <span class="fp-td-saved">Changes save automatically</span>
        </footer>
      </aside>
    }
  `,
  styles: [
    `
      .fp-td-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(41, 36, 36, 0.32);
        z-index: 1040;
      }
      .fp-td {
        position: fixed;
        top: 12px;
        right: 12px;
        bottom: 12px;
        width: min(440px, calc(100vw - 24px));
        background: #ffffff;
        border-radius: 20px;
        box-shadow: var(--fp-shadow-elev-3);
        z-index: 1045;
        display: flex;
        flex-direction: column;
        animation: fp-td-in 0.22s var(--fp-ease);
      }
      @keyframes fp-td-in {
        from {
          transform: translateX(24px);
          opacity: 0;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .fp-td {
          animation: none;
        }
      }
      .fp-td-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 14px 16px 6px 20px;
      }
      .fp-td-project {
        font-size: 11.5px;
        font-weight: 800;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: var(--fp-primary);
      }
      .fp-td-body {
        flex: 1;
        overflow-y: auto;
        padding: 6px 20px 16px;
      }
      .fp-td-name {
        font-size: 16px;
        font-weight: 700;
      }
      .fp-td-count {
        font-size: 11.5px;
        color: var(--fp-text-secondary);
        font-weight: 600;
      }
      .fp-td-steps {
        list-style: none;
        margin: 0 0 8px;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .fp-td-steps li {
        display: flex;
        align-items: center;
        gap: 10px;
        font-size: 13.5px;
        padding: 4px 2px;
      }
      .fp-td-steps li span.done {
        text-decoration: line-through;
        color: var(--fp-text-muted);
      }
      .fp-td-steps li span:not(.fp-td-count) {
        flex: 1;
      }
      .fp-td-step-check {
        width: 18px;
        height: 18px;
        border-radius: 6px;
        border: 2px solid var(--fp-border-strong);
        background: #ffffff;
        color: #ffffff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 0;
        cursor: pointer;
      }
      .fp-td-step-check.checked {
        background: var(--fp-success);
        border-color: var(--fp-success);
      }
      .fp-td-step-remove {
        border: none;
        background: transparent;
        color: var(--fp-text-muted);
        cursor: pointer;
        padding: 2px;
        border-radius: 6px;
      }
      .fp-td-step-remove:hover {
        color: var(--fp-danger);
        background: var(--fp-danger-soft);
      }
      .fp-td-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 12px 20px 16px;
        border-top: 1px solid var(--fp-border);
      }
      .fp-td-saved {
        font-size: 11.5px;
        color: var(--fp-text-muted);
      }
    `,
  ],
})
export class TaskDrawerComponent {
  private readonly tasks = inject(TaskService);
  private readonly ui = inject(TaskUiService);

  readonly priorities = PRIORITIES;
  readonly repeats = REPEATS;

  readonly current = computed(() => {
    const open = this.ui.openTask();
    if (!open) return null;
    // Read the project list so the panel refreshes after every save.
    this.tasks.rows();
    return this.tasks.findTask(open.projectId, open.taskId);
  });

  readonly statusOptions = computed<TaskStatus[]>(() => {
    const base: TaskStatus[] = ['todo', 'in-progress', 'completed'];
    const status = this.current()?.task.status;
    return status && !base.includes(status) ? [...base, status] : base;
  });

  readonly doneSteps = computed(() => (this.current()?.task.subtasks ?? []).filter((s) => s.done).length);

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.ui.openTask()) this.close();
  }

  statusLabel(status: TaskStatus): string {
    return STATUS_LABELS[status];
  }

  close(): void {
    this.ui.close();
  }

  private ids(): { projectId: string; taskId: string } | null {
    const open = this.ui.openTask();
    return open ? { projectId: open.projectId, taskId: open.taskId } : null;
  }

  saveName(value: string): void {
    const ids = this.ids();
    const c = this.current();
    if (!ids || !c) return;
    const clean = value.trim();
    if (!clean || clean === c.task.name) return;
    void this.tasks.update(ids.projectId, ids.taskId, { name: clean });
  }

  saveDue(value: string): void {
    const ids = this.ids();
    if (!ids || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return;
    void this.tasks.update(ids.projectId, ids.taskId, { dueDate: value });
  }

  saveStatus(value: string): void {
    const ids = this.ids();
    if (!ids || !(value in STATUS_LABELS)) return;
    void this.tasks.update(ids.projectId, ids.taskId, { status: value as TaskStatus });
  }

  savePriority(value: string): void {
    const ids = this.ids();
    if (!ids || !PRIORITIES.includes(value as PriorityLevel)) return;
    void this.tasks.update(ids.projectId, ids.taskId, { priority: value as PriorityLevel });
  }

  saveRepeat(value: string): void {
    const ids = this.ids();
    if (!ids || !REPEATS.some((r) => r.value === value)) return;
    void this.tasks.update(ids.projectId, ids.taskId, { recurrence: value as RecurrenceRule });
  }

  saveTags(value: string): void {
    const ids = this.ids();
    if (!ids) return;
    const tags = [
      ...new Set(
        value
          .split(',')
          .map((t) => t.trim().replace(/^#/, '').toLowerCase())
          .filter(Boolean)
      ),
    ];
    void this.tasks.update(ids.projectId, ids.taskId, { tags });
  }

  saveNotes(value: string): void {
    const ids = this.ids();
    const c = this.current();
    if (!ids || !c || value === (c.task.notes ?? '')) return;
    void this.tasks.update(ids.projectId, ids.taskId, { notes: value });
  }

  addStep(box: HTMLInputElement): void {
    const ids = this.ids();
    const title = box.value.trim();
    if (!ids || !title) return;
    box.value = '';
    void this.tasks.addSubtask(ids.projectId, ids.taskId, title);
  }

  toggleStep(subtaskId: string): void {
    const ids = this.ids();
    if (ids) void this.tasks.toggleSubtask(ids.projectId, ids.taskId, subtaskId);
  }

  removeStep(subtaskId: string): void {
    const ids = this.ids();
    if (ids) void this.tasks.removeSubtask(ids.projectId, ids.taskId, subtaskId);
  }

  async remove(): Promise<void> {
    const ids = this.ids();
    if (!ids) return;
    if (await this.tasks.remove(ids.projectId, ids.taskId)) this.close();
  }
}
