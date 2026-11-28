import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { HelpService } from '../../../core/services/help.service';
import { PAGE_HELP } from '../../../core/utilities/guidance.util';
import { query, queryAll, settle, TEST_ROUTES, text } from '../../../testing/test-helpers';
import { HelpPanelComponent } from './help-panel.component';

describe('HelpPanelComponent (quick guide for the current page)', () => {
  let fixture: ComponentFixture<HelpPanelComponent>;
  let help: HelpService;
  let router: Router;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideRouter(TEST_ROUTES)] });
    help = TestBed.inject(HelpService);
    router = TestBed.inject(Router);
    await router.navigateByUrl('/today');
    fixture = TestBed.createComponent(HelpPanelComponent);
    fixture.detectChanges();
  });

  it('stays hidden until Help is pressed', () => {
    expect(query(fixture, '.fp-modal')).toBeNull();
  });

  it('shows the guide for the page you are on', async () => {
    help.open();
    await settle(fixture);
    expect(text(fixture)).toContain(PAGE_HELP['/today'].title);
    expect(queryAll(fixture, '.fp-help-steps li').length).toBe(PAGE_HELP['/today'].steps.length);
  });

  it('offers the animated guide and closes itself when it is chosen', async () => {
    help.open();
    await settle(fixture);
    const link = query<HTMLAnchorElement>(fixture, '.fp-modal-footer a')!;
    expect(link.textContent).toContain('Watch the animated guide');
    expect(link.getAttribute('href')).toBe('/help');
    link.click();
    await settle(fixture);
    expect(help.isOpen()).toBeFalse();
  });

  it('describes the new How it works page too', async () => {
    await router.navigateByUrl('/help');
    help.open();
    await settle(fixture);
    expect(text(fixture)).toContain('How FlowPart works');
  });

  it('closes with Got it and with the Escape key', async () => {
    help.open();
    await settle(fixture);
    queryAll<HTMLButtonElement>(fixture, '.fp-modal-footer .fp-btn-primary')[0].click();
    expect(help.isOpen()).toBeFalse();
    help.open();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(help.isOpen()).toBeFalse();
  });
});
