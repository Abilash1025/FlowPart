import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { EChartsOption } from 'echarts';
import { v4 as uuidv4 } from 'uuid';
import {
  ScenarioSimulationOutput,
  simulateScenario,
} from '../../core/algorithms/scenario.algorithm';
import {
  Scenario,
  ScenarioModification,
  ScenarioModificationType,
} from '../../core/models/project.model';
import { DialogService } from '../../core/services/dialog.service';
import { ExportService } from '../../core/services/export.service';
import { ProjectStateService } from '../../core/services/project-state.service';
import { ToastService } from '../../core/services/toast.service';
import { EChartComponent } from '../../shared/components/echart/echart.component';
import { IconComponent } from '../../shared/components/icon/icon.component';

@Component({
  selector: 'app-scenario-lab',
  standalone: true,
  imports: [FormsModule, IconComponent, EChartComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!activeProject()) {
      <div class="fp-card fp-empty-state">
        <div class="fp-empty-icon"><app-icon name="flask-conical" [size]="22" /></div>
        <h2 class="fp-section-title">No Project Selected</h2>
        <p class="fp-subtitle">Create or select a project to run non-destructive what-if simulations in Scenario Lab.</p>
        <button type="button" class="fp-btn fp-btn-primary mt-2" (click)="state.openCreateProjectModal()">
          Create Project
        </button>
      </div>
    } @else {
      @if (activeProject(); as proj) {
        <div class="fp-page-header">
          <div>
            <div class="d-flex align-items-center gap-2">
              <h1 class="fp-page-title">Scenario Lab</h1>
              <span class="fp-badge fp-badge-info">Non-Destructive Sandbox</span>
            </div>
            <p class="fp-page-desc">
              Simulate schedule delays, resource unavailability, parallel activities, phase multipliers, and deadline shifts without altering the baseline project.
            </p>
          </div>
          <div class="d-flex flex-wrap gap-2">
            @if (allSimulatedOutputs().length > 0) {
              <button
                type="button"
                class="fp-btn"
                (click)="exportService.exportScenarioComparisonCsv(proj, allSimulatedOutputs())"
              >
                <app-icon name="download" [size]="14" />
                <span>Export Comparison CSV</span>
              </button>
            }
            <button type="button" class="fp-btn fp-btn-primary" (click)="createBlankScenario()">
              <app-icon name="plus" [size]="15" />
              <span>Create Scenario</span>
            </button>
          </div>
        </div>

        <!-- 1-Click Preset Scenario Starters -->
        <div class="fp-card p-3 mb-3">
          <div class="fw-semibold mb-2" style="font-size: 12px; color: var(--fp-text-secondary); text-transform: uppercase">
            1-Click Quick What-If Presets
          </div>
          <div class="d-flex flex-wrap gap-2">
            <button type="button" class="fp-btn fp-btn-sm fp-btn-soft" (click)="createPresetScenario('task-delay')">
              +5d Delay on Lead Task
            </button>
            <button type="button" class="fp-btn fp-btn-sm fp-btn-soft" (click)="createPresetScenario('resource-unavailable')">
              Key Resource Unavailable (0%)
            </button>
            <button type="button" class="fp-btn fp-btn-sm fp-btn-soft" (click)="createPresetScenario('phase-multiplier')">
              Phase Takes 2× Longer
            </button>
            <button type="button" class="fp-btn fp-btn-sm fp-btn-soft" (click)="createPresetScenario('add-task')">
              Introduce New Security Gate Task
            </button>
            <button type="button" class="fp-btn fp-btn-sm fp-btn-soft" (click)="createPresetScenario('parallelize-tasks')">
              Run Two Tasks in Parallel
            </button>
            <button type="button" class="fp-btn fp-btn-sm fp-btn-soft" (click)="createPresetScenario('deadline-shift')">
              Pull Target Deadline Earlier (-7d)
            </button>
          </div>
        </div>

        @if (scenarios().length === 0) {
          <div class="fp-card fp-empty-state">
            <div class="fp-empty-icon"><app-icon name="flask-conical" [size]="22" /></div>
            <h3 class="fp-section-title">No Scenarios Saved for "{{ proj.name }}"</h3>
            <p class="fp-subtitle">Click any preset above or click "Create Scenario" to model assumptions against your baseline.</p>
          </div>
        } @else {
          <div class="row g-3 mb-3">
            <!-- Left Column: Scenario List & Assumption Builder -->
            <div class="col-12 col-lg-5">
              <div class="fp-card mb-3">
                <div class="fp-card-header">
                  <h2 class="fp-section-title">Saved Scenarios ({{ scenarios().length }})</h2>
                </div>
                <div class="fp-card-body d-flex flex-column gap-2">
                  @for (sc of scenarios(); track sc.id) {
                    <div
                      class="p-2 px-3 rounded border d-flex align-items-center justify-content-between gap-2"
                      style="cursor: pointer"
                      [style.border-color]="selectedScenario()?.id === sc.id ? 'var(--fp-primary)' : 'var(--fp-border)'"
                      [style.background]="selectedScenario()?.id === sc.id ? 'rgba(79, 6, 6, 0.03)' : 'var(--fp-bg-main)'"
                      (click)="selectedScenarioId.set(sc.id)"
                    >
                      <div>
                        <div class="fw-semibold" style="font-size: 13px">{{ sc.name }}</div>
                        <div style="font-size: 11.5px; color: var(--fp-text-secondary)">
                          {{ sc.assumptions.length }} assumption(s)
                        </div>
                      </div>
                      <div class="d-flex align-items-center gap-1" (click)="$event.stopPropagation()">
                        <button type="button" class="fp-btn fp-btn-sm" (click)="state.duplicateScenario(sc.id)" title="Duplicate">
                          <app-icon name="copy" [size]="13" />
                        </button>
                        <button type="button" class="fp-btn fp-btn-sm fp-btn-danger" (click)="deleteScenario(sc.id)" title="Delete">
                          <app-icon name="trash-2" [size]="13" />
                        </button>
                      </div>
                    </div>
                  }
                </div>
              </div>

              @if (selectedScenario(); as sc) {
                <div class="fp-card">
                  <div class="fp-card-header">
                    <div class="w-100 d-flex align-items-center justify-content-between gap-2">
                      <input
                        type="text"
                        class="fp-input fw-semibold"
                        [ngModel]="sc.name"
                        (change)="renameScenario(sc, $any($event.target).value)"
                      />
                      <button
                        type="button"
                        class="fp-btn fp-btn-sm fp-btn-primary"
                        (click)="confirmPromoteScenario(sc)"
                        title="Promote simulated changes to active baseline project"
                      >
                        <app-icon name="arrow-up-right" [size]="13" />
                        <span>Promote</span>
                      </button>
                    </div>
                  </div>
                  <div class="fp-card-body">
                    <label class="fp-label">Active Scenario Assumptions</label>
                    <div class="d-flex flex-column gap-2 mb-3">
                      @for (mod of sc.assumptions; track mod.id) {
                        <div class="p-2 rounded d-flex align-items-center justify-content-between gap-2" style="background: var(--fp-bg-secondary); font-size: 12px">
                          <span>
                            <span class="fp-badge fp-badge-primary me-1">{{ mod.type }}</span>
                            {{ mod.description }}
                          </span>
                          <button type="button" class="fp-btn fp-btn-sm" style="padding: 1px 6px" (click)="removeAssumption(sc, mod.id)">
                            ×
                          </button>
                        </div>
                      }
                    </div>

                    <!-- Add New Assumption Form -->
                    <div class="pt-2" style="border-top: 1px solid var(--fp-border)">
                      <label class="fp-label">Add Simulation Assumption</label>
                      <div class="row g-2">
                        <div class="col-12">
                          <select class="fp-select" [(ngModel)]="modType">
                            <option value="task-delay">Delay a Task (+Days)</option>
                            <option value="resource-unavailable">Resource Unavailable (0%)</option>
                            <option value="phase-multiplier">Multiply Phase Duration (×)</option>
                            <option value="add-task">Insert New Task</option>
                            <option value="parallelize-tasks">Run Two Tasks in Parallel</option>
                            <option value="deadline-shift">Shift Target Deadline (+/- Days)</option>
                          </select>
                        </div>

                        @if (modType === 'task-delay') {
                          <div class="col-8">
                            <select class="fp-select" [(ngModel)]="modTargetId">
                              <option value="">Select task...</option>
                              @for (t of proj.tasks; track t.id) {
                                <option [value]="t.id">{{ t.name }}</option>
                              }
                            </select>
                          </div>
                          <div class="col-4">
                            <input type="number" class="fp-input" [(ngModel)]="modNumValue" placeholder="+Days" />
                          </div>
                        } @else if (modType === 'resource-unavailable') {
                          <div class="col-8">
                            <select class="fp-select" [(ngModel)]="modTargetId">
                              <option value="">Select resource...</option>
                              @for (r of proj.resources; track r.id) {
                                <option [value]="r.id">{{ r.name }}</option>
                              }
                            </select>
                          </div>
                          <div class="col-4">
                            <input type="number" class="fp-input" [(ngModel)]="modNumValue" title="Handover delay days" />
                          </div>
                        } @else if (modType === 'phase-multiplier') {
                          <div class="col-8">
                            <select class="fp-select" [(ngModel)]="modTargetId">
                              <option value="">Select phase...</option>
                              @for (ph of proj.phases; track ph.id) {
                                <option [value]="ph.id">{{ ph.name }}</option>
                              }
                            </select>
                          </div>
                          <div class="col-4">
                            <input type="number" step="0.25" min="0.5" class="fp-input" [(ngModel)]="modMultiplier" />
                          </div>
                        } @else if (modType === 'add-task') {
                          <div class="col-8">
                            <input type="text" class="fp-input" [(ngModel)]="modNewTaskName" placeholder="New task name..." />
                          </div>
                          <div class="col-4">
                            <input type="number" min="1" class="fp-input" [(ngModel)]="modNumValue" placeholder="Days" />
                          </div>
                          <div class="col-6">
                            <select class="fp-select" [(ngModel)]="modPredecessorId">
                              <option value="">After task (opt)...</option>
                              @for (t of proj.tasks; track t.id) {
                                <option [value]="t.id">{{ t.name }}</option>
                              }
                            </select>
                          </div>
                          <div class="col-6">
                            <select class="fp-select" [(ngModel)]="modSecondaryId">
                              <option value="">Before task (opt)...</option>
                              @for (t of proj.tasks; track t.id) {
                                <option [value]="t.id">{{ t.name }}</option>
                              }
                            </select>
                          </div>
                        } @else if (modType === 'parallelize-tasks') {
                          <div class="col-6">
                            <select class="fp-select" [(ngModel)]="modTargetId">
                              <option value="">Task A...</option>
                              @for (t of proj.tasks; track t.id) {
                                <option [value]="t.id">{{ t.name }}</option>
                              }
                            </select>
                          </div>
                          <div class="col-6">
                            <select class="fp-select" [(ngModel)]="modSecondaryId">
                              <option value="">Task B...</option>
                              @for (t of proj.tasks; track t.id) {
                                <option [value]="t.id">{{ t.name }}</option>
                              }
                            </select>
                          </div>
                        } @else if (modType === 'deadline-shift') {
                          <div class="col-12">
                            <input type="number" class="fp-input" [(ngModel)]="modNumValue" placeholder="Shift target date by +/- days (e.g. -7)" />
                          </div>
                        }

                        <div class="col-12">
                          <button type="button" class="fp-btn fp-btn-sm fp-btn-primary w-100" (click)="addAssumption(sc)">
                            Add Assumption & Re-Simulate
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              }
            </div>

            <!-- Right Column: Baseline vs Simulated Impact Dashboard -->
            <div class="col-12 col-lg-7">
              @if (activeSimulation(); as sim) {
                <div class="row g-3 mb-3">
                  <div class="col-6 col-md-3">
                    <div class="fp-kpi-card">
                      <div>
                        <div class="fp-kpi-label">Baseline End</div>
                        <div class="fp-kpi-value" style="font-size: 16px">{{ sim.baselineCompletionDate }}</div>
                        <div class="fp-kpi-meta">{{ sim.baselineCpm.totalDurationDays }}d span</div>
                      </div>
                    </div>
                  </div>
                  <div class="col-6 col-md-3">
                    <div class="fp-kpi-card" style="border-color: var(--fp-primary-border)">
                      <div>
                        <div class="fp-kpi-label">Simulated End</div>
                        <div class="fp-kpi-value" style="font-size: 16px; color: var(--fp-primary)">
                          {{ sim.simulatedCompletionDate }}
                        </div>
                        <div class="fp-kpi-meta">
                          Variance: {{ sim.scheduleVarianceDays >= 0 ? '+' + sim.scheduleVarianceDays : sim.scheduleVarianceDays }}d
                        </div>
                      </div>
                    </div>
                  </div>
                  <div class="col-6 col-md-3">
                    <div class="fp-kpi-card">
                      <div>
                        <div class="fp-kpi-label">Resource Delta</div>
                        <div
                          class="fp-kpi-value"
                          style="font-size: 18px"
                          [style.color]="sim.resourceDemandDeltaPercent > 0 ? 'var(--fp-warning)' : 'var(--fp-success)'"
                        >
                          {{ sim.resourceDemandDeltaPercent >= 0 ? '+' + sim.resourceDemandDeltaPercent : sim.resourceDemandDeltaPercent }}%
                        </div>
                        <div class="fp-kpi-meta">Avg utilisation shift</div>
                      </div>
                    </div>
                  </div>
                  <div class="col-6 col-md-3">
                    <div class="fp-kpi-card">
                      <div>
                        <div class="fp-kpi-label">Risk Exposure Δ</div>
                        <div
                          class="fp-kpi-value"
                          style="font-size: 18px"
                          [style.color]="sim.riskExposureDelta > 0 ? 'var(--fp-danger)' : 'var(--fp-success)'"
                        >
                          {{ sim.riskExposureDelta >= 0 ? '+' + sim.riskExposureDelta : sim.riskExposureDelta }}
                        </div>
                        <div class="fp-kpi-meta">
                          {{ sim.criticalPathChanged ? 'CPM Changed' : 'CPM Unchanged' }}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- Scenario Comparison Chart -->
                <div class="fp-card mb-3">
                  <div class="fp-card-header">
                    <div>
                      <h2 class="fp-section-title">Multi-Scenario Duration & Risk Comparison</h2>
                      <p class="fp-subtitle">Baseline project vs all simulated scenarios</p>
                    </div>
                  </div>
                  <div class="fp-card-body">
                    <app-echart [options]="comparisonChartOptions()" height="225px" />
                  </div>
                </div>

                <!--Shifted Tasks & Milestones Breakdown -->
                <div class="fp-card">
                  <div class="fp-card-header">
                    <h2 class="fp-section-title">
                      Scenario Impact Details ({{ sim.delayedTasks.length }} Tasks • {{ sim.affectedMilestones.length }} Milestones Shifted)
                    </h2>
                  </div>
                  <div class="fp-table-wrap">
                    <table class="fp-table">
                      <thead>
                        <tr>
                          <th>Impacted Item</th>
                          <th>Baseline Finish</th>
                          <th>Simulated Finish</th>
                          <th>Variance</th>
                        </tr>
                      </thead>
                      <tbody>
                        @for (dt of sim.delayedTasks; track dt.id) {
                          <tr>
                            <td class="fw-semibold">{{ dt.name }}</td>
                            <td>{{ dt.baselineFinish }}</td>
                            <td>{{ dt.simulatedFinish }}</td>
                            <td>
                              <span
                                class="fp-badge"
                                [class.fp-badge-danger]="dt.delayDays > 0"
                                [class.fp-badge-success]="dt.delayDays < 0"
                              >
                                {{ dt.delayDays > 0 ? '+' + dt.delayDays + 'd' : dt.delayDays + 'd' }}
                              </span>
                            </td>
                          </tr>
                        }
                        @for (ms of sim.affectedMilestones; track ms.id) {
                          <tr>
                            <td><span class="fp-badge fp-badge-info me-1">Milestone</span> {{ ms.name }}</td>
                            <td>{{ ms.baselineDate }}</td>
                            <td>{{ ms.simulatedDate }}</td>
                            <td>
                              <span class="fp-badge fp-badge-warning">
                                {{ ms.shiftDays > 0 ? '+' + ms.shiftDays + 'd' : ms.shiftDays + 'd' }}
                              </span>
                            </td>
                          </tr>
                        }
                        @if (sim.delayedTasks.length === 0 && sim.affectedMilestones.length === 0) {
                          <tr>
                            <td colspan="4" class="text-center py-3" style="color: var(--fp-text-secondary)">
                              No task or milestone finish dates shifted in this scenario (target deadline buffer slack: {{ sim.deadlineSlackDays }}d).
                            </td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                </div>
              }
            </div>
          </div>
        }
      }
    }
  `,
})
export class ScenarioLabComponent {
  readonly state = inject(ProjectStateService);
  readonly exportService = inject(ExportService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);

  readonly activeProject = this.state.activeProject;
  readonly scenarios = this.state.activeProjectScenarios;
  readonly selectedScenarioId = signal<string | null>(null);

  modType: ScenarioModificationType = 'task-delay';
  modTargetId = '';
  modSecondaryId = '';
  modPredecessorId = '';
  modNumValue = 5;
  modMultiplier = 2;
  modNewTaskName = 'Compliance Gate Audit';

  readonly selectedScenario = computed<Scenario | null>(() => {
    const list = this.scenarios();
    if (list.length === 0) return null;
    const id = this.selectedScenarioId();
    return list.find((s) => s.id === id) ?? list[0];
  });

  readonly allSimulatedOutputs = computed<ScenarioSimulationOutput[]>(() => {
    const proj = this.activeProject();
    if (!proj) return [];
    return this.scenarios().map((sc) => simulateScenario(proj, sc));
  });

  readonly activeSimulation = computed<ScenarioSimulationOutput | null>(() => {
    const sc = this.selectedScenario();
    const proj = this.activeProject();
    if (!sc || !proj) return null;
    return simulateScenario(proj, sc);
  });

  readonly comparisonChartOptions = computed<EChartsOption>(() => {
    const outputs = this.allSimulatedOutputs();
    const first = outputs[0];
    if (!first) return {};

    const labels = ['Baseline', ...outputs.map((o) => o.scenarioName.slice(0, 16))];
    const durations = [
      first.baselineCpm.totalDurationDays,
      ...outputs.map((o) => o.simulatedCpm.totalDurationDays),
    ];
    const risks = [
      first.baselineRisks.totalRiskExposure,
      ...outputs.map((o) => o.simulatedRisks.totalRiskExposure),
    ];

    return {
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0, textStyle: { fontSize: 11, color: '#756B6B' } },
      grid: { top: 18, left: 40, right: 40, bottom: 36 },
      xAxis: { type: 'category', data: labels, axisLabel: { fontSize: 11, color: '#292424' } },
      yAxis: [
        { type: 'value', name: 'Days', axisLabel: { fontSize: 10.5 } },
        { type: 'value', name: 'Risk Score', axisLabel: { fontSize: 10.5 } },
      ],
      series: [
        {
          name: 'Schedule Duration (d)',
          type: 'bar',
          barMaxWidth: 32,
          itemStyle: { color: '#4F0606', borderRadius: [4, 4, 0, 0] },
          data: durations,
        },
        {
          name: 'Total Risk Exposure',
          type: 'line',
          yAxisIndex: 1,
          itemStyle: { color: '#D18B28' },
          data: risks,
        },
      ],
    };
  });

  async createBlankScenario(): Promise<void> {
    const p = this.activeProject();
    if (!p) return;
    const now = new Date().toISOString();
    const sc: Scenario = {
      id: uuidv4(),
      projectId: p.id,
      name: `Scenario ${this.scenarios().length + 1}`,
      description: 'Custom planning simulation',
      createdAt: now,
      updatedAt: now,
      assumptions: [],
    };
    await this.state.saveScenario(sc);
    this.selectedScenarioId.set(sc.id);
  }

  async createPresetScenario(preset: ScenarioModificationType): Promise<void> {
    const p = this.activeProject();
    if (!p) return;
    const now = new Date().toISOString();
    let name = 'What-If Simulation';
    const mod: ScenarioModification = {
      id: uuidv4(),
      type: preset,
      description: '',
    };

    if (preset === 'task-delay') {
      const t = p.tasks.find((x) => x.status !== 'completed') ?? p.tasks[0];
      if (!t) return;
      name = `What if "${t.name.slice(0, 22)}" slips +5d?`;
      mod.targetId = t.id;
      mod.numericValue = 5;
      mod.description = `Delay "${t.name}" by +5 days`;
    } else if (preset === 'resource-unavailable') {
      const r = p.resources[0];
      if (!r) return;
      name = `Resource Outage: ${r.name.slice(0, 20)}`;
      mod.targetId = r.id;
      mod.numericValue = 5;
      mod.description = `"${r.name}" becomes unavailable (+5d handover penalty)`;
    } else if (preset === 'phase-multiplier') {
      const ph = p.phases[1] ?? p.phases[0];
      if (!ph) return;
      name = `Double Duration: ${ph.name}`;
      mod.targetId = ph.id;
      mod.numericValue = 2;
      mod.description = `Phase "${ph.name}" takes 2× as long`;
    } else if (preset === 'add-task') {
      const t1 = p.tasks[1] ?? p.tasks[0];
      const t2 = p.tasks[2];
      name = 'Insert Extra Compliance Audit (+6d)';
      mod.newTaskName = 'External Compliance Audit';
      mod.newTaskDurationDays = 6;
      mod.predecessorTaskId = t1?.id;
      mod.secondaryTargetId = t2?.id;
      mod.description = 'Insert 6-day External Compliance Audit task into chain';
    } else if (preset === 'parallelize-tasks') {
      const seqDep = p.dependencies.find((d) =>
        p.tasks.some((t) => t.id === d.sourceId) &&
        p.tasks.some((t) => t.id === d.targetId)
      );
      const a = seqDep?.sourceId ?? p.tasks[0]?.id;
      const b = seqDep?.targetId ?? p.tasks[1]?.id;
      if (!a || !b) return;
      name = 'Fast-Track Parallel Execution';
      mod.targetId = a;
      mod.secondaryTargetId = b;
      mod.description = 'Execute two sequential activities in parallel';
    } else if (preset === 'deadline-shift') {
      name = 'Accelerated Deadline (-7 Days)';
      mod.numericValue = -7;
      mod.description = 'Target completion deadline pulled 7 days earlier';
    }

    const sc: Scenario = {
      id: uuidv4(),
      projectId: p.id,
      name,
      description: mod.description,
      createdAt: now,
      updatedAt: now,
      assumptions: [mod],
    };
    await this.state.saveScenario(sc);
    this.selectedScenarioId.set(sc.id);
    this.toast.success('Scenario Simulated', sc.name);
  }

  async renameScenario(sc: Scenario, name: string): Promise<void> {
    if (!name.trim()) return;
    await this.state.saveScenario({ ...sc, name: name.trim() });
  }

  async deleteScenario(id: string): Promise<void> {
    await this.state.deleteScenario(id);
    if (this.selectedScenarioId() === id) {
      this.selectedScenarioId.set(null);
    }
  }

  async addAssumption(sc: Scenario): Promise<void> {
    const p = this.activeProject();
    if (!p) return;

    let desc = '';
    const mod: ScenarioModification = {
      id: uuidv4(),
      type: this.modType,
      description: '',
    };

    if (this.modType === 'task-delay') {
      const t = p.tasks.find((x) => x.id === this.modTargetId);
      if (!t) return;
      mod.targetId = t.id;
      mod.numericValue = this.modNumValue;
      desc = `Delay "${t.name}" by ${this.modNumValue >= 0 ? '+' : ''}${this.modNumValue}d`;
    } else if (this.modType === 'resource-unavailable') {
      const r = p.resources.find((x) => x.id === this.modTargetId);
      if (!r) return;
      mod.targetId = r.id;
      mod.numericValue = Math.max(1, this.modNumValue);
      desc = `"${r.name}" unavailable (+${mod.numericValue}d reassignment lag)`;
    } else if (this.modType === 'phase-multiplier') {
      const ph = p.phases.find((x) => x.id === this.modTargetId);
      if (!ph) return;
      mod.targetId = ph.id;
      mod.numericValue = this.modMultiplier;
      desc = `Phase "${ph.name}" × ${this.modMultiplier}`;
    } else if (this.modType === 'add-task') {
      mod.newTaskName = this.modNewTaskName.trim() || 'New Scenario Task';
      mod.newTaskDurationDays = Math.max(1, this.modNumValue);
      mod.predecessorTaskId = this.modPredecessorId || undefined;
      mod.secondaryTargetId = this.modSecondaryId || undefined;
      desc = `Add task "${mod.newTaskName}" (${mod.newTaskDurationDays}d)`;
    } else if (this.modType === 'parallelize-tasks') {
      if (!this.modTargetId || !this.modSecondaryId) return;
      mod.targetId = this.modTargetId;
      mod.secondaryTargetId = this.modSecondaryId;
      desc = 'Parallelize selected activities';
    } else if (this.modType === 'deadline-shift') {
      mod.numericValue = this.modNumValue;
      desc = `Shift project deadline by ${this.modNumValue}d`;
    }

    mod.description = desc;
    await this.state.saveScenario({
      ...sc,
      assumptions: [...sc.assumptions, mod],
    });
  }

  async removeAssumption(sc: Scenario, modId: string): Promise<void> {
    await this.state.saveScenario({
      ...sc,
      assumptions: sc.assumptions.filter((m) => m.id !== modId),
    });
  }

  async confirmPromoteScenario(sc: Scenario): Promise<void> {
    const ok = await this.dialog.confirm({
      title: 'Promote Scenario to Main Project Baseline',
      message: `Apply all simulated changes in "${sc.name}" to the active project? A pre-promotion version snapshot will be saved automatically in IndexedDB.`,
      confirmLabel: 'Promote to Baseline',
    });
    if (ok) {
      await this.state.promoteScenarioToBaseline(sc.id);
    }
  }
}
