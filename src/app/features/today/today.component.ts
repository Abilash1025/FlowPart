import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { format } from 'date-fns';
import { PreferencesService } from '../../core/services/preferences.service';
import { ProjectStateService } from '../../core/services/project-state.service';
import { TaskService } from '../../core/services/task.service';
import { greetingFor, summariseProgress } from '../../core/utilities/progress-summary.util';
import { groupForToday } from '../../core/utilities/task-views.util';
import { FocusTimerComponent } from '../../shared/components/focus-timer/focus-timer.component';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { QuickAddComponent } from '../../shared/components/quick-add/quick-add.component';
import { TaskRowComponent } from '../../shared/components/task-row/task-row.component';

interface StarterTemplate {
  id: string;
  name: string;
  hint: string;
  icon: string;
}

const STARTERS: Record<'student' | 'work' | 'manager' | 'mixed', StarterTemplate[]> = {
  mixed: [
    { id: 'student-assignment', name: 'Assignment or Essay', hint: 'For school or university', icon: 'pencil-line' },
    { id: 'work-weekly-plan', name: 'My Work Week', hint: 'A repeatable weekly routine', icon: 'calendar-check' },
    { id: 'general-project', name: 'General Project', hint: 'Phases, tasks and milestones', icon: 'briefcase' },
  ],
  student: [
    { id: 'student-assignment', name: 'Assignment or Essay', hint: 'Plan it step by step', icon: 'pencil-line' },
    { id: 'student-exam-prep', name: 'Exam Preparation', hint: 'A two-week study plan', icon: 'graduation-cap' },
    { id: 'student-semester', name: 'Semester Planner', hint: 'Routines and deadlines', icon: 'calendar-range' },
  ],
  work: [
    { id: 'work-weekly-plan', name: 'My Work Week', hint: 'A repeatable weekly routine', icon: 'calendar-check' },
    { id: 'work-meeting-followups', name: 'Meeting Follow-ups', hint: 'Never lose an action item', icon: 'messages-square' },
    { id: 'work-job-search', name: 'Job Search', hint: 'Stay organised while applying', icon: 'briefcase-business' },
  ],
  manager: [
    { id: 'general-project', name: 'General Project', hint: 'Phases, tasks and milestones', icon: 'briefcase' },
    { id: 'product-launch', name: 'Product Launch', hint: 'Coordinate a launch', icon: 'rocket' },
    { id: 'software-dev', name: 'Software Development', hint: 'Full delivery plan', icon: 'code-2' },
  ],
};

