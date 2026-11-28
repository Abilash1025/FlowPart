import { TestBed } from '@angular/core/testing';
import { LayoutStateService } from './layout-state.service';

describe('LayoutStateService', () => {
  let service: LayoutStateService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(LayoutStateService);
  });

  it('starts with the slide-in menu closed', () => {
    expect(service.mobileNavOpen()).toBeFalse();
  });

  it('toggles the menu open and closed', () => {
    service.toggleMobileNav();
    expect(service.mobileNavOpen()).toBeTrue();
    service.toggleMobileNav();
    expect(service.mobileNavOpen()).toBeFalse();
  });

  it('closes the menu on request, even when it is already closed', () => {
    service.toggleMobileNav();
    service.closeMobileNav();
    expect(service.mobileNavOpen()).toBeFalse();
    service.closeMobileNav();
    expect(service.mobileNavOpen()).toBeFalse();
  });
});
