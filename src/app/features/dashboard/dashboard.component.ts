import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { differenceInCalendarDays, format, isBefore, isValid, parseISO, startOfDay } from 'date-fns';
import type { EChartsOption } from 'echarts';
import { Project } from '../../core/models/project.model';
import { PreferencesService } from '../../core/services/preferences.service';
import { ProjectStateService } from '../../core/services/project-state.service';
import { ToastService } from '../../core/services/toast.service';
import { buildGettingStartedSteps, GettingStartedStep } from '../../core/utilities/guidance.util';
import { PROJECT_TEMPLATES } from '../../core/utilities/project-templates.util';
import { EChartComponent } from '../../shared/components/echart/echart.component';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { AutoAnimateDirective } from '../../shared/directives/auto-animate.directive';
import { CountUpDirective } from '../../shared/directives/count-up.directive';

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
  imports: [RouterLink, IconComponent, EChartComponent, CountUpDirective, AutoAnimateDirective],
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
            <h1 style="font-size: 40px; font-weight: 800; letter-spacing: -0.04em; line-height: 1.05; margin-bottom: 12px">
              Welcome to <span class="fp-gradient-text">FlowPart</span>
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
      <section class="fp-hero mb-4">
        <div class="fp-hero-wordmark" aria-hidden="true">FlowPart</div>
        <div class="row g-4 align-items-center position-relative">
          <div class="col-12 col-xl-7">
            <div class="fp-hero-chip">
              <app-icon name="sparkles" [size]="13" />
              <span>{{ todayLabel }}</span>
            </div>
            <h1 class="fp-hero-title">Portfolio Intelligence</h1>
            <p class="fp-hero-sub">
              Live roll-up across {{ kpis().totalProjects }} project model{{ kpis().totalProjects === 1 ? '' : 's' }} stored locally in your browser. Every figure below is computed from your real tasks, dates and risks.
            </p>
            <div class="d-flex flex-wrap align-items-center gap-2 mt-3">
              <button type="button" class="fp-btn fp-hero-btn-light" (click)="state.openCreateProjectModal()">
                <app-icon name="plus" [size]="15" />
                <span>Create Project</span>
              </button>
              <label class="fp-btn fp-hero-btn-glass m-0" style="cursor: pointer">
                <app-icon name="upload" [size]="14" />
                <span>Import JSON</span>
                <input type="file" accept=".json,application/json" hidden (change)="onImportFile($event)" />
              </label>
            </div>
          </div>

          <div class="col-12 col-xl-5">
            <div class="fp-hero-panel">
              <div class="fp-hero-ring">
                <svg viewBox="0 0 120 120" width="116" height="116" role="img" [attr.aria-label]="'Overall task completion ' + hero().completion + ' percent'">
                  <circle cx="60" cy="60" r="50" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="10" />
                  <circle
                    cx="60"
                    cy="60"
                    r="50"
                    fill="none"
                    stroke="#FFFFFF"
                    stroke-width="10"
                    stroke-linecap="round"
                    transform="rotate(-90 60 60)"
                    [attr.stroke-dasharray]="hero().ringCircumference"
                    [attr.stroke-dashoffset]="hero().ringOffset"
                    class="fp-ring-arc"
                  />
                </svg>
                <div class="fp-ring-label">
                  <span class="fp-ring-value" [appCountUp]="hero().completion" countUpSuffix="%"></span>
                  <span class="fp-ring-caption">tasks done</span>
                </div>
              </div>
              <div class="fp-hero-stats">
                <div class="fp-hero-stat">
                  <span class="k">Open tasks</span>
                  <span class="v">{{ hero().openTasks }}</span>
                </div>
                <div class="fp-hero-stat">
                  <span class="k">Next milestone</span>
                  @if (hero().next; as nm) {
                    <span class="v sm" [title]="nm.name">{{ nm.name }}</span>
                    <span class="s">{{ nm.daysAway < 0 ? (-nm.daysAway + 'd overdue') : (nm.daysAway === 0 ? 'Today' : ('in ' + nm.daysAway + ' days')) }}</span>
                  } @else {
                    <span class="v sm">None scheduled</span>
                  }
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Getting started checklist (ticks itself from real project data) -->
      @if (showChecklist()) {
        <section class="fp-card fp-checklist mb-4" aria-label="Getting started checklist">
          <div class="fp-card-header">
            <div>
              <h2 class="fp-section-title">Getting started</h2>
              <p class="fp-subtitle">
                {{ doneCount() }} of {{ steps().length }} steps done. Each step ticks itself when you complete it.
              </p>
            </div>
            <button type="button" class="fp-btn fp-btn-sm" (click)="dismissChecklist()">Hide checklist</button>
          </div>
          <div class="fp-card-body">
            <div class="fp-progress mb-3">
              <div class="fp-progress-bar" [style.width.%]="checklistPercent()"></div>
            </div>
            <div class="row g-2">
              @for (step of steps(); track step.id; let i = $index) {
                <div class="col-12 col-md-6 col-xl-4">
                  <div class="fp-step" [class.done]="step.done" [class.next]="step.id === nextStepId()">
                    <span class="fp-step-mark" aria-hidden="true">
                      @if (step.done) {
                        <app-icon name="check" [size]="14" />
                      } @else {
                        {{ i + 1 }}
                      }
                    </span>
                    <div class="flex-grow-1 min-w-0">
                      <div class="fp-step-title">{{ step.title }}</div>
                      <div class="fp-step-desc">{{ step.description }}</div>
                    </div>
                    @if (!step.done) {
                      <button
                        type="button"
                        class="fp-btn fp-btn-sm"
                        [class.fp-btn-primary]="step.id === nextStepId()"
                        (click)="runStep(step)"
                      >
                        {{ step.actionLabel }}
                      </button>
                    } @else {
                      <span class="fp-badge fp-badge-success">Done</span>
                    }
                  </div>
                </div>
              }
            </div>
          </div>
        </section>
      }
      <!-- 6 Summary KPI Cards -->
      <div class="row g-3 mb-4">
        <div class="col-6 col-md-4 col-xl-2">
          <div class="fp-kpi-card">
            <div>
              <div class="fp-kpi-label">Total Projects</div>
              <div class="fp-kpi-value" [appCountUp]="kpis().totalProjects"></div>
              <div class="fp-kpi-meta">Non-archived models</div>
            </div>
            <div class="fp-kpi-icon">
              <app-icon name="folder-kanban" [size]="19" />
            </div>
          </div>
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <div class="fp-kpi-card tone-info">
            <div>
              <div class="fp-kpi-label">Active Projects</div>
              <div class="fp-kpi-value" [appCountUp]="kpis().activeProjects"></div>
              <div class="fp-kpi-meta">In execution</div>
            </div>
            <div class="fp-kpi-icon">
              <app-icon name="play-circle" [size]="19" />
            </div>
          </div>
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <div class="fp-kpi-card tone-success">
            <div>
              <div class="fp-kpi-label">Completed</div>
              <div class="fp-kpi-value" [appCountUp]="kpis().completedProjects"></div>
              <div class="fp-kpi-meta">Delivered</div>
            </div>
            <div class="fp-kpi-icon">
              <app-icon name="check-circle-2" [size]="19" />
            </div>
          </div>
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <div class="fp-kpi-card tone-warning">
            <div>
              <div class="fp-kpi-label">Delayed Projects</div>
              <div class="fp-kpi-value" [appCountUp]="kpis().delayedProjects"></div>
              <div class="fp-kpi-meta">Schedule attention</div>
            </div>
            <div class="fp-kpi-icon">
              <app-icon name="clock" [size]="19" />
            </div>
          </div>
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <div class="fp-kpi-card">
            <div>
              <div class="fp-kpi-label">Total Tasks</div>
              <div class="fp-kpi-value" [appCountUp]="kpis().totalTasks"></div>
              <div class="fp-kpi-meta">{{ kpis().completedTasks }} completed</div>
            </div>
            <div class="fp-kpi-icon">
              <app-icon name="list-checks" [size]="19" />
            </div>
          </div>
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <div class="fp-kpi-card" [class.tone-danger]="kpis().overdueTasks > 0" [class.tone-success]="kpis().overdueTasks === 0">
            <div>
              <div class="fp-kpi-label">Overdue Tasks</div>
              <div class="fp-kpi-value" [appCountUp]="kpis().overdueTasks"></div>
              <div class="fp-kpi-meta">{{ kpis().overdueTasks === 0 ? 'Nothing past due' : 'Past due & open' }}</div>
            </div>
            <div class="fp-kpi-icon">
              <app-icon [name]="kpis().overdueTasks > 0 ? 'alert-triangle' : 'shield-check'" [size]="19" />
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
                <div class="d-flex flex-column gap-2" appAutoAnimate>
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
            <div class="row g-3" appAutoAnimate>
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
      /* ---------- Portfolio hero ---------- */
      .fp-hero {
        position: relative;
        overflow: hidden;
        border-radius: 24px;
        padding: 30px 34px;
        color: #FFFFFF;
        background: #4F0606;
        box-shadow: 0 4px 10px rgba(53, 3, 3, 0.18), 0 28px 60px rgba(79, 6, 6, 0.32);
      }
      .fp-hero-wordmark {
        position: absolute;
        right: -10px;
        bottom: -38px;
        font-size: 170px;
        font-weight: 800;
        letter-spacing: -0.06em;
        line-height: 1;
        color: rgba(255, 255, 255, 0.06);
        pointer-events: none;
        user-select: none;
        white-space: nowrap;
      }
      .fp-hero-chip {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 5px 12px;
        border-radius: 999px;
        font-size: 11.5px;
        font-weight: 700;
        letter-spacing: 0.02em;
        background: rgba(255, 255, 255, 0.14);
        border: 1px solid rgba(255, 255, 255, 0.24);
        backdrop-filter: blur(6px);
      }
      .fp-hero-title {
        margin: 14px 0 8px;
        font-size: 38px;
        font-weight: 800;
        letter-spacing: -0.04em;
        line-height: 1.05;
        color: #FFFFFF;
      }
      .fp-hero-sub {
        margin: 0;
        max-width: 560px;
        font-size: 14px;
        line-height: 1.6;
        color: rgba(255, 255, 255, 0.8);
      }
      .fp-hero .fp-hero-btn-light {
        background: #FFFFFF;
        border-color: #FFFFFF;
        color: #5E0909;
        box-shadow: 0 10px 24px rgba(0, 0, 0, 0.22);
      }
      .fp-hero .fp-hero-btn-light:hover:not(:disabled) {
        background: #FFF3EF;
        color: #4F0606;
        border-color: #FFF3EF;
      }
      .fp-hero .fp-hero-btn-glass {
        background: rgba(255, 255, 255, 0.12);
        border-color: rgba(255, 255, 255, 0.32);
        color: #FFFFFF;
        backdrop-filter: blur(6px);
      }
      .fp-hero .fp-hero-btn-glass:hover:not(:disabled) {
        background: rgba(255, 255, 255, 0.22);
        border-color: rgba(255, 255, 255, 0.5);
        color: #FFFFFF;
      }
      .fp-hero-panel {
        display: flex;
        align-items: center;
        gap: 22px;
        padding: 18px 22px;
        border-radius: 20px;
        background: rgba(255, 255, 255, 0.1);
        border: 1px solid rgba(255, 255, 255, 0.2);
        backdrop-filter: blur(10px);
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18);
      }
      .fp-hero-ring {
        position: relative;
        width: 116px;
        height: 116px;
        flex-shrink: 0;
      }
      .fp-ring-arc {
        transition: stroke-dashoffset 1.2s var(--fp-ease);
      }
      .fp-ring-label {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        line-height: 1.1;
      }
      .fp-ring-value {
        font-size: 26px;
        font-weight: 800;
        letter-spacing: -0.03em;
      }
      .fp-ring-caption {
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: rgba(255, 255, 255, 0.7);
        margin-top: 2px;
      }
      .fp-hero-stats {
        display: flex;
        flex-direction: column;
        gap: 14px;
        min-width: 0;
      }
      .fp-hero-stat {
        display: flex;
        flex-direction: column;
        min-width: 0;
      }
      .fp-hero-stat .k {
        font-size: 10.5px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: rgba(255, 255, 255, 0.64);
      }
      .fp-hero-stat .v {
        font-size: 26px;
        font-weight: 800;
        letter-spacing: -0.03em;
        line-height: 1.15;
      }
      .fp-hero-stat .v.sm {
        font-size: 15px;
        font-weight: 700;
        letter-spacing: -0.01em;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .fp-hero-stat .s {
        font-size: 12px;
        font-weight: 600;
        color: #FFD9CE;
      }
      @media (max-width: 576px) {
        .fp-hero {
          padding: 22px 20px;
        }
        .fp-hero-title {
          font-size: 29px;
        }
        .fp-hero-wordmark {
          font-size: 96px;
        }
        .fp-hero-panel {
          flex-direction: column;
          align-items: flex-start;
        }
      }

      /* ---------- Getting started checklist ---------- */
      .fp-step {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 11px 13px;
        border: 1px solid var(--fp-border);
        border-radius: 14px;
        background: #FFFFFF;
        height: 100%;
      }
      .fp-step.next {
        border-color: var(--fp-primary-border);
        background: var(--fp-primary-soft);
      }
      .fp-step.done {
        border-color: rgba(38, 132, 91, 0.25);
      }
      .fp-step-mark {
        width: 28px;
        height: 28px;
        border-radius: 50%;
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 12.5px;
        font-weight: 800;
        background: var(--fp-primary-soft);
        color: var(--fp-primary);
      }
      .fp-step.done .fp-step-mark {
        background: var(--fp-success);
        color: #FFFFFF;
      }
      .fp-step-title {
        font-size: 13px;
        font-weight: 700;
        line-height: 1.3;
      }
      .fp-step-desc {
        font-size: 11.5px;
        color: var(--fp-text-secondary);
        line-height: 1.4;
      }
      /* ---------- Welcome (first-run) ---------- */
      .fp-welcome-hero {
        position: relative;
        overflow: hidden;
        padding: 34px 36px;
        border-radius: 24px;
        background: #FFFFFF;
        box-shadow: var(--fp-shadow-elev-2);
      }
      .fp-guide-panel {
        background: rgba(255, 255, 255, 0.92);
        border: 1px solid rgba(79, 6, 6, 0.1);
        border-radius: 20px;
        padding: 18px;
        box-shadow: var(--fp-shadow-elev-2);
      }
      .fp-quick-tpl-btn {
        width: 100%;
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 11px 13px;
        background: #FFFFFF;
        border: 1px solid var(--fp-border);
        border-radius: 14px;
        cursor: pointer;
        transition: border-color 0.2s var(--fp-ease), background-color 0.2s var(--fp-ease), transform 0.2s var(--fp-ease), box-shadow 0.2s var(--fp-ease);
      }
      .fp-quick-tpl-btn:hover {
        border-color: var(--fp-primary-border);
        background: var(--fp-bg-hover);
        transform: translateX(4px);
        box-shadow: var(--fp-shadow-elev-1);
      }
      .fp-tpl-badge-icon {
        width: 36px;
        height: 36px;
        border-radius: 11px;
        background: var(--fp-grad-primary);
        color: #FFFFFF;
        box-shadow: 0 6px 14px rgba(79, 6, 6, 0.28);
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }

      /* ---------- Project cards & milestones ---------- */
      .fp-proj-card {
        position: relative;
        border: 1px solid rgba(79, 6, 6, 0.09);
        border-radius: 18px;
        padding: 18px;
        background: #FFFFFF;
        height: 100%;
        display: flex;
        flex-direction: column;
        cursor: pointer;
        box-shadow: var(--fp-shadow-elev-1);
        overflow: hidden;
        transition: border-color 0.25s var(--fp-ease), box-shadow 0.25s var(--fp-ease), transform 0.25s var(--fp-ease);
      }
      .fp-proj-card::before {
        content: '';
        position: absolute;
        inset: 0 0 auto 0;
        height: 4px;
        background: var(--fp-grad-ruby);
        opacity: 0;
        transition: opacity 0.25s var(--fp-ease);
      }
      .fp-proj-card:hover {
        border-color: var(--fp-primary-border);
        box-shadow: var(--fp-shadow-elev-2);
        transform: translateY(-4px);
      }
      .fp-proj-card:hover::before,
      .fp-proj-card.active-proj::before {
        opacity: 1;
      }
      .fp-proj-card.active-proj {
        border-color: var(--fp-primary);
        box-shadow: 0 0 0 1px var(--fp-primary), var(--fp-shadow-elev-2);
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
        font-weight: 700;
        margin-right: 6px;
        color: var(--fp-text-primary);
      }
      .fp-ms-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 11px 13px;
        border: 1px solid var(--fp-border);
        border-radius: 14px;
        background: #FFFFFF;
        cursor: pointer;
        transition: border-color 0.2s var(--fp-ease), background-color 0.2s var(--fp-ease), transform 0.2s var(--fp-ease), box-shadow 0.2s var(--fp-ease);
      }
      .fp-ms-item:hover {
        border-color: var(--fp-primary-border);
        background: var(--fp-bg-hover);
        transform: translateX(4px);
        box-shadow: var(--fp-shadow-elev-1);
      }
    `,
  ],
})export class DashboardComponent {
  readonly state = inject(ProjectStateService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly prefs = inject(PreferencesService);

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

  readonly steps = computed<GettingStartedStep[]>(() =>
    buildGettingStartedSteps({
      project: this.state.activeProject(),
      scenarioCount: this.state.activeProjectScenarios().length,
      lastBackupAt: this.prefs.prefs().lastBackupAt,
    })
  );
  readonly doneCount = computed(() => this.steps().filter((s) => s.done).length);
  readonly checklistPercent = computed(() =>
    Math.round((this.doneCount() / Math.max(1, this.steps().length)) * 100)
  );
  readonly nextStepId = computed(() => this.steps().find((s) => !s.done)?.id ?? null);
  readonly showChecklist = computed(
    () => !this.prefs.prefs().dismissedGettingStarted && this.doneCount() < this.steps().length
  );

  dismissChecklist(): void {
    this.prefs.update({ dismissedGettingStarted: true });
  }

  async runStep(step: GettingStartedStep): Promise<void> {
    if (step.route === null) {
      this.state.openCreateProjectModal();
      return;
    }
    await this.router.navigate([step.route]);
  }

  readonly todayLabel = format(new Date(), 'EEEE, d MMMM yyyy');

  readonly hero = computed(() => {
    const k = this.kpis();
    const completion = k.totalTasks > 0 ? Math.round((k.completedTasks / k.totalTasks) * 100) : 0;
    const ringCircumference = 2 * Math.PI * 50;
    return {
      completion,
      openTasks: k.totalTasks - k.completedTasks,
      next: this.upcomingMilestones()[0] ?? null,
      ringCircumference,
      ringOffset: ringCircumference * (1 - completion / 100),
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
    const total = data.reduce((s, d) => s + d.value, 0);

    return {
      tooltip: { trigger: 'item', formatter: '{b}<br/><b>{c}</b> project(s) · {d}%' },
      legend: { bottom: 0 },
      title: {
        text: String(total),
        subtext: total === 1 ? 'project' : 'projects',
        left: 'center',
        top: '32%',
        textStyle: { fontSize: 32, fontWeight: 800, color: '#292424' },
        subtextStyle: { fontSize: 11.5, color: '#756B6B', fontWeight: 600 },
        itemGap: 2,
      },
      series: [
        {
          type: 'pie',
          radius: ['60%', '82%'],
          center: ['50%', '42%'],
          padAngle: 2,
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
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { bottom: 0 },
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
          barMaxWidth: 38,
          itemStyle: { color: '#26845B', borderRadius: [0, 0, 6, 6] },
          data: compData,
        },
        {
          name: 'Remaining Tasks',
          type: 'bar',
          stack: 'total',
          barMaxWidth: 38,
          itemStyle: { color: '#4F0606', borderRadius: [8, 8, 0, 0] },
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
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { bottom: 0 },
      grid: { top: 14, left: 62, right: 16, bottom: 34 },
      xAxis: { type: 'value', minInterval: 1 },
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
          barMaxWidth: 20,
          itemStyle: { color: '#C74747', borderRadius: [8, 0, 0, 8] },
          data: prios.map((p) => overdueCounts[p]),
        },
        {
          name: 'Active / Scheduled',
          type: 'bar',
          stack: 'prio',
          barMaxWidth: 20,
          itemStyle: { color: '#4776A8', borderRadius: [0, 8, 8, 0] },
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
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { bottom: 0 },
      grid: { top: 14, left: 110, right: 18, bottom: 34 },
      xAxis: {
        type: 'value',
        name: 'Days',
        axisLabel: { color: '#756B6B', fontSize: 11 },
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
          barMaxWidth: 18,
          itemStyle: { color: '#F1E6E6', borderRadius: 9 },
          data: durations,
        },
        {
          name: 'Earned Progress (d)',
          type: 'bar',
          barMaxWidth: 18,
          itemStyle: { color: '#4F0606', borderRadius: 9 },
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
