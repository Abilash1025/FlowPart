import { addDays, format, subDays } from 'date-fns';
import { v4 as uuidv4 } from 'uuid';
import { DEFAULT_RISK_SCALE_5 } from '../algorithms/risk.algorithm';
import {
  LifecycleModel,
  ProcessDataset,
  Project,
  ProjectCategory,
} from '../models/project.model';
import {
  isSimpleTemplate,
  populateSimpleTemplate,
  SIMPLE_TEMPLATE_META,
  TemplateAudience,
} from './simple-templates.util';
import { syncWorkspaceFromProject } from './workspace-sync.util';

export interface ProjectTemplateMeta {
  id: string;
  name: string;
  category: ProjectCategory | 'Blank';
  summary: string;
  icon: string;
  highlights: string[];
  /** Who the template is written for. Used to group templates in the create dialog. */
  audience: TemplateAudience;
}

export const PROJECT_TEMPLATES: ProjectTemplateMeta[] = [
  ...SIMPLE_TEMPLATE_META,
  {
    id: 'software-dev',
    name: 'Software Development',
    category: 'Software Development',
    summary: 'Full-cycle platform engineering model with architecture gates, parallel API/UI streams, QA validation, and release milestones.',
    icon: 'code-2',
    highlights: ['4 Phases & 9 Tasks', 'SDLC Approval Gates', 'Critical Path & Risks'],
    audience: 'project',
  },
  {
    id: 'business-process',
    name: 'Business Process Implementation',
    category: 'Business Process Implementation',
    summary: 'Enterprise operational rollout covering discovery, SOP redesign, compliance review, pilot validation, and change adoption.',
    icon: 'workflow',
    highlights: ['4 Phases & 8 Tasks', 'Governance Lifecycle', 'Cross-Dept Resources'],
    audience: 'project',
  },
  {
    id: 'product-launch',
    name: 'Product Launch',
    category: 'Product Launch',
    summary: 'Coordinated GTM programme linking product readiness, pricing sign-off, enablement collateral, beta cohort, and launch day.',
    icon: 'rocket',
    highlights: ['4 Phases & 8 Tasks', 'Launch Gate Readiness', 'GTM Deliverables'],
    audience: 'project',
  },
  {
    id: 'infra-deployment',
    name: 'Infrastructure Deployment',
    category: 'Infrastructure Deployment',
    summary: 'Zero-downtime cloud & network cutover plan with security hardening, failover rehearsal, and production cutover checkpoints.',
    icon: 'server',
    highlights: ['4 Phases & 8 Tasks', 'CAB Checkpoints', 'High-Impact Risk Matrix'],
    audience: 'project',
  },
  {
    id: 'general-project',
    name: 'General Project',
    category: 'General Project',
    summary: 'Balanced, versatile WBS structure suitable for cross-functional initiatives, consulting engagements, and strategic programmes.',
    icon: 'briefcase',
    highlights: ['3 Phases & 6 Tasks', 'Standard Stage-Gate', 'Balanced Resource Pool'],
    audience: 'project',
  },
  {
    id: 'blank',
    name: 'Blank Project',
    category: 'Blank',
    summary: 'Start with a clean slate and define custom phases, tasks, lifecycles, resources, and visual workspace diagrams from scratch.',
    icon: 'file-plus-2',
    highlights: ['Empty Canvas', 'Custom Structure', 'Full Flexibility'],
    audience: 'blank',
  },
];

function isoOffset(base: Date, days: number): string {
  return format(addDays(base, days), 'yyyy-MM-dd');
}

function buildStandardLifecycle(
  name: string,
  stageSpecs: {
    name: string;
    desc: string;
    dur: number;
    entry: string[];
    exit: string[];
    checkpoint: boolean;
    status: 'completed' | 'active' | 'upcoming';
    pct: number;
  }[],
  resourceIds: string[],
  deliverableIds: string[]
): LifecycleModel {
  const stages = stageSpecs.map((s, idx) => ({
    id: uuidv4(),
    name: s.name,
    description: s.desc,
    order: idx + 1,
    entryConditions: s.entry,
    exitConditions: s.exit,
    durationDays: s.dur,
    responsibleResourceIds: resourceIds[idx % Math.max(1, resourceIds.length)]
      ? [resourceIds[idx % resourceIds.length]]
      : [],
    requiredDeliverableIds: deliverableIds[idx % Math.max(1, deliverableIds.length)]
      ? [deliverableIds[idx % deliverableIds.length]]
      : [],
    approvalCheckpoint: s.checkpoint,
    approvalStatus: s.checkpoint
      ? s.status === 'completed'
        ? ('approved' as const)
        : ('pending' as const)
      : ('not-required' as const),
    completionPercentage: s.pct,
    status: s.status,
  }));

  const transitions = stages.slice(0, -1).map((st, idx) => ({
    id: uuidv4(),
    fromStageId: st.id,
    toStageId: stages[idx + 1].id,
    type: st.approvalCheckpoint ? ('conditional' as const) : ('sequential' as const),
    condition: st.approvalCheckpoint ? 'Gate Signed Off' : undefined,
  }));

  return {
    id: uuidv4(),
    name,
    description: `Structured lifecycle workflow for ${name}`,
    stages,
    transitions,
    updatedAt: new Date().toISOString(),
  };
}

