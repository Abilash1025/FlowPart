import { ChangeDetectionStrategy, Component, computed, effect, HostListener, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { HelpDemoComponent } from './help-demo.component';
import {
  clampLessonIndex,
  HELP_LESSONS,
  nextLessonIndex,
  previousLessonIndex,
  TOUR_SECONDS,
} from './help-lessons.util';

/** "How it works": animated lessons for every part of FlowPart, with an optional guided tour. */
@Component({
  selector: 'app-help-center',
  standalone: true,
  imports: [RouterLink, IconComponent, HelpDemoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fp-hc-layout">
      <!-- Top section: stays fixed while only the lesson text scrolls. -->
      <header class="fp-hc-top">
        <div class="fp-hc-heading">
          <h1 class="fp-page-title">How FlowPart works</h1>
          <p class="fp-page-desc">
            Short animated lessons. Pick one on the left, or play the whole tour and sit back.
          </p>
        </div>
        @if (touring()) {
          <button type="button" class="fp-btn" (click)="stopTour()">
            <app-icon name="square" [size]="14" />
            <span>Stop tour</span>
          </button>
        } @else {
          <button type="button" class="fp-btn fp-btn-primary" (click)="startTour()">
            <app-icon name="play" [size]="14" />
            <span>Play the whole tour</span>
          </button>
        }
      </header>

      <!-- The ten lessons: fixed on the left (a strip of numbers on phones). -->
      <nav class="fp-hc-list fp-card" aria-label="Lessons">
          <ol>
            @for (l of lessons; track l.id; let i = $index) {
              <li>
                <button
                  type="button"
                  class="fp-hc-item"
                  [class.active]="i === index()"
                  [class.seen]="i < index()"
                  [attr.aria-current]="i === index() ? 'step' : null"
                  (click)="select(i)"
                >
                  <span class="fp-hc-num">{{ i + 1 }}</span>
                  <span class="fp-hc-text">
                    <strong>{{ l.title }}</strong>
                  </span>
                </button>
              </li>
            }
          </ol>
      </nav>

      <!-- The lesson text: the only part that scrolls on desktop. -->
      <div class="fp-hc-main">
        <section class="fp-card fp-hc-stage" [class.fp-demo-paused]="paused()" aria-labelledby="fp-hc-title">
          <div class="fp-hc-screen" role="img" [attr.aria-label]="'Animated picture: ' + lesson().title">
            @for (key of demoKeys(); track key) {
              <app-help-demo [kind]="lesson().demo" />
            }
          </div>

          @if (touring()) {
            <div class="fp-hc-bar" aria-hidden="true">
              @for (key of demoKeys(); track key) {
                <i [style.animation-duration.s]="tourSeconds"></i>
              }
            </div>
          }

          <div class="fp-hc-controls" role="group" aria-label="Animation controls">
            <button type="button" class="fp-btn fp-btn-icon" (click)="previous()" aria-label="Previous lesson" title="Previous lesson">
              <app-icon name="skip-back" [size]="15" />
            </button>
            <button type="button" class="fp-btn" (click)="togglePause()" [attr.aria-pressed]="paused()">
              <app-icon [name]="paused() ? 'play' : 'pause'" [size]="14" />
              <span>{{ paused() ? 'Play animation' : 'Pause animation' }}</span>
            </button>
            <button type="button" class="fp-btn" (click)="replay()">
              <app-icon name="rotate-ccw" [size]="14" />
              <span>Replay</span>
            </button>
            <button type="button" class="fp-btn fp-btn-icon" (click)="next()" aria-label="Next lesson" title="Next lesson">
              <app-icon name="skip-forward" [size]="15" />
            </button>
            <span class="fp-hc-count">Lesson {{ index() + 1 }} of {{ lessons.length }}</span>
          </div>

          <div class="fp-hc-body" aria-live="polite">
            <div class="d-flex flex-wrap align-items-center gap-2 mb-1">
              <h2 id="fp-hc-title" class="fp-section-title m-0">{{ lesson().title }}</h2>
            </div>
            <p class="fp-hc-summary">{{ lesson().summary }}</p>
            <ol class="fp-hc-steps">
              @for (s of lesson().steps; track s) {
                <li>{{ s }}</li>
              }
            </ol>
            @if (lesson().tip; as tip) {
              <div class="fp-hc-tip">
                <app-icon name="lightbulb" [size]="15" />
                <span>{{ tip }}</span>
              </div>
            }
            <div class="d-flex flex-wrap gap-2 mt-3">
              <a class="fp-btn fp-btn-primary" [routerLink]="lesson().tryRoute">
                <span>{{ lesson().tryLabel }}</span>
                <app-icon name="arrow-right" [size]="14" />
              </a>
              @if (!isLast()) {
                <button type="button" class="fp-btn" (click)="next()">
                  <span>Next lesson</span>
                </button>
              }
            </div>
          </div>
        </section>
        <p class="fp-hc-more">
          Need a quick reminder on any page? Press the <strong>Help</strong> button at the top right.
        </p>
        @if (reducedMotion) {
          <p class="fp-hc-more">
            Your device asks for less motion, so the pictures are shown still. Every lesson works the same way.
          </p>
        }
      </div>
    </div>
  `,
  styles: [
    `
      /* Desktop: the top section and the lesson list stay fixed; only the lesson text scrolls. */
      .fp-hc-layout {
        display: grid;
        grid-template-columns: minmax(240px, 280px) minmax(0, 1fr);
        grid-template-rows: auto minmax(0, 1fr);
        column-gap: 20px;
        row-gap: 12px;
        height: calc(100vh - 140px);
        min-height: 360px;
      }
      .fp-hc-top {
        grid-column: 1 / -1;
        grid-row: 1;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        min-width: 0;
      }
      .fp-hc-heading {
        min-width: 0;
      }
      .fp-hc-heading .fp-page-desc {
        margin: 0;
      }
      .fp-hc-list {
        grid-column: 1;
        grid-row: 2;
        min-height: 0;
        overflow-y: auto;
        padding: 8px;
      }
      /* Wide screens: the lesson card fills the full height beside the lesson text,
         and the ten lessons share that height evenly. */
      @media (min-width: 992px) {
        .fp-hc-list {
          display: flex;
          flex-direction: column;
          align-self: stretch;
        }
        .fp-hc-list ol {
          flex: 1;
        }
        .fp-hc-list ol > li {
          display: flex;
          flex: 1 1 0;
          min-height: 0;
        }
        .fp-hc-item {
          height: 100%;
        }
      }
      /* Shorter laptop screens: tighten the header and the lesson rows so all ten still fit. */
      @media (min-width: 992px) and (max-height: 720px) {
        .fp-hc-heading .fp-page-desc {
          display: none;
        }
        .fp-hc-list {
          padding: 6px;
        }
        .fp-hc-item {
          padding: 3px 8px;
        }
      }
      /* Very short screens: show the numbers only; the lesson title is shown beside the picture. */
      @media (min-width: 992px) and (max-height: 600px) {
        .fp-hc-item {
          position: relative;
          padding: 0 8px;
        }
        .fp-hc-item .fp-hc-text {
          position: absolute;
          width: 1px;
          height: 1px;
          margin: -1px;
          overflow: hidden;
          clip: rect(0 0 0 0);
          white-space: nowrap;
          border: 0;
        }
        .fp-hc-item .fp-hc-num {
          width: 24px;
          height: 24px;
          font-size: 12px;
        }
      }
      .fp-hc-main {
        grid-column: 2;
        grid-row: 2;
        min-height: 0;
        overflow-y: auto;
        padding-right: 4px;
      }
      .fp-hc-list ol {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 1px;
      }
      .fp-hc-item {
        width: 100%;
        display: flex;
        align-items: center;
        gap: 10px;
        text-align: left;
        padding: 5px 8px;
        border: 1px solid transparent;
        border-radius: 12px;
        background: transparent;
        cursor: pointer;
        color: var(--fp-text-secondary);
        transition: background-color 0.16s var(--fp-ease), border-color 0.16s var(--fp-ease);
      }
      .fp-hc-item:hover,
      .fp-hc-item:focus-visible {
        background: var(--fp-bg-hover);
        outline: none;
      }
      .fp-hc-item.active {
        background: var(--fp-primary-soft);
        border-color: var(--fp-primary-border);
        color: var(--fp-primary);
      }
      .fp-hc-num {
        width: 22px;
        height: 22px;
        flex-shrink: 0;
        border-radius: 50%;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: 12px;
        font-weight: 800;
        background: var(--fp-bg-hover);
        color: var(--fp-text-secondary);
      }
      .fp-hc-item.active .fp-hc-num {
        background: var(--fp-primary);
        color: #ffffff;
      }
      .fp-hc-item.seen .fp-hc-num {
        background: var(--fp-success-soft);
        color: var(--fp-success);
      }
      .fp-hc-text {
        display: flex;
        flex-direction: column;
        min-width: 0;
      }
      .fp-hc-text strong {
        font-size: 13px;
        font-weight: 700;
        line-height: 1.3;
      }
      .fp-hc-text small {
        font-size: 10.5px;
        font-weight: 800;
        letter-spacing: 0.05em;
        text-transform: uppercase;
        color: var(--fp-text-muted);
      }
      .fp-hc-more {
        margin: 12px 4px 0;
        font-size: 12.5px;
        line-height: 1.5;
        color: var(--fp-text-secondary);
      }
      .fp-hc-stage {
        overflow: hidden;
      }
      .fp-hc-screen {
        height: 360px;
        background: var(--fp-bg-main);
        border-bottom: 1px solid var(--fp-border);
      }
      .fp-hc-bar {
        height: 3px;
        background: var(--fp-bg-hover);
      }
      .fp-hc-bar i {
        display: block;
        height: 100%;
        width: 100%;
        background: var(--fp-primary);
        transform-origin: left;
        animation: fp-hc-tour linear forwards;
      }
      @keyframes fp-hc-tour {
        from { transform: scaleX(0); }
        to { transform: scaleX(1); }
      }
      .fp-demo-paused .fp-hc-bar i {
        animation-play-state: paused;
      }
      .fp-hc-controls {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        padding: 12px 16px;
        border-bottom: 1px solid var(--fp-border);
      }
      .fp-hc-count {
        margin-left: auto;
        font-size: 12px;
        font-weight: 700;
        color: var(--fp-text-muted);
      }
      .fp-hc-body {
        padding: 16px 20px 20px;
      }
      .fp-hc-summary {
        margin: 0 0 12px;
        font-size: 14px;
        line-height: 1.6;
        color: var(--fp-text-primary);
      }
      .fp-hc-steps {
        margin: 0 0 14px;
        padding: 0;
        list-style: none;
        counter-reset: step;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .fp-hc-steps li {
        counter-increment: step;
        position: relative;
        padding: 9px 12px 9px 44px;
        border: 1px solid var(--fp-border);
        border-radius: 12px;
        font-size: 13.5px;
        line-height: 1.5;
      }
      .fp-hc-steps li::before {
        content: counter(step);
        position: absolute;
        left: 12px;
        top: 8px;
        width: 24px;
        height: 24px;
        border-radius: 50%;
        background: var(--fp-primary-soft);
        color: var(--fp-primary);
        font-weight: 800;
        font-size: 12px;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .fp-hc-tip {
        display: flex;
        align-items: flex-start;
        gap: 9px;
        padding: 11px 13px;
        border-radius: 12px;
        border: 1px solid var(--fp-primary-border);
        background: var(--fp-primary-soft);
        color: var(--fp-primary-dark);
        font-size: 13px;
      }
      /* Phones and tablets: the title, the tour button and the ten lesson numbers stay pinned at the
         top; only the lesson text scrolls underneath. The lesson titles are hidden visually but stay
         in the accessibility tree. */
      @media (max-width: 991.98px) {
        .fp-hc-layout {
          display: block;
          height: auto;
          min-height: 0;
        }
        .fp-hc-top {
          position: sticky;
          top: 0;
          z-index: 6;
          height: 88px;
          flex-direction: column;
          align-items: stretch;
          justify-content: center;
          gap: 8px;
          padding: 8px 0 4px;
          background: var(--fp-bg-main);
        }
        .fp-hc-heading .fp-page-desc {
          display: none;
        }
        .fp-hc-heading .fp-page-title {
          font-size: 24px;
          margin: 0;
        }
        .fp-hc-top .fp-btn {
          width: 100%;
          justify-content: center;
        }
        .fp-hc-list {
          position: sticky;
          top: 88px;
          z-index: 5;
          max-height: none;
          overflow: visible;
          margin-bottom: 12px;
          box-shadow: 0 8px 18px rgba(41, 36, 36, 0.08);
        }
        .fp-hc-main {
          overflow: visible;
          padding-right: 0;
        }
        .fp-hc-list ol {
          display: grid;
          grid-template-columns: repeat(10, minmax(0, 1fr));
          gap: 4px;
        }
        .fp-hc-item {
          position: relative;
          justify-content: center;
          padding: 2px 0;
        }
        .fp-hc-item .fp-hc-text {
          position: absolute;
          width: 1px;
          height: 1px;
          margin: -1px;
          overflow: hidden;
          clip: rect(0 0 0 0);
          white-space: nowrap;
          border: 0;
        }
        .fp-hc-item {
          min-height: 40px;
        }
        .fp-hc-item .fp-hc-num {
          width: 32px;
          height: 32px;
          font-size: 13px;
        }
      }

      @media (max-width: 575.98px) {
        .fp-hc-screen {
          height: 330px;
        }
      }
    `,
  ],
})
export class HelpCenterComponent {
  readonly lessons = HELP_LESSONS;
  readonly tourSeconds = TOUR_SECONDS;
  readonly reducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  readonly index = signal<number>(0);
  readonly paused = signal<boolean>(false);
  readonly touring = signal<boolean>(false);
  /** Goes up every time the picture should restart from the beginning. */
  readonly cycle = signal<number>(0);

  readonly lesson = computed(() => this.lessons[this.index()]);
  readonly isLast = computed(() => this.index() === this.lessons.length - 1);
  /** A new key rebuilds the picture, which restarts its animation. */
  readonly demoKeys = computed(() => [`${this.index()}-${this.cycle()}`]);

  constructor() {
    // While touring (and not paused) move to the next lesson after a few seconds.
    effect((onCleanup) => {
      if (!this.touring() || this.paused()) return;
      this.index();
      this.cycle();
      const timer = setTimeout(() => this.advanceTour(), TOUR_SECONDS * 1000);
      onCleanup(() => clearTimeout(timer));
    });
  }

  select(i: number): void {
    this.index.set(clampLessonIndex(i, this.lessons.length));
    this.restart();
  }

  next(): void {
    this.index.set(nextLessonIndex(this.index(), this.lessons.length));
    this.restart();
  }

  previous(): void {
    this.index.set(previousLessonIndex(this.index(), this.lessons.length));
    this.restart();
  }

  replay(): void {
    this.paused.set(false);
    this.restart();
  }

  togglePause(): void {
    const resuming = this.paused();
    this.paused.set(!resuming);
    // The tour timer starts again from zero, so the picture and progress bar restart with it.
    if (resuming && this.touring()) this.restart();
  }

  startTour(): void {
    this.index.set(0);
    this.paused.set(false);
    this.touring.set(true);
    this.restart();
  }

  stopTour(): void {
    this.touring.set(false);
  }

  @HostListener('keydown.arrowright')
  onArrowRight(): void {
    this.next();
  }

  @HostListener('keydown.arrowleft')
  onArrowLeft(): void {
    this.previous();
  }

  private advanceTour(): void {
    if (this.isLast()) {
      this.touring.set(false);
      return;
    }
    this.index.update((i) => i + 1);
    this.restart();
  }

  private restart(): void {
    this.cycle.update((c) => c + 1);
  }
}
