import { Injectable, signal } from '@angular/core';

export interface OpenTask {
  projectId: string;
  taskId: string;
}

/** Remembers which task is open in the side panel. */
@Injectable({ providedIn: 'root' })
export class TaskUiService {
  readonly openTask = signal<OpenTask | null>(null);

  open(projectId: string, taskId: string): void {
    this.openTask.set({ projectId, taskId });
  }

  close(): void {
    this.openTask.set(null);
  }
}
