import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IconComponent } from '../../../shared/components/icon/icon.component';
import { DEMO_BASE, DEMO_SECONDS } from './demo-base';

/** Pressing Download backup and the file landing safely in Downloads. */
@Component({
  selector: 'app-demo-backup',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="box">
      <div class="pane top">
        <div class="ttl">
          <strong>Reports and backups</strong>
          <small>Everything is saved in this browser</small>
        </div>
        <span class="act"><app-icon name="download" [size]="14" /> Download backup</span>
      </div>
      <div class="bar" aria-hidden="true"><i></i></div>
      <div class="pane tray">
        <span class="tl">Downloads</span>
        <div class="file">
          <span class="fi"><app-icon name="file-json" [size]="18" /></span>
          <span class="fn">flowpart-backup.json</span>
          <span class="saved"><app-icon name="check" [size]="12" [strokeWidth]="3" /> Saved</span>
        </div>
      </div>
      <p class="caption">One file holds everything. Keep a copy somewhere safe.</p>
    </div>
  `,
  styles: [
    DEMO_BASE,
    `
      .top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 14px 16px;
      }
      .ttl {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
      }
      .ttl strong {
        font-size: 14px;
      }
      .ttl small {
        font-size: 11.5px;
        color: var(--fp-text-secondary);
      }
      .act {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 8px 14px;
        border-radius: 10px;
        background: var(--fp-primary);
        color: #ffffff;
        font-size: 12.5px;
        font-weight: 700;
        white-space: nowrap;
        animation: fp-press ${DEMO_SECONDS}s ease-in-out infinite;
      }
      .bar {
        height: 6px;
        border-radius: 999px;
        background: var(--fp-bg-hover);
        overflow: hidden;
      }
      .bar i {
        display: block;
        height: 100%;
        width: 100%;
        background: var(--fp-primary);
        transform-origin: left;
        animation: fp-fill ${DEMO_SECONDS}s linear infinite;
      }
      .tray {
        padding: 12px 16px 16px;
      }
      .tl {
        display: block;
        margin-bottom: 8px;
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 0.07em;
        text-transform: uppercase;
        color: var(--fp-text-muted);
      }
      .file {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 9px 12px;
        border-radius: 12px;
        background: var(--fp-bg-main);
        border: 1px solid var(--fp-border);
        animation: fp-file ${DEMO_SECONDS}s ease-out infinite;
      }
      .fi {
        width: 32px;
        height: 32px;
        border-radius: 9px;
        background: var(--fp-primary-soft);
        color: var(--fp-primary);
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .fn {
        font-size: 13px;
        font-weight: 700;
        color: var(--fp-text-primary);
      }
      .saved {
        margin-left: auto;
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 3px 10px;
        border-radius: 999px;
        background: var(--fp-success-soft);
        color: var(--fp-success);
        font-size: 11.5px;
        font-weight: 800;
        animation: fp-saved ${DEMO_SECONDS}s ease-out infinite;
      }
      @keyframes fp-press {
        0%, 12% { transform: none; }
        16% { transform: scale(0.92); }
        20%, 100% { transform: none; }
      }
      @keyframes fp-fill {
        0%, 20% { transform: scaleX(0); }
        50%, 100% { transform: scaleX(1); }
      }
      @keyframes fp-saved {
        0%, 52% { opacity: 0; transform: scale(0.6); }
        60%, 100% { opacity: 1; transform: none; }
      }
      @keyframes fp-file {
        0%, 34% { opacity: 0; transform: translateY(-26px) scale(0.96); }
        46%, 100% { opacity: 1; transform: none; }
      }
    `,
  ],
})
export class DemoBackupComponent {}