/** The everyday home screen: what to do today, and how the week is going. */
@Component({
  selector: 'app-today',
  standalone: true,
  imports: [RouterLink, IconComponent, QuickAddComponent, TaskRowComponent, FocusTimerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fp-page-header">
      <div>
        <h1 class="fp-page-title">Today</h1>
        <p class="fp-page-desc">{{ greeting() }}. It is {{ dateLabel() }}.</p>
      </div>
      <div class="d-flex flex-wrap gap-2">
        <a routerLink="/help" class="fp-btn">
          <app-icon name="circle-play" [size]="15" />
          <span>How it works</span>
        </a>
        <a routerLink="/my-tasks" class="fp-btn">
          <app-icon name="list-todo" [size]="15" />
          <span>See all my tasks</span>
        </a>
      </div>
    </div>

    <div class="row g-3">
      <div class="col-12 col-xl-8">
        <app-quick-add class="d-block mb-3" />

        @if (!hasAnyTask()) {
          <section class="fp-card fp-today-empty">
            <div class="fp-empty-icon"><app-icon name="sparkles" [size]="22" /></div>
            <h2 class="fp-section-title">Start with a plan, or add your first task</h2>
            <p class="fp-subtitle">Pick a ready-made plan below. You can change every task afterwards.</p>
            <div class="fp-today-starters">
              @for (s of starters(); track s.id) {
                <button type="button" class="fp-today-starter" (click)="startFrom(s.id)">
                  <span class="fp-today-starter-icon"><app-icon [name]="s.icon" [size]="18" /></span>
                  <span class="fp-today-starter-text">
                    <strong>{{ s.name }}</strong>
                    <small>{{ s.hint }}</small>
                  </span>
                </button>
              }
            </div>
          </section>
        } @else {
          @if (groups().overdue.length > 0) {
            <section class="fp-today-section" aria-label="Overdue tasks">
              <h2 class="fp-today-heading late">Overdue <span>{{ groups().overdue.length }}</span></h2>
              <div class="fp-today-list">
                @for (row of groups().overdue; track row.task.id) {
                  <app-task-row [row]="row" [showProject]="multipleProjects()" />
                }
              </div>
            </section>
          }

          <section class="fp-today-section" aria-label="Tasks for today">
            <h2 class="fp-today-heading">Today <span>{{ groups().today.length }}</span></h2>
            @if (groups().today.length === 0) {
              <div class="fp-today-clear">
                <app-icon name="sun" [size]="18" />
                <span>
                  @if (groups().overdue.length === 0) {
                    Nothing is due today. Enjoy it, or add a task above.
                  } @else {
                    Nothing else is due today.
                  }
                </span>
              </div>
            } @else {
              <div class="fp-today-list">
                @for (row of groups().today; track row.task.id) {
                  <app-task-row [row]="row" [showProject]="multipleProjects()" />
                }
              </div>
            }
          </section>

          @if (groups().upcoming.length > 0) {
            <section class="fp-today-section" aria-label="Coming up">
              <h2 class="fp-today-heading">Next 7 days <span>{{ groups().upcoming.length }}</span></h2>
              <div class="fp-today-list">
                @for (row of groups().upcoming; track row.task.id) {
                  <app-task-row [row]="row" [showProject]="multipleProjects()" />
                }
              </div>
            </section>
          }

          @if (groups().doneToday.length > 0) {
            <section class="fp-today-section" aria-label="Finished today">
              <button type="button" class="fp-today-heading toggle" (click)="showDone.set(!showDone())" [attr.aria-expanded]="showDone()">
                Done today <span>{{ groups().doneToday.length }}</span>
                <app-icon [name]="showDone() ? 'chevron-left' : 'chevron-right'" [size]="14" />
              </button>
              @if (showDone()) {
                <div class="fp-today-list">
                  @for (row of groups().doneToday; track row.task.id) {
                    <app-task-row [row]="row" [showProject]="multipleProjects()" />
                  }
                </div>
              }
            </section>
          }
        }
      </div>

      <div class="col-12 col-xl-4">
        <section class="fp-card fp-today-progress" aria-label="Your progress">
          <h2 class="fp-section-title mb-2">Your week</h2>
          <p class="fp-today-headline">{{ summary().headline }}</p>
          <div class="fp-progress mb-3" role="progressbar" [attr.aria-valuenow]="weekPercent()" aria-valuemin="0" aria-valuemax="100">
            <div class="fp-progress-bar" [style.width.%]="weekPercent()"></div>
          </div>
          <div class="fp-today-stats">
            <div>
              <strong>{{ summary().doneToday }}</strong>
              <span>done today</span>
            </div>
            <div>
              <strong class="d-inline-flex align-items-center gap-1">
                <app-icon name="flame" [size]="16" /> {{ summary().streakDays }}
              </strong>
              <span>day streak</span>
            </div>
          </div>
        </section>

        <app-focus-timer class="d-block mt-3" [taskNames]="focusChoices()" />
      </div>
    </div>
  `,
  styles: [
    `
      .fp-today-section {
        margin-bottom: 20px;
      }
      .fp-today-heading {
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
      .fp-today-heading span {
        font-size: 11px;
        padding: 1px 8px;
        border-radius: 999px;
        background: var(--fp-primary-soft);
        color: var(--fp-primary);
      }
      .fp-today-heading.late {
        color: var(--fp-danger);
      }
      .fp-today-heading.late span {
        background: var(--fp-danger-soft);
        color: var(--fp-danger);
      }
      .fp-today-heading.toggle {
        background: transparent;
        border: none;
        padding: 0;
        cursor: pointer;
      }
      .fp-today-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .fp-today-clear {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 16px 18px;
        border-radius: 14px;
        border: 1px dashed var(--fp-border-strong);
        color: var(--fp-text-secondary);
        font-size: 13.5px;
      }
      .fp-today-empty {
        padding: 28px 24px;
        text-align: center;
      }
      .fp-today-empty .fp-empty-icon {
        margin: 0 auto 12px;
      }
      .fp-today-starters {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(210px, 100%), 1fr));
        gap: 12px;
        margin-top: 18px;
        text-align: left;
      }
      .fp-today-starter {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 14px;
        border-radius: 14px;
        border: 1px solid var(--fp-border);
        background: #ffffff;
        cursor: pointer;
        transition: all 0.18s var(--fp-ease);
      }
      .fp-today-starter:hover {
        border-color: var(--fp-primary-border);
        box-shadow: var(--fp-shadow-elev-2);
        transform: translateY(-2px);
      }
      .fp-today-starter-icon {
        width: 38px;
        height: 38px;
        border-radius: 12px;
        background: var(--fp-primary-soft);
        color: var(--fp-primary);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .fp-today-starter-text {
        display: flex;
        flex-direction: column;
        gap: 2px;
        font-size: 13.5px;
      }
      .fp-today-starter-text small {
        color: var(--fp-text-secondary);
        font-size: 12px;
      }
      .fp-today-progress {
        padding: 18px;
      }
      .fp-today-headline {
        font-size: 14px;
        font-weight: 600;
        margin: 0 0 12px;
        color: var(--fp-text-primary);
      }
      .fp-today-stats {
        display: flex;
        gap: 24px;
      }
      .fp-today-stats div {
        display: flex;
        flex-direction: column;
      }
      .fp-today-stats strong {
        font-size: 22px;
        font-weight: 800;
        color: var(--fp-primary);
      }
      .fp-today-stats span {
        font-size: 11.5px;
        color: var(--fp-text-secondary);
        font-weight: 600;
      }
    `,
  ],
})
export class TodayComponent {
  private readonly tasks = inject(TaskService);
  private readonly state = inject(ProjectStateService);
  private readonly prefs = inject(PreferencesService);

  readonly showDone = signal<boolean>(false);

  readonly greeting = computed(() => greetingFor(new Date()));
  readonly dateLabel = computed(() => format(this.tasks.today(), 'EEEE d MMMM'));
  readonly hasAnyTask = computed(() => this.tasks.rows().length > 0);
  readonly groups = computed(() => groupForToday(this.tasks.rows(), this.tasks.today()));
  readonly summary = computed(() => summariseProgress(this.tasks.rows(), new Date()));
  readonly multipleProjects = computed(() => this.state.projects().filter((p) => p.status !== 'archived').length > 1);
  readonly weekPercent = computed(() => {
    const s = this.summary();
    return s.weekTotal === 0 ? 0 : Math.round((s.weekDone / s.weekTotal) * 100);
  });
  readonly focusChoices = computed(() =>
    [...this.groups().overdue, ...this.groups().today].map((r) => r.task.name).slice(0, 12)
  );
  readonly starters = computed(() => STARTERS[this.prefs.prefs().audience ?? 'mixed']);

  startFrom(templateId: string): void {
    this.state.openCreateProjectModal(templateId);
  }
}
