import { addDays, differenceInCalendarDays, format, isValid, parseISO } from 'date-fns';
import {
  Project,
  ProjectDependency,
  ProjectMilestone,
  ProjectTask,
} from '../models/project.model';

export interface GraphTraversalResult {
  directPredecessors: string[];
  allPredecessors: string[];
  directSuccessors: string[];
  allSuccessors: string[];
}

export interface TopologicalSortResult {
  sortedIds: string[];
  hasCycle: boolean;
  cycles: string[][];
}

export interface DependencyValidationIssue {
  id: string;
  severity: 'error' | 'warning';
  code:
    | 'CIRCULAR_DEPENDENCY'
    | 'MISSING_ENTITY'
    | 'SELF_DEPENDENCY'
    | 'DUPLICATE_DEPENDENCY'
    | 'INVALID_DATE_RANGE'
    | 'MISSING_DATE'
    | 'DEPENDS_ON_BLOCKED'
    | 'COMPLETED_DEPENDS_ON_INCOMPLETE';
  message: string;
  relatedIds: string[];
}

export interface CpmNodeSchedule {
  id: string;
  name: string;
  kind: 'task' | 'milestone';
  durationDays: number;
  earliestStartDay: number;
  earliestFinishDay: number;
  latestStartDay: number;
  latestFinishDay: number;
  totalFloatDays: number;
  freeFloatDays: number;
  isCritical: boolean;
  earliestStartDate: string;
  earliestFinishDate: string;
  latestStartDate: string;
  latestFinishDate: string;
}

export interface CriticalPathResult {
  valid: boolean;
  hasCycle: boolean;
  cycles: string[][];
  projectStartDate: string;
  estimatedCompletionDate: string;
  totalDurationDays: number;
  criticalNodeIds: string[];
  criticalPathSequence: string[];
  schedules: Record<string, CpmNodeSchedule>;
  orderedSchedules: CpmNodeSchedule[];
  validationIssues: DependencyValidationIssue[];
}

export interface DelayImpactResult {
  sourceTaskId: string;
  delayDays: number;
  directlyAffectedTaskIds: string[];
  indirectlyAffectedTaskIds: string[];
  affectedMilestoneIds: string[];
  baselineCompletionDate: string;
  delayedCompletionDate: string;
  projectCompletionDelayDays: number;
  baselineCriticalIds: string[];
  newCriticalIds: string[];
  criticalPathChanged: boolean;
  taskShifts: {
    taskId: string;
    taskName: string;
    oldFinishDate: string;
    newFinishDate: string;
    shiftDays: number;
  }[];
}

interface SchedulableItem {
  id: string;
  name: string;
  kind: 'task' | 'milestone';
  durationDays: number;
  anchorOffsetDays: number;
}

function safeParseDate(dateStr: string | undefined): Date | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const parsed = parseISO(dateStr);
  return isValid(parsed) ? parsed : null;
}

/**
 * Algorithm 1: Directed Graph Traversal (BFS upstream & downstream)
 */
export function traverseDependencies(
  nodeIds: string[],
  dependencies: ProjectDependency[],
  focusId: string
): GraphTraversalResult {
  const validSet = new Set(nodeIds);
  if (!validSet.has(focusId)) {
    return {
      directPredecessors: [],
      allPredecessors: [],
      directSuccessors: [],
      allSuccessors: [],
    };
  }

  const forward = new Map<string, string[]>();
  const backward = new Map<string, string[]>();
  for (const id of validSet) {
    forward.set(id, []);
    backward.set(id, []);
  }

  for (const dep of dependencies) {
    if (dep.type === 'informational') continue;
    if (validSet.has(dep.sourceId) && validSet.has(dep.targetId) && dep.sourceId !== dep.targetId) {
      forward.get(dep.sourceId)!.push(dep.targetId);
      backward.get(dep.targetId)!.push(dep.sourceId);
    }
  }

  const directSuccessors = Array.from(new Set(forward.get(focusId) ?? []));
  const directPredecessors = Array.from(new Set(backward.get(focusId) ?? []));

  const bfs = (adj: Map<string, string[]>): string[] => {
    const visited = new Set<string>();
    const queue = [...(adj.get(focusId) ?? [])];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      if (curr === focusId || visited.has(curr)) continue;
      visited.add(curr);
      for (const next of adj.get(curr) ?? []) {
        if (!visited.has(next)) queue.push(next);
      }
    }
    return Array.from(visited);
  };

  return {
    directPredecessors,
    allPredecessors: bfs(backward),
    directSuccessors,
    allSuccessors: bfs(forward),
  };
}

