import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs';
import { LayoutStateService } from '../../core/services/layout-state.service';
import { PreferencesService } from '../../core/services/preferences.service';
import { IconComponent } from '../../shared/components/icon/icon.component';

interface NavItem {
  label: string;
  route: string;
  icon: string;
  hint: string;
  group: NavGroup;
}

type NavGroup = 'Overview' | 'Tasks' | 'Diagrams' | 'Insights' | 'Share & settings';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, IconComponent, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.fp-nav-open]': 'layout.mobileNavOpen()' },
  template: `
    <aside class="fp-sidebar" [class.collapsed]="collapsed()">
      <div class="fp-brand-header">
        <a [routerLink]="home" class="fp-brand-link" title="FlowPart: plan your work" (click)="layout.closeMobileNav()">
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
              <span class="fp-brand-tag">{{ tagline }}</span>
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
          @if (grp === 'Insights') {
            @if (!collapsed()) {
              <button
                type="button"
                class="fp-nav-group-toggle"
                [attr.aria-expanded]="insightsOpen()"
                aria-controls="fp-insights-list"
                (click)="prefs.toggleInsights()"
              >
                <span>Insights</span>
                <span class="fp-chevron" [class.open]="insightsOpen()" aria-hidden="true">
                  <app-icon name="chevron-down" [size]="14" />
                </span>
              </button>
            } @else {
              <button
                type="button"
                class="fp-nav-item justify-content-center w-100 border-0 bg-transparent"
                [attr.aria-expanded]="insightsOpen()"
                [title]="insightsOpen() ? 'Hide Insights' : 'Show Insights'"
                (click)="prefs.toggleInsights()"
              >
                <app-icon name="layers" [size]="17" />
              </button>
            }
            @if (insightsOpen()) {
              <div id="fp-insights-list" class="fp-insights-list">
                @for (item of itemsForGroup(grp); track item.route) {
                  <ng-container *ngTemplateOutlet="navLink; context: { $implicit: item }" />
                }
              </div>
            }
          } @else {
            @if (!collapsed()) {
              <div class="fp-nav-group-label">{{ grp }}</div>
            }
            @for (item of itemsForGroup(grp); track item.route) {
              <ng-container *ngTemplateOutlet="navLink; context: { $implicit: item }" />
            }
          }
        }
      </nav>

      <ng-template #navLink let-item>
        <a
          [routerLink]="item.route"
          routerLinkActive="active"
          class="fp-nav-item"
          [title]="item.label + ' — ' + item.hint"
          (click)="layout.closeMobileNav()"
        >
          <app-icon [name]="item.icon" [size]="17" />
          @if (!collapsed()) {
            <span class="fp-nav-label">{{ item.label }}</span>
          }
        </a>
      </ng-template>

      <div class="fp-sidebar-footer">
        @if (!collapsed()) {
          <div class="d-flex align-items-center justify-content-between px-1">
            <span style="font-size: 11px; color: var(--fp-text-muted)">FlowPart v1.1.0</span>
            <a routerLink="/settings" class="fp-footer-shortcut" title="Storage & Settings" (click)="layout.closeMobileNav()">
              <app-icon name="settings" [size]="14" />
              <span>Settings</span>
            </a>
          </div>
        } @else {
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
      .fp-nav-group-toggle {
        display: flex;
        align-items: center;
        justify-content: space-between;
        width: 100%;
        border: none;
        background: transparent;
        padding: 14px 12px 6px;
        font-size: 10.5px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.09em;
        color: var(--fp-text-muted);
        cursor: pointer;
        border-radius: 8px;
      }
      .fp-nav-group-toggle:hover {
        color: var(--fp-primary);
      }
      .fp-nav-group-toggle:focus-visible {
        outline: 2px solid var(--fp-primary);
        outline-offset: 2px;
      }
      .fp-chevron {
        display: inline-flex;
        transition: transform 0.18s var(--fp-ease);
      }
      .fp-chevron.open {
        transform: rotate(180deg);
      }
      .fp-insights-list {
        display: flex;
        flex-direction: column;
        gap: 3px;
      }
      /* Small screens: the menu slides in over the page from the top bar button. */
      @media (max-width: 991.98px) {
        .fp-sidebar {
          position: fixed;
          top: 10px;
          bottom: 10px;
          left: 10px;
          width: min(262px, calc(100vw - 20px));
          height: auto;
          margin: 0;
          z-index: 1040;
          transform: translateX(calc(-100% - 24px));
          transition: transform 0.22s var(--fp-ease);
        }
        :host(.fp-nav-open) .fp-sidebar {
          transform: none;
        }
        .fp-collapse-btn {
          display: none;
        }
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
  readonly layout = inject(LayoutStateService);
  private readonly router = inject(Router);

  /** The icon-only view is a desktop choice; on small screens the menu always shows its labels. */
  readonly collapsed = computed(() => this.prefs.prefs().sidebarCollapsed && !this.layout.isNarrow());
  readonly insightsOpen = computed(() => this.prefs.prefs().insightsOpen);

  /** Every user lands on Today, so the brand always points there. */
  readonly home = '/today';
  readonly tagline = 'Plan your day';

  readonly navGroups: NavGroup[] = ['Overview', 'Tasks', 'Diagrams', 'Insights', 'Share & settings'];

  private readonly navItems: NavItem[] = [
    { label: 'Dashboard', route: '/dashboard', icon: 'layout-dashboard', group: 'Overview', hint: 'See all your projects at a glance' },
    { label: 'Today', route: '/today', icon: 'sun', group: 'Tasks', hint: 'What to do today and how your week is going' },
    { label: 'My Tasks', route: '/my-tasks', icon: 'list-todo', group: 'Tasks', hint: 'All your tasks as a list, board or calendar' },
    { label: 'Projects', route: '/projects', icon: 'folder-kanban', group: 'Tasks', hint: 'Create projects and manage tasks, team and risks' },
    { label: 'Visual Workspace', route: '/visual-workspace', icon: 'network', group: 'Diagrams', hint: 'Draw your project as a mind map or flowchart' },
    { label: 'Timeline Planner', route: '/timeline-planner', icon: 'gantt-chart', group: 'Diagrams', hint: 'See every task as bars on a calendar' },
    { label: 'Lifecycle Manager', route: '/lifecycle-manager', icon: 'git-commit-horizontal', group: 'Diagrams', hint: 'Set the stages your project moves through' },
    { label: 'Dependency Explorer', route: '/dependency-explorer', icon: 'git-branch', group: 'Insights', hint: 'Find which tasks decide your finish date' },
    { label: 'Scenario Lab', route: '/scenario-lab', icon: 'flask-conical', group: 'Insights', hint: 'Test what-if changes safely' },
    { label: 'Resource Planner', route: '/resource-planner', icon: 'users', group: 'Insights', hint: 'See who is overloaded' },
    { label: 'Risk Analysis', route: '/risk-analysis', icon: 'shield-alert', group: 'Insights', hint: 'Rank what could go wrong' },
    { label: 'Process Intelligence', route: '/process-intelligence', icon: 'activity', group: 'Insights', hint: 'Find bottlenecks from a CSV of past work' },
    { label: 'Reports', route: '/reports', icon: 'file-bar-chart-2', group: 'Share & settings', hint: 'Download PDF, CSV and image files' },
    { label: 'How it works', route: '/help', icon: 'life-buoy', group: 'Share & settings', hint: 'Short animated lessons for every feature' },
    { label: 'Settings', route: '/settings', icon: 'settings', group: 'Share & settings', hint: 'Backups and local storage' },
  ];

  constructor() {
    // Opening an Insights page opens the group, so the current page is always visible in the menu.
    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(inject(DestroyRef))
      )
      .subscribe((event) => {
        const onInsightsPage = this.navItems.some(
          (item) => item.group === 'Insights' && event.urlAfterRedirects.startsWith(item.route)
        );
        if (onInsightsPage && !this.prefs.prefs().insightsOpen) {
          this.prefs.update({ insightsOpen: true });
        }
      });
  }

  itemsForGroup(group: NavGroup): NavItem[] {
    return this.navItems.filter((item) => item.group === group);
  }
}
