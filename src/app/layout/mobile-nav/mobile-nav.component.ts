import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { IconComponent } from '../../shared/components/icon/icon.component';

interface MobileTab {
  label: string;
  route: string;
  icon: string;
  /** True when this tab owns every route that is not one of the first four. */
  catchesRest?: boolean;
}

const TABS: MobileTab[] = [
  { label: 'Today', route: '/today', icon: 'sun' },
  { label: 'Tasks', route: '/my-tasks', icon: 'list-todo' },
  { label: 'Projects', route: '/projects', icon: 'folder-kanban' },
  { label: 'Diagram', route: '/visual-workspace', icon: 'network' },
  { label: 'More', route: '/more', icon: 'layout-grid', catchesRest: true },
];

const PRIMARY_PREFIXES = ['/today', '/my-tasks', '/projects', '/visual-workspace'];

/**
 * Phone-only bottom tabs. Inspired by the FlowPart mobile mockup: five big
 * destinations, with everything else under More.
 */
@Component({
  selector: 'app-mobile-nav',
  standalone: true,
  imports: [RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav class="fp-mobile-nav" aria-label="Phone shortcuts">
      @for (tab of tabs; track tab.route) {
        <a
          [routerLink]="tab.route"
          class="fp-mobile-tab"
          [class.on]="isOn(tab)"
          [attr.aria-current]="isOn(tab) ? 'page' : null"
        >
          <app-icon [name]="tab.icon" [size]="20" />
          <span>{{ tab.label }}</span>
        </a>
      }
    </nav>
  `,
  styles: [
    `
      .fp-mobile-nav {
        display: none;
      }
      @media (max-width: 991.98px) {
        .fp-mobile-nav {
          position: fixed;
          left: 0;
          right: 0;
          bottom: 0;
          z-index: 50;
          display: grid;
          grid-template-columns: repeat(5, minmax(0, 1fr));
          gap: 2px;
          padding: 6px 4px calc(6px + env(safe-area-inset-bottom, 0px));
          background: #ffffff;
          border-top: 1px solid var(--fp-border);
          box-shadow: 0 -8px 24px rgba(79, 6, 6, 0.08);
        }
        .fp-mobile-tab {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 3px;
          min-height: 58px;
          border-radius: 14px;
          text-decoration: none;
          color: var(--fp-text-muted);
          font-size: 11px;
          font-weight: 700;
          line-height: 1.1;
        }
        .fp-mobile-tab.on {
          background: var(--fp-primary-soft);
          color: var(--fp-primary);
        }
      }
    `,
  ],
})
export class MobileNavComponent {
  private readonly router = inject(Router);
  readonly tabs = TABS;

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
      startWith(this.router.url)
    ),
    { initialValue: this.router.url }
  );

  readonly path = computed(() => (this.url() || '/').split('?')[0]);

  isOn(tab: MobileTab): boolean {
    const path = this.path();
    if (tab.catchesRest) {
      return path === '/more' || !PRIMARY_PREFIXES.some((prefix) => path === prefix || path.startsWith(prefix + '/'));
    }
    return path === tab.route || path.startsWith(tab.route + '/');
  }
}
