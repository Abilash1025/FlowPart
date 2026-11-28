import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { format } from 'date-fns';
import { PriorityLevel } from '../../../core/models/project.model';
import { PreferencesService } from '../../../core/services/preferences.service';
import { ProjectStateService } from '../../../core/services/project-state.service';
import {
  PROJECT_TEMPLATES,
  ProjectTemplateMeta,
} from '../../../core/utilities/project-templates.util';
import { IconComponent } from '../icon/icon.component';

type TemplateTab = 'student' | 'work' | 'project';

@Component({
  selector: 'app-create-project-modal',
  standalone: true,
  imports: [FormsModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (state.createProjectModalOpen()) {
      <div class="fp-modal-backdrop" (click)="state.closeCreateProjectModal()" role="dialog" aria-modal="true">
        <div class="fp-modal fp-modal-lg" (click)="$event.stopPropagation()">
          <div class="fp-modal-header">
            <div>
              <h3 class="fp-section-title" style="font-size: 16px">Create a project</h3>
              <p class="fp-subtitle">Pick a ready-made plan or start blank. Everything is saved in your browser.</p>
            </div>
            <button type="button" class="fp-btn fp-btn-icon" (click)="state.closeCreateProjectModal()" aria-label="Close">
              <app-icon name="x" [size]="16" />
            </button>
          </div>

          <div class="fp-modal-body">
            <label class="fp-label mb-2">1. Choose a starting point</label>
            <div class="fp-tabs mb-3" role="tablist" aria-label="Template groups">
              @for (t of tabs; track t.id) {
                <button type="button" role="tab" class="fp-tab" [class.active]="tab() === t.id" [attr.aria-selected]="tab() === t.id" (click)="setTab(t.id)">{{ t.label }}</button>
              }
            </div>
            <div class="row g-2 mb-4">
              @for (tpl of visibleTemplates(); track tpl.id) {
                <div class="col-12 col-md-6">
                  <button
                    type="button"
                    class="fp-tpl-card text-start w-100"
                    [class.selected]="selectedTemplateId() === tpl.id"
                    (click)="selectTemplate(tpl)"
                  >
                    <div class="d-flex align-items-center justify-content-between mb-1">
                      <div class="d-flex align-items-center gap-2">
                        <span class="fp-tpl-icon">
                          <app-icon [name]="tpl.icon" [size]="16" />
                        </span>
                        <span class="fw-semibold" style="font-size: 13px; color: var(--fp-text-primary)">
                          {{ tpl.name }}
                        </span>
                      </div>
                      @if (selectedTemplateId() === tpl.id) {
                        <span class="fp-badge fp-badge-primary">Selected</span>
                      }
                    </div>
                    <p class="m-0 mb-2" style="font-size: 12px; color: var(--fp-text-secondary); line-height: 1.45">
                      {{ tpl.summary }}
                    </p>
                    <div class="d-flex flex-wrap gap-1">
                      @for (h of tpl.highlights; track h) {
                        <span class="fp-badge fp-badge-neutral" style="font-size: 10.5px">{{ h }}</span>
                      }
                    </div>
                  </button>
                </div>
              }
            </div>

            <label class="fp-label mb-2">2. Details</label>
            <div class="row g-3">
              <div class="col-12 col-md-7">
                <label class="fp-label">Name</label>
                <input
                  type="text"
                  class="fp-input"
                  [(ngModel)]="projectName"
                  placeholder="Leave blank to use the template name"
                />
              </div>
              <div class="col-12 col-md-5">
                <label class="fp-label">Your name</label>
                <input
                  type="text"
                  class="fp-input"
                  [(ngModel)]="owner"
                  placeholder="Optional"
                />
              </div>
              <div class="col-12 col-md-6">
                <label class="fp-label">Starts on</label>
                <input type="date" class="fp-input" [(ngModel)]="startDate" />
              </div>
              <div class="col-12 col-md-6">
                <label class="fp-label">Priority</label>
                <select class="fp-select" [(ngModel)]="priority">
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
              <div class="col-12">
                <label class="fp-label">Notes (optional)</label>
                <textarea
                  class="fp-textarea"
                  style="min-height: 62px"
                  [(ngModel)]="description"
                  placeholder="What is this project about?"
                ></textarea>
              </div>
            </div>
          </div>

          <div class="fp-modal-footer justify-content-between">
            <div class="d-flex align-items-center gap-2" style="font-size: 12px; color: var(--fp-text-secondary)">
              <app-icon name="hard-drive" [size]="14" />
              <span>Saved in this browser only</span>
            </div>
            <div class="d-flex align-items-center gap-2">
              <button type="button" class="fp-btn" (click)="state.closeCreateProjectModal()">
                Cancel
              </button>
              <button
                type="button"
                class="fp-btn fp-btn-primary"
                [disabled]="creating()"
                (click)="submitCreate('workspace')"
              >
                <app-icon name="plus" [size]="15" />
                <span>Create project</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    }
  `,
  styles: [
    `
      .fp-tpl-card {
        background: var(--fp-bg-main);
        border: 1px solid var(--fp-border);
        border-radius: var(--fp-radius-md);
        padding: 12px;
        cursor: pointer;
        transition: border-color 0.14s ease, background-color 0.14s ease, box-shadow 0.14s ease;
      }
      .fp-tpl-card:hover {
        border-color: var(--fp-primary-border);
        background: var(--fp-bg-hover);
      }
      .fp-tpl-card.selected {
        border-color: var(--fp-primary);
        background: rgba(79, 6, 6, 0.03);
        box-shadow: 0 0 0 1px var(--fp-primary);
      }
      .fp-tpl-icon {
        width: 28px;
        height: 28px;
        border-radius: 7px;
        background: var(--fp-primary-soft);
        color: var(--fp-primary);
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
    `,
  ],
})
export class CreateProjectModalComponent {
  readonly state = inject(ProjectStateService);
  private readonly router = inject(Router);

  private readonly prefs = inject(PreferencesService);

  readonly templates = PROJECT_TEMPLATES;
  readonly tabs: { id: TemplateTab; label: string }[] = [
    { id: 'student', label: 'For students' },
    { id: 'work', label: 'For work' },
    { id: 'project', label: 'Full projects' },
  ];
  readonly tab = signal<TemplateTab>('student');
  readonly visibleTemplates = computed(() =>
    this.templates.filter((t) =>
      this.tab() === 'project' ? t.audience === 'project' || t.audience === 'blank' : t.audience === this.tab()
    )
  );
  readonly selectedTemplateId = signal<string>('student-assignment');
  readonly creating = signal<boolean>(false);

  projectName = '';
  owner = '';
  startDate = format(new Date(), 'yyyy-MM-dd');
  priority: PriorityLevel = 'high';
  description = '';

  constructor() {
    // Every time the dialog opens, start on the tab and template that suit the person (or the one requested).
    effect(() => {
      if (!this.state.createProjectModalOpen()) return;
      const requested = this.state.createProjectPreselect();
      untracked(() => this.applyOpenState(requested));
    });
  }

  setTab(tab: TemplateTab): void {
    this.tab.set(tab);
    const first = this.visibleTemplates()[0];
    if (first && !this.visibleTemplates().some((t) => t.id === this.selectedTemplateId())) {
      this.selectedTemplateId.set(first.id);
    }
  }

  private applyOpenState(requested: string | null): void {
    const meta = requested ? this.templates.find((t) => t.id === requested) : undefined;
    if (meta) {
      this.tab.set(meta.audience === 'student' || meta.audience === 'work' ? meta.audience : 'project');
      this.selectedTemplateId.set(meta.id);
      return;
    }
    const audience = this.prefs.prefs().audience;
    const tab: TemplateTab = audience === 'work' ? 'work' : audience === 'manager' ? 'project' : 'student';
    this.tab.set(tab);
    this.selectedTemplateId.set(
      tab === 'work' ? 'work-weekly-plan' : tab === 'project' ? 'general-project' : 'student-assignment'
    );
  }

  selectTemplate(tpl: ProjectTemplateMeta): void {
    this.selectedTemplateId.set(tpl.id);
  }

  async submitCreate(openTarget: 'workspace' | 'dashboard'): Promise<void> {
    this.creating.set(true);
    try {
      await this.state.createFromTemplate(this.selectedTemplateId(), {
        name: this.projectName || undefined,
        description: this.description || undefined,
        owner: this.owner || undefined,
        startDate: this.startDate || undefined,
        priority: this.priority,
      });
      this.projectName = '';
      this.description = '';
      this.state.closeCreateProjectModal();
      if (openTarget === 'workspace') {
        // Full projects open their diagram; everything else opens the task list.
        const opensDiagram = this.tab() === 'project';
        await this.router.navigate([opensDiagram ? '/visual-workspace' : '/my-tasks']);
      }
    } finally {
      this.creating.set(false);
    }
  }
}