/**
 * Algorithm 3: Circular Dependency Detection (Deterministic DFS cycle finder)
 */
export function detectCycles(
  nodeIds: string[],
  dependencies: ProjectDependency[]
): string[][] {
  const validSet = new Set(nodeIds);
  const adj = new Map<string, string[]>();
  for (const id of nodeIds) {
    adj.set(id, []);
  }

  for (const dep of dependencies) {
    if (dep.type === 'informational') continue;
    if (dep.sourceId === dep.targetId && validSet.has(dep.sourceId)) {
      adj.get(dep.sourceId)!.push(dep.targetId);
      continue;
    }
    if (validSet.has(dep.sourceId) && validSet.has(dep.targetId)) {
      adj.get(dep.sourceId)!.push(dep.targetId);
    }
  }

  const state = new Map<string, 0 | 1 | 2>(); // 0 unvisited, 1 visiting, 2 visited
  const stack: string[] = [];
  const cycles: string[][] = [];
  const seenSignatures = new Set<string>();

  const dfs = (u: string): void => {
    state.set(u, 1);
    stack.push(u);

    for (const v of adj.get(u) ?? []) {
      const vState = state.get(v) ?? 0;
      if (vState === 0) {
        dfs(v);
      } else if (vState === 1) {
        const idx = stack.indexOf(v);
        if (idx !== -1) {
          const cycleNodes = [...stack.slice(idx), v];
          // Canonicalize cycle signature to avoid duplicates
          const core = cycleNodes.slice(0, -1);
          const minNode = [...core].sort()[0];
          const minIdx = core.indexOf(minNode);
          const rotated = [...core.slice(minIdx), ...core.slice(0, minIdx)];
          const sig = rotated.join('->');
          if (!seenSignatures.has(sig)) {
            seenSignatures.add(sig);
            cycles.push(cycleNodes);
          }
        }
      }
    }

    stack.pop();
    state.set(u, 2);
  };

  for (const id of nodeIds) {
    if ((state.get(id) ?? 0) === 0) {
      dfs(id);
    }
  }

  return cycles;
}

/**
 * Algorithm 2: Topological Sorting (Kahn's Algorithm)
 */
export function topologicalSort(
  nodeIds: string[],
  dependencies: ProjectDependency[]
): TopologicalSortResult {
  const validSet = new Set(nodeIds);
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();

  for (const id of nodeIds) {
    inDegree.set(id, 0);
    adj.set(id, []);
  }

  const seenEdges = new Set<string>();
  for (const dep of dependencies) {
    if (dep.type === 'informational') continue;
    if (!validSet.has(dep.sourceId) || !validSet.has(dep.targetId)) continue;
    const key = `${dep.sourceId}->${dep.targetId}`;
    if (seenEdges.has(key)) continue;
    seenEdges.add(key);

    adj.get(dep.sourceId)!.push(dep.targetId);
    inDegree.set(dep.targetId, (inDegree.get(dep.targetId) ?? 0) + 1);
  }

  const queue: string[] = [];
  for (const id of nodeIds) {
    if ((inDegree.get(id) ?? 0) === 0) {
      queue.push(id);
    }
  }

  const sortedIds: string[] = [];
  while (queue.length > 0) {
    const u = queue.shift()!;
    sortedIds.push(u);
    for (const v of adj.get(u) ?? []) {
      const nextDeg = (inDegree.get(v) ?? 1) - 1;
      inDegree.set(v, nextDeg);
      if (nextDeg === 0) {
        queue.push(v);
      }
    }
  }

  const hasCycle = sortedIds.length !== nodeIds.length;
  const cycles = hasCycle ? detectCycles(nodeIds, dependencies) : [];

  return {
    sortedIds,
    hasCycle,
    cycles,
  };
}

/**
 * Dependency & Schedule Validation
 */
