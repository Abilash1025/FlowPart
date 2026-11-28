import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { DEMO_BASE, DEMO_SECONDS } from './demo-base';

/** Choosing a ready-made plan and watching its tasks appear. */
@Component({
  selector: 'app-demo-starters',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="box">
      <div class="plans">
        <div class="pane plan pick">
          <span class="pi"><app-icon name="graduation-cap" [size]="16" /></span>
          <strong>Exam Preparation</strong>
          <small>Two-week study plan</small>
          <span class="chk"><app-icon name="check" [size]="11" [strokeWidth]="3" /></span>
        </div>
        <div class="pane plan">
          <span class="pi"><app-icon name="calendar-check" [size]="16" /></span>
          <strong>My Work Week</strong>
          <small>A weekly routine</small>
        </div>
        <div class="pane plan">
          <span class="pi"><app-icon name="briefcase-business" [size]="16" /></span>
          <strong>Job Search</strong>
          <small>Stay organised</small>
        </div>
      </div>
      <div class="list">
        <div class="pane line r1"><span class="circle"></span><span class="name">Make a study timetable</span><span class="due">Today</span></div>
        <div class="pane line r2"><span class="circle"></span><span class="name">Read chapter 1 and 2</span><span class="due">Tomorrow</span></div>
        <div class="pane line r3"><span class="circle"></span><span class="name">Practice past questions</span><span class="due">In 3 days</span></div>
        <div class="pane line r4"><span class="circle"></span><span class="name">Mock exam</span><span class="due">In 9 days</span></div>
      </div>
      <p class="caption">Pick a plan and your tasks are ready in seconds.</p>
    </div>
  `,
  styles: [
    DEMO_BASE,
    `
      .plans {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 10px;
      }
      .plan {
        position: relative;
        padding: 10px 11px;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .plan strong {
        font-size: 12.5px;
        color: var(--fp-text-primary);
      }
      .plan small {
        font-size: 11px;
        color: var(--fp-text-secondary);
      }
      .pi {
        width: 28px;
        height: 28px;
        border-radius: 9px;
        background: var(--fp-primary-soft);
        color: var(--fp-primary);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        margin-bottom: 4px;
      }
      .chk {
        position: absolute;
        top: 8px;
        right: 8px;
        width: 18px;
        height: 18px;
        border-radius: 50%;
        background: var(--fp-primary);
        color: #ffffff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        animation: fp-badge ${DEMO_SECONDS}s ease-out infinite;
      }
      .plan.pick {
        border-color: var(--fp-primary);
        background: var(--fp-primary-soft);
        animation: fp-pick ${DEMO_SECONDS}s ease-in-out infinite;
      }
      .list {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .line {
        padding: 7px 12px;
      }
      .r1 { animation: fp-r1 ${DEMO_SECONDS}s ease-out infinite; }
      .r2 { animation: fp-r2 ${DEMO_SECONDS}s ease-out infinite; }
      .r3 { animation: fp-r3 ${DEMO_SECONDS}s ease-out infinite; }
      .r4 { animation: fp-r4 ${DEMO_SECONDS}s ease-out infinite; }
      @keyframes fp-pick {
        0%, 14% { border-color: var(--fp-border); background: #ffffff; transform: none; }
        20% { transform: scale(1.05); }
        26%, 100% { border-color: var(--fp-primary); background: var(--fp-primary-soft); transform: none; }
      }
      @keyframes fp-badge {
        0%, 20% { opacity: 0; transform: scale(0.3); }
        28%, 100% { opacity: 1; transform: none; }
      }
      @keyframes fp-r1 {
        0%, 34% { opacity: 0; transform: translateY(8px) scale(0.96); }
        42%, 100% { opacity: 1; transform: none; }
      }
      @keyframes fp-r2 {
        0%, 40% { opacity: 0; transform: translateY(8px) scale(0.96); }
        48%, 100% { opacity: 1; transform: none; }
      }
      @keyframes fp-r3 {
        0%, 46% { opacity: 0; transform: translateY(8px) scale(0.96); }
        54%, 100% { opacity: 1; transform: none; }
      }
      @keyframes fp-r4 {
        0%, 52% { opacity: 0; transform: translateY(8px) scale(0.96); }
        60%, 100% { opacity: 1; transform: none; }
      }
    `,
  ],
})
export class DemoStartersComponent {}
