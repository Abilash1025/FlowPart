import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { format } from 'date-fns';
import type { EChartsOption } from 'echarts';
import { v4 as uuidv4 } from 'uuid';
import {
  DEFAULT_RISK_SCALE_5,
  evaluateProjectRisks,
} from '../../core/algorithms/risk.algorithm';
import {
  ProjectRisk,
  RiskCategory,
  RiskStatus,
} from '../../core/models/project.model';
import { ExportService } from '../../core/services/export.service';
import { ProjectStateService } from '../../core/services/project-state.service';
import { ToastService } from '../../core/services/toast.service';
import { EChartComponent } from '../../shared/components/echart/echart.component';
import { IconComponent } from '../../shared/components/icon/icon.component';

@Component({
  selector: 'app-risk-analysis',
  standalone: true,
  imports: [FormsModule, IconComponent, EChartComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!activeProject()) {
      <div class="fp-card fp-empty-state">
        <div class="fp-empty-icon"><app-icon name="shield-alert" [size]="22" /></div>
        <h2 class="fp-section-title">No Project Selected</h2>
        <p class="fp-subtitle">Create or select a project to manage the Risk Register and configurable Probability-Impact Matrix.</p>
        <button type="button" class="fp-btn fp-btn-primary mt-2" (click)="state.openCreateProjectModal()">
          Create Project
        </button>
      </div>
    } @else {
      @if (activeProject(); as proj) {
        <div class="fp-page-header">
          <div>
            <h1 class="fp-page-title">Risk Analysis & Probability-Impact Matrix</h1>
            <p class="fp-page-desc">
              Configurable scoring scales, risk heatmap, high-priority exposure detection, trend tracking, and task/milestone mapping.
            </p>
          </div>
          <div class="d-flex flex-wrap gap-2">
            <button type="button" class="fp-btn" (click)="scaleConfigOpen.set(!scaleConfigOpen())">
              <app-icon name="sliders-horizontal" [size]="14" />
              <span>Configure Scale (1–{{ riskData().scale.maxScale }})</span>
            </button>
            <button type="button" class="fp-btn" (click)="exportService.exportRisksCsv(proj)">
              <app-icon name="download" [size]="14" />
              <span>Export Risk CSV</span>
            </button>
          </div>
        </div>

        <!-- Configurable Scoring Scale Panel -->
        @if (scaleConfigOpen()) {
          <div class="fp-card p-3 mb-3">
            <div class="row g-3 align-items-end">
              <div class="col-6 col-md-3">
                <label class="fp-label">Matrix Scale</label>
                <select
                  class="fp-select"
                  [ngModel]="riskData().scale.maxScale"
                  (ngModelChange)="updateScaleMax(+$event)"
                >
                  <option [ngValue]="5">5 × 5 Scale (Scores 1–25)</option>
                  <option [ngValue]="10">10 × 10 Scale (Scores 1–100)</option>
                </select>
              </div>
              <div class="col-6 col-md-3">
                <label class="fp-label">Medium Score Threshold</label>
                <input
                  type="number"
                  min="2"
                  class="fp-input"
                  [ngModel]="riskData().scale.mediumThreshold"
                  (change)="updateThresholds(+$any($event.target).value, riskData().scale.highThreshold)"
                />
              </div>
              <div class="col-6 col-md-3">
                <label class="fp-label">High Priority Threshold</label>
                <input
                  type="number"
                  min="4"
                  class="fp-input"
                  [ngModel]="riskData().scale.highThreshold"
                  (change)="updateThresholds(riskData().scale.mediumThreshold, +$any($event.target).value)"
                />
              </div>
              <div class="col-6 col-md-3">
                <button type="button" class="fp-btn w-100" (click)="scaleConfigOpen.set(false)">Done</button>
              </div>
            </div>
          </div>
        }

        <!-- Risk KPIs -->
        <div class="row g-3 mb-3">
          <div class="col-6 col-md-3">
            <div class="fp-kpi-card">
              <div>
                <div class="fp-kpi-label">Identified Risks</div>
                <div class="fp-kpi-value">{{ proj.risks.length }}</div>
                <div class="fp-kpi-meta">Total in register</div>
              </div>
              <div class="fp-kpi-icon"><app-icon name="shield-alert" [size]="18" /></div>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="fp-kpi-card">
              <div>
                <div class="fp-kpi-label">High-Priority Risks</div>
                <div
                  class="fp-kpi-value"
                  [style.color]="riskData().highPriorityRisks.length > 0 ? 'var(--fp-danger)' : 'var(--fp-success)'"
                >
                  {{ riskData().highPriorityRisks.length }}
                </div>
                <div class="fp-kpi-meta">Score ≥ {{ riskData().scale.highThreshold }}</div>
              </div>
              <div class="fp-kpi-icon" style="background: var(--fp-danger-soft); color: var(--fp-danger)">
                <app-icon name="flame" [size]="18" />
              </div>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="fp-kpi-card">
              <div>
                <div class="fp-kpi-label">Total Risk Exposure</div>
                <div class="fp-kpi-value">{{ riskData().totalRiskExposure }}</div>
                <div class="fp-kpi-meta">Sum of active P × I</div>
              </div>
              <div class="fp-kpi-icon" style="background: var(--fp-warning-soft); color: var(--fp-warning)">
                <app-icon name="bar-chart-3" [size]="18" />
              </div>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="fp-kpi-card">
              <div>
                <div class="fp-kpi-label">Average Score</div>
                <div class="fp-kpi-value">{{ riskData().averageRiskScore }}</div>
                <div class="fp-kpi-meta">Out of {{ riskData().scale.maxScale * riskData().scale.maxScale }}</div>
              </div>
              <div class="fp-kpi-icon"><app-icon name="activity" [size]="18" /></div>
            </div>
          </div>
        </div>

        <!-- Risk Matrix + Category & Trend ECharts -->
        <div class="row g-3 mb-3">
          <div class="col-12 col-lg-5">
            <div class="fp-card h-100">
              <div class="fp-card-header">
                <div>
                  <h2 class="fp-section-title">Probability × Impact Risk Heatmap</h2>
                  <p class="fp-subtitle">Active risk density across P × I matrix</p>
                </div>
              </div>
              <div class="fp-card-body">
                <app-echart [options]="matrixHeatmapOptions()" height="245px" />
              </div>
            </div>
          </div>

          <div class="col-12 col-lg-7">
            <div class="fp-card h-100">
              <div class="fp-card-header">
                <div>
                  <h2 class="fp-section-title">Risk Exposure by Category & Historical Trend</h2>
                  <p class="fp-subtitle">Calculated from logged risk assessments</p>
                </div>
              </div>
              <div class="fp-card-body">
                <app-echart [options]="categoryAndTrendOptions()" height="245px" />
              </div>
            </div>
          </div>
        </div>

        <!-- Add Risk + Full Risk Register Table -->
        <div class="row g-3">
          <div class="col-12 col-xl-4">
            <div class="fp-card">
              <div class="fp-card-header">
                <h2 class="fp-section-title">Log New Risk</h2>
              </div>
              <div class="fp-card-body d-flex flex-column gap-2">
                <div>
                  <label class="fp-label">Risk Title</label>
                  <input type="text" class="fp-input" [(ngModel)]="newRisk.name" placeholder="e.g., Vendor API Rate Limit" />
                </div>
                <div class="row g-2">
                  <div class="col-6">
                    <label class="fp-label">Category</label>
                    <select class="fp-select" [(ngModel)]="newRisk.category">
                      <option value="Technical">Technical</option>
                      <option value="Schedule">Schedule</option>
                      <option value="Resource">Resource</option>
                      <option value="Operational">Operational</option>
                      <option value="Compliance">Compliance</option>
                      <option value="Financial">Financial</option>
                    </select>
                  </div>
                  <div class="col-6">
                    <label class="fp-label">Owner</label>
                    <input type="text" class="fp-input" [(ngModel)]="newRisk.owner" placeholder="Owner name" />
                  </div>
                  <div class="col-6">
                    <label class="fp-label">Probability (1–{{ riskData().scale.maxScale }})</label>
                    <input type="number" min="1" [max]="riskData().scale.maxScale" class="fp-input" [(ngModel)]="newRisk.probability" />
                  </div>
                  <div class="col-6">
                    <label class="fp-label">Impact (1–{{ riskData().scale.maxScale }})</label>
                    <input type="number" min="1" [max]="riskData().scale.maxScale" class="fp-input" [(ngModel)]="newRisk.impact" />
                  </div>
                  <div class="col-6">
                    <label class="fp-label">Related Task</label>
                    <select class="fp-select" [(ngModel)]="newRisk.relatedTaskId">
                      <option value="">None</option>
                      @for (t of proj.tasks; track t.id) {
                        <option [value]="t.id">{{ t.name }}</option>
                      }
                    </select>
                  </div>
                  <div class="col-6">
                    <label class="fp-label">Related Milestone</label>
                    <select class="fp-select" [(ngModel)]="newRisk.relatedMilestoneId">
                      <option value="">None</option>
                      @for (m of proj.milestones; track m.id) {
                        <option [value]="m.id">{{ m.name }}</option>
                      }
                    </select>
                  </div>
                </div>
                <div>
                  <label class="fp-label">Mitigation Strategy</label>
                  <textarea class="fp-textarea" style="min-height: 58px" [(ngModel)]="newRisk.mitigationStrategy" placeholder="Preventive & contingency plan..."></textarea>
                </div>
                <button type="button" class="fp-btn fp-btn-primary mt-1" (click)="addRisk()">
                  Add to Risk Register
                </button>
              </div>
            </div>
          </div>

          <div class="col-12 col-xl-8">
            <div class="fp-card">
              <div class="fp-card-header">
                <h2 class="fp-section-title">Project Risk Register ({{ riskData().evaluatedRisks.length }})</h2>
              </div>
              <div class="fp-table-wrap">
                <table class="fp-table">
                  <thead>
                    <tr>
                      <th>Risk & Mitigation</th>
                      <th>Category</th>
                      <th>P × I</th>
                      <th>Severity</th>
                      <th>Status</th>
                      <th>Linked Entities</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (er of riskData().evaluatedRisks; track er.risk.id) {
                      <tr>
                        <td style="max-width: 260px">
                          <div class="fw-semibold">{{ er.risk.name }}</div>
                          <div style="font-size: 11.5px; color: var(--fp-text-secondary)">
                            Mitigation: {{ er.risk.mitigationStrategy }}
                          </div>
                        </td>
                        <td><span class="fp-badge fp-badge-neutral">{{ er.risk.category }}</span></td>
                        <td>
                          <div class="d-flex align-items-center gap-1">
                            <input
                              type="number"
                              min="1"
                              [max]="riskData().scale.maxScale"
                              class="fp-input"
                              style="width: 48px; padding: 3px 5px"
                              [ngModel]="er.risk.probability"
                              (change)="patchRisk(er.risk, { probability: +$any($event.target).value })"
                            />
                            <span>×</span>
                            <input
                              type="number"
                              min="1"
                              [max]="riskData().scale.maxScale"
                              class="fp-input"
                              style="width: 48px; padding: 3px 5px"
                              [ngModel]="er.risk.impact"
                              (change)="patchRisk(er.risk, { impact: +$any($event.target).value })"
                            />
                            <strong class="ms-1">= {{ er.score }}</strong>
                          </div>
                        </td>
                        <td>
                          <span
                            class="fp-badge"
                            [class.fp-badge-danger]="er.severity === 'critical' || er.severity === 'high'"
                            [class.fp-badge-warning]="er.severity === 'medium'"
                            [class.fp-badge-success]="er.severity === 'low'"
                          >
                            {{ er.severity.toUpperCase() }}
                          </span>
                        </td>
                        <td>
                          <select
                            class="fp-select"
                            style="padding: 3px 7px; width: auto"
                            [ngModel]="er.risk.status"
                            (ngModelChange)="patchRisk(er.risk, { status: $event })"
                          >
                            <option value="identified">Identified</option>
                            <option value="monitoring">Monitoring</option>
                            <option value="mitigating">Mitigating</option>
                            <option value="resolved">Resolved</option>
                            <option value="occurred">Occurred</option>
                          </select>
                        </td>
                        <td style="font-size: 11.5px">
                          @for (tn of er.linkedTaskNames; track tn) {
                            <div class="text-truncate" style="max-width: 130px">• {{ tn }}</div>
                          }
                          @for (mn of er.linkedMilestoneNames; track mn) {
                            <div class="text-truncate" style="max-width: 130px; color: var(--fp-primary)">◆ {{ mn }}</div>
                          }
                        </td>
                        <td>
                          <button type="button" class="fp-btn fp-btn-sm fp-btn-danger" (click)="removeRisk(er.risk.id)">
                            <app-icon name="trash-2" [size]="13" />
                          </button>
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
export class RiskAnalysisComponent {
  readonly state = inject(ProjectStateService);
  readonly exportService = inject(ExportService);
  private readonly toast = inject(ToastService);

  readonly activeProject = this.state.activeProject;
  readonly scaleConfigOpen = signal<boolean>(false);

  newRisk = {
    name: '',
    category: 'Technical' as RiskCategory,
    probability: 3,
    impact: 4,
    owner: '',
    mitigationStrategy: '',
    relatedTaskId: '',
    relatedMilestoneId: '',
  };

  readonly riskData = computed(() => {
    const p = this.activeProject();
    if (!p) {
      return evaluateProjectRisks({
        risks: [],
        riskScale: DEFAULT_RISK_SCALE_5,
        tasks: [],
        milestones: [],
      });
    }
    return evaluateProjectRisks(p);
  });

  readonly matrixHeatmapOptions = computed<EChartsOption>(() => {
    const rd = this.riskData();
    const n = rd.scale.maxScale;
    const labels = Array.from({ length: n }, (_, i) => `${i + 1}`);
    const cells: [number, number, number][] = [];

    for (let p = 0; p < n; p++) {
      for (let imp = 0; imp < n; imp++) {
        cells.push([imp, p, rd.matrixCounts[p][imp]]);
      }
    }

    return {
      tooltip: {
        formatter: (params: unknown) => {
          const v = (params as { value: [number, number, number] }).value;
          const imp = v[0] + 1;
          const prob = v[1] + 1;
          return `P${prob} × I${imp} (Score ${prob * imp})<br/>Active Risks: <strong>${v[2]}</strong>`;
        },
      },
      grid: { top: 14, left: 48, right: 16, bottom: 42 },
      xAxis: { type: 'category', name: 'Impact', nameLocation: 'middle', nameGap: 25, data: labels },
      yAxis: { type: 'category', name: 'Prob.', data: labels },
      visualMap: {
        min: 0,
        max: 3,
        show: false,
        inRange: { color: ['#F8F7F7', '#F4DFB6', '#E08C79', '#4F0606'] },
      },
      series: [
        {
          type: 'heatmap',
          data: cells,
          label: { show: true, fontWeight: 'bold' },
        },
      ],
    };
  });

  readonly categoryAndTrendOptions = computed<EChartsOption>(() => {
    const rd = this.riskData();
    return {
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0, textStyle: { fontSize: 11, color: '#756B6B' } },
      grid: { top: 16, left: 44, right: 20, bottom: 38 },
      xAxis: {
        type: 'category',
        data: rd.byCategory.length > 0 ? rd.byCategory.map((c) => c.category) : ['No Active Risks'],
        axisLabel: { fontSize: 11, color: '#292424' },
      },
      yAxis: { type: 'value', name: 'Exposure' },
      series: [
        {
          name: 'Category Exposure Score',
          type: 'bar',
          barMaxWidth: 34,
          itemStyle: { color: '#4F0606', borderRadius: [4, 4, 0, 0] },
          data: rd.byCategory.map((c) => c.exposure),
        },
        {
          name: 'Risk Count',
          type: 'bar',
          barMaxWidth: 24,
          itemStyle: { color: '#D18B28', borderRadius: [4, 4, 0, 0] },
          data: rd.byCategory.map((c) => c.count),
        },
      ],
    };
  });

  async updateScaleMax(maxScale: number): Promise<void> {
    const p = this.activeProject();
    if (!p) return;
    const med = maxScale === 10 ? 25 : 6;
    const high = maxScale === 10 ? 50 : 12;
    await this.state.updateProject(p.id, (curr) => ({
      ...curr,
      riskScale: {
        ...curr.riskScale,
        maxScale: maxScale === 10 ? 10 : 5,
        mediumThreshold: med,
        highThreshold: high,
      },
    }));
  }

  async updateThresholds(mediumThreshold: number, highThreshold: number): Promise<void> {
    const p = this.activeProject();
    if (!p) return;
    await this.state.updateProject(p.id, (curr) => ({
      ...curr,
      riskScale: {
        ...curr.riskScale,
        mediumThreshold: Math.max(1, mediumThreshold),
        highThreshold: Math.max(mediumThreshold + 1, highThreshold),
      },
    }));
  }

  async addRisk(): Promise<void> {
    const p = this.activeProject();
    if (!p || !this.newRisk.name.trim()) return;
    const todayIso = format(new Date(), 'yyyy-MM-dd');
    const score = this.newRisk.probability * this.newRisk.impact;

    const created: ProjectRisk = {
      id: uuidv4(),
      name: this.newRisk.name.trim(),
      description: this.newRisk.mitigationStrategy.trim(),
      category: this.newRisk.category,
      probability: this.newRisk.probability,
      impact: this.newRisk.impact,
      status: 'identified' as RiskStatus,
      mitigationStrategy: this.newRisk.mitigationStrategy.trim() || 'Monitor and review weekly',
      owner: this.newRisk.owner.trim() || p.owner,
      relatedTaskIds: this.newRisk.relatedTaskId ? [this.newRisk.relatedTaskId] : [],
      relatedMilestoneIds: this.newRisk.relatedMilestoneId ? [this.newRisk.relatedMilestoneId] : [],
      createdAt: new Date().toISOString(),
      history: [{ date: todayIso, score }],
    };

    this.newRisk.name = '';
    this.newRisk.mitigationStrategy = '';
    await this.state.updateProject(p.id, (curr) => ({
      ...curr,
      risks: [...curr.risks, created],
    }));
    this.toast.success('Risk Logged', created.name);
  }

  async patchRisk(existing: ProjectRisk, patch: Partial<ProjectRisk>): Promise<void> {
    const p = this.activeProject();
    if (!p) return;
    const nextProb = patch.probability ?? existing.probability;
    const nextImp = patch.impact ?? existing.impact;
    const todayIso = format(new Date(), 'yyyy-MM-dd');

    await this.state.updateProject(p.id, (curr) => ({
      ...curr,
      risks: curr.risks.map((r) =>
        r.id === existing.id
          ? {
              ...r,
              ...patch,
              history: [...(r.history ?? []), { date: todayIso, score: nextProb * nextImp }],
            }
          : r
      ),
    }));
  }

  async removeRisk(riskId: string): Promise<void> {
    const p = this.activeProject();
    if (!p) return;
    await this.state.updateProject(p.id, (curr) => ({
      ...curr,
      risks: curr.risks.filter((r) => r.id !== riskId),
    }));
  }
}
