import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { query, queryAll, TEST_ROUTES, text } from '../../testing/test-helpers';
import { MoreComponent } from './more.component';

describe('MoreComponent', () => {
  let fixture: ComponentFixture<MoreComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter(TEST_ROUTES)] });
    fixture = TestBed.createComponent(MoreComponent);
    fixture.detectChanges();
  });

  it('lists the secondary screens in plain groups', () => {
    expect(query(fixture, '.fp-page-title')!.textContent).toBe('More');
    expect(text(fixture)).toContain('Plan');
    expect(text(fixture)).toContain('Insights');
    expect(text(fixture)).toContain('Share and settings');
  });

  it('links to Dashboard, How it works and Settings', () => {
    const hrefs = queryAll<HTMLAnchorElement>(fixture, '.fp-more-card').map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('/dashboard');
    expect(hrefs).toContain('/help');
    expect(hrefs).toContain('/settings');
  });
});
