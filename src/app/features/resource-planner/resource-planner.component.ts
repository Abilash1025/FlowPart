import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { EChartsOption } from 'echarts';
import { v4 as uuidv4 } from 'uuid';
import { calculateResourceUtilisation } from '../../core/algorithms/resource.algorithm';
import { ProjectResource, ResourceType } from '../../core/models/project.model';
import { ExportService } from '../../core/services/export.service';
import { ProjectStateService } from '../../core/services/project-state.service';
import { ToastService } from '../../core/services/toast.service';
import { EChartComponent } from '../../shared/components/echart/echart.component';
import { IconComponent } from '../../shared/components/icon/icon.component';

@Component({
  selector: 'app-resource-planner',
  standalone: true,
  imports: [FormsModule, IconComponent, EChartComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!activeProject()) {
      <div class="fp-card fp-empty-state">
        <div class="fp-empty-icon"><app-icon name="users" [size]="22" /></div>
        <h2 class="fp-section-title">No Project Selected</h2>
        <p class="fp-subtitle">Create or select a project to plan resource capacity, utilisation heatmaps, and conflict resolution.</p>
        <button type="button" class="fp-btn fp-btn-primary mt-2" (click)="state.openCreateProjectModal()">
          Create Project
        </button>
      </div>
    } @else {
      @if (activeProject(); as proj) {
        <div class="fp-page-header">
          <div>
            <h1 class="fp-page-title">Resource Planner & Workload Intelligence</h1>
            <p class="fp-page-desc">
              Analyse capacity across employees, teams, equipment, departments, and external services with rule-based conflict detection.
            </p>
          </div>
          <div class="d-flex flex-wrap align-items-center gap-2">
            <div class="fp-tabs">
              <button type="button" class="fp-tab" [class.active]="horizon() === 'weekly'" (click)="horizon.set('weekly')">
                Weekly View
              </button>
              <button type="button" class="fp-tab" [class.active]="horizon() === 'monthly'" (click)="horizon.set('monthly')">
                Monthly Capacity
              </button>
            </div>
            <button type="button" class="fp-btn" (click)="exportService.exportResourcesCsv(proj)">
              <app-icon name="download" [size]="14" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        <!-- KPI Summary -->
        <div class="row g-3 mb-3">
          <div class="col-6 col-md-3">
            <div class="fp-kpi-card">
              <div>
                <div class="fp-kpi-label">Resource Pool</div>
                <div class="fp-kpi-value">{{ proj.resources.length }}</div>
                <div class="fp-kpi-meta">Configured units</div>
              </div>
              <div class="fp-kpi-icon"><app-icon name="users" [size]="18" /></div>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="fp-kpi-card">
              <div>
                <div class="fp-kpi-label">Avg Utilisation</div>
                <div class="fp-kpi-value">{{ summary().averageUtilisationPercent }}%</div>
                <div class="fp-kpi-meta">Across active weeks</div>
              </div>
              <div class="fp-kpi-icon" style="background: var(--fp-info-soft); color: var(--fp-info)">
                <app-icon name="gauge" [size]="18" />
              </div>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="fp-kpi-card">
              <div>
                <div class="fp-kpi-label">Overloaded Units</div>
                <div
                  class="fp-kpi-value"
                  [style.color]="summary().overallocatedCount > 0 ? 'var(--fp-danger)' : 'var(--fp-success)'"
                >
                  {{ summary().overallocatedCount }}
                </div>
                <div class="fp-kpi-meta">&gt;100% peak load</div>
              </div>
              <div class="fp-kpi-icon" style="background: var(--fp-danger-soft); color: var(--fp-danger)">
                <app-icon name="alert-triangle" [size]="18" />
              </div>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="fp-kpi-card">
              <div>
                <div class="fp-kpi-label">Detected Conflicts</div>
                <div class="fp-kpi-value" style="color: var(--fp-warning)">{{ summary().conflicts.length }}</div>
                <div class="fp-kpi-meta">Rule-based advisories</div>
              </div>
              <div class="fp-kpi-icon" style="background: var(--fp-warning-soft); color: var(--fp-warning)">
                <app-icon name="calendar-Range" [size]="18" />
              </div>
            </div>
          </div>
        </div>

        <!-- Deterministic Conflict & Scheduling Suggestions -->
        @if (summary().conflicts.length > 0) {
          <div class="fp-card mb-3" style="border-color: rgba(209, 139, 40, 0.4)">
            <div class="fp-card-header" style="background: var(--fp-warning-soft)">
              <div class="d-flex align-items-center gap-2">
                <app-icon name="alert-triangle" [size]="17" style="color: #9E6514" />
                <h2 class="fp-section-title" style="color: #7D4E0D">
                  Resource Over-Allocation & Deterministic Scheduling Suggestions ({{ summary().conflicts.length }})
                </h2>
              </div>
            </div>
            <div class="fp-card-body d-flex flex-column gap-2">
              @for (conf of summary().conflicts.slice(0, 6); track conf.id) {
                <div class="p-2 px-3 rounded d-flex flex-wrap align-items-center justify-content-between gap-2" style="background: var(--fp-bg-secondary); font-size: 12.5px">
                  <div>
                    <span class="fp-badge me-2" [class.fp-badge-danger]="conf.severity === 'critical'" [class.fp-badge-warning]="conf.severity === 'warning'">
                      {{ conf.resourceName }} • {{ conf.weekLabel }} ({{ conf.utilisationPercent }}%)
                    </span>
                    <span style="color: var(--fp-text-primary)">{{ conf.deterministicSuggestion }}</span>
                  </div>
                </div>
              }
            </div>
          </div>
        }

        <!-- Workload Heatmap + Peak Bar Chart -->
        <div class="row g-3 mb-3">
          <div class="col-12 col-lg-8">
            <div class="fp-card h-100">
              <div class="fp-card-header">
                <div>
                  <h2 class="fp-section-title">Weekly Resource Workload Heatmap (%)</h2>
                  <p class="fp-subtitle">Values over 100% indicate concurrent task over-allocation</p>
                </div>
              </div>
              <div class="fp-card-body">
                <app-echart [options]="heatmapOptions()" height="260px" />
              </div>
            </div>
          </div>
          <div class="col-12 col-lg-4">
            <div class="fp-card h-100">
              <div class="fp-card-header">
                <div>
                  <h2 class="fp-section-title">Average vs Peak Utilisation</h2>
                  <p class="fp-subtitle">Capacity threshold at 100%</p>
                </div>
              </div>
              <div class="fp-card-body">
                <app-echart [options]="barOptions()" height="260px" />
              </div>
            </div>
          </div>
        </div>

        <!-- Resource Directory + Task Assignment Editor -->
        <div class="row g-3">
          <div class="col-12 col-xl-7">
            <div class="fp-card">
              <div class="fp-card-header">
                <h2 class="fp-section-title">Resource Pool & {{ horizon() === 'weekly' ? 'Weekly' : 'Monthly' }} Availability</h2>
              </div>
              <div class="fp-table-wrap">
                <table class="fp-table">
                  <thead>
                    <tr>
                      <th>Resource</th>
                      <th>Type</th>
                      <th>{{ horizon() === 'weekly' ? 'Weekly Cap.' : 'Monthly Cap.' }}</th>
                      <th>Availability %</th>
                      <th>Tasks</th>
                      <th>Peak Load</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (ev of summary().evaluations; track ev.resource.id) {
                      <tr>
                        <td>
                          <div class="fw-semibold">{{ ev.resource.name }}</div>
                          <div style="font-size: 11px; color: var(--fp-text-secondary)">{{ ev.resource.department || ev.resource.description }}</div>
                        </td>
                        <td><span class="fp-badge fp-badge-neutral">{{ ev.resource.type }}</span></td>
                        <td>
                          {{ horizon() === 'weekly' ? ev.effectiveWeeklyCapacityHours + 'h / wk' : (ev.effectiveWeeklyCapacityHours * 4) + 'h / mo' }}
                        </td>
                        <td style="width: 120px">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            class="fp-input"
                            style="padding: 4px 8px"
                            [ngModel]="ev.resource.availabilityPercent"
                            (change)="patchResource(ev.resource.id, { availabilityPercent: +$any($event.target).value })"
                          />
                        </td>
                        <td>{{ ev.assignedTaskCount }}</td>
                        <td>
                          <span
                            class="fp-badge"
                            [class.fp-badge-danger]="ev.peakUtilisationPercent > 100"
                            [class.fp-badge-success]="ev.peakUtilisationPercent <= 100"
                          >
                            {{ ev.peakUtilisationPercent }}%
                          </span>
                        </td>
                        <td>
                          <button type="button" class="fp-btn fp-btn-sm fp-btn-danger" (click)="removeResource(ev.resource.id)">
                            <app-icon name="trash-2" [size]="13" />
                          </button>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>

              <!-- Add New Resource -->
              <div class="p-3" style="border-top: 1px solid var(--fp-border); background: var(--fp-bg-secondary)">
                <div class="row g-2 align-items-end">
                  <div class="col-12 col-md-4">
                    <label class="fp-label">Resource Name</label>
                    <input type="text" class="fp-input" [(ngModel)]="newRes.name" placeholder="e.g., Data Platform Team" />
                  </div>
                  <div class="col-6 col-md-3">
                    <label class="fp-label">Type</label>
                    <select class="fp-select" [(ngModel)]="newRes.type">
                      <option value="Employee">Employee</option>
                      <option value="Team">Team</option>
                      <option value="Equipment">Equipment</option>
                      <option value="Department">Department</option>
                      <option value="External Service">External Service</option>
                    </select>
                  </div>
                  <div class="col-3 col-md-2">
                    <label class="fp-label">Hrs / Wk</label>
                    <input type="number" min="4" max="168" class="fp-input" [(ngModel)]="newRes.weeklyCapacityHours" />
                  </div>
                  <div class="col-3 col-md-3">
                    <button type="button" class="fp-btn fp-btn-primary w-100" (click)="addResource()">
                      Add Resource
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="col-12 col-xl-5">
            <div class="fp-card">
              <div class="fp-card-header">
                <div>
                  <h2 class="fp-section-title">Task Resource Assignment & Effort %</h2>
                  <p class="fp-subtitle">Rebalance assignments to resolve overload</p>
                </div>
              </div>
              <div class="fp-table-wrap" style="max-height: 410px; overflow-y: auto">
                <table class="fp-table">
                  <thead>
                    <tr>
                      <th>Task</th>
                      <th>Primary Assignee</th>
                      <th>Effort %</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (t of proj.tasks; track t.id) {
                      <tr>
                        <td>
                          <div class="fw-medium">{{ t.name }}</div>
                          <div style="font-size: 11px; color: var(--fp-text-secondary)">{{ t.startDate }} → {{ t.dueDate }}</div>
                        </td>
                        <td>
                          <select
                            class="fp-select"
                            style="padding: 4px 8px"
                            [ngModel]="t.assignedResourceIds[0] || ''"
                            (ngModelChange)="assignTaskResource(t.id, $event)"
                          >
                            <option value="">Unassigned</option>
                            @for (r of proj.resources; track r.id) {
                              <option [value]="r.id">{{ r.name }}</option>
                            }
                          </select>
                        </td>
                        <td style="width: 90px">
                          <input
                            type="number"
                            min="10"
                            max="100"
                            step="5"
                            class="fp-input"
                            style="padding: 4px 7px"
                            [ngModel]="t.allocationPercent"
                            (change)="updateTaskAllocation(t.id, +$any($event.target).value)"
                          />
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      }
    }
  `,
})
export class ResourcePlannerComponent {
  readonly state = inject(ProjectStateService);
  readonly exportService = inject(ExportService);
  private readonly toast = inject(ToastService);

  readonly activeProject = this.state.activeProject;
  readonly horizon = signal<'weekly' | 'monthly'>('weekly');

  newRes = {
    name: '',
    type: 'Team' as ResourceType,
    weeklyCapacityHours: 40,
  };

  readonly summary = computed(() => {
    const p = this.activeProject();
    if (!p) {
      return calculateResourceUtilisation({
        startDate: '2026-01-01',
        targetCompletionDate: '2026-02-01',
        resources: [],
        tasks: [],
        milestones: [],
        dependencies: [],
      });
    }
    return calculateResourceUtilisation(p);
  });

  readonly heatmapOptions = computed<EChartsOption>(() => {
    const s = this.summary();
    const resNames = s.evaluations.map((e) =>
      e.resource.name.length > 20 ? `${e.resource.name.slice(0, 19)}…` : e.resource.name
    );

    return {
      tooltip: {
        position: 'top',
        formatter: (params: unknown) => {
          const p = params as { value: [number, number, number] };
          const wk = s.weekLabels[p.value[0]] ?? '';
          const rn = resNames[p.value[1]] ?? '';
          return `${rn}<br/>Week of ${wk}: <strong>${p.value[2]}%</strong>`;
        },
      },
      grid: { top: 14, left: 135, right: 20, bottom: 45 },
      xAxis: {
        type: 'category',
        data: s.weekLabels,
        axisLabel: { fontSize: 10.5, color: '#756B6B' },
      },
      yAxis: {
        type: 'category',
        data: resNames,
        axisLabel: { fontSize: 11, color: '#292424' },
      },
      visualMap: {
        min: 0,
        max: 150,
        calculable: false,
        orient: 'horizontal',
        left: 'center',
        bottom: 0,
        inRange: {
          color: ['#F8F7F7', '#D6E5F3', '#4776A8', '#D18B28', '#C74747'],
        },
      },
      series: [
        {
          name: 'Workload %',
          type: 'heatmap',
          data: s.heatmapData,
          label: { show: true, fontSize: 10 },
        },
      ],
    };
  });

  readonly barOptions = computed<EChartsOption>(() => {
    const evals = this.summary().evaluations;
    return {
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0, textStyle: { fontSize: 11, color: '#756B6B' } },
      grid: { top: 16, left: 42, right: 14, bottom: 42 },
      xAxis: {
        type: 'category',
        data: evals.map((e) => e.resource.name.split(' ')[0]),
        axisLabel: { fontSize: 10.5, color: '#756B6B' },
      },
      yAxis: { type: 'value', name: '%', axisLabel: { fontSize: 10.5 } },
      series: [
        {
          name: 'Avg %',
          type: 'bar',
          itemStyle: { color: '#4776A8', borderRadius: [3, 3, 0, 0] },
          data: evals.map((e) => e.averageUtilisationPercent),
        },
        {
          name: 'Peak %',
          type: 'bar',
          itemStyle: { color: '#4F0606', borderRadius: [3, 3, 0, 0] },
          data: evals.map((e) => e.peakUtilisationPercent),
        },
      ],
    };
  });

  async addResource(): Promise<void> {
    const p = this.activeProject();
    if (!p || !this.newRes.name.trim()) return;
    const created: ProjectResource = {
      id: uuidv4(),
      name: this.newRes.name.trim(),
      type: this.newRes.type,
      description: `${this.newRes.type} resource`,
      weeklyCapacityHours: Math.max(4, this.newRes.weeklyCapacityHours || 40),
      availabilityPercent: 100,
    };
    this.newRes.name = '';
    await this.state.updateProject(p.id, (curr) => ({
      ...curr,
      resources: [...curr.resources, created],
    }));
    this.toast.success('Resource Added', created.name);
  }

  async patchResource(id: string, patch: Partial<ProjectResource>): Promise<void> {
    const p = this.activeProject();
    if (!p) return;
    await this.state.updateProject(p.id, (curr) => ({
      ...curr,
      resources: curr.resources.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    }));
  }

  async removeResource(id: string): Promise<void> {
    const p = this.activeProject();
    if (!p) return;
    await this.state.updateProject(p.id, (curr) => ({
      ...curr,
      resources: curr.resources.filter((r) => r.id !== id),
      tasks: curr.tasks.map((t) => ({
        ...t,
        assignedResourceIds: t.assignedResourceIds.filter((rid) => rid !== id),
      })),
    }));
  }

  async assignTaskResource(taskId: string, resourceId: string): Promise<void> {
    const p = this.activeProject();
    if (!p) return;
    await this.state.updateProject(p.id, (curr) => ({
      ...curr,
      tasks: curr.tasks.map((t) =>
        t.id === taskId ? { ...t, assignedResourceIds: resourceId ? [resourceId] : [] } : t
      ),
    }));
  }

  async updateTaskAllocation(taskId: string, pct: number): Promise<void> {
    const p = this.activeProject();
    if (!p) return;
    const clamped = Math.max(10, Math.min(100, Math.round(pct || 50)));
    await this.state.updateProject(p.id, (curr) => ({
      ...curr,
      tasks: curr.tasks.map((t) =>
        t.id === taskId ? { ...t, allocationPercent: clamped } : t
      ),
    }));
  }
}
