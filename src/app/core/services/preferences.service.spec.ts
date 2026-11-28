import { TestBed } from '@angular/core/testing';
import { PreferencesService } from './preferences.service';

const KEY = 'flowpart.preferences.v1';

describe('PreferencesService (Insights setting and old menu conversion)', () => {
  function create(): PreferencesService {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    return TestBed.inject(PreferencesService);
  }

  beforeEach(() => localStorage.removeItem(KEY));
  afterAll(() => localStorage.removeItem(KEY));

  it('starts a new user with Insights closed and the welcome screen still to do', () => {
    const prefs = create().prefs();
    expect(prefs.insightsOpen).toBeFalse();
    expect(prefs.onboardingDone).toBeFalse();
    expect(prefs.audience).toBeNull();
    expect(prefs.remindersEnabled).toBeFalse();
    expect(prefs.lastReminderOn).toBeNull();
  });

  it('opens Insights for settings saved before the Simple menu existed, so no page disappears', () => {
    localStorage.setItem(KEY, JSON.stringify({ sidebarCollapsed: true, lastActiveProjectId: 'abc' }));
    const prefs = create().prefs();
    expect(prefs.insightsOpen).toBeTrue();
    expect(prefs.sidebarCollapsed).toBeTrue();
    expect(prefs.lastActiveProjectId).toBe('abc');
  });

  it('converts a saved Advanced menu into Insights open', () => {
    localStorage.setItem(KEY, JSON.stringify({ experienceMode: 'advanced' }));
    expect(create().prefs().insightsOpen).toBeTrue();
  });

  it('converts a saved Simple menu into Insights closed', () => {
    localStorage.setItem(KEY, JSON.stringify({ experienceMode: 'simple', sidebarCollapsed: false }));
    expect(create().prefs().insightsOpen).toBeFalse();
  });

  it('keeps a saved Insights choice over the old menu value', () => {
    localStorage.setItem(KEY, JSON.stringify({ experienceMode: 'simple', insightsOpen: true }));
    expect(create().prefs().insightsOpen).toBeTrue();
  });

  it('drops the old menu value once settings are saved again', () => {
    localStorage.setItem(KEY, JSON.stringify({ experienceMode: 'advanced' }));
    const service = create();
    service.update({ audience: 'work' });
    const stored = JSON.parse(localStorage.getItem(KEY) as string);
    expect(stored.experienceMode).toBeUndefined();
    expect(stored.insightsOpen).toBeTrue();
    expect(create().prefs().insightsOpen).toBeTrue();
  });

  it('toggles Insights and saves the change', () => {
    const service = create();
    service.toggleInsights();
    expect(service.prefs().insightsOpen).toBeTrue();
    expect(create().prefs().insightsOpen).toBeTrue();
    service.toggleInsights();
    expect(service.prefs().insightsOpen).toBeFalse();
  });

  it('saves changes so they survive a reload', () => {
    create().update({ audience: 'work', onboardingDone: true, insightsOpen: true });
    const reloaded = create().prefs();
    expect(reloaded.audience).toBe('work');
    expect(reloaded.onboardingDone).toBeTrue();
    expect(reloaded.insightsOpen).toBeTrue();
  });

  it('falls back to defaults when saved data is damaged, and logs why', () => {
    const warn = spyOn(console, 'warn');
    localStorage.setItem(KEY, '{not json');
    const prefs = create().prefs();
    expect(prefs.insightsOpen).toBeFalse();
    expect(warn).toHaveBeenCalledWith(jasmine.stringMatching('could not be read'), jasmine.anything());
  });

  it('still applies a change when the browser refuses to save it, and logs the failure', () => {
    const service = create();
    const warn = spyOn(console, 'warn');
    spyOn(Storage.prototype, 'setItem').and.throwError('quota exceeded');
    service.update({ audience: 'student' });
    expect(service.prefs().audience).toBe('student');
    expect(warn).toHaveBeenCalledWith(jasmine.stringMatching('could not be saved'), jasmine.anything());
  });
});
