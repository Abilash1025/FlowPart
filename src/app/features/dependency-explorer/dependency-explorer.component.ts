import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  signal,
  ViewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { v4 as uuidv4 } from 'uuid';
import {
  analyzeTaskDelayImpact,
  calculateCriticalPath,
  traverseDependencies,
} from '../../core/algorithms/graph-cpm.algorithm';
import {
  DependencyType,
  VisualEdge,
  VisualNode,
} from '../../core/models/project.model';
import { ElkLayoutService } from '../../core/services/elk-layout.service';
import { ExportService } from '../../core/services/export.service';
import { ProjectStateService } from '../../core/services/project-state.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon/icon.component';

@Component({
  selector: 'app-dependency-explorer',
  standalone: true,
  imports: [FormsModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!activeProject()) {
      <div class="fp-card fp-empty-state">
        <div class="fp-empty-icon"><app-icon name="git-branch" [size]="22" /></div>
        <h2 class="fp-section-title">No Project Selected</h2>
        <p class="fp-subtitle">Create or select a project to run Critical Path Method (CPM) and dependency impact analysis.</p>
        <button type="button" class="fp-btn fp-btn-primary mt-2" (click)="state.openCreateProjectModal()">
          Create Project
        </button>
      </div>
    } @else {
      @if (activeProject(); as proj) {
        <div class="fp-page-header">
          <div>
            <h1 class="fp-page-title">Dependency Explorer & Critical Path (CPM)</h1>
            <p class="fp-page-desc">
              Deterministic forward/backward pass scheduling, topological validation, cycle detection, and task delay propagation.
            </p>
          </div>
          <div class="d-flex flex-wrap gap-2">
            <button type="button" class="fp-btn fp-btn-sm" (click)="exportGraphSvg()">
              <app-icon name="image" [size]="14" />
              <span>Export Graph SVG</span>
            </button>
            <button type="button" class="fp-btn fp-btn-sm" (click)="exportGraphPng()">
              <app-icon name="camera" [size]="14" />
              <span>Export PNG</span>
            </button>
            <button type="button" class="fp-btn fp-btn-sm fp-btn-primary" (click)="exportService.exportTasksCsv(proj)">
              <app-icon name="download" [size]="14" />
              <span>Export CPM CSV</span>
            </button>
          </div>
        </div>

        <!-- CPM Summary Metrics -->
        <div class="row g-3 mb-3">
          <div class="col-6 col-md-3">
            <div class="fp-kpi-card">
              <div>
                <div class="fp-kpi-label">Est. Completion (CPM)</div>
                <div class="fp-kpi-value" style="font-size: 19px">
                  {{ cpm().hasCycle ? 'Cycle Error' : cpm().estimatedCompletionDate }}
                </div>
                <div class="fp-kpi-meta">{{ cpm().totalDurationDays }} working span days</div>
              </div>
              <div class="fp-kpi-icon"><app-icon name="calendar-check" [size]="18" /></div>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="fp-kpi-card">
              <div>
                <div class="fp-kpi-label">Critical Activities</div>
                <div class="fp-kpi-value" style="color: var(--fp-primary)">{{ cpm().criticalNodeIds.length }}</div>
                <div class="fp-kpi-meta">Zero total float (TF = 0d)</div>
              </div>
              <div class="fp-kpi-icon"><app-icon name="flame" [size]="18" /></div>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="fp-kpi-card">
              <div>
                <div class="fp-kpi-label">Dependency Links</div>
                <div class="fp-kpi-value">{{ proj.dependencies.length }}</div>
                <div class="fp-kpi-meta">Across {{ proj.tasks.length + proj.milestones.length }} entities</div>
              </div>
              <div class="fp-kpi-icon"><app-icon name="git-branch" [size]="18" /></div>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="fp-kpi-card">
              <div>
                <div class="fp-kpi-label">Validation Health</div>
                <div
                  class="fp-kpi-value"
                  [style.color]="cpm().validationIssues.length === 0 ? 'var(--fp-success)' : 'var(--fp-warning)'"
                >
                  {{ cpm().validationIssues.length === 0 ? 'Valid' : cpm().validationIssues.length + ' Issue(s)' }}
                </div>
                <div class="fp-kpi-meta">{{ cpm().hasCycle ? 'Circular cycle detected' : 'DAG verified' }}</div>
              </div>
              <div class="fp-kpi-icon" style="background: var(--fp-info-soft); color: var(--fp-info)">
                <app-icon name="shield-check" [size]="18" />
              </div>
            </div>
          </div>
        </div>

        <!-- Validation Issues Alert Box -->
        @if (cpm().validationIssues.length > 0) {
          <div class="fp-card mb-3" style="border-color: rgba(199, 71, 71, 0.35)">
            <div class="fp-card-header" style="background: var(--fp-danger-soft)">
              <div class="d-flex align-items-center gap-2">
                <app-icon name="alert-octagon" [size]="17" style="color: var(--fp-danger)" />
                <h2 class="fp-section-title" style="color: var(--fp-danger)">
                  Dependency & Schedule Validation Alerts ({{ cpm().validationIssues.length }})
                </h2>
              </div>
            </div>
            <div class="fp-card-body d-flex flex-column gap-2">
              @for (issue of cpm().validationIssues; track issue.id) {
                <div class="d-flex align-items-center justify-content-between p-2 rounded" style="background: var(--fp-bg-secondary); font-size: 12.5px">
                  <div>
                    <span class="fp-badge me-2" [class.fp-badge-danger]="issue.severity === 'error'" [class.fp-badge-warning]="issue.severity === 'warning'">
                      {{ issue.code }}
                    </span>
                    <span>{{ issue.message }}</span>
                  </div>
                </div>
              }
            </div>
          </div>
        }

        <!-- Interactive Dependency Graph + Task Delay Impact Simulator -->
        <div class="row g-3 mb-3">
          <div class="col-12 col-lg-7">
            <div class="fp-card h-100">
              <div class="fp-card-header">
                <div>
                  <h2 class="fp-section-title">Interactive Dependency Chain Graph</h2>
                  <p class="fp-subtitle">Click a node to trace upstream predecessors (blue) and downstream successors (amber)</p>
                </div>
                @if (focusedEntityId()) {
                  <button type="button" class="fp-btn fp-btn-sm" (click)="focusedEntityId.set(null)">
                    Clear Focus
                  </button>
                }
              </div>
              <div class="fp-dep-svg-wrap">
                <svg
                  #depGraphSvg
                  [attr.width]="graphBounds().width"
                  [attr.height]="graphBounds().height"
                  class="d-block"
                >
                  <defs>
                    <marker id="dep-arr-norm" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#8F8282" />
                    </marker>
                    <marker id="dep-arr-crit" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
                      <path d="M 0 1 L 10 5 L 0 9 z" fill="#4F0606" />
                    </marker>
                  </defs>

                  @for (edge of layoutEdges(); track edge.id) {
                    @if (edgePath(edge); as d) {
                      <path
                        [attr.d]="d"
                        fill="none"
                        [attr.stroke]="isCriticalEdge(edge) ? '#4F0606' : '#B5AAAA'"
                        [attr.stroke-width]="isCriticalEdge(edge) ? 2.2 : 1.4"
                        [attr.marker-end]="isCriticalEdge(edge) ? 'url(#dep-arr-crit)' : 'url(#dep-arr-norm)'"
                      />
                    }
                  }

                  @for (node of layoutNodes(); track node.id) {
                    <g
                      [attr.transform]="'translate(' + node.x + ',' + node.y + ')'"
                      style="cursor: pointer"
                      (click)="selectFocusTask(node.id)"
                    >
                      <rect
                        x="0"
                        y="0"
                        [attr.width]="node.width"
                        [attr.height]="node.height"
                        rx="9"
                        [attr.fill]="graphNodeFill(node.id)"
                        [attr.stroke]="graphNodeStroke(node.id)"
                        [attr.stroke-width]="focusedEntityId() === node.id ? 2.6 : 1.6"
                      />
                      <text x="11" y="19" font-size="9.5" font-weight="700" [attr.fill]="graphNodeStroke(node.id)">
                        {{ sched(node.id)?.isCritical ? 'CRITICAL • TF 0d' : 'FLOAT ' + (sched(node.id)?.totalFloatDays ?? 0) + 'd' }}
                      </text>
                      <text x="11" y="37" font-size="12" font-weight="600" fill="#292424">
                        {{ node.label.length > 22 ? node.label.slice(0, 21) + '…' : node.label }}
                      </text>
                      <text x="11" y="54" font-size="10" fill="#756B6B">
                        ES: d{{ sched(node.id)?.earliestStartDay ?? 0 }} → EF: d{{ sched(node.id)?.earliestFinishDay ?? 0 }}
                      </text>
                    </g>
                  }
                </svg>
              </div>
            </div>
          </div>

          <div class="col-12 col-lg-5">
            <div class="fp-card h-100">
              <div class="fp-card-header">
                <div>
                  <h2 class="fp-section-title">Delay Impact Propagation Analysis</h2>
                  <p class="fp-subtitle">Simulate delaying any task to trace downstream ripple effects</p>
                </div>
              </div>
              <div class="fp-card-body">
                <div class="row g-2 mb-3">
                  <div class="col-8">
                    <label class="fp-label">Select Task to Delay</label>
                    <select
                      class="fp-select"
                      [ngModel]="effectiveImpactTaskId()"
                      (ngModelChange)="focusedEntityId.set($event)"
                    >
                      @for (t of proj.tasks; track t.id) {
                        <option [value]="t.id">{{ t.name }}</option>
                      }
                    </select>
                  </div>
                  <div class="col-4">
                    <label class="fp-label">Delay (Days)</label>
                    <input
                      type="number"
                      min="1"
                      max="90"
                      class="fp-input"
                      [ngModel]="simulatedDelayDays()"
                      (ngModelChange)="simulatedDelayDays.set(Math.max(1, +$event))"
                    />
                  </div>
                </div>

                @if (impactAnalysis(); as imp) {
                  <div class="p-3 rounded mb-3" style="background: var(--fp-bg-secondary); border: 1px solid var(--fp-border)">
                    <div class="row g-2 text-center">
                      <div class="col-4">
                        <div style="font-size: 11px; color: var(--fp-text-secondary)">Project Delay</div>
                        <div class="fw-bold" style="font-size: 18px" [style.color]="imp.projectCompletionDelayDays > 0 ? 'var(--fp-danger)' : 'var(--fp-success)'">
                          +{{ imp.projectCompletionDelayDays }}d
                        </div>
                      </div>
                      <div class="col-4">
                        <div style="font-size: 11px; color: var(--fp-text-secondary)">Affected Tasks</div>
                        <div class="fw-bold" style="font-size: 18px">
                          {{ imp.directlyAffectedTaskIds.length + imp.indirectlyAffectedTaskIds.length }}
                        </div>
                      </div>
                      <div class="col-4">
                        <div style="font-size: 11px; color: var(--fp-text-secondary)">Milestones Hit</div>
                        <div class="fw-bold" style="font-size: 18px; color: var(--fp-warning)">
                          {{ imp.affectedMilestoneIds.length }}
                        </div>
                      </div>
                    </div>
                    <div class="mt-2 pt-2 d-flex justify-content-between" style="border-top: 1px solid var(--fp-border); font-size: 12px">
                      <span>Completion: {{ imp.baselineCompletionDate }} → <strong>{{ imp.delayedCompletionDate }}</strong></span>
                      <span class="fp-badge" [class.fp-badge-warning]="imp.criticalPathChanged" [class.fp-badge-neutral]="!imp.criticalPathChanged">
                        {{ imp.criticalPathChanged ? 'Critical Path Shifts' : 'Same Critical Path' }}
                      </span>
                    </div>
                  </div>

                  <div class="fw-semibold mb-1" style="font-size: 12px">Downstream Shifted Tasks</div>
                  @if (imp.taskShifts.length === 0) {
                    <p style="font-size: 12px; color: var(--fp-text-secondary)">
                      Absorbed by available float — no downstream tasks slip.
                    </p>
                  } @else {
                    <div class="d-flex flex-column gap-1" style="max-height: 185px; overflow-y: auto">
                      @for (sh of imp.taskShifts; track sh.taskId) {
                        <div class="d-flex align-items-center justify-content-between px-2 py-1 rounded" style="background: var(--fp-bg-secondary); font-size: 12px">
                          <span class="text-truncate me-2">{{ sh.taskName }}</span>
                          <span class="fp-badge fp-badge-danger">+{{ sh.shiftDays }}d ({{ sh.newFinishDate }})</span>
                        </div>
                      }
                    </div>
                  }
                }
              </div>
            </div>
          </div>
        </div>

        <!-- Full CPM Schedule Table + Dependency Editor -->
        <div class="row g-3">
          <div class="col-12 col-xl-8">
            <div class="fp-card">
              <div class="fp-card-header">
                <h2 class="fp-section-title">Critical Path Method (CPM) Schedule Matrix</h2>
              </div>
              <div class="fp-table-wrap">
                <table class="fp-table">
                  <thead>
                    <tr>
                      <th>Entity</th>
                      <th>Dur</th>
                      <th>ES (Day / Date)</th>
                      <th>EF (Day / Date)</th>
                      <th>LS</th>
                      <th>LF</th>
                      <th>Total Float</th>
                      <th>Critical</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (row of cpm().orderedSchedules; track row.id) {
                      <tr (click)="selectFocusTask(row.id)" style="cursor: pointer">
                        <td>
                          <span class="fw-semibold">{{ row.name }}</span>
                          <span class="fp-badge fp-badge-neutral ms-1" style="font-size: 10px">{{ row.kind }}</span>
                        </td>
                        <td>{{ row.durationDays }}d</td>
                        <td>d{{ row.earliestStartDay }} ({{ row.earliestStartDate.slice(5) }})</td>
                        <td>d{{ row.earliestFinishDay }} ({{ row.earliestFinishDate.slice(5) }})</td>
                        <td>d{{ row.latestStartDay }}</td>
                        <td>d{{ row.latestFinishDay }}</td>
                        <td>
                          <span [class.fw-bold]="row.totalFloatDays === 0">{{ row.totalFloatDays }}d</span>
                        </td>
                        <td>
                          @if (row.isCritical) {
                            <span class="fp-badge fp-badge-primary">CRITICAL</span>
                          } @else {
                            <span class="fp-badge fp-badge-neutral">Slack</span>
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div class="col-12 col-xl-4">
            <div class="fp-card">
              <div class="fp-card-header">
                <h2 class="fp-section-title">Manage Dependencies ({{ proj.dependencies.length }})</h2>
              </div>
              <div class="fp-card-body">
                <div class="row g-2 mb-3">
                  <div class="col-6">
                    <select class="fp-select" [(ngModel)]="newDepSource">
                      <option value="">Source...</option>
                      @for (t of proj.tasks; track t.id) {
                        <option [value]="t.id">{{ t.name }}</option>
                      }
                    </select>
                  </div>
                  <div class="col-6">
                    <select class="fp-select" [(ngModel)]="newDepTarget">
                      <option value="">Target...</option>
                      @for (t of proj.tasks; track t.id) {
                        <option [value]="t.id">{{ t.name }}</option>
                      }
                      @for (m of proj.milestones; track m.id) {
                        <option [value]="m.id">[M] {{ m.name }}</option>
                      }
                    </select>
                  </div>
                  <div class="col-7">
                    <select class="fp-select" [(ngModel)]="newDepType">
                      <option value="sequential">Sequential</option>
                      <option value="blocking">Blocking</option>
                      <option value="conditional">Conditional</option>
                      <option value="informational">Informational</option>
                    </select>
                  </div>
                  <div class="col-5">
                    <input type="number" class="fp-input" [(ngModel)]="newDepLag" placeholder="Lag d" title="Lag days" />
                  </div>
                  <div class="col-12">
                    <button type="button" class="fp-btn fp-btn-sm fp-btn-primary w-100" (click)="addDependency()">
                      Add Dependency
                    </button>
                  </div>
                </div>

                <div class="d-flex flex-column gap-1" style="max-height: 250px; overflow-y: auto">
                  @for (dep of proj.dependencies; track dep.id) {
                    <div class="d-flex align-items-center justify-content-between px-2 py-1 rounded" style="background: var(--fp-bg-secondary); font-size: 11.5px">
                      <span class="text-truncate me-2">
                        {{ entityName(dep.sourceId) }} → {{ entityName(dep.targetId) }}
                        <em style="color: var(--fp-text-secondary)">({{ dep.type }}{{ dep.lagDays ? ', +' + dep.lagDays + 'd' : '' }})</em>
                      </span>
                      <button type="button" class="fp-btn fp-btn-sm fp-btn-danger" style="padding: 1px 5px" (click)="removeDependency(dep.id)">
                        ×
                      </button>
                    </div>
                  }
                </div>
              </div>
            </div>
          </div>
        </div>
      }
    }
  `,
  styles: [
    `
      .fp-dep-svg-wrap {
        width: 100%;
        overflow: auto;
        max-height: 360px;
        background: #FCFBFA;
        padding: 8px;
      }
    `,
  ],
})
export class DependencyExplorerComponent {
  readonly state = inject(ProjectStateService);
  readonly exportService = inject(ExportService);
  private readonly elkLayout = inject(ElkLayoutService);
  private readonly toast = inject(ToastService);

  @ViewChild('depGraphSvg') depGraphSvgRef?: ElementRef<SVGSVGElement>;

  readonly Math = Math;
  readonly activeProject = this.state.activeProject;
  readonly focusedEntityId = signal<string | null>(null);
  readonly simulatedDelayDays = signal<number>(5);

  readonly layoutNodes = signal<VisualNode[]>([]);
  readonly layoutEdges = signal<VisualEdge[]>([]);

  newDepSource = '';
  newDepTarget = '';
  newDepType: DependencyType = 'sequential';
  newDepLag = 0;

  readonly cpm = computed(() => {
    const p = this.activeProject();
    if (!p) {
      return calculateCriticalPath({
        startDate: '2026-01-01',
        tasks: [],
        milestones: [],
        dependencies: [],
      });
    }
    return calculateCriticalPath(p);
  });

  readonly effectiveImpactTaskId = computed<string>(() => {
    const p = this.activeProject();
    if (!p || p.tasks.length === 0) return '';
    const f = this.focusedEntityId();
    if (f && p.tasks.some((t) => t.id === f)) return f;
    return p.tasks[0].id;
  });

  readonly traversal = computed(() => {
    const p = this.activeProject();
    const focus = this.focusedEntityId();
    if (!p || !focus) return null;
    const ids = [...p.tasks.map((t) => t.id), ...p.milestones.map((m) => m.id)];
    return traverseDependencies(ids, p.dependencies, focus);
  });

  readonly impactAnalysis = computed(() => {
    const p = this.activeProject();
    const tid = this.effectiveImpactTaskId();
    if (!p || !tid) return null;
    return analyzeTaskDelayImpact(p, tid, this.simulatedDelayDays());
  });

  readonly graphBounds = computed(() => {
    const ns = this.layoutNodes();
    if (ns.length === 0) return { width: 700, height: 240 };
    const maxX = Math.max(...ns.map((n) => n.x + n.width)) + 60;
    const maxY = Math.max(...ns.map((n) => n.y + n.height)) + 50;
    return {
      width: Math.max(680, maxX),
      height: Math.max(240, maxY),
    };
  });

  constructor() {
    effect(
      () => {
        const p = this.activeProject();
        if (!p) {
          this.layoutNodes.set([]);
          this.layoutEdges.set([]);
          return;
        }
        const rawNodes: VisualNode[] = [
          ...p.tasks.map((t, i) => ({
            id: t.id,
            entityId: t.id,
            type: 'task' as const,
            label: t.name,
            description: '',
            notes: '',
            x: 40 + (i % 4) * 230,
            y: 40 + Math.floor(i / 4) * 100,
            width: 185,
            height: 66,
            color: '#FFFFFF',
          })),
          ...p.milestones.map((m, i) => ({
            id: m.id,
            entityId: m.id,
            type: 'milestone' as const,
            label: `◆ ${m.name}`,
            description: '',
            notes: '',
            x: 200 + i * 240,
            y: 220,
            width: 175,
            height: 66,
            color: '#26845B',
          })),
        ];

        const rawEdges: VisualEdge[] = p.dependencies.map((d) => ({
          id: d.id,
          sourceNodeId: d.sourceId,
          targetNodeId: d.targetId,
          type: d.type,
        }));

        void this.elkLayout.layoutNodes(rawNodes, rawEdges, 'RIGHT').then((arranged) => {
          this.layoutNodes.set(arranged);
          this.layoutEdges.set(rawEdges);
        });
      },
      { allowSignalWrites: true }
    );
  }

  selectFocusTask(id: string): void {
    this.focusedEntityId.set(id);
  }

  sched(id: string) {
    const map = this.cpm().schedules as Record<string, (typeof this.cpm extends () => infer R ? R extends { schedules: Record<string, infer S> } ? S : never : never) | undefined>;
    return map[id];
  }

  graphNodeFill(id: string): string {
    if (this.focusedEntityId() === id) return '#FDF6F6';
    const tr = this.traversal();
    if (tr?.allPredecessors.includes(id)) return '#F2F6FB';
    if (tr?.allSuccessors.includes(id)) return '#FFF9F0';
    return '#FFFFFF';
  }

  graphNodeStroke(id: string): string {
    if (this.focusedEntityId() === id) return '#4F0606';
    const tr = this.traversal();
    if (tr?.allPredecessors.includes(id)) return '#4776A8';
    if (tr?.allSuccessors.includes(id)) return '#D18B28';
    if (this.cpm().schedules[id]?.isCritical) return '#C74747';
    return '#D6CCCC';
  }

  isCriticalEdge(edge: VisualEdge): boolean {
    const s = this.cpm().schedules;
    return Boolean(s[edge.sourceNodeId]?.isCritical && s[edge.targetNodeId]?.isCritical);
  }

  edgePath(edge: VisualEdge): string | null {
    const src = this.layoutNodes().find((n) => n.id === edge.sourceNodeId);
    const tgt = this.layoutNodes().find((n) => n.id === edge.targetNodeId);
    if (!src || !tgt) return null;
    const x1 = src.x + src.width;
    const y1 = src.y + src.height / 2;
    const x2 = tgt.x;
    const y2 = tgt.y + tgt.height / 2;
    const dx = Math.max(40, Math.abs(x2 - x1) * 0.45);
    return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
  }

  entityName(id: string): string {
    const p = this.activeProject();
    if (!p) return id;
    return (
      p.tasks.find((t) => t.id === id)?.name ??
      p.milestones.find((m) => m.id === id)?.name ??
      id
    );
  }

  async addDependency(): Promise<void> {
    const p = this.activeProject();
    if (!p || !this.newDepSource || !this.newDepTarget) return;
    await this.state.updateProject(p.id, (curr) => ({
      ...curr,
      dependencies: [
        ...curr.dependencies,
        {
          id: uuidv4(),
          sourceId: this.newDepSource,
          targetId: this.newDepTarget,
          type: this.newDepType,
          lagDays: Number(this.newDepLag) || 0,
        },
      ],
    }));
    this.newDepSource = '';
    this.newDepTarget = '';
    this.newDepLag = 0;
    this.toast.success('Dependency Added');
  }

  async removeDependency(depId: string): Promise<void> {
    const p = this.activeProject();
    if (!p) return;
    await this.state.updateProject(p.id, (curr) => ({
      ...curr,
      dependencies: curr.dependencies.filter((d) => d.id !== depId),
    }));
  }

  exportGraphSvg(): void {
    const svg = this.depGraphSvgRef?.nativeElement;
    const p = this.activeProject();
    if (svg && p) this.exportService.exportSvgElement(svg, `${p.name}-dependency-graph`);
  }

  exportGraphPng(): void {
    const svg = this.depGraphSvgRef?.nativeElement;
    const p = this.activeProject();
    if (svg && p) {
      this.exportService.exportSvgAsPng(
        svg,
        `${p.name}-dependency-graph`,
        this.graphBounds().width,
        this.graphBounds().height
      );
    }
  }
}
