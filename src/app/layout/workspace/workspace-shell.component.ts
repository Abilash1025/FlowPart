import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { differenceInCalendarDays, parseISO } from 'date-fns';
import { ExportService } from '../../core/services/export.service';
import { LayoutStateService } from '../../core/services/layout-state.service';
import { PreferencesService } from '../../core/services/preferences.service';
import { ProjectStateService } from '../../core/services/project-state.service';
import { ReminderService } from '../../core/services/reminder.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { CreateProjectModalComponent } from '../../shared/components/create-project-modal/create-project-modal.component';
import { HelpPanelComponent } from '../../shared/components/help-panel/help-panel.component';
import { OnboardingComponent } from '../../shared/components/onboarding/onboarding.component';
import { TaskDrawerComponent } from '../../shared/components/task-drawer/task-drawer.component';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { ToastContainerComponent } from '../../shared/components/toast-container/toast-container.component';
import { MobileNavComponent } from '../mobile-nav/mobile-nav.component';
import { SidebarComponent } from '../sidebar/sidebar.component';
import { TopbarComponent } from '../topbar/topbar.component';

@Component({
  selector: 'app-workspace-shell',
  standalone: true,
  host: { '(document:keydown.escape)': 'layout.closeMobileNav()' },
  imports: [
    RouterOutlet,
    SidebarComponent,
    MobileNavComponent,
    TopbarComponent,
    CreateProjectModalComponent,
    ConfirmDialogComponent,
    ToastContainerComponent,
    HelpPanelComponent,
    TaskDrawerComponent,
    OnboardingComponent,
    IconComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fp-shell">
      <app-sidebar />
      @if (layout.mobileNavOpen()) {
        <div class="fp-nav-scrim" (click)="layout.closeMobileNav()" aria-hidden="true"></div>
      }
      <div class="fp-main-column">
        <app-topbar />

        @if (showBackupReminder()) {
          <div class="fp-backup-strip">
            <div class="d-flex align-items-center gap-2">
              <app-icon name="hard-drive-download" [size]="15" />
              <span>
                <strong>Keep your work safe:</strong> everything is saved in this browser only. Download a backup file now and then.
              </span>
            </div>
            <div class="d-flex align-items-center gap-2">
              <button type="button" class="fp-btn fp-btn-sm fp-btn-primary" (click)="downloadBackupNow()">
                Download Backup
              </button>
              <button type="button" class="fp-btn fp-btn-sm" (click)="snoozeReminder()">
                Dismiss
              </button>
            </div>
          </div>
        }

        <main class="fp-content-area">
          <router-outlet />
        </main>
      </div>
      <app-mobile-nav />
    </div>

    <app-create-project-modal />
    <app-confirm-dialog />
    <app-help-panel />
    <app-task-drawer />
    <app-onboarding />
    <app-toast-container />
  `,
  styles: [
    `
      .fp-shell {
        display: flex;
        min-height: 100vh;
        width: 100%;
        background: #FFFFFF;
        position: relative;
      }
      .fp-main-column {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
      }
      .fp-backup-strip {
        background: rgba(255, 255, 255, 0.9);
        border: 1px solid var(--fp-primary-border);
        border-radius: 14px;
        box-shadow: var(--fp-shadow-elev-1);
        margin: 12px 16px 0;
        padding: 9px 16px;
        font-size: 12.5px;
        color: var(--fp-text-primary);
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .fp-content-area {
        flex: 1;
        padding: 24px 28px 40px;
        min-width: 0;
      }
      @media (max-width: 991.98px) {
        .fp-shell {
          overflow-x: clip;
        }
        .fp-content-area {
          padding: 12px 12px calc(96px + env(safe-area-inset-bottom, 0px));
        }
        .fp-backup-strip {
          margin: 8px 10px 0;
          padding: 10px 12px;
        }
      }
      .fp-nav-scrim {
        position: fixed;
        inset: 0;
        background: rgba(41, 36, 36, 0.35);
        z-index: 1030;
      }
      @media (min-width: 992px) {
        .fp-nav-scrim {
          display: none;
        }
      }
    `,
  ],
})
export class WorkspaceShellComponent {
  readonly state = inject(ProjectStateService);
  readonly prefs = inject(PreferencesService);
  readonly layout = inject(LayoutStateService);
  private readonly exportService = inject(ExportService);
  /** Created here so the once-a-day reminder starts with the app. */
  readonly reminders = inject(ReminderService);

  readonly showBackupReminder = computed(() => {
    if (this.state.projects().length === 0) return false;
    const p = this.prefs.prefs();
    if (!p.lastBackupAt) return true;
    const days = differenceInCalendarDays(new Date(), parseISO(p.lastBackupAt));
    return days >= p.backupReminderIntervalDays;
  });

  downloadBackupNow(): void {
    this.exportService.exportFullBackupJson(this.state.buildFullBackupBundle());
  }

  snoozeReminder(): void {
    this.prefs.recordBackupTimestamp();
  }
}
