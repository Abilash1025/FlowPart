import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { DEMO_BASE, DEMO_SECONDS } from './demo-base';

/** Typing a sentence, the labels it understands, then the new task. */
@Component({
  selector: 'app-demo-type',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="box">
      <div class="pane qa">
        <span class="plus"><app-icon name="plus" [size]="16" /></span>
        <span class="typed">Read chapter 4 friday !high #biology</span>
        <span class="spacer"></span>
        <span class="go">Add task</span>
      </div>
      <div class="chips">
        <span class="chip k1"><app-icon name="calendar" [size]="12" /> Friday</span>
        <span class="chip k2"><app-icon name="flag" [size]="12" /> high</span>
        <span class="chip k3"><app-icon name="tag" [size]="12" /> biology</span>
      </div>
      <div class="pane line task">
        <span class="circle"></span>
        <span class="name">Read chapter 4</span>
        <span class="due">Friday</span>
        <span class="prio"></span>
      </div>
      <p class="caption">Type it your way. FlowPart reads the date, priority and tag.</p>
    </div>
  `,
  styles: [
    DEMO_BASE,
    `
      .qa {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 12px 14px;
      }
      .plus {
        width: 28px;
        height: 28px;
        border-radius: 9px;
        background: var(--fp-primary-soft);
        color: var(--fp-primary);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .typed {
        display: inline-block;
        flex: 0 1 auto;
        min-width: 0;
        width: 36ch;
        overflow: hidden;
        white-space: nowrap;
        font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
        font-size: 13px;
        font-weight: 600;
        color: var(--fp-text-primary);
        border-right: 2px solid var(--fp-primary);
        animation:
          fp-type ${DEMO_SECONDS}s steps(36, end) infinite,
          fp-caret 0.8s step-end infinite;
      }
      .spacer {
        flex: 1;
      }
      .go {
        padding: 7px 14px;
        border-radius: 10px;
        background: var(--fp-primary);
        color: #ffffff;
        font-size: 12.5px;
        font-weight: 700;
        white-space: nowrap;
        animation: fp-press ${DEMO_SECONDS}s ease-in-out infinite;
      }
      .chips {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        padding-left: 4px;
      }
      .k1 { animation: fp-k1 ${DEMO_SECONDS}s ease-out infinite; }
      .k2 { animation: fp-k2 ${DEMO_SECONDS}s ease-out infinite; }
      .k3 { animation: fp-k3 ${DEMO_SECONDS}s ease-out infinite; }
      .task {
        animation: fp-task ${DEMO_SECONDS}s ease-out infinite;
      }
      @keyframes fp-type {
        0%, 5% { width: 0; }
        40%, 100% { width: 36ch; }
      }
      @keyframes fp-caret {
        50% { border-right-color: transparent; }
      }
      @keyframes fp-press {
        0%, 56% { transform: none; }
        59% { transform: scale(0.9); }
        63%, 100% { transform: none; }
      }
      @keyframes fp-k1 {
        0%, 42% { opacity: 0; transform: translateY(8px) scale(0.96); }
        48%, 100% { opacity: 1; transform: none; }
      }
      @keyframes fp-k2 {
        0%, 46% { opacity: 0; transform: translateY(8px) scale(0.96); }
        52%, 100% { opacity: 1; transform: none; }
      }
      @keyframes fp-k3 {
        0%, 50% { opacity: 0; transform: translateY(8px) scale(0.96); }
        56%, 100% { opacity: 1; transform: none; }
      }
      @keyframes fp-task {
        0%, 60% { opacity: 0; transform: translateY(-12px) scale(0.96); }
        68%, 100% { opacity: 1; transform: none; }
      }
    `,
  ],
})
export class DemoTypeComponent {}
