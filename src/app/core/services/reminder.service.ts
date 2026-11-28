import { effect, inject, Injectable, untracked } from '@angular/core';
import { format } from 'date-fns';
import { buildReminderMessage } from '../utilities/progress-summary.util';
import { PreferencesService } from './preferences.service';
import { ProjectStateService } from './project-state.service';
import { TaskService } from './task.service';
import { ToastService } from './toast.service';

export type ReminderPermissionResult = 'enabled' | 'blocked' | 'unsupported';

/** Shows at most one browser notification per day about tasks due today or overdue. */
@Injectable({ providedIn: 'root' })
export class ReminderService {
  private readonly prefs = inject(PreferencesService);
  private readonly state = inject(ProjectStateService);
  private readonly tasks = inject(TaskService);
  private readonly toast = inject(ToastService);

  constructor() {
    effect(() => {
      if (!this.state.initialized() || !this.prefs.prefs().remindersEnabled) return;
      untracked(() => this.notifyOncePerDay());
    });
  }

  /** Turns reminders on after asking the browser for permission. */
  async enable(): Promise<ReminderPermissionResult> {
    if (typeof Notification === 'undefined') {
      this.toast.error('Reminders not available', 'This browser does not support notifications.');
      return 'unsupported';
    }
    const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (permission !== 'granted') {
      this.prefs.update({ remindersEnabled: false });
      this.toast.error('Reminders are blocked', 'Allow notifications for this site in your browser settings, then try again.');
      return 'blocked';
    }
    this.prefs.update({ remindersEnabled: true, lastReminderOn: null });
    this.toast.success('Reminders on', 'You will get one reminder a day while FlowPart is open.');
    return 'enabled';
  }

  disable(): void {
    this.prefs.update({ remindersEnabled: false });
  }

  private notifyOncePerDay(): void {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const now = new Date();
    const todayIso = format(now, 'yyyy-MM-dd');
    if (this.prefs.prefs().lastReminderOn === todayIso) return;

    const message = buildReminderMessage(this.tasks.rows(), now);
    if (!message) return;
    try {
      new Notification(message.title, { body: message.body });
      this.prefs.update({ lastReminderOn: todayIso });
    } catch (err) {
      console.error('Could not show the daily reminder', err);
    }
  }
}
