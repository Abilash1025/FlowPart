import { ChangeDetectionStrategy, Component } from '@angular/core';
import { DEMO_BASE, DEMO_SECONDS } from './demo-base';

/** A task chip dragged from Wednesday to Friday. */
@Component({
  selector: 'app-demo-calendar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="box">
      <div class="grid">
        @for (d of days; track d.name) {
          <div class="day" [class.target]="d.name === 'Fri'">
            <span class="dn">{{ d.name }}</span>
            <span class="dd">{{ d.num }}</span>
          </div>
        }
        <div class="chipmove">Essay</div>
      </div>
      <div class="note"><span class="n1">Due Wednesday</span><span class="n2">Due Friday</span></div>
      <p class="caption">Drag a task onto another day to change its due date.</p>
    </div>
  `,
  styles: [
    DEMO_BASE,
    `
      .grid {
        position: relative;
        display: grid;
        grid-template-columns: repeat(7, minmax(0, 1fr));
        gap: 6px;
      }
      .day {
        height: 128px;
        padding: 8px 6px;
        border-radius: 12px;
        background: #ffffff;
        border: 1px solid var(--fp-border);
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .dn {
        font-size: 10.5px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: var(--fp-text-muted);
      }
      .dd {
        font-size: 15px;
        font-weight: 800;
        color: var(--fp-text-primary);
      }
      .day.target {
        animation: fp-target ${DEMO_SECONDS}s ease-in-out infinite;
      }
      .chipmove {
        position: absolute;
        top: 58px;
        left: calc(4 * ((100% - 36px) / 7 + 6px) + 4px);
        width: calc((100% - 36px) / 7 - 8px);
        padding: 4px 6px;
        border-radius: 8px;
        background: var(--fp-primary-soft);
        border-left: 3px solid var(--fp-primary);
        color: var(--fp-primary);
        font-size: 11px;
        font-weight: 800;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        animation: fp-hop ${DEMO_SECONDS}s ease-in-out infinite;
      }
      .note {
        position: relative;
        height: 18px;
        text-align: center;
        font-size: 12px;
        font-weight: 700;
        color: var(--fp-text-secondary);
      }
      .note span {
        position: absolute;
        left: 0;
        right: 0;
      }
      .n1 { animation: fp-n1 ${DEMO_SECONDS}s linear infinite; opacity: 0; }
      .n2 { animation: fp-n2 ${DEMO_SECONDS}s linear infinite; color: var(--fp-primary); }
      @keyframes fp-hop {
        0%, 14% { left: calc(2 * ((100% - 36px) / 7 + 6px) + 4px); transform: scale(1); box-shadow: none; }
        22% { transform: scale(1.12); box-shadow: var(--fp-shadow-elev-2); }
        40% { left: calc(4 * ((100% - 36px) / 7 + 6px) + 4px); transform: scale(1.12); box-shadow: var(--fp-shadow-elev-2); }
        48%, 100% { left: calc(4 * ((100% - 36px) / 7 + 6px) + 4px); transform: scale(1); box-shadow: none; }
      }
      @keyframes fp-target {
        0%, 24% { background: #ffffff; border-color: var(--fp-border); }
        36%, 52% { background: var(--fp-primary-soft); border-color: var(--fp-primary); }
        60%, 100% { background: #ffffff; border-color: var(--fp-border); }
      }
      @keyframes fp-n1 {
        0%, 0.99% { opacity: 0; }
        1%, 30% { opacity: 1; }
        30.01%, 100% { opacity: 0; }
      }
      @keyframes fp-n2 {
        0%, 47.99% { opacity: 0; }
        48%, 92% { opacity: 1; }
        92.01%, 100% { opacity: 0; }
      }
    `,
  ],
})
export class DemoCalendarComponent {
  readonly days = [
    { name: 'Mon', num: 9 },
    { name: 'Tue', num: 10 },
    { name: 'Wed', num: 11 },
    { name: 'Thu', num: 12 },
    { name: 'Fri', num: 13 },
    { name: 'Sat', num: 14 },
    { name: 'Sun', num: 15 },
  ];
}
