import { addDays, differenceInCalendarDays, format, isValid, parseISO } from 'date-fns';
import {
  Project,
  ProjectDependency,
  ProjectTask,
  Scenario,
} from '../models/project.model';
import { calculateCriticalPath, CriticalPathResult } from './graph-cpm.algorithm';
import { calculateResourceUtilisation, ResourceAnalyticsSummary } from './resource.algorithm';
import { evaluateProjectRisks, RiskAnalyticsSummary } from './risk.algorithm';

export interface ScenarioSimulationOutput {
  scenarioId: string;
  scenarioName: string;
  simulatedProject: Project;
  baselineCpm: CriticalPathResult;
  simulatedCpm: CriticalPathResult;
  baselineResources: ResourceAnalyticsSummary;
  simulatedResources: ResourceAnalyticsSummary;
  baselineRisks: RiskAnalyticsSummary;
  simulatedRisks: RiskAnalyticsSummary;
  baselineCompletionDate: string;
  simulatedCompletionDate: string;
  scheduleVarianceDays: number;
  deadlineSlackDays: number;
  criticalPathChanged: boolean;
  addedCriticalIds: string[];
  removedCriticalIds: string[];
  delayedTasks: {
    id: string;
    name: string;
    baselineFinish: string;
    simulatedFinish: string;
    delayDays: number;
  }[];
  affectedMilestones: {
    id: string;
    name: string;
    baselineDate: string;
    simulatedDate: string;
    shiftDays: number;
  }[];
  resourceDemandDeltaPercent: number;
  riskExposureDelta: number;
}

function cloneProject(project: Project): Project {
  return JSON.parse(JSON.stringify(project)) as Project;
}

/**
 * Algorithm 8: Non-destructive Scenario Simulation & Comparison
 */
