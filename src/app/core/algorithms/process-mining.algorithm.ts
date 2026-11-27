import { v4 as uuidv4 } from 'uuid';
import { ProcessEventRecord } from '../models/project.model';

export interface CsvColumnMapping {
  processIdCol: string;
  caseIdCol: string;
  activityNameCol: string;
  startTimestampCol: string;
  endTimestampCol: string;
  statusCol?: string;
  resourceCol?: string;
  departmentCol?: string;
  plannedDurationHoursCol?: string;
}

export interface CsvParsePreview {
  headers: string[];
  rows: Record<string, string>[];
  totalRowCount: number;
  suggestedMapping: CsvColumnMapping;
}

export interface CsvValidationOutput {
  validRecords: ProcessEventRecord[];
  errors: string[];
  warnings: string[];
}

export interface ActivityStatMetrics {
  activityName: string;
  occurrences: number;
  avgDurationHours: number;
  medianDurationHours: number;
  minDurationHours: number;
  maxDurationHours: number;
  p90DurationHours: number;
  avgWaitingBeforeHours: number;
  plannedAvgHours: number | null;
  varianceHours: number | null;
  failedCount: number;
  reworkCount: number;
  failureRatePercent: number;
  bottleneckIndex: number;
}

export interface SequenceTransitionStat {
  fromActivity: string;
  toActivity: string;
  frequency: number;
  avgHandoverWaitHours: number;
}

export interface DepartmentStageStat {
  department: string;
  eventCount: number;
  avgDurationHours: number;
  failureRatePercent: number;
}

export interface ProcessIntelligenceSummary {
  totalEvents: number;
  totalCases: number;
  avgCaseCompletionHours: number;
  minCaseCompletionHours: number;
  maxCaseCompletionHours: number;
  avgWaitingTimeHours: number;
  repeatedActivityEvents: number;
  failedActivityEvents: number;
  activityStats: ActivityStatMetrics[];
  bottleneckRanking: ActivityStatMetrics[];
  sequenceStats: SequenceTransitionStat[];
  departmentStats: DepartmentStageStat[];
}

/**
 * RFC-compliant CSV parser supporting quoted commas & escaped quotes
 */
export function parseCsvContent(csvText: string): CsvParsePreview {
  const normalized = csvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) {
    return {
      headers: [],
      rows: [],
      totalRowCount: 0,
      suggestedMapping: {
        processIdCol: '',
        caseIdCol: '',
        activityNameCol: '',
        startTimestampCol: '',
        endTimestampCol: '',
      },
    };
  }

  const lines: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (inQuotes) {
      if (ch === '"' && normalized[i + 1] === '"') {
        currentCell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        currentRow.push(currentCell.trim());
        currentCell = '';
      } else if (ch === '\n') {
        currentRow.push(currentCell.trim());
        if (currentRow.some((v) => v.length > 0)) {
          lines.push(currentRow);
        }
        currentRow = [];
        currentCell = '';
      } else {
        currentCell += ch;
      }
    }
  }
  currentRow.push(currentCell.trim());
  if (currentRow.some((v) => v.length > 0)) {
    lines.push(currentRow);
  }

  const headers = lines[0] ?? [];
  const dataLines = lines.slice(1);
  const rows: Record<string, string>[] = dataLines.map((cells) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = cells[idx] ?? '';
    });
    return obj;
  });

  const findHeader = (candidates: string[]): string => {
    const lowerMap = new Map(headers.map((h) => [h.toLowerCase().replace(/[\s_-]+/g, ''), h]));
    for (const cand of candidates) {
      const match = lowerMap.get(cand);
      if (match) return match;
    }
    return headers.find((h) => candidates.some((c) => h.toLowerCase().includes(c))) ?? '';
  };

  const suggestedMapping: CsvColumnMapping = {
    processIdCol: findHeader(['processid', 'process', 'workflowid']),
    caseIdCol: findHeader(['caseid', 'case', 'instanceid', 'orderid', 'ticketid']),
    activityNameCol: findHeader(['activityname', 'activity', 'step', 'task', 'event']),
    startTimestampCol: findHeader(['starttimestamp', 'starttime', 'start', 'startedat']),
    endTimestampCol: findHeader(['endtimestamp', 'endtime', 'end', 'completedat', 'finish']),
    statusCol: findHeader(['status', 'outcome', 'result']),
    resourceCol: findHeader(['resource', 'assignee', 'user', 'agent', 'operator']),
    departmentCol: findHeader(['department', 'team', 'stage', 'group']),
    plannedDurationHoursCol: findHeader(['planneddurationhours', 'plannedhours', 'planned', 'sla']),
  };

  return {
    headers,
    rows,
    totalRowCount: rows.length,
    suggestedMapping,
  };
}

