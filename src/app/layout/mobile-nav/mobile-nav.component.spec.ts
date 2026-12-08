import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { queryAll, TEST_ROUTES } from '../../testing/test-helpers';
import { MobileNavComponent } from './mobile-nav.component';

describe('MobileNavComponent', () => {
  let fixture: ComponentFixture<MobileNavComponent>;
  let router: Router;

  const tabs = () => queryAll<HTMLAnchorElement>(fixture, '.fp-mobile-tab');
  const onLabels = () => tabs().filter((t) => t.classList.contains('on')).map((t) => t.textContent!.trim());

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideRouter(TEST_ROUTES)] });
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(MobileNavComponent);
    fixture.detectChanges();
  });

  it('shows the five phone shortcuts from the mockup idea', () => {
    expect(tabs().map((t) => t.textContent!.trim())).toEqual(['Today', 'Tasks', 'Projects', 'Diagram', 'More']);
  });

  it('marks Today when that page is open', async () => {
    await router.navigateByUrl('/today');
    fixture.detectChanges();
    expect(onLabels()).toEqual(['Today']);
  });

  it('marks More for secondary screens such as Settings', async () => {
    await router.navigateByUrl('/settings');
    fixture.detectChanges();
    expect(onLabels()).toEqual(['More']);
  });
});