export function validateDependencies(
  tasks: ProjectTask[],
  milestones: ProjectMilestone[],
  dependencies: ProjectDependency[]
): DependencyValidationIssue[] {
  const issues: DependencyValidationIssue[] = [];
  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const milestoneMap = new Map(milestones.map((m) => [m.id, m]));
  const allEntityIds = new Set<string>([...taskMap.keys(), ...milestoneMap.keys()]);
  const nameOf = (id: string): string =>
    taskMap.get(id)?.name ?? milestoneMap.get(id)?.name ?? id;

  // Validate task dates
  for (const task of tasks) {
    const start = safeParseDate(task.startDate);
    const due = safeParseDate(task.dueDate);
    if (!start || !due) {
      issues.push({
        id: `missing-date-${task.id}`,
        severity: 'warning',
        code: 'MISSING_DATE',
        message: `Task "${task.name}" has missing or unparseable start/due dates.`,
        relatedIds: [task.id],
      });
    } else if (differenceInCalendarDays(due, start) < 0) {
      issues.push({
        id: `invalid-range-${task.id}`,
        severity: 'error',
        code: 'INVALID_DATE_RANGE',
        message: `Task "${task.name}" ends (${task.dueDate}) before its start date (${task.startDate}).`,
        relatedIds: [task.id],
      });
    }
  }

  const edgePairs = new Set<string>();
  for (const dep of dependencies) {
    if (dep.sourceId === dep.targetId) {
      issues.push({
        id: `self-${dep.id}`,
        severity: 'error',
        code: 'SELF_DEPENDENCY',
        message: `"${nameOf(dep.sourceId)}" cannot depend on itself.`,
        relatedIds: [dep.sourceId],
      });
      continue;
    }

    if (!allEntityIds.has(dep.sourceId) || !allEntityIds.has(dep.targetId)) {
      issues.push({
        id: `broken-${dep.id}`,
        severity: 'error',
        code: 'MISSING_ENTITY',
        message: `Broken dependency link (${dep.sourceId} → ${dep.targetId}): one or both referenced items no longer exist.`,
        relatedIds: [dep.sourceId, dep.targetId],
      });
      continue;
    }

    const pairKey = `${dep.sourceId}->${dep.targetId}:${dep.type}`;
    if (edgePairs.has(pairKey)) {
      issues.push({
        id: `dup-${dep.id}`,
        severity: 'warning',
        code: 'DUPLICATE_DEPENDENCY',
        message: `Duplicate dependency between "${nameOf(dep.sourceId)}" and "${nameOf(dep.targetId)}".`,
        relatedIds: [dep.sourceId, dep.targetId],
      });
    }
    edgePairs.add(pairKey);

    const srcTask = taskMap.get(dep.sourceId);
    const tgtTask = taskMap.get(dep.targetId);
    if (srcTask?.status === 'blocked' && tgtTask && tgtTask.status === 'in-progress') {
      issues.push({
        id: `blocked-${dep.id}`,
        severity: 'warning',
        code: 'DEPENDS_ON_BLOCKED',
        message: `Active task "${tgtTask.name}" depends on blocked task "${srcTask.name}".`,
        relatedIds: [srcTask.id, tgtTask.id],
      });
    }

    if (
      dep.type !== 'informational' &&
      srcTask &&
      srcTask.status !== 'completed' &&
      tgtTask?.status === 'completed'
    ) {
      issues.push({
        id: `order-anomaly-${dep.id}`,
        severity: 'warning',
        code: 'COMPLETED_DEPENDS_ON_INCOMPLETE',
        message: `Completed task "${tgtTask.name}" depends on incomplete predecessor "${srcTask.name}".`,
        relatedIds: [srcTask.id, tgtTask.id],
      });
    }
  }

  const cycles = detectCycles(Array.from(allEntityIds), dependencies);
  cycles.forEach((cycle, idx) => {
    const readable = cycle.map(nameOf).join(' → ');
    issues.push({
      id: `cycle-${idx}`,
      severity: 'error',
      code: 'CIRCULAR_DEPENDENCY',
      message: `Circular dependency detected: ${readable}`,
      relatedIds: cycle,
    });
  });

  return issues;
}

