import {
  addDays,
  addWeeks,
  differenceInCalendarDays,
  format,
  isValid,
  parseISO,
  startOfWeek,
} from 'date-fns';
import { Project, ProjectResource, ProjectTask } from '../models/project.model';
import { calculateCriticalPath } from './graph-cpm.algorithm';

export interface ResourceWeeklyLoad {
  weekStart: string;
  weekLabel: string;
  allocatedHours: number;
  effectiveCapacityHours: number;
  utilisationPercent: number;
  overallocated: boolean;
}

export interface ResourceEvaluation {
  resource: ProjectResource;
  assignedTaskIds: string[];
  assignedTaskCount: number;
  effectiveWeeklyCapacityHours: number;
  peakUtilisationPercent: number;
  averageUtilisationPercent: number;
  overallocated: boolean;
  unavailableWithTasks: boolean;
  weeklyLoads: ResourceWeeklyLoad[];
}

export interface ResourceConflict {
  id: string;
  resourceId: string;
  resourceName: string;
  severity: 'critical' | 'warning';
  weekLabel: string;
  utilisationPercent: number;
  overlappingTaskIds: string[];
  overlappingTaskNames: string[];
  deterministicSuggestion: string;
}

export interface ResourceAnalyticsSummary {
  evaluations: ResourceEvaluation[];
  weekLabels: string[];
  conflicts: ResourceConflict[];
  overallocatedCount: number;
  averageUtilisationPercent: number;
  heatmapData: [number, number, number][]; // [weekIdx, resourceIdx, util%]
}

function safeDate(str: string | undefined): Date | null {
  if (!str) return null;
  const d = parseISO(str);
  return isValid(d) ? d : null;
}

/**
 * Algorithms 9 & 10: Resource Utilisation, Over-allocation & Deterministic Conflict Suggestions
 */
