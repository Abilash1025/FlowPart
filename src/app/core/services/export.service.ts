import { inject, Injectable } from '@angular/core';
import { format } from 'date-fns';
import { jsPDF } from 'jspdf';
import { calculateCriticalPath } from '../algorithms/graph-cpm.algorithm';
import { calculateResourceUtilisation } from '../algorithms/resource.algorithm';
import { evaluateProjectRisks } from '../algorithms/risk.algorithm';
import { ScenarioSimulationOutput } from '../algorithms/scenario.algorithm';
import { Project } from '../models/project.model';
import { PreferencesService } from './preferences.service';
import { FullBackupBundle } from './project-state.service';
import { ToastService } from './toast.service';

@Injectable({ providedIn: 'root' })
export class ExportService {
  private readonly toast = inject(ToastService);
  private readonly prefs = inject(PreferencesService);

  private slugify(text: string): string {
    return (
      text
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'flowpart-export'
    );
  }

  private triggerDownload(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  exportProjectJson(project: Project): void {
    const json = JSON.stringify(project, null, 2);
    const filename = `${this.slugify(project.name)}-${format(new Date(), 'yyyyMMdd')}.flowpart.json`;
    this.triggerDownload(new Blob([json], { type: 'application/json' }), filename);
    this.prefs.recordBackupTimestamp();
    this.toast.success('JSON Exported', filename);
  }

  exportFullBackupJson(bundle: FullBackupBundle): void {
    const json = JSON.stringify(bundle, null, 2);
    const filename = `flowpart-local-backup-${format(new Date(), 'yyyyMMdd-HHmm')}.json`;
    this.triggerDownload(new Blob([json], { type: 'application/json' }), filename);
    this.prefs.recordBackupTimestamp();
    this.toast.success('Local Backup Downloaded', filename);
  }

  exportTasksCsv(project: Project): void {
    const cpm = calculateCriticalPath(project);
    const resMap = new Map(project.resources.map((r) => [r.id, r.name]));
    const phaseMap = new Map(project.phases.map((p) => [p.id, p.name]));

    const headers = [
      'WBS',
      'Task Name',
      'Phase',
      'Status',
      'Priority',
      'Start Date',
      'Due Date',
      'Duration Days',
      'Completion %',
      'Total Float Days',
      'Critical Path',
      'Assigned Resources',
    ];

    const rows = project.tasks.map((t) => {
      const sched = cpm.schedules[t.id];
      const assignees = t.assignedResourceIds
        .map((id) => resMap.get(id) ?? id)
        .join('; ');
      return [
        t.wbsCode ?? '',
        t.name,
        t.phaseId ? phaseMap.get(t.phaseId) ?? '' : '',
        t.status,
        t.priority,
        t.startDate,
        t.dueDate,
        String(t.durationDays),
        String(t.completionPercentage),
        String(sched?.totalFloatDays ?? 0),
        sched?.isCritical ? 'YES' : 'NO',
        assignees,
      ];
    });

    this.downloadCsv(headers, rows, `${this.slugify(project.name)}-tasks-schedule.csv`);
  }

  exportRisksCsv(project: Project): void {
    const riskSummary = evaluateProjectRisks(project);
    const headers = [
      'Risk Name',
      'Category',
      'Probability',
      'Impact',
      'Score',
      'Severity',
      'Status',
      'Owner',
      'Mitigation Strategy',
      'Linked Tasks',
    ];
    const rows = riskSummary.evaluatedRisks.map((e) => [
      e.risk.name,
      e.risk.category,
      String(e.risk.probability),
      String(e.risk.impact),
      String(e.score),
      e.severity.toUpperCase(),
      e.risk.status,
      e.risk.owner,
      e.risk.mitigationStrategy,
      e.linkedTaskNames.join('; '),
    ]);
    this.downloadCsv(headers, rows, `${this.slugify(project.name)}-risk-register.csv`);
  }

  exportResourcesCsv(project: Project): void {
    const resSummary = calculateResourceUtilisation(project);
    const headers = [
      'Resource Name',
      'Type',
      'Department',
      'Weekly Capacity (h)',
      'Availability %',
      'Assigned Tasks',
      'Avg Utilisation %',
      'Peak Utilisation %',
      'Overallocated',
    ];
    const rows = resSummary.evaluations.map((e) => [
      e.resource.name,
      e.resource.type,
      e.resource.department ?? '',
      String(e.resource.weeklyCapacityHours),
      String(e.resource.availabilityPercent),
      String(e.assignedTaskCount),
      String(e.averageUtilisationPercent),
      String(e.peakUtilisationPercent),
      e.overallocated ? 'YES' : 'NO',
    ]);
    this.downloadCsv(headers, rows, `${this.slugify(project.name)}-resource-allocation.csv`);
  }

  exportScenarioComparisonCsv(project: Project, outputs: ScenarioSimulationOutput[]): void {
    const headers = [
      'Scenario Name',
      'Baseline Completion',
      'Simulated Completion',
      'Schedule Variance (Days)',
      'Critical Path Changed',
      'Delayed Tasks Count',
      'Affected Milestones Count',
      'Resource Demand Delta %',
      'Risk Exposure Delta',
    ];
    const rows = outputs.map((o) => [
      o.scenarioName,
      o.baselineCompletionDate,
      o.simulatedCompletionDate,
      String(o.scheduleVarianceDays),
      o.criticalPathChanged ? 'YES' : 'NO',
      String(o.delayedTasks.length),
      String(o.affectedMilestones.length),
      String(o.resourceDemandDeltaPercent),
      String(o.riskExposureDelta),
    ]);
    this.downloadCsv(headers, rows, `${this.slugify(project.name)}-scenario-comparison.csv`);
  }

  private downloadCsv(headers: string[], rows: string[][], filename: string): void {
    const escapeCell = (val: string): string => {
      const s = String(val ?? '');
      if (s.includes(',') || s.includes('"') || s.includes('\n')) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };
    const csv = [
      headers.map(escapeCell).join(','),
      ...rows.map((r) => r.map(escapeCell).join(',')),
    ].join('\r\n');
    this.triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), filename);
    this.toast.success('CSV Exported', filename);
  }

  exportSvgElement(svgElement: SVGSVGElement, filenameBase: string): void {
    const clone = svgElement.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(clone);
    const filename = `${this.slugify(filenameBase)}.svg`;
    this.triggerDownload(
      new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' }),
      filename
    );
    this.toast.success('SVG Diagram Exported', filename);
  }

  exportSvgAsPng(svgElement: SVGSVGElement, filenameBase: string, width = 1600, height = 960): void {
    const clone = svgElement.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(width));
    clone.setAttribute('height', String(height));
    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(clone);
    const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width * 2;
      canvas.height = height * 2;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.scale(2, 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob((pngBlob) => {
          if (pngBlob) {
            const filename = `${this.slugify(filenameBase)}.png`;
            this.triggerDownload(pngBlob, filename);
            this.toast.success('PNG Diagram Exported', filename);
          }
        }, 'image/png');
      }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      this.toast.error('PNG Export Failed', 'Could not rasterise SVG element.');
    };
    img.src = url;
  }

  exportProjectReportPdf(project: Project): void {
    const cpm = calculateCriticalPath(project);
    const resSummary = calculateResourceUtilisation(project);
    const riskSummary = evaluateProjectRisks(project);

    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    let y = 18;

    const ensurePage = (neededMm: number): void => {
      if (y + neededMm > 276) {
        doc.addPage();
        y = 18;
      }
    };

    // Header Banner
    doc.setFillColor(79, 6, 6); // #4F0606
    doc.rect(14, 12, 182, 20, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('FlowPart — Executive Project Intelligence Report', 19, 21);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(`Generated: ${format(new Date(), 'yyyy-MM-dd HH:mm')}  |  Owner: ${project.owner}`, 19, 27.5);

    y = 40;
    doc.setTextColor(41, 36, 36);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text(project.name, 14, y);
    y += 6;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(117, 107, 107);
    const descLines = doc.splitTextToSize(project.description || 'No description.', 180);
    doc.text(descLines, 14, y);
    y += descLines.length * 4.5 + 4;

    // Summary Metrics Grid
    const completedTasks = project.tasks.filter((t) => t.status === 'completed').length;
    const avgPct =
      project.tasks.length > 0
        ? Math.round(
            project.tasks.reduce((s, t) => s + t.completionPercentage, 0) /
              project.tasks.length
          )
        : 0;

    doc.setDrawColor(233, 226, 226);
    doc.setFillColor(248, 247, 247);
    doc.roundedRect(14, y, 182, 22, 2, 2, 'FD');
    doc.setTextColor(41, 36, 36);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text(`Status: ${project.status.toUpperCase()}`, 19, y + 7);
    doc.text(`Start: ${project.startDate}`, 72, y + 7);
    doc.text(`Target End: ${project.targetCompletionDate}`, 125, y + 7);
    doc.setFont('helvetica', 'normal');
    doc.text(`CPM Est. End: ${cpm.estimatedCompletionDate} (${cpm.totalDurationDays}d)`, 19, y + 15);
    doc.text(`Tasks: ${completedTasks}/${project.tasks.length} (${avgPct}%)`, 88, y + 15);
    doc.text(`High Risks: ${riskSummary.highPriorityRisks.length}`, 148, y + 15);
    y += 30;

    // Critical Path & Schedule Section
    ensurePage(24);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(79, 6, 6);
    doc.text('1. Schedule & Critical Path Analysis (CPM)', 14, y);
    y += 6;

    doc.setFontSize(8.5);
    doc.setTextColor(41, 36, 36);
    for (const t of project.tasks) {
      ensurePage(8);
      const s = cpm.schedules[t.id];
      const critTag = s?.isCritical ? '[CRITICAL]' : `[Float: ${s?.totalFloatDays ?? 0}d]`;
      doc.setFont('helvetica', s?.isCritical ? 'bold' : 'normal');
      doc.text(
        `• ${t.wbsCode ? t.wbsCode + ' ' : ''}${t.name.slice(0, 44)}`,
        16,
        y
      );
      doc.text(
        `${t.startDate} -> ${t.dueDate} | ${t.completionPercentage}% | ${critTag}`,
        112,
        y
      );
      y += 5.5;
    }
    y += 4;

    // Milestones Section
    ensurePage(20);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(79, 6, 6);
    doc.text('2. Milestones', 14, y);
    y += 6;
    doc.setFontSize(8.5);
    doc.setTextColor(41, 36, 36);
    for (const m of project.milestones) {
      ensurePage(7);
      doc.setFont('helvetica', 'normal');
      doc.text(
        `• ${m.name} — Target: ${m.targetDate} (${m.completed ? 'Completed' : 'Pending'})`,
        16,
        y
      );
      y += 5.5;
    }
    y += 4;

    // Resource Allocation Section
    ensurePage(22);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(79, 6, 6);
    doc.text('3. Resource Utilisation Summary', 14, y);
    y += 6;
    doc.setFontSize(8.5);
    doc.setTextColor(41, 36, 36);
    for (const ev of resSummary.evaluations) {
      ensurePage(7);
      doc.setFont('helvetica', ev.overallocated ? 'bold' : 'normal');
      doc.text(
        `• ${ev.resource.name} (${ev.resource.type}) — Avg: ${ev.averageUtilisationPercent}%, Peak: ${ev.peakUtilisationPercent}% ${
          ev.overallocated ? '[OVERALLOCATED]' : ''
        }`,
        16,
        y
      );
      y += 5.5;
    }
    y += 4;

    // Risk Register Section
    ensurePage(22);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(79, 6, 6);
    doc.text('4. Risk Register & Mitigations', 14, y);
    y += 6;
    doc.setFontSize(8.5);
    doc.setTextColor(41, 36, 36);
    for (const er of riskSummary.evaluatedRisks) {
      ensurePage(11);
      doc.setFont('helvetica', 'bold');
      doc.text(
        `• [${er.severity.toUpperCase()} - Score ${er.score}] ${er.risk.name} (${er.risk.category})`,
        16,
        y
      );
      y += 4.5;
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(117, 107, 107);
      const mitLines = doc.splitTextToSize(`Mitigation: ${er.risk.mitigationStrategy}`, 174);
      doc.text(mitLines, 20, y);
      doc.setTextColor(41, 36, 36);
      y += mitLines.length * 4.2 + 2;
    }

    const filename = `${this.slugify(project.name)}-executive-report.pdf`;
    doc.save(filename);
    this.toast.success('PDF Report Exported', filename);
  }
}
