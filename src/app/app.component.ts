import { ChangeDetectionStrategy, Component } from '@angular/core';
import { WorkspaceShellComponent } from './layout/workspace/workspace-shell.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [WorkspaceShellComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<app-workspace-shell />`,
})
export class AppComponent {}
