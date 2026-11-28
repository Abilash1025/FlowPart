import { ChangeDetectionStrategy, Component } from '@angular/core';
import { DEMO_BASE, DEMO_SECONDS } from './demo-base';

interface Bar {
  name: string;
  left: number;
  width: number;
  critical: boolean;
}

/** Task bars growing on a timeline, then the critical path standing out. */
@Component({
  selector: 'app-demo-timeline',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="box">
      <div class="pane gantt">
        <div class="head">
          @for (w of weeks; track w) {
            <span>{{ w }}</span>
          }
        </div>
        @for (b of bars; track b.name; let i = $index) {
          <div class="lane">
            <span class="lname">{{ b.name }}</span>
            <div class="track">
              <i
                class="bar"
                [class.critical]="b.critical"
                [class.g0]="i === 0"
                [class.g1]="i === 1"
                [class.g2]="i === 2"
                [class.g3]="i === 3"
                [class.g4]="i === 4"
                [style.left.%]="b.left"
                [style.width.%]="b.width"
              ></i>
            </div>
          </div>
        }
      </div>
      <div class="legend">
        <span class="lg"><i class="sw crit"></i> Critical path</span>
        <span class="lg"><i class="sw"></i> Has spare time</span>
      </div>
      <p class="caption">The dark bars decide your finish date. Protect them first.</p>
    </div>
  `,
  styles: [
    DEMO_BASE,
    `
      .gantt {
        padding: 12px 14px 10px;
        display: flex;
        flex-direction: column;
        gap: 9px;
      }
      .head {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        margin-left: 92px;
        font-size: 10.5px;
        font-weight: 800;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: var(--fp-text-muted);
      }
      .lane {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .lname {
        width: 84px;
        flex-shrink: 0;
        font-size: 12px;
        font-weight: 700;
        color: var(--fp-text-primary);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .track {
        position: relative;
        flex: 1;
        height: 18px;
        border-radius: 6px;
        background: var(--fp-bg-main);
      }
      .bar {
        position: absolute;
        top: 2px;
        height: 14px;
        border-radius: 7px;
        background: #d9c9c9;
        transform-origin: left;
      }
      .bar.critical {
        background: var(--fp-primary);
      }
      .g0 { animation: fp-g0 ${DEMO_SECONDS}s ease-out infinite; }
      .g1 { animation: fp-g1 ${DEMO_SECONDS}s ease-out infinite; }
      .g2 { animation: fp-g2 ${DEMO_SECONDS}s ease-out infinite; }
      .g3 { animation: fp-g3 ${DEMO_SECONDS}s ease-out infinite; }
      .g4 { animation: fp-g4 ${DEMO_SECONDS}s ease-out infinite; }
      .bar.critical::after {
        content: '';
        position: absolute;
        inset: -3px;
        border-radius: 10px;
        border: 2px solid var(--fp-primary);
        opacity: 0;
        animation: fp-halo ${DEMO_SECONDS}s ease-in-out infinite;
      }
      .legend {
        display: flex;
        justify-content: center;
        gap: 18px;
        font-size: 12px;
        font-weight: 700;
        color: var(--fp-text-secondary);
      }
      .lg {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .sw {
        width: 14px;
        height: 8px;
        border-radius: 4px;
        background: #d9c9c9;
      }
      .sw.crit {
        background: var(--fp-primary);
      }
      @keyframes fp-halo {
        0%, 62% { opacity: 0; }
        72%, 88% { opacity: 1; }
        96%, 100% { opacity: 0; }
      }
      @keyframes fp-g0 {
        0%, 8% { transform: scaleX(0); }
        18%, 100% { transform: scaleX(1); }
      }
      @keyframes fp-g1 {
        0%, 16% { transform: scaleX(0); }
        26%, 100% { transform: scaleX(1); }
      }
      @keyframes fp-g2 {
        0%, 24% { transform: scaleX(0); }
        36%, 100% { transform: scaleX(1); }
      }
      @keyframes fp-g3 {
        0%, 34% { transform: scaleX(0); }
        44%, 100% { transform: scaleX(1); }
      }
      @keyframes fp-g4 {
        0%, 42% { transform: scaleX(0); }
        54%, 100% { transform: scaleX(1); }
      }
    `,
  ],
})
export class DemoTimelineComponent {
  readonly weeks = ['Week 1', 'Week 2', 'Week 3', 'Week 4'];
  readonly bars: Bar[] = [
    { name: 'Research', left: 0, width: 28, critical: true },
    { name: 'Design', left: 10, width: 30, critical: false },
    { name: 'Build', left: 28, width: 40, critical: true },
    { name: 'Write docs', left: 40, width: 30, critical: false },
    { name: 'Launch', left: 68, width: 30, critical: true },
  ];
}
