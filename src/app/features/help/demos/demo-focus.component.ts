import { ChangeDetectionStrategy, Component } from '@angular/core';
import { DEMO_BASE, DEMO_SECONDS } from './demo-base';

/** The focus ring filling up, the clock counting down, then a short break. */
@Component({
  selector: 'app-demo-focus',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="box center">
      <div class="ringwrap">
        <svg viewBox="0 0 120 120" width="170" height="170" aria-hidden="true">
          <circle cx="60" cy="60" r="52" fill="none" stroke="#F1EBEB" stroke-width="9" />
          <circle class="arc" cx="60" cy="60" r="52" fill="none" stroke="#4F0606" stroke-width="9" stroke-linecap="round" stroke-dasharray="326.7" stroke-dashoffset="82" transform="rotate(-90 60 60)" />
        </svg>
        <div class="clock">
          <span class="t t0">25:00</span>
          <span class="t t1">20:00</span>
          <span class="t t2">15:00</span>
          <span class="t t3">10:00</span>
          <span class="t t4">05:00</span>
          <span class="t tb">05:00</span>
        </div>
      </div>
      <div class="phase">
        <span class="p1">Focus on one task</span>
        <span class="p2">Take a short break</span>
      </div>
      <div class="rules">
        <span class="chip">25 minutes focus</span>
        <span class="chip rest">5 minutes rest</span>
      </div>
    </div>
  `,
  styles: [
    DEMO_BASE,
    `
      .center {
        align-items: center;
        gap: 10px;
      }
      .ringwrap {
        position: relative;
        width: 170px;
        height: 170px;
      }
      .clock {
        position: absolute;
        inset: 0;
      }
      .t {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 32px;
        font-weight: 800;
        letter-spacing: -0.02em;
        color: var(--fp-primary);
        font-variant-numeric: tabular-nums;
        opacity: 0;
      }
      .t.t4 {
        opacity: 1;
      }
      .tb { color: var(--fp-success); }
      .arc { animation: fp-arc ${DEMO_SECONDS}s linear infinite; }
      .t0 { animation: fp-t0 ${DEMO_SECONDS}s linear infinite; }
      .t1 { animation: fp-t1 ${DEMO_SECONDS}s linear infinite; }
      .t2 { animation: fp-t2 ${DEMO_SECONDS}s linear infinite; }
      .t3 { animation: fp-t3 ${DEMO_SECONDS}s linear infinite; }
      .t4 { animation: fp-t4 ${DEMO_SECONDS}s linear infinite; }
      .tb { animation: fp-tb ${DEMO_SECONDS}s linear infinite; }
      .phase {
        position: relative;
        height: 20px;
        width: 100%;
        text-align: center;
        font-size: 13px;
        font-weight: 700;
      }
      .phase span {
        position: absolute;
        left: 0;
        right: 0;
      }
      .p1 { color: var(--fp-primary); animation: fp-p1 ${DEMO_SECONDS}s linear infinite; }
      .p2 { color: var(--fp-success); opacity: 0; animation: fp-p2 ${DEMO_SECONDS}s linear infinite; }
      .rules {
        display: flex;
        gap: 8px;
      }
      .chip.rest {
        background: var(--fp-success-soft);
        color: var(--fp-success);
      }
      @keyframes fp-arc {
        0%, 4% { stroke-dashoffset: 326.7; stroke: #4F0606; }
        76% { stroke-dashoffset: 0; stroke: #4F0606; }
        77% { stroke-dashoffset: 0; stroke: #26845B; }
        92%, 100% { stroke-dashoffset: 326.7; stroke: #26845B; }
      }
      @keyframes fp-t0 {
        0%, 15% { opacity: 1; }
        15.01%, 100% { opacity: 0; }
      }
      @keyframes fp-t1 {
        0%, 14.99% { opacity: 0; }
        15%, 30% { opacity: 1; }
        30.01%, 100% { opacity: 0; }
      }
      @keyframes fp-t2 {
        0%, 29.99% { opacity: 0; }
        30%, 45% { opacity: 1; }
        45.01%, 100% { opacity: 0; }
      }
      @keyframes fp-t3 {
        0%, 44.99% { opacity: 0; }
        45%, 60% { opacity: 1; }
        60.01%, 100% { opacity: 0; }
      }
      @keyframes fp-t4 {
        0%, 59.99% { opacity: 0; }
        60%, 76% { opacity: 1; }
        76.01%, 100% { opacity: 0; }
      }
      @keyframes fp-tb {
        0%, 76.99% { opacity: 0; }
        77%, 92% { opacity: 1; }
        92.01%, 100% { opacity: 0; }
      }
      @keyframes fp-p1 {
        0%, 76% { opacity: 1; }
        76.01%, 100% { opacity: 0; }
      }
      @keyframes fp-p2 {
        0%, 76.99% { opacity: 0; }
        77%, 100% { opacity: 1; }
        100.01%, 100% { opacity: 0; }
      }
    `,
  ],
})
export class DemoFocusComponent {}