/**
 * Algorithms 4, 5, 6: Critical Path Method (CPM), ES/EF/LS/LF, Total & Free Float
 */
export function calculateCriticalPath(project: Pick<
  Project,
  'startDate' | 'tasks' | 'milestones' | 'dependencies'
>): CriticalPathResult {
  const validationIssues = validateDependencies(
    project.tasks,
    project.milestones,
    project.dependencies
  );

  // Determine anchor start date
  const parsedProjStart = safeParseDate(project.startDate);
  const candidateTaskDates = project.tasks
    .map((t) => safeParseDate(t.startDate))
    .filter((d): d is Date => d !== null);

  const baseDate: Date =
    parsedProjStart ??
    (candidateTaskDates.length > 0
      ? candidateTaskDates.reduce((min, d) => (d < min ? d : min), candidateTaskDates[0])
      : new Date(2026, 0, 1));

  const baseDateIso = format(baseDate, 'yyyy-MM-dd');

  const items: SchedulableItem[] = [
    ...project.tasks.map((t) => {
      const start = safeParseDate(t.startDate);
      const due = safeParseDate(t.dueDate);
      let duration = Math.max(0, Math.round(t.durationDays || 0));
      if (duration === 0 && start && due) {
        duration = Math.max(1, differenceInCalendarDays(due, start));
      } else if (duration === 0) {
        duration = 1;
      }
      const anchorOffset = start ? Math.max(0, differenceInCalendarDays(start, baseDate)) : 0;
      return {
        id: t.id,
        name: t.name,
        kind: 'task' as const,
        durationDays: duration,
        anchorOffsetDays: anchorOffset,
      };
    }),
    ...project.milestones.map((m) => ({
      id: m.id,
      name: m.name,
      kind: 'milestone' as const,
      durationDays: 0, // Zero-duration milestone
      anchorOffsetDays: 0,
    })),
  ];

  if (items.length === 0) {
    return {
      valid: true,
      hasCycle: false,
      cycles: [],
      projectStartDate: baseDateIso,
      estimatedCompletionDate: baseDateIso,
      totalDurationDays: 0,
      criticalNodeIds: [],
      criticalPathSequence: [],
      schedules: {},
      orderedSchedules: [],
      validationIssues,
    };
  }

  const itemMap = new Map(items.map((item) => [item.id, item]));
  const nodeIds = items.map((i) => i.id);

  // Build effective edges (including milestone.linkedTaskIds if not already explicit)
  const effectiveDeps: ProjectDependency[] = [...project.dependencies];
  const existingPairs = new Set(
    project.dependencies.map((d) => `${d.sourceId}->${d.targetId}`)
  );
  for (const ms of project.milestones) {
    for (const linkedTaskId of ms.linkedTaskIds) {
      const key = `${linkedTaskId}->${ms.id}`;
      if (itemMap.has(linkedTaskId) && !existingPairs.has(key)) {
        existingPairs.add(key);
        effectiveDeps.push({
          id: `ms-link-${linkedTaskId}-${ms.id}`,
          sourceId: linkedTaskId,
          targetId: ms.id,
          type: 'sequential',
          lagDays: 0,
        });
      }
    }
  }

  const topo = topologicalSort(nodeIds, effectiveDeps);
  if (topo.hasCycle) {
    return {
      valid: false,
      hasCycle: true,
      cycles: topo.cycles,
      projectStartDate: baseDateIso,
      estimatedCompletionDate: baseDateIso,
      totalDurationDays: 0,
      criticalNodeIds: [],
      criticalPathSequence: [],
      schedules: {},
      orderedSchedules: [],
      validationIssues,
    };
  }

  const predecessors = new Map<string, { id: string; lag: number }[]>();
  const successors = new Map<string, { id: string; lag: number }[]>();
  for (const id of nodeIds) {
    predecessors.set(id, []);
    successors.set(id, []);
  }

  for (const dep of effectiveDeps) {
    if (dep.type === 'informational') continue;
    if (!itemMap.has(dep.sourceId) || !itemMap.has(dep.targetId)) continue;
    const lag = Number.isFinite(dep.lagDays) ? dep.lagDays : 0;
    predecessors.get(dep.targetId)!.push({ id: dep.sourceId, lag });
    successors.get(dep.sourceId)!.push({ id: dep.targetId, lag });
  }

  // Forward pass: ES and EF
  const es = new Map<string, number>();
  const ef = new Map<string, number>();

  for (const id of topo.sortedIds) {
    const item = itemMap.get(id)!;
    const preds = predecessors.get(id) ?? [];
    let earliestStart = preds.length === 0 ? item.anchorOffsetDays : 0;
    for (const p of preds) {
      const predEf = ef.get(p.id) ?? 0;
      earliestStart = Math.max(earliestStart, predEf + p.lag);
    }
    earliestStart = Math.max(0, earliestStart);
    es.set(id, earliestStart);
    ef.set(id, earliestStart + item.durationDays);
  }

  let projectDuration = 0;
  for (const val of ef.values()) {
    if (val > projectDuration) projectDuration = val;
  }

  // Backward pass: LF and LS
  const lf = new Map<string, number>();
  const ls = new Map<string, number>();

  for (let i = topo.sortedIds.length - 1; i >= 0; i--) {
    const id = topo.sortedIds[i];
    const item = itemMap.get(id)!;
    const succs = successors.get(id) ?? [];
    let latestFinish = projectDuration;
    if (succs.length > 0) {
      latestFinish = Math.min(
        ...succs.map((s) => (ls.get(s.id) ?? projectDuration) - s.lag)
      );
    }
    lf.set(id, latestFinish);
    ls.set(id, latestFinish - item.durationDays);
  }

  // Assemble schedule & float
  const schedules: Record<string, CpmNodeSchedule> = {};
  const orderedSchedules: CpmNodeSchedule[] = [];
  const criticalNodeIds: string[] = [];

  for (const id of topo.sortedIds) {
    const item = itemMap.get(id)!;
    const esVal = es.get(id) ?? 0;
    const efVal = ef.get(id) ?? 0;
    const lsVal = ls.get(id) ?? 0;
    const lfVal = lf.get(id) ?? 0;
    const totalFloat = Math.max(0, lsVal - esVal);

    const succs = successors.get(id) ?? [];
    const freeFloat =
      succs.length > 0
        ? Math.max(
            0,
            Math.min(...succs.map((s) => (es.get(s.id) ?? efVal) - efVal - s.lag))
          )
        : Math.max(0, projectDuration - efVal);

    const isCritical = totalFloat === 0 && (projectDuration > 0 || items.length === 1);
    if (isCritical) {
      criticalNodeIds.push(id);
    }

    const sched: CpmNodeSchedule = {
      id,
      name: item.name,
      kind: item.kind,
      durationDays: item.durationDays,
      earliestStartDay: esVal,
      earliestFinishDay: efVal,
      latestStartDay: lsVal,
      latestFinishDay: lfVal,
      totalFloatDays: totalFloat,
      freeFloatDays: freeFloat,
      isCritical,
      earliestStartDate: format(addDays(baseDate, esVal), 'yyyy-MM-dd'),
      earliestFinishDate: format(addDays(baseDate, efVal), 'yyyy-MM-dd'),
      latestStartDate: format(addDays(baseDate, lsVal), 'yyyy-MM-dd'),
      latestFinishDate: format(addDays(baseDate, lfVal), 'yyyy-MM-dd'),
    };
    schedules[id] = sched;
    orderedSchedules.push(sched);
  }

  // Reconstruct longest contiguous critical chain
  const criticalSet = new Set(criticalNodeIds);
  const bestLen = new Map<string, number>();
  const prevNode = new Map<string, string | null>();
  for (const id of topo.sortedIds) {
    if (!criticalSet.has(id)) continue;
    let maxChain = 1;
    let bestPred: string | null = null;
    for (const p of predecessors.get(id) ?? []) {
      if (!criticalSet.has(p.id)) continue;
      const pEf = ef.get(p.id) ?? 0;
      const currEs = es.get(id) ?? 0;
      if (pEf + p.lag === currEs) {
        const candidate = (bestLen.get(p.id) ?? 1) + 1;
        if (candidate > maxChain) {
          maxChain = candidate;
          bestPred = p.id;
        }
      }
    }
    bestLen.set(id, maxChain);
    prevNode.set(id, bestPred);
  }

  let endNode: string | null = null;
  let maxFinish = -1;
  for (const id of criticalNodeIds) {
    const finish = ef.get(id) ?? 0;
    if (finish > maxFinish) {
      maxFinish = finish;
      endNode = id;
    }
  }

  const criticalPathSequence: string[] = [];
  let cursor = endNode;
  while (cursor) {
    criticalPathSequence.unshift(cursor);
    cursor = prevNode.get(cursor) ?? null;
  }

  return {
    valid: true,
    hasCycle: false,
    cycles: [],
    projectStartDate: baseDateIso,
    estimatedCompletionDate: format(addDays(baseDate, projectDuration), 'yyyy-MM-dd'),
    totalDurationDays: projectDuration,
    criticalNodeIds,
    criticalPathSequence,
    schedules,
    orderedSchedules,
    validationIssues,
  };
}

