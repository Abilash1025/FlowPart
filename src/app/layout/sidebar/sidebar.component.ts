import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { PreferencesService } from '../../core/services/preferences.service';
import { ProjectStateService } from '../../core/services/project-state.service';
import { IconComponent } from '../../shared/components/icon/icon.component';

interface NavItem {
  label: string;
  route: string;
  icon: string;
  group: 'Overview' | 'Modelling & Planning' | 'Intelligence & Analytics' | 'System';
}

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside class="fp-sidebar" [class.collapsed]="collapsed()">
      <div class="fp-brand-header">
        <a routerLink="/dashboard" class="fp-brand-link" title="FlowPart Intelligence & Planning Platform">
          <div class="fp-brand-mark" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <rect x="2.5" y="3" width="7" height="7" rx="2" fill="#FFFFFF" />
              <rect x="14.5" y="3" width="7" height="7" rx="2" fill="#FFFFFF" fill-opacity="0.72" />
              <rect x="8.5" y="14" width="7" height="7" rx="2" fill="#FFFFFF" />
              <path d="M9.5 6.5H14.5M6 10V15.5C6 16.6 6.9 17.5 8 17.5H8.5M18 10V15.5C18 16.6 17.1 17.5 16 17.5H15.5" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"/>
            </svg>
          </div>
          @if (!collapsed()) {
            <div class="fp-brand-text">
              <span class="fp-brand-name">FlowPart</span>
              <span class="fp-brand-tag">Project Intelligence</span>
            </div>
          }
        </a>

        <button
          type="button"
          class="fp-collapse-btn"
          (click)="prefs.toggleSidebar()"
          [title]="collapsed() ? 'Expand sidebar' : 'Collapse sidebar'"
          aria-label="Toggle sidebar"
        >
          <app-icon [name]="collapsed() ? 'panel-left-open' : 'panel-left-close'" [size]="16" />
        </button>
      </div>

      <nav class="fp-nav-scroll" aria-label="Primary Navigation">
        @for (grp of navGroups; track grp) {
          @if (!collapsed()) {
            <div class="fp-nav-group-label">{{ grp }}</div>
          }
          @for (item of itemsForGroup(grp); track item.route) {
            <a
              [routerLink]="item.route"
              routerLinkActive="active"
              class="fp-nav-item"
              [title]="item.label"
            >
              <app-icon [name]="item.icon" [size]="17" />
              @if (!collapsed()) {
                <span class="fp-nav-label">{{ item.label }}</span>
              }
            </a>
          }
        }
      </nav>

      <div class="fp-sidebar-footer">
        @if (!collapsed()) {
          <div class="fp-storage-box">
            <div class="d-flex align-items-center justify-content-between mb-1">
              <span class="d-inline-flex align-items-center gap-1 fw-semibold" style="font-size: 11.5px; color: var(--fp-text-primary)">
                <span class="fp-status-dot"></span>
                Local IndexedDB
              </span>
              <span style="font-size: 11px; color: var(--fp-text-secondary)">{{ formattedStorage() }}</span>
            </div>
            <div style="font-size: 11px; color: var(--fp-text-secondary)">
              Browser-only • No cloud sync
            </div>
          </div>
          <div class="d-flex align-items-center justify-content-between px-1 pt-2">
            <span style="font-size: 11px; color: var(--fp-text-muted)">FlowPart v1.0.0</span>
            <a routerLink="/settings" class="fp-footer-shortcut" title="Storage & Settings">
              <app-icon name="settings" [size]="14" />
              <span>Settings</span>
            </a>
          </div>
        } @else {
          <a routerLink="/settings" class="fp-nav-item justify-content-center" title="Local Storage ({{ formattedStorage() }}) & Settings">
            <app-icon name="hard-drive" [size]="17" />
          </a>
        }
      </div>
    </aside>
  `,
  styles: [
    `
      .fp-sidebar {
        width: 248px;
        height: 100vh;
        position: sticky;
        top: 0;
        background: var(--fp-bg-sidebar);
        border-right: 1px solid var(--fp-border);
        display: flex;
        flex-direction: column;
        transition: width 0.18s ease;
        flex-shrink: 0;
        z-index: 40;
      }
      .fp-sidebar.collapsed {
        width: 66px;
      }
      .fp-brand-header {
        height: 58px;
        padding: 0 12px 0 14px;
        border-bottom: 1px solid var(--fp-border);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
      }
      .fp-sidebar.collapsed .fp-brand-header {
        padding: 0 8px;
        justify-content: center;
      }
      .fp-brand-link {
        display: flex;
        align-items: center;
        gap: 10px;
        text-decoration: none;
        min-width: 0;
      }
      .fp-brand-mark {
        width: 34px;
        height: 34px;
        border-radius: 9px;
        background: var(--fp-primary);
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        box-shadow: 0 2px 6px rgba(79, 6, 6, 0.22);
      }
      .fp-brand-text {
        display: flex;
        flex-direction: column;
        line-height: 1.15;
      }
      .fp-brand-name {
        font-size: 15.5px;
        font-weight: 700;
        color: var(--fp-text-primary);
        letter-spacing: -0.02em;
      }
      .fp-brand-tag {
        font-size: 10.5px;
        font-weight: 500;
        color: var(--fp-text-secondary);
      }
      .fp-collapse-btn {
        border: 1px solid transparent;
        background: transparent;
        color: var(--fp-text-secondary);
        width: 28px;
        height: 28px;
        border-radius: 7px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
      }
      .fp-collapse-btn:hover {
        background: var(--fp-bg-main);
        border-color: var(--fp-border);
        color: var(--fp-text-primary);
      }
      .fp-sidebar.collapsed .fp-brand-link {
        display: none;
      }
      .fp-nav-scroll {
        flex: 1;
        overflow-y: auto;
        padding: 10px 10px;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .fp-nav-group-label {
        font-size: 10.5px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: var(--fp-text-muted);
        padding: 10px 10px 4px;
      }
      .fp-nav-item {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 8px 10px;
        border-radius: 8px;
        color: var(--fp-text-secondary);
        font-size: 13px;
        font-weight: 500;
        text-decoration: none;
        transition: background-color 0.12s ease, color 0.12s ease;
      }
      .fp-sidebar.collapsed .fp-nav-item {
        justify-content: center;
        padding: 9px 0;
      }
      .fp-nav-item:hover {
        background: var(--fp-bg-main);
        color: var(--fp-text-primary);
      }
      .fp-nav-item.active {
        background: var(--fp-primary-soft);
        color: var(--fp-primary);
        font-weight: 600;
      }
      .fp-sidebar-footer {
        padding: 10px 12px 12px;
        border-top: 1px solid var(--fp-border);
      }
      .fp-storage-box {
        background: var(--fp-bg-main);
        border: 1px solid var(--fp-border);
        border-radius: 8px;
        padding: 8px 10px;
      }
      .fp-status-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: var(--fp-success);
        display: inline-block;
      }
      .fp-footer-shortcut {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 11.5px;
        color: var(--fp-text-secondary);
      }
      .fp-footer-shortcut:hover {
        color: var(--fp-primary);
      }
    `,
  ],
})
export class SidebarComponent {
  readonly prefs = inject(PreferencesService);
  readonly state = inject(ProjectStateService);

  readonly collapsed = computed(() => this.prefs.prefs().sidebarCollapsed);

  readonly navGroups: NavItem['group'][] = [
    'Overview',
    'Modelling & Planning',
    'Intelligence & Analytics',
    'System',
  ];

  private readonly navItems: NavItem[] = [
    { label: 'Dashboard', route: '/dashboard', icon: 'layout-dashboard', group: 'Overview' },
    { label: 'Projects', route: '/projects', icon: 'folder-kanban', group: 'Overview' },
    { label: 'Visual Workspace', route: '/visual-workspace', icon: 'network', group: 'Modelling & Planning' },
    { label: 'Lifecycle Manager', route: '/lifecycle-manager', icon: 'git-commit-horizontal', group: 'Modelling & Planning' },
    { label: 'Timeline Planner', route: '/timeline-planner', icon: 'gantt-chart', group: 'Modelling & Planning' },
    { label: 'Dependency Explorer', route: '/dependency-explorer', icon: 'git-branch', group: 'Intelligence & Analytics' },
    { label: 'Scenario Lab', route: '/scenario-lab', icon: 'flask-conical', group: 'Intelligence & Analytics' },
    { label: 'Resource Planner', route: '/resource-planner', icon: 'users', group: 'Intelligence & Analytics' },
    { label: 'Risk Analysis', route: '/risk-analysis', icon: 'shield-alert', group: 'Intelligence & Analytics' },
    { label: 'Process Intelligence', route: '/process-intelligence', icon: 'activity', group: 'Intelligence & Analytics' },
    { label: 'Reports', route: '/reports', icon: 'file-bar-chart-2', group: 'System' },
    { label: 'Settings', route: '/settings', icon: 'settings', group: 'System' },
  ];

  itemsForGroup(group: NavItem['group']): NavItem[] {
    return this.navItems.filter((i) => i.group === group);
  }

  readonly formattedStorage = computed(() => {
    const bytes = this.state.storageBytesUsed();
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  });
}
