import { inject, Injectable } from '@angular/core';
import { format } from 'date-fns';
import { calculateCriticalPath } from '../algorithms/graph-cpm.algorithm';
import { calculateResourceUtilisation } from '../algorithms/resource.algorithm';
import { evaluateProjectRisks } from '../algorithms/risk.algorithm';
import { ScenarioSimulationOutput } from '../algorithms/scenario.algorithm';
import { Project } from '../models/project.model';
import { buildCsv } from '../utilities/csv.util';
import { buildProjectReportPdf } from '../utilities/pdf-report.util';
import { buildBrandedSvg, SvgExportOptions } from '../utilities/svg-export.util';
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
    this.triggerDownload(
      new Blob([buildCsv(headers, rows)], { type: 'text/csv;charset=utf-8;' }),
      filename
    );
    this.toast.success('CSV Exported', filename);
  }
  /** Exports a diagram as a branded, self-contained SVG file. */
  exportSvgElement(svgElement: SVGSVGElement, filenameBase: string, options: SvgExportOptions): void {
    try {
      const { markup } = buildBrandedSvg(svgElement, options);
      const filename = `${this.slugify(filenameBase)}.svg`;
      this.triggerDownload(new Blob([markup], { type: 'image/svg+xml;charset=utf-8' }), filename);
      this.toast.success('SVG Diagram Exported', filename);
    } catch (err) {
      console.error('SVG export failed', err);
      this.toast.error('SVG Export Failed', err instanceof Error ? err.message : 'Could not build the SVG file.');
    }
  }

  /** Exports a diagram as a sharp, branded PNG (2x resolution, capped to browser canvas limits). */
  exportSvgAsPng(svgElement: SVGSVGElement, filenameBase: string, options: SvgExportOptions): void {
    let branded;
    try {
      branded = buildBrandedSvg(svgElement, options);
    } catch (err) {
      console.error('PNG export failed while preparing the SVG', err);
      this.toast.error('PNG Export Failed', err instanceof Error ? err.message : 'Could not prepare the diagram.');
      return;
    }

    const maxSide = 8000;
    const scale = Math.min(2, maxSide / Math.max(branded.width, branded.height));
    const url = URL.createObjectURL(new Blob([branded.markup], { type: 'image/svg+xml;charset=utf-8' }));
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(branded.width * scale);
      canvas.height = Math.round(branded.height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        this.toast.error('PNG Export Failed', 'Your browser could not create a drawing surface.');
        return;
      }
      ctx.scale(scale, scale);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, branded.width, branded.height);
      ctx.drawImage(img, 0, 0, branded.width, branded.height);
      URL.revokeObjectURL(url);
      canvas.toBlob((pngBlob) => {
        if (!pngBlob) {
          this.toast.error('PNG Export Failed', 'The image was too large to create.');
          return;
        }
        const filename = `${this.slugify(filenameBase)}.png`;
        this.triggerDownload(pngBlob, filename);
        this.toast.success('PNG Diagram Exported', filename);
      }, 'image/png');
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      this.toast.error('PNG Export Failed', 'Could not turn the diagram into an image.');
    };
    img.src = url;
  }

  exportProjectReportPdf(project: Project): void {
    try {
      const doc = buildProjectReportPdf(project);
      const filename = `${this.slugify(project.name)}-executive-report.pdf`;
      this.triggerDownload(doc.output('blob'), filename);
      this.toast.success('PDF Report Exported', filename);
    } catch (err) {
      console.error('PDF export failed', err);
      this.toast.error('PDF Export Failed', err instanceof Error ? err.message : 'Could not build the report.');
    }
  }
}