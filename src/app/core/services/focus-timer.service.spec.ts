import { TestBed } from '@angular/core/testing';
import { FocusTimerService } from './focus-timer.service';
import { ToastService } from './toast.service';

describe('FocusTimerService', () => {
  let timer: FocusTimerService;
  let toast: ToastService;

  beforeEach(() => {
    localStorage.removeItem('flowpart.focus.v1');
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date(2026, 11, 2, 10, 0, 0));
    TestBed.configureTestingModule({});
    toast = TestBed.inject(ToastService);
    spyOn(toast, 'success').and.stub();
    timer = TestBed.inject(FocusTimerService);
  });

  afterEach(() => {
    timer.reset();
    jasmine.clock().uninstall();
    localStorage.removeItem('flowpart.focus.v1');
  });

  it('starts ready with a full 25 minutes on the clock', () => {
    expect(timer.phase()).toBe('idle');
    expect(timer.running()).toBeFalse();
    expect(timer.clock()).toBe('25:00');
    expect(timer.sessionsToday()).toBe(0);
  });

  it('counts down once started and remembers the task', () => {
    timer.startFocus('Write essay');
    expect(timer.phase()).toBe('focus');
    expect(timer.running()).toBeTrue();
    expect(timer.linkedTaskName()).toBe('Write essay');
    jasmine.clock().tick(60_000);
    expect(timer.clock()).toBe('24:00');
    expect(timer.progress()).toBeCloseTo(60 / 1500, 3);
  });

  it('pauses and keeps the time while paused, then resumes', () => {
    timer.startFocus();
    jasmine.clock().tick(120_000);
    timer.pause();
    expect(timer.running()).toBeFalse();
    expect(timer.clock()).toBe('23:00');
    jasmine.clock().tick(600_000);
    expect(timer.clock()).toBe('23:00');
    timer.resume();
    expect(timer.running()).toBeTrue();
    jasmine.clock().tick(60_000);
    expect(timer.clock()).toBe('22:00');
  });

  it('resets to ready and forgets the task', () => {
    timer.startFocus('Something');
    jasmine.clock().tick(30_000);
    timer.reset();
    expect(timer.phase()).toBe('idle');
    expect(timer.running()).toBeFalse();
    expect(timer.clock()).toBe('25:00');
    expect(timer.linkedTaskName()).toBeNull();
  });

  it('moves to a 5 minute break when focus ends, and counts the session', () => {
    timer.startFocus();
    jasmine.clock().tick(25 * 60_000 + 1000);
    expect(timer.phase()).toBe('break');
    expect(timer.running()).toBeTrue();
    expect(timer.sessionsToday()).toBe(1);
    expect(timer.clock()).toMatch(/^0[45]:\d\d$/);
    expect(toast.success).toHaveBeenCalledWith('Focus session complete', jasmine.any(String));
  });

  it('returns to ready when the break ends', () => {
    timer.startFocus();
    jasmine.clock().tick(25 * 60_000 + 1000);
    jasmine.clock().tick(5 * 60_000 + 1000);
    expect(timer.phase()).toBe('idle');
    expect(timer.running()).toBeFalse();
    expect(toast.success).toHaveBeenCalledWith('Break is over', jasmine.any(String));
  });

  it('saves finished sessions for today so a reload keeps the count', () => {
    timer.startFocus();
    jasmine.clock().tick(25 * 60_000 + 1000);
    const saved = JSON.parse(localStorage.getItem('flowpart.focus.v1') as string) as { day: string; sessions: number };
    expect(saved.sessions).toBe(1);
    expect(saved.day).toBe('2026-12-02');
  });

  it('ignores resume and pause when nothing is running', () => {
    timer.pause();
    timer.resume();
    expect(timer.phase()).toBe('idle');
    expect(timer.running()).toBeFalse();
  });
});
