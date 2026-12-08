import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { ProjectStateService } from '../../../core/services/project-state.service';
import { TaskService } from '../../../core/services/task.service';
import { recurrenceLabel } from '../../../core/utilities/task-actions.util';
import { parseQuickAdd } from '../../../core/utilities/quick-add.util';
import { friendlyDue } from '../../../core/utilities/task-views.util';
import { IconComponent } from '../icon/icon.component';

/** One box to add a task by typing a sentence. */
@Component({
  selector: 'app-quick-add',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="fp-qa fp-card" (submit)="$event.preventDefault(); submit()">
      <div class="fp-qa-row">
        <span class="fp-qa-plus" aria-hidden="true"><app-icon name="plus" [size]="18" /></span>
        <input
          #box
          type="text"
          class="fp-qa-input"
          [value]="text()"
          (input)="text.set(box.value)"
          [placeholder]="placeholder()"
          aria-label="Add a task"
          autocomplete="off"
          maxlength="200"
        />
        @if (projects().length > 1) {
          <select
            #target
            class="fp-select fp-qa-project"
            aria-label="Project for the new task"
            (change)="projectId.set(target.value || null)"
          >
            <option value="">{{ activeName() }}</option>
            @for (p of otherProjects(); track p.id) {
              <option [value]="p.id">{{ p.name }}</option>
            }
          </select>
        }
        <button type="submit" class="fp-btn fp-btn-primary" [disabled]="!canSubmit() || busy()">
          Add task
        </button>
      </div>

      @if (preview(); as pv) {
        <div class="fp-qa-preview" aria-live="polite">
          <span class="fp-qa-chip"><app-icon name="calendar" [size]="12" /> {{ pv.dateLabel }}</span>
          @if (pv.priority) {
            <span class="fp-qa-chip"><app-icon name="flag" [size]="12" /> {{ pv.priority }}</span>
          }
          @if (pv.repeat) {
            <span class="fp-qa-chip"><app-icon name="repeat" [size]="12" /> {{ pv.repeat }}</span>
          }
          @for (tag of pv.tags; track tag) {
            <span class="fp-qa-chip"><app-icon name="tag" [size]="12" /> {{ tag }}</span>
          }
        </div>
      } @else {
        <div class="fp-qa-tip">
          Tip: type a date or priority in plain words, for example
          <em>Read chapter 4 friday !high #biology</em>
        </div>
      }
    </form>
  `,
  styles: [
    `
      .fp-qa {
        padding: 12px 14px;
        border-radius: 16px;
      }
      .fp-qa-row {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }
      .fp-qa-plus {
        width: 30px;
        height: 30px;
        border-radius: 10px;
        background: var(--fp-primary-soft);
        color: var(--fp-primary);
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .fp-qa-input {
        flex: 1;
        min-width: 180px;
        border: 1.5px solid var(--fp-border-strong);
        border-radius: var(--fp-radius-sm);
        outline: none;
        background: var(--fp-bg-main);
        font-size: 15px;
        font-weight: 600;
        color: var(--fp-text-primary);
        padding: 9px 12px;
        transition: border-color 0.14s ease, box-shadow 0.14s ease;
      }
      .fp-qa-input:hover {
        border-color: var(--fp-primary-border);
      }
      .fp-qa-input:focus {
        border-color: var(--fp-primary);
        box-shadow: 0 0 0 3px var(--fp-primary-soft);
      }
      .fp-qa-input::placeholder {
        color: var(--fp-text-muted);
        font-weight: 500;
      }
      .fp-qa-project {
        width: auto;
        max-width: 190px;
        font-size: 12.5px;
      }
      .fp-qa-preview,
      .fp-qa-tip {
        margin: 8px 0 0 40px;
        font-size: 12px;
      }
      .fp-qa-tip {
        color: var(--fp-text-muted);
      }
      .fp-qa-preview {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .fp-qa-chip {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 3px 9px;
        border-radius: 999px;
        background: var(--fp-primary-soft);
        color: var(--fp-primary);
        font-weight: 700;
        font-size: 11.5px;
      }
      @media (max-width: 991.98px) {
        .fp-qa-plus {
          display: none;
        }
        .fp-qa-input {
          flex: 1 1 100%;
          min-width: 0;
          font-size: 16px;
          min-height: 48px;
        }
        .fp-qa-project {
          flex: 1 1 100%;
          max-width: none;
          width: 100%;
          min-height: 48px;
          font-size: 16px;
        }
        .fp-qa-row > .fp-btn {
          flex: 1 1 100%;
          min-height: 48px;
        }
        .fp-qa-preview,
        .fp-qa-tip {
          margin-left: 0;
        }
      }
    `,
  ],
})
export class QuickAddComponent {
  private readonly tasks = inject(TaskService);
  private readonly state = inject(ProjectStateService);

  readonly placeholder = input<string>('Add a task, for example: Finish report friday !high');
  readonly added = output<void>();

  private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');

  readonly text = signal<string>('');
  readonly busy = signal<boolean>(false);
  readonly projectId = signal<string | null>(null);

  readonly projects = computed(() => this.state.projects().filter((p) => p.status !== 'archived'));
  readonly activeName = computed(() => this.state.activeProject()?.name ?? 'My Tasks');
  readonly otherProjects = computed(() => {
    const activeId = this.state.activeProject()?.id;
    return this.projects().filter((p) => p.id !== activeId);
  });
  readonly canSubmit = computed(() => this.text().trim().length > 0);

  readonly preview = computed(() => {
    const raw = this.text().trim();
    if (!raw) return null;
    const today = this.tasks.today();
    const parsed = parseQuickAdd(raw, today);
    return {
      dateLabel: parsed.dueDate ? friendlyDue(parsed.dueDate, today) : 'Due today (no date given)',
      priority: parsed.priority,
      repeat: parsed.recurrence === 'none' ? null : recurrenceLabel(parsed.recurrence),
      tags: parsed.tags,
    };
  });

  focus(): void {
    this.box()?.nativeElement.focus();
  }

  async submit(): Promise<void> {
    if (!this.canSubmit() || this.busy()) return;
    this.busy.set(true);
    try {
      const created = await this.tasks.addFromText(this.text(), this.projectId());
      if (created) {
        this.text.set('');
        const el = this.box()?.nativeElement;
        if (el) {
          el.value = '';
          el.focus();
        }
        this.added.emit();
      }
    } finally {
      this.busy.set(false);
    }
  }
}
