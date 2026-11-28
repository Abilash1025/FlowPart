import { Directive, ElementRef, OnChanges, OnDestroy, inject, input } from '@angular/core';
import { CountUp } from 'countup.js';

/**
 * Animates a numeric value from its previous value to the new one using countup.js.
 * Honours the user's reduced-motion preference by rendering the value immediately.
 */
@Directive({
  selector: '[appCountUp]',
  standalone: true,
})
export class CountUpDirective implements OnChanges, OnDestroy {
  readonly appCountUp = input.required<number>();
  readonly countUpSuffix = input<string>('');
  readonly countUpDecimals = input<number>(0);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private counter: CountUp | null = null;
  private current = 0;

  ngOnChanges(): void {
    const target = this.appCountUp();
    const el = this.host.nativeElement;
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

    if (reduceMotion) {
      el.textContent = `${target.toFixed(this.countUpDecimals())}${this.countUpSuffix()}`;
      this.current = target;
      return;
    }

    this.counter = new CountUp(el, target, {
      startVal: this.current,
      duration: 1.1,
      decimalPlaces: this.countUpDecimals(),
      suffix: this.countUpSuffix(),
      useEasing: true,
    });
    if (this.counter.error) {
      console.error('CountUp initialisation failed:', this.counter.error);
      el.textContent = `${target.toFixed(this.countUpDecimals())}${this.countUpSuffix()}`;
    } else {
      this.counter.start();
    }
    this.current = target;
  }

  ngOnDestroy(): void {
    this.counter?.reset();
    this.counter = null;
  }
}
