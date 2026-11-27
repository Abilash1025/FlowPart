import {
  analyzeTaskDelayImpact,
  calculateCriticalPath,
  detectCycles,
  topologicalSort,
  traverseDependencies,
  validateDependencies,
} from './graph-cpm.algorithm';
import {
  analyzeProcessRecords,
  parseCsvContent,
  validateAndMapCsvRows,
} from './process-mining.algorithm';
import { calculateResourceUtilisation } from './resource.algorithm';
import { DEFAULT_RISK_SCALE_5, evaluateProjectRisks } from './risk.algorithm';
import { simulateScenario } from './scenario.algorithm';
import {
  Project,
  ProjectDependency,
  ProjectMilestone,
  ProjectTask,
  Scenario,
} from '../models/project.model';

function makeTask(
  id: string,
  durationDays: number,
  startDate = '2026-01-01',
  dueDate = '2026-01-06',
  resourceIds: string[] = []
): ProjectTask {
  return {
    id,
    name: `Task ${id}`,
    description: '',
    status: 'todo',
    priority: 'medium',
    startDate,
    dueDate,
    durationDays,
    assignedResourceIds: resourceIds,
    allocationPercent: 80,
    completionPercentage: 0,
  };
}

describe('FlowPart Deterministic Intelligence Algorithms', () => {
  describe('1–3. Directed Graph Traversal, Topological Sort & Cycle Detection', () => {
    it('traverses upstream predecessors and downstream successors accurately', () => {
      const ids = ['A', 'B', 'C', 'D'];
      const deps: ProjectDependency[] = [
        { id: 'd1', sourceId: 'A', targetId: 'B', type: 'sequential', lagDays: 0 },
        { id: 'd2', sourceId: 'B', targetId: 'C', type: 'sequential', lagDays: 0 },
        { id: 'd3', sourceId: 'C', targetId: 'D', type: 'blocking', lagDays: 0 },
      ];
      const res = traverseDependencies(ids, deps, 'B');
      expect(res.directPredecessors).toEqual(['A']);
      expect(res.allPredecessors).toEqual(['A']);
      expect(res.directSuccessors).toEqual(['C']);
      expect(res.allSuccessors).toEqual(['C', 'D']);
    });

    it('produces valid topological sort on DAGs and detects circular dependencies', () => {
      const ids = ['A', 'B', 'C'];
      const dagDeps: ProjectDependency[] = [
        { id: '1', sourceId: 'A', targetId: 'B', type: 'sequential', lagDays: 0 },
        { id: '2', sourceId: 'B', targetId: 'C', type: 'sequential', lagDays: 0 },
      ];
      const dagTopo = topologicalSort(ids, dagDeps);
      expect(dagTopo.hasCycle).toBeFalse();
      expect(dagTopo.sortedIds).toEqual(['A', 'B', 'C']);

      const cyclicDeps: ProjectDependency[] = [
        ...dagDeps,
        { id: '3', sourceId: 'C', targetId: 'A', type: 'sequential', lagDays: 0 },
      ];
      const cycTopo = topologicalSort(ids, cyclicDeps);
      expect(cycTopo.hasCycle).toBeTrue();
      const cycles = detectCycles(ids, cyclicDeps);
      expect(cycles.length).toBeGreaterThan(0);
    });
  });

  describe('4–7. Critical Path Method, ES/EF/LS/LF, Total Float & Delay Propagation', () => {
    it('handles empty projects cleanly', () => {
      const cpm = calculateCriticalPath({
        startDate: '2026-01-01',
        tasks: [],
        milestones: [],
        dependencies: [],
      });
      expect(cpm.valid).toBeTrue();
      expect(cpm.totalDurationDays).toBe(0);
      expect(cpm.criticalNodeIds).toEqual([]);
    });

    it('handles single-task project and tasks without dependencies', () => {
      const single = calculateCriticalPath({
        startDate: '2026-01-01',
        tasks: [makeTask('T1', 7)],
        milestones: [],
        dependencies: [],
      });
      expect(single.totalDurationDays).toBe(7);
      expect(single.criticalNodeIds).toEqual(['T1']);
      expect(single.schedules['T1'].totalFloatDays).toBe(0);
    });

    it('computes ES/EF/LS/LF, float, parallel branches, and zero-duration milestones', () => {
      // A (5d) -> B (10d) -> M1 (0d milestone) [critical = 15d]
      // A (5d) -> C (4d)  -> M1 (0d milestone) [float on C = 6d]
      const tasks = [makeTask('A', 5), makeTask('B', 10), makeTask('C', 4)];
      const milestones: ProjectMilestone[] = [
        {
          id: 'M1',
          name: 'Release Gate',
          description: '',
          targetDate: '2026-01-16',
          completed: false,
          linkedTaskIds: ['B', 'C'],
        },
      ];
      const dependencies: ProjectDependency[] = [
        { id: '1', sourceId: 'A', targetId: 'B', type: 'sequential', lagDays: 0 },
        { id: '2', sourceId: 'A', targetId: 'C', type: 'sequential', lagDays: 0 },
      ];

      const cpm = calculateCriticalPath({
        startDate: '2026-01-01',
        tasks,
        milestones,
        dependencies,
      });

      expect(cpm.totalDurationDays).toBe(15);
      expect(cpm.schedules['A'].earliestStartDay).toBe(0);
      expect(cpm.schedules['A'].earliestFinishDay).toBe(5);
      expect(cpm.schedules['B'].isCritical).toBeTrue();
      expect(cpm.schedules['C'].isCritical).toBeFalse();
      expect(cpm.schedules['C'].totalFloatDays).toBe(6);
      expect(cpm.schedules['M1'].durationDays).toBe(0);
      expect(cpm.schedules['M1'].isCritical).toBeTrue();

      // Delaying C by 4 days stays within its 6d float -> 0 project delay!
      const absorbed = analyzeTaskDelayImpact(
        { startDate: '2026-01-01', tasks, milestones, dependencies },
        'C',
        4
      );
      expect(absorbed.projectCompletionDelayDays).toBe(0);

      // Delaying C by 8 days exceeds its 6d float -> +2d project delay and critical path shifts!
      const exceeded = analyzeTaskDelayImpact(
        { startDate: '2026-01-01', tasks, milestones, dependencies },
        'C',
        8
      );
      expect(exceeded.projectCompletionDelayDays).toBe(2);
      expect(exceeded.affectedMilestoneIds).toContain('M1');
      expect(exceeded.criticalPathChanged).toBeTrue();
    });

    it('detects missing dates, invalid date ranges, and broken links during validation', () => {
      const badTasks = [
        makeTask('T1', 4, '', ''),
        makeTask('T2', 4, '2026-02-10', '2026-02-01'),
      ];
      const badDeps: ProjectDependency[] = [
        { id: 'd-broken', sourceId: 'T1', targetId: 'GHOST', type: 'sequential', lagDays: 0 },
      ];
      const issues = validateDependencies(badTasks, [], badDeps);
      const codes = issues.map((i) => i.code);
      expect(codes).toContain('MISSING_DATE');
      expect(codes).toContain('INVALID_DATE_RANGE');
      expect(codes).toContain('MISSING_ENTITY');
    });
  });

  describe('8–11. Scenario Simulation, Resource Utilisation/Conflicts & Risk Scoring', () => {
    const baseline: Project = {
      id: 'proj-1',
      name: 'Test Project',
      description: '',
      category: 'Software Development',
      startDate: '2026-01-05',
      targetCompletionDate: '2026-01-30',
      status: 'active',
      priority: 'high',
      owner: 'Lead',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
      tags: [],
      phases: [],
      activities: [],
      tasks: [
        makeTask('T1', 5, '2026-01-05', '2026-01-10', ['R1']),
        makeTask('T2', 5, '2026-01-05', '2026-01-10', ['R1']),
      ],
      milestones: [],
      resources: [
        {
          id: 'R1',
          name: 'Dev Squad',
          type: 'Team',
          description: '',
          weeklyCapacityHours: 40,
          availabilityPercent: 100,
        },
      ],
      risks: [
        {
          id: 'RK1',
          name: 'High Risk',
          description: '',
          category: 'Technical',
          probability: 4,
          impact: 5,
          status: 'identified',
          mitigationStrategy: 'Mitigate',
          owner: 'Lead',
          relatedTaskIds: ['T1'],
          relatedMilestoneIds: [],
          createdAt: '2026-01-01T00:00:00Z',
          history: [{ date: '2026-01-01', score: 20 }],
        },
      ],
      riskScale: DEFAULT_RISK_SCALE_5,
      dependencies: [],
      decisions: [],
      deliverables: [],
      documents: [],
      lifecycles: [],
      workspace: { nodes: [], edges: [], groups: [], annotations: [], zoom: 1, panX: 0, panY: 0 },
    };

    it('detects concurrent resource over-allocation and unavailable resources', () => {
      const resSummary = calculateResourceUtilisation(baseline);
      // T1 (80%) + T2 (80%) in same week = 160% > 100%
      expect(resSummary.overallocatedCount).toBe(1);
      expect(resSummary.conflicts.length).toBeGreaterThan(0);

      const unavailSummary = calculateResourceUtilisation({
        ...baseline,
        resources: [{ ...baseline.resources[0], availabilityPercent: 0 }],
      });
      expect(unavailSummary.evaluations[0].unavailableWithTasks).toBeTrue();
    });

    it('calculates probability-impact risk scores and high-priority flags', () => {
      const riskSummary = evaluateProjectRisks(baseline);
      expect(riskSummary.totalRiskExposure).toBe(20);
      expect(riskSummary.highPriorityRisks.length).toBe(1);
      expect(riskSummary.evaluatedRisks[0].severity).toBe('critical');
    });

    it('runs non-destructive Scenario Lab simulations without mutating baseline', () => {
      const scenario: Scenario = {
        id: 'sc-1',
        projectId: baseline.id,
        name: 'Delay T1 +6d',
        description: '',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
        assumptions: [
          {
            id: 'm1',
            type: 'task-delay',
            description: 'Delay T1',
            targetId: 'T1',
            numericValue: 6,
          },
        ],
      };

      const out = simulateScenario(baseline, scenario);
      expect(baseline.tasks[0].durationDays).toBe(5); // Baseline untouched!
      expect(out.scheduleVarianceDays).toBe(6);
      expect(out.delayedTasks.length).toBe(1);
    });
  });

  describe('12–13. Statistical Process Analysis & Bottleneck Detection', () => {
    it('parses CSV, validates timestamps, and computes rework, wait times & bottleneck ranking', () => {
      const csv = [
        'ProcessID,CaseID,ActivityName,StartTimestamp,EndTimestamp,Status,Resource,Department,PlannedDurationHours',
        'P1,C1,Step A,2026-10-01T08:00:00Z,2026-10-01T10:00:00Z,Completed,Alice,Ops,2',
        'P1,C1,Step B,2026-10-01T14:00:00Z,2026-10-02T02:00:00Z,Failed,Bob,Eng,6',
        'P1,C1,Step B,2026-10-02T04:00:00Z,2026-10-02T12:00:00Z,Rework,Bob,Eng,6',
      ].join('\n');

      const preview = parseCsvContent(csv);
      expect(preview.totalRowCount).toBe(3);

      const validated = validateAndMapCsvRows(preview.rows, preview.suggestedMapping);
      expect(validated.errors.length).toBe(0);
      expect(validated.validRecords.length).toBe(3);

      const summary = analyzeProcessRecords(validated.validRecords);
      expect(summary.totalCases).toBe(1);
      expect(summary.repeatedActivityEvents).toBe(1);
      expect(summary.failedActivityEvents).toBe(1);
      expect(summary.bottleneckRanking[0].activityName).toBe('Step B');
    });
  });
});
