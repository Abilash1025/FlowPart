import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { PreferencesService } from '../../../core/services/preferences.service';
import { ProjectStateService } from '../../../core/services/project-state.service';
import { query, queryAll, settle, TEST_ROUTES, text, waitFor, wipeAppStorage } from '../../../testing/test-helpers';
import { CreateProjectModalComponent } from './create-project-modal.component';

describe('CreateProjectModalComponent (student, work and project plans)', () => {
  let fixture: ComponentFixture<CreateProjectModalComponent>;
  let state: ProjectStateService;
  let prefs: PreferencesService;

  const tabs = () => queryAll<HTMLButtonElement>(fixture, '.fp-tabs .fp-tab');
  const activeTab = () => tabs().find((t) => t.classList.contains('active'))!.textContent!.trim();
  const cardNames = () => queryAll(fixture, '.fp-tpl-card .fw-semibold').map((e) => e.textContent!.trim());
  const selectedCard = () => query(fixture, '.fp-tpl-card.selected .fw-semibold')!.textContent!.trim();

  async function open(templateId?: string): Promise<void> {
    state.openCreateProjectModal(templateId);
    await settle(fixture);
  }

  beforeEach(async () => {
    localStorage.removeItem('flowpart.preferences.v1');
    TestBed.configureTestingModule({ providers: [provideRouter(TEST_ROUTES)] });
    state = TestBed.inject(ProjectStateService);
    prefs = TestBed.inject(PreferencesService);
    await state.loadAllFromIndexedDb();
    await state.clearAllLocalData();
    fixture = TestBed.createComponent(CreateProjectModalComponent);
    fixture.detectChanges();
  });

  afterAll(async () => {
    await wipeAppStorage();
  });

  it('stays hidden until opened', () => {
    expect(query(fixture, '.fp-modal')).toBeNull();
  });

  it('opens on "For students" with the assignment plan chosen for a new user', async () => {
    await open();
    expect(activeTab()).toBe('For students');
    expect(cardNames()).toEqual(['Exam Preparation', 'Assignment or Essay', 'Semester Planner']);
    expect(selectedCard()).toBe('Assignment or Essay');
  });

  it('has three groups of plans', async () => {
    await open();
    expect(tabs().map((t) => t.textContent!.trim())).toEqual(['For students', 'For work', 'Full projects']);
  });

  it('switching group picks a plan from that group', async () => {
    await open();
    tabs()[1].click();
    await settle(fixture);
    expect(cardNames()).toEqual(['My Work Week', 'Meeting Follow-ups', 'Job Search']);
    expect(selectedCard()).toBe('My Work Week');
    tabs()[2].click();
    await settle(fixture);
    expect(cardNames()).toContain('Blank Project');
    expect(cardNames().length).toBeGreaterThan(3);
  });

  it('opens on the plan that was asked for, in the right group', async () => {
    await open('work-job-search');
    expect(activeTab()).toBe('For work');
    expect(selectedCard()).toBe('Job Search');
  });

  it('starts on the group that suits the saved audience', async () => {
    prefs.update({ audience: 'work' });
    await open();
    expect(activeTab()).toBe('For work');
    state.closeCreateProjectModal();
    await settle(fixture);

    prefs.update({ audience: 'manager' });
    await open();
    expect(activeTab()).toBe('Full projects');
  });

  it('creates the chosen plan and goes to My Tasks', async () => {
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    await open('student-exam-prep');
    const name = queryAll<HTMLInputElement>(fixture, 'input.fp-input')[0];
    name.value = 'Biology finals';
    name.dispatchEvent(new Event('input'));
    queryAll<HTMLButtonElement>(fixture, '.fp-modal-footer .fp-btn-primary')[0].click();
    await waitFor(() => state.projects().length === 1, 'project created');
    await settle(fixture);
    expect(state.projects()[0].name).toBe('Biology finals');
    expect(state.projects()[0].tasks.length).toBeGreaterThan(4);
    expect(navigate).toHaveBeenCalledWith(['/my-tasks']);
    expect(state.createProjectModalOpen()).toBeFalse();
  });

  it('opens the diagram workspace for a full project in Advanced mode', async () => {
    prefs.update({ experienceMode: 'advanced' });
    const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    await open('general-project');
    queryAll<HTMLButtonElement>(fixture, '.fp-modal-footer .fp-btn-primary')[0].click();
    await waitFor(() => state.projects().length === 1, 'project created');
    await settle(fixture);
    expect(navigate).toHaveBeenCalledWith(['/visual-workspace']);
  });

  it('closes without creating anything when cancelled', async () => {
    await open();
    queryAll<HTMLButtonElement>(fixture, '.fp-modal-footer .fp-btn').find((b) => b.textContent!.trim() === 'Cancel')!.click();
    await settle(fixture);
    expect(state.createProjectModalOpen()).toBeFalse();
    expect(state.projects().length).toBe(0);
    expect(text(fixture)).not.toContain('Create a project');
  });
});
