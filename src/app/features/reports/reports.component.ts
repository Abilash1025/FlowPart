import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  ViewChild,
} from '@angular/core';
import { calculateCriticalPath } from '../../core/algorithms/graph-cpm.algorithm';
import { calculateResourceUtilisation } from '../../core/algorithms/resource.algorithm';
import { evaluateProjectRisks } from '../../core/algorithms/risk.algorithm';
import { simulateScenario } from '../../core/algorithms/scenario.algorithm';
import { ExportService } from '../../core/services/export.service';
import { ProjectStateService } from '../../core/services/project-state.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon/icon.component';

@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fp-page-header">
      <div>
        <h1 class="fp-page-title">Reports and Backups</h1>
        <p class="fp-page-desc">Download a polished PDF report, spreadsheets and diagram images, or restore a project from a file.</p>
      </div>
      <div class="d-flex flex-wrap gap-2">
        <label class="fp-btn m-0" style="cursor: pointer">
          <app-icon name="upload" [size]="14" />
          <span>Import / Restore JSON</span>
          <input type="file" accept=".json,application/json" hidden (change)="onImportJson($event)" />
        </label>
        <button type="button" class="fp-btn fp-btn-soft" (click)="exportFullBackup()">
          <app-icon name="archive" [size]="14" />
          <span>Download Full Browser Backup</span>
        </button>
        @if (activeProject(); as proj) {
          <button type="button" class="fp-btn fp-btn-primary" (click)="exportService.exportProjectReportPdf(proj)">
            <app-icon name="file-text" [size]="15" />
            <span>Export Complete PDF Report</span>
          </button>
        }
      </div>
    </div>

    @if (!activeProject()) {
      <div class="fp-card fp-empty-state">
        <div class="fp-empty-icon"><app-icon name="file-bar-chart-2" [size]="22" /></div>
        <h2 class="fp-section-title">No Active Project</h2>
        <p class="fp-subtitle">Create a project or import a <code>.flowpart.json</code> backup file above.</p>
      </div>
    } @else {
      @if (activeProject(); as proj) {
        <!-- Export Artefact Cards Grid -->
        <div class="row g-3 mb-4">
          <div class="col-12 col-md-6 col-xl-3">
            <div class="fp-card p-3 h-100 d-flex flex-column justify-content-between">
              <div>
                <div class="fp-kpi-icon mb-2"><app-icon name="file-text" [size]="18" /></div>
                <h3 style="font-size: 14px; font-weight: 600">Executive Dossier (PDF)</h3>
                <p style="font-size: 12px; color: var(--fp-text-secondary)">
                  Complete multi-section PDF with project summary, CPM critical path, milestones, resource loads, and risk register.
                </p>
              </div>
              <button type="button" class="fp-btn fp-btn-primary w-100" (click)="exportService.exportProjectReportPdf(proj)">
                Download PDF Report
              </button>
            </div>
          </div>

          <div class="col-12 col-md-6 col-xl-3">
            <div class="fp-card p-3 h-100 d-flex flex-column justify-content-between">
              <div>
                <div class="fp-kpi-icon mb-2"><app-icon name="table" [size]="18" /></div>
                <h3 style="font-size: 14px; font-weight: 600">Schedule & Risk CSVs</h3>
                <p style="font-size: 12px; color: var(--fp-text-secondary)">
                  Spreadsheet-ready exports for WBS schedules, critical float, resource utilisation, and risk matrices.
                </p>
              </div>
              <div class="d-flex flex-wrap gap-1">
                <button type="button" class="fp-btn fp-btn-sm flex-grow-1" (click)="exportService.exportTasksCsv(proj)">Tasks CSV</button>
                <button type="button" class="fp-btn fp-btn-sm flex-grow-1" (click)="exportService.exportRisksCsv(proj)">Risks CSV</button>
                <button type="button" class="fp-btn fp-btn-sm flex-grow-1" (click)="exportService.exportResourcesCsv(proj)">Resources CSV</button>
              </div>
            </div>
          </div>

          <div class="col-12 col-md-6 col-xl-3">
            <div class="fp-card p-3 h-100 d-flex flex-column justify-content-between">
              <div>
                <div class="fp-kpi-icon mb-2"><app-icon name="image" [size]="18" /></div>
                <h3 style="font-size: 14px; font-weight: 600">Summary Diagram (SVG / PNG)</h3>
                <p style="font-size: 12px; color: var(--fp-text-secondary)">
                  Export high-resolution vector SVG or 2× raster PNG of the project architecture & milestone roadmap below.
                </p>
              </div>
              <div class="d-flex gap-2">
                <button type="button" class="fp-btn fp-btn-sm flex-grow-1" (click)="exportRoadmapSvg()">Export SVG</button>
                <button type="button" class="fp-btn fp-btn-sm flex-grow-1" (click)="exportRoadmapPng()">Export PNG</button>
              </div>
            </div>
          </div>

          <div class="col-12 col-md-6 col-xl-3">
            <div class="fp-card p-3 h-100 d-flex flex-column justify-content-between">
              <div>
                <div class="fp-kpi-icon mb-2"><app-icon name="file-json" [size]="18" /></div>
                <h3 style="font-size: 14px; font-weight: 600">Portable JSON & Scenarios</h3>
                <p style="font-size: 12px; color: var(--fp-text-secondary)">
                  Full lossless JSON serialization of "{{ proj.name }}" plus Scenario Lab comparison matrix.
                </p>
              </div>
              <div class="d-flex gap-2">
                <button type="button" class="fp-btn fp-btn-sm flex-grow-1" (click)="exportService.exportProjectJson(proj)">
                  Project JSON
                </button>
                <button
                  type="button"
                  class="fp-btn fp-btn-sm flex-grow-1"
                  [disabled]="scenarioOutputs().length === 0"
                  (click)="exportService.exportScenarioComparisonCsv(proj, scenarioOutputs())"
                >
                  Scenarios CSV
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Live Executive Report Preview & Exportable Roadmap SVG -->
        <div class="fp-card">
          <div class="fp-card-header">
            <div>
              <h2 class="fp-section-title">Live Executive Intelligence Summary: {{ proj.name }}</h2>
              <p class="fp-subtitle">Owner: {{ proj.owner }} • Category: {{ proj.category }} • Status: {{ proj.status.toUpperCase() }}</p>
            </div>
          </div>
          <div class="fp-card-body">
            <div class="row g-3 mb-4">
              <div class="col-6 col-md-3">
                <div class="p-3 rounded" style="border: 1px solid var(--fp-border)">
                  <div style="font-size: 11.5px; color: var(--fp-text-secondary)">CPM Completion</div>
                  <div class="fw-bold" style="font-size: 17px">{{ reportMetrics().cpm.estimatedCompletionDate }}</div>
                  <div style="font-size: 11.5px; color: var(--fp-primary)">{{ reportMetrics().cpm.criticalNodeIds.length }} critical tasks</div>
                </div>
              </div>
              <div class="col-6 col-md-3">
                <div class="p-3 rounded" style="border: 1px solid var(--fp-border)">
                  <div style="font-size: 11.5px; color: var(--fp-text-secondary)">WBS Completion</div>
                  <div class="fw-bold" style="font-size: 17px">{{ reportMetrics().avgCompletion }}%</div>
                  <div style="font-size: 11.5px; color: var(--fp-text-secondary)">{{ proj.tasks.length }} tasks • {{ proj.milestones.length }} milestones</div>
                </div>
              </div>
              <div class="col-6 col-md-3">
                <div class="p-3 rounded" style="border: 1px solid var(--fp-border)">
                  <div style="font-size: 11.5px; color: var(--fp-text-secondary)">Resource Utilisation</div>
                  <div class="fw-bold" style="font-size: 17px">{{ reportMetrics().resources.averageUtilisationPercent }}%</div>
                  <div style="font-size: 11.5px; color: var(--fp-warning)">{{ reportMetrics().resources.overallocatedCount }} overallocated</div>
                </div>
              </div>
              <div class="col-6 col-md-3">
                <div class="p-3 rounded" style="border: 1px solid var(--fp-border)">
                  <div style="font-size: 11.5px; color: var(--fp-text-secondary)">Risk Exposure</div>
                  <div class="fw-bold" style="font-size: 17px">{{ reportMetrics().risks.totalRiskExposure }} pts</div>
                  <div style="font-size: 11.5px; color: var(--fp-danger)">{{ reportMetrics().risks.highPriorityRisks.length }} high-priority</div>
                </div>
              </div>
            </div>

            <!-- Exportable Executive Phase & Milestone Roadmap SVG -->
            <div class="fw-semibold mb-2" style="font-size: 13px">Phase & Milestone Executive Roadmap (SVG/PNG Export Target)</div>
            <div style="overflow-x: auto; border: 1px solid var(--fp-border); border-radius: 10px; background: #FFFFFF; padding: 10px">
              <svg #roadmapSvg width="920" height="165" class="d-block">
                <rect width="920" height="165" fill="#FFFFFF" />
                <text x="20" y="26" font-size="14" font-weight="700" fill="#4F0606">
                  {{ proj.name }} — Phase & Milestone Roadmap
                </text>
                <text x="20" y="43" font-size="11" fill="#756B6B">
                  Baseline Start: {{ proj.startDate }}  |  Target End: {{ proj.targetCompletionDate }}  |  CPM Est.: {{ reportMetrics().cpm.estimatedCompletionDate }}
                </text>

                <line x1="28" y1="98" x2="892" y2="98" stroke="#E9E2E2" stroke-width="3" />

                @for (ph of proj.phases; track ph.id; let idx = $index) {
                  <g [attr.transform]="'translate(' + (28 + idx * (840 / (proj.phases.length || 1))) + ', 64)'">
                    <rect
                      x="0"
                      y="0"
                      [attr.width]="(820 / (proj.phases.length || 1)) - 12"
                      height="64"
                      rx="8"
                      fill="#FFFFFF"
                      [attr.stroke]="ph.color || '#4F0606'"
                      stroke-width="1.5"
                    />
                    <text x="12" y="24" font-size="11.5" font-weight="700" fill="#292424">
                      {{ ph.name.slice(0, 26) }}
                    </text>
                    <text x="12" y="42" font-size="10" fill="#756B6B">
                      {{ ph.startDate }} → {{ ph.endDate }}
                    </text>
                    <text x="12" y="56" font-size="10" font-weight="600" [attr.fill]="ph.color || '#4F0606'">
                      {{ ph.completionPercentage }}% Complete
                    </text>
                  </g>
                }
              </svg>
            </div>
          </div>
        </div>
      }
    }
  `,
})
export class ReportsComponent {
  readonly state = inject(ProjectStateService);
  readonly exportService = inject(ExportService);
  private readonly toast = inject(ToastService);

  @ViewChild('roadmapSvg') roadmapSvgRef?: ElementRef<SVGSVGElement>;

  readonly activeProject = this.state.activeProject;

  readonly scenarioOutputs = computed(() => {
    const p = this.activeProject();
    if (!p) return [];
    return this.state.activeProjectScenarios().map((sc) => simulateScenario(p, sc));
  });

  readonly reportMetrics = computed(() => {
    const p = this.activeProject()!;
    const avgCompletion =
      p.tasks.length > 0
        ? Math.round(
            p.tasks.reduce((s, t) => s + t.completionPercentage, 0) / p.tasks.length
          )
        : 0;
    return {
      cpm: calculateCriticalPath(p),
      resources: calculateResourceUtilisation(p),
      risks: evaluateProjectRisks(p),
      avgCompletion,
    };
  });

  exportFullBackup(): void {
    this.exportService.exportFullBackupJson(this.state.buildFullBackupBundle());
  }

  exportRoadmapSvg(): void {
    const svg = this.roadmapSvgRef?.nativeElement;
    const p = this.activeProject();
    if (svg && p) {
      this.exportService.exportSvgElement(svg, `${p.name}-roadmap`, {
        title: p.name,
        subtitle: 'Phase and milestone roadmap',
      });
    }
  }

  exportRoadmapPng(): void {
    const svg = this.roadmapSvgRef?.nativeElement;
    const p = this.activeProject();
    if (svg && p) {
      this.exportService.exportSvgAsPng(svg, `${p.name}-roadmap`, {
        title: p.name,
        subtitle: 'Phase and milestone roadmap',
      });
    }
  }

  async onImportJson(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = await this.state.importJsonPayload(text);
      this.toast.success('JSON Restored', `Imported ${res.importedProjects} project(s).`);
    } catch (err) {
      this.toast.error(
        'Restore Failed',
        err instanceof Error ? err.message : 'Invalid FlowPart JSON file.'
      );
    } finally {
      input.value = '';
    }
  }
}
