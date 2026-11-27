import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { DialogService } from '../../../core/services/dialog.service';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (dialog.state().open) {
      <div class="fp-modal-backdrop" (click)="dialog.close(false)" role="dialog" aria-modal="true">
        <div class="fp-modal" style="max-width: 440px" (click)="$event.stopPropagation()">
          <div class="fp-modal-header">
            <div class="d-flex align-items-center gap-2">
              <app-icon
                [name]="dialog.state().danger ? 'alert-triangle' : 'help-circle'"
                [size]="18"
                [style.color]="dialog.state().danger ? 'var(--fp-danger)' : 'var(--fp-primary)'"
              />
              <h3 class="fp-section-title">{{ dialog.state().title }}</h3>
            </div>
            <button type="button" class="fp-btn fp-btn-icon" (click)="dialog.close(false)" aria-label="Close">
              <app-icon name="x" [size]="16" />
            </button>
          </div>
          <div class="fp-modal-body">
            <p class="m-0" style="color: var(--fp-text-secondary); font-size: 13.5px; line-height: 1.55">
              {{ dialog.state().message }}
            </p>
          </div>
          <div class="fp-modal-footer">
            <button type="button" class="fp-btn" (click)="dialog.close(false)">
              {{ dialog.state().cancelLabel }}
            </button>
            <button
              type="button"
              class="fp-btn"
              [class.fp-btn-danger]="dialog.state().danger"
              [class.fp-btn-primary]="!dialog.state().danger"
              (click)="dialog.close(true)"
            >
              {{ dialog.state().confirmLabel }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class ConfirmDialogComponent {
  readonly dialog = inject(DialogService);
}
