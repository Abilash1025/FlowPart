import { Injectable, signal } from '@angular/core';

/** Screens narrower than this use the slide-in menu. Matches the CSS breakpoint. */
const NARROW_QUERY = '(max-width: 991.98px)';

/**
 * Layout state that is not saved: whether the slide-in menu is open on small screens,
 * and whether the screen is small right now. The menu starts closed on every visit.
 */
@Injectable({ providedIn: 'root' })
export class LayoutStateService {
  readonly mobileNavOpen = signal(false);
  readonly isNarrow = signal(false);

  constructor() {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(NARROW_QUERY);
    this.isNarrow.set(query.matches);
    query.addEventListener('change', (event) => {
      this.isNarrow.set(event.matches);
      if (!event.matches) this.mobileNavOpen.set(false);
    });
  }

  toggleMobileNav(): void {
    this.mobileNavOpen.update((open) => !open);
  }

  closeMobileNav(): void {
    this.mobileNavOpen.set(false);
  }
}
