import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { PreferencesService } from '../../../core/services/preferences.service';
import { ProjectStateService } from '../../../core/services/project-state.service';
import { query, queryAll, settle, TEST_ROUTES, text, wipeAppStorage } from '../../../testing/test-helpers';
import { OnboardingComponent } from './onboarding.component';

describe('OnboardingComponent (first-run screen)', () => {
  let fixture: ComponentFixture<OnboardingComponent>;
  let prefs: PreferencesService;
  let state: ProjectStateService;
  let router: Router;

  const choice = (index: number) => queryAll<HTMLButtonElement>(fixture, '.fp-ob-choice')[index];

  beforeEach(async () => {
    localStorage.removeItem('flowpart.preferences.v1');
    TestBed.configureTestingModule({ providers: [provideRouter(TEST_ROUTES)] });
    prefs = TestBed.inject(PreferencesService);
    state = TestBed.inject(ProjectStateService);
    router = TestBed.inject(Router);
    await state.loadAllFromIndexedDb();
    await state.clearAllLocalData();
    fixture = TestBed.createComponent(OnboardingComponent);
    fixture.detectChanges();
  });

  afterAll(async () => {
    await wipeAppStorage();
  });

  it('greets a new user with three clear choices', () => {
    expect(text(fixture)).toContain('Welcome to FlowPart');
    expect(queryAll(fixture, '.fp-ob-choice').length).toBe(3);
    expect(text(fixture)).toContain('I am a student');
    expect(text(fixture)).toContain('I have a job');
    expect(text(fixture)).toContain('I run projects or a team');
  });

  it('is not shown to someone who has already chosen', () => {
    prefs.update({ onboardingDone: true });
    fixture.detectChanges();
    expect(query(fixture, '.fp-ob')).toBeNull();
  });

  it('sets up a student in Simple mode, opens Today and offers a starter plan', async () => {
    const navigate = spyOn(router, 'navigateByUrl').and.resolveTo(true);
    choice(0).click();
    await settle(fixture);
    expect(prefs.prefs().audience).toBe('student');
    expect(prefs.prefs().experienceMode).toBe('simple');
    expect(prefs.prefs().onboardingDone).toBeTrue();
    expect(navigate).toHaveBeenCalledWith('/today');
    expect(state.createProjectModalOpen()).toBeTrue();
    expect(state.createProjectPreselect()).toBe('student-assignment');
    expect(query(fixture, '.fp-ob')).toBeNull();
  });

  it('sets up a working person in Simple mode with the weekly plan', async () => {
    spyOn(router, 'navigateByUrl').and.resolveTo(true);
    choice(1).click();
    await settle(fixture);
    expect(prefs.prefs().audience).toBe('work');
    expect(prefs.prefs().experienceMode).toBe('simple');
    expect(state.createProjectPreselect()).toBe('work-weekly-plan');
  });

  it('sets up a project manager in Advanced mode on the dashboard', async () => {
    const navigate = spyOn(router, 'navigateByUrl').and.resolveTo(true);
    choice(2).click();
    await settle(fixture);
    expect(prefs.prefs().audience).toBe('manager');
    expect(prefs.prefs().experienceMode).toBe('advanced');
    expect(navigate).toHaveBeenCalledWith('/dashboard');
  });

  it('does not open the create dialog when projects already exist', async () => {
    await state.createFromTemplate('blank', { name: 'Existing' });
    spyOn(router, 'navigateByUrl').and.resolveTo(true);
    choice(0).click();
    await settle(fixture);
    expect(state.createProjectModalOpen()).toBeFalse();
  });

  it('can be skipped and then stays hidden', async () => {
    queryAll<HTMLButtonElement>(fixture, '.fp-ob-foot button')[0].click();
    await settle(fixture);
    expect(prefs.prefs().onboardingDone).toBeTrue();
    expect(query(fixture, '.fp-ob')).toBeNull();
    expect(prefs.prefs().audience).toBeNull();
  });
});