export function createProjectFromTemplate(
  templateId: string,
  overrides?: {
    name?: string;
    description?: string;
    owner?: string;
    startDate?: string;
    priority?: Project['priority'];
  }
): Project {
  const nowIso = new Date().toISOString();
  const simple = isSimpleTemplate(templateId);
  const baseDate = overrides?.startDate
    ? new Date(overrides.startDate)
    : simple
      ? new Date()
      : subDays(new Date(), 10);

  if (templateId === 'blank' || simple) {
    const emptyProj: Project = {
      id: uuidv4(),
      name: overrides?.name?.trim() || 'Untitled Project',
      description:
        overrides?.description?.trim() ||
        'Structured FlowPart workspace ready for planning and dependency modelling.',
      category: 'General Project',
      startDate: isoOffset(baseDate, 0),
      targetCompletionDate: isoOffset(baseDate, 45),
      status: 'planning',
      priority: overrides?.priority ?? 'medium',
      owner: overrides?.owner?.trim() || 'Programme Lead',
      createdAt: nowIso,
      updatedAt: nowIso,
      tags: ['structured-plan'],
      phases: [],
      activities: [],
      tasks: [],
      milestones: [],
      resources: [],
      risks: [],
      riskScale: { ...DEFAULT_RISK_SCALE_5 },
      dependencies: [],
      decisions: [],
      deliverables: [],
      documents: [],
      lifecycles: [],
      workspace: {
        nodes: [],
        edges: [],
        groups: [],
        annotations: [],
        zoom: 1,
        panX: 40,
        panY: 40,
      },
    };
    if (simple) {
      const meta = PROJECT_TEMPLATES.find((tpl) => tpl.id === templateId);
      const filled = populateSimpleTemplate(emptyProj, templateId, baseDate, overrides?.description);
      const named: Project = {
        ...filled,
        name: overrides?.name?.trim() || meta?.name || filled.name,
        owner: overrides?.owner?.trim() || 'Me',
      };
      return { ...named, workspace: syncWorkspaceFromProject(named) };
    }
    return emptyProj;
  }

  if (templateId === 'software-dev') {
    const p1 = uuidv4();
    const p2 = uuidv4();
    const p3 = uuidv4();
    const p4 = uuidv4();

    const rArch = uuidv4();
    const rBack = uuidv4();
    const rFront = uuidv4();
    const rQa = uuidv4();
    const rSec = uuidv4();

    const t1 = uuidv4();
    const t2 = uuidv4();
    const t3 = uuidv4();
    const t4 = uuidv4();
    const t5 = uuidv4();
    const t6 = uuidv4();
    const t7 = uuidv4();
    const t8 = uuidv4();
    const t9 = uuidv4();

    const m1 = uuidv4();
    const m2 = uuidv4();
    const m3 = uuidv4();

    const del1 = uuidv4();
    const del2 = uuidv4();
    const del3 = uuidv4();

    const dec1 = uuidv4();

    const proj: Project = {
      id: uuidv4(),
      name: overrides?.name?.trim() || 'Core Analytics Engine v3.0',
      description:
        overrides?.description?.trim() ||
        'End-to-end architecture, API services, interactive client workspace, security audit, and production rollout.',
      category: 'Software Development',
      startDate: isoOffset(baseDate, 0),
      targetCompletionDate: isoOffset(baseDate, 54),
      status: 'active',
      priority: overrides?.priority ?? 'high',
      owner: overrides?.owner?.trim() || 'Elena Vance',
      createdAt: nowIso,
      updatedAt: nowIso,
      tags: ['platform', 'architecture', 'q4-release'],
      phases: [
        {
          id: p1,
          name: '1. Discovery & Architecture',
          description: 'Domain modelling, RFC review, and schema specification.',
          order: 1,
          startDate: isoOffset(baseDate, 0),
          endDate: isoOffset(baseDate, 12),
          color: '#4F0606',
          completionPercentage: 100,
        },
        {
          id: p2,
          name: '2. Core Engineering',
          description: 'Parallel backend calculation services and UI components.',
          order: 2,
          startDate: isoOffset(baseDate, 12),
          endDate: isoOffset(baseDate, 34),
          color: '#4776A8',
          completionPercentage: 55,
        },
        {
          id: p3,
          name: '3. Verification & Hardening',
          description: 'Integration suite, load profiling, and security validation.',
          order: 3,
          startDate: isoOffset(baseDate, 34),
          endDate: isoOffset(baseDate, 46),
          color: '#D18B28',
          completionPercentage: 15,
        },
        {
          id: p4,
          name: '4. Production Release',
          description: 'Staged deployment and post-cutover telemetry review.',
          order: 4,
          startDate: isoOffset(baseDate, 46),
          endDate: isoOffset(baseDate, 54),
          color: '#26845B',
          completionPercentage: 0,
        },
      ],
      activities: [
        { id: uuidv4(), phaseId: p1, name: 'System Blueprinting', description: 'Define contracts', status: 'completed', durationDays: 12 },
        { id: uuidv4(), phaseId: p2, name: 'Feature Implementation', description: 'Build modules', status: 'in-progress', durationDays: 22 },
      ],
      tasks: [
        {
          id: t1,
          phaseId: p1,
          wbsCode: '1.1',
          name: 'Domain Requirements & Scope Sign-Off',
          description: 'Consolidate functional specs and SLA targets across stakeholders.',
          status: 'completed',
          priority: 'high',
          startDate: isoOffset(baseDate, 0),
          dueDate: isoOffset(baseDate, 5),
          durationDays: 5,
          assignedResourceIds: [rArch],
          allocationPercent: 80,
          completionPercentage: 100,
        },
        {
          id: t2,
          phaseId: p1,
          wbsCode: '1.2',
          name: 'Data Model & API Contract Design',
          description: 'Author OpenAPI schemas, event contracts, and storage indices.',
          status: 'completed',
          priority: 'critical',
          startDate: isoOffset(baseDate, 5),
          dueDate: isoOffset(baseDate, 12),
          durationDays: 7,
          assignedResourceIds: [rArch, rBack],
          allocationPercent: 75,
          completionPercentage: 100,
        },
        {
          id: t3,
          phaseId: p2,
          wbsCode: '2.1',
          name: 'Graph & Scheduling Engine Implementation',
          description: 'Implement deterministic CPM, cycle detection, and scenario diff services.',
          status: 'in-progress',
          priority: 'critical',
          startDate: isoOffset(baseDate, 12),
          dueDate: isoOffset(baseDate, 24),
          durationDays: 12,
          assignedResourceIds: [rBack],
          allocationPercent: 85,
          completionPercentage: 70,
        },
        {
          id: t4,
          phaseId: p2,
          wbsCode: '2.2',
          name: 'Interactive SVG Canvas & Timeline UI',
          description: 'Build multi-view visual workspace, Gantt bar scheduler, and properties inspector.',
          status: 'in-progress',
          priority: 'high',
          startDate: isoOffset(baseDate, 12),
          dueDate: isoOffset(baseDate, 26),
          durationDays: 14,
          assignedResourceIds: [rFront],
          allocationPercent: 80,
          completionPercentage: 60,
        },
        {
          id: t5,
          phaseId: p2,
          wbsCode: '2.3',
          name: 'State Persistence & Import/Export Pipeline',
          description: 'Wire IndexedDB storage, version history snapshots, and JSON/CSV/PDF exporters.',
          status: 'in-progress',
          priority: 'medium',
          startDate: isoOffset(baseDate, 20),
          dueDate: isoOffset(baseDate, 30),
          durationDays: 10,
          assignedResourceIds: [rBack, rFront],
          allocationPercent: 60,
          completionPercentage: 40,
        },
        {
          id: t6,
          phaseId: p3,
          wbsCode: '3.1',
          name: 'End-to-End Integration & Regression Testing',
          description: 'Verify cross-view reactivity, edge-case graphs, and large dataset stability.',
          status: 'todo',
          priority: 'high',
          startDate: isoOffset(baseDate, 30),
          dueDate: isoOffset(baseDate, 39),
          durationDays: 9,
          assignedResourceIds: [rQa],
          allocationPercent: 90,
          completionPercentage: 0,
        },
        {
          id: t7,
          phaseId: p3,
          wbsCode: '3.2',
          name: 'Security & Performance Audit',
          description: 'Conduct CSP verification, memory profiling, and bundle budget validation.',
          status: 'todo',
          priority: 'high',
          startDate: isoOffset(baseDate, 34),
          dueDate: isoOffset(baseDate, 42),
          durationDays: 8,
          assignedResourceIds: [rSec],
          allocationPercent: 70,
          completionPercentage: 0,
        },
        {
          id: t8,
          phaseId: p4,
          wbsCode: '4.1',
          name: 'Release Candidate Staging & UAT',
          description: 'Execute user acceptance scenarios and final sign-off checklist.',
          status: 'todo',
          priority: 'critical',
          startDate: isoOffset(baseDate, 42),
          dueDate: isoOffset(baseDate, 48),
          durationDays: 6,
          assignedResourceIds: [rQa, rFront],
          allocationPercent: 65,
          completionPercentage: 0,
        },
        {
          id: t9,
          phaseId: p4,
          wbsCode: '4.2',
          name: 'Production Rollout & Handover',
          description: 'Deploy production build, publish runbooks, and transition operational ownership.',
          status: 'todo',
          priority: 'critical',
          startDate: isoOffset(baseDate, 48),
          dueDate: isoOffset(baseDate, 52),
          durationDays: 4,
          assignedResourceIds: [rArch, rBack],
          allocationPercent: 75,
          completionPercentage: 0,
        },
      ],
      milestones: [
        {
          id: m1,
          phaseId: p1,
          name: 'Architecture Baseline Frozen',
          description: 'Data contracts and component boundaries approved.',
          targetDate: isoOffset(baseDate, 12),
          completed: true,
          completedDate: isoOffset(baseDate, 12),
          linkedTaskIds: [t2],
        },
        {
          id: m2,
          phaseId: p2,
          name: 'Feature Complete Beta',
          description: 'Core calculation and UI streams integrated.',
          targetDate: isoOffset(baseDate, 30),
          completed: false,
          linkedTaskIds: [t3, t4, t5],
        },
        {
          id: m3,
          phaseId: p4,
          name: 'General Availability (GA)',
          description: 'Production release verified and signed off.',
          targetDate: isoOffset(baseDate, 52),
          completed: false,
          linkedTaskIds: [t9],
        },
      ],
      dependencies: [
        { id: uuidv4(), sourceId: t1, targetId: t2, type: 'sequential', lagDays: 0 },
        { id: uuidv4(), sourceId: t2, targetId: m1, type: 'sequential', lagDays: 0 },
        { id: uuidv4(), sourceId: m1, targetId: t3, type: 'sequential', lagDays: 0 },
        { id: uuidv4(), sourceId: m1, targetId: t4, type: 'sequential', lagDays: 0 },
        { id: uuidv4(), sourceId: t3, targetId: t5, type: 'sequential', lagDays: 0 },
        { id: uuidv4(), sourceId: t4, targetId: m2, type: 'sequential', lagDays: 0 },
        { id: uuidv4(), sourceId: t5, targetId: m2, type: 'blocking', lagDays: 0, conditionLabel: 'Persistence Ready' },
        { id: uuidv4(), sourceId: m2, targetId: t6, type: 'sequential', lagDays: 0 },
        { id: uuidv4(), sourceId: m2, targetId: t7, type: 'conditional', lagDays: 2, conditionLabel: 'Beta Build Stable' },
        { id: uuidv4(), sourceId: t6, targetId: t8, type: 'sequential', lagDays: 0 },
        { id: uuidv4(), sourceId: t7, targetId: t8, type: 'blocking', lagDays: 0, conditionLabel: 'Audit Passed' },
        { id: uuidv4(), sourceId: t8, targetId: t9, type: 'sequential', lagDays: 0 },
        { id: uuidv4(), sourceId: t9, targetId: m3, type: 'sequential', lagDays: 0 },
      ],
      resources: [
        { id: rArch, name: 'Elena Vance (Principal Architect)', type: 'Employee', description: 'System architecture & technical governance', weeklyCapacityHours: 40, availabilityPercent: 90, department: 'Architecture' },
        { id: rBack, name: 'Core Systems Squad', type: 'Team', description: 'Algorithms, scheduling, and storage layer', weeklyCapacityHours: 40, availabilityPercent: 100, department: 'Engineering' },
        { id: rFront, name: 'Visual Experience Team', type: 'Team', description: 'SVG canvas, ECharts analytics, and Angular UI', weeklyCapacityHours: 40, availabilityPercent: 100, department: 'Engineering' },
        { id: rQa, name: 'Marcus Chen (Lead QA)', type: 'Employee', description: 'Automated testing & UAT verification', weeklyCapacityHours: 40, availabilityPercent: 100, department: 'Quality' },
        { id: rSec, name: 'AppSec Review Unit', type: 'External Service', description: 'Security audit & compliance testing', weeklyCapacityHours: 32, availabilityPercent: 85, department: 'Security' },
      ],
      risks: [
        {
          id: uuidv4(),
          name: 'Graph Layout Latency on 500+ Node Models',
          description: 'Complex cyclic or dense dependency networks may slow synchronous browser rendering.',
          category: 'Technical',
          probability: 3,
          impact: 4,
          status: 'mitigating',
          mitigationStrategy: 'Isolate ELK.js layout invocation to explicit user trigger and memoize SVG viewport culling.',
          owner: 'Core Systems Squad',
          relatedTaskIds: [t3, t4],
          relatedMilestoneIds: [m2],
          createdAt: nowIso,
          history: [
            { date: isoOffset(baseDate, 1), score: 16 },
            { date: isoOffset(baseDate, 6), score: 12 },
          ],
        },
        {
          id: uuidv4(),
          name: 'Frontend/Backend Parallel Allocation Contention',
          description: 'Simultaneous UI canvas and export pipeline work in Weeks 3–4 increases team load above 100%.',
          category: 'Resource',
          probability: 4,
          impact: 3,
          status: 'monitoring',
          mitigationStrategy: 'Stagger non-critical export adapters using available float before Beta milestone.',
          owner: 'Elena Vance',
          relatedTaskIds: [t4, t5],
          relatedMilestoneIds: [m2],
          createdAt: nowIso,
          history: [
            { date: isoOffset(baseDate, 1), score: 9 },
            { date: isoOffset(baseDate, 6), score: 12 },
          ],
        },
        {
          id: uuidv4(),
          name: 'Security Audit Remediation Rework',
          description: 'Late findings during AppSec review could block UAT entry gate.',
          category: 'Compliance',
          probability: 2,
          impact: 5,
          status: 'identified',
          mitigationStrategy: 'Run automated dependency & CSP checks continuously during Phase 2.',
          owner: 'AppSec Review Unit',
          relatedTaskIds: [t7, t8],
          relatedMilestoneIds: [m3],
          createdAt: nowIso,
          history: [{ date: isoOffset(baseDate, 6), score: 10 }],
        },
      ],
      riskScale: { ...DEFAULT_RISK_SCALE_5 },
      decisions: [
        {
          id: dec1,
          name: 'Client-Side Storage Engine Selection',
          description: 'Select browser persistence engine for structured multi-entity project graphs.',
          options: ['IndexedDB via Dexie.js', 'OPFS SQLite WASM', 'Raw IndexedDB'],
          selectedOption: 'IndexedDB via Dexie.js',
          decidedDate: isoOffset(baseDate, 4),
          owner: 'Elena Vance',
          status: 'approved',
        },
      ],
      deliverables: [
        { id: del1, phaseId: p1, name: 'Architecture Decision Record & Schema Spec', description: 'Approved data model specification', dueDate: isoOffset(baseDate, 12), status: 'approved', linkedTaskIds: [t1, t2] },
        { id: del2, phaseId: p2, name: 'Integrated Beta Workspace Build', description: 'Working multi-view build', dueDate: isoOffset(baseDate, 30), status: 'in-review', linkedTaskIds: [t3, t4, t5] },
        { id: del3, phaseId: p4, name: 'Production Release Package & Runbook', description: 'Signed release bundle and operational docs', dueDate: isoOffset(baseDate, 52), status: 'draft', linkedTaskIds: [t8, t9] },
      ],
      documents: [
        { id: uuidv4(), title: 'System Architecture Specification', category: 'Engineering', version: 'v2.1', summary: 'Complete entity relationship model and CPM specification.', updatedAt: nowIso },
        { id: uuidv4(), title: 'Release Readiness Checklist', category: 'Governance', version: 'v1.0', summary: 'Entry and exit criteria for production cutover.', updatedAt: nowIso },
      ],
      lifecycles: [
        buildStandardLifecycle(
          'Software Delivery Lifecycle (SDLC)',
          [
            { name: 'Planning', desc: 'Charter, scope boundaries, and stakeholder alignment.', dur: 5, entry: ['Business problem statement defined'], exit: ['Scope baseline signed'], checkpoint: true, status: 'completed', pct: 100 },
            { name: 'Requirements', desc: 'Functional stories, non-functional SLAs, and data rules.', dur: 6, entry: ['Scope baseline signed'], exit: ['Requirements traceability complete'], checkpoint: false, status: 'completed', pct: 100 },
            { name: 'Design', desc: 'Domain schema, UI wireframes, and component contracts.', dur: 7, entry: ['Requirements complete'], exit: ['ADR & Architecture Gate approved'], checkpoint: true, status: 'completed', pct: 100 },
            { name: 'Development', desc: 'Iterative implementation of algorithms and visual views.', dur: 18, entry: ['Architecture Gate approved'], exit: ['Unit tests green & Beta build compiled'], checkpoint: false, status: 'active', pct: 62 },
            { name: 'Testing', desc: 'Integration regression, edge-case testing, and security audit.', dur: 10, entry: ['Beta build compiled'], exit: ['Zero P1/P2 defects open'], checkpoint: true, status: 'upcoming', pct: 0 },
            { name: 'Deployment', desc: 'Staged rollout and production verification.', dur: 4, entry: ['QA & Security Gate approved'], exit: ['Production health verified'], checkpoint: true, status: 'upcoming', pct: 0 },
            { name: 'Maintenance', desc: 'Post-launch telemetry monitoring and continuous tuning.', dur: 10, entry: ['Production live'], exit: ['Handover accepted'], checkpoint: false, status: 'upcoming', pct: 0 },
          ],
          [rArch, rBack, rFront, rQa, rSec],
          [del1, del2, del3]
        ),
      ],
      workspace: {
        nodes: [],
        edges: [],
        groups: [],
        annotations: [
          {
            id: uuidv4(),
            text: 'Critical path flows through Architecture → Graph Engine → Persistence → QA → UAT → Rollout',
            x: 80,
            y: 44,
          },
        ],
        zoom: 0.92,
        panX: 30,
        panY: 30,
      },
    };

    proj.workspace = syncWorkspaceFromProject(proj);
    return proj;
  }

  // Generic structured generator for the remaining 4 rich domain templates
  const templateConfigs: Record<
    string,
    {
      defaultName: string;
      category: ProjectCategory;
      desc: string;
      owner: string;
      tags: string[];
      phaseNames: [string, string, string, string];
      taskSpecs: {
        phaseIdx: number;
        name: string;
        desc: string;
        startOff: number;
        dur: number;
        status: Project['tasks'][number]['status'];
        prio: Project['priority'];
        pct: number;
        resIdx: number;
      }[];
      resources: { name: string; type: Project['resources'][number]['type']; dept: string }[];
      risks: { name: string; cat: Project['risks'][number]['category']; prob: number; imp: number; mit: string }[];
      lifecycleName: string;
    }
  > = {
    'business-process': {
      defaultName: 'Order-to-Cash Process Transformation',
      category: 'Business Process Implementation',
      desc: 'Standardise cross-regional invoicing, credit approval workflows, SLA tracking, and operational handovers.',
      owner: 'Priya Nair',
      tags: ['operations', 'process-redesign', 'compliance'],
      phaseNames: ['1. Process Discovery', '2. Workflow Redesign', '3. Pilot & Validation', '4. Enterprise Rollout'],
      taskSpecs: [
        { phaseIdx: 0, name: 'As-Is Process Mining & Time Study', desc: 'Collect baseline cycle times across regional desks.', startOff: 0, dur: 6, status: 'completed', prio: 'high', pct: 100, resIdx: 0 },
        { phaseIdx: 0, name: 'Bottleneck & Policy Gap Assessment', desc: 'Document duplicate approvals and handover waits.', startOff: 6, dur: 5, status: 'completed', prio: 'high', pct: 100, resIdx: 0 },
        { phaseIdx: 1, name: 'To-Be Standard Operating Procedures', desc: 'Design streamlined approval thresholds and RACI.', startOff: 11, dur: 8, status: 'in-progress', prio: 'critical', pct: 65, resIdx: 1 },
        { phaseIdx: 1, name: 'Compliance & Audit Control Review', desc: 'Validate SOX and financial segregation rules.', startOff: 13, dur: 6, status: 'in-progress', prio: 'high', pct: 50, resIdx: 2 },
        { phaseIdx: 2, name: 'Regional Pilot Execution (EMEA)', desc: 'Run redesigned workflow on live pilot cohort.', startOff: 19, dur: 9, status: 'todo', prio: 'critical', pct: 0, resIdx: 1 },
        { phaseIdx: 2, name: 'Operator Enablement & Playbooks', desc: 'Deliver role-based training workshops.', startOff: 21, dur: 7, status: 'todo', prio: 'medium', pct: 0, resIdx: 3 },
        { phaseIdx: 3, name: 'Global Cutover & Legacy Decommission', desc: 'Switch all regional units to unified process.', startOff: 28, dur: 6, status: 'todo', prio: 'critical', pct: 0, resIdx: 1 },
        { phaseIdx: 3, name: '30-Day KPI & SLA Stabilisation', desc: 'Measure cycle-time reduction against baseline.', startOff: 34, dur: 6, status: 'todo', prio: 'medium', pct: 0, resIdx: 0 },
      ],
      resources: [
        { name: 'Process Excellence Team', type: 'Team', dept: 'Operations' },
        { name: 'Priya Nair (Transformation Lead)', type: 'Employee', dept: 'PMO' },
        { name: 'Internal Audit & Risk', type: 'Department', dept: 'Governance' },
        { name: 'Change Enablement Partner', type: 'External Service', dept: 'HR & Enablement' },
      ],
      risks: [
        { name: 'Regional Exception Rules Delay SOP Freeze', cat: 'Operational', prob: 4, imp: 4, mit: 'Establish harmonized exception tier during Week 2 workshops.' },
        { name: 'Low Adoption in High-Volume Fulfilment Centres', cat: 'Resource', prob: 3, imp: 4, mit: 'Appoint dedicated floor champions prior to global cutover.' },
      ],
      lifecycleName: 'Business Process Rollout Lifecycle',
    },
    'product-launch': {
      defaultName: 'Enterprise Suite Q3 Market Launch',
      category: 'Product Launch',
      desc: 'Cross-functional go-to-market execution spanning GA readiness, pricing packaging, sales enablement, and launch campaign.',
      owner: 'Liam O’Connor',
      tags: ['gtm', 'launch', 'enterprise'],
      phaseNames: ['1. Positioning & Packaging', '2. Product & Collateral Readiness', '3. Beta & Enablement', '4. Launch Execution'],
      taskSpecs: [
        { phaseIdx: 0, name: 'ICP Research & Competitive Positioning', desc: 'Define value proposition and tier differentiation.', startOff: 0, dur: 5, status: 'completed', prio: 'high', pct: 100, resIdx: 0 },
        { phaseIdx: 0, name: 'Pricing & Packaging Executive Sign-Off', desc: 'Finalise SKU structure and discounting guardrails.', startOff: 5, dur: 5, status: 'completed', prio: 'critical', pct: 100, resIdx: 0 },
        { phaseIdx: 1, name: 'Release Candidate Packaging & Docs', desc: 'Complete onboarding guides and release notes.', startOff: 10, dur: 8, status: 'in-progress', prio: 'high', pct: 70, resIdx: 1 },
        { phaseIdx: 1, name: 'Launch Microsite & Demo Environment', desc: 'Build interactive product walkthrough environment.', startOff: 10, dur: 10, status: 'in-progress', prio: 'high', pct: 45, resIdx: 2 },
        { phaseIdx: 2, name: 'Customer Advisory Beta Programme', desc: 'Collect reference testimonials and telemetry.', startOff: 18, dur: 8, status: 'todo', prio: 'critical', pct: 0, resIdx: 1 },
        { phaseIdx: 2, name: 'Global Sales & Solutions Certification', desc: 'Certify account teams on objection handling and demos.', startOff: 20, dur: 6, status: 'todo', prio: 'medium', pct: 0, resIdx: 3 },
        { phaseIdx: 3, name: 'Press Briefing & Public Launch Event', desc: 'Execute coordinated announcement across channels.', startOff: 26, dur: 4, status: 'todo', prio: 'critical', pct: 0, resIdx: 2 },
        { phaseIdx: 3, name: 'Pipeline Conversion & Win-Loss Review', desc: 'Assess first-14-day funnel velocity.', startOff: 30, dur: 6, status: 'todo', prio: 'medium', pct: 0, resIdx: 0 },
      ],
      resources: [
        { name: 'Product Marketing', type: 'Department', dept: 'Marketing' },
        { name: 'Product Engineering', type: 'Team', dept: 'Product' },
        { name: 'Brand & Digital Studio', type: 'Team', dept: 'Marketing' },
        { name: 'Revenue Enablement', type: 'Department', dept: 'Sales' },
      ],
      risks: [
        { name: 'Beta Customer Feedback Requires Last-Minute UX Tweak', cat: 'Schedule', prob: 3, imp: 4, mit: 'Reserve 4-day engineering buffer prior to public announcement.' },
        { name: 'Demo Environment Traffic Spike on Launch Day', cat: 'Technical', prob: 3, imp: 3, mit: 'Pre-warm CDN edge cache and load-test sandbox.' },
      ],
      lifecycleName: 'Go-To-Market Stage Gate',
    },
    'infra-deployment': {
      defaultName: 'Multi-Region Cloud & Network Cutover',
      category: 'Infrastructure Deployment',
      desc: 'Zero-downtime migration of core workloads to multi-region active-active topology with automated DR failover.',
      owner: 'Devon Brooks',
      tags: ['cloud', 'resilience', 'cutover'],
      phaseNames: ['1. Topology & CAB Design', '2. Provisioning & Hardening', '3. Failover Rehearsal', '4. Production Cutover'],
      taskSpecs: [
        { phaseIdx: 0, name: 'Network CIDR & Multi-Region Topology Spec', desc: 'Design peering, routing policies, and RTO/RPO targets.', startOff: 0, dur: 6, status: 'completed', prio: 'critical', pct: 100, resIdx: 0 },
        { phaseIdx: 0, name: 'Change Advisory Board (CAB) Baseline Review', desc: 'Approve rollback runbooks and maintenance windows.', startOff: 6, dur: 4, status: 'completed', prio: 'high', pct: 100, resIdx: 2 },
        { phaseIdx: 1, name: 'IaC Cluster & Storage Provisioning', desc: 'Provision compute pools and encrypted replication.', startOff: 10, dur: 8, status: 'in-progress', prio: 'critical', pct: 60, resIdx: 0 },
        { phaseIdx: 1, name: 'Zero-Trust IAM & Firewall Hardening', desc: 'Enforce least-privilege policies and TLS rotation.', startOff: 12, dur: 7, status: 'in-progress', prio: 'high', pct: 50, resIdx: 1 },
        { phaseIdx: 2, name: 'Synthetic Load & Chaos Failover Drill', desc: 'Simulate regional outage and validate <60s RTO.', startOff: 19, dur: 6, status: 'todo', prio: 'critical', pct: 0, resIdx: 0 },
        { phaseIdx: 2, name: 'Observability & Pager Escalation Verification', desc: 'Verify alert thresholds and SRE runbooks.', startOff: 20, dur: 5, status: 'todo', prio: 'medium', pct: 0, resIdx: 3 },
        { phaseIdx: 3, name: 'Live DNS Weighted Traffic Cutover', desc: 'Shift 10% -> 50% -> 100% production traffic.', startOff: 25, dur: 3, status: 'todo', prio: 'critical', pct: 0, resIdx: 0 },
        { phaseIdx: 3, name: 'Hypercare Monitoring & Legacy Tear-Down', desc: 'Monitor latency SLAs before retiring old cluster.', startOff: 28, dur: 6, status: 'todo', prio: 'high', pct: 0, resIdx: 3 },
      ],
      resources: [
        { name: 'Cloud Platform SRE', type: 'Team', dept: 'Infrastructure' },
        { name: 'NetSec Engineering', type: 'Team', dept: 'Security' },
        { name: 'Enterprise CAB', type: 'Department', dept: 'Governance' },
        { name: 'Load Testing Cluster', type: 'Equipment', dept: 'Infrastructure' },
      ],
      risks: [
        { name: 'Replication Lag During Peak Cutover Window', cat: 'Technical', prob: 3, imp: 5, mit: 'Execute cutover during lowest weekly traffic window with instant DNS rollback.' },
        { name: 'Firewall Rule Mismatch on Legacy Integrations', cat: 'Operational', prob: 4, imp: 3, mit: 'Mirror shadow traffic in staging for 72h prior to DNS shift.' },
      ],
      lifecycleName: 'Infrastructure Cutover Lifecycle',
    },
    'general-project': {
      defaultName: 'Strategic Cross-Functional Initiative',
      category: 'General Project',
      desc: 'Structured planning baseline with phased work packages, milestone checkpoints, resource allocation, and risk tracking.',
      owner: 'Jordan Taylor',
      tags: ['strategic', 'cross-functional'],
      phaseNames: ['1. Initiation & Alignment', '2. Execution & Delivery', '3. Review & Validation', '4. Closure & Handover'],
      taskSpecs: [
        { phaseIdx: 0, name: 'Project Charter & Stakeholder Alignment', desc: 'Confirm objectives, KPIs, and governance cadence.', startOff: 0, dur: 5, status: 'completed', prio: 'high', pct: 100, resIdx: 0 },
        { phaseIdx: 1, name: 'Workstream A: Core Deliverable Build', desc: 'Produce primary project outputs and documentation.', startOff: 5, dur: 10, status: 'in-progress', prio: 'critical', pct: 55, resIdx: 1 },
        { phaseIdx: 1, name: 'Workstream B: Supporting Operations Setup', desc: 'Prepare operational tooling and stakeholder comms.', startOff: 7, dur: 8, status: 'in-progress', prio: 'medium', pct: 40, resIdx: 2 },
        { phaseIdx: 2, name: 'Quality Review & Stakeholder Walkthrough', desc: 'Validate deliverables against charter acceptance criteria.', startOff: 15, dur: 6, status: 'todo', prio: 'high', pct: 0, resIdx: 0 },
        { phaseIdx: 3, name: 'Final Sign-Off & Operational Handover', desc: 'Transition deliverables to long-term owners.', startOff: 21, dur: 5, status: 'todo', prio: 'critical', pct: 0, resIdx: 1 },
        { phaseIdx: 3, name: 'Retrospective & Lessons Learned Archive', desc: 'Document metrics and archive project baseline.', startOff: 26, dur: 3, status: 'todo', prio: 'low', pct: 0, resIdx: 0 },
      ],
      resources: [
        { name: 'Jordan Taylor (Project Manager)', type: 'Employee', dept: 'PMO' },
        { name: 'Delivery Specialists', type: 'Team', dept: 'Delivery' },
        { name: 'Operations Coordinator', type: 'Employee', dept: 'Operations' },
      ],
      risks: [
        { name: 'Scope Creep During Execution Phase', cat: 'Schedule', prob: 3, imp: 4, mit: 'Enforce formal change control on all post-charter requests.' },
      ],
      lifecycleName: 'Standard Project Delivery Lifecycle',
    },
  };

  const cfg = templateConfigs[templateId] ?? templateConfigs['general-project'];
  const phases = cfg.phaseNames.map((pName, idx) => ({
    id: uuidv4(),
    name: pName,
    description: `${pName} work package`,
    order: idx + 1,
    startDate: isoOffset(baseDate, idx * 9),
    endDate: isoOffset(baseDate, (idx + 1) * 9),
    color: ['#4F0606', '#4776A8', '#D18B28', '#26845B'][idx % 4],
    completionPercentage: idx === 0 ? 100 : idx === 1 ? 50 : 0,
  }));

  const resources = cfg.resources.map((r) => ({
    id: uuidv4(),
    name: r.name,
    type: r.type,
    description: `${r.dept} unit`,
    weeklyCapacityHours: 40,
    availabilityPercent: 100,
    department: r.dept,
  }));

  const tasks = cfg.taskSpecs.map((ts, idx) => ({
    id: uuidv4(),
    phaseId: phases[ts.phaseIdx]?.id,
    wbsCode: `${ts.phaseIdx + 1}.${idx + 1}`,
    name: ts.name,
    description: ts.desc,
    status: ts.status,
    priority: ts.prio,
    startDate: isoOffset(baseDate, ts.startOff),
    dueDate: isoOffset(baseDate, ts.startOff + ts.dur),
    durationDays: ts.dur,
    assignedResourceIds: resources[ts.resIdx] ? [resources[ts.resIdx].id] : [],
    allocationPercent: 70,
    completionPercentage: ts.pct,
  }));

  const dependencies = tasks.slice(0, -1).map((t, idx) => ({
    id: uuidv4(),
    sourceId: t.id,
    targetId: tasks[idx + 1].id,
    type: 'sequential' as const,
    lagDays: 0,
  }));

  const mMid = uuidv4();
  const mEnd = uuidv4();
  const midTask = tasks[Math.floor(tasks.length / 2) - 1] ?? tasks[0];
  const lastTask = tasks[tasks.length - 1];

  const milestones = [
    {
      id: mMid,
      phaseId: phases[1]?.id,
      name: 'Mid-Programme Gate Review',
      description: 'Core design and initial execution validated.',
      targetDate: midTask.dueDate,
      completed: false,
      linkedTaskIds: [midTask.id],
    },
    {
      id: mEnd,
      phaseId: phases[phases.length - 1]?.id,
      name: 'Programme Completion Sign-Off',
      description: 'All deliverables accepted and operational.',
      targetDate: lastTask.dueDate,
      completed: false,
      linkedTaskIds: [lastTask.id],
    },
  ];

  const deliverables = [
    {
      id: uuidv4(),
      phaseId: phases[0]?.id,
      name: 'Approved Baseline Specification',
      description: 'Baseline charter and execution plan',
      dueDate: tasks[0].dueDate,
      status: 'approved' as const,
      linkedTaskIds: [tasks[0].id],
    },
    {
      id: uuidv4(),
      phaseId: phases[phases.length - 1]?.id,
      name: 'Final Handover Package',
      description: 'Operational documentation and verified outcomes',
      dueDate: lastTask.dueDate,
      status: 'draft' as const,
      linkedTaskIds: [lastTask.id],
    },
  ];

  const risks = cfg.risks.map((rk) => ({
    id: uuidv4(),
    name: rk.name,
    description: rk.mit,
    category: rk.cat,
    probability: rk.prob,
    impact: rk.imp,
    status: 'monitoring' as const,
    mitigationStrategy: rk.mit,
    owner: overrides?.owner?.trim() || cfg.owner,
    relatedTaskIds: [midTask.id],
    relatedMilestoneIds: [mEnd],
    createdAt: nowIso,
    history: [{ date: isoOffset(baseDate, 0), score: rk.prob * rk.imp }],
  }));

  const proj: Project = {
    id: uuidv4(),
    name: overrides?.name?.trim() || cfg.defaultName,
    description: overrides?.description?.trim() || cfg.desc,
    category: cfg.category,
    startDate: isoOffset(baseDate, 0),
    targetCompletionDate: isoOffset(baseDate, 40),
    status: 'active',
    priority: overrides?.priority ?? 'high',
    owner: overrides?.owner?.trim() || cfg.owner,
    createdAt: nowIso,
    updatedAt: nowIso,
    tags: cfg.tags,
    phases,
    activities: [],
    tasks,
    milestones,
    resources,
    risks,
    riskScale: { ...DEFAULT_RISK_SCALE_5 },
    dependencies,
    decisions: [
      {
        id: uuidv4(),
        name: 'Execution Governance Approval',
        description: 'Confirm phase gate cadence and escalation path.',
        options: ['Weekly Gate', 'Bi-Weekly Gate'],
        selectedOption: 'Weekly Gate',
        decidedDate: isoOffset(baseDate, 2),
        owner: overrides?.owner?.trim() || cfg.owner,
        status: 'approved',
      },
    ],
    deliverables,
    documents: [],
    lifecycles: [
      buildStandardLifecycle(
        cfg.lifecycleName,
        [
          { name: 'Initiation', desc: 'Define charter and baseline.', dur: 5, entry: ['Sponsor mandate'], exit: ['Charter signed'], checkpoint: true, status: 'completed', pct: 100 },
          { name: 'Design & Setup', desc: 'Configure workflows and resources.', dur: 8, entry: ['Charter signed'], exit: ['Readiness verified'], checkpoint: false, status: 'active', pct: 60 },
          { name: 'Validation', desc: 'Pilot testing and quality checks.', dur: 10, entry: ['Setup complete'], exit: ['Acceptance passed'], checkpoint: true, status: 'upcoming', pct: 0 },
          { name: 'Deployment & Closure', desc: 'Go-live and handover.', dur: 7, entry: ['Validation approved'], exit: ['Project closed'], checkpoint: true, status: 'upcoming', pct: 0 },
        ],
        resources.map((r) => r.id),
        deliverables.map((d) => d.id)
      ),
    ],
    workspace: {
      nodes: [],
      edges: [],
      groups: [],
      annotations: [],
      zoom: 0.95,
      panX: 30,
      panY: 30,
    },
  };

  proj.workspace = syncWorkspaceFromProject(proj);
  return proj;
}

