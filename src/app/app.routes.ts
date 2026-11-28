import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { PreferencesService } from './core/services/preferences.service';

/** People using Simple mode land on Today; Advanced mode lands on the Dashboard. */
function homeRedirect(): string {
  return inject(PreferencesService).prefs().experienceMode === 'simple' ? 'today' : 'dashboard';
}

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: homeRedirect },
  {
    path: 'today',
    loadComponent: () => import('./features/today/today.component').then((m) => m.TodayComponent),
  },
  {
    path: 'my-tasks',
    loadComponent: () => import('./features/my-tasks/my-tasks.component').then((m) => m.MyTasksComponent),
  },
  {
    path: 'dashboard',
    loadComponent: () =>
      import('./features/dashboard/dashboard.component').then(
        (m) => m.DashboardComponent
      ),
  },
  {
    path: 'projects',
    loadComponent: () =>
      import('./features/projects/projects.component').then(
        (m) => m.ProjectsComponent
      ),
  },
  {
    path: 'visual-workspace',
    loadComponent: () =>
      import('./features/visual-workspace/visual-workspace.component').then(
        (m) => m.VisualWorkspaceComponent
      ),
  },
  {
    path: 'lifecycle-manager',
    loadComponent: () =>
      import('./features/lifecycle-manager/lifecycle-manager.component').then(
        (m) => m.LifecycleManagerComponent
      ),
  },
  {
    path: 'timeline-planner',
    loadComponent: () =>
      import('./features/timeline-planner/timeline-planner.component').then(
        (m) => m.TimelinePlannerComponent
      ),
  },
  {
    path: 'dependency-explorer',
    loadComponent: () =>
      import('./features/dependency-explorer/dependency-explorer.component').then(
        (m) => m.DependencyExplorerComponent
      ),
  },
  {
    path: 'scenario-lab',
    loadComponent: () =>
      import('./features/scenario-lab/scenario-lab.component').then(
        (m) => m.ScenarioLabComponent
      ),
  },
  {
    path: 'resource-planner',
    loadComponent: () =>
      import('./features/resource-planner/resource-planner.component').then(
        (m) => m.ResourcePlannerComponent
      ),
  },
  {
    path: 'risk-analysis',
    loadComponent: () =>
      import('./features/risk-analysis/risk-analysis.component').then(
        (m) => m.RiskAnalysisComponent
      ),
  },
  {
    path: 'process-intelligence',
    loadComponent: () =>
      import('./features/process-intelligence/process-intelligence.component').then(
        (m) => m.ProcessIntelligenceComponent
      ),
  },
  {
    path: 'reports',
    loadComponent: () =>
      import('./features/reports/reports.component').then(
        (m) => m.ReportsComponent
      ),
  },
  {
    path: 'help',
    loadComponent: () => import('./features/help/help-center.component').then((m) => m.HelpCenterComponent),
  },
  {
    path: 'settings',
    loadComponent: () =>
      import('./features/settings/settings.component').then(
        (m) => m.SettingsComponent
      ),
  },
  { path: '**', redirectTo: homeRedirect },
];