export function simulateScenario(
  baselineProject: Project,
  scenario: Scenario
): ScenarioSimulationOutput {
  // Never mutate baselineProject
  const sim = cloneProject(baselineProject);

  for (const mod of scenario.assumptions) {
    switch (mod.type) {
      case 'task-delay': {
        const delay = Math.round(mod.numericValue ?? 0);
        sim.tasks = sim.tasks.map((t) => {
          if (t.id !== mod.targetId) return t;
          const nextDur = Math.max(1, t.durationDays + delay);
          const parsedDue = parseISO(t.dueDate);
          const nextDue = isValid(parsedDue)
            ? format(addDays(parsedDue, delay), 'yyyy-MM-dd')
            : t.dueDate;
          return { ...t, durationDays: nextDur, dueDate: nextDue };
        });
        break;
      }

      case 'resource-unavailable': {
        if (!mod.targetId) break;
        const resourceId = mod.targetId;
        sim.resources = sim.resources.map((r) =>
          r.id === resourceId ? { ...r, availabilityPercent: 0 } : r
        );
        // Deterministic consequence: tasks relying on an unavailable resource experience handover/reassignment delay (default +4d or mod.numericValue) unless reassigned
        const penaltyDays = Math.max(1, Math.round(mod.numericValue ?? 4));
        sim.tasks = sim.tasks.map((t) => {
          if (!t.assignedResourceIds.includes(resourceId) || t.status === 'completed') {
            return t;
          }
          const parsedDue = parseISO(t.dueDate);
          return {
            ...t,
            durationDays: t.durationDays + penaltyDays,
            dueDate: isValid(parsedDue)
              ? format(addDays(parsedDue, penaltyDays), 'yyyy-MM-dd')
              : t.dueDate,
          };
        });
        // Elevate schedule/resource risk scores linked to those tasks
        const impactedTaskIds = new Set(
          sim.tasks
            .filter((t) => t.assignedResourceIds.includes(resourceId))
            .map((t) => t.id)
        );
        sim.risks = sim.risks.map((rk) => {
          if (
            rk.category === 'Resource' ||
            rk.relatedTaskIds.some((id) => impactedTaskIds.has(id))
          ) {
            return {
              ...rk,
              probability: Math.min(sim.riskScale.maxScale, rk.probability + 1),
            };
          }
          return rk;
        });
        break;
      }

      case 'phase-multiplier': {
        const multiplier = Math.max(0.25, mod.numericValue ?? 2);
        sim.tasks = sim.tasks.map((t) => {
          if (t.phaseId !== mod.targetId) return t;
          const scaled = Math.max(1, Math.round(t.durationDays * multiplier));
          const delta = scaled - t.durationDays;
          const parsedDue = parseISO(t.dueDate);
          return {
            ...t,
            durationDays: scaled,
            dueDate: isValid(parsedDue)
              ? format(addDays(parsedDue, delta), 'yyyy-MM-dd')
              : t.dueDate,
          };
        });
        break;
      }

      case 'add-task': {
        const newId = `sim-task-${mod.id}`;
        const dur = Math.max(1, Math.round(mod.newTaskDurationDays ?? 5));
        const predTask = sim.tasks.find((t) => t.id === mod.predecessorTaskId);
        const startIso = predTask ? predTask.dueDate : sim.startDate;
        const parsedStart = parseISO(startIso);
        const dueIso = isValid(parsedStart)
          ? format(addDays(parsedStart, dur), 'yyyy-MM-dd')
          : startIso;

        const addedTask: ProjectTask = {
          id: newId,
          phaseId: predTask?.phaseId ?? sim.phases[0]?.id,
          name: mod.newTaskName?.trim() || 'Simulated Task',
          description: mod.description || 'Added in Scenario Lab',
          status: 'todo',
          priority: 'high',
          startDate: startIso,
          dueDate: dueIso,
          durationDays: dur,
          assignedResourceIds: mod.targetId ? [mod.targetId] : [],
          allocationPercent: 60,
          completionPercentage: 0,
        };
        sim.tasks = [...sim.tasks, addedTask];

        if (mod.predecessorTaskId) {
          // Insert between predecessor and optionally secondaryTargetId
          const dep1: ProjectDependency = {
            id: `sim-dep-1-${mod.id}`,
            sourceId: mod.predecessorTaskId,
            targetId: newId,
            type: 'sequential',
            lagDays: 0,
          };
          sim.dependencies = [...sim.dependencies, dep1];
        }
        if (mod.secondaryTargetId) {
          const dep2: ProjectDependency = {
            id: `sim-dep-2-${mod.id}`,
            sourceId: newId,
            targetId: mod.secondaryTargetId,
            type: 'sequential',
            lagDays: 0,
          };
          sim.dependencies = [...sim.dependencies, dep2];
        }
        break;
      }

      case 'parallelize-tasks': {
        if (mod.targetId && mod.secondaryTargetId) {
          const a = mod.targetId;
          const b = mod.secondaryTargetId;
          // Remove direct sequential link between A and B so they run in parallel
          sim.dependencies = sim.dependencies.filter(
            (d) =>
              !(
                (d.sourceId === a && d.targetId === b) ||
                (d.sourceId === b && d.targetId === a)
              )
          );
          // Align B's start date to A's start date and share A's predecessors
          const taskA = sim.tasks.find((t) => t.id === a);
          if (taskA) {
            const predsOfA = sim.dependencies.filter((d) => d.targetId === a);
            for (const p of predsOfA) {
              const exists = sim.dependencies.some(
                (d) => d.sourceId === p.sourceId && d.targetId === b
              );
              if (!exists) {
                sim.dependencies.push({
                  id: `sim-par-${p.sourceId}-${b}`,
                  sourceId: p.sourceId,
                  targetId: b,
                  type: 'sequential',
                  lagDays: p.lagDays,
                });
              }
            }
            sim.tasks = sim.tasks.map((t) => {
              if (t.id !== b) return t;
              const startParsed = parseISO(taskA.startDate);
              return {
                ...t,
                startDate: taskA.startDate,
                dueDate: isValid(startParsed)
                  ? format(addDays(startParsed, t.durationDays), 'yyyy-MM-dd')
                  : t.dueDate,
              };
            });
          }
        }
        break;
      }

      case 'deadline-shift': {
        if (mod.dateValue) {
          sim.targetCompletionDate = mod.dateValue;
        } else if (typeof mod.numericValue === 'number') {
          const parsedTarget = parseISO(sim.targetCompletionDate);
          if (isValid(parsedTarget)) {
            sim.targetCompletionDate = format(
              addDays(parsedTarget, Math.round(mod.numericValue)),
              'yyyy-MM-dd'
            );
          }
        }
        break;
      }

      default: {
        const exhaustive: never = mod.type;
        void exhaustive;
      }
    }
  }

  const baselineCpm = calculateCriticalPath(baselineProject);
  const simulatedCpm = calculateCriticalPath(sim);

  // Sync simulated task dates from CPM earliest start/finish for accurate resource overlap evaluation
  sim.tasks = sim.tasks.map((t) => {
    const sched = simulatedCpm.schedules[t.id];
    if (!sched) return t;
    return {
      ...t,
      startDate: sched.earliestStartDate,
      dueDate: sched.earliestFinishDate,
    };
  });

  const baselineResources = calculateResourceUtilisation(baselineProject);
  const simulatedResources = calculateResourceUtilisation(sim);

  const baselineRisks = evaluateProjectRisks(baselineProject);
  const simulatedRisks = evaluateProjectRisks(sim);

  const scheduleVarianceDays =
    simulatedCpm.totalDurationDays - baselineCpm.totalDurationDays;

  const simTargetDate = parseISO(sim.targetCompletionDate);
  const simEstEnd = parseISO(simulatedCpm.estimatedCompletionDate);
  const deadlineSlackDays =
    isValid(simTargetDate) && isValid(simEstEnd)
      ? differenceInCalendarDays(simTargetDate, simEstEnd)
      : 0;

  const baseCritSet = new Set(baselineCpm.criticalNodeIds);
  const simCritSet = new Set(simulatedCpm.criticalNodeIds);

  const addedCriticalIds = simulatedCpm.criticalNodeIds.filter(
    (id) => !baseCritSet.has(id)
  );
  const removedCriticalIds = baselineCpm.criticalNodeIds.filter(
    (id) => !simCritSet.has(id)
  );
  const criticalPathChanged =
    addedCriticalIds.length > 0 || removedCriticalIds.length > 0;

  const delayedTasks: ScenarioSimulationOutput['delayedTasks'] = [];
  for (const task of sim.tasks) {
    const bSched = baselineCpm.schedules[task.id];
    const sSched = simulatedCpm.schedules[task.id];
    if (bSched && sSched) {
      const diff = sSched.earliestFinishDay - bSched.earliestFinishDay;
      if (diff !== 0) {
        delayedTasks.push({
          id: task.id,
          name: task.name,
          baselineFinish: bSched.earliestFinishDate,
          simulatedFinish: sSched.earliestFinishDate,
          delayDays: diff,
        });
      }
    } else if (!bSched && sSched) {
      delayedTasks.push({
        id: task.id,
        name: `${task.name} (New)`,
        baselineFinish: '—',
        simulatedFinish: sSched.earliestFinishDate,
        delayDays: sSched.durationDays,
      });
    }
  }

  const affectedMilestones: ScenarioSimulationOutput['affectedMilestones'] = [];
  for (const ms of sim.milestones) {
    const bSched = baselineCpm.schedules[ms.id];
    const sSched = simulatedCpm.schedules[ms.id];
    if (bSched && sSched) {
      const shift = sSched.earliestFinishDay - bSched.earliestFinishDay;
      if (shift !== 0) {
        affectedMilestones.push({
          id: ms.id,
          name: ms.name,
          baselineDate: bSched.earliestFinishDate,
          simulatedDate: sSched.earliestFinishDate,
          shiftDays: shift,
        });
      }
    }
  }

  const resourceDemandDeltaPercent = Number(
    (
      simulatedResources.averageUtilisationPercent -
      baselineResources.averageUtilisationPercent
    ).toFixed(1)
  );

  const riskExposureDelta =
    simulatedRisks.totalRiskExposure - baselineRisks.totalRiskExposure;

  return {
    scenarioId: scenario.id,
    scenarioName: scenario.name,
    simulatedProject: sim,
    baselineCpm,
    simulatedCpm,
    baselineResources,
    simulatedResources,
    baselineRisks,
    simulatedRisks,
    baselineCompletionDate: baselineCpm.estimatedCompletionDate,
    simulatedCompletionDate: simulatedCpm.estimatedCompletionDate,
    scheduleVarianceDays,
    deadlineSlackDays,
    criticalPathChanged,
    addedCriticalIds,
    removedCriticalIds,
    delayedTasks,
    affectedMilestones,
    resourceDemandDeltaPercent,
    riskExposureDelta,
  };
}
