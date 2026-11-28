import { TestBed } from '@angular/core/testing';
import { calculateCriticalPath } from '../algorithms/graph-cpm.algorithm';
import { simulateScenario } from '../algorithms/scenario.algorithm';
import { Project, Scenario } from '../models/project.model';
import { createProjectFromTemplate } from '../utilities/project-templates.util';
import { ExportService } from './export.service';
import { ToastService } from './toast.service';

interface CapturedDownload {
  filename: string;
  blob: Blob;
}

describe('ExportService downloads', () => {
  let service: ExportService;
  let toast: ToastService;
  let downloads: CapturedDownload[];
  let blobs: Blob[];
  let project: Project;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ExportService);
    toast = TestBed.inject(ToastService);
    downloads = [];
    blobs = [];

    // Real object URLs are kept (so images can still load); we only remember which blob each one points to.
    const realCreate = URL.createObjectURL.bind(URL);
    const blobByUrl = new Map<string, Blob>();
    spyOn(URL, 'createObjectURL').and.callFake((obj: Blob | MediaSource) => {
      const url = realCreate(obj);
      blobByUrl.set(url, obj as Blob);
      return url;
    });
    spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (this: HTMLAnchorElement) {
      downloads.push({ filename: this.download, blob: blobByUrl.get(this.href) as Blob });
    });

    project = createProjectFromTemplate('software-dev', { name: 'Apollo: Launch & Learn!' });
  });

  async function bytesOf(blob: Blob): Promise<Uint8Array> {
    return new Uint8Array(await blob.arrayBuffer());
  }

  it('names files from the project name using only safe characters', () => {
    service.exportTasksCsv(project);
    expect(downloads[0].filename).toBe('apollo-launch-learn-tasks-schedule.csv');
  });

  it('falls back to a default name when the project name has no usable characters', () => {
    const odd = createProjectFromTemplate('blank', { name: '!!!' });
    service.exportRisksCsv(odd);
    expect(downloads[0].filename).toBe('flowpart-export-risk-register.csv');
  });

  it('exports the task schedule as an Excel-friendly CSV with one row per task', async () => {
    service.exportTasksCsv(project);
    const bytes = await bytesOf(downloads[0].blob);
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const lines = (await downloads[0].blob.text()).trim().split('\r\n');
    expect(lines[0]).toContain('Task Name');
    expect(lines[0]).toContain('Critical Path');
    expect(lines.length).toBe(project.tasks.length + 1);
    const criticalCount = Object.values(calculateCriticalPath(project).schedules).filter((s) => s.isCritical).length;
    expect(lines.filter((l) => l.includes(',YES,')).length).toBeLessThanOrEqual(criticalCount + 1);
  });

  it('exports the risk register with a row for every risk', async () => {
    service.exportRisksCsv(project);
    const lines = (await downloads[0].blob.text()).trim().split('\r\n');
    expect(downloads[0].filename).toContain('risk-register');
    expect(lines.length).toBe(project.risks.length + 1);
  });

  it('exports resource allocation with a row for every team member', async () => {
    service.exportResourcesCsv(project);
    const lines = (await downloads[0].blob.text()).trim().split('\r\n');
    expect(downloads[0].filename).toContain('resource-allocation');
    expect(lines.length).toBe(project.resources.length + 1);
  });

  it('exports scenario comparisons in plain columns', async () => {
    const scenario: Scenario = {
      id: 's1',
      projectId: project.id,
      name: 'Slip design by 5 days',
      description: '',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      assumptions: [
        { id: 'a1', type: 'task-delay', description: 'Slip first task', targetId: project.tasks[0].id, numericValue: 5 },
      ],
    };
    const output = simulateScenario(project, scenario);
    service.exportScenarioComparisonCsv(project, [output]);
    const lines = (await downloads[0].blob.text()).trim().split('\r\n');
    expect(downloads[0].filename).toContain('scenario-comparison');
    expect(lines.length).toBe(2);
    expect(lines[1]).toContain('Slip design by 5 days');
  });

  it('exports a project as readable JSON that can be imported again', async () => {
    service.exportProjectJson(project);
    expect(downloads[0].filename).toMatch(/^apollo-launch-learn-\d{8}\.flowpart\.json$/);
    const parsed = JSON.parse(await downloads[0].blob.text()) as Project;
    expect(parsed.id).toBe(project.id);
    expect(parsed.tasks.length).toBe(project.tasks.length);
  });

  it('exports a full backup with a timestamped name', async () => {
    service.exportFullBackupJson({
      application: 'FlowPart',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      projects: [project],
      scenarios: [],
      processDatasets: [],
    });
    expect(downloads[0].filename).toMatch(/^flowpart-local-backup-\d{8}-\d{4}\.json$/);
    expect(JSON.parse(await downloads[0].blob.text()).application).toBe('FlowPart');
  });

  it('shows a friendly confirmation after each successful download', () => {
    const spy = spyOn(toast, 'success').and.callThrough();
    service.exportTasksCsv(project);
    expect(spy).toHaveBeenCalledWith('CSV Exported', jasmine.stringContaining('.csv'));
  });

  it('downloads the PDF report as a real PDF file with a clear name', async () => {
    service.exportProjectReportPdf(project);
    expect(downloads[0].filename).toBe('apollo-launch-learn-executive-report.pdf');
    const bytes = new Uint8Array(await downloads[0].blob.arrayBuffer());
    expect(String.fromCharCode(...bytes.slice(0, 5))).toBe('%PDF-');
    expect(downloads[0].blob.size).toBeGreaterThan(5000);
  });

  it('shows an error message (instead of failing silently) when the PDF cannot be built', () => {
    const failing = service as unknown as { triggerDownload: (blob: Blob, name: string) => void };
    spyOn(failing, 'triggerDownload').and.throwError('disk full');
    const errorToast = spyOn(toast, 'error').and.stub();
    spyOn(console, 'error').and.stub();
    service.exportProjectReportPdf(project);
    expect(errorToast).toHaveBeenCalledWith('PDF Export Failed', 'disk full');
  });

  describe('diagram exports', () => {
    let host: HTMLDivElement;
    let svg: SVGSVGElement;

    beforeEach(() => {
      host = document.createElement('div');
      host.style.cssText = 'position:absolute;left:0;top:0;width:800px;height:500px';
      host.innerHTML = '<svg width="500" height="260"><rect width="500" height="260" fill="#cde"/></svg>';
      document.body.appendChild(host);
      svg = host.querySelector('svg') as SVGSVGElement;
    });

    afterEach(() => host.remove());

    it('downloads a branded SVG file', async () => {
      service.exportSvgElement(svg, 'My Plan', { title: 'My Plan', subtitle: 'Gantt timeline' });
      expect(downloads[0].filename).toBe('my-plan.svg');
      const text = await downloads[0].blob.text();
      expect(text).toContain('<svg');
      expect(text).toContain('Gantt timeline');
      expect(new DOMParser().parseFromString(text, 'image/svg+xml').querySelector('parsererror')).toBeNull();
    });

    it('downloads a real PNG image with the right file signature', async () => {
      service.exportSvgAsPng(svg, 'My Plan', { title: 'My Plan', subtitle: 'Gantt timeline' });
      const started = Date.now();
      while (downloads.length === 0 && Date.now() - started < 5000) {
        await new Promise((r) => setTimeout(r, 25));
      }
      expect(downloads.length).toBe(1);
      expect(downloads[0].filename).toBe('my-plan.png');
      const bytes = await bytesOf(downloads[0].blob);
      expect([...bytes.slice(1, 4)]).toEqual([0x50, 0x4e, 0x47]); // "PNG"
      expect(bytes.length).toBeGreaterThan(1000);
    });
  });
});
