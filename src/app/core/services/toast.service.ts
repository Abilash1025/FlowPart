import { Injectable, signal } from '@angular/core';
import { v4 as uuidv4 } from 'uuid';

export type ToastVariant = 'success' | 'info' | 'warning' | 'danger';

export interface ToastMessage {
  id: string;
  title: string;
  detail?: string;
  variant: ToastVariant;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly toasts = signal<ToastMessage[]>([]);

  show(title: string, variant: ToastVariant = 'info', detail?: string, durationMs = 3800): void {
    const id = uuidv4();
    this.toasts.update((list) => [...list, { id, title, detail, variant }]);
    if (durationMs > 0) {
      setTimeout(() => this.dismiss(id), durationMs);
    }
  }

  success(title: string, detail?: string): void {
    this.show(title, 'success', detail);
  }

  warning(title: string, detail?: string): void {
    this.show(title, 'warning', detail);
  }

  error(title: string, detail?: string): void {
    this.show(title, 'danger', detail, 5200);
  }

  info(title: string, detail?: string): void {
    this.show(title, 'info', detail);
  }

  dismiss(id: string): void {
    this.toasts.update((list) => list.filter((item) => item.id !== id));
  }
}
