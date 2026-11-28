import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { PriorityLevel } from '../../../core/models/project.model';
import { TaskService } from '../../../core/services/task.service';
import { TaskUiService } from '../../../core/services/task-ui.service';
import { recurrenceLabel } from '../../../core/utilities/task-actions.util';
import { friendlyDue, isDone, isOverdue, subtaskProgress, TaskRow } from '../../../core/utilities/task-views.util';
import { IconComponent } from '../icon/icon.component';

export const PRIORITY_COLOR: Record<PriorityLevel, string> = {
  critical: '#C74747',
  high: '#D18B28',
  medium: '#4776A8',
  low: '#9A8F8F',
};

/** One task in a list: tick it off, or click it to open the details. */
@Component({
  selector: 'app-task-row',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fp-tr" [class.done]="done()" [class.overdue]="overdue()">
      <button
        type="button"
        class="fp-tr-check"
        [class.checked]="done()"
        [attr.aria-label]="done() ? 'Mark ' + row().task.name + ' as not done' : 'Mark ' + row().task.name + ' as done'"
        [attr.aria-pressed]="done()"
        (click)="toggle()"
      >
        @if (done()) {
          <app-icon name="check" [size]="13" [strokeWidth]="3" />
        }
      </button>

      <button type="button" class="fp-tr-body" (click)="open()">
        <span class="fp-tr-name">{{ row().task.name }}</span>
        <span class="fp-tr-meta">
          <span class="fp-tr-due" [class.late]="overdue()">{{ dueLabel() }}</span>
          @if (showProject()) {
            <span class="fp-tr-project">{{ row().projectName }}</span>
          }
          @if (progress(); as p) {
            <span class="fp-tr-sub"><app-icon name="list-todo" [size]="12" /> {{ p.done }}/{{ p.total }}</span>
          }
          @if (repeatText(); as r) {
            <span class="fp-tr-sub" [title]="r"><app-icon name="repeat" [size]="12" /> {{ r }}</span>
          }
          @for (tag of row().task.tags ?? []; track tag) {
            <span class="fp-tr-tag">#{{ tag }}</span>
          }
        </span>
      </button>

      <span
        class="fp-tr-prio"
        [style.background]="priorityColor()"
        [title]="row().task.priority + ' priority'"
        role="img"
        [attr.aria-label]="row().task.priority + ' priority'"
      ></span>
    </div>
  `,
  styles: [
    `
      .fp-tr {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 10px 14px;
        border-radius: 14px;
        background: #ffffff;
        border: 1px solid var(--fp-border);
        transition: box-shadow 0.18s var(--fp-ease), transform 0.18s var(--fp-ease), border-color 0.18s var(--fp-ease);
      }
      .fp-tr:hover {
        box-shadow: var(--fp-shadow-elev-1);
        border-color: var(--fp-primary-border);
        transform: translateY(-1px);
      }
      .fp-tr.overdue {
        border-left: 3px solid var(--fp-danger);
      }
      .fp-tr-check {
        width: 22px;
        height: 22px;
        flex-shrink: 0;
        border-radius: 50%;
        border: 2px solid var(--fp-border-strong);
        background: #ffffff;
        color: #ffffff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        padding: 0;
        transition: all 0.16s var(--fp-ease);
      }
      .fp-tr-check:hover {
        border-color: var(--fp-success);
        background: var(--fp-success-soft);
      }
      .fp-tr-check.checked {
        background: var(--fp-success);
        border-color: var(--fp-success);
      }
      .fp-tr-body {
        flex: 1;
        min-width: 0;
        text-align: left;
        background: transparent;
        border: none;
        padding: 0;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        gap: 3px;
      }
      .fp-tr-name {
        font-size: 14px;
        font-weight: 650;
        color: var(--fp-text-primary);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .fp-tr.done .fp-tr-name {
        color: var(--fp-text-muted);
        text-decoration: line-through;
      }
      .fp-tr-meta {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 4px 10px;
        font-size: 11.5px;
        color: var(--fp-text-secondary);
      }
      .fp-tr-due {
        font-weight: 700;
      }
      .fp-tr-due.late {
        color: var(--fp-danger);
      }
      .fp-tr-project {
        padding: 1px 8px;
        border-radius: 999px;
        background: var(--fp-bg-hover);
        color: var(--fp-text-secondary);
        font-weight: 600;
      }
      .fp-tr-sub {
        display: inline-flex;
        align-items: center;
        gap: 4px;
      }
      .fp-tr-tag {
        color: var(--fp-primary);
        font-weight: 600;
      }
      .fp-tr-prio {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        flex-shrink: 0;
      }
    `,
  ],
})
export class TaskRowComponent {
  private readonly tasks = inject(TaskService);
  private readonly ui = inject(TaskUiService);

  readonly row = input.required<TaskRow>();
  readonly showProject = input<boolean>(false);

  readonly done = computed(() => isDone(this.row().task));
  readonly overdue = computed(() => isOverdue(this.row().task, this.tasks.today()));
  readonly dueLabel = computed(() => friendlyDue(this.row().task.dueDate, this.tasks.today()));
  readonly progress = computed(() => subtaskProgress(this.row().task));
  readonly priorityColor = computed(() => PRIORITY_COLOR[this.row().task.priority]);
  readonly repeatText = computed(() => {
    const rule = this.row().task.recurrence;
    return rule && rule !== 'none' ? recurrenceLabel(rule) : null;
  });

  toggle(): void {
    void this.tasks.toggleDone(this.row().projectId, this.row().task.id);
  }

  open(): void {
    this.ui.open(this.row().projectId, this.row().task.id);
  }
}
