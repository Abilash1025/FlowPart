import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { EChartsOption } from 'echarts';
import { v4 as uuidv4 } from 'uuid';
import {
  analyzeProcessRecords,
  CsvColumnMapping,
  CsvParsePreview,
  parseCsvContent,
  validateAndMapCsvRows,
} from '../../core/algorithms/process-mining.algorithm';
import { ProcessDataset } from '../../core/models/project.model';
import { ProjectStateService } from '../../core/services/project-state.service';
import { ToastService } from '../../core/services/toast.service';
import { generateSampleProcessCsv } from '../../core/utilities/project-templates.util';
import { EChartComponent } from '../../shared/components/echart/echart.component';
import { IconComponent } from '../../shared/components/icon/icon.component';

@Component({
  selector: 'app-process-intelligence',
  standalone: true,
  imports: [FormsModule, IconComponent, EChartComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fp-page-header">
      <div>
        <h1 class="fp-page-title">Process Intelligence & Bottleneck Mining</h1>
        <p class="fp-page-desc">
          Import historical CSV execution logs, map arbitrary column schemas, validate timestamps, and compute deterministic duration, queue waiting, rework, and bottleneck statistics.
        </p>
      </div>
      <div class="d-flex flex-wrap align-items-center gap-2">
        @if (datasets().length > 0) {
          <select
            class="fp-select"
            style="width: auto; min-width: 220px"
            [ngModel]="activeDataset()?.id"
            (ngModelChange)="selectedDatasetId.set($event)"
          >
            @for (ds of datasets(); track ds.id) {
              <option [value]="ds.id">{{ ds.name }} ({{ ds.records.length }} events)</option>
            }
          </select>
        }
        <button type="button" class="fp-btn" (click)="downloadSampleCsvFile()">
          <app-icon name="file-spreadsheet" [size]="14" />
          <span>Sample CSV</span>
        </button>
        <button type="button" class="fp-btn fp-btn-soft" (click)="loadBuiltInSample()">
          <app-icon name="play" [size]="14" />
          <span>Load Sample Log</span>
        </button>
        <label class="fp-btn fp-btn-primary m-0" style="cursor: pointer">
          <app-icon name="upload" [size]="15" />
          <span>Import Execution CSV</span>
          <input type="file" accept=".csv,text/csv" hidden (change)="onCsvFileSelected($event)" />
        </label>
      </div>
    </div>

    <!-- Column Mapping & Pre-Validation Panel when CSV uploaded -->
    @if (csvPreview(); as prev) {
      <div class="fp-card mb-4" style="border-color: var(--fp-primary)">
        <div class="fp-card-header" style="background: rgba(79, 6, 6, 0.04)">
          <div>
            <h2 class="fp-section-title">CSV Column Mapping & Pre-Validation ({{ prev.totalRowCount }} Rows Detected)</h2>
            <p class="fp-subtitle">Map your CSV columns to FlowPart process event fields before running statistical mining</p>
          </div>
          <button type="button" class="fp-btn fp-btn-sm" (click)="csvPreview.set(null)">Cancel</button>
        </div>
        <div class="fp-card-body">
          <div class="row g-3 mb-3">
            <div class="col-12 col-md-4">
              <label class="fp-label">Dataset Name</label>
              <input type="text" class="fp-input" [(ngModel)]="datasetName" />
            </div>
            <div class="col-6 col-md-4">
              <label class="fp-label">Case ID Column *</label>
              <select class="fp-select" [(ngModel)]="mapping.caseIdCol">
                <option value="">-- Select --</option>
                @for (h of prev.headers; track h) { <option [value]="h">{{ h }}</option> }
              </select>
            </div>
            <div class="col-6 col-md-4">
              <label class="fp-label">Activity Name Column *</label>
              <select class="fp-select" [(ngModel)]="mapping.activityNameCol">
                <option value="">-- Select --</option>
                @for (h of prev.headers; track h) { <option [value]="h">{{ h }}</option> }
              </select>
            </div>
            <div class="col-6 col-md-3">
              <label class="fp-label">Start Timestamp Column *</label>
              <select class="fp-select" [(ngModel)]="mapping.startTimestampCol">
                <option value="">-- Select --</option>
                @for (h of prev.headers; track h) { <option [value]="h">{{ h }}</option> }
              </select>
            </div>
            <div class="col-6 col-md-3">
              <label class="fp-label">End Timestamp Column *</label>
              <select class="fp-select" [(ngModel)]="mapping.endTimestampCol">
                <option value="">-- Select --</option>
                @for (h of prev.headers; track h) { <option [value]="h">{{ h }}</option> }
              </select>
            </div>
            <div class="col-6 col-md-2">
              <label class="fp-label">Process ID (Opt)</label>
              <select class="fp-select" [(ngModel)]="mapping.processIdCol">
                <option value="">Default</option>
                @for (h of prev.headers; track h) { <option [value]="h">{{ h }}</option> }
              </select>
            </div>
            <div class="col-6 col-md-2">
              <label class="fp-label">Status (Opt)</label>
              <select class="fp-select" [(ngModel)]="mapping.statusCol">
                <option value="">Default</option>
                @for (h of prev.headers; track h) { <option [value]="h">{{ h }}</option> }
              </select>
            </div>
            <div class="col-6 col-md-2">
              <label class="fp-label">Department (Opt)</label>
              <select class="fp-select" [(ngModel)]="mapping.departmentCol">
                <option value="">Default</option>
                @for (h of prev.headers; track h) { <option [value]="h">{{ h }}</option> }
              </select>
            </div>
            <div class="col-6 col-md-3">
              <label class="fp-label">Resource (Opt)</label>
              <select class="fp-select" [(ngModel)]="mapping.resourceCol">
                <option value="">Default</option>
                @for (h of prev.headers; track h) { <option [value]="h">{{ h }}</option> }
              </select>
            </div>
            <div class="col-6 col-md-3">
              <label class="fp-label">Planned Hrs (Opt)</label>
              <select class="fp-select" [(ngModel)]="mapping.plannedDurationHoursCol">
                <option value="">None</option>
                @for (h of prev.headers; track h) { <option [value]="h">{{ h }}</option> }
              </select>
            </div>
          </div>

          @if (validationMessages().length > 0) {
            <div class="p-2 px-3 rounded mb-3" style="background: var(--fp-warning-soft); font-size: 12px; color: #7D4E0D">
              @for (m of validationMessages(); track m) {
                <div>• {{ m }}</div>
              }
            </div>
          }

          <div class="d-flex justify-content-end gap-2">
            <button type="button" class="fp-btn fp-btn-primary" (click)="validateAndConfirmImport()">
              <app-icon name="check-circle-2" [size]="15" />
              <span>Validate & Analyse CSV Dataset</span>
            </button>
          </div>
        </div>
      </div>
    }

    @if (!activeDataset()) {
      <div class="fp-card fp-empty-state">
        <div class="fp-empty-icon"><app-icon name="activity" [size]="22" /></div>
        <h3 class="fp-section-title">No Process Execution Log Loaded</h3>
        <p class="fp-subtitle" style="max-width: 520px">
          Upload a CSV containing Case ID, Activity Name, Start Timestamp, and End Timestamp — or click "Load Sample Log" to inspect multi-case bottleneck and rework analytics immediately.
        </p>
        <div class="d-flex gap-2 mt-2">
          <button type="button" class="fp-btn fp-btn-primary" (click)="loadBuiltInSample()">
            Load Sample Execution Log
          </button>
          <button type="button" class="fp-btn" (click)="downloadSampleCsvFile()">
            Download Sample CSV Template
          </button>
        </div>
      </div>
    } @else {
      @if (activeDataset(); as ds) {
        <!-- Statistical Summary KPIs -->
        <div class="row g-3 mb-3">
          <div class="col-6 col-md-4 col-xl-2">
            <div class="fp-kpi-card">
              <div>
                <div class="fp-kpi-label">Cases Analysed</div>
                <div class="fp-kpi-value">{{ analytics().totalCases }}</div>
                <div class="fp-kpi-meta">{{ analytics().totalEvents }} events</div>
              </div>
            </div>
          </div>
          <div class="col-6 col-md-4 col-xl-2">
            <div class="fp-kpi-card">
              <div>
                <div class="fp-kpi-label">Avg Case Cycle</div>
                <div class="fp-kpi-value">{{ analytics().avgCaseCompletionHours }}h</div>
                <div class="fp-kpi-meta">{{ analytics().minCaseCompletionHours }}h – {{ analytics().maxCaseCompletionHours }}h</div>
              </div>
            </div>
          </div>
          <div class="col-6 col-md-4 col-xl-2">
            <div class="fp-kpi-card">
              <div>
                <div class="fp-kpi-label">Avg Waiting Time</div>
                <div class="fp-kpi-value" style="color: var(--fp-warning)">{{ analytics().avgWaitingTimeHours }}h</div>
                <div class="fp-kpi-meta">Handover queue idle</div>
              </div>
            </div>
          </div>
          <div class="col-6 col-md-4 col-xl-2">
            <div class="fp-kpi-card">
              <div>
                <div class="fp-kpi-label">Repeated / Rework</div>
                <div class="fp-kpi-value" style="color: var(--fp-info)">{{ analytics().repeatedActivityEvents }}</div>
                <div class="fp-kpi-meta">Loop occurrences</div>
              </div>
            </div>
          </div>
          <div class="col-6 col-md-4 col-xl-2">
            <div class="fp-kpi-card">
              <div>
                <div class="fp-kpi-label">Failed Events</div>
                <div class="fp-kpi-value" style="color: var(--fp-danger)">{{ analytics().failedActivityEvents }}</div>
                <div class="fp-kpi-meta">Exceptions logged</div>
              </div>
            </div>
          </div>
          <div class="col-6 col-md-4 col-xl-2">
            <div class="fp-kpi-card">
              <div>
                <div class="fp-kpi-label">#1 Bottleneck</div>
                <div class="fp-kpi-value text-truncate" style="font-size: 14.5px; max-width: 120px; color: var(--fp-primary)">
                  {{ topBottleneck()?.activityName || '—' }}
                </div>
                <div class="fp-kpi-meta">Index {{ topBottleneck()?.bottleneckIndex || 0 }}/100</div>
              </div>
            </div>
          </div>
        </div>

        <!-- ECharts Row: Activity Duration + Planned vs Actual + Department Stage Performance -->
        <div class="row g-3 mb-3">
          <div class="col-12 col-lg-6">
            <div class="fp-card h-100">
              <div class="fp-card-header">
                <div>
                  <h2 class="fp-section-title">Activity Duration & Queue Waiting Comparison (Hours)</h2>
                  <p class="fp-subtitle">Mean execution duration vs mean waiting time before activity</p>
                </div>
              </div>
              <div class="fp-card-body">
                <app-echart [options]="durationChartOptions()" height="250px" />
              </div>
            </div>
          </div>

          <div class="col-12 col-lg-6">
            <div class="fp-card h-100">
              <div class="fp-card-header">
                <div>
                  <h2 class="fp-section-title">Planned vs Actual Duration & Department Performance</h2>
                  <p class="fp-subtitle">Actual hours compared against SLA / planned duration targets</p>
                </div>
              </div>
              <div class="fp-card-body">
                <app-echart [options]="plannedVsActualOptions()" height="250px" />
              </div>
            </div>
          </div>
        </div>

        <!-- Bottleneck Ranking Table + Process Sequence Flow Visualisation -->
        <div class="row g-3">
          <div class="col-12 col-xl-7">
            <div class="fp-card">
              <div class="fp-card-header">
                <div>
                  <h2 class="fp-section-title">Deterministic Bottleneck Ranking & Activity Statistics</h2>
                  <p class="fp-subtitle">Composite index weighting execution time, queue wait, frequency, and rework</p>
                </div>
                <button type="button" class="fp-btn fp-btn-sm fp-btn-danger" (click)="state.deleteProcessDataset(ds.id)">
                  Delete Dataset
                </button>
              </div>
              <div class="fp-table-wrap">
                <table class="fp-table">
                  <thead>
                    <tr>
                      <th>Rank</th>
                      <th>Activity</th>
                      <th>Count</th>
                      <th>Min / Avg / Max (h)</th>
                      <th>Avg Wait</th>
                      <th>Rework / Fail</th>
                      <th>Bottleneck Index</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (act of analytics().bottleneckRanking; track act.activityName; let idx = $index) {
                      <tr>
                        <td><strong>#{{ idx + 1 }}</strong></td>
                        <td class="fw-semibold">{{ act.activityName }}</td>
                        <td>{{ act.occurrences }}</td>
                        <td>{{ act.minDurationHours }}h / <strong>{{ act.avgDurationHours }}h</strong> / {{ act.maxDurationHours }}h</td>
                        <td>{{ act.avgWaitingBeforeHours }}h</td>
                        <td>{{ act.reworkCount }} / {{ act.failedCount }}</td>
                        <td>
                          <div class="d-flex align-items-center gap-2">
                            <div class="fp-progress" style="width: 72px">
                              <div
                                class="fp-progress-bar"
                                [class.danger]="act.bottleneckIndex >= 70"
                                [class.warning]="act.bottleneckIndex >= 45 && act.bottleneckIndex < 70"
                                [style.width.%]="act.bottleneckIndex"
                              ></div>
                            </div>
                            <span class="fw-semibold" style="font-size: 12px">{{ act.bottleneckIndex }}</span>
                          </div>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div class="col-12 col-xl-5">
            <div class="fp-card h-100">
              <div class="fp-card-header">
                <div>
                  <h2 class="fp-section-title">Discovered Activity Sequence Frequencies</h2>
                  <p class="fp-subtitle">Observed step-to-step transitions and handover delays</p>
                </div>
              </div>
              <div class="fp-card-body d-flex flex-column gap-2">
                @for (seq of analytics().sequenceStats.slice(0, 8); track $index) {
                  <div class="p-2 px-3 rounded d-flex align-items-center justify-content-between gap-2" style="background: var(--fp-bg-secondary); border: 1px solid var(--fp-border)">
                    <div class="d-flex align-items-center gap-2 text-truncate" style="font-size: 12.5px">
                      <span class="fw-semibold">{{ seq.fromActivity }}</span>
                      <span style="color: var(--fp-primary)">→</span>
                      <span class="fw-semibold">{{ seq.toActivity }}</span>
                    </div>
                    <div class="d-flex align-items-center gap-2 flex-shrink-0">
                      <span class="fp-badge fp-badge-primary">{{ seq.frequency }}×</span>
                      <span style="font-size: 11px; color: var(--fp-text-secondary)">Wait {{ seq.avgHandoverWaitHours }}h</span>
                    </div>
                  </div>
                }

                <div class="pt-3 mt-2" style="border-top: 1px solid var(--fp-border)">
                  <div class="fw-semibold mb-2" style="font-size: 12.5px">Stage / Department Performance</div>
                  <div class="d-flex flex-wrap gap-2">
                    @for (dept of analytics().departmentStats; track dept.department) {
                      <div class="p-2 rounded flex-grow-1" style="background: var(--fp-bg-secondary); font-size: 11.5px">
                        <div class="fw-semibold">{{ dept.department }}</div>
                        <div style="color: var(--fp-text-secondary)">
                          Avg {{ dept.avgDurationHours }}h • Fail {{ dept.failureRatePercent }}%
                        </div>
                      </div>
                    }
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      }
    }
  `,
})
export class ProcessIntelligenceComponent {
  readonly state = inject(ProjectStateService);
  private readonly toast = inject(ToastService);

  readonly datasets = this.state.processDatasets;
  readonly selectedDatasetId = signal<string | null>(null);
  readonly csvPreview = signal<CsvParsePreview | null>(null);
  readonly validationMessages = signal<string[]>([]);

  datasetName = 'Imported Execution Log';
  mapping: CsvColumnMapping = {
    processIdCol: '',
    caseIdCol: '',
    activityNameCol: '',
    startTimestampCol: '',
    endTimestampCol: '',
  };

  readonly activeDataset = computed<ProcessDataset | null>(() => {
    const list = this.datasets();
    if (list.length === 0) return null;
    const id = this.selectedDatasetId();
    return list.find((d) => d.id === id) ?? list[0];
  });

  readonly analytics = computed(() =>
    analyzeProcessRecords(this.activeDataset()?.records ?? [])
  );

  readonly topBottleneck = computed(
    () => (this.analytics().bottleneckRanking[0] as typeof this.analytics extends () => { bottleneckRanking: (infer T)[] } ? T | undefined : never)
  );

  readonly durationChartOptions = computed<EChartsOption>(() => {
    const stats = this.analytics().activityStats;
    return {
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0, textStyle: { fontSize: 11, color: '#756B6B' } },
      grid: { top: 16, left: 44, right: 16, bottom: 42 },
      xAxis: {
        type: 'category',
        data: stats.map((s) => s.activityName.slice(0, 14)),
        axisLabel: { fontSize: 10.5, color: '#292424' },
      },
      yAxis: { type: 'value', name: 'Hours' },
      series: [
        {
          name: 'Avg Execution (h)',
          type: 'bar',
          itemStyle: { color: '#4F0606', borderRadius: [4, 4, 0, 0] },
          data: stats.map((s) => s.avgDurationHours),
        },
        {
          name: 'Avg Waiting Before (h)',
          type: 'bar',
          itemStyle: { color: '#D18B28', borderRadius: [4, 4, 0, 0] },
          data: stats.map((s) => s.avgWaitingBeforeHours),
        },
      ],
    };
  });

  readonly plannedVsActualOptions = computed<EChartsOption>(() => {
    const stats = this.analytics().activityStats;
    return {
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0, textStyle: { fontSize: 11, color: '#756B6B' } },
      grid: { top: 16, left: 44, right: 16, bottom: 42 },
      xAxis: {
        type: 'category',
        data: stats.map((s) => s.activityName.slice(0, 14)),
        axisLabel: { fontSize: 10.5, color: '#292424' },
      },
      yAxis: { type: 'value', name: 'Hours' },
      series: [
        {
          name: 'Planned Target (h)',
          type: 'bar',
          itemStyle: { color: '#4776A8', borderRadius: [4, 4, 0, 0] },
          data: stats.map((s) => s.plannedAvgHours ?? 0),
        },
        {
          name: 'Actual Mean (h)',
          type: 'bar',
          itemStyle: { color: '#C74747', borderRadius: [4, 4, 0, 0] },
          data: stats.map((s) => s.avgDurationHours),
        },
      ],
    };
  });

  async onCsvFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const preview = parseCsvContent(text);
      if (preview.headers.length === 0) {
        this.toast.error('Empty CSV', 'No header columns found in CSV file.');
        return;
      }
      this.datasetName = file.name.replace(/\.csv$/i, '');
      this.mapping = { ...preview.suggestedMapping };
      this.validationMessages.set([]);
      this.csvPreview.set(preview);
    } finally {
      input.value = '';
    }
  }

  async validateAndConfirmImport(): Promise<void> {
    const prev = this.csvPreview();
    if (!prev) return;
    const out = validateAndMapCsvRows(prev.rows, this.mapping);
    if (out.errors.length > 0) {
      this.validationMessages.set([...out.errors, ...out.warnings.slice(0, 5)]);
      return;
    }

    const ds: ProcessDataset = {
      id: uuidv4(),
      projectId: this.state.activeProject()?.id,
      name: this.datasetName.trim() || 'Execution Log',
      importedAt: new Date().toISOString(),
      records: out.validRecords,
    };
    await this.state.saveProcessDataset(ds);
    this.selectedDatasetId.set(ds.id);
    this.csvPreview.set(null);
    this.toast.success(
      'Process Log Imported',
      `${out.validRecords.length} valid events analysed${
        out.warnings.length ? ` (${out.warnings.length} row warnings skipped)` : ''
      }.`
    );
  }

  async loadBuiltInSample(): Promise<void> {
    const csv = generateSampleProcessCsv();
    const preview = parseCsvContent(csv);
    const out = validateAndMapCsvRows(preview.rows, preview.suggestedMapping);
    const ds: ProcessDataset = {
      id: uuidv4(),
      projectId: this.state.activeProject()?.id,
      name: 'Release Pipeline Execution Log (28 Events)',
      importedAt: new Date().toISOString(),
      records: out.validRecords,
    };
    await this.state.saveProcessDataset(ds);
    this.selectedDatasetId.set(ds.id);
    this.toast.success('Sample Execution Log Loaded', 'Analysed 4 cases across 6 departments.');
  }

  downloadSampleCsvFile(): void {
    const csv = generateSampleProcessCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'flowpart-sample-process-log.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
}
