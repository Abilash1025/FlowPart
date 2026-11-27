import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { differenceInCalendarDays, parseISO } from 'date-fns';
import { ExportService } from '../../core/services/export.service';
import { PreferencesService } from '../../core/services/preferences.service';
import { ProjectStateService } from '../../core/services/project-state.service';
import { ConfirmDialogComponent } from '../../shared/components/confirm-dialog/confirm-dialog.component';
import { CreateProjectModalComponent } from '../../shared/components/create-project-modal/create-project-modal.component';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { ToastContainerComponent } from '../../shared/components/toast-container/toast-container.component';
import { SidebarComponent } from '../sidebar/sidebar.component';
import { TopbarComponent } from '../topbar/topbar.component';

@Component({
  selector: 'app-workspace-shell',
  standalone: true,
  imports: [
    RouterOutlet,
    SidebarComponent,
    TopbarComponent,
    CreateProjectModalComponent,
    ConfirmDialogComponent,
    ToastContainerComponent,
    IconComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fp-shell">
      <app-sidebar />
      <div class="fp-main-column">
        <app-topbar />

        @if (showBackupReminder()) {
          <div class="fp-backup-strip">
            <div class="d-flex align-items-center gap-2">
              <app-icon name="hard-drive-download" [size]="15" />
              <span>
                <strong>Local Browser Storage Notice:</strong> Project models live in this browser's IndexedDB and are not cloud-synced. Download a local backup periodically.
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
    </div>

    <app-create-project-modal />
    <app-confirm-dialog />
    <app-toast-container />
  `,
  styles: [
    `
      .fp-shell {
        display: flex;
        min-height: 100vh;
        width: 100%;
        background: var(--fp-bg-secondary);
      }
      .fp-main-column {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
      }
      .fp-backup-strip {
        background: rgba(79, 6, 6, 0.05);
        border-bottom: 1px solid var(--fp-primary-border);
        padding: 8px 22px;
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
        padding: 22px 24px 32px;
        min-width: 0;
      }
      @media (max-width: 768px) {
        .fp-content-area {
          padding: 14px;
        }
      }
    `,
  ],
})
export class WorkspaceShellComponent {
  readonly state = inject(ProjectStateService);
  readonly prefs = inject(PreferencesService);
  private readonly exportService = inject(ExportService);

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
