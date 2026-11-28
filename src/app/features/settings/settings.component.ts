import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DialogService } from '../../core/services/dialog.service';
import { ExportService } from '../../core/services/export.service';
import { ExperienceMode, UserAudience } from '../../core/models/project.model';
import { PreferencesService } from '../../core/services/preferences.service';
import { ProjectStateService } from '../../core/services/project-state.service';
import { ReminderService } from '../../core/services/reminder.service';
import { ToastService } from '../../core/services/toast.service';
import { IconComponent } from '../../shared/components/icon/icon.component';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [FormsModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fp-page-header">
      <div>
        <h1 class="fp-page-title">Settings</h1>
        <p class="fp-page-desc">Backups, storage and shortcuts. Your data is saved in this browser only.</p>
      </div>
    </div>

    <!-- How you use FlowPart -->
    <div class="fp-card mb-4">
      <div class="fp-card-header">
        <h2 class="fp-section-title">How you use FlowPart</h2>
      </div>
      <div class="fp-card-body">
        <div class="row g-3">
          <div class="col-12 col-md-4">
            <label class="fp-label" for="set-mode">Menu</label>
            <select #modeBox id="set-mode" class="fp-select" (change)="setMode(modeBox.value)">
              <option value="simple" [selected]="prefs.prefs().experienceMode === 'simple'">Simple: everyday tools only</option>
              <option value="advanced" [selected]="prefs.prefs().experienceMode === 'advanced'">Advanced: every planning tool</option>
            </select>
            <div class="mt-1" style="font-size: 12px; color: var(--fp-text-secondary)">Switching never deletes anything.</div>
          </div>
          <div class="col-12 col-md-4">
            <label class="fp-label" for="set-audience">I am mostly</label>
            <select #audienceBox id="set-audience" class="fp-select" (change)="setAudience(audienceBox.value)">
              <option value="" [selected]="!prefs.prefs().audience">Not sure yet</option>
              <option value="student" [selected]="prefs.prefs().audience === 'student'">A student</option>
              <option value="work" [selected]="prefs.prefs().audience === 'work'">Working in a job</option>
              <option value="manager" [selected]="prefs.prefs().audience === 'manager'">Running projects or a team</option>
            </select>
            <div class="mt-1" style="font-size: 12px; color: var(--fp-text-secondary)">Used to suggest the right templates.</div>
          </div>
          <div class="col-12 col-md-4">
            <label class="fp-label">Daily reminder</label>
            <div class="d-flex align-items-center gap-2">
              <input
                id="set-reminders"
                type="checkbox"
                [checked]="prefs.prefs().remindersEnabled"
                (change)="toggleReminders($any($event.target))"
              />
              <label for="set-reminders" class="m-0" style="font-size: 13px">Notify me about tasks due today</label>
            </div>
            <div class="mt-1" style="font-size: 12px; color: var(--fp-text-secondary)">One browser notification a day, while FlowPart is open.</div>
          </div>
        </div>
      </div>
    </div>

    <!-- Prominent Local Browser Data Transparency Card -->
    <div class="fp-card mb-4" style="border-left: 4px solid var(--fp-primary)">
      <div class="fp-card-body d-flex flex-wrap align-items-center justify-content-between gap-3">
        <div class="d-flex align-items-start gap-3" style="max-width: 680px">
          <div class="fp-kpi-icon"><app-icon name="hard-drive" [size]="20" /></div>
          <div>
            <h2 class="fp-section-title mb-1">100% Local Browser Persistence (IndexedDB)</h2>
            <p class="m-0" style="font-size: 13px; color: var(--fp-text-secondary)">
              All FlowPart projects, diagrams, scenarios, version snapshots, and CSV process logs are stored exclusively inside this browser's IndexedDB database via Dexie.js. Data is <strong>not synchronised across devices or uploaded to any cloud server</strong>. Download regular JSON backups before clearing browser site data.
            </p>
          </div>
        </div>
        <div class="d-flex flex-wrap gap-2">
          <button type="button" class="fp-btn fp-btn-primary" (click)="downloadFullBackup()">
            <app-icon name="download" [size]="14" />
            <span>Download Full Backup</span>
          </button>
          <label class="fp-btn m-0" style="cursor: pointer">
            <app-icon name="upload" [size]="14" />
            <span>Restore Backup JSON</span>
            <input type="file" accept=".json,application/json" hidden (change)="onRestoreFile($event)" />
          </label>
        </div>
      </div>
    </div>

    <div class="row g-3">
      <div class="col-12 col-lg-6">
        <!-- Storage Usage Breakdown -->
        <div class="fp-card mb-3">
          <div class="fp-card-header">
            <h2 class="fp-section-title">IndexedDB Storage Diagnostics</h2>
          </div>
          <div class="fp-card-body">
            <div class="d-flex justify-content-between mb-1" style="font-size: 13px">
              <span>Estimated Browser Footprint</span>
              <strong>{{ formattedUsed() }} {{ formattedQuota() ? '/ ' + formattedQuota() : '' }}</strong>
            </div>
            <div class="fp-progress mb-3">
              <div class="fp-progress-bar" [style.width.%]="quotaPercent()"></div>
            </div>

            <div class="row g-2 text-center mb-3">
              <div class="col-3">
                <div class="p-2 rounded" style="border: 1px solid var(--fp-border)">
                  <div class="fw-bold">{{ state.projects().length }}</div>
                  <div style="font-size: 11px; color: var(--fp-text-secondary)">Projects</div>
                </div>
              </div>
              <div class="col-3">
                <div class="p-2 rounded" style="border: 1px solid var(--fp-border)">
                  <div class="fw-bold">{{ state.scenarios().length }}</div>
                  <div style="font-size: 11px; color: var(--fp-text-secondary)">Scenarios</div>
                </div>
              </div>
              <div class="col-3">
                <div class="p-2 rounded" style="border: 1px solid var(--fp-border)">
                  <div class="fw-bold">{{ state.versions().length }}</div>
                  <div style="font-size: 11px; color: var(--fp-text-secondary)">Snapshots</div>
                </div>
              </div>
              <div class="col-3">
                <div class="p-2 rounded" style="border: 1px solid var(--fp-border)">
                  <div class="fw-bold">{{ state.processDatasets().length }}</div>
                  <div style="font-size: 11px; color: var(--fp-text-secondary)">CSV Logs</div>
                </div>
              </div>
            </div>

            <div class="d-flex align-items-center justify-content-between pt-2" style="border-top: 1px solid var(--fp-border)">
              <span style="font-size: 12px; color: var(--fp-text-secondary)">
                Last Backup: {{ prefs.prefs().lastBackupAt ? prefs.prefs().lastBackupAt!.slice(0, 16).replace('T', ' ') : 'Not downloaded yet' }}
              </span>
              <button type="button" class="fp-btn fp-btn-sm fp-btn-danger" (click)="confirmClearAllData()">
                <app-icon name="trash-2" [size]="13" />
                <span>Reset Local Database</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div class="col-12 col-lg-6">
        <!-- Preferences & Keyboard Shortcuts -->
        <div class="fp-card mb-3">
          <div class="fp-card-header">
            <h2 class="fp-section-title">Workspace Preferences (localStorage)</h2>
          </div>
          <div class="fp-card-body d-flex flex-column gap-3">
            <div class="d-flex align-items-center justify-content-between">
              <div>
                <div class="fw-semibold" style="font-size: 13px">Collapsed Left Navigation</div>
                <div style="font-size: 12px; color: var(--fp-text-secondary)">Maximise horizontal canvas and Gantt timeline width</div>
              </div>
              <input
                type="checkbox"
                [checked]="prefs.prefs().sidebarCollapsed"
                (change)="prefs.update({ sidebarCollapsed: $any($event.target).checked })"
              />
            </div>

            <div class="d-flex align-items-center justify-content-between">
              <div>
                <div class="fw-semibold" style="font-size: 13px">Backup Reminder Cadence</div>
                <div style="font-size: 12px; color: var(--fp-text-secondary)">Show top reminder strip if backup is older than N days</div>
              </div>
              <select
                class="fp-select"
                style="width: 140px"
                [ngModel]="prefs.prefs().backupReminderIntervalDays"
                (ngModelChange)="prefs.update({ backupReminderIntervalDays: +$event })"
              >
                <option [ngValue]="3">Every 3 days</option>
                <option [ngValue]="7">Every 7 days</option>
                <option [ngValue]="14">Every 14 days</option>
                <option [ngValue]="30">Every 30 days</option>
              </select>
            </div>
          </div>
        </div>

        <div class="fp-card">
          <div class="fp-card-header">
            <h2 class="fp-section-title">Keyboard Shortcuts Reference</h2>
          </div>
          <div class="fp-card-body">
            <div class="d-flex flex-column gap-2" style="font-size: 12.5px">
              <div class="d-flex justify-content-between"><span>Undo Project / Diagram Change</span><code>Ctrl + Z</code></div>
              <div class="d-flex justify-content-between"><span>Redo Project / Diagram Change</span><code>Ctrl + Y / Ctrl + Shift + Z</code></div>
              <div class="d-flex justify-content-between"><span>Multi-Select Nodes on Canvas</span><code>Shift + Click / Shift + Drag</code></div>
              <div class="d-flex justify-content-between"><span>Delete Selected Canvas Node / Link</span><code>Delete / Backspace</code></div>
              <div class="d-flex justify-content-between"><span>Cancel Active Connection Tool</span><code>Esc</code></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class SettingsComponent {
  readonly state = inject(ProjectStateService);
  readonly prefs = inject(PreferencesService);
  private readonly exportService = inject(ExportService);
  private readonly dialog = inject(DialogService);
  private readonly toast = inject(ToastService);
  private readonly reminders = inject(ReminderService);

  setMode(value: string): void {
    const mode: ExperienceMode = value === 'advanced' ? 'advanced' : 'simple';
    this.prefs.update({ experienceMode: mode });
  }

  setAudience(value: string): void {
    const audience: UserAudience | null =
      value === 'student' || value === 'work' || value === 'manager' ? value : null;
    this.prefs.update({ audience });
  }

  async toggleReminders(box: HTMLInputElement): Promise<void> {
    if (!box.checked) {
      this.reminders.disable();
      return;
    }
    // If the browser refuses, the service explains why and the box goes back to unticked.
    const result = await this.reminders.enable();
    if (result !== 'enabled') box.checked = false;
  }

  readonly formattedUsed = computed(() => {
    const b = this.state.storageBytesUsed();
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  });

  readonly formattedQuota = computed(() => {
    const q = this.state.storageQuotaBytes();
    if (!q) return '';
    return `${(q / (1024 * 1024 * 1024)).toFixed(1)} GB quota`;
  });

  readonly quotaPercent = computed(() => {
    const u = this.state.storageBytesUsed();
    const q = this.state.storageQuotaBytes();
    if (!q) return Math.min(100, Math.max(4, u / 50000));
    return Math.max(2, Math.min(100, (u / q) * 100));
  });

  downloadFullBackup(): void {
    this.exportService.exportFullBackupJson(this.state.buildFullBackupBundle());
  }

  async onRestoreFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = await this.state.importJsonPayload(text);
      this.toast.success('Backup Restored', `Restored ${res.importedProjects} project(s).`);
    } catch (err) {
      this.toast.error(
        'Restore Error',
        err instanceof Error ? err.message : 'Invalid backup JSON file.'
      );
    } finally {
      input.value = '';
    }
  }

  async confirmClearAllData(): Promise<void> {
    const ok = await this.dialog.confirm({
      title: 'Reset All Local IndexedDB Storage',
      message:
        'This will permanently delete all locally stored projects, scenarios, version snapshots, and CSV process logs from this browser. Download a backup first if needed.',
      confirmLabel: 'Delete All Browser Data',
      danger: true,
    });
    if (ok) {
      await this.state.clearAllLocalData();
      this.toast.info('Local Storage Cleared', 'All IndexedDB tables have been reset.');
    }
  }
}
