import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { DemoBackupComponent } from './demos/demo-backup.component';
import { DemoBoardComponent } from './demos/demo-board.component';
import { DemoCalendarComponent } from './demos/demo-calendar.component';
import { DemoFocusComponent } from './demos/demo-focus.component';
import { DemoModesComponent } from './demos/demo-modes.component';
import { DemoStartersComponent } from './demos/demo-starters.component';
import { DemoTickComponent } from './demos/demo-tick.component';
import { DemoTimelineComponent } from './demos/demo-timeline.component';
import { DemoTodayComponent } from './demos/demo-today.component';
import { DemoTypeComponent } from './demos/demo-type.component';
import { DemoKind } from './help-lessons.util';

/** Picks the animated picture that matches a lesson. */
@Component({
  selector: 'app-help-demo',
  standalone: true,
  imports: [
    DemoTypeComponent,
    DemoTickComponent,
    DemoTodayComponent,
    DemoBoardComponent,
    DemoCalendarComponent,
    DemoFocusComponent,
    DemoStartersComponent,
    DemoModesComponent,
    DemoBackupComponent,
    DemoTimelineComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (kind()) {
      @case ('type') { <app-demo-type /> }
      @case ('tick') { <app-demo-tick /> }
      @case ('today') { <app-demo-today /> }
      @case ('board') { <app-demo-board /> }
      @case ('calendar') { <app-demo-calendar /> }
      @case ('focus') { <app-demo-focus /> }
      @case ('starters') { <app-demo-starters /> }
      @case ('modes') { <app-demo-modes /> }
      @case ('backup') { <app-demo-backup /> }
      @case ('timeline') { <app-demo-timeline /> }
    }
  `,
  styles: [
    `
      :host {
        display: block;
        width: 100%;
        height: 100%;
      }
    `,
  ],
})
export class HelpDemoComponent {
  readonly kind = input.required<DemoKind>();
}
