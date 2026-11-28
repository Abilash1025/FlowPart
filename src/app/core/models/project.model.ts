export type ProjectCategory =
  | 'Software Development'
  | 'Business Process Implementation'
  | 'Product Launch'
  | 'Infrastructure Deployment'
  | 'General Project';

export type ProjectStatus =
  | 'planning'
  | 'active'
  | 'on-hold'
  | 'delayed'
  | 'completed'
  | 'archived';

export type PriorityLevel = 'low' | 'medium' | 'high' | 'critical';

export type TaskStatus = 'todo' | 'in-progress' | 'review' | 'blocked' | 'completed';

export type DependencyType =
  | 'sequential'
  | 'conditional'
  | 'blocking'
  | 'informational'
  | 'parent-child';

export type DiagramNodeType =
  | 'project'
  | 'phase'
  | 'activity'
  | 'task'
  | 'decision'
  | 'milestone'
  | 'risk'
  | 'deliverable'
  | 'start'
  | 'end';

export type ResourceType =
  | 'Employee'
  | 'Team'
  | 'Equipment'
  | 'Department'
  | 'External Service';

export type RiskCategory =
  | 'Technical'
  | 'Schedule'
  | 'Resource'
  | 'Operational'
  | 'Compliance'
  | 'Financial';

export type RiskStatus =
  | 'identified'
  | 'monitoring'
  | 'mitigating'
  | 'resolved'
  | 'occurred';

export interface ProjectPhase {
  id: string;
  name: string;
  description: string;
  order: number;
  startDate: string;
  endDate: string;
  color: string;
  completionPercentage: number;
}

export interface ProjectActivity {
  id: string;
  phaseId?: string;
  name: string;
  description: string;
  status: TaskStatus;
  durationDays: number;
}

export type RecurrenceRule = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly';

export interface TaskSubtask {
  id: string;
  title: string;
  done: boolean;
}

export interface ProjectTask {
  id: string;
  phaseId?: string;
  activityId?: string;
  name: string;
  description: string;
  status: TaskStatus;
  priority: PriorityLevel;
  startDate: string;
  dueDate: string;
  durationDays: number;
  assignedResourceIds: string[];
  allocationPercent: number;
  completionPercentage: number;
  notes?: string;
  wbsCode?: string;
  /** Free-form labels such as a course or client name. */
  tags?: string[];
  /** Small checklist items inside a task. */
  subtasks?: TaskSubtask[];
  /** When set, finishing the task schedules the next copy automatically. */
  recurrence?: RecurrenceRule;
  /** ISO timestamp of when the task was last marked done. */
  completedAt?: string;
}

export interface ProjectMilestone {
  id: string;
  phaseId?: string;
  name: string;
  description: string;
  targetDate: string;
  completed: boolean;
  completedDate?: string;
  linkedTaskIds: string[];
}

export interface ProjectDependency {
  id: string;
  sourceId: string;
  targetId: string;
  type: DependencyType;
  lagDays: number;
  conditionLabel?: string;
}

export interface ProjectResource {
  id: string;
  name: string;
  type: ResourceType;
  description: string;
  weeklyCapacityHours: number;
  availabilityPercent: number;
  department?: string;
}

export interface RiskTrendPoint {
  date: string;
  score: number;
}

export interface ProjectRisk {
  id: string;
  name: string;
  description: string;
  category: RiskCategory;
  probability: number;
  impact: number;
  status: RiskStatus;
  mitigationStrategy: string;
  owner: string;
  relatedTaskIds: string[];
  relatedMilestoneIds: string[];
  createdAt: string;
  history: RiskTrendPoint[];
}

export interface RiskScaleConfig {
  maxScale: 5 | 10;
  highThreshold: number;
  mediumThreshold: number;
  probabilityLabels: string[];
  impactLabels: string[];
}

export interface ProjectDecision {
  id: string;
  name: string;
  description: string;
  options: string[];
  selectedOption?: string;
  decidedDate?: string;
  owner: string;
  status: 'pending' | 'approved' | 'rejected';
}

export interface ProjectDeliverable {
  id: string;
  name: string;
  description: string;
  phaseId?: string;
  dueDate: string;
  status: 'draft' | 'in-review' | 'approved' | 'delivered';
  linkedTaskIds: string[];
}

export interface ProjectDocument {
  id: string;
  title: string;
  category: string;
  version: string;
  summary: string;
  updatedAt: string;
}

