import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ToastService, ToastVariant } from '../../../core/services/toast.service';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'app-toast-container',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="fp-toast-stack" aria-live="polite">
      @for (item of toast.toasts(); track item.id) {
        <div class="fp-toast-item" [attr.data-variant]="item.variant">
          <div class="fp-toast-icon">
            <app-icon [name]="iconFor(item.variant)" [size]="17" />
          </div>
          <div class="fp-toast-content">
            <div class="fp-toast-title">{{ item.title }}</div>
            @if (item.detail) {
              <div class="fp-toast-detail">{{ item.detail }}</div>
            }
          </div>
          <button
            type="button"
            class="fp-toast-close"
            (click)="toast.dismiss(item.id)"
            aria-label="Dismiss notification"
          >
            <app-icon name="x" [size]="14" />
          </button>
        </div>
      }
    </div>
  `,
  styles: [
    `
      .fp-toast-stack {
        position: fixed;
        right: 20px;
        bottom: 20px;
        z-index: 1100;
        display: flex;
        flex-direction: column;
        gap: 8px;
        max-width: 380px;
        width: calc(100vw - 40px);
        pointer-events: none;
      }
      .fp-toast-item {
        pointer-events: auto;
        background: var(--fp-bg-main);
        border: 1px solid var(--fp-border);
        border-left: 4px solid var(--fp-primary);
        border-radius: var(--fp-radius-md);
        box-shadow: var(--fp-shadow-md);
        padding: 11px 13px;
        display: flex;
        align-items: flex-start;
        gap: 10px;
      }
      .fp-toast-item[data-variant='success'] {
        border-left-color: var(--fp-success);
      }
      .fp-toast-item[data-variant='success'] .fp-toast-icon {
        color: var(--fp-success);
      }
      .fp-toast-item[data-variant='warning'] {
        border-left-color: var(--fp-warning);
      }
      .fp-toast-item[data-variant='warning'] .fp-toast-icon {
        color: var(--fp-warning);
      }
      .fp-toast-item[data-variant='danger'] {
        border-left-color: var(--fp-danger);
      }
      .fp-toast-item[data-variant='danger'] .fp-toast-icon {
        color: var(--fp-danger);
      }
      .fp-toast-item[data-variant='info'] .fp-toast-icon {
        color: var(--fp-primary);
      }
      .fp-toast-content {
        flex: 1;
        min-width: 0;
      }
      .fp-toast-title {
        font-size: 13px;
        font-weight: 600;
        color: var(--fp-text-primary);
      }
      .fp-toast-detail {
        font-size: 12px;
        color: var(--fp-text-secondary);
        margin-top: 2px;
      }
      .fp-toast-close {
        background: transparent;
        border: none;
        color: var(--fp-text-secondary);
        cursor: pointer;
        padding: 2px;
      }
    `,
  ],
})
export class ToastContainerComponent {
  readonly toast = inject(ToastService);

  iconFor(variant: ToastVariant): string {
    switch (variant) {
      case 'success':
        return 'check-circle-2';
      case 'warning':
        return 'alert-triangle';
      case 'danger':
        return 'x-circle';
      case 'info':
        return 'info';
      default: {
        const exhaustive: never = variant;
        return exhaustive;
      }
    }
  }
}
