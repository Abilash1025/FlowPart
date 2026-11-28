import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ExperienceMode } from '../../core/models/project.model';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { PreferencesService } from '../../core/services/preferences.service';
import { IconComponent } from '../../shared/components/icon/icon.component';

interface NavItem {
  label: string;
  route: string;
  icon: string;
  hint: string;
  group: NavGroup;
  /** Hidden in Simple mode. */
  advanced: boolean;
}

type NavGroup = 'Everyday' | 'Overview' | 'Plan' | 'Analyse' | 'Share & settings';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside class="fp-sidebar" [class.collapsed]="collapsed()">
      <div class="fp-brand-header">
        <a [routerLink]="home()" class="fp-brand-link" title="FlowPart: plan your work">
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
              <span class="fp-brand-tag">{{ tagline() }}</span>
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
        @for (grp of navGroups(); track grp) {
          @if (!collapsed()) {
            <div class="fp-nav-group-label">{{ grp }}</div>
          }
          @for (item of itemsForGroup(grp); track item.route) {
            <a
              [routerLink]="item.route"
              routerLinkActive="active"
              class="fp-nav-item"
              [title]="item.label + ' — ' + item.hint"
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
          <div class="fp-mode" role="group" aria-label="Choose how much to show">
            <button type="button" class="fp-mode-btn" [class.active]="mode() === 'simple'" [attr.aria-pressed]="mode() === 'simple'" (click)="setMode('simple')" title="Show only the everyday tools">Simple</button>
            <button type="button" class="fp-mode-btn" [class.active]="mode() === 'advanced'" [attr.aria-pressed]="mode() === 'advanced'" (click)="setMode('advanced')" title="Show every planning tool">Advanced</button>
          </div>
          <div class="d-flex align-items-center justify-content-between px-1 mt-2">
            <span style="font-size: 11px; color: var(--fp-text-muted)">FlowPart v1.1.0</span>
            <a routerLink="/settings" class="fp-footer-shortcut" title="Storage & Settings">
              <app-icon name="settings" [size]="14" />
              <span>Settings</span>
            </a>
          </div>
        } @else {
          <button type="button" class="fp-nav-item justify-content-center w-100 border-0 bg-transparent mb-1" (click)="setMode(mode() === 'simple' ? 'advanced' : 'simple')" [title]="mode() === 'simple' ? 'Simple mode. Click for Advanced' : 'Advanced mode. Click for Simple'">
            <app-icon [name]="mode() === 'simple' ? 'sun' : 'layout-dashboard'" [size]="17" />
          </button>
          <a routerLink="/settings" class="fp-nav-item justify-content-center" title="Settings">
            <app-icon name="settings" [size]="17" />
          </a>
        }
      </div>
    </aside>
  `,
  styles: [
    `
      .fp-sidebar {
        width: 262px;
        height: calc(100vh - 24px);
        position: sticky;
        top: 12px;
        margin: 12px 0 12px 12px;
        background: #FFFFFF;
        border: 1px solid rgba(79, 6, 6, 0.09);
        border-radius: 22px;
        box-shadow: 0 2px 4px rgba(41, 36, 36, 0.05), 0 22px 48px rgba(79, 6, 6, 0.12);
        display: flex;
        flex-direction: column;
        transition: width 0.22s var(--fp-ease);
        flex-shrink: 0;
        z-index: 40;
        overflow: hidden;
      }
      .fp-sidebar.collapsed {
        width: 74px;
      }
      .fp-brand-header {
        height: 72px;
        padding: 0 12px 0 16px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        position: relative;
      }
      .fp-sidebar.collapsed .fp-brand-header {
        padding: 0 8px;
        justify-content: center;
      }
      .fp-brand-link {
        display: flex;
        align-items: center;
        gap: 12px;
        text-decoration: none;
        min-width: 0;
      }
      .fp-brand-mark {
        width: 40px;
        height: 40px;
        border-radius: 13px;
        background: var(--fp-grad-primary);
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        box-shadow: 0 10px 22px rgba(79, 6, 6, 0.34), inset 0 1px 0 rgba(255, 255, 255, 0.28);
      }
      .fp-brand-text {
        display: flex;
        flex-direction: column;
        line-height: 1.1;
      }
      .fp-brand-name {
        font-size: 18px;
        font-weight: 800;
        color: var(--fp-text-primary);
        letter-spacing: -0.035em;
      }
      .fp-brand-tag {
        font-size: 10.5px;
        font-weight: 600;
        color: var(--fp-primary);
        letter-spacing: 0.04em;
        text-transform: uppercase;
        margin-top: 2px;
      }
      .fp-collapse-btn {
        border: 1px solid transparent;
        background: transparent;
        color: var(--fp-text-secondary);
        width: 30px;
        height: 30px;
        border-radius: 9px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: all 0.16s ease;
      }
      .fp-collapse-btn:hover {
        background: var(--fp-bg-hover);
        border-color: var(--fp-primary-border);
        color: var(--fp-primary);
      }
      .fp-sidebar.collapsed .fp-brand-link {
        display: none;
      }
      .fp-nav-scroll {
        flex: 1;
        overflow-y: auto;
        padding: 6px 12px 10px;
        display: flex;
        flex-direction: column;
        gap: 3px;
        position: relative;
      }
      .fp-nav-group-label {
        font-size: 10.5px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.09em;
        color: var(--fp-text-muted);
        padding: 14px 12px 6px;
      }
      .fp-nav-item {
        position: relative;
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 9px 12px;
        border-radius: 12px;
        color: var(--fp-text-secondary);
        font-size: 13.2px;
        font-weight: 600;
        text-decoration: none;
        transition: background-color 0.18s var(--fp-ease), color 0.18s var(--fp-ease), transform 0.18s var(--fp-ease), box-shadow 0.18s var(--fp-ease);
      }
      .fp-sidebar.collapsed .fp-nav-item {
        justify-content: center;
        padding: 11px 0;
      }
      .fp-nav-item:hover {
        background: var(--fp-bg-hover);
        color: var(--fp-primary);
        transform: translateX(3px);
      }
      .fp-sidebar.collapsed .fp-nav-item:hover {
        transform: none;
      }
      .fp-nav-item.active {
        background: var(--fp-grad-primary);
        color: #FFFFFF;
        font-weight: 700;
        box-shadow: 0 10px 22px rgba(79, 6, 6, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.18);
        transform: none;
      }
      .fp-nav-item.active::after {
        content: '';
        position: absolute;
        right: 10px;
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: #FFFFFF;
        box-shadow: 0 0 8px rgba(255, 255, 255, 0.9);
      }
      .fp-sidebar.collapsed .fp-nav-item.active::after {
        display: none;
      }
      .fp-sidebar-footer {
        padding: 12px 14px 14px;
        border-top: 1px solid rgba(79, 6, 6, 0.07);
        position: relative;
      }
      .fp-mode {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 3px;
        padding: 3px;
        border: 1px solid var(--fp-border);
        border-radius: 12px;
        background: #fbf8f8;
      }
      .fp-mode-btn {
        border: none;
        background: transparent;
        border-radius: 9px;
        padding: 6px 0;
        font-size: 12px;
        font-weight: 700;
        color: var(--fp-text-secondary);
        cursor: pointer;
        transition: all 0.16s var(--fp-ease);
      }
      .fp-mode-btn:hover {
        color: var(--fp-primary);
      }
      .fp-mode-btn.active {
        background: var(--fp-primary);
        color: #ffffff;
      }
      .fp-footer-shortcut {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-size: 11.5px;
        font-weight: 600;
        color: var(--fp-text-secondary);
        padding: 5px 10px;
        border-radius: 999px;
        border: 1px solid var(--fp-border);
        transition: all 0.16s ease;
      }
      .fp-footer-shortcut:hover {
        color: var(--fp-primary);
        border-color: var(--fp-primary-border);
        background: var(--fp-bg-hover);
      }
    `,
  ],
})
export class SidebarComponent {
  readonly prefs = inject(PreferencesService);
  readonly collapsed = computed(() => this.prefs.prefs().sidebarCollapsed);

  readonly mode = computed<ExperienceMode>(() => this.prefs.prefs().experienceMode);
  readonly home = computed(() => (this.mode() === 'simple' ? '/today' : '/dashboard'));
  readonly tagline = computed(() => (this.mode() === 'simple' ? 'Plan your day' : 'Project Intelligence'));

  private readonly allGroups: NavGroup[] = ['Everyday', 'Overview', 'Plan', 'Analyse', 'Share & settings'];
  readonly navGroups = computed<NavGroup[]>(() =>
    this.allGroups.filter((g) => this.itemsForGroup(g).length > 0)
  );

  private readonly navItems: NavItem[] = [
    { label: 'Today', route: '/today', icon: 'sun', group: 'Everyday', advanced: false, hint: 'What to do today and how your week is going' },
    { label: 'My Tasks', route: '/my-tasks', icon: 'list-todo', group: 'Everyday', advanced: false, hint: 'All your tasks as a list, board or calendar' },
    { label: 'Projects', route: '/projects', icon: 'folder-kanban', group: 'Everyday', advanced: false, hint: 'Create projects and manage tasks, team and risks' },
    { label: 'Dashboard', route: '/dashboard', icon: 'layout-dashboard', group: 'Overview', advanced: true, hint: 'See all your projects at a glance' },
    { label: 'Visual Workspace', route: '/visual-workspace', icon: 'network', group: 'Plan', advanced: true, hint: 'Draw your project as a diagram' },
    { label: 'Lifecycle Manager', route: '/lifecycle-manager', icon: 'git-commit-horizontal', group: 'Plan', advanced: true, hint: 'Set the stages your project moves through' },
    { label: 'Timeline Planner', route: '/timeline-planner', icon: 'gantt-chart', group: 'Plan', advanced: true, hint: 'See every task on a calendar' },
    { label: 'Dependency Explorer', route: '/dependency-explorer', icon: 'git-branch', group: 'Analyse', advanced: true, hint: 'Find which tasks decide your finish date' },
    { label: 'Scenario Lab', route: '/scenario-lab', icon: 'flask-conical', group: 'Analyse', advanced: true, hint: 'Test what-if changes safely' },
    { label: 'Resource Planner', route: '/resource-planner', icon: 'users', group: 'Analyse', advanced: true, hint: 'See who is overloaded' },
    { label: 'Risk Analysis', route: '/risk-analysis', icon: 'shield-alert', group: 'Analyse', advanced: true, hint: 'Rank what could go wrong' },
    { label: 'Process Intelligence', route: '/process-intelligence', icon: 'activity', group: 'Analyse', advanced: true, hint: 'Find bottlenecks from a CSV of past work' },
    { label: 'Reports', route: '/reports', icon: 'file-bar-chart-2', group: 'Share & settings', advanced: false, hint: 'Download PDF, CSV and image files' },
    { label: 'How it works', route: '/help', icon: 'life-buoy', group: 'Share & settings', advanced: false, hint: 'Short animated lessons for every feature' },
    { label: 'Settings', route: '/settings', icon: 'settings', group: 'Share & settings', advanced: false, hint: 'Backups and local storage' },
  ];

  itemsForGroup(group: NavGroup): NavItem[] {
    const simple = this.mode() === 'simple';
    return this.navItems.filter((i) => i.group === group && (!simple || !i.advanced));
  }

  setMode(mode: ExperienceMode): void {
    this.prefs.update({ experienceMode: mode });
  }
}