/**
 * Generates realistic sample historical CSV text for Process Intelligence testing & onboarding
 */
export function generateSampleProcessCsv(): string {
  const rows = [
    'ProcessID,CaseID,ActivityName,StartTimestamp,EndTimestamp,Status,Resource,Department,PlannedDurationHours',
    'PROC-REL-01,CASE-1001,Intake Triage,2026-10-01T08:00:00Z,2026-10-01T10:30:00Z,Completed,A. Patel,PMO,2.0',
    'PROC-REL-01,CASE-1001,Architecture Review,2026-10-01T14:00:00Z,2026-10-02T02:00:00Z,Completed,E. Vance,Architecture,8.0',
    'PROC-REL-01,CASE-1001,Implementation,2026-10-02T08:00:00Z,2026-10-03T16:00:00Z,Completed,Core Squad,Engineering,24.0',
    'PROC-REL-01,CASE-1001,Security Scan,2026-10-04T09:00:00Z,2026-10-04T21:00:00Z,Failed,AppSec Bot,Security,6.0',
    'PROC-REL-01,CASE-1001,Implementation,2026-10-05T08:00:00Z,2026-10-05T18:00:00Z,Rework,Core Squad,Engineering,8.0',
    'PROC-REL-01,CASE-1001,Security Scan,2026-10-06T08:00:00Z,2026-10-06T14:00:00Z,Completed,AppSec Bot,Security,6.0',
    'PROC-REL-01,CASE-1001,QA Sign-Off,2026-10-06T16:00:00Z,2026-10-07T02:00:00Z,Completed,M. Chen,Quality,8.0',
    'PROC-REL-01,CASE-1001,Production Deploy,2026-10-07T06:00:00Z,2026-10-07T08:30:00Z,Completed,SRE Team,Infrastructure,3.0',
    'PROC-REL-01,CASE-1002,Intake Triage,2026-10-03T09:00:00Z,2026-10-03T11:00:00Z,Completed,A. Patel,PMO,2.0',
    'PROC-REL-01,CASE-1002,Architecture Review,2026-10-04T09:00:00Z,2026-10-04T23:00:00Z,Completed,E. Vance,Architecture,8.0',
    'PROC-REL-01,CASE-1002,Implementation,2026-10-05T09:00:00Z,2026-10-06T21:00:00Z,Completed,Visual Team,Engineering,24.0',
    'PROC-REL-01,CASE-1002,Security Scan,2026-10-07T10:00:00Z,2026-10-07T18:00:00Z,Completed,AppSec Bot,Security,6.0',
    'PROC-REL-01,CASE-1002,QA Sign-Off,2026-10-08T08:00:00Z,2026-10-08T19:00:00Z,Completed,M. Chen,Quality,8.0',
    'PROC-REL-01,CASE-1002,Production Deploy,2026-10-09T07:00:00Z,2026-10-09T09:00:00Z,Completed,SRE Team,Infrastructure,3.0',
    'PROC-REL-01,CASE-1003,Intake Triage,2026-10-05T08:30:00Z,2026-10-05T11:30:00Z,Completed,L. OConnor,PMO,2.0',
    'PROC-REL-01,CASE-1003,Architecture Review,2026-10-06T12:00:00Z,2026-10-07T06:00:00Z,Completed,E. Vance,Architecture,8.0',
    'PROC-REL-01,CASE-1003,Implementation,2026-10-07T09:00:00Z,2026-10-09T05:00:00Z,Completed,Core Squad,Engineering,24.0',
    'PROC-REL-01,CASE-1003,Security Scan,2026-10-09T14:00:00Z,2026-10-10T04:00:00Z,Completed,AppSec Bot,Security,6.0',
    'PROC-REL-01,CASE-1003,QA Sign-Off,2026-10-10T09:00:00Z,2026-10-10T22:00:00Z,Failed,M. Chen,Quality,8.0',
    'PROC-REL-01,CASE-1003,Implementation,2026-10-11T08:00:00Z,2026-10-11T20:00:00Z,Rework,Core Squad,Engineering,8.0',
    'PROC-REL-01,CASE-1003,QA Sign-Off,2026-10-12T08:00:00Z,2026-10-12T15:00:00Z,Completed,M. Chen,Quality,8.0',
    'PROC-REL-01,CASE-1003,Production Deploy,2026-10-12T18:00:00Z,2026-10-12T20:30:00Z,Completed,SRE Team,Infrastructure,3.0',
    'PROC-REL-01,CASE-1004,Intake Triage,2026-10-08T08:00:00Z,2026-10-08T09:45:00Z,Completed,A. Patel,PMO,2.0',
    'PROC-REL-01,CASE-1004,Architecture Review,2026-10-09T08:00:00Z,2026-10-09T19:00:00Z,Completed,E. Vance,Architecture,8.0',
    'PROC-REL-01,CASE-1004,Implementation,2026-10-10T08:00:00Z,2026-10-11T14:00:00Z,Completed,Visual Team,Engineering,24.0',
    'PROC-REL-01,CASE-1004,Security Scan,2026-10-12T06:00:00Z,2026-10-12T15:00:00Z,Completed,AppSec Bot,Security,6.0',
    'PROC-REL-01,CASE-1004,QA Sign-Off,2026-10-12T17:00:00Z,2026-10-13T02:00:00Z,Completed,M. Chen,Quality,8.0',
    'PROC-REL-01,CASE-1004,Production Deploy,2026-10-13T06:00:00Z,2026-10-13T08:15:00Z,Completed,SRE Team,Infrastructure,3.0',
  ];
  return rows.join('\n');
}

export function createSampleProcessDataset(projectId?: string): ProcessDataset {
  return {
    id: uuidv4(),
    projectId,
    name: 'Release Pipeline Execution Log (Sample)',
    importedAt: new Date().toISOString(),
    records: [],
  };
}
