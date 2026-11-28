import { ChangeDetectionStrategy, Component, HostListener, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { HelpService } from '../../../core/services/help.service';
import { helpForUrl } from '../../../core/utilities/guidance.util';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'app-help-panel',
  standalone: true,
  imports: [RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (help.isOpen()) {
      <div class="fp-modal-backdrop" (click)="help.close()">
        <div
          class="fp-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="fp-help-title"
          (click)="$event.stopPropagation()"
        >
          <div class="fp-modal-header">
            <div class="d-flex align-items-center gap-2">
              <div class="fp-help-icon"><app-icon name="circle-help" [size]="18" /></div>
              <div>
                <h2 id="fp-help-title" class="fp-section-title m-0">{{ page().title }}</h2>
                <p class="fp-subtitle m-0">Quick guide for this page</p>
              </div>
            </div>
            <button type="button" class="fp-btn fp-btn-icon" (click)="help.close()" aria-label="Close help">
              <app-icon name="x" [size]="16" />
            </button>
          </div>

          <div class="fp-modal-body">
            <p class="fp-help-summary">{{ page().summary }}</p>

            <ol class="fp-help-steps">
              @for (step of page().steps; track step) {
                <li>{{ step }}</li>
              }
            </ol>

            @if (page().tip; as tip) {
              <div class="fp-help-tip">
                <app-icon name="lightbulb" [size]="15" />
                <span>{{ tip }}</span>
              </div>
            }

            <div class="fp-help-keys">
              <div class="fp-help-keys-title">Handy shortcuts</div>
              <div class="d-flex justify-content-between"><span>Undo</span><code>Ctrl + Z</code></div>
              <div class="d-flex justify-content-between"><span>Redo</span><code>Ctrl + Y</code></div>
              <div class="d-flex justify-content-between"><span>Close a dialog</span><code>Esc</code></div>
            </div>
          </div>

          <div class="fp-modal-footer">
            <a routerLink="/help" class="fp-btn me-auto" (click)="help.close()">
              <app-icon name="circle-play" [size]="14" />
              <span>Watch the animated guide</span>
            </a>
            <button type="button" class="fp-btn fp-btn-primary" (click)="help.close()">Got it</button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [
    `
      .fp-help-icon {
        width: 38px;
        height: 38px;
        border-radius: 12px;
        background: var(--fp-primary);
        color: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .fp-help-summary {
        font-size: 14px;
        line-height: 1.6;
        color: var(--fp-text-primary);
        margin: 0 0 14px;
      }
      .fp-help-steps {
        margin: 0 0 16px;
        padding-left: 0;
        list-style: none;
        counter-reset: step;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .fp-help-steps li {
        counter-increment: step;
        position: relative;
        padding: 10px 12px 10px 46px;
        border: 1px solid var(--fp-border);
        border-radius: 12px;
        font-size: 13.5px;
        line-height: 1.5;
      }
      .fp-help-steps li::before {
        content: counter(step);
        position: absolute;
        left: 12px;
        top: 9px;
        width: 24px;
        height: 24px;
        border-radius: 50%;
        background: var(--fp-primary-soft);
        color: var(--fp-primary);
        font-weight: 800;
        font-size: 12px;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .fp-help-tip {
        display: flex;
        align-items: flex-start;
        gap: 9px;
        padding: 11px 13px;
        border-radius: 12px;
        border: 1px solid var(--fp-primary-border);
        background: var(--fp-primary-soft);
        color: var(--fp-primary-dark);
        font-size: 13px;
        margin-bottom: 16px;
      }
      .fp-help-keys {
        border-top: 1px solid var(--fp-border);
        padding-top: 12px;
        font-size: 12.5px;
        color: var(--fp-text-secondary);
        display: flex;
        flex-direction: column;
        gap: 5px;
      }
      .fp-help-keys-title {
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--fp-text-muted);
      }
    `,
  ],
})
export class HelpPanelComponent {
  readonly help = inject(HelpService);
  private readonly router = inject(Router);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
      startWith(this.router.url)
    ),
    { initialValue: '/dashboard' }
  );

  readonly page = computed(() => helpForUrl(this.url()));

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.help.isOpen()) this.help.close();
  }
}
