import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { differenceInCalendarDays, format, isBefore, isValid, parseISO, startOfDay } from 'date-fns';
import type { EChartsOption } from 'echarts';
import { Project } from '../../core/models/project.model';
import { ProjectStateService } from '../../core/services/project-state.service';
import { ToastService } from '../../core/services/toast.service';
import { PROJECT_TEMPLATES } from '../../core/utilities/project-templates.util';
import { EChartComponent } from '../../shared/components/echart/echart.component';
import { IconComponent } from '../../shared/components/icon/icon.component';

interface EnrichedProjectRow {
  project: Project;
  taskCount: number;
  completedTaskCount: number;
  overdueTaskCount: number;
  completionPercent: number;
  milestoneCount: number;
  riskCount: number;
  effectiveDelayed: boolean;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [RouterLink, IconComponent, EChartComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!state.initialized()) {
      <div class="fp-card p-5 text-center">
        <span style="color: var(--fp-text-secondary)">Loading local project intelligence database...</span>
      </div>
    } @else if (state.projects().length === 0) {
      <!-- First-Time Welcome & Onboarding Screen -->
      <div class="fp-welcome-hero fp-card mb-4">
        <div class="row g-4 align-items-center">
          <div class="col-12 col-lg-7">
            <div class="d-inline-flex align-items-center gap-2 fp-badge fp-badge-primary mb-3">
              <app-icon name="sparkles" [size]="13" />
              <span>Local-First Project Intelligence Platform</span>
            </div>
            <h1 style="font-size: 26px; font-weight: 700; margin-bottom: 10px">
              Welcome to FlowPart
            </h1>
            <p style="font-size: 14px; color: var(--fp-text-secondary); max-width: 600px; margin-bottom: 18px">
              Build a structured project model once and explore it across interconnected views: SVG Visual Workspace, Lifecycle Gates, Gantt Timeline, Critical Path Analysis, Scenario Lab, Resource Heatmaps, Risk Matrices, and Process Intelligence.
            </p>
            <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
              <button type="button" class="fp-btn fp-btn-primary" (click)="state.openCreateProjectModal()">
                <app-icon name="plus" [size]="16" />
                <span>Create First Project</span>
              </button>
              <label class="fp-btn m-0" style="cursor: pointer">
                <app-icon name="upload" [size]="15" />
                <span>Import Project / Backup JSON</span>
                <input type="file" accept=".json,application/json" hidden (change)="onImportFile($event)" />
              </label>
            </div>
            <div class="d-flex flex-wrap gap-3 pt-1" style="font-size: 12px; color: var(--fp-text-secondary)">
              <span class="d-inline-flex align-items-center gap-1">
                <app-icon name="check" [size]="14" style="color: var(--fp-success)" />
                No account or login required
              </span>
              <span class="d-inline-flex align-items-center gap-1">
                <app-icon name="check" [size]="14" style="color: var(--fp-success)" />
                100% browser IndexedDB storage
              </span>
              <span class="d-inline-flex align-items-center gap-1">
                <app-icon name="check" [size]="14" style="color: var(--fp-success)" />
                Deterministic CPM & statistical engines
              </span>
            </div>
          </div>

          <div class="col-12 col-lg-5">
            <div class="fp-guide-panel">
              <div class="fw-semibold mb-2" style="font-size: 13px; color: var(--fp-primary)">
                Quick-Start Blueprints (1-Click Launch)
              </div>
              <div class="d-flex flex-column gap-2">
                @for (tpl of quickTemplates; track tpl.id) {
                  <button
                    type="button"
                    class="fp-quick-tpl-btn"
                    (click)="quickStartTemplate(tpl.id)"
                  >
                    <div class="fp-tpl-badge-icon">
                      <app-icon [name]="tpl.icon" [size]="16" />
                    </div>
                    <div class="flex-grow-1 text-start">
                      <div class="fw-semibold" style="font-size: 13px">{{ tpl.name }}</div>
                      <div style="font-size: 11.5px; color: var(--fp-text-secondary)">
                        {{ tpl.highlights.join(' • ') }}
                      </div>
                    </div>
                    <app-icon name="arrow-right" [size]="15" style="color: var(--fp-primary)" />
                  </button>
                }
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Contextual Architecture Capabilities Overview -->
      <div class="row g-3">
        @for (cap of capabilityCards; track cap.title) {
          <div class="col-12 col-md-6 col-xl-3">
            <div class="fp-card p-3 h-100">
              <div class="fp-kpi-icon mb-2">
                <app-icon [name]="cap.icon" [size]="18" />
              </div>
              <h3 style="font-size: 14px; font-weight: 600; margin-bottom: 4px">{{ cap.title }}</h3>
              <p class="m-0" style="font-size: 12.5px; color: var(--fp-text-secondary)">{{ cap.desc }}</p>
            </div>
          </div>
        }
      </div>
    } @else {
      <!-- Active Portfolio Dashboard -->
      <div class="fp-page-header">
        <div>
          <h1 class="fp-page-title">Portfolio Intelligence Dashboard</h1>
          <p class="fp-page-desc">
            Real-time roll-up across {{ kpis().totalProjects }} locally stored project model(s) in IndexedDB.
          </p>
        </div>
        <div class="d-flex flex-wrap align-items-center gap-2">
          <label class="fp-btn m-0" style="cursor: pointer">
            <app-icon name="upload" [size]="14" />
            <span>Import JSON</span>
            <input type="file" accept=".json,application/json" hidden (change)="onImportFile($event)" />
          </label>
          <button type="button" class="fp-btn fp-btn-primary" (click)="state.openCreateProjectModal()">
            <app-icon name="plus" [size]="15" />
            <span>Create Project</span>
          </button>
        </div>
      </div>

      <!-- 6 Summary KPI Cards -->
      <div class="row g-3 mb-4">
        <div class="col-6 col-md-4 col-xl-2">
          <div class="fp-kpi-card">
            <div>
              <div class="fp-kpi-label">Total Projects</div>
              <div class="fp-kpi-value">{{ kpis().totalProjects }}</div>
              <div class="fp-kpi-meta">Non-archived models</div>
            </div>
            <div class="fp-kpi-icon">
              <app-icon name="folder-kanban" [size]="18" />
            </div>
          </div>
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <div class="fp-kpi-card">
            <div>
              <div class="fp-kpi-label">Active Projects</div>
              <div class="fp-kpi-value" style="color: var(--fp-info)">{{ kpis().activeProjects }}</div>
              <div class="fp-kpi-meta">In execution</div>
            </div>
            <div class="fp-kpi-icon" style="background: var(--fp-info-soft); color: var(--fp-info)">
              <app-icon name="play-circle" [size]="18" />
            </div>
          </div>
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <div class="fp-kpi-card">
            <div>
              <div class="fp-kpi-label">Completed</div>
              <div class="fp-kpi-value" style="color: var(--fp-success)">{{ kpis().completedProjects }}</div>
              <div class="fp-kpi-meta">Delivered</div>
            </div>
            <div class="fp-kpi-icon" style="background: var(--fp-success-soft); color: var(--fp-success)">
              <app-icon name="check-circle-2" [size]="18" />
            </div>
          </div>
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <div class="fp-kpi-card">
            <div>
              <div class="fp-kpi-label">Delayed Projects</div>
              <div class="fp-kpi-value" style="color: var(--fp-warning)">{{ kpis().delayedProjects }}</div>
              <div class="fp-kpi-meta">Schedule attention</div>
            </div>
            <div class="fp-kpi-icon" style="background: var(--fp-warning-soft); color: var(--fp-warning)">
              <app-icon name="clock" [size]="18" />
            </div>
          </div>
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <div class="fp-kpi-card">
            <div>
              <div class="fp-kpi-label">Total Tasks</div>
              <div class="fp-kpi-value">{{ kpis().totalTasks }}</div>
              <div class="fp-kpi-meta">{{ kpis().completedTasks }} completed</div>
            </div>
            <div class="fp-kpi-icon">
              <app-icon name="list-checks" [size]="18" />
            </div>
          </div>
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <div class="fp-kpi-card">
            <div>
              <div class="fp-kpi-label">Overdue Tasks</div>
              <div class="fp-kpi-value" [style.color]="kpis().overdueTasks > 0 ? 'var(--fp-danger)' : 'var(--fp-text-primary)'">
                {{ kpis().overdueTasks }}
              </div>
              <div class="fp-kpi-meta">Past due & open</div>
            </div>
            <div class="fp-kpi-icon" style="background: var(--fp-danger-soft); color: var(--fp-danger)">
              <app-icon name="alert-triangle" [size]="18" />
            </div>
          </div>
        </div>
      </div>

      <!-- Visual Analytics Row 1 -->
      <div class="row g-3 mb-3">
        <div class="col-12 col-lg-4">
          <div class="fp-card h-100">
            <div class="fp-card-header">
              <div>
                <h2 class="fp-section-title">Project Status Distribution</h2>
                <p class="fp-subtitle">Current portfolio state breakdown</p>
              </div>
            </div>
            <div class="fp-card-body">
              <app-echart [options]="statusChartOptions()" height="240px" />
            </div>
          </div>
        </div>

        <div class="col-12 col-lg-8">
          <div class="fp-card h-100">
            <div class="fp-card-header">
              <div>
                <h2 class="fp-section-title">Task Completion Trends by Due Window</h2>
                <p class="fp-subtitle">Completed vs remaining tasks across scheduled timeline buckets</p>
              </div>
            </div>
            <div class="fp-card-body">
              <app-echart [options]="completionTrendOptions()" height="240px" />
            </div>
          </div>
        </div>
      </div>

      <!-- Visual Analytics Row 2 -->
      <div class="row g-3 mb-4">
        <div class="col-12 col-lg-4">
          <div class="fp-card h-100">
            <div class="fp-card-header">
              <div>
                <h2 class="fp-section-title">Overdue & At-Risk Task Distribution</h2>
                <p class="fp-subtitle">Grouped by task priority level</p>
              </div>
            </div>
            <div class="fp-card-body">
              <app-echart [options]="overdueChartOptions()" height="230px" />
            </div>
          </div>
        </div>

        <div class="col-12 col-lg-4">
          <div class="fp-card h-100">
            <div class="fp-card-header">
              <div>
                <h2 class="fp-section-title">Project Timeline Overview</h2>
                <p class="fp-subtitle">Duration & completion comparison</p>
              </div>
            </div>
            <div class="fp-card-body">
              <app-echart [options]="projectTimelineChartOptions()" height="230px" />
            </div>
          </div>
        </div>

        <div class="col-12 col-lg-4">
          <div class="fp-card h-100">
            <div class="fp-card-header">
              <div>
                <h2 class="fp-section-title">Upcoming Milestones</h2>
                <p class="fp-subtitle">Next target checkpoints across portfolio</p>
              </div>
              <a routerLink="/timeline-planner" class="fp-btn fp-btn-sm">Timeline</a>
            </div>
            <div class="fp-card-body">
              @if (upcomingMilestones().length === 0) {
                <div class="fp-empty-state py-4">
                  <span style="font-size: 12.5px; color: var(--fp-text-secondary)">All milestones completed or none scheduled.</span>
                </div>
              } @else {
                <div class="d-flex flex-column gap-2">
                  @for (ms of upcomingMilestones(); track ms.id) {
                    <div class="fp-ms-item" (click)="openProjectView(ms.projectId, '/timeline-planner')">
                      <div>
                        <div class="fw-semibold" style="font-size: 13px">{{ ms.name }}</div>
                        <div style="font-size: 11.5px; color: var(--fp-text-secondary)">{{ ms.projectName }}</div>
                      </div>
                      <div class="text-end">
                        <div class="fp-badge" [class.fp-badge-danger]="ms.daysAway < 0" [class.fp-badge-primary]="ms.daysAway >= 0">
                          {{ ms.targetDate }}
                        </div>
                        <div style="font-size: 11px; color: var(--fp-text-secondary); margin-top: 2px">
                          {{ ms.daysAway < 0 ? (-ms.daysAway + 'd overdue') : (ms.daysAway === 0 ? 'Today' : ('in ' + ms.daysAway + 'd')) }}
                        </div>
                      </div>
                    </div>
                  }
                </div>
              }
            </div>
          </div>
        </div>
      </div>

      <!-- Project Overview Section (Cards / Table toggle) -->
      <div class="fp-card">
        <div class="fp-card-header">
          <div>
            <h2 class="fp-section-title">Stored Projects Overview</h2>
            <p class="fp-subtitle">Click a project to set it active and jump into modelling or intelligence views</p>
          </div>
          <div class="d-flex align-items-center gap-2">
            <div class="fp-tabs">
              <button type="button" class="fp-tab" [class.active]="viewMode() === 'cards'" (click)="viewMode.set('cards')">
                <app-icon name="layout-grid" [size]="14" />
                <span>Cards</span>
              </button>
              <button type="button" class="fp-tab" [class.active]="viewMode() === 'table'" (click)="viewMode.set('table')">
                <app-icon name="table" [size]="14" />
                <span>Table</span>
              </button>
            </div>
            <a routerLink="/projects" class="fp-btn fp-btn-sm">Manage All</a>
          </div>
        </div>

        @if (viewMode() === 'cards') {
          <div class="fp-card-body">
            <div class="row g-3">
              @for (row of enrichedProjects(); track row.project.id) {
                <div class="col-12 col-md-6 col-xl-4">
                  <div
                    class="fp-proj-card"
                    [class.active-proj]="state.activeProject()?.id === row.project.id"
                    (click)="state.selectProject(row.project.id)"
                  >
                    <div class="d-flex align-items-start justify-content-between gap-2 mb-2">
                      <div>
                        <span class="fp-badge fp-badge-neutral mb-1" style="font-size: 10.5px">{{ row.project.category }}</span>
                        <h3 style="font-size: 15px; font-weight: 600; margin: 2px 0 0">{{ row.project.name }}</h3>
                      </div>
                      <span class="fp-badge" [class]="statusBadgeClass(row.project.status, row.effectiveDelayed)">
                        {{ row.effectiveDelayed && row.project.status === 'active' ? 'delayed' : row.project.status }}
                      </span>
                    </div>

                    <p class="fp-proj-desc">{{ row.project.description }}</p>

                    <div class="mb-2">
                      <div class="d-flex justify-content-between mb-1" style="font-size: 12px">
                        <span style="color: var(--fp-text-secondary)">Completion</span>
                        <span class="fw-semibold">{{ row.completionPercent }}%</span>
                      </div>
                      <div class="fp-progress">
                        <div
                          class="fp-progress-bar"
                          [class.success]="row.completionPercent === 100"
                          [style.width.%]="row.completionPercent"
                        ></div>
                      </div>
                    </div>

                    <div class="fp-proj-meta-grid">
                      <div>
                        <span class="meta-k">Schedule</span>
                        <span class="meta-v">{{ row.project.startDate }} → {{ row.project.targetCompletionDate }}</span>
                      </div>
                      <div class="d-flex gap-3">
                        <span><strong>{{ row.taskCount }}</strong> tasks</span>
                        <span><strong>{{ row.milestoneCount }}</strong> milestones</span>
                        <span><strong>{{ row.riskCount }}</strong> risks</span>
                      </div>
                    </div>

                    <div class="d-flex flex-wrap gap-1 pt-2 mt-2" style="border-top: 1px solid var(--fp-border)">
                      <button type="button" class="fp-btn fp-btn-sm fp-btn-soft" (click)="openProjectView(row.project.id, '/visual-workspace'); $event.stopPropagation()">
                        <app-icon name="network" [size]="13" />
                        <span>Visual Canvas</span>
                      </button>
                      <button type="button" class="fp-btn fp-btn-sm" (click)="openProjectView(row.project.id, '/timeline-planner'); $event.stopPropagation()">
                        <app-icon name="gantt-chart" [size]="13" />
                        <span>Gantt</span>
                      </button>
                      <button type="button" class="fp-btn fp-btn-sm" (click)="openProjectView(row.project.id, '/dependency-explorer'); $event.stopPropagation()">
                        <app-icon name="git-branch" [size]="13" />
                        <span>CPM</span>
                      </button>
                    </div>
                  </div>
                </div>
              }
            </div>
          </div>
        } @else {
          <div class="fp-table-wrap">
            <table class="fp-table">
              <thead>
                <tr>
                  <th>Project Name</th>
                  <th>Status</th>
                  <th>Start Date</th>
                  <th>Target End</th>
                  <th>Tasks</th>
                  <th>Completion</th>
                  <th>Milestones</th>
                  <th>Risks</th>
                  <th class="text-end">Open View</th>
                </tr>
              </thead>
              <tbody>
                @for (row of enrichedProjects(); track row.project.id) {
                  <tr (click)="state.selectProject(row.project.id)" style="cursor: pointer">
                    <td>
                      <div class="fw-semibold">{{ row.project.name }}</div>
                      <div class="text-truncate" style="max-width: 280px; font-size: 11.5px; color: var(--fp-text-secondary)">
                        {{ row.project.description }}
                      </div>
                    </td>
                    <td>
                      <span class="fp-badge" [class]="statusBadgeClass(row.project.status, row.effectiveDelayed)">
                        {{ row.project.status }}
                      </span>
                    </td>
                    <td>{{ row.project.startDate }}</td>
                    <td>{{ row.project.targetCompletionDate }}</td>
                    <td>{{ row.taskCount }}</td>
                    <td style="min-width: 130px">
                      <div class="d-flex align-items-center gap-2">
                        <div class="fp-progress flex-grow-1">
                          <div class="fp-progress-bar" [style.width.%]="row.completionPercent"></div>
                        </div>
                        <span style="font-size: 12px">{{ row.completionPercent }}%</span>
                      </div>
                    </td>
                    <td>{{ row.milestoneCount }}</td>
                    <td>{{ row.riskCount }}</td>
                    <td class="text-end">
                      <button
                        type="button"
                        class="fp-btn fp-btn-sm fp-btn-soft"
                        (click)="openProjectView(row.project.id, '/visual-workspace'); $event.stopPropagation()"
                      >
                        Workspace
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
      </div>
    }
  `,
  styles: [
    `
      .fp-welcome-hero {
        padding: 28px 30px;
        background: linear-gradient(135deg, #FFFFFF 0%, #FAF8F8 100%);
      }
      .fp-guide-panel {
        background: var(--fp-bg-main);
        border: 1px solid var(--fp-border);
        border-radius: var(--fp-radius-md);
        padding: 16px;
      }
      .fp-quick-tpl-btn {
        width: 100%;
        display: flex;
        align-items: center;
        gap: 11px;
        padding: 10px 12px;
        background: var(--fp-bg-secondary);
        border: 1px solid var(--fp-border);
        border-radius: 9px;
        cursor: pointer;
        transition: border-color 0.14s ease, background-color 0.14s ease;
      }
      .fp-quick-tpl-btn:hover {
        border-color: var(--fp-primary);
        background: var(--fp-bg-main);
      }
      .fp-tpl-badge-icon {
        width: 32px;
        height: 32px;
        border-radius: 8px;
        background: var(--fp-primary-soft);
        color: var(--fp-primary);
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .fp-proj-card {
        border: 1px solid var(--fp-border);
        border-radius: var(--fp-radius-md);
        padding: 15px;
        background: var(--fp-bg-main);
        height: 100%;
        display: flex;
        flex-direction: column;
        cursor: pointer;
        transition: border-color 0.14s ease, box-shadow 0.14s ease;
      }
      .fp-proj-card:hover {
        border-color: var(--fp-border-strong);
        box-shadow: var(--fp-shadow-sm);
      }
      .fp-proj-card.active-proj {
        border-color: var(--fp-primary);
        box-shadow: 0 0 0 1px var(--fp-primary);
      }
      .fp-proj-desc {
        font-size: 12.5px;
        color: var(--fp-text-secondary);
        margin: 0 0 12px;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
        flex: 1;
      }
      .fp-proj-meta-grid {
        display: flex;
        flex-direction: column;
        gap: 4px;
        font-size: 12px;
        color: var(--fp-text-secondary);
      }
      .meta-k {
        font-weight: 600;
        margin-right: 6px;
        color: var(--fp-text-primary);
      }
      .fp-ms-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 9px 11px;
        border: 1px solid var(--fp-border);
        border-radius: 8px;
        background: var(--fp-bg-secondary);
        cursor: pointer;
      }
      .fp-ms-item:hover {
        border-color: var(--fp-primary);
        background: var(--fp-bg-main);
      }
    `,
  ],
})
export class DashboardComponent {
  readonly state = inject(ProjectStateService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly viewMode = signal<'cards' | 'table'>('cards');
  readonly quickTemplates = PROJECT_TEMPLATES.slice(0, 4);

  readonly capabilityCards = [
    {
      icon: 'network',
      title: 'Interconnected SVG Workspace',
      desc: 'Model phases, tasks, milestones, risks, and conditional links with automatic ELK.js layout.',
    },
    {
      icon: 'git-branch',
      title: 'Critical Path & Impact Engine',
      desc: 'Calculate ES/EF/LS/LF, total float, circular links, and downstream task delay propagation.',
    },
    {
      icon: 'flask-conical',
      title: 'Non-Destructive Scenario Lab',
      desc: 'Simulate task delays, unavailable resources, parallel workstreams, and compare against baseline.',
    },
    {
      icon: 'activity',
      title: 'Process & Risk Analytics',
      desc: 'Import historical CSV execution logs to detect bottlenecks, waiting times, and risk exposure.',
    },
  ];

  readonly enrichedProjects = computed<EnrichedProjectRow[]>(() => {
    const today = startOfDay(new Date());
    return this.state
      .projects()
      .filter((p) => p.status !== 'archived')
      .map((project) => {
        const taskCount = project.tasks.length;
        const completedTaskCount = project.tasks.filter(
          (t) => t.status === 'completed'
        ).length;
        const overdueTaskCount = project.tasks.filter((t) => {
          if (t.status === 'completed') return false;
          const d = parseISO(t.dueDate);
          return isValid(d) && isBefore(d, today);
        }).length;

        const completionPercent =
          taskCount > 0
            ? Math.round(
                project.tasks.reduce((s, t) => s + t.completionPercentage, 0) /
                  taskCount
              )
            : project.status === 'completed'
            ? 100
            : 0;

        const targetEnd = parseISO(project.targetCompletionDate);
        const pastTarget =
          project.status !== 'completed' &&
          isValid(targetEnd) &&
          isBefore(targetEnd, today);

        return {
          project,
          taskCount,
          completedTaskCount,
          overdueTaskCount,
          completionPercent,
          milestoneCount: project.milestones.length,
          riskCount: project.risks.filter((r) => r.status !== 'resolved').length,
          effectiveDelayed: project.status === 'delayed' || pastTarget || overdueTaskCount > 2,
        };
      });
  });

  readonly kpis = computed(() => {
    const rows = this.enrichedProjects();
    return {
      totalProjects: rows.length,
      activeProjects: rows.filter((r) => r.project.status === 'active').length,
      completedProjects: rows.filter((r) => r.project.status === 'completed').length,
      delayedProjects: rows.filter((r) => r.effectiveDelayed).length,
      totalTasks: rows.reduce((s, r) => s + r.taskCount, 0),
      completedTasks: rows.reduce((s, r) => s + r.completedTaskCount, 0),
      overdueTasks: rows.reduce((s, r) => s + r.overdueTaskCount, 0),
    };
  });

  readonly upcomingMilestones = computed(() => {
    const today = startOfDay(new Date());
    const list: {
      id: string;
      projectId: string;
      projectName: string;
      name: string;
      targetDate: string;
      daysAway: number;
    }[] = [];

    for (const row of this.enrichedProjects()) {
      for (const ms of row.project.milestones) {
        if (ms.completed) continue;
        const d = parseISO(ms.targetDate);
        const daysAway = isValid(d) ? differenceInCalendarDays(d, today) : 0;
        list.push({
          id: ms.id,
          projectId: row.project.id,
          projectName: row.project.name,
          name: ms.name,
          targetDate: ms.targetDate,
          daysAway,
        });
      }
    }

    return list.sort((a, b) => a.targetDate.localeCompare(b.targetDate)).slice(0, 5);
  });

  readonly statusChartOptions = computed<EChartsOption>(() => {
    const counts = new Map<string, number>();
    for (const r of this.enrichedProjects()) {
      const key = r.effectiveDelayed && r.project.status === 'active' ? 'delayed' : r.project.status;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }

    const colorMap: Record<string, string> = {
      active: '#4776A8',
      planning: '#4F0606',
      completed: '#26845B',
      delayed: '#D18B28',
      'on-hold': '#756B6B',
    };

    const data = Array.from(counts.entries()).map(([name, value]) => ({
      name: name.toUpperCase(),
      value,
      itemStyle: { color: colorMap[name] ?? '#4F0606' },
    }));

    return {
      tooltip: { trigger: 'item' },
      legend: { bottom: 0, textStyle: { color: '#756B6B', fontSize: 11 } },
      series: [
        {
          type: 'pie',
          radius: ['48%', '74%'],
          center: ['50%', '44%'],
          label: { show: false },
          data,
        },
      ],
    };
  });

  readonly completionTrendOptions = computed<EChartsOption>(() => {
    // Group all tasks by YYYY-MM of dueDate from actual stored tasks
    const buckets = new Map<string, { completed: number; open: number }>();
    for (const r of this.enrichedProjects()) {
      for (const t of r.project.tasks) {
        const d = parseISO(t.dueDate);
        const label = isValid(d) ? format(d, 'MMM yyyy') : 'Unscheduled';
        const sortKey = isValid(d) ? format(d, 'yyyy-MM') : '9999-99';
        const fullKey = `${sortKey}|${label}`;
        const prev = buckets.get(fullKey) ?? { completed: 0, open: 0 };
        if (t.status === 'completed') prev.completed += 1;
        else prev.open += 1;
        buckets.set(fullKey, prev);
      }
    }

    const sorted = Array.from(buckets.entries()).sort(([a], [b]) => a.localeCompare(b));
    const labels = sorted.map(([k]) => k.split('|')[1]);
    const compData = sorted.map(([, v]) => v.completed);
    const openData = sorted.map(([, v]) => v.open);

    return {
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0, textStyle: { color: '#756B6B', fontSize: 11 } },
      grid: { top: 18, left: 36, right: 16, bottom: 36 },
      xAxis: {
        type: 'category',
        data: labels.length > 0 ? labels : ['No Tasks'],
        axisLabel: { color: '#756B6B', fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        axisLabel: { color: '#756B6B', fontSize: 11 },
        splitLine: { lineStyle: { color: '#F0EBEB' } },
      },
      series: [
        {
          name: 'Completed Tasks',
          type: 'bar',
          stack: 'total',
          barMaxWidth: 32,
          itemStyle: { color: '#26845B', borderRadius: [0, 0, 0, 0] },
          data: compData,
        },
        {
          name: 'Remaining Tasks',
          type: 'bar',
          stack: 'total',
          barMaxWidth: 32,
          itemStyle: { color: '#4F0606', borderRadius: [4, 4, 0, 0] },
          data: openData,
        },
      ],
    };
  });

  readonly overdueChartOptions = computed<EChartsOption>(() => {
    const today = startOfDay(new Date());
    const prios = ['critical', 'high', 'medium', 'low'] as const;
    const overdueCounts = { critical: 0, high: 0, medium: 0, low: 0 };
    const onTrackCounts = { critical: 0, high: 0, medium: 0, low: 0 };

    for (const r of this.enrichedProjects()) {
      for (const t of r.project.tasks) {
        if (t.status === 'completed') continue;
        const d = parseISO(t.dueDate);
        const isOver = isValid(d) && isBefore(d, today);
        if (isOver) overdueCounts[t.priority] += 1;
        else onTrackCounts[t.priority] += 1;
      }
    }

    return {
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0, textStyle: { color: '#756B6B', fontSize: 11 } },
      grid: { top: 14, left: 56, right: 16, bottom: 34 },
      xAxis: { type: 'value', minInterval: 1, splitLine: { lineStyle: { color: '#F0EBEB' } } },
      yAxis: {
        type: 'category',
        data: prios.map((p) => p.toUpperCase()),
        axisLabel: { color: '#756B6B', fontSize: 11 },
      },
      series: [
        {
          name: 'Overdue',
          type: 'bar',
          stack: 'prio',
          itemStyle: { color: '#C74747' },
          data: prios.map((p) => overdueCounts[p]),
        },
        {
          name: 'Active / Scheduled',
          type: 'bar',
          stack: 'prio',
          itemStyle: { color: '#4776A8' },
          data: prios.map((p) => onTrackCounts[p]),
        },
      ],
    };
  });

  readonly projectTimelineChartOptions = computed<EChartsOption>(() => {
    const rows = this.enrichedProjects().slice(0, 6);
    const names = rows.map((r) =>
      r.project.name.length > 18 ? `${r.project.name.slice(0, 18)}…` : r.project.name
    );
    const durations = rows.map((r) => {
      const s = parseISO(r.project.startDate);
      const e = parseISO(r.project.targetCompletionDate);
      return isValid(s) && isValid(e) ? Math.max(1, differenceInCalendarDays(e, s)) : 30;
    });
    const completedDays = rows.map((r, i) =>
      Math.round((durations[i] * r.completionPercent) / 100)
    );

    return {
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0, textStyle: { color: '#756B6B', fontSize: 11 } },
      grid: { top: 14, left: 110, right: 18, bottom: 34 },
      xAxis: {
        type: 'value',
        name: 'Days',
        axisLabel: { color: '#756B6B', fontSize: 11 },
        splitLine: { lineStyle: { color: '#F0EBEB' } },
      },
      yAxis: {
        type: 'category',
        data: names,
        axisLabel: { color: '#292424', fontSize: 11 },
      },
      series: [
        {
          name: 'Target Span (d)',
          type: 'bar',
          barGap: '-100%',
          barMaxWidth: 16,
          itemStyle: { color: '#E9E2E2', borderRadius: 4 },
          data: durations,
        },
        {
          name: 'Earned Progress (d)',
          type: 'bar',
          barMaxWidth: 16,
          itemStyle: { color: '#4F0606', borderRadius: 4 },
          data: completedDays,
        },
      ],
    };
  });

  statusBadgeClass(status: Project['status'], delayed: boolean): string {
    if (delayed && status === 'active') return 'fp-badge fp-badge-warning';
    switch (status) {
      case 'completed':
        return 'fp-badge fp-badge-success';
      case 'active':
        return 'fp-badge fp-badge-info';
      case 'delayed':
        return 'fp-badge fp-badge-danger';
      case 'planning':
        return 'fp-badge fp-badge-primary';
      case 'on-hold':
      case 'archived':
        return 'fp-badge fp-badge-neutral';
      default: {
        const exhaustive: never = status;
        return exhaustive;
      }
    }
  }

  async quickStartTemplate(templateId: string): Promise<void> {
    await this.state.createFromTemplate(templateId);
    await this.router.navigate(['/visual-workspace']);
  }

  async openProjectView(projectId: string, route: string): Promise<void> {
    this.state.selectProject(projectId);
    await this.router.navigate([route]);
  }

  async onImportFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = await this.state.importJsonPayload(text);
      this.toast.success('Import Complete', `Loaded ${res.importedProjects} project(s).`);
    } catch (err) {
      this.toast.error(
        'Import Failed',
        err instanceof Error ? err.message : 'Invalid JSON file.'
      );
    } finally {
      input.value = '';
    }
  }
}