export function calculateResourceUtilisation(
  project: Pick<Project, 'startDate' | 'targetCompletionDate' | 'resources' | 'tasks' | 'milestones' | 'dependencies'>
): ResourceAnalyticsSummary {
  const resources = project.resources ?? [];
  const tasks = project.tasks ?? [];

  if (resources.length === 0) {
    return {
      evaluations: [],
      weekLabels: [],
      conflicts: [],
      overallocatedCount: 0,
      averageUtilisationPercent: 0,
      heatmapData: [],
    };
  }

  // Determine project week span
  const dates: Date[] = [];
  const pStart = safeDate(project.startDate);
  const pEnd = safeDate(project.targetCompletionDate);
  if (pStart) dates.push(pStart);
  if (pEnd) dates.push(pEnd);
  for (const t of tasks) {
    const ts = safeDate(t.startDate);
    const te = safeDate(t.dueDate);
    if (ts) dates.push(ts);
    if (te) dates.push(te);
  }

  const minDate =
    dates.length > 0
      ? dates.reduce((a, b) => (a < b ? a : b), dates[0])
      : new Date(2026, 0, 5);
  const maxDate =
    dates.length > 0
      ? dates.reduce((a, b) => (a > b ? a : b), dates[0])
      : addWeeks(minDate, 6);

  const firstWeek = startOfWeek(minDate, { weekStartsOn: 1 });
  const totalSpanDays = Math.max(7, differenceInCalendarDays(maxDate, firstWeek) + 7);
  const weekCount = Math.min(26, Math.max(4, Math.ceil(totalSpanDays / 7)));

  const weekStarts: Date[] = [];
  const weekLabels: string[] = [];
  for (let w = 0; w < weekCount; w++) {
    const ws = addWeeks(firstWeek, w);
    weekStarts.push(ws);
    weekLabels.push(format(ws, 'MMM d'));
  }

  const cpm = calculateCriticalPath(project);
  const conflicts: ResourceConflict[] = [];
  const evaluations: ResourceEvaluation[] = [];
  const heatmapData: [number, number, number][] = [];

  // Identify alternative under-utilised resources of same type for deterministic suggestions
  const baseLoadsByResource = new Map<string, number>();
  for (const r of resources) {
    const count = tasks.filter(
      (t) => t.assignedResourceIds.includes(r.id) && t.status !== 'completed'
    ).length;
    baseLoadsByResource.set(r.id, count);
  }

  resources.forEach((res, resIdx) => {
    const assignedTasks: ProjectTask[] = tasks.filter((t) =>
      t.assignedResourceIds.includes(res.id)
    );
    const effectiveWeeklyHours = Math.max(
      0,
      (res.weeklyCapacityHours * Math.max(0, Math.min(100, res.availabilityPercent))) / 100
    );

    const unavailableWithTasks =
      res.availabilityPercent <= 0 &&
      assignedTasks.some((t) => t.status !== 'completed');

    if (unavailableWithTasks) {
      const candidateAlt = resources.find(
        (other) =>
          other.id !== res.id &&
          other.type === res.type &&
          other.availabilityPercent >= 50
      );
      const activeNames = assignedTasks
        .filter((t) => t.status !== 'completed')
        .map((t) => t.name);
      conflicts.push({
        id: `unavail-${res.id}`,
        resourceId: res.id,
        resourceName: res.name,
        severity: 'critical',
        weekLabel: 'All Active Weeks',
        utilisationPercent: 100,
        overlappingTaskIds: assignedTasks.map((t) => t.id),
        overlappingTaskNames: activeNames,
        deterministicSuggestion: candidateAlt
          ? `Resource "${res.name}" has 0% availability. Reassign ${activeNames.length} task(s) to available ${res.type.toLowerCase()} "${candidateAlt.name}".`
          : `Resource "${res.name}" has 0% availability. Restore availability above 50% or add backup ${res.type.toLowerCase()} capacity.`,
      });
    }

    const weeklyLoads: ResourceWeeklyLoad[] = [];
    let peakUtil = 0;
    let sumUtil = 0;
    let activeWeekCount = 0;

    weekStarts.forEach((ws, weekIdx) => {
      const we = addDays(ws, 6);
      let weekAllocatedHours = 0;
      const overlappingTasks: ProjectTask[] = [];

      for (const task of assignedTasks) {
        if (task.status === 'completed') continue;
        const ts = safeDate(task.startDate);
        const te = safeDate(task.dueDate);
        if (!ts || !te) continue;

        const overlapStart = ts > ws ? ts : ws;
        const overlapEnd = te < we ? te : we;
        const overlapDays = differenceInCalendarDays(overlapEnd, overlapStart) + 1;
        if (overlapDays > 0) {
          overlappingTasks.push(task);
          // Business-day fraction of week (up to 5 working days per 7-day calendar week)
          const workingDaysRatio = Math.min(1, overlapDays / 5);
          const allocFraction = Math.max(10, task.allocationPercent || 50) / 100;
          const baseWeeklyHours = Math.max(8, res.weeklyCapacityHours || 40);
          weekAllocatedHours += baseWeeklyHours * workingDaysRatio * allocFraction;
        }
      }

      const utilPercent =
        effectiveWeeklyHours > 0
          ? Math.round((weekAllocatedHours / effectiveWeeklyHours) * 100)
          : weekAllocatedHours > 0
          ? 200
          : 0;

      const overallocated = utilPercent > 100;
      if (utilPercent > peakUtil) peakUtil = utilPercent;
      if (utilPercent > 0) {
        sumUtil += utilPercent;
        activeWeekCount++;
      }

      weeklyLoads.push({
        weekStart: format(ws, 'yyyy-MM-dd'),
        weekLabel: weekLabels[weekIdx],
        allocatedHours: Number(weekAllocatedHours.toFixed(1)),
        effectiveCapacityHours: Number(effectiveWeeklyHours.toFixed(1)),
        utilisationPercent: utilPercent,
        overallocated,
      });

      heatmapData.push([weekIdx, resIdx, utilPercent]);

      if (overallocated && !unavailableWithTasks) {
        // Build deterministic rule-based scheduling adjustment
        const taskWithSlack = overlappingTasks
          .map((t) => ({
            task: t,
            floatDays: cpm.schedules[t.id]?.totalFloatDays ?? 0,
          }))
          .sort((a, b) => b.floatDays - a.floatDays)[0];

        const altResource = resources
          .filter(
            (r) =>
              r.id !== res.id &&
              r.type === res.type &&
              r.availabilityPercent >= 80
          )
          .sort(
            (a, b) =>
              (baseLoadsByResource.get(a.id) ?? 0) -
              (baseLoadsByResource.get(b.id) ?? 0)
          )[0];

        let suggestion: string;
        if (taskWithSlack && taskWithSlack.floatDays >= 3) {
          suggestion = `Shift non-critical task "${taskWithSlack.task.name}" by +${Math.min(
            5,
            taskWithSlack.floatDays
          )} days within its ${taskWithSlack.floatDays}d total float to remove peak overlap.`;
        } else if (altResource && overlappingTasks.length > 0) {
          suggestion = `All overlapping tasks have low float. Rebalance "${overlappingTasks[0].name}" to "${altResource.name}" (${altResource.availabilityPercent}% available).`;
        } else if (overlappingTasks.length > 1) {
          suggestion = `Sequence "${overlappingTasks[0].name}" and "${overlappingTasks[1].name}" sequentially or lower task allocation below ${Math.floor(
            100 / overlappingTasks.length
          )}%.`;
        } else {
          suggestion = `Reduce task allocation percentage on "${
            overlappingTasks[0]?.name ?? 'assigned work'
          }" or extend task duration by 3–5 days.`;
        }

        conflicts.push({
          id: `conflict-${res.id}-${weekIdx}`,
          resourceId: res.id,
          resourceName: res.name,
          severity: utilPercent >= 140 ? 'critical' : 'warning',
          weekLabel: weekLabels[weekIdx],
          utilisationPercent: utilPercent,
          overlappingTaskIds: overlappingTasks.map((t) => t.id),
          overlappingTaskNames: overlappingTasks.map((t) => t.name),
          deterministicSuggestion: suggestion,
        });
      }
    });

    const avgUtil =
      activeWeekCount > 0 ? Math.round(sumUtil / activeWeekCount) : 0;

    evaluations.push({
      resource: res,
      assignedTaskIds: assignedTasks.map((t) => t.id),
      assignedTaskCount: assignedTasks.length,
      effectiveWeeklyCapacityHours: Number(effectiveWeeklyHours.toFixed(1)),
      peakUtilisationPercent: peakUtil,
      averageUtilisationPercent: avgUtil,
      overallocated: peakUtil > 100 || unavailableWithTasks,
      unavailableWithTasks,
      weeklyLoads,
    });
  });

  const overallocatedCount = evaluations.filter((e) => e.overallocated).length;
  const averageUtilisationPercent =
    evaluations.length > 0
      ? Math.round(
          evaluations.reduce((acc, e) => acc + e.averageUtilisationPercent, 0) /
            evaluations.length
        )
      : 0;

  return {
    evaluations,
    weekLabels,
    conflicts,
    overallocatedCount,
    averageUtilisationPercent,
    heatmapData,
  };
}
