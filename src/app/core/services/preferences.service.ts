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
  insightsOpen: false,
  audience: null,
  onboardingDone: false,
  remindersEnabled: false,
  lastReminderOn: null,
};

/** The old Simple / Advanced setting, kept only so saved settings can be converted once. */
interface LegacyPreferences {
  experienceMode?: 'simple' | 'advanced';
}

/**
 * Converts the old menu setting. Settings saved before Simple mode existed had no value,
 * and they showed every tool, so they open the Insights group too.
 */
function insightsFromLegacy(experienceMode: LegacyPreferences['experienceMode']): boolean {
  return experienceMode !== 'simple';
}

@Injectable({ providedIn: 'root' })
export class PreferencesService {
  readonly prefs = signal<AppPreferences>(this.loadFromStorage());

  private loadFromStorage(): AppPreferences {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (!raw) return { ...DEFAULT_PREFS };
      const parsed = JSON.parse(raw) as Partial<AppPreferences> & LegacyPreferences;
      const { experienceMode, ...saved } = parsed;
      const insightsOpen = saved.insightsOpen ?? insightsFromLegacy(experienceMode);
      return { ...DEFAULT_PREFS, ...saved, insightsOpen };
    } catch (error) {
      // Corrupt settings are replaced by defaults; log it so the cause is visible while debugging.
      console.warn('FlowPart: saved preferences could not be read, using defaults.', error);
      return { ...DEFAULT_PREFS };
    }
  }

  update(patch: Partial<AppPreferences>): void {
    const next = { ...this.prefs(), ...patch };
    this.prefs.set(next);
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    } catch (error) {
      // Preferences still apply for this visit; they just will not survive a reload.
      console.warn('FlowPart: preferences could not be saved to this browser.', error);
    }
  }

  toggleInsights(): void {
    this.update({ insightsOpen: !this.prefs().insightsOpen });
  }

  toggleSidebar(): void {
    this.update({ sidebarCollapsed: !this.prefs().sidebarCollapsed });
  }

  recordBackupTimestamp(): void {
    this.update({ lastBackupAt: new Date().toISOString() });
  }
}
