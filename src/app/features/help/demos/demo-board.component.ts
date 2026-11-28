import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { DEMO_BASE, DEMO_SECONDS } from './demo-base';

/** A card dragged from To do to Doing to Done. */
@Component({
  selector: 'app-demo-board',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="box">
      <div class="cols">
        <section class="lanecol">
          <h4>To do <span>2</span></h4>
          <div class="ph"></div>
          <div class="ph short"></div>
        </section>
        <section class="lanecol">
          <h4>Doing <span>1</span></h4>
          <div class="ph"></div>
        </section>
        <section class="lanecol done">
          <h4>Done <span>1</span></h4>
        </section>
        <div class="mover">
          <span class="mname">Essay</span>
          <span class="ok"><app-icon name="check" [size]="12" [strokeWidth]="3" /></span>
        </div>
      </div>
      <p class="caption">Drag a card to the next column. Dropping in Done ticks it off.</p>
    </div>
  `,
  styles: [
    DEMO_BASE,
    `
      .cols {
        position: relative;
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 10px;
      }
      .lanecol {
        height: 178px;
        padding: 10px;
        border-radius: 14px;
        background: var(--fp-bg-main);
        border: 1px solid var(--fp-border);
      }
      .lanecol h4 {
        margin: 0 0 8px;
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: var(--fp-text-secondary);
      }
      .lanecol h4 span {
        margin-left: 4px;
        padding: 0 6px;
        border-radius: 999px;
        background: #ffffff;
      }
      .ph {
        height: 32px;
        border-radius: 9px;
        background: #ffffff;
        border: 1px dashed var(--fp-border-strong);
        margin-bottom: 7px;
      }
      .ph.short {
        width: 70%;
      }
      .mover {
        position: absolute;
        top: 40px;
        left: calc(2 * ((100% - 20px) / 3 + 10px) + 8px);
        width: calc((100% - 20px) / 3 - 16px);
        height: 36px;
        padding: 0 10px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        border-radius: 10px;
        background: #ffffff;
        border: 1px solid var(--fp-border);
        border-left: 3px solid var(--fp-primary);
        box-shadow: var(--fp-shadow-elev-2);
        font-size: 12.5px;
        font-weight: 700;
        animation: fp-move ${DEMO_SECONDS}s ease-in-out infinite;
      }
      .ok {
        width: 18px;
        height: 18px;
        border-radius: 50%;
        background: var(--fp-success);
        color: #ffffff;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        animation: fp-ok ${DEMO_SECONDS}s ease-out infinite;
      }
      @keyframes fp-move {
        0%, 12% { left: 8px; transform: scale(1); }
        18% { transform: scale(1.06); }
        30%, 44% { left: calc((100% - 20px) / 3 + 10px + 8px); transform: scale(1); }
        50% { transform: scale(1.06); }
        62%, 100% { left: calc(2 * ((100% - 20px) / 3 + 10px) + 8px); transform: scale(1); }
      }
      @keyframes fp-ok {
        0%, 62% { opacity: 0; transform: scale(0.3); }
        70%, 100% { opacity: 1; transform: none; }
      }
    `,
  ],
})
export class DemoBoardComponent {}