export interface LifecycleStage {
  id: string;
  name: string;
  description: string;
  order: number;
  entryConditions: string[];
  exitConditions: string[];
  durationDays: number;
  responsibleResourceIds: string[];
  requiredDeliverableIds: string[];
  approvalCheckpoint: boolean;
  approvalStatus: 'not-required' | 'pending' | 'approved' | 'changes-requested';
  completionPercentage: number;
  status: 'upcoming' | 'active' | 'completed' | 'blocked';
}

export interface LifecycleTransition {
  id: string;
  fromStageId: string;
  toStageId: string;
  type: 'sequential' | 'conditional' | 'rollback';
  condition?: string;
}

export interface LifecycleModel {
  id: string;
  name: string;
  description: string;
  stages: LifecycleStage[];
  transitions: LifecycleTransition[];
  updatedAt: string;
}

export interface VisualNode {
  id: string;
  entityId?: string;
  type: DiagramNodeType;
  label: string;
  description: string;
  notes: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  groupId?: string;
  status?: string;
  priority?: PriorityLevel;
  startDate?: string;
  dueDate?: string;
  durationDays?: number;
  assignedResourceId?: string;
  completionPercentage?: number;
}

export interface VisualEdge {
  id: string;
  dependencyId?: string;
  sourceNodeId: string;
  targetNodeId: string;
  type: DependencyType;
  label?: string;
}

export interface VisualGroup {
  id: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
}

export interface VisualAnnotation {
  id: string;
  text: string;
  x: number;
  y: number;
}

export interface VisualWorkspaceState {
  nodes: VisualNode[];
  edges: VisualEdge[];
  groups: VisualGroup[];
  annotations: VisualAnnotation[];
  zoom: number;
  panX: number;
  panY: number;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  category: ProjectCategory;
  startDate: string;
  targetCompletionDate: string;
  actualCompletionDate?: string;
  status: ProjectStatus;
  priority: PriorityLevel;
  owner: string;
  createdAt: string;
  updatedAt: string;
  tags: string[];
  phases: ProjectPhase[];
  activities: ProjectActivity[];
  tasks: ProjectTask[];
  milestones: ProjectMilestone[];
  resources: ProjectResource[];
  risks: ProjectRisk[];
  riskScale: RiskScaleConfig;
  dependencies: ProjectDependency[];
  decisions: ProjectDecision[];
  deliverables: ProjectDeliverable[];
  documents: ProjectDocument[];
  lifecycles: LifecycleModel[];
  workspace: VisualWorkspaceState;
}

export type ScenarioModificationType =
  | 'task-delay'
  | 'resource-unavailable'
  | 'phase-multiplier'
  | 'add-task'
  | 'parallelize-tasks'
  | 'deadline-shift';

export interface ScenarioModification {
  id: string;
  type: ScenarioModificationType;
  description: string;
  targetId?: string;
  secondaryTargetId?: string;
  numericValue?: number;
  dateValue?: string;
  newTaskName?: string;
  newTaskDurationDays?: number;
  predecessorTaskId?: string;
}

export interface Scenario {
  id: string;
  projectId: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  assumptions: ScenarioModification[];
}

export interface ProcessEventRecord {
  id: string;
  processId: string;
  caseId: string;
  activityName: string;
  startTimestamp: string;
  endTimestamp: string;
  status: 'completed' | 'failed' | 'rework' | 'running';
  resource: string;
  department: string;
  plannedDurationHours?: number;
}

export interface ProcessDataset {
  id: string;
  projectId?: string;
  name: string;
  importedAt: string;
  records: ProcessEventRecord[];
}

export interface ProjectVersionSnapshot {
  id: string;
  projectId: string;
  versionNumber: number;
  label: string;
  createdAt: string;
  snapshot: Project;
}

export interface AppPreferences {
  sidebarCollapsed: boolean;
  dismissedWelcomeBanner: boolean;
  lastActiveProjectId: string | null;
  backupReminderIntervalDays: number;
  lastBackupAt: string | null;
  compactDensity: boolean;
  /** True once the user hides the "Getting started" checklist on the dashboard. */
  dismissedGettingStarted: boolean;
  /** Simple hides advanced planning tools. Nothing is lost when you switch. */
  experienceMode: ExperienceMode;
  /** Who the user said they are during first-run setup. */
  audience: UserAudience | null;
  /** True once the first-run setup has been completed or skipped. */
  onboardingDone: boolean;
  /** Show one browser notification per day about tasks due. */
  remindersEnabled: boolean;
  /** yyyy-MM-dd of the last daily reminder, so it shows once a day. */
  lastReminderOn: string | null;
}

export type ExperienceMode = 'simple' | 'advanced';
export type UserAudience = 'student' | 'work' | 'manager';
