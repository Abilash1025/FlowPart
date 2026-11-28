import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { addDays, format } from 'date-fns';
import { v4 as uuidv4 } from 'uuid';
import {
  PriorityLevel,
  Project,
  ProjectCategory,
  ProjectDeliverable,
  ProjectMilestone,
  ProjectPhase,
  ProjectStatus,
  ProjectTask,
  TaskStatus,
} from '../../core/models/project.model';
import { DialogService } from '../../core/services/dialog.service';
import { ExportService } from '../../core/services/export.service';
import { ProjectStateService } from '../../core/services/project-state.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon/icon.component';

@Component({
  selector: 'app-projects',
  standalone: true,
  imports: [FormsModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fp-page-header">
      <div>
        <h1 class="fp-page-title">Projects and Tasks</h1>
        <p class="fp-page-desc">Create projects and manage phases, tasks, milestones, decisions, deliverables and saved versions.</p>
      </div>
      <div class="d-flex flex-wrap gap-2">
        <button type="button" class="fp-btn fp-btn-primary" (click)="state.openCreateProjectModal()">
          <app-icon name="plus" [size]="15" />
          <span>New Project</span>
        </button>
      </div>
    </div>

    <!-- Top Sub-navigation Tabs -->
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div class="fp-tabs">
        <button type="button" class="fp-tab" [class.active]="activeTab() === 'portfolio'" (click)="activeTab.set('portfolio')">
          <app-icon name="folder-kanban" [size]="14" />
          <span>All Projects ({{ state.projects().length }})</span>
        </button>
        <button
          type="button"
          class="fp-tab"
          [class.active]="activeTab() === 'wbs'"
          [disabled]="!activeProject()"
          (click)="activeTab.set('wbs')"
        >
          <app-icon name="list-tree" [size]="14" />
          <span>WBS & Tasks</span>
        </button>
        <button
          type="button"
          class="fp-tab"
          [class.active]="activeTab() === 'milestones'"
          [disabled]="!activeProject()"
          (click)="activeTab.set('milestones')"
        >
          <app-icon name="flag" [size]="14" />
          <span>Milestones & Deliverables</span>
        </button>
        <button
          type="button"
          class="fp-tab"
          [class.active]="activeTab() === 'metadata'"
          [disabled]="!activeProject()"
          (click)="loadEditForm(); activeTab.set('metadata')"
        >
          <app-icon name="file-cog" [size]="14" />
          <span>Project Details & Versions</span>
        </button>
      </div>

      @if (activeProject(); as proj) {
        <div class="d-flex align-items-center gap-2">
          <span class="fp-badge fp-badge-primary">Active: {{ proj.name }}</span>
          <button type="button" class="fp-btn fp-btn-sm" (click)="saveVersionSnapshot()">
            <app-icon name="history" [size]="13" />
            <span>Save Snapshot</span>
          </button>
        </div>
      }
    </div>

    @if (activeTab() === 'portfolio') {
      <!-- Portfolio Filter Bar -->
      <div class="fp-card mb-3 p-3">
        <div class="row g-2 align-items-center">
          <div class="col-12 col-md-5">
            <input
              type="search"
              class="fp-input"
              placeholder="Filter projects by name, owner, or tag..."
              aria-label="Filter projects"
              [(ngModel)]="filterText"
            />
          </div>
          <div class="col-6 col-md-3">
            <select class="fp-select" [(ngModel)]="statusFilter" aria-label="Filter by status">
              <option value="all">All Statuses</option>
              <option value="planning">Planning</option>
              <option value="active">Active</option>
              <option value="delayed">Delayed</option>
              <option value="on-hold">On Hold</option>
              <option value="completed">Completed</option>
              <option value="archived">Archived</option>
            </select>
          </div>
          <div class="col-6 col-md-4">
            <select class="fp-select" [(ngModel)]="sortBy" aria-label="Sort projects">
              <option value="updated">Sort: Recently Updated</option>
              <option value="name">Sort: Project Name (A–Z)</option>
              <option value="target">Sort: Target Completion Date</option>
            </select>
          </div>
        </div>
      </div>

      @if (filteredProjects().length === 0) {
        <div class="fp-card fp-empty-state">
          <div class="fp-empty-icon">
            <app-icon name="folder-open" [size]="22" />
          </div>
          <h3 class="fp-section-title">No Matching Projects</h3>
          <p class="fp-subtitle">Create a new project from a template or adjust your filters.</p>
          <button type="button" class="fp-btn fp-btn-primary mt-1" (click)="state.openCreateProjectModal()">
            Create Project
          </button>
        </div>
      } @else {
        <div class="fp-card">
          <div class="fp-table-wrap">
            <table class="fp-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Category</th>
                  <th>Owner</th>
                  <th>Status</th>
                  <th>Priority</th>
                  <th>Dates</th>
                  <th>Entities</th>
                  <th class="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (p of filteredProjects(); track p.id) {
                  <tr [style.background]="activeProject()?.id === p.id ? 'rgba(79, 6, 6, 0.03)' : ''">
                    <td>
                      <div class="d-flex align-items-center gap-2">
                        <span class="fw-semibold" style="cursor: pointer; color: var(--fp-primary)" (click)="selectAndInspectWbs(p.id)">
                          {{ p.name }}
                        </span>
                      </div>
                      <div class="d-flex flex-wrap gap-1 mt-1">
                        @for (tg of p.tags; track tg) {
                          <span class="fp-badge fp-badge-neutral" style="font-size: 10px">#{{ tg }}</span>
                        }
                      </div>
                    </td>
                    <td>{{ p.category }}</td>
                    <td>{{ p.owner }}</td>
                    <td>
                      <span class="fp-badge fp-badge-info">{{ p.status }}</span>
                    </td>
                    <td>
                      <span class="fp-badge fp-badge-neutral">{{ p.priority }}</span>
                    </td>
                    <td style="font-size: 12px; white-space: nowrap">
                      {{ p.startDate }} → {{ p.targetCompletionDate }}
                    </td>
                    <td style="font-size: 12px; white-space: nowrap">
                      {{ p.phases.length }}P • {{ p.tasks.length }}T • {{ p.milestones.length }}M • {{ p.risks.length }}R
                    </td>
                    <td class="text-end" style="white-space: nowrap">
                      <div class="d-inline-flex align-items-center gap-1">
                        <button type="button" class="fp-btn fp-btn-sm fp-btn-soft" (click)="selectAndInspectWbs(p.id)" title="Edit WBS">
                          WBS
                        </button>
                        <button type="button" class="fp-btn fp-btn-sm" (click)="openCanvas(p.id)" title="Open Visual Workspace">
                          <app-icon name="network" [size]="13" />
                        </button>
                        <button type="button" class="fp-btn fp-btn-sm" (click)="state.duplicateProject(p.id)" title="Duplicate project">
                          <app-icon name="copy" [size]="13" />
                        </button>
                        <button
                          type="button"
                          class="fp-btn fp-btn-sm"
                          (click)="state.archiveProject(p.id, p.status !== 'archived')"
                          [title]="p.status === 'archived' ? 'Restore project' : 'Archive project'"
                        >
                          <app-icon [name]="p.status === 'archived' ? 'archive-restore' : 'archive'" [size]="13" />
                        </button>
                        <button type="button" class="fp-btn fp-btn-sm fp-btn-danger" (click)="confirmDeleteProject(p)" title="Delete project">
                          <app-icon name="trash-2" [size]="13" />
                        </button>
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    } @else if (activeTab() === 'wbs') {
      @if (activeProject(); as proj) {
      <!-- WBS Phases & Tasks Editor -->
      <div class="row g-3">
        <div class="col-12 col-lg-4">
          <div class="fp-card mb-3">
            <div class="fp-card-header">
              <h2 class="fp-section-title">Project Phases ({{ proj.phases.length }})</h2>
            </div>
            <div class="fp-card-body">
              <div class="d-flex flex-column gap-2 mb-3">
                @for (ph of proj.phases; track ph.id) {
                  <div class="p-2 rounded border d-flex align-items-center justify-content-between gap-2" style="border-color: var(--fp-border) !important">
                    <div class="d-flex align-items-center gap-2">
                      <span style="width: 10px; height: 10px; border-radius: 50%; display: inline-block" [style.background]="ph.color"></span>
                      <div>
                        <div class="fw-semibold" style="font-size: 13px">{{ ph.name }}</div>
                        <div style="font-size: 11px; color: var(--fp-text-secondary)">{{ ph.startDate }} → {{ ph.endDate }}</div>
                      </div>
                    </div>
                    <button type="button" class="fp-btn fp-btn-sm fp-btn-danger" (click)="removePhase(ph.id)" aria-label="Delete phase">
                      <app-icon name="x" [size]="12" />
                    </button>
                  </div>
                }
              </div>

              <div class="pt-2" style="border-top: 1px solid var(--fp-border)">
                <label class="fp-label">Add Phase</label>
                <div class="d-flex gap-2">
                  <input type="text" class="fp-input" [(ngModel)]="newPhaseName" placeholder="e.g., 5. Hypercare" aria-label="New phase name" />
                  <button type="button" class="fp-btn fp-btn-primary" (click)="addPhase()">Add</button>
                </div>
              </div>
            </div>
          </div>

          <!-- Quick Add Task Form -->
          <div class="fp-card">
            <div class="fp-card-header">
              <h2 class="fp-section-title">Add Structured Task</h2>
            </div>
            <div class="fp-card-body d-flex flex-column gap-2">
              <div>
                <label class="fp-label">Task Name</label>
                <input type="text" class="fp-input" [(ngModel)]="newTask.name" placeholder="Task title..." aria-label="New task name" />
              </div>
              <div class="row g-2">
                <div class="col-6">
                  <label class="fp-label">Phase</label>
                  <select class="fp-select" [(ngModel)]="newTask.phaseId" aria-label="Phase for the new task">
                    <option value="">Unassigned</option>
                    @for (ph of proj.phases; track ph.id) {
                      <option [value]="ph.id">{{ ph.name }}</option>
                    }
                  </select>
                </div>
                <div class="col-6">
                  <label class="fp-label">Priority</label>
                  <select class="fp-select" [(ngModel)]="newTask.priority" aria-label="Priority for the new task">
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
                <div class="col-6">
                  <label class="fp-label">Start Date</label>
                  <input type="date" class="fp-input" [(ngModel)]="newTask.startDate" aria-label="New task start date" />
                </div>
                <div class="col-6">
                  <label class="fp-label">Duration (Days)</label>
                  <input type="number" min="1" max="365" class="fp-input" [(ngModel)]="newTask.durationDays" aria-label="New task duration in days" />
                </div>
                <div class="col-12">
                  <label class="fp-label">Assigned Resource</label>
                  <select class="fp-select" [(ngModel)]="newTask.resourceId" aria-label="Owner for the new task">
                    <option value="">None</option>
                    @for (res of proj.resources; track res.id) {
                      <option [value]="res.id">{{ res.name }}</option>
                    }
                  </select>
                </div>
              </div>
              <button type="button" class="fp-btn fp-btn-primary mt-2" (click)="addTask()">
                <app-icon name="plus" [size]="14" />
                <span>Add Task to Model</span>
              </button>
            </div>
          </div>
        </div>

        <div class="col-12 col-lg-8">
          <div class="fp-card">
            <div class="fp-card-header">
              <div>
                <h2 class="fp-section-title">Work Breakdown Structure ({{ proj.tasks.length }} Tasks)</h2>
                <p class="fp-subtitle">Inline edits sync immediately with Visual Workspace, Gantt Timeline, and CPM</p>
              </div>
            </div>
            <div class="fp-table-wrap">
              <table class="fp-table">
                <thead>
                  <tr>
                    <th>WBS</th>
                    <th>Task</th>
                    <th>Phase</th>
                    <th>Status</th>
                    <th>Dates & Dur.</th>
                    <th>Progress</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  @for (task of proj.tasks; track task.id) {
                    <tr>
                      <td style="font-family: var(--fp-font-mono); font-size: 12px">{{ task.wbsCode || '—' }}</td>
                      <td>
                        <input
                          type="text"
                          class="fp-input"
                          style="min-width: 170px; padding: 4px 8px"
                          [ngModel]="task.name"
                          aria-label="Task name"
                          (change)="patchTask(task.id, { name: $any($event.target).value })"
                        />
                      </td>
                      <td>
                        <select
                          class="fp-select"
                          style="min-width: 130px; padding: 4px 8px"
                          [ngModel]="task.phaseId || ''"
                          aria-label="Phase of this task"
                          (ngModelChange)="patchTask(task.id, { phaseId: $event || undefined })"
                        >
                          <option value="">—</option>
                          @for (ph of proj.phases; track ph.id) {
                            <option [value]="ph.id">{{ ph.name }}</option>
                          }
                        </select>
                      </td>
                      <td>
                        <select
                          class="fp-select"
                          style="min-width: 115px; padding: 4px 8px"
                          [ngModel]="task.status"
                          aria-label="Status of this task"
                          (ngModelChange)="onTaskStatusChange(task, $event)"
                        >
                          <option value="todo">To Do</option>
                          <option value="in-progress">In Progress</option>
                          <option value="review">Review</option>
                          <option value="blocked">Blocked</option>
                          <option value="completed">Completed</option>
                        </select>
                      </td>
                      <td style="font-size: 12px; white-space: nowrap">
                        {{ task.startDate }} ({{ task.durationDays }}d)
                      </td>
                      <td style="min-width: 110px">
                        <div class="d-flex align-items-center gap-1">
                          <input
                            type="range"
                            min="0"
                            max="100"
                            step="5"
                            [ngModel]="task.completionPercentage"
                            (change)="patchTask(task.id, { completionPercentage: +$any($event.target).value })"
                          />
                          <span style="font-size: 11.5px; width: 32px">{{ task.completionPercentage }}%</span>
                        </div>
                      </td>
                      <td>
                        <button type="button" class="fp-btn fp-btn-sm fp-btn-danger" (click)="removeTask(task.id)" aria-label="Delete task">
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
    } @else if (activeTab() === 'milestones') {
      @if (activeProject(); as proj) {
      <!-- Milestones, Decisions & Deliverables -->
      <div class="row g-3">
        <div class="col-12 col-lg-6">
          <div class="fp-card h-100">
            <div class="fp-card-header">
              <h2 class="fp-section-title">Milestones ({{ proj.milestones.length }})</h2>
            </div>
            <div class="fp-card-body">
              <div class="d-flex flex-column gap-2 mb-3">
                @for (ms of proj.milestones; track ms.id) {
                  <div class="p-2 rounded border d-flex align-items-center justify-content-between gap-2" style="border-color: var(--fp-border) !important">
                    <div class="d-flex align-items-center gap-2">
                      <input
                        type="checkbox"
                        [checked]="ms.completed"
                        [attr.aria-label]="'Mark ' + ms.name + ' as done'"
                        (change)="toggleMilestone(ms)"
                      />
                      <div>
                        <div class="fw-semibold" [style.text-decoration]="ms.completed ? 'line-through' : 'none'">{{ ms.name }}</div>
                        <div style="font-size: 11.5px; color: var(--fp-text-secondary)">Target: {{ ms.targetDate }}</div>
                      </div>
                    </div>
                    <button type="button" class="fp-btn fp-btn-sm fp-btn-danger" (click)="removeMilestone(ms.id)">
                      <app-icon name="trash-2" [size]="13" />
                    </button>
                  </div>
                }
              </div>

              <div class="row g-2 pt-2" style="border-top: 1px solid var(--fp-border)">
                <div class="col-7">
                  <input type="text" class="fp-input" [(ngModel)]="newMilestoneName" placeholder="Milestone name..." aria-label="New milestone name" />
                </div>
                <div class="col-5">
                  <input type="date" class="fp-input" [(ngModel)]="newMilestoneDate" aria-label="New milestone date" />
                </div>
                <div class="col-12">
                  <button type="button" class="fp-btn fp-btn-primary w-100" (click)="addMilestone()">Add Milestone</button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="col-12 col-lg-6">
          <div class="fp-card h-100">
            <div class="fp-card-header">
              <h2 class="fp-section-title">Deliverables & Key Decisions</h2>
            </div>
            <div class="fp-card-body">
              <h3 style="font-size: 13px; font-weight: 600" class="mb-2">Deliverables ({{ proj.deliverables.length }})</h3>
              <div class="d-flex flex-column gap-2 mb-3">
                @for (del of proj.deliverables; track del.id) {
                  <div class="p-2 rounded border d-flex align-items-center justify-content-between gap-2" style="border-color: var(--fp-border) !important">
                    <div>
                      <div class="fw-semibold" style="font-size: 13px">{{ del.name }}</div>
                      <div style="font-size: 11.5px; color: var(--fp-text-secondary)">Due {{ del.dueDate }}</div>
                    </div>
                    <select
                      class="fp-select"
                      style="width: auto; padding: 3px 8px"
                      [ngModel]="del.status"
                      aria-label="Deliverable status"
                      (ngModelChange)="updateDeliverableStatus(del.id, $event)"
                    >
                      <option value="draft">Draft</option>
                      <option value="in-review">In Review</option>
                      <option value="approved">Approved</option>
                      <option value="delivered">Delivered</option>
                    </select>
                  </div>
                }
              </div>

              <div class="d-flex gap-2 mb-4">
                <input type="text" class="fp-input" [(ngModel)]="newDeliverableName" placeholder="New deliverable title..." aria-label="New deliverable title" />
                <button type="button" class="fp-btn fp-btn-primary" (click)="addDeliverable()">Add</button>
              </div>

              <h3 style="font-size: 13px; font-weight: 600" class="mb-2">Recorded Decisions ({{ proj.decisions.length }})</h3>
              <div class="d-flex flex-column gap-2">
                @for (dec of proj.decisions; track dec.id) {
                  <div class="p-2 rounded border" style="border-color: var(--fp-border) !important">
                    <div class="d-flex justify-content-between">
                      <span class="fw-semibold" style="font-size: 13px">{{ dec.name }}</span>
                      <span class="fp-badge fp-badge-primary">{{ dec.status }}</span>
                    </div>
                    <div style="font-size: 12px; color: var(--fp-text-secondary)">
                      Selected: {{ dec.selectedOption || 'Pending review' }} • Owner: {{ dec.owner }}
                    </div>
                  </div>
                }
              </div>
            </div>
          </div>
        </div>
      </div>
      }
    } @else if (activeTab() === 'metadata') {
      @if (activeProject(); as proj) {
      <!-- Metadata & Version History -->
      <div class="row g-3">
        <div class="col-12 col-lg-7">
          <div class="fp-card">
            <div class="fp-card-header">
              <h2 class="fp-section-title">Edit Project Metadata</h2>
            </div>
            <div class="fp-card-body">
              <div class="row g-3">
                <div class="col-12 col-md-8">
                  <label class="fp-label">Project Name</label>
                  <input type="text" class="fp-input" [(ngModel)]="editForm.name" aria-label="Project name" />
                </div>
                <div class="col-12 col-md-4">
                  <label class="fp-label">Owner</label>
                  <input type="text" class="fp-input" [(ngModel)]="editForm.owner" aria-label="Project owner" />
                </div>
                <div class="col-12 col-md-4">
                  <label class="fp-label">Category</label>
                  <select class="fp-select" [(ngModel)]="editForm.category" aria-label="Project category">
                    <option value="Software Development">Software Development</option>
                    <option value="Business Process Implementation">Business Process Implementation</option>
                    <option value="Product Launch">Product Launch</option>
                    <option value="Infrastructure Deployment">Infrastructure Deployment</option>
                    <option value="General Project">General Project</option>
                  </select>
                </div>
                <div class="col-6 col-md-4">
                  <label class="fp-label">Status</label>
                  <select class="fp-select" [(ngModel)]="editForm.status" aria-label="Project status">
                    <option value="planning">Planning</option>
                    <option value="active">Active</option>
                    <option value="delayed">Delayed</option>
                    <option value="on-hold">On Hold</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>
                <div class="col-6 col-md-4">
                  <label class="fp-label">Priority</label>
                  <select class="fp-select" [(ngModel)]="editForm.priority" aria-label="Project priority">
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
                <div class="col-6">
                  <label class="fp-label">Start Date</label>
                  <input type="date" class="fp-input" [(ngModel)]="editForm.startDate" aria-label="Project start date" />
                </div>
                <div class="col-6">
                  <label class="fp-label">Target Completion Date</label>
                  <input type="date" class="fp-input" [(ngModel)]="editForm.targetCompletionDate" aria-label="Target completion date" />
                </div>
                <div class="col-12">
                  <label class="fp-label">Tags (comma separated)</label>
                  <input type="text" class="fp-input" [(ngModel)]="editForm.tagsCsv" aria-label="Project tags, separated by commas" />
                </div>
                <div class="col-12">
                  <label class="fp-label">Description</label>
                  <textarea class="fp-textarea" [(ngModel)]="editForm.description"></textarea>
                </div>
                <div class="col-12 d-flex justify-content-between pt-2">
                  <button type="button" class="fp-btn" (click)="exportService.exportProjectJson(proj)">
                    <app-icon name="download" [size]="14" />
                    <span>Export Project JSON</span>
                  </button>
                  <button type="button" class="fp-btn fp-btn-primary" (click)="saveMetadata()">
                    <app-icon name="save" [size]="14" />
                    <span>Save Project Details</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="col-12 col-lg-5">
          <div class="fp-card">
            <div class="fp-card-header">
              <div>
                <h2 class="fp-section-title">Local Version History</h2>
                <p class="fp-subtitle">Restore earlier IndexedDB snapshots at any time</p>
              </div>
            </div>
            <div class="fp-card-body">
              <div class="d-flex gap-2 mb-3">
                <input type="text" class="fp-input" [(ngModel)]="snapshotLabel" placeholder="Snapshot label (e.g., Pre-replan)..." aria-label="Snapshot label" />
                <button type="button" class="fp-btn fp-btn-primary" (click)="saveVersionSnapshot()">Capture</button>
              </div>

              @if (state.activeProjectVersions().length === 0) {
                <p style="font-size: 12.5px; color: var(--fp-text-secondary)">No snapshots recorded yet.</p>
              } @else {
                <div class="d-flex flex-column gap-2">
                  @for (ver of state.activeProjectVersions(); track ver.id) {
                    <div class="p-2 rounded border d-flex align-items-center justify-content-between gap-2" style="border-color: var(--fp-border) !important">
                      <div>
                        <div class="fw-semibold" style="font-size: 12.5px">v{{ ver.versionNumber }} — {{ ver.label }}</div>
                        <div style="font-size: 11px; color: var(--fp-text-secondary)">{{ ver.createdAt.slice(0, 16).replace('T', ' ') }}</div>
                      </div>
                      <button type="button" class="fp-btn fp-btn-sm fp-btn-soft" (click)="confirmRestoreVersion(ver.id, ver.label)">
                        Restore
                      </button>
                    </div>
                  }
                </div>
              }
            </div>
          </div>
        </div>
      </div>
      }
    }
  `,
})
export class ProjectsComponent {
  readonly state = inject(ProjectStateService);
  readonly exportService = inject(ExportService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  readonly activeTab = signal<'portfolio' | 'wbs' | 'milestones' | 'metadata'>('portfolio');
  readonly activeProject = this.state.activeProject;

  filterText = '';
  statusFilter = 'all';
  sortBy: 'updated' | 'name' | 'target' = 'updated';

  newPhaseName = '';
  newTask = {
    name: '',
    phaseId: '',
    priority: 'medium' as PriorityLevel,
    startDate: format(new Date(), 'yyyy-MM-dd'),
    durationDays: 5,
    resourceId: '',
  };

  newMilestoneName = '';
  newMilestoneDate = format(addDays(new Date(), 14), 'yyyy-MM-dd');
  newDeliverableName = '';
  snapshotLabel = '';

  editForm = {
    name: '',
    owner: '',
    category: 'General Project' as ProjectCategory,
    status: 'active' as ProjectStatus,
    priority: 'medium' as PriorityLevel,
    startDate: '',
    targetCompletionDate: '',
    tagsCsv: '',
    description: '',
  };

  readonly filteredProjects = computed(() => {
    const q = this.filterText.trim().toLowerCase();
    const list = this.state.projects().filter((p) => {
      if (this.statusFilter !== 'all' && p.status !== this.statusFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.owner.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      if (this.sortBy === 'name') return a.name.localeCompare(b.name);
      if (this.sortBy === 'target') return a.targetCompletionDate.localeCompare(b.targetCompletionDate);
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  });

  selectAndInspectWbs(projectId: string): void {
    this.state.selectProject(projectId);
    this.activeTab.set('wbs');
  }

  async openCanvas(projectId: string): Promise<void> {
    this.state.selectProject(projectId);
    await this.router.navigate(['/visual-workspace']);
  }

  async confirmDeleteProject(project: Project): Promise<void> {
    const ok = await this.dialog.confirm({
      title: 'Delete Project Permanently',
      message: `Are you sure you want to delete "${project.name}" and all of its scenarios and snapshots from local IndexedDB storage? This cannot be undone.`,
      confirmLabel: 'Delete Project',
      danger: true,
    });
    if (ok) {
      await this.state.deleteProject(project.id);
    }
  }

  async addPhase(): Promise<void> {
    const proj = this.activeProject();
    if (!proj || !this.newPhaseName.trim()) return;
    const ph: ProjectPhase = {
      id: uuidv4(),
      name: this.newPhaseName.trim(),
      description: '',
      order: proj.phases.length + 1,
      startDate: proj.startDate,
      endDate: proj.targetCompletionDate,
      color: ['#4F0606', '#4776A8', '#D18B28', '#26845B'][proj.phases.length % 4],
      completionPercentage: 0,
    };
    this.newPhaseName = '';
    await this.state.updateProject(proj.id, (curr) => ({
      ...curr,
      phases: [...curr.phases, ph],
    }));
  }

  async removePhase(phaseId: string): Promise<void> {
    const proj = this.activeProject();
    if (!proj) return;
    await this.state.updateProject(proj.id, (curr) => ({
      ...curr,
      phases: curr.phases.filter((p) => p.id !== phaseId),
      tasks: curr.tasks.map((t) => (t.phaseId === phaseId ? { ...t, phaseId: undefined } : t)),
    }));
  }

  async addTask(): Promise<void> {
    const proj = this.activeProject();
    if (!proj || !this.newTask.name.trim()) return;
    const dur = Math.max(1, Math.round(this.newTask.durationDays || 5));
    const start = this.newTask.startDate || proj.startDate;
    const due = format(addDays(new Date(start), dur), 'yyyy-MM-dd');

    const task: ProjectTask = {
      id: uuidv4(),
      phaseId: this.newTask.phaseId || undefined,
      wbsCode: `${proj.phases.findIndex((p) => p.id === this.newTask.phaseId) + 1 || 1}.${proj.tasks.length + 1}`,
      name: this.newTask.name.trim(),
      description: '',
      status: 'todo',
      priority: this.newTask.priority,
      startDate: start,
      dueDate: due,
      durationDays: dur,
      assignedResourceIds: this.newTask.resourceId ? [this.newTask.resourceId] : [],
      allocationPercent: 60,
      completionPercentage: 0,
    };

    this.newTask.name = '';
    await this.state.updateProject(proj.id, (curr) => ({
      ...curr,
      tasks: [...curr.tasks, task],
    }));
    this.toast.success('Task Added', task.name);
  }

  async patchTask(taskId: string, patch: Partial<ProjectTask>): Promise<void> {
    const proj = this.activeProject();
    if (!proj) return;
    await this.state.updateProject(proj.id, (curr) => ({
      ...curr,
      tasks: curr.tasks.map((t) => (t.id === taskId ? { ...t, ...patch } : t)),
    }));
  }

  async onTaskStatusChange(task: ProjectTask, status: TaskStatus): Promise<void> {
    const completionPercentage =
      status === 'completed' ? 100 : status === 'todo' ? 0 : Math.max(25, task.completionPercentage);
    await this.patchTask(task.id, { status, completionPercentage });
  }

  async removeTask(taskId: string): Promise<void> {
    const proj = this.activeProject();
    if (!proj) return;
    await this.state.updateProject(proj.id, (curr) => ({
      ...curr,
      tasks: curr.tasks.filter((t) => t.id !== taskId),
      dependencies: curr.dependencies.filter((d) => d.sourceId !== taskId && d.targetId !== taskId),
    }));
  }

  async addMilestone(): Promise<void> {
    const proj = this.activeProject();
    if (!proj || !this.newMilestoneName.trim()) return;
    const ms: ProjectMilestone = {
      id: uuidv4(),
      name: this.newMilestoneName.trim(),
      description: '',
      targetDate: this.newMilestoneDate || proj.targetCompletionDate,
      completed: false,
      linkedTaskIds: [],
    };
    this.newMilestoneName = '';
    await this.state.updateProject(proj.id, (curr) => ({
      ...curr,
      milestones: [...curr.milestones, ms],
    }));
  }

  async toggleMilestone(ms: ProjectMilestone): Promise<void> {
    const proj = this.activeProject();
    if (!proj) return;
    const nextCompleted = !ms.completed;
    await this.state.updateProject(proj.id, (curr) => ({
      ...curr,
      milestones: curr.milestones.map((m) =>
        m.id === ms.id
          ? {
              ...m,
              completed: nextCompleted,
              completedDate: nextCompleted ? format(new Date(), 'yyyy-MM-dd') : undefined,
            }
          : m
      ),
    }));
  }

  async removeMilestone(msId: string): Promise<void> {
    const proj = this.activeProject();
    if (!proj) return;
    await this.state.updateProject(proj.id, (curr) => ({
      ...curr,
      milestones: curr.milestones.filter((m) => m.id !== msId),
    }));
  }

  async addDeliverable(): Promise<void> {
    const proj = this.activeProject();
    if (!proj || !this.newDeliverableName.trim()) return;
    const del: ProjectDeliverable = {
      id: uuidv4(),
      name: this.newDeliverableName.trim(),
      description: '',
      dueDate: proj.targetCompletionDate,
      status: 'draft',
      linkedTaskIds: [],
    };
    this.newDeliverableName = '';
    await this.state.updateProject(proj.id, (curr) => ({
      ...curr,
      deliverables: [...curr.deliverables, del],
    }));
  }

  async updateDeliverableStatus(id: string, status: ProjectDeliverable['status']): Promise<void> {
    const proj = this.activeProject();
    if (!proj) return;
    await this.state.updateProject(proj.id, (curr) => ({
      ...curr,
      deliverables: curr.deliverables.map((d) => (d.id === id ? { ...d, status } : d)),
    }));
  }

  loadEditForm(): void {
    const p = this.activeProject();
    if (!p) return;
    this.editForm = {
      name: p.name,
      owner: p.owner,
      category: p.category,
      status: p.status,
      priority: p.priority,
      startDate: p.startDate,
      targetCompletionDate: p.targetCompletionDate,
      tagsCsv: p.tags.join(', '),
      description: p.description,
    };
  }

  async saveMetadata(): Promise<void> {
    const p = this.activeProject();
    if (!p || !this.editForm.name.trim()) return;
    await this.state.updateProject(p.id, (curr) => ({
      ...curr,
      name: this.editForm.name.trim(),
      owner: this.editForm.owner.trim() || 'Project Lead',
      category: this.editForm.category,
      status: this.editForm.status,
      priority: this.editForm.priority,
      startDate: this.editForm.startDate,
      targetCompletionDate: this.editForm.targetCompletionDate,
      tags: this.editForm.tagsCsv
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      description: this.editForm.description,
    }));
    this.toast.success('Project Metadata Saved');
  }

  async saveVersionSnapshot(): Promise<void> {
    const p = this.activeProject();
    if (!p) return;
    await this.state.createVersionSnapshot(
      p.id,
      this.snapshotLabel || `Manual checkpoint (${p.tasks.length} tasks)`
    );
    this.snapshotLabel = '';
    this.toast.success('Snapshot Captured', 'Saved to IndexedDB version history.');
  }

  async confirmRestoreVersion(versionId: string, label: string): Promise<void> {
    const ok = await this.dialog.confirm({
      title: 'Restore Version Snapshot',
      message: `Restore active project state to "${label}"? Current state will be pushed to the Undo stack.`,
      confirmLabel: 'Restore Snapshot',
    });
    if (ok) {
      await this.state.restoreVersionSnapshot(versionId);
      this.loadEditForm();
    }
  }
}