export function validateAndMapCsvRows(
  rows: Record<string, string>[],
  mapping: CsvColumnMapping
): CsvValidationOutput {
  const errors: string[] = [];
  const warnings: string[] = [];
  const validRecords: ProcessEventRecord[] = [];

  if (!mapping.caseIdCol || !mapping.activityNameCol || !mapping.startTimestampCol || !mapping.endTimestampCol) {
    errors.push(
      'Case ID, Activity Name, Start Timestamp, and End Timestamp columns must be mapped.'
    );
    return { validRecords, errors, warnings };
  }

  rows.forEach((row, index) => {
    const rowNum = index + 2;
    const caseId = (row[mapping.caseIdCol] ?? '').trim();
    const activityName = (row[mapping.activityNameCol] ?? '').trim();
    const startStr = (row[mapping.startTimestampCol] ?? '').trim();
    const endStr = (row[mapping.endTimestampCol] ?? '').trim();

    if (!caseId || !activityName) {
      warnings.push(`Row ${rowNum}: Missing Case ID or Activity Name — skipped.`);
      return;
    }

    const startMs = Date.parse(startStr);
    const endMs = Date.parse(endStr);
    if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
      warnings.push(`Row ${rowNum}: Unparseable timestamp (${startStr} / ${endStr}) — skipped.`);
      return;
    }
    if (endMs < startMs) {
      warnings.push(`Row ${rowNum}: End timestamp precedes start timestamp for "${activityName}" — skipped.`);
      return;
    }

    const rawStatus = (mapping.statusCol ? row[mapping.statusCol] : '')?.trim().toLowerCase() ?? 'completed';
    let status: ProcessEventRecord['status'] = 'completed';
    if (rawStatus.includes('fail') || rawStatus.includes('error') || rawStatus.includes('reject')) {
      status = 'failed';
    } else if (rawStatus.includes('rework') || rawStatus.includes('retry')) {
      status = 'rework';
    } else if (rawStatus.includes('run') || rawStatus.includes('active')) {
      status = 'running';
    }

    const plannedRaw = mapping.plannedDurationHoursCol
      ? parseFloat(row[mapping.plannedDurationHoursCol] ?? '')
      : NaN;

    validRecords.push({
      id: uuidv4(),
      processId: (mapping.processIdCol ? row[mapping.processIdCol] : '')?.trim() || 'PROC-DEFAULT',
      caseId,
      activityName,
      startTimestamp: new Date(startMs).toISOString(),
      endTimestamp: new Date(endMs).toISOString(),
      status,
      resource: (mapping.resourceCol ? row[mapping.resourceCol] : '')?.trim() || 'Unassigned',
      department: (mapping.departmentCol ? row[mapping.departmentCol] : '')?.trim() || 'Operations',
      plannedDurationHours: Number.isFinite(plannedRaw) && plannedRaw >= 0 ? plannedRaw : undefined,
    });
  });

  if (validRecords.length === 0 && errors.length === 0) {
    errors.push('No valid execution records remained after timestamp and field validation.');
  }

  return { validRecords, errors, warnings };
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

/**
 * Algorithms 12 & 13: Deterministic Statistical Process Mining & Bottleneck Detection
 */
