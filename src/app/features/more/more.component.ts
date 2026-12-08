import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from '../../shared/components/icon/icon.component';

interface MoreLink {
  label: string;
  route: string;
  icon: string;
  hint: string;
}

interface MoreGroup {
  title: string;
  items: MoreLink[];
}

/** Phone "More" hub: the secondary screens that do not sit in the bottom tabs. */
@Component({
  selector: 'app-more',
  standalone: true,
  imports: [RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fp-page-header">
      <div>
        <h1 class="fp-page-title">More</h1>
        <p class="fp-page-desc">Everything else: overview, diagrams, insights, backups and help.</p>
      </div>
    </div>

    @for (group of groups; track group.title) {
      <h2 class="fp-more-heading">{{ group.title }}</h2>
      <div class="fp-more-grid">
        @for (item of group.items; track item.route) {
          <a class="fp-more-card" [routerLink]="item.route">
            <span class="fp-more-icon" aria-hidden="true">
              <app-icon [name]="item.icon" [size]="18" />
            </span>
            <span class="fp-more-label">{{ item.label }}</span>
            <span class="fp-more-hint">{{ item.hint }}</span>
          </a>
        }
      </div>
    }
  `,
  styles: [
    `
      .fp-more-heading {
        margin: 22px 0 10px;
        font-size: 12px;
        font-weight: 800;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--fp-text-muted);
      }
      .fp-more-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
      }
      .fp-more-card {
        display: flex;
        flex-direction: column;
        gap: 6px;
        min-height: 96px;
        padding: 14px;
        border-radius: 16px;
        border: 1px solid var(--fp-border);
        background: #ffffff;
        text-decoration: none;
        color: var(--fp-text-primary);
        box-shadow: var(--fp-shadow-elev-1);
        transition: border-color 0.16s var(--fp-ease), box-shadow 0.16s var(--fp-ease);
      }
      .fp-more-card:hover,
      .fp-more-card:focus-visible {
        border-color: var(--fp-primary-border);
        box-shadow: var(--fp-shadow-elev-2);
        outline: none;
      }
      .fp-more-icon {
        width: 34px;
        height: 34px;
        border-radius: 10px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        background: var(--fp-primary-soft);
        color: var(--fp-primary);
      }
      .fp-more-label {
        font-size: 14px;
        font-weight: 700;
        line-height: 1.25;
      }
      .fp-more-hint {
        font-size: 12px;
        line-height: 1.35;
        color: var(--fp-text-secondary);
      }
      @media (min-width: 992px) {
        .fp-more-grid {
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }
      }
    `,
  ],
})
export class MoreComponent {
  readonly groups: MoreGroup[] = [
    {
      title: 'Plan',
      items: [
        { label: 'Dashboard', route: '/dashboard', icon: 'layout-dashboard', hint: 'All projects at a glance' },
        { label: 'Timeline', route: '/timeline-planner', icon: 'gantt-chart', hint: 'Tasks as bars on a calendar' },
        { label: 'Lifecycle', route: '/lifecycle-manager', icon: 'git-commit-horizontal', hint: 'Stages your project moves through' },
      ],
    },
    {
      title: 'Insights',
      items: [
        { label: 'Dependencies', route: '/dependency-explorer', icon: 'git-branch', hint: 'What decides the finish date' },
        { label: 'Scenario Lab', route: '/scenario-lab', icon: 'flask-conical', hint: 'Try what-if changes safely' },
        { label: 'Resources', route: '/resource-planner', icon: 'users', hint: 'Who is overloaded' },
        { label: 'Risks', route: '/risk-analysis', icon: 'shield-alert', hint: 'Rank what could go wrong' },
        { label: 'Process', route: '/process-intelligence', icon: 'activity', hint: 'Bottlenecks from a CSV log' },
      ],
    },
    {
      title: 'Share and settings',
      items: [
        { label: 'Reports', route: '/reports', icon: 'file-bar-chart-2', hint: 'PDF, CSV and image downloads' },
        { label: 'How it works', route: '/help', icon: 'life-buoy', hint: 'Short animated lessons' },
        { label: 'Settings', route: '/settings', icon: 'settings', hint: 'Backups and local storage' },
      ],
    },
  ];
}
