import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  HostListener,
  inject,
  signal,
  ViewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  addDays,
  differenceInCalendarDays,
  format,
  isBefore,
  isValid,
  parseISO,
  startOfDay,
} from 'date-fns';
import { v4 as uuidv4 } from 'uuid';
import { calculateCriticalPath } from '../../core/algorithms/graph-cpm.algorithm';
import {
  DependencyType,
  ProjectMilestone,
  ProjectTask,
} from '../../core/models/project.model';
import { ExportService } from '../../core/services/export.service';
import { ProjectStateService } from '../../core/services/project-state.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon/icon.component';

type TimelineZoomMode = 'day' | 'week' | 'month' | 'quarter';

interface GanttRow {
  rowIndex: number;
  kind: 'phase' | 'task' | 'milestone';
  id: string;
  label: string;
  sublabel: string;
  startOffsetDays: number;
  durationDays: number;
  completionPercent: number;
  isCritical: boolean;
  isOverdue: boolean;
  color: string;
  task?: ProjectTask;
  milestone?: ProjectMilestone;
}

@Component({
  selector: 'app-timeline-planner',
  standalone: true,
  imports: [FormsModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!activeProject()) {
      <div class="fp-card fp-empty-state">
        <div class="fp-empty-icon"><app-icon name="gantt-chart" [size]="22" /></div>
        <h2 class="fp-section-title">No Project Selected</h2>
        <p class="fp-subtitle">Create or select a project to schedule tasks on the interactive Gantt timeline.</p>
        <button type="button" class="fp-btn fp-btn-primary mt-2" (click)="state.openCreateProjectModal()">
          Create Project
        </button>
      </div>
    } @else {
      @if (activeProject(); as proj) {
        <div class="fp-page-header">
          <div>
            <h1 class="fp-page-title">Timeline Planner</h1>
            <p class="fp-page-desc">Drag a bar to move a task, or drag its right edge to change how long it takes. The plan updates instantly.</p>
          </div>

          <div class="d-flex flex-wrap align-items-center gap-2">
            <!-- Day / Week / Month / Quarter Switcher -->
            <div class="fp-tabs">
              @for (z of zoomModes; track z.id) {
                <button
                  type="button"
                  class="fp-tab"
                  [class.active]="zoomMode() === z.id"
                  (click)="zoomMode.set(z.id)"
                >
                  {{ z.label }}
                </button>
              }
            </div>

            <button
              type="button"
              class="fp-btn fp-btn-sm"
              [class.fp-btn-soft]="highlightCritical()"
              (click)="highlightCritical.set(!highlightCritical())"
            >
              <app-icon name="flame" [size]="14" />
              <span>Critical Path</span>
            </button>

            <button type="button" class="fp-btn fp-btn-sm" (click)="exportGanttSvg()">
              <app-icon name="image" [size]="14" />
              <span>SVG</span>
            </button>
            <button type="button" class="fp-btn fp-btn-sm" (click)="exportGanttPng()">
              <app-icon name="camera" [size]="14" />
              <span>PNG</span>
            </button>
          </div>
        </div>

        <!-- Quick Schedule & Dependency Action Strip -->
        <div class="fp-card p-2 px-3 mb-3 d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div class="d-flex flex-wrap align-items-center gap-2">
            <span class="fw-semibold" style="font-size: 12px; color: var(--fp-text-secondary)">Quick Link Tasks:</span>
            <select class="fp-select" style="width: auto; padding: 4px 8px; font-size: 12px" [(ngModel)]="depSourceId">
              <option value="">Predecessor...</option>
              @for (t of proj.tasks; track t.id) {
                <option [value]="t.id">{{ t.name }}</option>
              }
            </select>
            <span style="color: var(--fp-text-secondary)">→</span>
            <select class="fp-select" style="width: auto; padding: 4px 8px; font-size: 12px" [(ngModel)]="depTargetId">
              <option value="">Successor...</option>
              @for (t of proj.tasks; track t.id) {
                <option [value]="t.id">{{ t.name }}</option>
              }
            </select>
            <select class="fp-select" style="width: auto; padding: 4px 8px; font-size: 12px" [(ngModel)]="depType">
              <option value="sequential">Sequential</option>
              <option value="blocking">Blocking</option>
              <option value="conditional">Conditional</option>
            </select>
            <button type="button" class="fp-btn fp-btn-sm fp-btn-primary" (click)="createQuickDependency()">
              Link
            </button>
          </div>

          <div class="d-flex align-items-center gap-3" style="font-size: 11.5px; color: var(--fp-text-secondary)">
            <span><strong style="color: var(--fp-primary)">■</strong> Standard Task</span>
            <span><strong style="color: var(--fp-danger)">■</strong> Critical Path / Overdue</span>
            <span><strong style="color: var(--fp-success)">◆</strong> Milestone</span>
          </div>
        </div>

        @if (ganttData().rows.length === 0) {
          <div class="fp-card fp-empty-state">
            <div class="fp-empty-icon"><app-icon name="calendar-plus" [size]="22" /></div>
            <h3 class="fp-section-title">No Scheduled Tasks</h3>
            <p class="fp-subtitle">Add tasks in Projects & WBS or Visual Workspace to view and drag them on the timeline.</p>
          </div>
        } @else {
          <!-- Interactive Split Gantt Table + SVG Chart -->
          <div class="fp-card fp-gantt-shell">
            <!-- Left Fixed WBS Column -->
            <div class="fp-gantt-left">
              <div class="fp-gantt-header-cell">
                <span>WBS / Task & Milestone</span>
                <span>Span</span>
              </div>
              @for (row of ganttData().rows; track row.id) {
                <div
                  class="fp-gantt-left-row"
                  [class.phase-row]="row.kind === 'phase'"
                  [class.selected-row]="selectedTaskId() === row.id"
                  (click)="row.task ? selectTaskForInspector(row.task) : null"
                >
                  <div class="text-truncate">
                    @if (row.kind === 'phase') {
                      <span class="fw-bold" style="color: var(--fp-primary)">{{ row.label }}</span>
                    } @else if (row.kind === 'milestone') {
                      <span style="color: var(--fp-success); font-weight: 600">◆ {{ row.label }}</span>
                    } @else {
                      <span class="fw-medium">{{ row.label }}</span>
                      @if (row.isOverdue) {
                        <span class="fp-badge fp-badge-danger ms-1" style="font-size: 9.5px; padding: 1px 5px">Overdue</span>
                      }
                    }
                  </div>
                  <span style="font-size: 11px; color: var(--fp-text-secondary); flex-shrink: 0">
                    {{ row.sublabel }}
                  </span>
                </div>
              }
            </div>

            <!-- Right Scrollable SVG Timeline -->
            <div class="fp-gantt-right">
              <svg
                #ganttSvg
                [attr.width]="ganttData().svgWidth"
                [attr.height]="ganttData().svgHeight"
                class="d-block user-select-none"
              >
                <defs>
                  <marker id="gantt-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#756B6B" />
                  </marker>
                  <marker id="gantt-arrow-crit" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#C74747" />
                  </marker>
                </defs>

                <!-- Header Strip -->
                <rect x="0" y="0" [attr.width]="ganttData().svgWidth" height="44" fill="#FFFFFF" />
                <line x1="0" y1="44" [attr.x2]="ganttData().svgWidth" y2="44" stroke="#E9E2E2" />

                <!-- Vertical Grid Ticks & Labels -->
                @for (tick of ganttData().ticks; track tick.x) {
                  <line
                    [attr.x1]="tick.x"
                    y1="0"
                    [attr.x2]="tick.x"
                    [attr.y2]="ganttData().svgHeight"
                    stroke="#F1ECEC"
                  />
                  <text [attr.x]="tick.x + 5" y="27" font-size="11" font-weight="600" fill="#756B6B">
                    {{ tick.label }}
                  </text>
                }

                <!-- Horizontal Row Striping -->
                @for (row of ganttData().rows; track row.id) {
                  <rect
                    x="0"
                    [attr.y]="44 + row.rowIndex * 38"
                    [attr.width]="ganttData().svgWidth"
                    height="38"
                    [attr.fill]="row.kind === 'phase' ? 'rgba(79, 6, 6, 0.03)' : row.rowIndex % 2 === 0 ? '#FFFFFF' : '#FFFFFF'"
                  />
                  <line
                    x1="0"
                    [attr.y1]="44 + (row.rowIndex + 1) * 38"
                    [attr.x2]="ganttData().svgWidth"
                    [attr.y2]="44 + (row.rowIndex + 1) * 38"
                    stroke="#F2EDED"
                  />
                }

                <!-- Today Marker -->
                @if (ganttData().todayX !== null) {
                  <line
                    [attr.x1]="ganttData().todayX"
                    y1="0"
                    [attr.x2]="ganttData().todayX"
                    [attr.y2]="ganttData().svgHeight"
                    stroke="#C74747"
                    stroke-width="1.6"
                    stroke-dasharray="4 3"
                  />
                  <rect [attr.x]="ganttData().todayX! - 22" y="4" width="44" height="16" rx="8" fill="#C74747" />
                  <text [attr.x]="ganttData().todayX" y="15" text-anchor="middle" font-size="9" font-weight="700" fill="#FFFFFF">
                    TODAY
                  </text>
                }

                <!-- Dependency Connector Lines -->
                @for (conn of ganttData().connectors; track conn.id) {
                  <path
                    [attr.d]="conn.path"
                    fill="none"
                    [attr.stroke]="conn.critical && highlightCritical() ? '#C74747' : '#8F8282'"
                    [attr.stroke-width]="conn.critical && highlightCritical() ? 1.9 : 1.3"
                    [attr.marker-end]="conn.critical && highlightCritical() ? 'url(#gantt-arrow-crit)' : 'url(#gantt-arrow)'"
                  />
                }

                <!-- Bars & Milestones -->
                @for (row of ganttData().rows; track row.id) {
                  @if (row.kind === 'phase') {
                    <rect
                      [attr.x]="barX(row)"
                      [attr.y]="44 + row.rowIndex * 38 + 14"
                      [attr.width]="Math.max(12, barW(row))"
                      height="8"
                      rx="4"
                      [attr.fill]="row.color"
                      fill-opacity="0.78"
                    />
                  } @else if (row.kind === 'milestone') {
                    <g
                      [attr.transform]="'translate(' + barX(row) + ',' + (44 + row.rowIndex * 38 + 19) + ')'"
                      style="cursor: pointer"
                      (click)="row.milestone ? toggleMilestone(row.milestone) : null"
                    >
                      <polygon
                        points="0,-9 9,0 0,9 -9,0"
                        [attr.fill]="row.completionPercent === 100 ? '#26845B' : '#FFFFFF'"
                        stroke="#26845B"
                        stroke-width="2"
                      />
                      <text x="14" y="4" font-size="11" font-weight="600" fill="#292424">
                        {{ row.label }}
                      </text>
                    </g>
                  } @else if (row.task) {
                    <g>
                      <!-- Outer Task Bar (Draggable to Reschedule) -->
                      <rect
                        [attr.x]="barX(row)"
                        [attr.y]="44 + row.rowIndex * 38 + 8"
                        [attr.width]="Math.max(14, barW(row))"
                        height="22"
                        rx="6"
                        [attr.fill]="taskBarFill(row)"
                        [attr.stroke]="row.isOverdue ? '#C74747' : row.isCritical && highlightCritical() ? '#4F0606' : 'transparent'"
                        stroke-width="1.5"
                        style="cursor: grab"
                        (mousedown)="startBarDrag($event, row.task, 'move')"
                      />

                      <!-- Earned Progress Overlay -->
                      @if (row.completionPercent > 0) {
                        <rect
                          [attr.x]="barX(row)"
                          [attr.y]="44 + row.rowIndex * 38 + 8"
                          [attr.width]="Math.max(6, (barW(row) * row.completionPercent) / 100)"
                          height="22"
                          rx="6"
                          [attr.fill]="taskProgressFill(row)"
                          style="pointer-events: none"
                        />
                      }

                      <!-- Right Resize Handle -->
                      <rect
                        [attr.x]="barX(row) + Math.max(14, barW(row)) - 6"
                        [attr.y]="44 + row.rowIndex * 38 + 8"
                        width="7"
                        height="22"
                        rx="3"
                        fill="rgba(255,255,255,0.45)"
                        style="cursor: ew-resize"
                        (mousedown)="startBarDrag($event, row.task, 'resize')"
                      />

                      <!-- Bar Label -->
                      <text
                        [attr.x]="barX(row) + Math.max(14, barW(row)) + 8"
                        [attr.y]="44 + row.rowIndex * 38 + 23"
                        font-size="11"
                        fill="#292424"
                      >
                        {{ row.completionPercent }}% ({{ effectiveDuration(row) }}d)
                      </text>
                    </g>
                  }
                }
              </svg>
            </div>
          </div>
        }

        <!-- Selected Task Quick Date Editor Drawer -->
        @if (selectedTask(); as st) {
          <div class="fp-card mt-3 p-3">
            <div class="row g-2 align-items-end">
              <div class="col-12 col-md-4">
                <label class="fp-label">Selected Task</label>
                <input type="text" class="fp-input" [ngModel]="st.name" (change)="updateTaskDates(st, { name: $any($event.target).value })" />
              </div>
              <div class="col-6 col-md-2">
                <label class="fp-label">Start Date</label>
                <input type="date" class="fp-input" [ngModel]="st.startDate" (change)="onManualStartDate(st, $any($event.target).value)" />
              </div>
              <div class="col-6 col-md-2">
                <label class="fp-label">Duration (Days)</label>
                <input type="number" min="1" class="fp-input" [ngModel]="st.durationDays" (change)="onManualDuration(st, +$any($event.target).value)" />
              </div>
              <div class="col-6 col-md-2">
                <label class="fp-label">Progress %</label>
                <input type="number" min="0" max="100" class="fp-input" [ngModel]="st.completionPercentage" (change)="updateTaskDates(st, { completionPercentage: +$any($event.target).value })" />
              </div>
              <div class="col-6 col-md-2">
                <button type="button" class="fp-btn w-100" (click)="selectedTaskId.set(null)">Close</button>
              </div>
            </div>
          </div>
        }
      }
    }
  `,
  styles: [
    `
      .fp-gantt-shell {
        display: grid;
        grid-template-columns: 290px minmax(0, 1fr);
        overflow: hidden;
      }
      @media (max-width: 768px) {
        .fp-gantt-shell {
          grid-template-columns: 140px minmax(0, 1fr);
        }
      }
      @media (max-width: 575.98px) {
        .fp-gantt-shell {
          grid-template-columns: 112px minmax(0, 1fr);
        }
        .fp-gantt-left-row {
          font-size: 11.5px;
          padding: 0 8px;
        }
      }
      .fp-gantt-left {
        border-right: 1px solid var(--fp-border);
        background: var(--fp-bg-main);
      }
      .fp-gantt-header-cell {
        height: 44px;
        padding: 0 12px;
        background: var(--fp-bg-sidebar);
        border-bottom: 1px solid var(--fp-border);
        display: flex;
        align-items: center;
        justify-content: space-between;
        font-size: 11.5px;
        font-weight: 700;
        text-transform: uppercase;
        color: var(--fp-text-secondary);
      }
      .fp-gantt-left-row {
        height: 38px;
        padding: 0 12px;
        border-bottom: 1px solid #F2EDED;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 12.5px;
        cursor: pointer;
      }
      .fp-gantt-left-row.phase-row {
        background: rgba(79, 6, 6, 0.03);
        cursor: default;
      }
      .fp-gantt-left-row.selected-row {
        background: rgba(79, 6, 6, 0.08);
      }
      .fp-gantt-right {
        overflow-x: auto;
      }
    `,
  ],
})
export class TimelinePlannerComponent {
  readonly state = inject(ProjectStateService);
  private readonly exportService = inject(ExportService);
  private readonly toast = inject(ToastService);

  @ViewChild('ganttSvg') ganttSvgRef?: ElementRef<SVGSVGElement>;

  readonly Math = Math;
  readonly activeProject = this.state.activeProject;
  readonly zoomMode = signal<TimelineZoomMode>('week');
  readonly highlightCritical = signal<boolean>(true);
  readonly selectedTaskId = signal<string | null>(null);

  depSourceId = '';
  depTargetId = '';
  depType: DependencyType = 'sequential';

  // Live drag transient preview state
  private draggingTask: ProjectTask | null = null;
  private dragAction: 'move' | 'resize' | null = null;
  private dragStartClientX = 0;
  readonly previewDeltaDays = signal<{ taskId: string; shiftDays: number; resizeDays: number } | null>(null);

  readonly zoomModes: { id: TimelineZoomMode; label: string }[] = [
    { id: 'day', label: 'Day' },
    { id: 'week', label: 'Week' },
    { id: 'month', label: 'Month' },
    { id: 'quarter', label: 'Quarter' },
  ];

  readonly dayPixels = computed<number>(() => {
    const mode = this.zoomMode();
    switch (mode) {
      case 'day':
        return 34;
      case 'week':
        return 17;
      case 'month':
        return 6.5;
      case 'quarter':
        return 2.8;
      default: {
        const exhaustive: never = mode;
        return exhaustive;
      }
    }
  });

  readonly selectedTask = computed<ProjectTask | null>(() => {
    const id = this.selectedTaskId();
    const p = this.activeProject();
    if (!id || !p) return null;
    return p.tasks.find((t) => t.id === id) ?? null;
  });

  readonly ganttData = computed(() => {
    const proj = this.activeProject();
    const px = this.dayPixels();
    if (!proj) {
      return {
        baseDate: new Date(),
        rows: [] as GanttRow[],
        ticks: [] as { x: number; label: string }[],
        connectors: [] as { id: string; path: string; critical: boolean }[],
        todayX: null as number | null,
        svgWidth: 900,
        svgHeight: 200,
      };
    }

    const cpm = calculateCriticalPath(proj);
    const critSet = new Set(cpm.criticalNodeIds);
    const today = startOfDay(new Date());

    // Collect min/max dates
    const parsedDates: Date[] = [];
    const ps = parseISO(proj.startDate);
    const pe = parseISO(proj.targetCompletionDate);
    if (isValid(ps)) parsedDates.push(ps);
    if (isValid(pe)) parsedDates.push(pe);
    for (const t of proj.tasks) {
      const ts = parseISO(t.startDate);
      const te = parseISO(t.dueDate);
      if (isValid(ts)) parsedDates.push(ts);
      if (isValid(te)) parsedDates.push(te);
    }
    for (const m of proj.milestones) {
      const md = parseISO(m.targetDate);
      if (isValid(md)) parsedDates.push(md);
    }

    const minD =
      parsedDates.length > 0
        ? addDays(
            parsedDates.reduce((a, b) => (a < b ? a : b), parsedDates[0]),
            -3
          )
        : addDays(today, -5);
    const maxD =
      parsedDates.length > 0
        ? addDays(
            parsedDates.reduce((a, b) => (a > b ? a : b), parsedDates[0]),
            12
          )
        : addDays(today, 45);

    const totalDays = Math.max(30, differenceInCalendarDays(maxD, minD) + 1);
    const rows: GanttRow[] = [];
    const rowByEntity = new Map<string, GanttRow>();

    const pushTaskRow = (t: ProjectTask): void => {
      const ts = parseISO(t.startDate);
      const offset = isValid(ts) ? differenceInCalendarDays(ts, minD) : 3;
      const dueD = parseISO(t.dueDate);
      const isOverdue =
        t.status !== 'completed' && isValid(dueD) && isBefore(dueD, today);
      const row: GanttRow = {
        rowIndex: rows.length,
        kind: 'task',
        id: t.id,
        label: t.wbsCode ? `${t.wbsCode} ${t.name}` : t.name,
        sublabel: `${t.durationDays}d`,
        startOffsetDays: offset,
        durationDays: Math.max(1, t.durationDays),
        completionPercent: t.completionPercentage,
        isCritical: critSet.has(t.id),
        isOverdue,
        color: '#4F0606',
        task: t,
      };
      rows.push(row);
      rowByEntity.set(t.id, row);
    };

    // Group by phase first
    for (const ph of [...proj.phases].sort((a, b) => a.order - b.order)) {
      const phTasks = proj.tasks.filter((t) => t.phaseId === ph.id);
      const phMilestones = proj.milestones.filter((m) => m.phaseId === ph.id);

      let phStartOff = isValid(parseISO(ph.startDate))
        ? differenceInCalendarDays(parseISO(ph.startDate), minD)
        : 3;
      let phEndOff = isValid(parseISO(ph.endDate))
        ? differenceInCalendarDays(parseISO(ph.endDate), minD)
        : phStartOff + 10;

      if (phTasks.length > 0) {
        const starts = phTasks.map((t) =>
          isValid(parseISO(t.startDate))
            ? differenceInCalendarDays(parseISO(t.startDate), minD)
            : phStartOff
        );
        const ends = phTasks.map((t, i) => starts[i] + Math.max(1, t.durationDays));
        phStartOff = Math.min(...starts);
        phEndOff = Math.max(...ends);
      }

      rows.push({
        rowIndex: rows.length,
        kind: 'phase',
        id: ph.id,
        label: ph.name,
        sublabel: `${Math.max(1, phEndOff - phStartOff)}d`,
        startOffsetDays: phStartOff,
        durationDays: Math.max(1, phEndOff - phStartOff),
        completionPercent: ph.completionPercentage,
        isCritical: false,
        isOverdue: false,
        color: ph.color || '#4F0606',
      });

      phTasks.forEach(pushTaskRow);

      for (const m of phMilestones) {
        const md = parseISO(m.targetDate);
        const mOff = isValid(md) ? differenceInCalendarDays(md, minD) : phEndOff;
        const mRow: GanttRow = {
          rowIndex: rows.length,
          kind: 'milestone',
          id: m.id,
          label: m.name,
          sublabel: m.targetDate.slice(5),
          startOffsetDays: mOff,
          durationDays: 0,
          completionPercent: m.completed ? 100 : 0,
          isCritical: critSet.has(m.id),
          isOverdue: false,
          color: '#26845B',
          milestone: m,
        };
        rows.push(mRow);
        rowByEntity.set(m.id, mRow);
      }
    }

    // Unphased tasks & milestones
    const phasedIds = new Set(proj.phases.map((p) => p.id));
    proj.tasks
      .filter((t) => !t.phaseId || !phasedIds.has(t.phaseId))
      .forEach(pushTaskRow);

    for (const m of proj.milestones.filter(
      (ms) => !ms.phaseId || !phasedIds.has(ms.phaseId)
    )) {
      const md = parseISO(m.targetDate);
      const mOff = isValid(md) ? differenceInCalendarDays(md, minD) : 10;
      const mRow: GanttRow = {
        rowIndex: rows.length,
        kind: 'milestone',
        id: m.id,
        label: m.name,
        sublabel: m.targetDate.slice(5),
        startOffsetDays: mOff,
        durationDays: 0,
        completionPercent: m.completed ? 100 : 0,
        isCritical: critSet.has(m.id),
        isOverdue: false,
        color: '#26845B',
        milestone: m,
      };
      rows.push(mRow);
      rowByEntity.set(m.id, mRow);
    }

    // Generate axis ticks according to zoomMode
    const mode = this.zoomMode();
    const stepDays = mode === 'day' ? 1 : mode === 'week' ? 7 : mode === 'month' ? 15 : 30;
    const ticks: { x: number; label: string }[] = [];
    for (let d = 0; d <= totalDays; d += stepDays) {
      const dt = addDays(minD, d);
      ticks.push({
        x: Math.round(d * px),
        label:
          mode === 'day'
            ? format(dt, 'dd MMM')
            : mode === 'quarter'
            ? format(dt, 'MMM yyyy')
            : format(dt, 'MMM d'),
      });
    }

    // Build SVG dependency connectors
    const connectors: { id: string; path: string; critical: boolean }[] = [];
    for (const dep of proj.dependencies) {
      const srcRow = rowByEntity.get(dep.sourceId);
      const tgtRow = rowByEntity.get(dep.targetId);
      if (!srcRow || !tgtRow) continue;

      const x1 = (srcRow.startOffsetDays + srcRow.durationDays) * px;
      const y1 = 44 + srcRow.rowIndex * 38 + 19;
      const x2 = tgtRow.startOffsetDays * px;
      const y2 = 44 + tgtRow.rowIndex * 38 + 19;
      const midX = x2 >= x1 + 12 ? (x1 + x2) / 2 : x1 + 14;
      const path =
        x2 >= x1 + 8
          ? `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`
          : `M ${x1} ${y1} L ${x1 + 10} ${y1} L ${x1 + 10} ${(y1 + y2) / 2} L ${x2 - 10} ${(y1 + y2) / 2} L ${x2 - 10} ${y2} L ${x2} ${y2}`;

      connectors.push({
        id: dep.id,
        path,
        critical: srcRow.isCritical && tgtRow.isCritical,
      });
    }

    const todayDiff = differenceInCalendarDays(today, minD);
    const todayX =
      todayDiff >= 0 && todayDiff <= totalDays ? Math.round(todayDiff * px) : null;

    return {
      baseDate: minD,
      rows,
      ticks,
      connectors,
      todayX,
      svgWidth: Math.max(820, Math.round(totalDays * px + 140)),
      svgHeight: Math.max(180, 44 + rows.length * 38 + 16),
    };
  });

  barX(row: GanttRow): number {
    const preview = this.previewDeltaDays();
    const shift = preview && preview.taskId === row.id ? preview.shiftDays : 0;
    return Math.round((row.startOffsetDays + shift) * this.dayPixels());
  }

  effectiveDuration(row: GanttRow): number {
    const preview = this.previewDeltaDays();
    const extra = preview && preview.taskId === row.id ? preview.resizeDays : 0;
    return Math.max(1, row.durationDays + extra);
  }

  barW(row: GanttRow): number {
    return Math.round(this.effectiveDuration(row) * this.dayPixels());
  }

  taskBarFill(row: GanttRow): string {
    if (row.isOverdue) return 'rgba(199, 71, 71, 0.25)';
    if (row.isCritical && this.highlightCritical()) return 'rgba(79, 6, 6, 0.26)';
    return 'rgba(71, 118, 168, 0.24)';
  }

  taskProgressFill(row: GanttRow): string {
    if (row.completionPercent === 100) return '#26845B';
    if (row.isOverdue) return '#C74747';
    if (row.isCritical && this.highlightCritical()) return '#4F0606';
    return '#4776A8';
  }

  selectTaskForInspector(task: ProjectTask): void {
    this.selectedTaskId.set(task.id);
  }

  startBarDrag(event: MouseEvent, task: ProjectTask, action: 'move' | 'resize'): void {
    event.stopPropagation();
    event.preventDefault();
    this.draggingTask = task;
    this.dragAction = action;
    this.dragStartClientX = event.clientX;
    this.selectedTaskId.set(task.id);
    this.previewDeltaDays.set({ taskId: task.id, shiftDays: 0, resizeDays: 0 });
  }

  @HostListener('window:mousemove', ['$event'])
  onWindowMouseMove(event: MouseEvent): void {
    if (!this.draggingTask || !this.dragAction) return;
    const dxPx = event.clientX - this.dragStartClientX;
    const deltaDays = Math.round(dxPx / this.dayPixels());
    if (this.dragAction === 'move') {
      this.previewDeltaDays.set({
        taskId: this.draggingTask.id,
        shiftDays: deltaDays,
        resizeDays: 0,
      });
    } else {
      const clampedResize = Math.max(1 - this.draggingTask.durationDays, deltaDays);
      this.previewDeltaDays.set({
        taskId: this.draggingTask.id,
        shiftDays: 0,
        resizeDays: clampedResize,
      });
    }
  }

  @HostListener('window:mouseup')
  async onWindowMouseUp(): Promise<void> {
    if (!this.draggingTask || !this.dragAction) return;
    const task = this.draggingTask;
    const preview = this.previewDeltaDays();
    this.draggingTask = null;
    this.dragAction = null;
    this.previewDeltaDays.set(null);

    if (!preview || (preview.shiftDays === 0 && preview.resizeDays === 0)) return;

    const proj = this.activeProject();
    if (!proj) return;

    const parsedStart = parseISO(task.startDate);
    if (!isValid(parsedStart)) return;

    const nextStart = addDays(parsedStart, preview.shiftDays);
    const nextDur = Math.max(1, task.durationDays + preview.resizeDays);
    const nextDue = addDays(nextStart, nextDur);

    await this.state.updateProject(proj.id, (curr) => ({
      ...curr,
      tasks: curr.tasks.map((t) =>
        t.id === task.id
          ? {
              ...t,
              startDate: format(nextStart, 'yyyy-MM-dd'),
              dueDate: format(nextDue, 'yyyy-MM-dd'),
              durationDays: nextDur,
            }
          : t
      ),
    }));
  }

  async onManualStartDate(task: ProjectTask, newStart: string): Promise<void> {
    const parsed = parseISO(newStart);
    if (!isValid(parsed)) return;
    const nextDue = format(addDays(parsed, task.durationDays), 'yyyy-MM-dd');
    await this.updateTaskDates(task, { startDate: newStart, dueDate: nextDue });
  }

  async onManualDuration(task: ProjectTask, dur: number): Promise<void> {
    const safeDur = Math.max(1, Math.round(dur || 1));
    const parsed = parseISO(task.startDate);
    const nextDue = isValid(parsed)
      ? format(addDays(parsed, safeDur), 'yyyy-MM-dd')
      : task.dueDate;
    await this.updateTaskDates(task, { durationDays: safeDur, dueDate: nextDue });
  }

  async updateTaskDates(task: ProjectTask, patch: Partial<ProjectTask>): Promise<void> {
    const proj = this.activeProject();
    if (!proj) return;
    await this.state.updateProject(proj.id, (curr) => ({
      ...curr,
      tasks: curr.tasks.map((t) => (t.id === task.id ? { ...t, ...patch } : t)),
    }));
  }

  async toggleMilestone(ms: ProjectMilestone): Promise<void> {
    const proj = this.activeProject();
    if (!proj) return;
    await this.state.updateProject(proj.id, (curr) => ({
      ...curr,
      milestones: curr.milestones.map((m) =>
        m.id === ms.id ? { ...m, completed: !m.completed } : m
      ),
    }));
  }

  async createQuickDependency(): Promise<void> {
    const proj = this.activeProject();
    if (!proj || !this.depSourceId || !this.depTargetId) return;
    if (this.depSourceId === this.depTargetId) {
      this.toast.warning('Invalid Link', 'A task cannot depend on itself.');
      return;
    }
    const exists = proj.dependencies.some(
      (d) => d.sourceId === this.depSourceId && d.targetId === this.depTargetId
    );
    if (exists) {
      this.toast.warning('Already Linked', 'This dependency already exists.');
      return;
    }

    await this.state.updateProject(proj.id, (curr) => ({
      ...curr,
      dependencies: [
        ...curr.dependencies,
        {
          id: uuidv4(),
          sourceId: this.depSourceId,
          targetId: this.depTargetId,
          type: this.depType,
          lagDays: 0,
        },
      ],
    }));
    this.depSourceId = '';
    this.depTargetId = '';
    this.toast.success('Dependency Added');
  }

  exportGanttSvg(): void {
    const svg = this.ganttSvgRef?.nativeElement;
    const p = this.activeProject();
    if (svg && p) {
      this.exportService.exportSvgElement(svg, `${p.name}-gantt-timeline`, {
        title: p.name,
        subtitle: 'Gantt timeline',
      });
    }
  }

  exportGanttPng(): void {
    const svg = this.ganttSvgRef?.nativeElement;
    const p = this.activeProject();
    if (svg && p) {
      this.exportService.exportSvgAsPng(svg, `${p.name}-gantt-timeline`, {
        title: p.name,
        subtitle: 'Gantt timeline',
      });
    }
  }
}
