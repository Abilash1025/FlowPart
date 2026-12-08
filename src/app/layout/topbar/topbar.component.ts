import {
  ChangeDetectionStrategy,
  Component,
  computed,
  HostListener,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { ExportService } from '../../core/services/export.service';
import { LayoutStateService } from '../../core/services/layout-state.service';
import { HelpService } from '../../core/services/help.service';
import {
  ProjectStateService,
  SearchHit,
} from '../../core/services/project-state.service';
import { IconComponent } from '../../shared/components/icon/icon.component';

const ROUTE_TITLES: Record<string, string> = {
  '/today': 'Today',
  '/my-tasks': 'My Tasks',
  '/more': 'More',
  '/dashboard': 'Dashboard',
  '/projects': 'Projects and Tasks',
  '/visual-workspace': 'Visual Workspace',
  '/lifecycle-manager': 'Lifecycle Manager',
  '/timeline-planner': 'Timeline Planner',
  '/dependency-explorer': 'Dependency Explorer',
  '/scenario-lab': 'Scenario Lab',
  '/resource-planner': 'Resource Planner',
  '/risk-analysis': 'Risk Analysis',
  '/process-intelligence': 'Process Intelligence',
  '/reports': 'Reports and Backups',
  '/help': 'How it works',
  '/settings': 'Settings',
};

@Component({
  selector: 'app-topbar',
  standalone: true,
  imports: [FormsModule, RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="fp-topbar">
      <div class="fp-topbar-left">
        <!-- Menu button: only on small screens, where the sidebar slides in -->
        <button
          type="button"
          class="fp-btn fp-btn-icon fp-menu-toggle"
          (click)="layout.toggleMobileNav()"
          [attr.aria-expanded]="layout.mobileNavOpen()"
          [attr.aria-label]="layout.mobileNavOpen() ? 'Close menu' : 'Open menu'"
        >
          <app-icon [name]="layout.mobileNavOpen() ? 'x' : 'menu'" [size]="18" />
        </button>

        <!-- Breadcrumb -->
        <nav class="fp-breadcrumb" aria-label="Breadcrumb">
          <a routerLink="/dashboard" class="fp-crumb-root">FlowPart</a>
          <app-icon name="chevron-right" [size]="14" />
          <span class="fp-crumb-current">{{ currentSectionTitle() }}</span>
        </nav>

        <div class="fp-divider"></div>

        <!-- Current Project Selector -->
        <div class="fp-project-switcher">
          <app-icon name="folder" [size]="15" style="color: var(--fp-primary)" />
          @if (state.projects().length > 0) {
            <select
              class="fp-project-select"
              [ngModel]="state.activeProject()?.id"
              (ngModelChange)="state.selectProject($event)"
              aria-label="Select active project"
            >
              @for (p of state.projects(); track p.id) {
                <option [value]="p.id">
                  {{ p.name }}{{ p.status === 'archived' ? ' (Archived)' : '' }}
                </option>
              }
            </select>
          } @else {
            <span style="font-size: 12.5px; color: var(--fp-text-secondary)">No projects yet</span>
          }
          <button
            type="button"
            class="fp-btn fp-btn-sm fp-btn-soft"
            (click)="state.openCreateProjectModal()"
            title="Create new project"
          >
            <app-icon name="plus" [size]="14" />
            <span class="d-none d-xl-inline">New</span>
          </button>
        </div>
      </div>

      <!-- Search sits as its own child so phones can put it on a second full-width row. -->
      <div class="fp-search-wrap">
        <app-icon name="search" [size]="14" class="fp-search-icon" />
        <input
          type="search"
          class="fp-search-input"
          placeholder="Search projects, tasks, risks..."
          [(ngModel)]="searchQuery"
          (focus)="searchFocused.set(true)"
          (input)="onSearchInput()"
          aria-label="Global local search"
        />
        @if (searchFocused() && searchQuery.trim().length > 0) {
          <div class="fp-search-popover">
            @if (searchHits().length === 0) {
              <div class="p-3 text-center" style="font-size: 12.5px; color: var(--fp-text-secondary)">
                No matching local entities for "{{ searchQuery }}"
              </div>
            } @else {
              @for (hit of searchHits(); track $index) {
                <button
                  type="button"
                  class="fp-search-hit"
                  (click)="openSearchHit(hit)"
                >
                  <span class="fp-badge fp-badge-primary" style="font-size: 10px">{{ hit.entityType }}</span>
                  <div class="flex-grow-1 text-start overflow-hidden">
                    <div class="text-truncate fw-semibold" style="font-size: 12.5px">{{ hit.title }}</div>
                    <div class="text-truncate" style="font-size: 11px; color: var(--fp-text-secondary)">{{ hit.subtitle }}</div>
                  </div>
                </button>
              }
            }
          </div>
        }
      </div>

      <div class="fp-topbar-right">
        <!-- Undo / Redo / save / export: desktop only. Phones use Reports from More. -->
        <div class="d-flex align-items-center gap-1 fp-topbar-desk-actions">
          <button
            type="button"
            class="fp-btn fp-btn-icon"
            [disabled]="!state.canUndo()"
            (click)="state.undo()"
            title="Undo last project change (Ctrl+Z)"
            aria-label="Undo"
          >
            <app-icon name="undo-2" [size]="15" />
          </button>
          <button
            type="button"
            class="fp-btn fp-btn-icon"
            [disabled]="!state.canRedo()"
            (click)="state.redo()"
            title="Redo change (Ctrl+Y)"
            aria-label="Redo"
          >
            <app-icon name="redo-2" [size]="15" />
          </button>
        </div>

        <div class="fp-save-pill fp-topbar-desk-actions" [attr.data-status]="state.saveStatus()" title="Automatic IndexedDB persistence">
          @if (state.saveStatus() === 'saving') {
            <app-icon name="loader" [size]="13" />
            <span class="d-none d-md-inline">Saving...</span>
          } @else if (state.saveStatus() === 'error') {
            <app-icon name="alert-circle" [size]="13" />
            <span class="d-none d-md-inline">Save Error</span>
          } @else {
            <app-icon name="check-circle-2" [size]="13" />
            <span class="d-none d-md-inline">Saved Locally</span>
          }
        </div>

        <div class="position-relative fp-topbar-desk-actions">
          <button
            type="button"
            class="fp-btn fp-btn-sm"
            (click)="exportOpen.set(!exportOpen())"
            aria-label="Export options"
          >
            <app-icon name="download" [size]="14" />
            <span class="d-none d-sm-inline">Export</span>
            <app-icon name="chevron-down" [size]="13" />
          </button>

          @if (exportOpen()) {
            <div class="fp-dropdown-menu">
              <div class="fp-dropdown-label">Active Project Exports</div>
              <button
                type="button"
                class="fp-dropdown-item"
                [disabled]="!state.activeProject()"
                (click)="exportPdf()"
              >
                <app-icon name="file-text" [size]="14" />
                <span>Executive Report (PDF)</span>
              </button>
              <button
                type="button"
                class="fp-dropdown-item"
                [disabled]="!state.activeProject()"
                (click)="exportProjectJson()"
              >
                <app-icon name="file-json" [size]="14" />
                <span>Project Model (JSON)</span>
              </button>
              <button
                type="button"
                class="fp-dropdown-item"
                [disabled]="!state.activeProject()"
                (click)="exportTasksCsv()"
              >
                <app-icon name="table" [size]="14" />
                <span>Schedule & CPM (CSV)</span>
              </button>
              <button
                type="button"
                class="fp-dropdown-item"
                [disabled]="!state.activeProject()"
                (click)="exportRisksCsv()"
              >
                <app-icon name="shield-alert" [size]="14" />
                <span>Risk Register (CSV)</span>
              </button>
              <div class="fp-dropdown-sep"></div>
              <button type="button" class="fp-dropdown-item" (click)="exportBackup()">
                <app-icon name="archive" [size]="14" />
                <span>Full Browser Backup (JSON)</span>
              </button>
            </div>
          }
        </div>

        <button
          type="button"
          class="fp-btn fp-btn-sm fp-btn-soft"
          (click)="helpService.open()"
          title="Quick guide for this page"
          aria-label="Open help for this page"
        >
          <app-icon name="circle-help" [size]="14" />
          <span class="d-none d-md-inline">Help</span>
        </button>

        <!-- User-independent Settings button -->
        <a
          routerLink="/settings"
          class="fp-btn fp-btn-icon"
          title="Workspace & Local Storage Settings"
          aria-label="Application Settings"
        >
          <app-icon name="sliders-horizontal" [size]="15" />
        </a>
      </div>
    </header>
  `,
  styles: [
    `
      .fp-topbar {
        height: 64px;
        margin: 12px 16px 0;
        border-radius: 18px;
        background: rgba(255, 255, 255, 0.86);
        backdrop-filter: blur(16px) saturate(1.4);
        border: 1px solid rgba(79, 6, 6, 0.09);
        box-shadow: 0 2px 4px rgba(41, 36, 36, 0.04), 0 14px 32px rgba(79, 6, 6, 0.08);
        padding: 0 18px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 14px;
        position: sticky;
        top: 12px;
        z-index: 35;
      }
      .fp-topbar-left,
      .fp-topbar-right {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .fp-topbar-left {
        flex: 1 1 auto;
        min-width: 0;
      }
      .fp-topbar-right {
        flex: 0 0 auto;
      }
      .fp-breadcrumb {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 13px;
        color: var(--fp-text-secondary);
        white-space: nowrap;
      }
      .fp-crumb-root {
        color: var(--fp-text-secondary);
        font-weight: 500;
      }
      .fp-crumb-root:hover {
        color: var(--fp-primary);
      }
      .fp-crumb-current {
        color: var(--fp-text-primary);
        font-weight: 800;
        letter-spacing: -0.01em;
      }
      .fp-divider {
        width: 1px;
        height: 20px;
        background: var(--fp-border);
      }
      .fp-project-switcher {
        display: flex;
        align-items: center;
        gap: 7px;
        white-space: nowrap;
      }
      .fp-project-select {
        border: 1px solid var(--fp-border);
        border-radius: 999px;
        background: var(--fp-bg-secondary);
        color: var(--fp-text-primary);
        font-size: 12.5px;
        font-weight: 700;
        padding: 6px 14px;
        max-width: 240px;
      }
      .fp-search-wrap {
        position: relative;
        width: 230px;
        flex: 0 0 auto;
      }
      .fp-menu-toggle {
        display: none;
      }
      @media (max-width: 992px) {
        .fp-breadcrumb {
          display: none;
        }
        .fp-divider {
          display: none;
        }
      }
      /* Phones: row 1 = menu + project + help; row 2 = search. Undo/export stay on desktop. */
      @media (max-width: 991.98px) {
        .fp-menu-toggle {
          display: inline-flex;
        }
        .fp-topbar {
          position: static;
          height: auto;
          display: grid;
          grid-template-columns: minmax(0, 1fr) auto;
          grid-template-areas:
            'left right'
            'search search';
          align-items: center;
          column-gap: 8px;
          row-gap: 8px;
          margin: 8px 10px 0;
          padding: 8px 10px;
          border-radius: 16px;
        }
        .fp-topbar-left {
          grid-area: left;
          min-width: 0;
          gap: 8px;
        }
        .fp-topbar-right {
          grid-area: right;
          gap: 6px;
        }
        .fp-search-wrap {
          grid-area: search;
          width: 100%;
          flex: none;
        }
        .fp-topbar-desk-actions {
          display: none !important;
        }
        .fp-project-switcher {
          flex: 1 1 auto;
          min-width: 0;
        }
        .fp-project-select {
          max-width: 100%;
          min-width: 0;
          flex: 1 1 auto;
        }
        .fp-search-input {
          min-height: 44px;
          font-size: 16px;
          padding: 10px 12px 10px 36px;
        }
        .fp-search-popover {
          left: 0;
          right: 0;
          width: auto;
          max-width: none;
        }
      }
      .fp-search-icon {
        position: absolute;
        left: 9px;
        top: 50%;
        transform: translateY(-50%);
        color: var(--fp-text-muted);
        pointer-events: none;
      }
      .fp-search-input {
        width: 100%;
        padding: 8px 12px 8px 32px;
        font-size: 12.5px;
        border: 1px solid var(--fp-border);
        border-radius: 999px;
        background: var(--fp-bg-secondary);
        color: var(--fp-text-primary);
      }
      .fp-search-input:focus {
        background: var(--fp-bg-main);
        box-shadow: var(--fp-shadow-focus);
      }
      .fp-search-popover {
        position: absolute;
        top: calc(100% + 6px);
        right: 0;
        width: 340px;
        max-height: 360px;
        overflow-y: auto;
        background: var(--fp-bg-main);
        border: 1px solid var(--fp-border);
        border-radius: 16px;
        box-shadow: var(--fp-shadow-elev-3);
        padding: 6px;
        z-index: 100;
      }
      .fp-search-hit {
        width: 100%;
        display: flex;
        align-items: center;
        gap: 9px;
        padding: 7px 8px;
        background: transparent;
        border: none;
        border-radius: 7px;
        cursor: pointer;
      }
      .fp-search-hit:hover {
        background: var(--fp-bg-hover);
      }
      .fp-save-pill {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-size: 11.5px;
        font-weight: 500;
        padding: 4px 9px;
        border-radius: 999px;
        background: var(--fp-success-soft);
        color: var(--fp-success);
        white-space: nowrap;
      }
      .fp-save-pill[data-status='saving'] {
        background: var(--fp-info-soft);
        color: var(--fp-info);
      }
      .fp-save-pill[data-status='error'] {
        background: var(--fp-danger-soft);
        color: var(--fp-danger);
      }
      .fp-dropdown-menu {
        position: absolute;
        right: 0;
        top: calc(100% + 6px);
        width: 235px;
        background: var(--fp-bg-main);
        border: 1px solid var(--fp-border);
        border-radius: 16px;
        box-shadow: var(--fp-shadow-elev-3);
        padding: 6px;
        z-index: 100;
      }
      .fp-dropdown-label {
        font-size: 10.5px;
        font-weight: 700;
        text-transform: uppercase;
        color: var(--fp-text-muted);
        padding: 5px 9px 4px;
      }
      .fp-dropdown-item {
        width: 100%;
        display: flex;
        align-items: center;
        gap: 9px;
        padding: 7px 9px;
        font-size: 12.5px;
        color: var(--fp-text-primary);
        background: transparent;
        border: none;
        border-radius: 7px;
        cursor: pointer;
        text-align: left;
      }
      .fp-dropdown-item:hover:not(:disabled) {
        background: var(--fp-bg-hover);
        color: var(--fp-primary);
      }
      .fp-dropdown-item:disabled {
        opacity: 0.45;
        cursor: not-allowed;
      }
      .fp-dropdown-sep {
        height: 1px;
        background: var(--fp-border);
        margin: 5px 0;
      }
    `,
  ],
})
export class TopbarComponent {
  readonly layout = inject(LayoutStateService);
  readonly state = inject(ProjectStateService);
  private readonly exportService = inject(ExportService);
  readonly helpService = inject(HelpService);
  private readonly router = inject(Router);

  searchQuery = '';
  readonly searchFocused = signal<boolean>(false);
  readonly searchHits = signal<SearchHit[]>([]);
  readonly exportOpen = signal<boolean>(false);

  private readonly currentUrl = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
      startWith(this.router.url)
    ),
    { initialValue: '/dashboard' }
  );

  readonly currentSectionTitle = computed(() => {
    const clean = (this.currentUrl() || '/dashboard').split('?')[0];
    return ROUTE_TITLES[clean] ?? 'Workspace';
  });

  onSearchInput(): void {
    this.searchHits.set(this.state.searchAll(this.searchQuery));
  }

  async openSearchHit(hit: SearchHit): Promise<void> {
    this.state.selectProject(hit.projectId);
    this.searchFocused.set(false);
    this.searchQuery = '';
    await this.router.navigate([hit.route]);
  }

  exportPdf(): void {
    const p = this.state.activeProject();
    if (p) this.exportService.exportProjectReportPdf(p);
    this.exportOpen.set(false);
  }

  exportProjectJson(): void {
    const p = this.state.activeProject();
    if (p) this.exportService.exportProjectJson(p);
    this.exportOpen.set(false);
  }

  exportTasksCsv(): void {
    const p = this.state.activeProject();
    if (p) this.exportService.exportTasksCsv(p);
    this.exportOpen.set(false);
  }

  exportRisksCsv(): void {
    const p = this.state.activeProject();
    if (p) this.exportService.exportRisksCsv(p);
    this.exportOpen.set(false);
  }

  exportBackup(): void {
    this.exportService.exportFullBackupJson(this.state.buildFullBackupBundle());
    this.exportOpen.set(false);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (!target?.closest('.fp-search-wrap')) {
      this.searchFocused.set(false);
    }
    if (!target?.closest('.position-relative')) {
      this.exportOpen.set(false);
    }
  }

  @HostListener('window:keydown', ['$event'])
  onGlobalKeydown(event: KeyboardEvent): void {
    const tag = (event.target as HTMLElement | null)?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !event.shiftKey) {
      event.preventDefault();
      void this.state.undo();
    } else if (
      ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') ||
      ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'z')
    ) {
      event.preventDefault();
      void this.state.redo();
    }
  }
}
