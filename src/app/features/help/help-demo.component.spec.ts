import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DemoKind, HELP_LESSONS } from './help-lessons.util';
import { HelpDemoComponent } from './help-demo.component';

const BAD_TOKENS = ['NaN', 'undefined', '[object Object]', 'null', 'Infinity'];

describe('Animated demos', () => {
  let fixture: ComponentFixture<HelpDemoComponent>;

  function show(kind: DemoKind): HTMLElement {
    fixture = TestBed.createComponent(HelpDemoComponent);
    fixture.componentRef.setInput('kind', kind);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  for (const lesson of HELP_LESSONS) {
    describe(`${lesson.demo} demo`, () => {
      it('draws a picture with readable captions and no broken text', () => {
        const root = show(lesson.demo);
        const picture = root.firstElementChild as HTMLElement;
        expect(picture).withContext('demo element').not.toBeNull();
        const content = (root.textContent || '').replace(/\s+/g, ' ').trim();
        expect(content.length).toBeGreaterThan(20);
        BAD_TOKENS.forEach((t) => expect(content.includes(t)).withContext(`${lesson.demo} shows ${t}`).toBeFalse());
      });

      it('is a looping animation that fades in and out', () => {
        const root = show(lesson.demo);
        const box = root.querySelector('.box') as HTMLElement;
        expect(box).not.toBeNull();
        const style = getComputedStyle(box);
        expect(style.animationIterationCount).toBe('infinite');
        expect(style.animationDuration).toBe('9s');
      });

      it('has no clickable controls inside, so it never changes anything real', () => {
        const root = show(lesson.demo);
        expect(root.querySelectorAll('button, a, input, select, textarea').length).toBe(0);
      });
    });
  }

  it('shows nothing for an unknown kind instead of failing', () => {
    const root = show('unknown' as DemoKind);
    expect((root.textContent || '').trim()).toBe('');
  });
});
