import { differenceInCalendarDays, format, isValid, parseISO, startOfDay } from 'date-fns';
import { jsPDF } from 'jspdf';
import autoTable, { CellHookData, RowInput } from 'jspdf-autotable';
import { calculateCriticalPath, CriticalPathResult } from '../algorithms/graph-cpm.algorithm';
import { calculateResourceUtilisation, ResourceAnalyticsSummary } from '../algorithms/resource.algorithm';
import { evaluateProjectRisks, RiskAnalyticsSummary } from '../algorithms/risk.algorithm';
import { Project } from '../models/project.model';

type Rgb = [number, number, number];

const BRAND: Rgb = [79, 6, 6];
const TEXT: Rgb = [41, 36, 36];
const MUTED: Rgb = [117, 107, 107];
const BORDER: Rgb = [233, 226, 226];
const SOFT_BRAND: Rgb = [247, 238, 238];
const GREEN: Rgb = [38, 132, 91];
const AMBER: Rgb = [209, 139, 40];
const RED: Rgb = [199, 71, 71];

const PAGE_WIDTH = 210;
const PAGE_HEIGHT = 297;
const MARGIN = 14;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const BOTTOM_LIMIT = PAGE_HEIGHT - 20;

type DocWithTable = jsPDF & { lastAutoTable?: { finalY: number } };

export type ProjectHealth = 'completed' | 'on-track' | 'at-risk' | 'delayed' | 'needs-review';

export interface ProjectHealthSummary {
  health: ProjectHealth;
  label: string;
  /** Positive = forecast finishes after the target date. */
  varianceDays: number | null;
}

function safeDate(value: string): Date | null {
  const d = parseISO(value);
  return isValid(d) ? d : null;
}

/** Plain-language schedule health used on the first page of the report. */
export function summariseHealth(project: Project, cpm: CriticalPathResult): ProjectHealthSummary {
  if (project.status === 'completed') {
    return { health: 'completed', label: 'Completed', varianceDays: null };
  }
  if (project.tasks.length === 0) {
    return { health: 'needs-review', label: 'Add tasks to see a forecast', varianceDays: null };
  }
  if (cpm.hasCycle) {
    return { health: 'needs-review', label: 'Needs review: tasks depend on each other in a loop', varianceDays: null };
  }
  const forecast = safeDate(cpm.estimatedCompletionDate);
  const target = safeDate(project.targetCompletionDate);
  if (!forecast || !target) {
    return { health: 'needs-review', label: 'Add tasks and dates to see a forecast', varianceDays: null };
  }
  const variance = differenceInCalendarDays(forecast, target);
  if (variance <= 0) return { health: 'on-track', label: 'On track', varianceDays: variance };
  if (variance <= 7) return { health: 'at-risk', label: 'At risk', varianceDays: variance };
  return { health: 'delayed', label: 'Delayed', varianceDays: variance };
}

function healthColor(health: ProjectHealth): Rgb {
  switch (health) {
    case 'completed':
    case 'on-track':
      return GREEN;
    case 'at-risk':
      return AMBER;
    case 'delayed':
      return RED;
    case 'needs-review':
      return MUTED;
    default: {
      const exhaustive: never = health;
      return exhaustive;
    }
  }
}

function varianceText(variance: number | null): string {
  if (variance === null) return '';
  if (variance === 0) return 'Finishes on the target date';
  return variance < 0
    ? `${-variance} day${variance === -1 ? '' : 's'} before target`
    : `${variance} day${variance === 1 ? '' : 's'} after target`;
}

