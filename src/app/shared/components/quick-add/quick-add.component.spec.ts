import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ProjectStateService } from '../../../core/services/project-state.service';
import { query, queryAll, settle, TEST_ROUTES, text, waitFor, wipeAppStorage } from '../../../testing/test-helpers';
import { QuickAddComponent } from './quick-add.component';

describe('QuickAddComponent', () => {
  let fixture: ComponentFixture<QuickAddComponent>;
  let state: ProjectStateService;

  function type(value: string): HTMLInputElement {
    const input = query<HTMLInputElement>(fixture, 'input.fp-qa-input')!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    return input;
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideRouter(TEST_ROUTES)] });
    state = TestBed.inject(ProjectStateService);
    await state.loadAllFromIndexedDb();
    await state.clearAllLocalData();
    fixture = TestBed.createComponent(QuickAddComponent);
    fixture.detectChanges();
  });

  afterAll(async () => {
    await wipeAppStorage();
  });

  it('shows a tip and keeps the button off while the box is empty', () => {
    expect(text(fixture)).toContain('Tip:');
    expect(query<HTMLButtonElement>(fixture, 'button[type=submit]')!.disabled).toBeTrue();
  });

  it('previews what it understood while typing', () => {
    type('Read chapter 4 friday !high #biology');
    const chips = queryAll(fixture, '.fp-qa-chip').map((c) => c.textContent!.trim());
    expect(chips.length).toBe(3);
    expect(chips.join(' ')).toContain('high');
    expect(chips.join(' ')).toContain('biology');
    expect(text(fixture)).not.toContain('Tip:');
  });

  it('says "due today" when no date is typed', () => {
    type('Call mum');
    expect(text(fixture)).toContain('Due today');
  });

  it('adds the task when the form is sent, then clears the box', async () => {
    const input = type('Finish report tomorrow !high');
    expect(query<HTMLButtonElement>(fixture, 'button[type=submit]')!.disabled).toBeFalse();
    const added = jasmine.createSpy('added');
    fixture.componentInstance.added.subscribe(added);

    query<HTMLFormElement>(fixture, 'form')!.dispatchEvent(new Event('submit'));
    await waitFor(() => state.projects().length === 1 && state.projects()[0].tasks.length === 1, 'task saved');
    await settle(fixture);

    const task = state.projects()[0].tasks[0];
    expect(task.name).toBe('Finish report');
    expect(task.priority).toBe('high');
    expect(input.value).toBe('');
    expect(added).toHaveBeenCalledTimes(1);
  });

  it('does not add anything for blank text', async () => {
    type('    ');
    await fixture.componentInstance.submit();
    expect(state.projects().length).toBe(0);
  });

  it('only shows a project picker when there is more than one project', async () => {
    expect(query(fixture, 'select')).toBeNull();
    await state.createFromTemplate('blank', { name: 'One' });
    await state.createFromTemplate('blank', { name: 'Two' });
    await settle(fixture);
    expect(query(fixture, 'select')).not.toBeNull();
  });
});
