import { addDays, format } from 'date-fns';
import { v4 as uuidv4 } from 'uuid';
import {
  DiagramNodeType,
  Project,
  ProjectDecision,
  ProjectDeliverable,
  ProjectDependency,
  ProjectMilestone,
  ProjectPhase,
  ProjectRisk,
  ProjectTask,
  VisualEdge,
  VisualGroup,
  VisualNode,
  VisualWorkspaceState,
} from '../models/project.model';

export function nodeDimensionsForType(type: DiagramNodeType): { width: number; height: number; color: string } {
  switch (type) {
    case 'project':
      return { width: 220, height: 84, color: '#4F0606' };
    case 'phase':
      return { width: 200, height: 76, color: '#680B0B' };
    case 'activity':
      return { width: 196, height: 76, color: '#4776A8' };
    case 'task':
      return { width: 210, height: 86, color: '#FFFFFF' };
    case 'decision':
      return { width: 168, height: 84, color: '#D18B28' };
    case 'milestone':
      return { width: 176, height: 74, color: '#26845B' };
    case 'risk':
      return { width: 190, height: 76, color: '#C74747' };
    case 'deliverable':
      return { width: 194, height: 74, color: '#4776A8' };
    case 'start':
      return { width: 120, height: 54, color: '#26845B' };
    case 'end':
      return { width: 120, height: 54, color: '#350303' };
    default: {
      const exhaustive: never = type;
      return exhaustive;
    }
  }
}

/**
 * Projects structured entities (tasks, milestones, dependencies, phases) onto VisualWorkspaceState
 * while preserving user-positioned coordinates, custom nodes (start/end/annotations), and groups.
 */