/** Short, plain-English findings for people who will not read the tables. */
export function buildKeyTakeaways(
  project: Project,
  cpm: CriticalPathResult,
  resources: ResourceAnalyticsSummary,
  risks: RiskAnalyticsSummary,
  today: Date
): string[] {
  const lines: string[] = [];
  const taskCount = project.tasks.length;
  if (taskCount === 0) {
    return ['No tasks have been added yet. Add tasks in the Projects page to unlock a forecast.'];
  }

  const critical = cpm.criticalNodeIds.filter((id) => project.tasks.some((t) => t.id === id)).length;
  if (critical > 0) {
    lines.push(
      `${critical} of ${taskCount} tasks are on the critical path. A delay in any of them moves the finish date.`
    );
  }

  const day = startOfDay(today);
  const overdue = project.tasks.filter((t) => {
    if (t.status === 'completed') return false;
    const due = safeDate(t.dueDate);
    return due !== null && due < day;
  });
  lines.push(
    overdue.length === 0
      ? 'No tasks are overdue.'
      : `${overdue.length} task${overdue.length === 1 ? ' is' : 's are'} overdue and still open.`
  );

  const over = resources.evaluations.filter((e) => e.overallocated);
  if (over.length > 0) {
    lines.push(
      `${over.length} team member${over.length === 1 ? ' is' : 's are'} over capacity: ${over
        .slice(0, 3)
        .map((e) => e.resource.name)
        .join(', ')}${over.length > 3 ? ', ...' : ''}.`
    );
  }

  if (risks.highPriorityRisks.length > 0) {
    const top = [...risks.evaluatedRisks].sort((a, b) => b.score - a.score)[0];
    lines.push(
      `${risks.highPriorityRisks.length} high-priority risk${risks.highPriorityRisks.length === 1 ? '' : 's'}. Biggest: "${top.risk.name}".`
    );
  }

  const nextMilestone = project.milestones
    .filter((m) => !m.completed)
    .sort((a, b) => a.targetDate.localeCompare(b.targetDate))[0];
  if (nextMilestone) {
    const d = safeDate(nextMilestone.targetDate);
    const days = d ? differenceInCalendarDays(d, day) : null;
    lines.push(
      `Next milestone: ${nextMilestone.name} (${nextMilestone.targetDate}${
        days === null ? '' : days < 0 ? `, ${-days} days late` : days === 0 ? ', today' : `, in ${days} days`
      }).`
    );
  }
  return lines;
}

function drawBrandMark(doc: jsPDF, x: number, y: number, size: number): void {
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(x, y, size, size, size * 0.27, size * 0.27, 'F');
  doc.setFillColor(...BRAND);
  const u = size / 10;
  doc.roundedRect(x + 1.6 * u, y + 1.6 * u, 3 * u, 3 * u, 0.7 * u, 0.7 * u, 'F');
  doc.setFillColor(150, 70, 70);
  doc.roundedRect(x + 5.4 * u, y + 1.6 * u, 3 * u, 3 * u, 0.7 * u, 0.7 * u, 'F');
  doc.setFillColor(...BRAND);
  doc.roundedRect(x + 3.5 * u, y + 5.4 * u, 3 * u, 3 * u, 0.7 * u, 0.7 * u, 'F');
}

function sectionTitle(doc: jsPDF, text: string, y: number): number {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(...BRAND);
  doc.text(text, MARGIN, y);
  doc.setFillColor(...BRAND);
  doc.roundedRect(MARGIN, y + 2, 14, 1.1, 0.5, 0.5, 'F');
  return y + 9;
}

function ensureSpace(doc: jsPDF, y: number, needed: number): number {
  if (y + needed > BOTTOM_LIMIT) {
    doc.addPage();
    return 20;
  }
  return y;
}

function drawKpiCard(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  card: { label: string; value: string; sub: string; accent: Rgb }
): void {
  doc.setDrawColor(...BORDER);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(x, y, w, 27, 2.5, 2.5, 'FD');
  doc.setFillColor(...card.accent);
  doc.roundedRect(x, y, w, 2, 1, 1, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...MUTED);
  doc.text(card.label.toUpperCase(), x + 4, y + 8);
  doc.setFontSize(15);
  doc.setTextColor(...TEXT);
  doc.text(card.value, x + 4, y + 16.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...MUTED);
  doc.text(doc.splitTextToSize(card.sub, w - 7).slice(0, 2), x + 4, y + 21.5);
}

