import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FocusTimerService } from '../../../core/services/focus-timer.service';
import { BREAK_MINUTES, FOCUS_MINUTES } from '../../../core/utilities/focus-timer.util';
import { IconComponent } from '../icon/icon.component';

const RADIUS = 52;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** A 25 minute focus timer with a 5 minute break. */
@Component({
  selector: 'app-focus-timer',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="fp-card fp-ft" aria-label="Focus timer">
      <div class="fp-ft-head">
        <span class="fp-ft-title"><app-icon name="timer" [size]="16" /> Focus timer</span>
        <span class="fp-ft-sessions" title="Focus sessions finished today">{{ timer.sessionsToday() }} today</span>
      </div>

      <div class="fp-ft-ring">
        <svg viewBox="0 0 120 120" width="150" height="150" role="img" [attr.aria-label]="ringLabel()">
          <circle cx="60" cy="60" [attr.r]="radius" fill="none" stroke="#F1EBEB" stroke-width="9" />
          <circle
            cx="60"
            cy="60"
            [attr.r]="radius"
            fill="none"
            [attr.stroke]="timer.phase() === 'break' ? '#26845B' : '#4F0606'"
            stroke-width="9"
            stroke-linecap="round"
            [attr.stroke-dasharray]="circumference"
            [attr.stroke-dashoffset]="dashOffset()"
            transform="rotate(-90 60 60)"
          />
        </svg>
        <div class="fp-ft-center">
          <span class="fp-ft-clock" aria-live="off">{{ timer.clock() }}</span>
          <span class="fp-ft-phase">{{ phaseLabel() }}</span>
        </div>
      </div>

      @if (timer.phase() === 'idle' && taskNames().length > 0) {
        <label class="fp-label" for="ft-task">Working on</label>
        <select #pick id="ft-task" class="fp-select mb-2" (change)="chosen.set(pick.value)">
          <option value="">Anything</option>
          @for (name of taskNames(); track name) {
            <option [value]="name">{{ name }}</option>
          }
        </select>
      } @else if (timer.linkedTaskName()) {
        <p class="fp-ft-linked">Working on: <strong>{{ timer.linkedTaskName() }}</strong></p>
      }

      <div class="fp-ft-actions">
        @if (timer.phase() === 'idle') {
          <button type="button" class="fp-btn fp-btn-primary w-100" (click)="start()">
            <app-icon name="play" [size]="15" /> Start {{ focusMinutes }} minute focus
          </button>
        } @else {
          @if (timer.running()) {
            <button type="button" class="fp-btn" (click)="timer.pause()"><app-icon name="pause" [size]="15" /> Pause</button>
          } @else {
            <button type="button" class="fp-btn fp-btn-primary" (click)="timer.resume()"><app-icon name="play" [size]="15" /> Resume</button>
          }
          <button type="button" class="fp-btn" (click)="timer.reset()"><app-icon name="rotate-ccw" [size]="15" /> Reset</button>
        }
      </div>
      <p class="fp-ft-hint">Work for {{ focusMinutes }} minutes, then rest for {{ breakMinutes }}.</p>
    </section>
  `,
  styles: [
    `
      .fp-ft {
        padding: 16px 18px 14px;
      }
      .fp-ft-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 6px;
      }
      .fp-ft-title {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        font-weight: 800;
        font-size: 14px;
        color: var(--fp-text-primary);
      }
      .fp-ft-sessions {
        font-size: 11.5px;
        font-weight: 700;
        padding: 2px 9px;
        border-radius: 999px;
        background: var(--fp-primary-soft);
        color: var(--fp-primary);
      }
      .fp-ft-ring {
        position: relative;
        width: 150px;
        height: 150px;
        margin: 6px auto 10px;
      }
      .fp-ft-center {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
      }
      .fp-ft-clock {
        font-family: var(--fp-font-mono);
        font-size: 28px;
        font-weight: 700;
        color: var(--fp-text-primary);
        letter-spacing: -0.02em;
      }
      .fp-ft-phase {
        font-size: 11px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.08em;
        color: var(--fp-text-muted);
      }
      .fp-ft-linked {
        text-align: center;
        font-size: 12.5px;
        margin: 0 0 8px;
        color: var(--fp-text-secondary);
      }
      .fp-ft-actions {
        display: flex;
        gap: 8px;
        justify-content: center;
      }
      .fp-ft-hint {
        text-align: center;
        font-size: 11.5px;
        color: var(--fp-text-muted);
        margin: 10px 0 0;
      }
    `,
  ],
})
export class FocusTimerComponent {
  readonly timer = inject(FocusTimerService);

  /** Names of tasks the user can pick to work on. */
  readonly taskNames = input<string[]>([]);

  readonly chosen = signal<string>('');
  readonly radius = RADIUS;
  readonly circumference = CIRCUMFERENCE;
  readonly focusMinutes = FOCUS_MINUTES;
  readonly breakMinutes = BREAK_MINUTES;

  readonly dashOffset = computed(() => CIRCUMFERENCE * (1 - this.timer.progress()));
  readonly phaseLabel = computed(() => {
    const phase = this.timer.phase();
    switch (phase) {
      case 'focus':
        return this.timer.running() ? 'Focus' : 'Paused';
      case 'break':
        return this.timer.running() ? 'Break' : 'Paused';
      case 'idle':
        return 'Ready';
      default: {
        const exhaustive: never = phase;
        return exhaustive;
      }
    }
  });
  readonly ringLabel = computed(() => `${this.phaseLabel()}, ${this.timer.clock()} remaining`);

  start(): void {
    this.timer.startFocus(this.chosen() || null);
  }
}