export function syncWorkspaceFromProject(project: Project): VisualWorkspaceState {
  const ws: VisualWorkspaceState = project.workspace ?? {
    nodes: [],
    edges: [],
    groups: [],
    annotations: [],
    zoom: 1,
    panX: 40,
    panY: 40,
  };

  const existingByEntity = new Map<string, VisualNode>();
  for (const n of ws.nodes) {
    if (n.entityId) {
      existingByEntity.set(n.entityId, n);
    }
  }

  const validEntityIds = new Set<string>();
  const updatedNodes: VisualNode[] = [];

  // Keep standalone structural nodes (start, end, project, or custom unlinked nodes)
  for (const n of ws.nodes) {
    if (!n.entityId) {
      updatedNodes.push({ ...n });
    }
  }

  // Sync Phase groups if none exist yet or update labels
  const existingGroupMap = new Map(ws.groups.map((g) => [g.id, g]));
  const syncedGroups: VisualGroup[] = [...ws.groups];

  // Sync Tasks
  project.tasks.forEach((task, idx) => {
    validEntityIds.add(task.id);
    const prev = existingByEntity.get(task.id);
    const dims = nodeDimensionsForType('task');
    const col = idx % 4;
    const row = Math.floor(idx / 4);

    updatedNodes.push({
      id: prev?.id ?? `vn-task-${task.id}`,
      entityId: task.id,
      type: 'task',
      label: task.name,
      description: task.description,
      notes: task.notes ?? prev?.notes ?? '',
      x: prev?.x ?? 80 + col * 270,
      y: prev?.y ?? 100 + row * 140,
      width: prev?.width ?? dims.width,
      height: prev?.height ?? dims.height,
      color: prev?.color ?? '#FFFFFF',
      groupId: prev?.groupId ?? (task.phaseId && existingGroupMap.has(`vg-${task.phaseId}`) ? `vg-${task.phaseId}` : undefined),
      status: task.status,
      priority: task.priority,
      startDate: task.startDate,
      dueDate: task.dueDate,
      durationDays: task.durationDays,
      assignedResourceId: task.assignedResourceIds[0] ?? '',
      completionPercentage: task.completionPercentage,
    });
  });

  // Sync Milestones
  project.milestones.forEach((ms, idx) => {
    validEntityIds.add(ms.id);
    const prev = existingByEntity.get(ms.id);
    const dims = nodeDimensionsForType('milestone');
    updatedNodes.push({
      id: prev?.id ?? `vn-ms-${ms.id}`,
      entityId: ms.id,
      type: 'milestone',
      label: ms.name,
      description: ms.description,
      notes: prev?.notes ?? '',
      x: prev?.x ?? 260 + idx * 320,
      y: prev?.y ?? 390,
      width: prev?.width ?? dims.width,
      height: prev?.height ?? dims.height,
      color: prev?.color ?? '#26845B',
      status: ms.completed ? 'completed' : 'todo',
      dueDate: ms.targetDate,
      durationDays: 0,
      completionPercentage: ms.completed ? 100 : 0,
    });
  });

  // Sync Decisions that already exist on canvas or keep them synced
  project.decisions.forEach((dec, idx) => {
    const prev = existingByEntity.get(dec.id);
    if (prev) {
      validEntityIds.add(dec.id);
      updatedNodes.push({
        ...prev,
        label: dec.name,
        description: dec.description,
        status: dec.status,
      });
    } else if (ws.nodes.length === 0) {
      validEntityIds.add(dec.id);
      const dims = nodeDimensionsForType('decision');
      updatedNodes.push({
        id: `vn-dec-${dec.id}`,
        entityId: dec.id,
        type: 'decision',
        label: dec.name,
        description: dec.description,
        notes: '',
        x: 340 + idx * 250,
        y: 510,
        width: dims.width,
        height: dims.height,
        color: dims.color,
        status: dec.status,
      });
    }
  });

  // Keep Risks & Deliverables if placed on canvas
  for (const rk of project.risks) {
    const prev = existingByEntity.get(rk.id);
    if (prev) {
      validEntityIds.add(rk.id);
      updatedNodes.push({
        ...prev,
        label: rk.name,
        description: rk.description,
        status: rk.status,
      });
    }
  }

  for (const deliv of project.deliverables) {
    const prev = existingByEntity.get(deliv.id);
    if (prev) {
      validEntityIds.add(deliv.id);
      updatedNodes.push({
        ...prev,
        label: deliv.name,
        description: deliv.description,
        dueDate: deliv.dueDate,
        status: deliv.status,
      });
    }
  }

  const nodeByEntity = new Map<string, VisualNode>();
  const nodeIdSet = new Set<string>();
  for (const n of updatedNodes) {
    nodeIdSet.add(n.id);
    if (n.entityId) nodeByEntity.set(n.entityId, n);
  }

  // Sync edges from project.dependencies + milestone links + standalone visual edges
  const syncedEdges: VisualEdge[] = [];
  const existingEdgeByDep = new Map<string, VisualEdge>();
  for (const e of ws.edges) {
    if (e.dependencyId) {
      existingEdgeByDep.set(e.dependencyId, e);
    }
  }

  const seenNodePairs = new Set<string>();

  for (const dep of project.dependencies) {
    const srcNode = nodeByEntity.get(dep.sourceId);
    const tgtNode = nodeByEntity.get(dep.targetId);
    if (srcNode && tgtNode) {
      const prevEdge = existingEdgeByDep.get(dep.id);
      const pairKey = `${srcNode.id}->${tgtNode.id}`;
      seenNodePairs.add(pairKey);
      syncedEdges.push({
        id: prevEdge?.id ?? `ve-${dep.id}`,
        dependencyId: dep.id,
        sourceNodeId: srcNode.id,
        targetNodeId: tgtNode.id,
        type: dep.type,
        label: dep.conditionLabel ?? prevEdge?.label,
      });
    }
  }

  // Preserve visual edges between non-dependency nodes (e.g. Start -> Task, Task -> End)
  for (const e of ws.edges) {
    if (!e.dependencyId && nodeIdSet.has(e.sourceNodeId) && nodeIdSet.has(e.targetNodeId)) {
      const pairKey = `${e.sourceNodeId}->${e.targetNodeId}`;
      if (!seenNodePairs.has(pairKey)) {
        seenNodePairs.add(pairKey);
        syncedEdges.push({ ...e });
      }
    }
  }

  return {
    ...ws,
    nodes: updatedNodes,
    edges: syncedEdges,
    groups: syncedGroups,
  };
}

/**
 * Propagates Visual Workspace edits back into Project tasks, milestones, phases, risks, decisions, deliverables, and dependencies.
 */