/**
 * Algorithm 7: Dependency Impact Propagation
 */
export function analyzeTaskDelayImpact(
  project: Pick<Project, 'startDate' | 'tasks' | 'milestones' | 'dependencies'>,
  taskId: string,
  delayDays: number
): DelayImpactResult {
  const safeDelay = Math.max(0, Math.round(delayDays));
  const baseline = calculateCriticalPath(project);
  const allIds = [
    ...project.tasks.map((t) => t.id),
    ...project.milestones.map((m) => m.id),
  ];

  // Include implicit milestone links for traversal
  const effectiveDeps: ProjectDependency[] = [
    ...project.dependencies,
    ...project.milestones.flatMap((ms) =>
      ms.linkedTaskIds.map((lt) => ({
        id: `ms-imp-${lt}-${ms.id}`,
        sourceId: lt,
        targetId: ms.id,
        type: 'sequential' as const,
        lagDays: 0,
      }))
    ),
  ];

  const traversal = traverseDependencies(allIds, effectiveDeps, taskId);
  const delayedTasks = project.tasks.map((t) =>
    t.id === taskId ? { ...t, durationDays: Math.max(1, t.durationDays + safeDelay) } : t
  );

  const simulated = calculateCriticalPath({
    ...project,
    tasks: delayedTasks,
  });

  const taskSet = new Set(project.tasks.map((t) => t.id));
  const milestoneSet = new Set(project.milestones.map((m) => m.id));

  const directlyAffectedTaskIds: string[] = [];
  const indirectlyAffectedTaskIds: string[] = [];
  const affectedMilestoneIds: string[] = [];
  const taskShifts: DelayImpactResult['taskShifts'] = [];

  for (const id of traversal.allSuccessors) {
    const baseSched = baseline.schedules[id];
    const simSched = simulated.schedules[id];
    if (!baseSched || !simSched) continue;
    const shift = simSched.earliestFinishDay - baseSched.earliestFinishDay;
    if (shift > 0) {
      if (milestoneSet.has(id)) {
        affectedMilestoneIds.push(id);
      } else if (taskSet.has(id)) {
        if (traversal.directSuccessors.includes(id)) {
          directlyAffectedTaskIds.push(id);
        } else {
          indirectlyAffectedTaskIds.push(id);
        }
        taskShifts.push({
          taskId: id,
          taskName: simSched.name,
          oldFinishDate: baseSched.earliestFinishDate,
          newFinishDate: simSched.earliestFinishDate,
          shiftDays: shift,
        });
      }
    }
  }

  const baseCritSig = [...baseline.criticalNodeIds].sort().join(',');
  const simCritSig = [...simulated.criticalNodeIds].sort().join(',');

  return {
    sourceTaskId: taskId,
    delayDays: safeDelay,
    directlyAffectedTaskIds,
    indirectlyAffectedTaskIds,
    affectedMilestoneIds,
    baselineCompletionDate: baseline.estimatedCompletionDate,
    delayedCompletionDate: simulated.estimatedCompletionDate,
    projectCompletionDelayDays: Math.max(
      0,
      simulated.totalDurationDays - baseline.totalDurationDays
    ),
    baselineCriticalIds: baseline.criticalNodeIds,
    newCriticalIds: simulated.criticalNodeIds,
    criticalPathChanged: baseCritSig !== simCritSig,
    taskShifts,
  };
}
