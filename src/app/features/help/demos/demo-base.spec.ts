import { TestBed } from '@angular/core/testing';
import { HELP_LESSONS } from '../help-lessons.util';
import { HelpDemoComponent } from '../help-demo.component';
import { DEMO_BASE, DEMO_SECONDS } from './demo-base';

/** Every keyframe rule the browser has loaded, by (scoped) name. */
function loadedKeyframes(): Map<string, CSSKeyframesRule> {
  const found = new Map<string, CSSKeyframesRule>();
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSKeyframesRule) found.set(rule.name, rule);
    }
  }
  return found;
}

describe('Demo animation setup', () => {
  it('uses one shared loop length', () => {
    expect(DEMO_SECONDS).toBe(9);
    expect(DEMO_BASE).toContain(`${DEMO_SECONDS}s`);
  });

  it('shows a finished picture when animations are turned off', () => {
    expect(DEMO_BASE).toContain('prefers-reduced-motion: reduce');
    expect(DEMO_BASE).toContain('animation: none !important');
  });

  it('can freeze every animation when paused', () => {
    expect(DEMO_BASE).toContain(':host-context(.fp-demo-paused)');
    expect(DEMO_BASE).toContain('animation-play-state: paused !important');
  });

  for (const lesson of HELP_LESSONS) {
    it(`${lesson.demo}: every animation it uses is really defined and in the right order`, () => {
      const fixture = TestBed.createComponent(HelpDemoComponent);
      fixture.componentRef.setInput('kind', lesson.demo);
      fixture.detectChanges();

      const keyframes = loadedKeyframes();
      const used = new Set<string>();
      const root = fixture.nativeElement as HTMLElement;
      for (const el of Array.from(root.querySelectorAll('*'))) {
        for (const pseudo of [null, '::after']) {
          const names = getComputedStyle(el, pseudo).animationName.split(',').map((n) => n.trim());
          names.filter((n) => n && n !== 'none').forEach((n) => used.add(n));
        }
      }

      expect(used.size).withContext(`${lesson.demo} animations`).toBeGreaterThan(2);
      for (const name of used) {
        const rule = keyframes.get(name);
        expect(rule).withContext(`${lesson.demo}: keyframes "${name}" exist`).toBeDefined();
        if (!rule) continue;
        const stops = Array.from(rule.cssRules).flatMap((r) => (r as CSSKeyframeRule).keyText.split(',').map((k) => parseFloat(k)));
        expect(stops.every((s) => s >= 0 && s <= 100)).withContext(`${name} stops in range`).toBeTrue();
        expect(stops).withContext(`${name} in order`).toEqual([...stops].sort((a, b) => a - b));
      }
    });
  }
});
