import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { addDays, addMonths, addWeeks, endOfWeek, format, startOfMonth, startOfWeek } from 'date-fns';
import { ProjectStateService } from '../../core/services/project-state.service';
import { TaskService } from '../../core/services/task.service';
import { TaskUiService } from '../../core/services/task-ui.service';
import { BoardColumnId } from '../../core/utilities/task-actions.util';
import {
  allTags,
  buildBoard,
  buildMonthGrid,
  buildWeek,
  CalendarDay,
  filterRows,
  friendlyDue,
  groupForList,
  isDone,
  isOverdue,
  TaskRow,
} from '../../core/utilities/task-views.util';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { QuickAddComponent } from '../../shared/components/quick-add/quick-add.component';
import { PRIORITY_COLOR, TaskRowComponent } from '../../shared/components/task-row/task-row.component';

export type TaskView = 'list' | 'board' | 'calendar' | 'week';

interface DragPayload {
  projectId: string;
  taskId: string;
}

const MAX_CHIPS_PER_DAY = 3;
const MAX_DONE_ON_BOARD = 30;
const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** All tasks from every project, as a list, a board, a month calendar or a week. */
@Component({
  selector: 'app-my-tasks',
  standalone: true,
  imports: [IconComponent, QuickAddComponent, TaskRowComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fp-page-header">
      <div>
        <h1 class="fp-page-title">My Tasks</h1>
        <p class="fp-page-desc">Everything you need to do, in one place. Switch the view to see it your way.</p>
      </div>
      <div class="fp-tabs" role="tablist" aria-label="Choose a view">
        @for (v of views; track v.id) {
          <button
            type="button"
            role="tab"
            class="fp-tab"
            [class.active]="view() === v.id"
            [attr.aria-selected]="view() === v.id"
            (click)="view.set(v.id)"
          >
            <app-icon [name]="v.icon" [size]="14" />
            <span>{{ v.label }}</span>
          </button>
        }
      </div>
    </div>

    <app-quick-add class="d-block mb-3" />

    <div class="fp-mt-toolbar">
      <div class="fp-mt-search">
        <app-icon name="search" [size]="14" />
        <input
          #searchBox
          type="search"
          class="fp-mt-search-input"
          placeholder="Search tasks"
          aria-label="Search tasks"
          [value]="search()"
          (input)="search.set(searchBox.value)"
        />
      </div>

      @if (projectOptions().length > 1) {
        <select #projectBox class="fp-select fp-mt-select" aria-label="Filter by project" (change)="projectFilter.set(projectBox.value || null)">
          <option value="">All projects</option>
          @for (p of projectOptions(); track p.id) {
            <option [value]="p.id" [selected]="projectFilter() === p.id">{{ p.name }}</option>
          }
        </select>
      }

      @if (tagOptions().length > 0) {
        <select #tagBox class="fp-select fp-mt-select" aria-label="Filter by tag" (change)="tagFilter.set(tagBox.value || null)">
          <option value="">All tags</option>
          @for (t of tagOptions(); track t) {
            <option [value]="t" [selected]="tagFilter() === t">#{{ t }}</option>
          }
        </select>
      }

      @if (view() === 'list') {
        <label class="fp-mt-check">
          <input type="checkbox" [checked]="showDone()" (change)="showDone.set(!showDone())" />
          <span>Show finished tasks</span>
        </label>
      }
    </div>

    @if (totalCount() === 0) {
      <section class="fp-card fp-empty-state py-5">
        <div class="fp-empty-icon"><app-icon name="list-todo" [size]="22" /></div>
        <h2 class="fp-section-title">No tasks yet</h2>
        <p class="fp-subtitle">Type a task in the box above and press Enter. Try "Call the bank tomorrow".</p>
      </section>
    } @else {
      @switch (view()) {
        @case ('list') {
          @if (listGroups().length === 0) {
            <section class="fp-card fp-empty-state py-4">
              <h2 class="fp-section-title">Nothing matches</h2>
              <p class="fp-subtitle">Clear the search or filters to see your tasks again.</p>
            </section>
          }
          @for (g of listGroups(); track g.key) {
            <section class="fp-mt-group" [attr.aria-label]="g.title">
              <h2 class="fp-mt-heading" [class.late]="g.key === 'overdue'">{{ g.title }} <span>{{ g.rows.length }}</span></h2>
              <div class="fp-mt-list">
                @for (row of g.rows; track row.task.id) {
                  <app-task-row [row]="row" [showProject]="projectOptions().length > 1" />
                }
              </div>
            </section>
          }
        }

        @case ('board') {
          <div class="fp-mt-board">
            @for (col of boardColumns(); track col.id) {
              <section
                class="fp-mt-col"
                [class.over]="dragOver() === 'col-' + col.id"
                [attr.aria-label]="col.title"
                (dragover)="allowDrop($event, 'col-' + col.id)"
                (dragleave)="dragOver.set(null)"
                (drop)="dropOnColumn($event, col.id)"
              >
                <h2 class="fp-mt-col-title">{{ col.title }} <span>{{ col.rows.length }}</span></h2>
                <div class="fp-mt-col-body">
                  @for (row of col.rows; track row.task.id) {
                    <button
                      type="button"
                      class="fp-mt-card"
                      draggable="true"
                      [style.border-left-color]="priorityColor(row)"
                      (dragstart)="startDrag($event, row)"
                      (dragend)="endDrag()"
                      (click)="open(row)"
                    >
                      <span class="fp-mt-card-name" [class.done]="isDone(row)">{{ row.task.name }}</span>
                      <span class="fp-mt-card-meta">
                        <span [class.late]="late(row)">{{ due(row) }}</span>
                        @if (projectOptions().length > 1) {
                          <span>{{ row.projectName }}</span>
                        }
                      </span>
                    </button>
                  } @empty {
                    <p class="fp-mt-col-empty">{{ col.id === 'done' ? 'Finished tasks appear here.' : 'Drop a task here.' }}</p>
                  }
                </div>
              </section>
            }
          </div>
          <p class="fp-mt-hint">Tip: drag a card to another column to change its progress. Tasks you drop in Done are ticked off.</p>
        }

        @case ('calendar') {
          <div class="fp-mt-nav">
            <button type="button" class="fp-btn fp-btn-icon" (click)="shift(-1)" aria-label="Previous month"><app-icon name="chevron-left" [size]="16" /></button>
            <strong class="fp-mt-nav-title">{{ monthTitle() }}</strong>
            <button type="button" class="fp-btn fp-btn-icon" (click)="shift(1)" aria-label="Next month"><app-icon name="chevron-right" [size]="16" /></button>
            <button type="button" class="fp-btn fp-btn-sm" (click)="goToday()">Today</button>
          </div>
          <div class="fp-mt-cal" role="grid" aria-label="Month calendar">
            @for (label of weekdayLabels; track label) {
              <div class="fp-mt-cal-head" role="columnheader">{{ label }}</div>
            }
            @for (week of monthWeeks(); track week[0].date) {
              @for (d of week; track d.date) {
                <div
                  class="fp-mt-cell"
                  role="gridcell"
                  [class.out]="!d.inMonth"
                  [class.today]="d.isToday"
                  [class.over]="dragOver() === 'day-' + d.date"
                  (dragover)="allowDrop($event, 'day-' + d.date)"
                  (dragleave)="dragOver.set(null)"
                  (drop)="dropOnDay($event, d.date)"
                >
                  <span class="fp-mt-cell-num">{{ d.dayOfMonth }}</span>
                  @for (row of visibleChips(d); track row.task.id) {
                    <button
                      type="button"
                      class="fp-mt-chip"
                      draggable="true"
                      [class.done]="isDone(row)"
                      [style.border-left-color]="priorityColor(row)"
                      [title]="row.task.name"
                      (dragstart)="startDrag($event, row)"
                      (dragend)="endDrag()"
                      (click)="open(row)"
                    >{{ row.task.name }}</button>
                  }
                  @if (d.rows.length > maxChips) {
                    <button type="button" class="fp-mt-more" (click)="openWeekOf(d.date)">+{{ d.rows.length - maxChips }} more</button>
                  }
                </div>
              }
            }
          </div>
          <p class="fp-mt-hint">Tip: drag a task onto another day to change its due date.</p>
        }

        @case ('week') {
          <div class="fp-mt-nav">
            <button type="button" class="fp-btn fp-btn-icon" (click)="shift(-1)" aria-label="Previous week"><app-icon name="chevron-left" [size]="16" /></button>
            <strong class="fp-mt-nav-title">{{ weekTitle() }}</strong>
            <button type="button" class="fp-btn fp-btn-icon" (click)="shift(1)" aria-label="Next week"><app-icon name="chevron-right" [size]="16" /></button>
            <button type="button" class="fp-btn fp-btn-sm" (click)="goToday()">This week</button>
          </div>
          <div class="fp-mt-week">
            @for (d of weekDays(); track d.date) {
              <section
                class="fp-mt-day"
                [class.today]="d.isToday"
                [class.over]="dragOver() === 'day-' + d.date"
                [attr.aria-label]="dayTitle(d)"
                (dragover)="allowDrop($event, 'day-' + d.date)"
                (dragleave)="dragOver.set(null)"
                (drop)="dropOnDay($event, d.date)"
              >
                <h2 class="fp-mt-day-title">
                  <span>{{ dayName(d) }}</span>
                  <small>{{ d.dayOfMonth }}</small>
                </h2>
                @for (row of d.rows; track row.task.id) {
                  <button
                    type="button"
                    class="fp-mt-card"
                    draggable="true"
                    [style.border-left-color]="priorityColor(row)"
                    (dragstart)="startDrag($event, row)"
                    (dragend)="endDrag()"
                    (click)="open(row)"
                  >
                    <span class="fp-mt-card-name" [class.done]="isDone(row)">{{ row.task.name }}</span>
                    @if (projectOptions().length > 1) {
                      <span class="fp-mt-card-meta"><span>{{ row.projectName }}</span></span>
                    }
                  </button>
                } @empty {
                  <p class="fp-mt-col-empty">Free day</p>
                }
              </section>
            }
          </div>
          <p class="fp-mt-hint">Tip: drag a task onto another day to change its due date.</p>
        }
      }
    }
  `,
  styles: [
    `
      .fp-mt-toolbar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px;
        margin-bottom: 16px;
      }
      .fp-mt-search {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 0 12px;
        height: 36px;
        border: 1px solid var(--fp-border);
        border-radius: 999px;
        background: #ffffff;
        color: var(--fp-text-muted);
        min-width: 220px;
      }
      .fp-mt-search:focus-within {
        border-color: var(--fp-primary);
        box-shadow: var(--fp-shadow-focus);
      }
      .fp-mt-search-input {
        border: none;
        outline: none;
        background: transparent;
        font-size: 13px;
        flex: 1;
        color: var(--fp-text-primary);
      }
      .fp-mt-select {
        width: auto;
        max-width: 200px;
        height: 36px;
        font-size: 12.5px;
      }
      .fp-mt-check {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        font-size: 12.5px;
        color: var(--fp-text-secondary);
        cursor: pointer;
      }
      @media (max-width: 991.98px) {
        .fp-mt-search {
          width: 100%;
          min-width: 0;
          height: 48px;
        }
        .fp-mt-search-input {
          font-size: 16px;
        }
        .fp-mt-select {
          width: 100%;
          max-width: none;
          height: 48px;
          font-size: 16px;
        }
        .fp-mt-check {
          min-height: 44px;
          font-size: 14px;
        }
        .fp-mt-check input {
          width: 22px;
          height: 22px;
        }
      }
      .fp-mt-group {
        margin-bottom: 20px;
      }
      .fp-mt-heading {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 13px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.07em;
        color: var(--fp-text-secondary);
        margin: 0 0 10px;
      }
      .fp-mt-heading span,
      .fp-mt-col-title span {
        font-size: 11px;
        padding: 1px 8px;
        border-radius: 999px;
        background: var(--fp-primary-soft);
        color: var(--fp-primary);
      }
      .fp-mt-heading.late {
        color: var(--fp-danger);
      }
      .fp-mt-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }

      /* Board */
      .fp-mt-board {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 14px;
        align-items: start;
      }
      @media (max-width: 900px) {
        .fp-mt-board {
          grid-template-columns: 1fr;
        }
      }
      .fp-mt-col,
      .fp-mt-day {
        background: #fbf8f8;
        border: 1px solid var(--fp-border);
        border-radius: 16px;
        padding: 12px;
        min-height: 160px;
        transition: border-color 0.16s ease, background-color 0.16s ease;
      }
      .fp-mt-col.over,
      .fp-mt-day.over,
      .fp-mt-cell.over {
        border-color: var(--fp-primary);
        background: var(--fp-primary-soft);
      }
      .fp-mt-col-title {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 12.5px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.07em;
        color: var(--fp-text-secondary);
        margin: 0 0 10px;
      }
      .fp-mt-col-body {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .fp-mt-card {
        display: flex;
        flex-direction: column;
        gap: 4px;
        text-align: left;
        width: 100%;
        padding: 10px 12px;
        background: #ffffff;
        border: 1px solid var(--fp-border);
        border-left: 4px solid var(--fp-info);
        border-radius: 12px;
        cursor: grab;
        transition: box-shadow 0.16s var(--fp-ease), transform 0.16s var(--fp-ease);
      }
      .fp-mt-card:hover {
        box-shadow: var(--fp-shadow-elev-1);
        transform: translateY(-1px);
      }
      .fp-mt-card:active {
        cursor: grabbing;
      }
      .fp-mt-card-name {
        font-size: 13.5px;
        font-weight: 650;
        color: var(--fp-text-primary);
      }
      .fp-mt-card-name.done {
        text-decoration: line-through;
        color: var(--fp-text-muted);
      }
      .fp-mt-card-meta {
        display: flex;
        gap: 10px;
        font-size: 11.5px;
        color: var(--fp-text-secondary);
        font-weight: 600;
      }
      .fp-mt-card-meta .late {
        color: var(--fp-danger);
      }
      .fp-mt-col-empty {
        margin: 6px 0;
        font-size: 12px;
        color: var(--fp-text-muted);
        text-align: center;
      }
      .fp-mt-hint {
        margin: 12px 2px 0;
        font-size: 12px;
        color: var(--fp-text-muted);
      }

      /* Calendar */
      .fp-mt-nav {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-bottom: 12px;
      }
      .fp-mt-nav-title {
        min-width: 190px;
        text-align: center;
        font-size: 15px;
      }
      .fp-mt-cal {
        display: grid;
        grid-template-columns: repeat(7, minmax(0, 1fr));
        border: 1px solid var(--fp-border);
        border-radius: 16px;
        overflow: hidden;
        background: #ffffff;
      }
      .fp-mt-cal-head {
        padding: 8px;
        font-size: 11px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.07em;
        color: var(--fp-text-secondary);
        background: #fbf8f8;
        border-bottom: 1px solid var(--fp-border);
        text-align: center;
      }
      .fp-mt-cell {
        min-height: 104px;
        padding: 6px;
        border-right: 1px solid var(--fp-border);
        border-bottom: 1px solid var(--fp-border);
        display: flex;
        flex-direction: column;
        gap: 3px;
        min-width: 0;
      }
      .fp-mt-cell:nth-child(7n + 7) {
        border-right: none;
      }
      .fp-mt-cell.out {
        background: #fcfafa;
      }
      .fp-mt-cell.out .fp-mt-cell-num {
        color: var(--fp-text-muted);
      }
      .fp-mt-cell-num {
        font-size: 12px;
        font-weight: 700;
        color: var(--fp-text-secondary);
        width: 24px;
        height: 24px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 50%;
      }
      .fp-mt-cell.today .fp-mt-cell-num {
        background: var(--fp-primary);
        color: #ffffff;
      }
      .fp-mt-chip {
        text-align: left;
        font-size: 11.5px;
        font-weight: 600;
        padding: 3px 6px;
        border-radius: 6px;
        border: none;
        border-left: 3px solid var(--fp-info);
        background: var(--fp-bg-hover);
        color: var(--fp-text-primary);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        cursor: grab;
      }
      .fp-mt-chip.done {
        text-decoration: line-through;
        color: var(--fp-text-muted);
      }
      .fp-mt-more {
        border: none;
        background: transparent;
        color: var(--fp-primary);
        font-size: 11.5px;
        font-weight: 700;
        text-align: left;
        padding: 0 4px;
        cursor: pointer;
      }
      @media (max-width: 760px) {
        .fp-mt-cell {
          min-height: 72px;
          padding: 3px;
        }
        .fp-mt-chip {
          font-size: 10px;
        }
      }

      /* Week */
      .fp-mt-week {
        display: grid;
        grid-template-columns: repeat(7, minmax(0, 1fr));
        gap: 10px;
        align-items: start;
      }
      @media (max-width: 1100px) {
        .fp-mt-week {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
      }
      @media (max-width: 560px) {
        .fp-mt-week {
          grid-template-columns: 1fr;
        }
      }
      .fp-mt-day {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .fp-mt-day.today {
        border-color: var(--fp-primary-border);
        background: #ffffff;
        box-shadow: var(--fp-shadow-elev-1);
      }
      .fp-mt-day-title {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        margin: 0;
        font-size: 12.5px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.07em;
        color: var(--fp-text-secondary);
      }
      .fp-mt-day.today .fp-mt-day-title {
        color: var(--fp-primary);
      }
      .fp-mt-day-title small {
        font-size: 16px;
        font-weight: 800;
      }
    `,
  ],
})
export class MyTasksComponent {
  private readonly tasks = inject(TaskService);
  private readonly state = inject(ProjectStateService);
  private readonly ui = inject(TaskUiService);

  readonly views: { id: TaskView; label: string; icon: string }[] = [
    { id: 'list', label: 'List', icon: 'layout-list' },
    { id: 'board', label: 'Board', icon: 'columns-3' },
    { id: 'calendar', label: 'Calendar', icon: 'calendar-days' },
    { id: 'week', label: 'Week', icon: 'calendar-range' },
  ];
  readonly weekdayLabels = WEEKDAY_LABELS;
  readonly maxChips = MAX_CHIPS_PER_DAY;

  readonly view = signal<TaskView>('list');
  readonly search = signal<string>('');
  readonly projectFilter = signal<string | null>(null);
  readonly tagFilter = signal<string | null>(null);
  readonly showDone = signal<boolean>(false);
  readonly anchor = signal<Date>(new Date());
  readonly dragOver = signal<string | null>(null);

  private dragging: DragPayload | null = null;

  readonly totalCount = computed(() => this.tasks.rows().length);
  readonly projectOptions = computed(() => this.state.projects().filter((p) => p.status !== 'archived'));
  readonly tagOptions = computed(() => allTags(this.tasks.rows()));

  private readonly listRows = computed(() =>
    filterRows(this.tasks.rows(), {
      projectId: this.projectFilter(),
      tag: this.tagFilter(),
      search: this.search(),
      showDone: this.showDone(),
    })
  );
  /** Board, calendar and week always include finished tasks so they stay visible where they were done. */
  private readonly allViewRows = computed(() =>
    filterRows(this.tasks.rows(), {
      projectId: this.projectFilter(),
      tag: this.tagFilter(),
      search: this.search(),
      showDone: true,
    })
  );

  readonly listGroups = computed(() => groupForList(this.listRows(), this.tasks.today()));
  readonly boardColumns = computed(() =>
    buildBoard(this.allViewRows()).map((c) =>
      c.id === 'done' ? { ...c, rows: c.rows.slice(0, MAX_DONE_ON_BOARD) } : c
    )
  );
  readonly monthWeeks = computed(() => buildMonthGrid(this.allViewRows(), this.anchor(), this.tasks.today()));
  readonly weekDays = computed(() => buildWeek(this.allViewRows(), this.anchor(), this.tasks.today()));

  readonly monthTitle = computed(() => format(this.anchor(), 'MMMM yyyy'));
  readonly weekTitle = computed(() => {
    const start = startOfWeek(this.anchor(), { weekStartsOn: 1 });
    const end = endOfWeek(this.anchor(), { weekStartsOn: 1 });
    return `${format(start, 'd MMM')} to ${format(end, 'd MMM yyyy')}`;
  });

  isDone(row: TaskRow): boolean {
    return isDone(row.task);
  }

  late(row: TaskRow): boolean {
    return isOverdue(row.task, this.tasks.today());
  }

  due(row: TaskRow): string {
    return friendlyDue(row.task.dueDate, this.tasks.today());
  }

  priorityColor(row: TaskRow): string {
    return PRIORITY_COLOR[row.task.priority];
  }

  visibleChips(day: CalendarDay): TaskRow[] {
    return day.rows.slice(0, MAX_CHIPS_PER_DAY);
  }

  dayName(day: CalendarDay): string {
    return WEEKDAY_LABELS[(new Date(`${day.date}T00:00:00`).getDay() + 6) % 7];
  }

  dayTitle(day: CalendarDay): string {
    return format(new Date(`${day.date}T00:00:00`), 'EEEE d MMMM');
  }

  open(row: TaskRow): void {
    this.ui.open(row.projectId, row.task.id);
  }

  shift(direction: 1 | -1): void {
    const current = this.anchor();
    this.anchor.set(
      this.view() === 'calendar'
        ? startOfMonth(addMonths(current, direction))
        : addWeeks(current, direction)
    );
  }

  goToday(): void {
    this.anchor.set(new Date());
  }

  openWeekOf(date: string): void {
    this.anchor.set(addDays(new Date(`${date}T00:00:00`), 0));
    this.view.set('week');
  }

  startDrag(event: DragEvent, row: TaskRow): void {
    this.dragging = { projectId: row.projectId, taskId: row.task.id };
    event.dataTransfer?.setData('text/plain', row.task.name);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  endDrag(): void {
    this.dragging = null;
    this.dragOver.set(null);
  }

  allowDrop(event: DragEvent, key: string): void {
    if (!this.dragging) return;
    event.preventDefault();
    if (this.dragOver() !== key) this.dragOver.set(key);
  }

  dropOnColumn(event: DragEvent, column: BoardColumnId): void {
    event.preventDefault();
    const payload = this.dragging;
    this.endDrag();
    if (payload) void this.tasks.moveToColumn(payload.projectId, payload.taskId, column);
  }

  dropOnDay(event: DragEvent, date: string): void {
    event.preventDefault();
    const payload = this.dragging;
    this.endDrag();
    if (payload) void this.tasks.reschedule(payload.projectId, payload.taskId, date);
  }
}
