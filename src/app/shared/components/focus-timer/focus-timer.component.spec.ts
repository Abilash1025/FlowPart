import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FocusTimerService } from '../../../core/services/focus-timer.service';
import { ToastService } from '../../../core/services/toast.service';
import { queryAll, query, text } from '../../../testing/test-helpers';
import { FocusTimerComponent } from './focus-timer.component';

describe('FocusTimerComponent', () => {
  let fixture: ComponentFixture<FocusTimerComponent>;
  let timer: FocusTimerService;

  const button = (label: string) =>
    queryAll<HTMLButtonElement>(fixture, '.fp-ft-actions button').find((b) => b.textContent!.includes(label));

  beforeEach(() => {
    localStorage.removeItem('flowpart.focus.v1');
    TestBed.configureTestingModule({});
    spyOn(TestBed.inject(ToastService), 'success').and.stub();
    timer = TestBed.inject(FocusTimerService);
    fixture = TestBed.createComponent(FocusTimerComponent);
    fixture.componentRef.setInput('taskNames', ['Write essay', 'Read chapter']);
    fixture.detectChanges();
  });

  afterEach(() => {
    timer.reset();
    localStorage.removeItem('flowpart.focus.v1');
  });

  it('starts ready with 25:00 and a Start button', () => {
    expect(text(fixture)).toContain('25:00');
    expect(button('Start 25 minute focus')).toBeDefined();
    expect(text(fixture)).toContain('Work for 25 minutes, then rest for 5.');
  });

  it('lets the user pick what they are working on', () => {
    const options = queryAll(fixture, '#ft-task option').map((o) => o.textContent!.trim());
    expect(options).toEqual(['Anything', 'Write essay', 'Read chapter']);
  });

  it('describes the ring for screen readers', () => {
    expect(query(fixture, 'svg[role=img]')!.getAttribute('aria-label')).toBeTruthy();
  });

  it('shows Pause and Reset while running, then Resume after pausing', () => {
    const select = query<HTMLSelectElement>(fixture, '#ft-task')!;
    select.value = 'Write essay';
    select.dispatchEvent(new Event('change'));
    button('Start')!.click();
    fixture.detectChanges();
    expect(timer.running()).toBeTrue();
    expect(timer.linkedTaskName()).toBe('Write essay');
    expect(button('Pause')).toBeDefined();
    expect(button('Reset')).toBeDefined();
    expect(text(fixture)).toContain('Write essay');

    button('Pause')!.click();
    fixture.detectChanges();
    expect(button('Resume')).toBeDefined();

    button('Reset')!.click();
    fixture.detectChanges();
    expect(button('Start')).toBeDefined();
    expect(text(fixture)).toContain('25:00');
  });
});
