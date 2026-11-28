import { TestBed } from '@angular/core/testing';
import { PreferencesService } from './preferences.service';

const KEY = 'flowpart.preferences.v1';

describe('PreferencesService (Simple and Advanced mode)', () => {
  function create(): PreferencesService {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    return TestBed.inject(PreferencesService);
  }

  beforeEach(() => localStorage.removeItem(KEY));
  afterAll(() => localStorage.removeItem(KEY));

  it('starts a new user in Simple mode with the welcome screen still to do', () => {
    const prefs = create().prefs();
    expect(prefs.experienceMode).toBe('simple');
    expect(prefs.onboardingDone).toBeFalse();
    expect(prefs.audience).toBeNull();
    expect(prefs.remindersEnabled).toBeFalse();
    expect(prefs.lastReminderOn).toBeNull();
  });

  it('keeps existing users in Advanced mode so they do not lose their pages', () => {
    localStorage.setItem(KEY, JSON.stringify({ sidebarCollapsed: true, lastActiveProjectId: 'abc' }));
    const prefs = create().prefs();
    expect(prefs.experienceMode).toBe('advanced');
    expect(prefs.sidebarCollapsed).toBeTrue();
    expect(prefs.lastActiveProjectId).toBe('abc');
  });

  it('respects a mode that was saved', () => {
    localStorage.setItem(KEY, JSON.stringify({ experienceMode: 'simple', sidebarCollapsed: false }));
    expect(create().prefs().experienceMode).toBe('simple');
  });

  it('saves changes so they survive a reload', () => {
    create().update({ experienceMode: 'advanced', audience: 'work', onboardingDone: true });
    const reloaded = create().prefs();
    expect(reloaded.experienceMode).toBe('advanced');
    expect(reloaded.audience).toBe('work');
    expect(reloaded.onboardingDone).toBeTrue();
  });

  it('recovers from damaged saved data', () => {
    localStorage.setItem(KEY, '{not json');
    const prefs = create().prefs();
    expect(prefs.experienceMode).toBe('simple');
  });
});
