import { Injectable, signal } from '@angular/core';
import { AppPreferences } from '../models/project.model';

const PREFS_KEY = 'flowpart.preferences.v1';

const DEFAULT_PREFS: AppPreferences = {
  sidebarCollapsed: false,
  dismissedWelcomeBanner: false,
  lastActiveProjectId: null,
  backupReminderIntervalDays: 7,
  lastBackupAt: null,
  compactDensity: false,
  dismissedGettingStarted: false,
  experienceMode: 'simple',
  audience: null,
  onboardingDone: false,
  remindersEnabled: false,
  lastReminderOn: null,
};

@Injectable({ providedIn: 'root' })
export class PreferencesService {
  readonly prefs = signal<AppPreferences>(this.loadFromStorage());

  private loadFromStorage(): AppPreferences {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (!raw) return { ...DEFAULT_PREFS };
      const parsed = JSON.parse(raw) as Partial<AppPreferences>;
      // Settings saved before Simple mode existed: keep everything visible until the user chooses.
      const legacy = parsed.experienceMode === undefined ? { experienceMode: 'advanced' as const } : {};
      return { ...DEFAULT_PREFS, ...legacy, ...parsed };
    } catch {
      return { ...DEFAULT_PREFS };
    }
  }

  update(patch: Partial<AppPreferences>): void {
    const next = { ...this.prefs(), ...patch };
    this.prefs.set(next);
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors on lightweight preferences
    }
  }

  toggleSidebar(): void {
    this.update({ sidebarCollapsed: !this.prefs().sidebarCollapsed });
  }

  recordBackupTimestamp(): void {
    this.update({ lastBackupAt: new Date().toISOString() });
  }
}