export function applyWorkspaceChangesToProject(
  project: Project,
  workspace: VisualWorkspaceState
): Project {
  const todayIso = project.startDate || format(new Date(), 'yyyy-MM-dd');

  const taskMap = new Map(project.tasks.map((t) => [t.id, t]));
  const msMap = new Map(project.milestones.map((m) => [m.id, m]));
  const phaseMap = new Map(project.phases.map((p) => [p.id, p]));
  const riskMap = new Map(project.risks.map((r) => [r.id, r]));
  const decMap = new Map(project.decisions.map((d) => [d.id, d]));
  const delivMap = new Map(project.deliverables.map((d) => [d.id, d]));

  const nextTasks: ProjectTask[] = [];
  const nextMilestones: ProjectMilestone[] = [];
  const nextPhases: ProjectPhase[] = [...project.phases];
  const nextRisks: ProjectRisk[] = [...project.risks];
  const nextDecisions: ProjectDecision[] = [...project.decisions];
  const nextDeliverables: ProjectDeliverable[] = [...project.deliverables];

  const syncedNodes: VisualNode[] = workspace.nodes.map((node) => {
    const n = { ...node };

    if (n.type === 'task') {
      const entityId = n.entityId ?? uuidv4();
      n.entityId = entityId;
      const existing = taskMap.get(entityId);
      const dur = Math.max(1, Math.round(n.durationDays ?? existing?.durationDays ?? 5));
      const start = n.startDate || existing?.startDate || todayIso;
      const due =
        n.dueDate ||
        existing?.dueDate ||
        format(addDays(new Date(start), dur), 'yyyy-MM-dd');

      nextTasks.push({
        id: entityId,
        phaseId: existing?.phaseId ?? project.phases[0]?.id,
        activityId: existing?.activityId,
        name: n.label || 'Untitled Task',
        description: n.description ?? '',
        status: (n.status as ProjectTask['status']) || existing?.status || 'todo',
        priority: n.priority || existing?.priority || 'medium',
        startDate: start,
        dueDate: due,
        durationDays: dur,
        assignedResourceIds: n.assignedResourceId
          ? [n.assignedResourceId]
          : existing?.assignedResourceIds ?? [],
        allocationPercent: existing?.allocationPercent ?? 50,
        completionPercentage:
          typeof n.completionPercentage === 'number'
            ? Math.max(0, Math.min(100, n.completionPercentage))
            : existing?.completionPercentage ?? 0,
        notes: n.notes,
        wbsCode: existing?.wbsCode,
      });
    } else if (n.type === 'milestone') {
      const entityId = n.entityId ?? uuidv4();
      n.entityId = entityId;
      const existing = msMap.get(entityId);
      const completed = n.status === 'completed' || (n.completionPercentage ?? 0) >= 100;
      nextMilestones.push({
        id: entityId,
        phaseId: existing?.phaseId ?? project.phases[0]?.id,
        name: n.label || 'Milestone',
        description: n.description ?? '',
        targetDate: n.dueDate || existing?.targetDate || project.targetCompletionDate,
        completed,
        completedDate: completed ? existing?.completedDate ?? todayIso : undefined,
        linkedTaskIds: existing?.linkedTaskIds ?? [],
      });
    } else if (n.type === 'phase') {
      const entityId = n.entityId ?? uuidv4();
      n.entityId = entityId;
      if (!phaseMap.has(entityId)) {
        const newPhase: ProjectPhase = {
          id: entityId,
          name: n.label || 'New Phase',
          description: n.description ?? '',
          order: nextPhases.length + 1,
          startDate: n.startDate || project.startDate,
          endDate: n.dueDate || project.targetCompletionDate,
          color: n.color || '#4F0606',
          completionPercentage: n.completionPercentage ?? 0,
        };
        nextPhases.push(newPhase);
        phaseMap.set(entityId, newPhase);
      } else {
        const idx = nextPhases.findIndex((p) => p.id === entityId);
        if (idx !== -1) {
          nextPhases[idx] = {
            ...nextPhases[idx],
            name: n.label,
            description: n.description,
          };
        }
      }
    } else if (n.type === 'risk') {
      const entityId = n.entityId ?? uuidv4();
      n.entityId = entityId;
      if (!riskMap.has(entityId)) {
        const created: ProjectRisk = {
          id: entityId,
          name: n.label || 'New Risk',
          description: n.description ?? '',
          category: 'Technical',
          probability: 3,
          impact: 3,
          status: 'identified',
          mitigationStrategy: n.notes || 'Define mitigation plan',
          owner: project.owner || 'Project Lead',
          relatedTaskIds: [],
          relatedMilestoneIds: [],
          createdAt: new Date().toISOString(),
          history: [{ date: todayIso, score: 9 }],
        };
        nextRisks.push(created);
        riskMap.set(entityId, created);
      } else {
        const idx = nextRisks.findIndex((r) => r.id === entityId);
        if (idx !== -1) {
          nextRisks[idx] = {
            ...nextRisks[idx],
            name: n.label,
            description: n.description,
          };
        }
      }
    } else if (n.type === 'decision') {
      const entityId = n.entityId ?? uuidv4();
      n.entityId = entityId;
      if (!decMap.has(entityId)) {
        const created: ProjectDecision = {
          id: entityId,
          name: n.label || 'Architecture Decision',
          description: n.description ?? '',
          options: ['Approve', 'Revise'],
          owner: project.owner || 'Project Lead',
          status: 'pending',
        };
        nextDecisions.push(created);
        decMap.set(entityId, created);
      } else {
        const idx = nextDecisions.findIndex((d) => d.id === entityId);
        if (idx !== -1) {
          nextDecisions[idx] = {
            ...nextDecisions[idx],
            name: n.label,
            description: n.description,
          };
        }
      }
    } else if (n.type === 'deliverable') {
      const entityId = n.entityId ?? uuidv4();
      n.entityId = entityId;
      if (!delivMap.has(entityId)) {
        const created: ProjectDeliverable = {
          id: entityId,
          name: n.label || 'Deliverable',
          description: n.description ?? '',
          dueDate: n.dueDate || project.targetCompletionDate,
          status: 'draft',
          linkedTaskIds: [],
        };
        nextDeliverables.push(created);
        delivMap.set(entityId, created);
      } else {
        const idx = nextDeliverables.findIndex((d) => d.id === entityId);
        if (idx !== -1) {
          nextDeliverables[idx] = {
            ...nextDeliverables[idx],
            name: n.label,
            description: n.description,
          };
        }
      }
    }

    return n;
  });

  const nodeMap = new Map(syncedNodes.map((n) => [n.id, n]));
  const schedulableEntitySet = new Set<string>([
    ...nextTasks.map((t) => t.id),
    ...nextMilestones.map((m) => m.id),
  ]);

  const existingDepMap = new Map(project.dependencies.map((d) => [d.id, d]));
  const nextDependencies: ProjectDependency[] = [];

  const syncedEdges: VisualEdge[] = workspace.edges.map((edge) => {
    const srcNode = nodeMap.get(edge.sourceNodeId);
    const tgtNode = nodeMap.get(edge.targetNodeId);
    if (
      srcNode?.entityId &&
      tgtNode?.entityId &&
      schedulableEntitySet.has(srcNode.entityId) &&
      schedulableEntitySet.has(tgtNode.entityId)
    ) {
      const depId = edge.dependencyId ?? uuidv4();
      const prevDep = existingDepMap.get(depId);
      nextDependencies.push({
        id: depId,
        sourceId: srcNode.entityId,
        targetId: tgtNode.entityId,
        type: edge.type,
        lagDays: prevDep?.lagDays ?? 0,
        conditionLabel: edge.label ?? prevDep?.conditionLabel,
      });
      return { ...edge, dependencyId: depId };
    }
    return edge;
  });

  return {
    ...project,
    phases: nextPhases,
    tasks: nextTasks,
    milestones: nextMilestones,
    dependencies: nextDependencies,
    risks: nextRisks,
    decisions: nextDecisions,
    deliverables: nextDeliverables,
    workspace: {
      ...workspace,
      nodes: syncedNodes,
      edges: syncedEdges,
    },
  };
}
