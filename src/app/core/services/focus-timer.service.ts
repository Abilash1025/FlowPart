import { computed, inject, Injectable, signal } from '@angular/core';
import { format } from 'date-fns';
import {
  FocusPhase,
  formatClock,
  phaseProgress,
  phaseSeconds,
  remainingSeconds,
} from '../utilities/focus-timer.util';
import { ToastService } from './toast.service';

/** A simple 25 minutes focus / 5 minutes break timer that survives tab switches. */
@Injectable({ providedIn: 'root' })
export class FocusTimerService {
  private readonly toast = inject(ToastService);

  readonly phase = signal<FocusPhase>('idle');
  readonly running = signal<boolean>(false);
  readonly linkedTaskName = signal<string | null>(null);
  readonly sessionsToday = signal<number>(this.loadSessions());

  private readonly now = signal<number>(Date.now());
  private readonly endAt = signal<number>(0);
  private readonly pausedRemaining = signal<number | null>(null);
  private handle: ReturnType<typeof setInterval> | null = null;

  readonly remaining = computed<number>(() => {
    const paused = this.pausedRemaining();
    if (paused !== null) return paused;
    if (this.phase() === 'idle') return phaseSeconds('idle');
    return remainingSeconds(this.endAt(), this.now());
  });

  readonly clock = computed<string>(() => formatClock(this.remaining()));
  readonly progress = computed<number>(() =>
    this.phase() === 'idle' ? 0 : phaseProgress(this.remaining(), phaseSeconds(this.phase()))
  );

  startFocus(taskName: string | null = null): void {
    this.linkedTaskName.set(taskName);
    this.begin('focus');
  }

  pause(): void {
    if (!this.running()) return;
    this.pausedRemaining.set(remainingSeconds(this.endAt(), Date.now()));
    this.running.set(false);
    this.stopTicking();
  }

  resume(): void {
    const left = this.pausedRemaining();
    if (left === null || this.phase() === 'idle') return;
    this.endAt.set(Date.now() + left * 1000);
    this.now.set(Date.now());
    this.pausedRemaining.set(null);
    this.running.set(true);
    this.startTicking();
  }

  reset(): void {
    this.stopTicking();
    this.running.set(false);
    this.phase.set('idle');
    this.pausedRemaining.set(null);
    this.linkedTaskName.set(null);
  }

  private begin(phase: 'focus' | 'break'): void {
    this.phase.set(phase);
    this.pausedRemaining.set(null);
    this.endAt.set(Date.now() + phaseSeconds(phase) * 1000);
    this.now.set(Date.now());
    this.running.set(true);
    this.startTicking();
  }

  private startTicking(): void {
    this.stopTicking();
    this.handle = setInterval(() => this.tick(), 500);
  }

  private stopTicking(): void {
    if (this.handle !== null) {
      clearInterval(this.handle);
      this.handle = null;
    }
  }

  private tick(): void {
    this.now.set(Date.now());
    if (remainingSeconds(this.endAt(), Date.now()) > 0) return;

    if (this.phase() === 'focus') {
      this.recordSession();
      this.announce('Focus session complete', 'Nice work. Take a 5 minute break.');
      this.begin('break');
    } else {
      this.announce('Break is over', 'Ready for another focus session?');
      this.reset();
    }
  }

  private announce(title: string, body: string): void {
    this.toast.success(title, body);
    try {
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        new Notification(title, { body });
      }
    } catch {
      // Notifications are a nice extra; the toast above is the reliable message.
    }
  }

  private recordSession(): void {
    const today = format(new Date(), 'yyyy-MM-dd');
    const next = this.sessionsToday() + 1;
    this.sessionsToday.set(next);
    try {
      localStorage.setItem('flowpart.focus.v1', JSON.stringify({ day: today, sessions: next }));
    } catch {
      // Storage may be full or blocked; the counter simply resets on reload.
    }
  }

  private loadSessions(): number {
    try {
      const raw = localStorage.getItem('flowpart.focus.v1');
      if (!raw) return 0;
      const saved = JSON.parse(raw) as { day?: string; sessions?: number };
      return saved.day === format(new Date(), 'yyyy-MM-dd') ? saved.sessions ?? 0 : 0;
    } catch {
      return 0;
    }
  }
}
