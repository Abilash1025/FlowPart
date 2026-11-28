import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { query, queryAll, TEST_ROUTES, text } from '../../testing/test-helpers';
import { HelpCenterComponent } from './help-center.component';
import { HELP_LESSONS, TOUR_SECONDS } from './help-lessons.util';

describe('HelpCenterComponent (animated "How it works" page)', () => {
  let fixture: ComponentFixture<HelpCenterComponent>;
  let page: HelpCenterComponent;

  const items = () => queryAll<HTMLButtonElement>(fixture, '.fp-hc-item');
  const buttonByText = (label: string) =>
    queryAll<HTMLButtonElement>(fixture, 'button').find((b) => b.textContent!.trim().includes(label));
  const title = () => query(fixture, '#fp-hc-title')!.textContent!.trim();

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter(TEST_ROUTES)] });
    fixture = TestBed.createComponent(HelpCenterComponent);
    page = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    page.stopTour();
    fixture.destroy();
  });

  it('shows the page title and the first lesson with its animated picture', () => {
    expect(query(fixture, '.fp-page-title')!.textContent).toBe('How FlowPart works');
    expect(title()).toBe(HELP_LESSONS[0].title);
    expect(query(fixture, 'app-help-demo app-demo-type')).not.toBeNull();
    expect(text(fixture)).toContain(`Lesson 1 of ${HELP_LESSONS.length}`);
  });

  it('lists every lesson and marks the current one', () => {
    expect(items().length).toBe(HELP_LESSONS.length);
    expect(items()[0].getAttribute('aria-current')).toBe('step');
    expect(items()[1].getAttribute('aria-current')).toBeNull();
  });

  it('keeps the title and the tour button in the fixed top section, above the lesson list', () => {
    const top = query(fixture, '.fp-hc-top')!;
    expect(top.querySelector('.fp-page-title')!.textContent).toContain('How FlowPart works');
    expect(buttonByText('Play the whole tour')!.closest('.fp-hc-top')).toBe(top);
    expect(query(fixture, '.fp-hc-list')!.querySelectorAll('.fp-hc-item').length).toBe(HELP_LESSONS.length);
  });

  it('does not label any lesson as Advanced, because every tool is always in the menu', () => {
    expect(text(fixture)).not.toContain('Advanced');
  });

  it('opens the lesson that is clicked', () => {
    items()[3].click();
    fixture.detectChanges();
    expect(title()).toBe(HELP_LESSONS[3].title);
    expect(query(fixture, 'app-demo-board')).not.toBeNull();
    expect(items()[3].getAttribute('aria-current')).toBe('step');
    expect(items()[0].classList).toContain('seen');
  });

  it('shows a different picture for every lesson', () => {
    const seen = new Set<string>();
    HELP_LESSONS.forEach((lesson, i) => {
      items()[i].click();
      fixture.detectChanges();
      const demo = query(fixture, 'app-help-demo')!.firstElementChild;
      expect(demo).withContext(lesson.id).not.toBeNull();
      seen.add(demo!.tagName);
    });
    expect(seen.size).toBe(HELP_LESSONS.length);
  });

  it('shows the steps, tip and a button that opens the real page', () => {
    expect(queryAll(fixture, '.fp-hc-steps li').length).toBe(HELP_LESSONS[0].steps.length);
    expect(query(fixture, '.fp-hc-tip')).not.toBeNull();
    const link = query<HTMLAnchorElement>(fixture, '.fp-hc-body a.fp-btn-primary')!;
    expect(link.getAttribute('href')).toBe(HELP_LESSONS[0].tryRoute);
    expect(link.textContent).toContain(HELP_LESSONS[0].tryLabel);
  });

  describe('next, previous and replay', () => {
    it('goes to the next and previous lesson, wrapping around', () => {
      query<HTMLButtonElement>(fixture, '[aria-label="Next lesson"]')!.click();
      fixture.detectChanges();
      expect(title()).toBe(HELP_LESSONS[1].title);
      query<HTMLButtonElement>(fixture, '[aria-label="Previous lesson"]')!.click();
      query<HTMLButtonElement>(fixture, '[aria-label="Previous lesson"]')!.click();
      fixture.detectChanges();
      expect(title()).toBe(HELP_LESSONS[HELP_LESSONS.length - 1].title);
    });

    it('moves with the arrow keys', () => {
      const host = fixture.nativeElement as HTMLElement;
      host.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      fixture.detectChanges();
      expect(title()).toBe(HELP_LESSONS[1].title);
      host.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
      fixture.detectChanges();
      expect(title()).toBe(HELP_LESSONS[0].title);
    });

    it('rebuilds the picture when Replay is pressed so it starts again', () => {
      const before = query(fixture, 'app-demo-type')!;
      buttonByText('Replay')!.click();
      fixture.detectChanges();
      expect(query(fixture, 'app-demo-type')).not.toBe(before);
    });

    it('hides "Next lesson" on the last lesson', () => {
      items()[HELP_LESSONS.length - 1].click();
      fixture.detectChanges();
      expect(buttonByText('Next lesson')).toBeUndefined();
    });
  });

  describe('pausing', () => {
    it('freezes the pictures and says how to start them again', () => {
      const stage = query(fixture, '.fp-hc-stage')!;
      expect(stage.classList).not.toContain('fp-demo-paused');
      buttonByText('Pause animation')!.click();
      fixture.detectChanges();
      expect(stage.classList).toContain('fp-demo-paused');
      expect(buttonByText('Play animation')!.getAttribute('aria-pressed')).toBe('true');
      buttonByText('Play animation')!.click();
      fixture.detectChanges();
      expect(stage.classList).not.toContain('fp-demo-paused');
    });

    it('Replay also resumes a paused picture', () => {
      buttonByText('Pause animation')!.click();
      fixture.detectChanges();
      buttonByText('Replay')!.click();
      fixture.detectChanges();
      expect(page.paused()).toBeFalse();
    });
  });

  describe('guided tour', () => {
    beforeEach(() => jasmine.clock().install());
    afterEach(() => jasmine.clock().uninstall());

    it('starts from lesson one and shows a progress bar and a Stop button', () => {
      items()[4].click();
      buttonByText('Play the whole tour')!.click();
      fixture.detectChanges();
      expect(page.touring()).toBeTrue();
      expect(title()).toBe(HELP_LESSONS[0].title);
      expect(query(fixture, '.fp-hc-bar i')).not.toBeNull();
      expect(buttonByText('Stop tour')).toBeDefined();
    });

    it('moves on by itself after each lesson and stops at the end', () => {
      page.startTour();
      fixture.detectChanges();
      jasmine.clock().tick(TOUR_SECONDS * 1000 + 50);
      fixture.detectChanges();
      expect(page.index()).toBe(1);
      jasmine.clock().tick(TOUR_SECONDS * 1000 + 50);
      fixture.detectChanges();
      expect(page.index()).toBe(2);

      for (let i = 0; i < HELP_LESSONS.length; i++) {
        fixture.detectChanges();
        jasmine.clock().tick(TOUR_SECONDS * 1000 + 50);
      }
      expect(page.index()).toBe(HELP_LESSONS.length - 1);
      expect(page.touring()).toBeFalse();
    });

    it('waits while paused and carries on when resumed', () => {
      page.startTour();
      fixture.detectChanges();
      page.togglePause();
      fixture.detectChanges();
      jasmine.clock().tick(TOUR_SECONDS * 3000);
      expect(page.index()).toBe(0);
      page.togglePause();
      fixture.detectChanges();
      jasmine.clock().tick(TOUR_SECONDS * 1000 + 50);
      expect(page.index()).toBe(1);
    });

    it('stops moving on when the tour is stopped', () => {
      page.startTour();
      fixture.detectChanges();
      page.stopTour();
      fixture.detectChanges();
      jasmine.clock().tick(TOUR_SECONDS * 5000);
      expect(page.index()).toBe(0);
      expect(query(fixture, '.fp-hc-bar')).toBeNull();
    });

    it('starts the timer again when you choose a lesson yourself', () => {
      page.startTour();
      fixture.detectChanges();
      jasmine.clock().tick((TOUR_SECONDS - 1) * 1000);
      items()[5].click();
      fixture.detectChanges();
      jasmine.clock().tick(2000);
      expect(page.index()).toBe(5);
      jasmine.clock().tick(TOUR_SECONDS * 1000);
      fixture.detectChanges();
      expect(page.index()).toBe(6);
    });
  });
});
