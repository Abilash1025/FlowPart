import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PreferencesService } from '../../core/services/preferences.service';
import { queryAll, TEST_ROUTES, text } from '../../testing/test-helpers';
import { SidebarComponent } from './sidebar.component';

describe('SidebarComponent (Simple and Advanced menus)', () => {
  let fixture: ComponentFixture<SidebarComponent>;
  let prefs: PreferencesService;

  const labels = () => queryAll(fixture, '.fp-nav-label').map((e) => e.textContent!.trim());
  const modeButton = (name: string) =>
    queryAll<HTMLButtonElement>(fixture, '.fp-mode-btn').find((b) => b.textContent!.trim() === name)!;

  beforeEach(() => {
    localStorage.removeItem('flowpart.preferences.v1');
    TestBed.configureTestingModule({ providers: [provideRouter(TEST_ROUTES)] });
    prefs = TestBed.inject(PreferencesService);
    fixture = TestBed.createComponent(SidebarComponent);
    fixture.detectChanges();
  });

  afterAll(() => localStorage.removeItem('flowpart.preferences.v1'));

  it('starts in Simple mode with only the everyday tools', () => {
    expect(labels()).toEqual(['Today', 'My Tasks', 'Projects', 'Reports', 'How it works', 'Settings']);
    expect(text(fixture)).toContain('Plan your day');
  });

  it('hides the heavy planning tools in Simple mode', () => {
    for (const hidden of ['Dashboard', 'Timeline Planner', 'Dependency Explorer', 'Scenario Lab', 'Risk Analysis']) {
      expect(labels()).not.toContain(hidden);
    }
  });

  it('shows every tool in Advanced mode', () => {
    modeButton('Advanced').click();
    fixture.detectChanges();
    expect(labels()).toContain('Dashboard');
    expect(labels()).toContain('Timeline Planner');
    expect(labels()).toContain('Process Intelligence');
    expect(labels().length).toBe(15);
    expect(text(fixture)).toContain('Project Intelligence');
  });

  it('remembers the choice and can switch back', () => {
    modeButton('Advanced').click();
    fixture.detectChanges();
    expect(prefs.prefs().experienceMode).toBe('advanced');
    expect(JSON.parse(localStorage.getItem('flowpart.preferences.v1') as string).experienceMode).toBe('advanced');
    modeButton('Simple').click();
    fixture.detectChanges();
    expect(labels().length).toBe(6);
  });

  it('marks which mode is active for screen readers', () => {
    expect(modeButton('Simple').getAttribute('aria-pressed')).toBe('true');
    expect(modeButton('Advanced').getAttribute('aria-pressed')).toBe('false');
  });

  it('keeps a way to switch modes when the sidebar is collapsed', () => {
    prefs.update({ sidebarCollapsed: true });
    fixture.detectChanges();
    expect(labels()).toEqual([]);
    const toggle = queryAll<HTMLButtonElement>(fixture, '.fp-sidebar-footer button')[0];
    expect(toggle).toBeDefined();
    toggle.click();
    expect(prefs.prefs().experienceMode).toBe('advanced');
  });

  it('the brand links to the right home page for each mode', () => {
    expect(queryAll<HTMLAnchorElement>(fixture, '.fp-brand-link')[0].getAttribute('href')).toBe('/today');
    modeButton('Advanced').click();
    fixture.detectChanges();
    expect(queryAll<HTMLAnchorElement>(fixture, '.fp-brand-link')[0].getAttribute('href')).toBe('/dashboard');
  });
});
