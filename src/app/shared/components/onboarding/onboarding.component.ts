import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ExperienceMode, UserAudience } from '../../../core/models/project.model';
import { PreferencesService } from '../../../core/services/preferences.service';
import { ProjectStateService } from '../../../core/services/project-state.service';
import { IconComponent } from '../icon/icon.component';

interface Choice {
  audience: UserAudience;
  title: string;
  description: string;
  icon: string;
  mode: ExperienceMode;
  starterTemplate: string;
  home: string;
}

const CHOICES: Choice[] = [
  {
    audience: 'student',
    title: 'I am a student',
    description: 'Assignments, exams and study plans, with a simple view of what is due.',
    icon: 'graduation-cap',
    mode: 'simple',
    starterTemplate: 'student-assignment',
    home: '/today',
  },
  {
    audience: 'work',
    title: 'I have a job',
    description: 'A weekly routine, to-dos, meeting follow-ups and small projects.',
    icon: 'briefcase-business',
    mode: 'simple',
    starterTemplate: 'work-weekly-plan',
    home: '/today',
  },
  {
    audience: 'manager',
    title: 'I run projects or a team',
    description: 'Everything: timelines, dependencies, risks, resources and reports.',
    icon: 'folder-kanban',
    mode: 'advanced',
    starterTemplate: 'general-project',
    home: '/dashboard',
  },
];

/** First-run screen: asks who you are so the app can start in the right mode. */
@Component({
  selector: 'app-onboarding',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (visible()) {
      <div class="fp-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="fp-ob-title">
        <div class="fp-modal fp-ob">
          <div class="fp-ob-head">
            <h2 id="fp-ob-title" class="fp-ob-title">Welcome to FlowPart</h2>
            <p class="fp-ob-sub">
              Plan your tasks and projects in one calm place. Everything stays in this browser.
              <strong>How will you use it?</strong>
            </p>
          </div>

          <div class="fp-ob-choices">
            @for (c of choices; track c.audience) {
              <button type="button" class="fp-ob-choice" (click)="choose(c)">
                <span class="fp-ob-icon"><app-icon [name]="c.icon" [size]="22" /></span>
                <span class="fp-ob-text">
                  <strong>{{ c.title }}</strong>
                  <small>{{ c.description }}</small>
                </span>
                <app-icon name="arrow-right" [size]="16" />
              </button>
            }
          </div>

          <div class="fp-ob-foot">
            <span>You can switch between Simple and Advanced any time from the left menu.</span>
            <button type="button" class="fp-btn fp-btn-sm" (click)="skip()">Skip for now</button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [
    `
      .fp-ob {
        width: min(560px, 100%);
        padding: 28px;
      }
      .fp-ob-title {
        font-size: 24px;
        font-weight: 800;
        letter-spacing: -0.03em;
        color: var(--fp-primary);
        margin: 0 0 6px;
      }
      .fp-ob-sub {
        margin: 0 0 20px;
        color: var(--fp-text-secondary);
        font-size: 14px;
        line-height: 1.5;
      }
      .fp-ob-choices {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .fp-ob-choice {
        display: flex;
        align-items: center;
        gap: 14px;
        width: 100%;
        text-align: left;
        padding: 14px 16px;
        border-radius: 16px;
        border: 1px solid var(--fp-border);
        background: #ffffff;
        color: var(--fp-text-secondary);
        cursor: pointer;
        transition: all 0.18s var(--fp-ease);
      }
      .fp-ob-choice:hover,
      .fp-ob-choice:focus-visible {
        border-color: var(--fp-primary);
        box-shadow: var(--fp-shadow-elev-2);
        transform: translateY(-1px);
        outline: none;
      }
      .fp-ob-icon {
        width: 46px;
        height: 46px;
        border-radius: 14px;
        background: var(--fp-primary-soft);
        color: var(--fp-primary);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .fp-ob-text {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .fp-ob-text strong {
        font-size: 15px;
        color: var(--fp-text-primary);
      }
      .fp-ob-text small {
        font-size: 12.5px;
        line-height: 1.4;
      }
      .fp-ob-foot {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-top: 18px;
        font-size: 12px;
        color: var(--fp-text-muted);
      }
    `,
  ],
})
export class OnboardingComponent {
  private readonly prefs = inject(PreferencesService);
  private readonly state = inject(ProjectStateService);
  private readonly router = inject(Router);

  readonly choices = CHOICES;
  readonly visible = computed(() => !this.prefs.prefs().onboardingDone);

  async choose(choice: Choice): Promise<void> {
    this.prefs.update({ audience: choice.audience, experienceMode: choice.mode, onboardingDone: true });
    await this.router.navigateByUrl(choice.home);
    if (this.state.projects().length === 0) {
      this.state.openCreateProjectModal(choice.starterTemplate);
    }
  }

  skip(): void {
    this.prefs.update({ onboardingDone: true });
  }
}