export function analyzeProcessRecords(
  records: ProcessEventRecord[]
): ProcessIntelligenceSummary {
  if (!records || records.length === 0) {
    return {
      totalEvents: 0,
      totalCases: 0,
      avgCaseCompletionHours: 0,
      minCaseCompletionHours: 0,
      maxCaseCompletionHours: 0,
      avgWaitingTimeHours: 0,
      repeatedActivityEvents: 0,
      failedActivityEvents: 0,
      activityStats: [],
      bottleneckRanking: [],
      sequenceStats: [],
      departmentStats: [],
    };
  }

  // Group by caseId and sort chronologically
  const casesMap = new Map<string, ProcessEventRecord[]>();
  for (const rec of records) {
    const list = casesMap.get(rec.caseId) ?? [];
    list.push(rec);
    casesMap.set(rec.caseId, list);
  }

  const caseDurationsHours: number[] = [];
  const allWaitHours: number[] = [];
  let repeatedActivityEvents = 0;
  let failedActivityEvents = 0;

  const activityBuckets = new Map<
    string,
    {
      durations: number[];
      waitsBefore: number[];
      planned: number[];
      failed: number;
      rework: number;
    }
  >();

  const sequenceMap = new Map<string, { count: number; waits: number[] }>();
  const deptMap = new Map<string, { durations: number[]; failed: number }>();

  for (const [, events] of casesMap.entries()) {
    events.sort(
      (a, b) => Date.parse(a.startTimestamp) - Date.parse(b.startTimestamp)
    );

    const firstStart = Date.parse(events[0].startTimestamp);
    const lastEnd = Math.max(...events.map((e) => Date.parse(e.endTimestamp)));
    caseDurationsHours.push(Math.max(0, (lastEnd - firstStart) / 3_600_000));

    const seenInCase = new Set<string>();

    events.forEach((ev, idx) => {
      const startMs = Date.parse(ev.startTimestamp);
      const endMs = Date.parse(ev.endTimestamp);
      const durHours = Math.max(0, (endMs - startMs) / 3_600_000);

      let waitBefore = 0;
      if (idx > 0) {
        const prev = events[idx - 1];
        const prevEnd = Date.parse(prev.endTimestamp);
        waitBefore = Math.max(0, (startMs - prevEnd) / 3_600_000);
        allWaitHours.push(waitBefore);

        const seqKey = `${prev.activityName}|||${ev.activityName}`;
        const seqBucket = sequenceMap.get(seqKey) ?? { count: 0, waits: [] };
        seqBucket.count += 1;
        seqBucket.waits.push(waitBefore);
        sequenceMap.set(seqKey, seqBucket);
      }

      const isRepeated = seenInCase.has(ev.activityName) || ev.status === 'rework';
      if (seenInCase.has(ev.activityName)) {
        repeatedActivityEvents += 1;
      }
      seenInCase.add(ev.activityName);

      if (ev.status === 'failed') {
        failedActivityEvents += 1;
      }

      const bucket = activityBuckets.get(ev.activityName) ?? {
        durations: [],
        waitsBefore: [],
        planned: [],
        failed: 0,
        rework: 0,
      };
      bucket.durations.push(durHours);
      if (idx > 0) bucket.waitsBefore.push(waitBefore);
      if (typeof ev.plannedDurationHours === 'number') {
        bucket.planned.push(ev.plannedDurationHours);
      }
      if (ev.status === 'failed') bucket.failed += 1;
      if (isRepeated) bucket.rework += 1;
      activityBuckets.set(ev.activityName, bucket);

      const deptBucket = deptMap.get(ev.department || 'Operations') ?? {
        durations: [],
        failed: 0,
      };
      deptBucket.durations.push(durHours);
      if (ev.status === 'failed') deptBucket.failed += 1;
      deptMap.set(ev.department || 'Operations', deptBucket);
    });
  }

  // Compute max averages for normalized composite bottleneck index (0..100)
  const rawActivityData = Array.from(activityBuckets.entries()).map(
    ([activityName, b]) => {
      const sorted = [...b.durations].sort((x, y) => x - y);
      const avgDur =
        sorted.reduce((s, v) => s + v, 0) / Math.max(1, sorted.length);
      const avgWait =
        b.waitsBefore.length > 0
          ? b.waitsBefore.reduce((s, v) => s + v, 0) / b.waitsBefore.length
          : 0;
      const plannedAvg =
        b.planned.length > 0
          ? b.planned.reduce((s, v) => s + v, 0) / b.planned.length
          : null;
      return {
        activityName,
        occurrences: sorted.length,
        avgDur,
        medianDur: percentile(sorted, 50),
        minDur: sorted[0] ?? 0,
        maxDur: sorted[sorted.length - 1] ?? 0,
        p90Dur: percentile(sorted, 90),
        avgWait,
        plannedAvg,
        failed: b.failed,
        rework: b.rework,
      };
    }
  );

  const maxAvgDur = Math.max(0.01, ...rawActivityData.map((d) => d.avgDur));
  const maxAvgWait = Math.max(0.01, ...rawActivityData.map((d) => d.avgWait));
  const maxOcc = Math.max(1, ...rawActivityData.map((d) => d.occurrences));

  const activityStats: ActivityStatMetrics[] = rawActivityData.map((d) => {
    const failureRate = (d.failed / d.occurrences) * 100;
    const reworkRate = (d.rework / d.occurrences) * 100;
    // Composite deterministic bottleneck score (0-100):
    // 45% duration intensity + 30% queue waiting intensity + 15% volume weight + 10% rework/failure friction
    const bottleneckIndex = Math.round(
      (d.avgDur / maxAvgDur) * 45 +
        (d.avgWait / maxAvgWait) * 30 +
        (d.occurrences / maxOcc) * 15 +
        Math.min(1, (failureRate + reworkRate) / 50) * 10
    );

    return {
      activityName: d.activityName,
      occurrences: d.occurrences,
      avgDurationHours: Number(d.avgDur.toFixed(2)),
      medianDurationHours: Number(d.medianDur.toFixed(2)),
      minDurationHours: Number(d.minDur.toFixed(2)),
      maxDurationHours: Number(d.maxDur.toFixed(2)),
      p90DurationHours: Number(d.p90Dur.toFixed(2)),
      avgWaitingBeforeHours: Number(d.avgWait.toFixed(2)),
      plannedAvgHours: d.plannedAvg !== null ? Number(d.plannedAvg.toFixed(2)) : null,
      varianceHours:
        d.plannedAvg !== null ? Number((d.avgDur - d.plannedAvg).toFixed(2)) : null,
      failedCount: d.failed,
      reworkCount: d.rework,
      failureRatePercent: Number(failureRate.toFixed(1)),
      bottleneckIndex,
    };
  });

  const bottleneckRanking = [...activityStats].sort(
    (a, b) => b.bottleneckIndex - a.bottleneckIndex
  );

  const sequenceStats: SequenceTransitionStat[] = Array.from(
    sequenceMap.entries()
  )
    .map(([key, val]) => {
      const [fromActivity, toActivity] = key.split('|||');
      const avgWait =
        val.waits.reduce((s, v) => s + v, 0) / Math.max(1, val.waits.length);
      return {
        fromActivity,
        toActivity,
        frequency: val.count,
        avgHandoverWaitHours: Number(avgWait.toFixed(2)),
      };
    })
    .sort((a, b) => b.frequency - a.frequency);

  const departmentStats: DepartmentStageStat[] = Array.from(deptMap.entries())
    .map(([department, val]) => {
      const avg =
        val.durations.reduce((s, v) => s + v, 0) /
        Math.max(1, val.durations.length);
      return {
        department,
        eventCount: val.durations.length,
        avgDurationHours: Number(avg.toFixed(2)),
        failureRatePercent: Number(
          ((val.failed / Math.max(1, val.durations.length)) * 100).toFixed(1)
        ),
      };
    })
    .sort((a, b) => b.avgDurationHours - a.avgDurationHours);

  const sortedCases = [...caseDurationsHours].sort((a, b) => a - b);
  const avgCase =
    sortedCases.reduce((s, v) => s + v, 0) / Math.max(1, sortedCases.length);
  const avgWaitTotal =
    allWaitHours.length > 0
      ? allWaitHours.reduce((s, v) => s + v, 0) / allWaitHours.length
      : 0;

  return {
    totalEvents: records.length,
    totalCases: casesMap.size,
    avgCaseCompletionHours: Number(avgCase.toFixed(2)),
    minCaseCompletionHours: Number((sortedCases[0] ?? 0).toFixed(2)),
    maxCaseCompletionHours: Number(
      (sortedCases[sortedCases.length - 1] ?? 0).toFixed(2)
    ),
    avgWaitingTimeHours: Number(avgWaitTotal.toFixed(2)),
    repeatedActivityEvents,
    failedActivityEvents,
    activityStats,
    bottleneckRanking,
    sequenceStats,
    departmentStats,
  };
}
