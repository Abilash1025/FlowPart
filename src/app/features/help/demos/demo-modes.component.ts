import { ChangeDetectionStrategy, Component } from '@angular/core';
import { DEMO_BASE, DEMO_SECONDS } from './demo-base';

/** The Simple / Advanced switch and the menu growing and shrinking. */
@Component({
  selector: 'app-demo-modes',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="box">
      <div class="stage">
        <div class="pane menu">
          @for (item of everyday; track item) {
            <div class="mi">{{ item }}</div>
          }
          <div class="extras">
            @for (item of advanced; track item) {
              <div class="mi extra">{{ item }}</div>
            }
          </div>
          <div class="switch" aria-hidden="true">
            <span class="thumb"></span>
            <span class="lab l1">Simple</span>
            <span class="lab l2">Advanced</span>
          </div>
        </div>
        <div class="says">
          <p class="s1"><strong>Simple</strong> shows only the everyday tools.</p>
          <p class="s2"><strong>Advanced</strong> adds every planning tool.</p>
        </div>
      </div>
      <p class="caption">Switch any time. Nothing you made is ever deleted.</p>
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
      .mi {
        padding: 7px 10px;
        border-radius: 9px;
        font-size: 12.5px;
        font-weight: 700;
        color: var(--fp-text-secondary);
        background: var(--fp-bg-main);
      }
      .mi:first-child {
        background: var(--fp-primary-soft);
        color: var(--fp-primary);
      }
      .extras {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .extra {
        overflow: hidden;
        max-height: 34px;
        animation: fp-extra ${DEMO_SECONDS}s ease-in-out infinite;
      }
      .switch {
        position: relative;
        display: grid;
        grid-template-columns: 1fr 1fr;
        margin-top: 6px;
        height: 30px;
        border-radius: 10px;
        background: var(--fp-bg-hover);
        font-size: 11.5px;
        font-weight: 800;
      }
      .thumb {
        position: absolute;
        top: 3px;
        bottom: 3px;
        left: 50%;
        width: calc(50% - 3px);
        border-radius: 8px;
        background: var(--fp-primary);
        animation: fp-thumb ${DEMO_SECONDS}s ease-in-out infinite;
      }
      .lab {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        color: var(--fp-text-secondary);
      }
      .l1 { animation: fp-l1 ${DEMO_SECONDS}s linear infinite; }
      .l2 { animation: fp-l2 ${DEMO_SECONDS}s linear infinite; color: #ffffff; }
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
      .s2 { animation: fp-s2 ${DEMO_SECONDS}s linear infinite; }
      @keyframes fp-extra {
        0%, 28% { max-height: 0; opacity: 0; padding-top: 0; padding-bottom: 0; }
        38%, 66% { max-height: 34px; opacity: 1; padding-top: 7px; padding-bottom: 7px; }
        76%, 100% { max-height: 0; opacity: 0; padding-top: 0; padding-bottom: 0; }
      }
      @keyframes fp-thumb {
        0%, 26% { left: 3px; }
        34%, 66% { left: 50%; }
        74%, 100% { left: 3px; }
      }
      @keyframes fp-l1 {
        0%, 26% { color: #ffffff; }
        34%, 66% { color: var(--fp-text-secondary); }
        74%, 100% { color: #ffffff; }
      }
      @keyframes fp-l2 {
        0%, 26% { color: var(--fp-text-secondary); }
        34%, 66% { color: #ffffff; }
        74%, 100% { color: var(--fp-text-secondary); }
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
  readonly everyday = ['Today', 'My Tasks', 'Projects', 'Reports'];
  readonly advanced = ['Dashboard', 'Timeline Planner', 'Risk Analysis'];
}
