import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { DEMO_BASE, DEMO_SECONDS } from './demo-base';

/** Ticking a task off, then the next copy of a repeating task appearing. */
@Component({
  selector: 'app-demo-tick',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="box">
      <div class="pane line first">
        <span class="circle done"><app-icon name="check" [size]="13" [strokeWidth]="3" /></span>
        <span class="name">Review notes<i class="strike"></i></span>
        <span class="rep"><app-icon name="repeat" [size]="12" /> Every week</span>
      </div>
      <div class="pill"><app-icon name="party-popper" [size]="14" /> Done. The next one is ready.</div>
      <div class="pane line next">
        <span class="circle"></span>
        <span class="name">Review notes</span>
        <span class="rep"><app-icon name="repeat" [size]="12" /> Every week</span>
        <span class="due">Next Friday</span>
      </div>
      <p class="caption">Tick the circle. Repeating tasks come back by themselves.</p>
    </div>
  `,
  styles: [
    DEMO_BASE,
    `
      .circle.done {
        background: var(--fp-success);
        border-color: var(--fp-success);
        animation: fp-fill ${DEMO_SECONDS}s ease-in-out infinite;
      }
      .circle.done app-icon {
        animation: fp-tick ${DEMO_SECONDS}s ease-out infinite;
      }
      .strike {
        position: absolute;
        left: 0;
        right: 0;
        top: 50%;
        height: 2px;
        background: var(--fp-text-muted);
        transform-origin: left;
        animation: fp-strike ${DEMO_SECONDS}s ease-out infinite;
      }
      .first .name {
        color: var(--fp-text-muted);
      }
      .rep {
        margin-left: auto;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        font-size: 11.5px;
        font-weight: 700;
        color: var(--fp-text-secondary);
      }
      .next .rep {
        margin-left: 0;
      }
      .pill {
        align-self: center;
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 7px 14px;
        border-radius: 999px;
        background: var(--fp-success-soft);
        color: var(--fp-success);
        font-size: 12.5px;
        font-weight: 700;
        animation: fp-toast ${DEMO_SECONDS}s ease-out infinite;
      }
      .next {
        animation: fp-next ${DEMO_SECONDS}s ease-out infinite;
      }
      @keyframes fp-fill {
        0%, 22% { background: #ffffff; border-color: var(--fp-border-strong); transform: scale(1); }
        27% { transform: scale(1.25); }
        32%, 100% { background: var(--fp-success); border-color: var(--fp-success); transform: scale(1); }
      }
      @keyframes fp-tick {
        0%, 24% { opacity: 0; transform: scale(0.3); }
        32%, 100% { opacity: 1; transform: none; }
      }
      @keyframes fp-strike {
        0%, 30% { transform: scaleX(0); }
        40%, 100% { transform: scaleX(1); }
      }
      @keyframes fp-toast {
        0%, 37.99% { opacity: 0; }
        38%, 72% { opacity: 1; }
        72.01%, 100% { opacity: 0; }
      }
      @keyframes fp-next {
        0%, 46% { opacity: 0; transform: translateY(8px) scale(0.96); }
        56%, 100% { opacity: 1; transform: none; }
      }
    `,
  ],
})
export class DemoTickComponent {}
