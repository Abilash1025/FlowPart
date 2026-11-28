import { ChangeDetectionStrategy, Component } from '@angular/core';
import { DEMO_BASE, DEMO_SECONDS } from './demo-base';

/** The sidebar groups: Tasks and Diagrams stay open, Insights opens and closes. */
@Component({
  selector: 'app-demo-modes',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="box">
      <div class="stage">
        <div class="pane menu">
          <div class="mi">Dashboard</div>
          <div class="group">Tasks</div>
          @for (item of tasks; track item; let first = $first) {
            <div class="mi" [class.on]="first">{{ item }}</div>
          }
          <div class="group">Diagrams</div>
          @for (item of diagrams; track item) {
            <div class="mi">{{ item }}</div>
          }
          <div class="insights-head">
            <span class="group">Insights</span>
            <span class="chev" aria-hidden="true">&#9662;</span>
          </div>
          <div class="extras">
            @for (item of insights; track item) {
              <div class="mi extra">{{ item }}</div>
            }
          </div>
        </div>
        <div class="says">
          <p class="s1"><strong>Dashboard</strong>, <strong>Tasks</strong> and <strong>Diagrams</strong> are always open.</p>
          <p class="s2"><strong>Insights</strong> opens the deeper tools when you need them.</p>
        </div>
      </div>
      <p class="caption">Press Insights to open or close it. Nothing is hidden or deleted.</p>
    </div>
  `,
  styles: [
    DEMO_BASE,
    `
      .stage {
        display: grid;
        grid-template-columns: 190px minmax(0, 1fr);
        gap: 18px;
        align-items: center;
      }
      .menu {
        padding: 12px;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .group {
        font-size: 9.5px;
        font-weight: 800;
        letter-spacing: 0.09em;
        text-transform: uppercase;
        color: var(--fp-text-muted);
        padding: 4px 4px 2px;
      }
      .mi {
        padding: 6px 10px;
        border-radius: 9px;
        font-size: 12px;
        font-weight: 700;
        color: var(--fp-text-secondary);
        background: var(--fp-bg-main);
      }
      .mi.on {
        background: var(--fp-primary-soft);
        color: var(--fp-primary);
      }
      .insights-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-top: 4px;
      }
      .chev {
        display: inline-block;
        font-size: 11px;
        color: var(--fp-primary);
        animation: fp-chev ${DEMO_SECONDS}s ease-in-out infinite;
      }
      .extras {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .extra {
        overflow: hidden;
        max-height: 0;
        opacity: 0;
        animation: fp-extra ${DEMO_SECONDS}s ease-in-out infinite;
      }
      .says {
        position: relative;
        height: 56px;
        font-size: 14px;
        color: var(--fp-text-primary);
      }
      .says p {
        position: absolute;
        inset: 0;
        margin: 0;
        line-height: 1.45;
      }
      .s1 { animation: fp-s1 ${DEMO_SECONDS}s linear infinite; opacity: 0; }
      .s2 { animation: fp-s2 ${DEMO_SECONDS}s linear infinite; opacity: 0; }
      @keyframes fp-chev {
        0%, 26% { transform: rotate(0deg); }
        34%, 66% { transform: rotate(180deg); }
        74%, 100% { transform: rotate(0deg); }
      }
      @keyframes fp-extra {
        0%, 28% { max-height: 0; opacity: 0; padding-top: 0; padding-bottom: 0; }
        38%, 66% { max-height: 34px; opacity: 1; padding-top: 6px; padding-bottom: 6px; }
        76%, 100% { max-height: 0; opacity: 0; padding-top: 0; padding-bottom: 0; }
      }
      @keyframes fp-s1 {
        0%, 0.99% { opacity: 0; }
        1%, 30% { opacity: 1; }
        30.01%, 100% { opacity: 0; }
      }
      @keyframes fp-s2 {
        0%, 35.99% { opacity: 0; }
        36%, 70% { opacity: 1; }
        70.01%, 100% { opacity: 0; }
      }
    `,
  ],
})
export class DemoModesComponent {
  readonly tasks = ['Today', 'My Tasks', 'Projects'];
  readonly diagrams = ['Visual Workspace', 'Timeline Planner'];
  readonly insights = ['Scenario Lab', 'Risk Analysis'];
}
