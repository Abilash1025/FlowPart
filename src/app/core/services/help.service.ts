import { Injectable, signal } from '@angular/core';

/** Controls visibility of the page-help dialog. */
@Injectable({ providedIn: 'root' })
export class HelpService {
  readonly isOpen = signal<boolean>(false);

  open(): void {
    this.isOpen.set(true);
  }

  close(): void {
    this.isOpen.set(false);
  }

  toggle(): void {
    this.isOpen.update((v) => !v);
  }
}
