import { Directive, ElementRef, OnDestroy, OnInit, inject } from '@angular/core';
import autoAnimate, { AnimationController } from '@formkit/auto-animate';

/** Smoothly animates children being added, removed or re-ordered inside the host element. */
@Directive({
  selector: '[appAutoAnimate]',
  standalone: true,
})
export class AutoAnimateDirective implements OnInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private controller: AnimationController | null = null;

  ngOnInit(): void {
    this.controller = autoAnimate(this.host.nativeElement, { duration: 220, easing: 'ease-out' });
  }

  ngOnDestroy(): void {
    this.controller?.disable();
    this.controller = null;
  }
}