function drawRoadmap(doc: jsPDF, project: Project, cpm: CriticalPathResult, startY: number, today: Date): number {
  const phases = [...project.phases].sort((a, b) => a.order - b.order);
  if (phases.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    doc.text('No phases have been defined yet.', MARGIN, startY);
    return startY + 8;
  }

  const starts = phases.map((p) => safeDate(p.startDate)).filter((d): d is Date => d !== null);
  const ends = phases.map((p) => safeDate(p.endDate)).filter((d): d is Date => d !== null);
  const forecast = safeDate(cpm.estimatedCompletionDate);
  if (starts.length === 0 || ends.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    doc.text('Phases have no valid dates yet.', MARGIN, startY);
    return startY + 8;
  }

  const minDate = new Date(Math.min(...starts.map((d) => d.getTime())));
  const maxCandidates = [...ends.map((d) => d.getTime())];
  if (forecast) maxCandidates.push(forecast.getTime());
  const maxDate = new Date(Math.max(...maxCandidates));
  const totalDays = Math.max(1, differenceInCalendarDays(maxDate, minDate));

  const labelWidth = 46;
  const trackX = MARGIN + labelWidth;
  const trackWidth = CONTENT_WIDTH - labelWidth;
  const rowHeight = 9;
  const toX = (d: Date): number =>
    trackX + (Math.min(Math.max(differenceInCalendarDays(d, minDate), 0), totalDays) / totalDays) * trackWidth;

  // Month scale
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(...MUTED);
  const cursor = new Date(minDate.getFullYear(), minDate.getMonth(), 1);
  const step = Math.max(1, Math.ceil(totalDays / 30 / 8));
  while (cursor <= maxDate) {
    if (cursor >= minDate) {
      const x = toX(cursor);
      doc.setDrawColor(...BORDER);
      doc.line(x, startY - 1, x, startY + phases.length * rowHeight);
      doc.text(format(cursor, 'MMM yy'), x + 1, startY + 1);
    }
    cursor.setMonth(cursor.getMonth() + step);
  }

  let y = startY + 4;
  for (const p of phases) {
    const s = safeDate(p.startDate);
    const e = safeDate(p.endDate);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...TEXT);
    doc.text(p.name.length > 26 ? `${p.name.slice(0, 25)}...` : p.name, MARGIN, y + 4.6);
    if (s && e) {
      const x1 = toX(s);
      const w = Math.max(2, toX(e) - x1);
      doc.setFillColor(241, 230, 230);
      doc.roundedRect(x1, y, w, 6, 3, 3, 'F');
      const pct = Math.min(100, Math.max(0, p.completionPercentage));
      if (pct > 0) {
        const hex = /^#([0-9a-f]{6})$/i.exec(p.color || '');
        const rgb: Rgb = hex
          ? [parseInt(hex[1].slice(0, 2), 16), parseInt(hex[1].slice(2, 4), 16), parseInt(hex[1].slice(4, 6), 16)]
          : BRAND;
        doc.setFillColor(...rgb);
        doc.roundedRect(x1, y, Math.max(3, (w * pct) / 100), 6, 3, 3, 'F');
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(...MUTED);
      doc.text(`${pct}%`, Math.min(x1 + w + 1.5, PAGE_WIDTH - MARGIN - 6), y + 4.4);
    }
    y += rowHeight;
  }

  // Today marker
  if (today >= minDate && today <= maxDate) {
    const x = toX(today);
    doc.setDrawColor(...RED);
    doc.setLineWidth(0.4);
    doc.line(x, startY + 2, x, y);
    doc.setLineWidth(0.2);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...RED);
    doc.text('Today', x + 1, y + 3);
  }
  return y + 8;
}

function tableOrNote(
  doc: DocWithTable,
  y: number,
  head: string[],
  body: RowInput[],
  emptyNote: string,
  columnStyles: Record<number, Record<string, unknown>>,
  onCell?: (data: CellHookData) => void
): number {
  if (body.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(...MUTED);
    doc.text(emptyNote, MARGIN, y);
    return y + 9;
  }
  autoTable(doc, {
    startY: y,
    head: [head],
    body,
    margin: { left: MARGIN, right: MARGIN, bottom: 22 },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.8,
      cellPadding: 2.2,
      textColor: TEXT,
      lineColor: BORDER,
      lineWidth: 0.1,
      overflow: 'linebreak',
      valign: 'middle',
    },
    headStyles: { fillColor: BRAND, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.5 },
    alternateRowStyles: { fillColor: [252, 249, 249] },
    columnStyles: columnStyles as never,
    didParseCell: onCell,
  });
  return (doc.lastAutoTable?.finalY ?? y) + 9;
}

/**
 * Builds the executive PDF report for a project. The document is returned (not saved)
 * so callers can download it and tests can inspect it.
 */
