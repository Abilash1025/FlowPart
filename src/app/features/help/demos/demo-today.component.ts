import { ChangeDetectionStrategy, Component } from '@angular/core';
import { DEMO_BASE, DEMO_SECONDS } from './demo-base';

/** The Today screen: sections fade in and the weekly ring fills. */
@Component({
  selector: 'app-demo-today',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="box">
      <div class="layout">
        <div class="list">
          <p class="h late s1">Overdue <b>1</b></p>
          <div class="pane line s1">
            <span class="circle"></span><span class="name">Hand in form</span><span class="due late">2 days overdue</span>
          </div>
          <p class="h s2">Today <b>2</b></p>
          <div class="pane line s2">
            <span class="circle"></span><span class="name">Lab report</span><span class="due">Today</span>
          </div>
          <div class="pane line s3">
            <span class="circle"></span><span class="name">Study group</span><span class="due">Today</span>
          </div>
          <p class="h s4">Next 7 days <b>1</b></p>
          <div class="pane line s4">
            <span class="circle"></span><span class="name">Dentist</span><span class="due">Tomorrow</span>
          </div>
        </div>
        <div class="pane week s5">
          <p class="wk">Your week</p>
          <div class="ringwrap">
            <svg viewBox="0 0 80 80" width="92" height="92" aria-hidden="true">
              <circle cx="40" cy="40" r="30" fill="none" stroke="#F1EBEB" stroke-width="8" />
              <circle class="arc" cx="40" cy="40" r="30" fill="none" stroke="#4F0606" stroke-width="8" stroke-linecap="round" stroke-dasharray="188.5" stroke-dashoffset="75" transform="rotate(-90 40 40)" />
            </svg>
            <span class="pct">60%</span>
          </div>
          <p class="sub">3 of 5 done</p>
        </div>
      </div>
      <p class="caption">What is late, what is due now, and how your week is going.</p>
    </div>
  `,
  styles: [
    DEMO_BASE,
    `
      .layout {
        display: grid;
        grid-template-columns: minmax(0, 1fr) 128px;
        gap: 14px;
        align-items: start;
      }
      .list {
        display: flex;
        flex-direction: column;
        gap: 7px;
        min-width: 0;
      }
      .h {
        margin: 4px 0 0;
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 0.07em;
        text-transform: uppercase;
        color: var(--fp-text-secondary);
      }
      .h b {
        margin-left: 4px;
        padding: 0 7px;
        border-radius: 999px;
        background: var(--fp-bg-hover);
      }
      .h.late,
      .due.late {
        color: var(--fp-danger);
      }
      .line {
        padding: 7px 12px;
      }
      .week {
        padding: 12px 8px;
        text-align: center;
      }
      .wk {
        margin: 0 0 6px;
        font-size: 12px;
        font-weight: 800;
        color: var(--fp-text-primary);
      }
      .ringwrap {
        position: relative;
        display: inline-block;
      }
      .pct {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 17px;
        font-weight: 800;
        color: var(--fp-primary);
      }
      .sub {
        margin: 6px 0 0;
        font-size: 11.5px;
        color: var(--fp-text-secondary);
        font-weight: 600;
      }
      .s1 { animation: fp-s1 ${DEMO_SECONDS}s ease-out infinite; }
      .s2 { animation: fp-s2 ${DEMO_SECONDS}s ease-out infinite; }
      .s3 { animation: fp-s3 ${DEMO_SECONDS}s ease-out infinite; }
      .s4 { animation: fp-s4 ${DEMO_SECONDS}s ease-out infinite; }
      .s5 { animation: fp-s5 ${DEMO_SECONDS}s ease-out infinite; }
      .arc { animation: fp-arc ${DEMO_SECONDS}s ease-in-out infinite; }
      .pct { animation: fp-pct ${DEMO_SECONDS}s ease-out infinite; }
      @keyframes fp-arc {
        0%, 40% { stroke-dashoffset: 188.5; }
        70%, 100% { stroke-dashoffset: 75; }
      }
      @keyframes fp-pct {
        0%, 50% { opacity: 0; }
        66%, 100% { opacity: 1; }
      }
      @keyframes fp-s1 {
        0%, 8% { opacity: 0; transform: translateY(8px) scale(0.96); }
        16%, 100% { opacity: 1; transform: none; }
      }
      @keyframes fp-s2 {
        0%, 16% { opacity: 0; transform: translateY(8px) scale(0.96); }
        24%, 100% { opacity: 1; transform: none; }
      }
      @keyframes fp-s3 {
        0%, 22% { opacity: 0; transform: translateY(8px) scale(0.96); }
        30%, 100% { opacity: 1; transform: none; }
      }
      @keyframes fp-s4 {
        0%, 30% { opacity: 0; transform: translateY(8px) scale(0.96); }
        38%, 100% { opacity: 1; transform: none; }
      }
      @keyframes fp-s5 {
        0%, 36% { opacity: 0; transform: translateY(8px) scale(0.96); }
        46%, 100% { opacity: 1; transform: none; }
      }
    `,
  ],
})
export class DemoTodayComponent {}
