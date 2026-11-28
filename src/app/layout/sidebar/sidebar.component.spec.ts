import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { LayoutStateService } from '../../core/services/layout-state.service';
import { PreferencesService } from '../../core/services/preferences.service';
import { queryAll, TEST_ROUTES, text } from '../../testing/test-helpers';
import { SidebarComponent } from './sidebar.component';

const STORAGE_KEY = 'flowpart.preferences.v1';
const ALWAYS_OPEN = ['Dashboard', 'Today', 'My Tasks', 'Projects', 'Visual Workspace', 'Timeline Planner', 'Lifecycle Manager', 'Reports', 'How it works', 'Settings'];
const INSIGHTS = ['Dependency Explorer', 'Scenario Lab', 'Resource Planner', 'Risk Analysis', 'Process Intelligence'];

describe('SidebarComponent (Tasks, Diagrams and Insights)', () => {
  let fixture: ComponentFixture<SidebarComponent>;
  let prefs: PreferencesService;
  let router: Router;

  const labels = () => queryAll(fixture, '.fp-nav-label').map((e) => e.textContent!.trim());
  const insightsToggle = () => queryAll<HTMLButtonElement>(fixture, '.fp-nav-group-toggle')[0];

  beforeEach(() => {
    localStorage.removeItem(STORAGE_KEY);
    TestBed.configureTestingModule({ providers: [provideRouter(TEST_ROUTES)] });
    prefs = TestBed.inject(PreferencesService);
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(SidebarComponent);
    fixture.detectChanges();
  });

  afterAll(() => localStorage.removeItem(STORAGE_KEY));

  it('always shows the Dashboard, Tasks, Diagrams and Share, with Insights closed by default', () => {
    expect(labels()).toEqual(ALWAYS_OPEN);
    expect(insightsToggle().getAttribute('aria-expanded')).toBe('false');
    expect(text(fixture)).toContain('Plan your day');
  });

  it('opens the five Insights tools in place when the group is pressed', () => {
    insightsToggle().click();
    fixture.detectChanges();
    expect(labels()).toEqual(['Dashboard', 'Today', 'My Tasks', 'Projects', 'Visual Workspace', 'Timeline Planner', 'Lifecycle Manager', ...INSIGHTS, 'Reports', 'How it works', 'Settings']);
    expect(labels().length).toBe(15);
    expect(insightsToggle().getAttribute('aria-expanded')).toBe('true');
  });

  it('saves the open state and closes it again', () => {
    insightsToggle().click();
    fixture.detectChanges();
    expect(prefs.prefs().insightsOpen).toBeTrue();
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) as string).insightsOpen).toBeTrue();

    insightsToggle().click();
    fixture.detectChanges();
    expect(labels()).toEqual(ALWAYS_OPEN);
    expect(prefs.prefs().insightsOpen).toBeFalse();
  });

  it('opens Insights automatically when an Insights page is visited', async () => {
    await router.navigateByUrl('/risk-analysis');
    fixture.detectChanges();
    expect(prefs.prefs().insightsOpen).toBeTrue();
    expect(labels()).toContain('Risk Analysis');
  });

  it('does not change Insights for a Tasks page', async () => {
    await router.navigateByUrl('/my-tasks');
    fixture.detectChanges();
    expect(prefs.prefs().insightsOpen).toBeFalse();
  });

  it('always links the brand to Today', () => {
    expect(queryAll<HTMLAnchorElement>(fixture, '.fp-brand-link')[0].getAttribute('href')).toBe('/today');
    insightsToggle().click();
    fixture.detectChanges();
    expect(queryAll<HTMLAnchorElement>(fixture, '.fp-brand-link')[0].getAttribute('href')).toBe('/today');
  });

  it('keeps a button to open Insights when the sidebar is collapsed', () => {
    // The collapsed setting only applies on desktop widths; the test browser window may be narrow.
    TestBed.inject(LayoutStateService).isNarrow.set(false);
    prefs.update({ sidebarCollapsed: true });
    fixture.detectChanges();
    expect(labels()).toEqual([]);
    const toggle = queryAll<HTMLButtonElement>(fixture, '.fp-sidebar .fp-nav-item.bg-transparent')[0];
    expect(toggle).toBeDefined();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    toggle.click();
    fixture.detectChanges();
    expect(prefs.prefs().insightsOpen).toBeTrue();
  });

  it('has no Simple or Advanced switch any more', () => {
    expect(queryAll(fixture, '.fp-mode-btn').length).toBe(0);
    expect(text(fixture)).not.toContain('Advanced');
  });
});
