import { Component } from '@angular/core';
import { ComponentFixture } from '@angular/core/testing';
import { flowPartDb } from '../core/database/flowpart.db';

/** An empty page for router tests so navigation to any URL succeeds. */
@Component({ selector: 'app-test-blank', standalone: true, template: '' })
export class BlankTestPageComponent {}

export const TEST_ROUTES = [{ path: '**', component: BlankTestPageComponent }];

/** Polls until the condition is true (or fails the test with a clear message). */
export async function waitFor(condition: () => boolean, label: string, timeoutMs = 4000): Promise<void> {
  const started = Date.now();
  while (!condition()) {
    if (Date.now() - started > timeoutMs) {
      throw new Error(`Timed out waiting for: ${label}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

/** Lets pending saves and re-renders finish. */
export async function settle(fixture?: ComponentFixture<unknown>): Promise<void> {
  fixture?.detectChanges();
  await new Promise((resolve) => setTimeout(resolve, 40));
  fixture?.detectChanges();
}

/** Clears everything stored by the app inside the isolated test browser. */
export async function wipeAppStorage(): Promise<void> {
  await flowPartDb.projects.clear();
  await flowPartDb.scenarios.clear();
  await flowPartDb.versions.clear();
  await flowPartDb.processDatasets.clear();
  localStorage.removeItem('flowpart.preferences.v1');
  localStorage.removeItem('flowpart.focus.v1');
}

export function text(fixture: ComponentFixture<unknown>): string {
  return ((fixture.nativeElement as HTMLElement).textContent || '').replace(/\s+/g, ' ').trim();
}

type Root = ComponentFixture<unknown> | Element;

function rootElement(root: Root): Element {
  return root instanceof Element ? root : (root.nativeElement as HTMLElement);
}

export function queryAll<T extends Element = HTMLElement>(root: Root, selector: string): T[] {
  return Array.from(rootElement(root).querySelectorAll<T>(selector));
}

export function query<T extends Element = HTMLElement>(root: Root, selector: string): T | null {
  return rootElement(root).querySelector<T>(selector);
}