export function buildProjectReportPdf(project: Project, now: Date = new Date()): jsPDF {
  const cpm = calculateCriticalPath(project);
  const resources = calculateResourceUtilisation(project);
  const risks = evaluateProjectRisks(project);
  const health = summariseHealth(project, cpm);
  const doc: DocWithTable = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  doc.setProperties({
    title: `${project.name} - Executive Project Report`,
    subject: 'Project status, schedule, resources and risks',
    author: 'FlowPart',
    creator: 'FlowPart',
  });

  // ---- Cover band ----
  doc.setFillColor(...BRAND);
  doc.rect(0, 0, PAGE_WIDTH, 50, 'F');
  drawBrandMark(doc, MARGIN, 11, 12);
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('FLOWPART  |  EXECUTIVE PROJECT REPORT', MARGIN + 17, 18.5);
  doc.setFontSize(20);
  const titleLines = doc.splitTextToSize(project.name, 140).slice(0, 2);
  doc.text(titleLines, MARGIN, 34);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(235, 215, 215);
  doc.text(format(now, 'd MMMM yyyy'), PAGE_WIDTH - MARGIN, 18.5, { align: 'right' });
  doc.text(`Owner: ${project.owner || 'Not set'}`, PAGE_WIDTH - MARGIN, 24, { align: 'right' });
  doc.text(
    `${project.startDate}  to  ${project.targetCompletionDate}`,
    MARGIN,
    titleLines.length > 1 ? 46 : 43
  );

  // ---- Health pill + description ----
  let y = 60;
  const hColor = healthColor(health.health);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  const pillWidth = doc.getTextWidth(health.label) + 10;
  doc.setFillColor(...hColor);
  doc.roundedRect(MARGIN, y - 5, pillWidth, 8, 4, 4, 'F');
  doc.setTextColor(255, 255, 255);
  doc.text(health.label, MARGIN + 5, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  const vt = varianceText(health.varianceDays);
  if (vt) doc.text(vt, MARGIN + pillWidth + 4, y);
  y += 8;

  const desc = doc.splitTextToSize(project.description || 'No description provided.', CONTENT_WIDTH).slice(0, 4);
  doc.setFontSize(9.5);
  doc.setTextColor(...TEXT);
  doc.text(desc, MARGIN, y);
  y += desc.length * 4.6 + 5;

  // ---- KPI cards ----
  const completedTasks = project.tasks.filter((t) => t.status === 'completed').length;
  const avgPct =
    project.tasks.length > 0
      ? Math.round(project.tasks.reduce((s, t) => s + t.completionPercentage, 0) / project.tasks.length)
      : 0;
  const gap = 3;
  const cardWidth = (CONTENT_WIDTH - gap * 3) / 4;
  const cards = [
    { label: 'Overall progress', value: `${avgPct}%`, sub: `Average across ${project.tasks.length} tasks`, accent: BRAND },
    { label: 'Tasks done', value: `${completedTasks} / ${project.tasks.length}`, sub: 'Completed vs planned', accent: GREEN },
    {
      label: 'Forecast finish',
      value: cpm.estimatedCompletionDate || 'n/a',
      sub: vt || `Target ${project.targetCompletionDate}`,
      accent: hColor,
    },
    {
      label: 'High risks',
      value: String(risks.highPriorityRisks.length),
      sub: `${risks.evaluatedRisks.length} risks tracked`,
      accent: risks.highPriorityRisks.length > 0 ? RED : GREEN,
    },
  ];
  cards.forEach((c, i) => drawKpiCard(doc, MARGIN + i * (cardWidth + gap), y, cardWidth, c));
  y += 33;

  // Progress bar
  doc.setFillColor(...SOFT_BRAND);
  doc.roundedRect(MARGIN, y, CONTENT_WIDTH, 3.4, 1.7, 1.7, 'F');
  if (avgPct > 0) {
    doc.setFillColor(...BRAND);
    doc.roundedRect(MARGIN, y, Math.max(3.4, (CONTENT_WIDTH * avgPct) / 100), 3.4, 1.7, 1.7, 'F');
  }
  y += 11;

  // ---- Key takeaways ----
  const takeaways = buildKeyTakeaways(project, cpm, resources, risks, now);
  const wrapped = takeaways.map((t) => doc.splitTextToSize(t, CONTENT_WIDTH - 14) as string[]);
  const boxHeight = 12 + wrapped.reduce((s, l) => s + l.length * 4.4 + 1.6, 0);
  y = ensureSpace(doc, y, boxHeight + 4);
  doc.setFillColor(...SOFT_BRAND);
  doc.roundedRect(MARGIN, y, CONTENT_WIDTH, boxHeight, 2.5, 2.5, 'F');
  doc.setFillColor(...BRAND);
  doc.roundedRect(MARGIN, y, 2, boxHeight, 1, 1, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...BRAND);
  doc.text('What you need to know', MARGIN + 7, y + 7);
  let ty = y + 13;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...TEXT);
  wrapped.forEach((lines) => {
    doc.text('-', MARGIN + 7, ty);
    doc.text(lines, MARGIN + 11, ty);
    ty += lines.length * 4.4 + 1.6;
  });
  y += boxHeight + 10;

  // ---- 1. Roadmap ----
  y = ensureSpace(doc, y, 20 + Math.max(1, project.phases.length) * 9);
  y = sectionTitle(doc, '1. Roadmap by phase', y);
  y = drawRoadmap(doc, project, cpm, y + 2, now);

  // ---- 2. Schedule ----
  y = ensureSpace(doc, y, 30);
  y = sectionTitle(doc, '2. Schedule and critical path', y);
  const phaseName = new Map(project.phases.map((p) => [p.id, p.name]));
  y = tableOrNote(
    doc,
    y,
    ['WBS', 'Task', 'Phase', 'Start', 'Due', 'Done', 'Status', 'Critical'],
    project.tasks.map((t) => {
      const s = cpm.schedules[t.id];
      return [
        t.wbsCode ?? '',
        t.name,
        t.phaseId ? phaseName.get(t.phaseId) ?? '' : '',
        t.startDate,
        t.dueDate,
        `${t.completionPercentage}%`,
        t.status.replace(/-/g, ' '),
        s?.isCritical ? 'Yes' : `${s?.totalFloatDays ?? 0}d spare`,
      ];
    }),
    'No tasks yet.',
    { 0: { cellWidth: 12 }, 1: { cellWidth: 50 }, 3: { cellWidth: 19 }, 4: { cellWidth: 19 }, 5: { cellWidth: 12 }, 7: { cellWidth: 20 } },
    (data) => {
      if (data.section === 'body' && data.column.index === 7 && String(data.cell.raw) === 'Yes') {
        data.cell.styles.textColor = BRAND;
        data.cell.styles.fontStyle = 'bold';
      }
    }
  );

  // ---- 3. Milestones ----
  y = ensureSpace(doc, y, 30);
  y = sectionTitle(doc, '3. Milestones', y);
  y = tableOrNote(
    doc,
    y,
    ['Milestone', 'Target date', 'Status'],
    [...project.milestones]
      .sort((a, b) => a.targetDate.localeCompare(b.targetDate))
      .map((m) => [m.name, m.targetDate, m.completed ? 'Completed' : 'Pending']),
    'No milestones yet.',
    { 1: { cellWidth: 32 }, 2: { cellWidth: 30 } },
    (data) => {
      if (data.section === 'body' && data.column.index === 2) {
        data.cell.styles.textColor = String(data.cell.raw) === 'Completed' ? GREEN : MUTED;
        data.cell.styles.fontStyle = 'bold';
      }
    }
  );

  // ---- 4. Team and resources ----
  y = ensureSpace(doc, y, 30);
  y = sectionTitle(doc, '4. Team capacity', y);
  y = tableOrNote(
    doc,
    y,
    ['Name', 'Type', 'Tasks', 'Average load', 'Peak load', 'Note'],
    resources.evaluations.map((e) => [
      e.resource.name,
      e.resource.type,
      String(e.assignedTaskCount),
      `${e.averageUtilisationPercent}%`,
      `${e.peakUtilisationPercent}%`,
      e.overallocated ? 'Over capacity' : e.unavailableWithTasks ? 'Unavailable with tasks' : 'OK',
    ]),
    'No resources yet.',
    { 2: { cellWidth: 16 }, 3: { cellWidth: 26 }, 4: { cellWidth: 24 }, 5: { cellWidth: 38 } },
    (data) => {
      if (data.section === 'body' && data.column.index === 5) {
        const v = String(data.cell.raw);
        data.cell.styles.textColor = v === 'OK' ? GREEN : RED;
        data.cell.styles.fontStyle = 'bold';
      }
    }
  );

  // ---- 5. Risks ----
  y = ensureSpace(doc, y, 30);
  y = sectionTitle(doc, '5. Risks and mitigations', y);
  tableOrNote(
    doc,
    y,
    ['Risk', 'Category', 'Score', 'Level', 'Owner', 'What we will do'],
    [...risks.evaluatedRisks]
      .sort((a, b) => b.score - a.score)
      .map((e) => [
        e.risk.name,
        e.risk.category,
        String(e.score),
        e.severity,
        e.risk.owner,
        e.risk.mitigationStrategy,
      ]),
    'No risks recorded.',
    { 2: { cellWidth: 14 }, 3: { cellWidth: 18 }, 4: { cellWidth: 24 }, 5: { cellWidth: 48 } },
    (data) => {
      if (data.section === 'body' && data.column.index === 3) {
        const level = String(data.cell.raw).toLowerCase();
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.textColor =
          level === 'critical' || level === 'high' ? RED : level === 'medium' ? AMBER : GREEN;
      }
    }
  );

  // ---- Footer on every page ----
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i += 1) {
    doc.setPage(i);
    doc.setDrawColor(...BORDER);
    doc.line(MARGIN, PAGE_HEIGHT - 14, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 14);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(`FlowPart  |  ${project.name.slice(0, 60)}`, MARGIN, PAGE_HEIGHT - 9);
    doc.text(`Page ${i} of ${pages}`, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 9, { align: 'right' });
    doc.text(format(now, 'd MMM yyyy'), PAGE_WIDTH / 2, PAGE_HEIGHT - 9, { align: 'center' });
  }

  return doc;
}
