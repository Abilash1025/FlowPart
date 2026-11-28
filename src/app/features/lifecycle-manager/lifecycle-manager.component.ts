import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  ViewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { EChartsOption } from 'echarts';
import { v4 as uuidv4 } from 'uuid';
import {
  LifecycleModel,
  LifecycleStage,
  LifecycleTransition,
} from '../../core/models/project.model';
import { ExportService } from '../../core/services/export.service';
import { ProjectStateService } from '../../core/services/project-state.service';
import { ToastService } from '../../core/services/toast.service';
import { EChartComponent } from '../../shared/components/echart/echart.component';
import { IconComponent } from '../../shared/components/icon/icon.component';

@Component({
  selector: 'app-lifecycle-manager',
  standalone: true,
  imports: [FormsModule, IconComponent, EChartComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!activeProject()) {
      <div class="fp-card fp-empty-state">
        <div class="fp-empty-icon"><app-icon name="git-commit-horizontal" [size]="22" /></div>
        <h2 class="fp-section-title">No Project Selected</h2>
        <p class="fp-subtitle">Create or select a project to model sequential and conditional lifecycles.</p>
        <button type="button" class="fp-btn fp-btn-primary mt-2" (click)="state.openCreateProjectModal()">
          Create Project
        </button>
      </div>
    } @else {
      <div class="fp-page-header">
        <div>
          <h1 class="fp-page-title">Lifecycle Manager</h1>
          <p class="fp-page-desc">Choose the stages your project moves through, with checks, owners and approvals between them.</p>
        </div>
        <div class="d-flex flex-wrap align-items-center gap-2">
          @if (lifecycles().length > 0) {
            <select
              class="fp-select"
              style="width: auto; min-width: 230px"
              [ngModel]="currentLifecycle()?.id"
              (ngModelChange)="selectedLifecycleId.set($event)"
            >
              @for (lc of lifecycles(); track lc.id) {
                <option [value]="lc.id">{{ lc.name }} ({{ lc.stages.length }} stages)</option>
              }
            </select>
          }
          <button type="button" class="fp-btn" (click)="exportLifecycleSvg()" [disabled]="!currentLifecycle()">
            <app-icon name="image" [size]="14" />
            <span>Export SVG</span>
          </button>
          <button type="button" class="fp-btn" (click)="exportLifecyclePng()" [disabled]="!currentLifecycle()">
            <app-icon name="camera" [size]="14" />
            <span>Export PNG</span>
          </button>
          <button type="button" class="fp-btn fp-btn-primary" (click)="createNewLifecycle()">
            <app-icon name="plus" [size]="15" />
            <span>New Lifecycle Model</span>
          </button>
        </div>
      </div>

      @if (!currentLifecycle()) {
        <div class="fp-card fp-empty-state">
          <div class="fp-empty-icon"><app-icon name="workflow" [size]="22" /></div>
          <h3 class="fp-section-title">No Lifecycle Models Yet</h3>
          <p class="fp-subtitle">Create a standard 7-stage delivery lifecycle (Planning → Maintenance) or custom gate model.</p>
          <button type="button" class="fp-btn fp-btn-primary mt-1" (click)="createNewLifecycle()">
            Generate Standard Lifecycle
          </button>
        </div>
      } @else {
        @if (currentLifecycle(); as lc) {
          <!-- Lifecycle KPIs -->
          <div class="row g-3 mb-3">
            <div class="col-6 col-md-3">
              <div class="fp-kpi-card">
                <div>
                  <div class="fp-kpi-label">Lifecycle Stages</div>
                  <div class="fp-kpi-value">{{ lc.stages.length }}</div>
                  <div class="fp-kpi-meta">{{ lc.transitions.length }} transitions</div>
                </div>
                <div class="fp-kpi-icon"><app-icon name="layers" [size]="18" /></div>
              </div>
            </div>
            <div class="col-6 col-md-3">
              <div class="fp-kpi-card">
                <div>
                  <div class="fp-kpi-label">Total Stage Span</div>
                  <div class="fp-kpi-value">{{ metrics().totalDays }}d</div>
                  <div class="fp-kpi-meta">Planned lifecycle duration</div>
                </div>
                <div class="fp-kpi-icon"><app-icon name="calendar" [size]="18" /></div>
              </div>
            </div>
            <div class="col-6 col-md-3">
              <div class="fp-kpi-card">
                <div>
                  <div class="fp-kpi-label">Approval Gates</div>
                  <div class="fp-kpi-value">{{ metrics().approvedGates }}/{{ metrics().totalGates }}</div>
                  <div class="fp-kpi-meta">Checkpoints signed off</div>
                </div>
                <div class="fp-kpi-icon tone-success">
                  <app-icon name="shield-check" [size]="18" />
                </div>
              </div>
            </div>
            <div class="col-6 col-md-3">
              <div class="fp-kpi-card">
                <div>
                  <div class="fp-kpi-label">Weighted Progress</div>
                  <div class="fp-kpi-value">{{ metrics().overallCompletion }}%</div>
                  <div class="fp-kpi-meta">Across all stages</div>
                </div>
                <div class="fp-kpi-icon"><app-icon name="trending-up" [size]="18" /></div>
              </div>
            </div>
          </div>

          <!-- Interactive SVG Lifecycle Diagram -->
          <div class="fp-card mb-3">
            <div class="fp-card-header">
              <div class="d-flex align-items-center gap-2">
                <input
                  type="text"
                  class="fp-input fw-semibold"
                  style="width: 290px"
                  [ngModel]="lc.name"
                  (change)="renameLifecycle($any($event.target).value)"
                />
                <span class="fp-subtitle d-none d-md-inline">Click any stage node to inspect entry/exit criteria & approvals</span>
              </div>
              <div class="d-flex align-items-center gap-2">
                <button type="button" class="fp-btn fp-btn-sm fp-btn-soft" (click)="addStage()">
                  <app-icon name="plus" [size]="14" />
                  <span>Add Stage</span>
                </button>
                @if (lifecycles().length > 1) {
                  <button type="button" class="fp-btn fp-btn-sm fp-btn-danger" (click)="deleteLifecycle(lc.id)">
                    <app-icon name="trash-2" [size]="14" />
                  </button>
                }
              </div>
            </div>

            <div class="fp-lc-svg-scroll">
              <svg
                #lifecycleSvg
                [attr.width]="Math.max(880, lc.stages.length * 228 + 80)"
                height="215"
                class="d-block"
              >
                <defs>
                  <marker id="lc-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#4F0606" />
                  </marker>
                  <marker id="lc-arrow-cond" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#D18B28" />
                  </marker>
                </defs>

                <!-- Transitions -->
                @for (tr of lc.transitions; track tr.id) {
                  @if (transitionCoords(lc, tr); as tc) {
                    @if (tr.type === 'rollback') {
                      <path
                        [attr.d]="'M ' + tc.x1 + ' 148 C ' + tc.x1 + ' 192, ' + tc.x2 + ' 192, ' + tc.x2 + ' 148'"
                        fill="none"
                        stroke="#C74747"
                        stroke-width="1.6"
                        stroke-dasharray="5 3"
                        marker-end="url(#lc-arrow-cond)"
                      />
                      <text [attr.x]="(tc.x1 + tc.x2) / 2" y="198" text-anchor="middle" font-size="10" fill="#C74747">
                        {{ tr.condition || 'Rollback' }}
                      </text>
                    } @else {
                      <line
                        [attr.x1]="tc.x1"
                        y1="95"
                        [attr.x2]="tc.x2"
                        y2="95"
                        [attr.stroke]="tr.type === 'conditional' ? '#D18B28' : '#4F0606'"
                        stroke-width="2"
                        [attr.stroke-dasharray]="tr.type === 'conditional' ? '5 3' : 'none'"
                        [attr.marker-end]="tr.type === 'conditional' ? 'url(#lc-arrow-cond)' : 'url(#lc-arrow)'"
                      />
                      @if (tr.condition) {
                        <text [attr.x]="(tc.x1 + tc.x2) / 2" y="84" text-anchor="middle" font-size="9.5" font-weight="600" fill="#9E6514">
                          {{ tr.condition.slice(0, 14) }}
                        </text>
                      }
                    }
                  }
                }

                <!-- Stage Cards -->
                @for (stage of orderedStages(); track stage.id; let idx = $index) {
                  <g
                    [attr.transform]="'translate(' + (36 + idx * 224) + ', 36)'"
                    style="cursor: pointer"
                    (click)="selectedStageId.set(stage.id)"
                  >
                    <rect
                      x="0"
                      y="0"
                      width="176"
                      height="114"
                      rx="10"
                      fill="#FFFFFF"
                      [attr.stroke]="activeStage()?.id === stage.id ? '#4F0606' : stageBorderColor(stage)"
                      [attr.stroke-width]="activeStage()?.id === stage.id ? 2.5 : 1.4"
                    />
                    <rect
                      x="0"
                      y="0"
                      width="176"
                      height="6"
                      rx="3"
                      [attr.fill]="stageBorderColor(stage)"
                    />

                    <text x="12" y="24" font-size="10" font-weight="700" fill="#756B6B">
                      STAGE {{ idx + 1 }} • {{ stage.durationDays }}D
                    </text>

                    @if (stage.approvalCheckpoint) {
                      <rect
                        x="118"
                        y="12"
                        width="46"
                        height="16"
                        rx="8"
                        [attr.fill]="stage.approvalStatus === 'approved' ? 'rgba(38,132,91,0.14)' : 'rgba(209,139,40,0.16)'"
                      />
                      <text
                        x="141"
                        y="23"
                        text-anchor="middle"
                        font-size="8.5"
                        font-weight="700"
                        [attr.fill]="stage.approvalStatus === 'approved' ? '#26845B' : '#9E6514'"
                      >
                        GATE
                      </text>
                    }

                    <text x="12" y="46" font-size="13" font-weight="700" fill="#292424">
                      {{ stage.name.length > 20 ? stage.name.slice(0, 19) + '…' : stage.name }}
                    </text>

                    <text x="12" y="65" font-size="10.5" fill="#756B6B">
                      {{ stage.entryConditions.length }} entry • {{ stage.exitConditions.length }} exit
                    </text>

                    <!-- Completion bar -->
                    <rect x="12" y="84" width="124" height="5" rx="2.5" fill="#F0EBEB" />
                    <rect
                      x="12"
                      y="84"
                      [attr.width]="(124 * stage.completionPercentage) / 100"
                      height="5"
                      rx="2.5"
                      [attr.fill]="stage.completionPercentage === 100 ? '#26845B' : '#4F0606'"
                    />
                    <text x="164" y="89" text-anchor="end" font-size="10" font-weight="600" fill="#292424">
                      {{ stage.completionPercentage }}%
                    </text>

                    <text x="12" y="104" font-size="9.5" font-weight="600" [attr.fill]="stageBorderColor(stage)">
                      {{ stage.status.toUpperCase() }}
                    </text>
                  </g>
                }
              </svg>
            </div>
          </div>

          <!-- Stage Detail Inspector + Stage-Level Analytics -->
          <div class="row g-3">
            <div class="col-12 col-lg-7">
              @if (activeStage(); as st) {
                <div class="fp-card h-100">
                  <div class="fp-card-header">
                    <div>
                      <h2 class="fp-section-title">Stage Configuration: {{ st.name }}</h2>
                      <p class="fp-subtitle">Define conditions, governance checkpoints, deliverables, and transitions</p>
                    </div>
                    <button
                      type="button"
                      class="fp-btn fp-btn-sm fp-btn-danger"
                      [disabled]="lc.stages.length <= 1"
                      (click)="removeStage(st.id)"
                    >
                      Remove Stage
                    </button>
                  </div>
                  <div class="fp-card-body">
                    <div class="row g-3">
                      <div class="col-12 col-md-6">
                        <label class="fp-label">Stage Name</label>
                        <input
                          type="text"
                          class="fp-input"
                          [ngModel]="st.name"
                          (ngModelChange)="patchStage(st.id, { name: $event })"
                        />
                      </div>
                      <div class="col-6 col-md-3">
                        <label class="fp-label">Duration (Days)</label>
                        <input
                          type="number"
                          min="1"
                          class="fp-input"
                          [ngModel]="st.durationDays"
                          (ngModelChange)="patchStage(st.id, { durationDays: Math.max(1, +$event) })"
                        />
                      </div>
                      <div class="col-6 col-md-3">
                        <label class="fp-label">Stage Status</label>
                        <select
                          class="fp-select"
                          [ngModel]="st.status"
                          (ngModelChange)="patchStage(st.id, { status: $event, completionPercentage: $event === 'completed' ? 100 : st.completionPercentage })"
                        >
                          <option value="upcoming">Upcoming</option>
                          <option value="active">Active</option>
                          <option value="blocked">Blocked</option>
                          <option value="completed">Completed</option>
                        </select>
                      </div>

                      <div class="col-12">
                        <label class="fp-label">Stage Description</label>
                        <input
                          type="text"
                          class="fp-input"
                          [ngModel]="st.description"
                          (ngModelChange)="patchStage(st.id, { description: $event })"
                        />
                      </div>

                      <div class="col-12 col-md-6">
                        <label class="fp-label">Completion Tracking ({{ st.completionPercentage }}%)</label>
                        <input
                          type="range"
                          min="0"
                          max="100"
                          step="5"
                          class="w-100"
                          [ngModel]="st.completionPercentage"
                          (ngModelChange)="patchStage(st.id, { completionPercentage: +$event })"
                        />
                      </div>

                      <div class="col-12 col-md-6">
                        <label class="fp-label">Approval Gate Checkpoint</label>
                        <div class="d-flex align-items-center gap-2">
                          <label class="d-inline-flex align-items-center gap-1" style="font-size: 12.5px">
                            <input
                              type="checkbox"
                              [checked]="st.approvalCheckpoint"
                              (change)="patchStage(st.id, { approvalCheckpoint: $any($event.target).checked, approvalStatus: $any($event.target).checked ? 'pending' : 'not-required' })"
                            />
                            Require Gate
                          </label>
                          @if (st.approvalCheckpoint) {
                            <select
                              class="fp-select"
                              style="padding: 4px 8px"
                              [ngModel]="st.approvalStatus"
                              (ngModelChange)="patchStage(st.id, { approvalStatus: $event })"
                            >
                              <option value="pending">Pending Sign-Off</option>
                              <option value="approved">Approved</option>
                              <option value="changes-requested">Changes Requested</option>
                            </select>
                          }
                        </div>
                      </div>

                      <!-- Responsible Resource & Deliverable -->
                      <div class="col-12 col-md-6">
                        <label class="fp-label">Responsible Resource</label>
                        <select
                          class="fp-select"
                          [ngModel]="st.responsibleResourceIds[0] || ''"
                          (ngModelChange)="patchStage(st.id, { responsibleResourceIds: $event ? [$event] : [] })"
                        >
                          <option value="">Unassigned</option>
                          @for (r of activeProject()!.resources; track r.id) {
                            <option [value]="r.id">{{ r.name }}</option>
                          }
                        </select>
                      </div>
                      <div class="col-12 col-md-6">
                        <label class="fp-label">Required Deliverable</label>
                        <select
                          class="fp-select"
                          [ngModel]="st.requiredDeliverableIds[0] || ''"
                          (ngModelChange)="patchStage(st.id, { requiredDeliverableIds: $event ? [$event] : [] })"
                        >
                          <option value="">None specified</option>
                          @for (d of activeProject()!.deliverables; track d.id) {
                            <option [value]="d.id">{{ d.name }}</option>
                          }
                        </select>
                      </div>

                      <!-- Entry Conditions -->
                      <div class="col-12 col-md-6">
                        <label class="fp-label">Entry Conditions</label>
                        <div class="d-flex flex-column gap-1 mb-2">
                          @for (ec of st.entryConditions; track $index) {
                            <div class="d-flex align-items-center justify-content-between px-2 py-1 rounded" style="border: 1px solid var(--fp-border); font-size: 12px">
                              <span>• {{ ec }}</span>
                              <button type="button" class="fp-btn fp-btn-sm" style="padding: 0 5px" (click)="removeCondition(st, 'entry', $index)">×</button>
                            </div>
                          }
                        </div>
                        <div class="d-flex gap-1">
                          <input type="text" class="fp-input" [(ngModel)]="newEntryText" placeholder="Add entry criterion..." />
                          <button type="button" class="fp-btn fp-btn-sm fp-btn-soft" (click)="addCondition(st, 'entry')">Add</button>
                        </div>
                      </div>

                      <!-- Exit Conditions -->
                      <div class="col-12 col-md-6">
                        <label class="fp-label">Exit Conditions</label>
                        <div class="d-flex flex-column gap-1 mb-2">
                          @for (xc of st.exitConditions; track $index) {
                            <div class="d-flex align-items-center justify-content-between px-2 py-1 rounded" style="border: 1px solid var(--fp-border); font-size: 12px">
                              <span>• {{ xc }}</span>
                              <button type="button" class="fp-btn fp-btn-sm" style="padding: 0 5px" (click)="removeCondition(st, 'exit', $index)">×</button>
                            </div>
                          }
                        </div>
                        <div class="d-flex gap-1">
                          <input type="text" class="fp-input" [(ngModel)]="newExitText" placeholder="Add exit criterion..." />
                          <button type="button" class="fp-btn fp-btn-sm fp-btn-soft" (click)="addCondition(st, 'exit')">Add</button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              }
            </div>

            <div class="col-12 col-lg-5">
              <!-- Stage-Level Analytics EChart -->
              <div class="fp-card mb-3">
                <div class="fp-card-header">
                  <div>
                    <h2 class="fp-section-title">Stage Duration & Progress Analytics</h2>
                    <p class="fp-subtitle">Planned days vs earned stage completion</p>
                  </div>
                </div>
                <div class="fp-card-body">
                  <app-echart [options]="stageChartOptions()" height="215px" />
                </div>
              </div>

              <!-- Stage Transitions Editor -->
              <div class="fp-card">
                <div class="fp-card-header">
                  <h2 class="fp-section-title">Stage Transitions & Branching</h2>
                </div>
                <div class="fp-card-body">
                  <div class="d-flex flex-column gap-1 mb-3">
                    @for (tr of lc.transitions; track tr.id) {
                      <div class="d-flex align-items-center justify-content-between p-1 px-2 rounded" style="border: 1px solid var(--fp-border); font-size: 12px">
                        <span>
                          <strong>{{ stageName(lc, tr.fromStageId) }}</strong> → <strong>{{ stageName(lc, tr.toStageId) }}</strong>
                          <span class="fp-badge fp-badge-neutral ms-1" style="font-size: 10px">{{ tr.type }}</span>
                          @if (tr.condition) {
                            <em class="ms-1" style="color: var(--fp-text-secondary)">({{ tr.condition }})</em>
                          }
                        </span>
                        <button type="button" class="fp-btn fp-btn-sm" style="padding: 0 5px" (click)="removeTransition(tr.id)">×</button>
                      </div>
                    }
                  </div>

                  <div class="row g-2 pt-2" style="border-top: 1px solid var(--fp-border)">
                    <div class="col-6">
                      <select class="fp-select" [(ngModel)]="newTransFrom">
                        <option value="">From Stage...</option>
                        @for (s of lc.stages; track s.id) {
                          <option [value]="s.id">{{ s.name }}</option>
                        }
                      </select>
                    </div>
                    <div class="col-6">
                      <select class="fp-select" [(ngModel)]="newTransTo">
                        <option value="">To Stage...</option>
                        @for (s of lc.stages; track s.id) {
                          <option [value]="s.id">{{ s.name }}</option>
                        }
                      </select>
                    </div>
                    <div class="col-5">
                      <select class="fp-select" [(ngModel)]="newTransType">
                        <option value="sequential">Sequential</option>
                        <option value="conditional">Conditional</option>
                        <option value="rollback">Rollback Loop</option>
                      </select>
                    </div>
                    <div class="col-7">
                      <input type="text" class="fp-input" [(ngModel)]="newTransCondition" placeholder="Condition (optional)" />
                    </div>
                    <div class="col-12">
                      <button type="button" class="fp-btn fp-btn-sm fp-btn-primary w-100" (click)="addTransition()">
                        Add Stage Transition
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        }
      }
    }
  `,
  styles: [
    `
      .fp-lc-svg-scroll {
        width: 100%;
        overflow-x: auto;
        padding: 6px 8px;
        background: #FFFFFF;
      }
    `,
  ],
})
export class LifecycleManagerComponent {
  readonly state = inject(ProjectStateService);
  private readonly exportService = inject(ExportService);
  private readonly toast = inject(ToastService);

  @ViewChild('lifecycleSvg') lifecycleSvgRef?: ElementRef<SVGSVGElement>;

  readonly Math = Math;
  readonly activeProject = this.state.activeProject;
  readonly selectedLifecycleId = signal<string | null>(null);
  readonly selectedStageId = signal<string | null>(null);

  newEntryText = '';
  newExitText = '';
  newTransFrom = '';
  newTransTo = '';
  newTransType: LifecycleTransition['type'] = 'conditional';
  newTransCondition = '';

  readonly lifecycles = computed<LifecycleModel[]>(
    () => this.activeProject()?.lifecycles ?? []
  );

  readonly currentLifecycle = computed<LifecycleModel | null>(() => {
    const list = this.lifecycles();
    if (list.length === 0) return null;
    const id = this.selectedLifecycleId();
    return list.find((l) => l.id === id) ?? list[0];
  });

  readonly orderedStages = computed<LifecycleStage[]>(() => {
    const lc = this.currentLifecycle();
    if (!lc) return [];
    return [...lc.stages].sort((a, b) => a.order - b.order);
  });

  readonly activeStage = computed<LifecycleStage | null>(() => {
    const stages = this.orderedStages();
    if (stages.length === 0) return null;
    const id = this.selectedStageId();
    return stages.find((s) => s.id === id) ?? stages[0];
  });

  readonly metrics = computed(() => {
    const stages = this.orderedStages();
    const totalDays = stages.reduce((s, st) => s + st.durationDays, 0);
    const gates = stages.filter((st) => st.approvalCheckpoint);
    const approvedGates = gates.filter((st) => st.approvalStatus === 'approved').length;
    const weighted =
      totalDays > 0
        ? Math.round(
            stages.reduce((s, st) => s + st.durationDays * st.completionPercentage, 0) /
              totalDays
          )
        : 0;
    return {
      totalDays,
      totalGates: gates.length,
      approvedGates,
      overallCompletion: weighted,
    };
  });

  readonly stageChartOptions = computed<EChartsOption>(() => {
    const stages = this.orderedStages();
    return {
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0, textStyle: { fontSize: 11, color: '#756B6B' } },
      grid: { top: 16, left: 36, right: 36, bottom: 36 },
      xAxis: {
        type: 'category',
        data: stages.map((s) => s.name.slice(0, 10)),
        axisLabel: { fontSize: 10.5, color: '#756B6B' },
      },
      yAxis: [
        { type: 'value', name: 'Days', axisLabel: { fontSize: 10.5, color: '#756B6B' } },
        { type: 'value', name: '%', max: 100, axisLabel: { fontSize: 10.5, color: '#756B6B' } },
      ],
      series: [
        {
          name: 'Stage Duration (d)',
          type: 'bar',
          barMaxWidth: 26,
          itemStyle: { color: '#4F0606', borderRadius: [4, 4, 0, 0] },
          data: stages.map((s) => s.durationDays),
        },
        {
          name: 'Completion %',
          type: 'line',
          yAxisIndex: 1,
          itemStyle: { color: '#26845B' },
          data: stages.map((s) => s.completionPercentage),
        },
      ],
    };
  });

  stageBorderColor(stage: LifecycleStage): string {
    switch (stage.status) {
      case 'completed':
        return '#26845B';
      case 'active':
        return '#4F0606';
      case 'blocked':
        return '#C74747';
      case 'upcoming':
        return '#9A8F8F';
      default: {
        const exhaustive: never = stage.status;
        return exhaustive;
      }
    }
  }

  transitionCoords(
    lc: LifecycleModel,
    tr: LifecycleTransition
  ): { x1: number; x2: number } | null {
    const stages = this.orderedStages();
    const fromIdx = stages.findIndex((s) => s.id === tr.fromStageId);
    const toIdx = stages.findIndex((s) => s.id === tr.toStageId);
    if (fromIdx === -1 || toIdx === -1) return null;
    if (tr.type === 'rollback') {
      return {
        x1: 36 + fromIdx * 224 + 88,
        x2: 36 + toIdx * 224 + 88,
      };
    }
    return {
      x1: 36 + fromIdx * 224 + 176,
      x2: 36 + toIdx * 224,
    };
  }

  stageName(lc: LifecycleModel, id: string): string {
    return lc.stages.find((s) => s.id === id)?.name ?? id;
  }

  private async mutateCurrentLifecycle(
    mutator: (lc: LifecycleModel) => LifecycleModel
  ): Promise<void> {
    const proj = this.activeProject();
    const lc = this.currentLifecycle();
    if (!proj || !lc) return;
    await this.state.updateProject(proj.id, (curr) => ({
      ...curr,
      lifecycles: curr.lifecycles.map((item) =>
        item.id === lc.id ? { ...mutator(item), updatedAt: new Date().toISOString() } : item
      ),
    }));
  }

  async createNewLifecycle(): Promise<void> {
    const proj = this.activeProject();
    if (!proj) return;
    const names = [
      'Planning',
      'Requirements',
      'Design',
      'Development',
      'Testing',
      'Deployment',
      'Maintenance',
    ];
    const stages: LifecycleStage[] = names.map((name, idx) => ({
      id: uuidv4(),
      name,
      description: `${name} stage execution and governance verification.`,
      order: idx + 1,
      entryConditions: [idx === 0 ? 'Sponsor approval' : `${names[idx - 1]} exit criteria met`],
      exitConditions: [`${name} deliverables verified`],
      durationDays: [5, 6, 7, 14, 8, 4, 10][idx],
      responsibleResourceIds: [],
      requiredDeliverableIds: [],
      approvalCheckpoint: idx === 2 || idx === 4 || idx === 5,
      approvalStatus: idx === 2 || idx === 4 || idx === 5 ? 'pending' : 'not-required',
      completionPercentage: idx === 0 ? 100 : idx === 1 ? 45 : 0,
      status: idx === 0 ? 'completed' : idx === 1 ? 'active' : 'upcoming',
    }));

    const transitions: LifecycleTransition[] = stages.slice(0, -1).map((s, idx) => ({
      id: uuidv4(),
      fromStageId: s.id,
      toStageId: stages[idx + 1].id,
      type: s.approvalCheckpoint ? 'conditional' : 'sequential',
      condition: s.approvalCheckpoint ? 'Gate Approved' : undefined,
    }));

    const newLc: LifecycleModel = {
      id: uuidv4(),
      name: `Lifecycle Model ${proj.lifecycles.length + 1}`,
      description: 'End-to-end delivery lifecycle',
      stages,
      transitions,
      updatedAt: new Date().toISOString(),
    };

    await this.state.updateProject(proj.id, (curr) => ({
      ...curr,
      lifecycles: [...curr.lifecycles, newLc],
    }));
    this.selectedLifecycleId.set(newLc.id);
    this.selectedStageId.set(stages[0].id);
    this.toast.success('Lifecycle Model Created', newLc.name);
  }

  async renameLifecycle(name: string): Promise<void> {
    if (!name.trim()) return;
    await this.mutateCurrentLifecycle((lc) => ({ ...lc, name: name.trim() }));
  }

  async deleteLifecycle(id: string): Promise<void> {
    const proj = this.activeProject();
    if (!proj) return;
    await this.state.updateProject(proj.id, (curr) => ({
      ...curr,
      lifecycles: curr.lifecycles.filter((l) => l.id !== id),
    }));
    this.selectedLifecycleId.set(null);
  }

  async addStage(): Promise<void> {
    const lc = this.currentLifecycle();
    if (!lc) return;
    const prevLast = this.orderedStages()[this.orderedStages().length - 1];
    const newStage: LifecycleStage = {
      id: uuidv4(),
      name: `Stage ${lc.stages.length + 1}`,
      description: 'New lifecycle stage',
      order: lc.stages.length + 1,
      entryConditions: ['Predecessor complete'],
      exitConditions: ['Deliverables signed off'],
      durationDays: 5,
      responsibleResourceIds: [],
      requiredDeliverableIds: [],
      approvalCheckpoint: false,
      approvalStatus: 'not-required',
      completionPercentage: 0,
      status: 'upcoming',
    };

    await this.mutateCurrentLifecycle((curr) => ({
      ...curr,
      stages: [...curr.stages, newStage],
      transitions: prevLast
        ? [
            ...curr.transitions,
            {
              id: uuidv4(),
              fromStageId: prevLast.id,
              toStageId: newStage.id,
              type: 'sequential',
            },
          ]
        : curr.transitions,
    }));
    this.selectedStageId.set(newStage.id);
  }

  async removeStage(stageId: string): Promise<void> {
    await this.mutateCurrentLifecycle((curr) => ({
      ...curr,
      stages: curr.stages
        .filter((s) => s.id !== stageId)
        .map((s, idx) => ({ ...s, order: idx + 1 })),
      transitions: curr.transitions.filter(
        (t) => t.fromStageId !== stageId && t.toStageId !== stageId
      ),
    }));
  }

  async patchStage(stageId: string, patch: Partial<LifecycleStage>): Promise<void> {
    await this.mutateCurrentLifecycle((curr) => ({
      ...curr,
      stages: curr.stages.map((s) => (s.id === stageId ? { ...s, ...patch } : s)),
    }));
  }

  async addCondition(stage: LifecycleStage, kind: 'entry' | 'exit'): Promise<void> {
    if (kind === 'entry' && this.newEntryText.trim()) {
      const text = this.newEntryText.trim();
      this.newEntryText = '';
      await this.patchStage(stage.id, {
        entryConditions: [...stage.entryConditions, text],
      });
    } else if (kind === 'exit' && this.newExitText.trim()) {
      const text = this.newExitText.trim();
      this.newExitText = '';
      await this.patchStage(stage.id, {
        exitConditions: [...stage.exitConditions, text],
      });
    }
  }

  async removeCondition(stage: LifecycleStage, kind: 'entry' | 'exit', idx: number): Promise<void> {
    if (kind === 'entry') {
      await this.patchStage(stage.id, {
        entryConditions: stage.entryConditions.filter((_, i) => i !== idx),
      });
    } else {
      await this.patchStage(stage.id, {
        exitConditions: stage.exitConditions.filter((_, i) => i !== idx),
      });
    }
  }

  async addTransition(): Promise<void> {
    if (!this.newTransFrom || !this.newTransTo || this.newTransFrom === this.newTransTo) {
      return;
    }
    const tr: LifecycleTransition = {
      id: uuidv4(),
      fromStageId: this.newTransFrom,
      toStageId: this.newTransTo,
      type: this.newTransType,
      condition: this.newTransCondition.trim() || undefined,
    };
    this.newTransCondition = '';
    await this.mutateCurrentLifecycle((curr) => ({
      ...curr,
      transitions: [...curr.transitions, tr],
    }));
  }

  async removeTransition(id: string): Promise<void> {
    await this.mutateCurrentLifecycle((curr) => ({
      ...curr,
      transitions: curr.transitions.filter((t) => t.id !== id),
    }));
  }

  exportLifecycleSvg(): void {
    const svg = this.lifecycleSvgRef?.nativeElement;
    const lc = this.currentLifecycle();
    if (svg && lc) {
      this.exportService.exportSvgElement(svg, `${lc.name}-lifecycle`, {
        title: this.state.activeProject()?.name ?? lc.name,
        subtitle: `Lifecycle: ${lc.name}`,
      });
    }
  }

  exportLifecyclePng(): void {
    const svg = this.lifecycleSvgRef?.nativeElement;
    const lc = this.currentLifecycle();
    if (svg && lc) {
      this.exportService.exportSvgAsPng(svg, `${lc.name}-lifecycle`, {
        title: this.state.activeProject()?.name ?? lc.name,
        subtitle: `Lifecycle: ${lc.name}`,
      });
    }
  }
}
