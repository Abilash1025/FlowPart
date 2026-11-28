import { buildBrandedSvg } from './svg-export.util';

const FIXED_NOW = new Date(2026, 0, 5, 9, 30);

describe('Branded SVG export', () => {
  let host: HTMLDivElement;
  let styleEl: HTMLStyleElement;

  function mountSvg(markup: string): SVGSVGElement {
    host.innerHTML = markup;
    return host.querySelector('svg') as SVGSVGElement;
  }

  beforeEach(() => {
    host = document.createElement('div');
    host.style.cssText = 'position:absolute;left:0;top:0;width:1000px;height:700px';
    document.body.appendChild(host);
    styleEl = document.createElement('style');
    styleEl.textContent = '.fp-test-red { fill: rgb(200, 10, 20); stroke-width: 3px; }';
    document.head.appendChild(styleEl);
  });

  afterEach(() => {
    host.remove();
    styleEl.remove();
  });

  it('frames a fixed-size diagram with a header and footer and a minimum page width', () => {
    const svg = mountSvg('<svg width="400" height="200"><rect width="400" height="200" fill="#ccc"/></svg>');
    const out = buildBrandedSvg(svg, { title: 'Apollo', subtitle: 'Gantt timeline', now: FIXED_NOW });
    // 84 header + 200 diagram + 18 gap + 44 footer
    expect(out.height).toBe(346);
    expect(out.width).toBe(920);
    expect(out.markup).toContain('Apollo');
    expect(out.markup).toContain('Gantt timeline');
    expect(out.markup).toContain('FlowPart');
  });

  it('prints the generated date and a footer line', () => {
    const svg = mountSvg('<svg width="100" height="100"></svg>');
    const out = buildBrandedSvg(svg, { title: 'T', subtitle: 'S', now: FIXED_NOW });
    expect(out.markup).toContain('5 Jan 2026, 09:30');
    expect(out.markup).toContain('Created with FlowPart');
  });

  it('uses the viewBox when the drawing has no explicit size', () => {
    const svg = mountSvg('<svg viewBox="0 0 1200 600"><rect width="1200" height="600" fill="#eee"/></svg>');
    const out = buildBrandedSvg(svg, { title: 'Wide', subtitle: 'View' });
    expect(out.width).toBe(1200 + 72);
    expect(out.markup).toContain('viewBox="0 0 1200 600"');
  });

  it('escapes special characters in titles so the file stays valid XML', () => {
    const svg = mountSvg('<svg width="300" height="100"></svg>');
    const out = buildBrandedSvg(svg, { title: 'R&D <Plan> "Q1"', subtitle: "It's <ok>" });
    expect(out.markup).toContain('R&amp;D &lt;Plan&gt; &quot;Q1&quot;');
    const doc = new DOMParser().parseFromString(out.markup, 'image/svg+xml');
    expect(doc.querySelector('parsererror')).toBeNull();
  });

  it('shortens very long titles instead of overflowing the header', () => {
    const svg = mountSvg('<svg width="300" height="100"></svg>');
    const out = buildBrandedSvg(svg, { title: 'X'.repeat(200), subtitle: 'S' });
    expect(out.markup).not.toContain('X'.repeat(100));
    expect(out.markup).toContain('…');
  });

  it('copies CSS-class styles onto elements so the file does not depend on the app stylesheet', () => {
    const svg = mountSvg('<svg width="300" height="100"><rect class="fp-test-red" width="50" height="50"/></svg>');
    const out = buildBrandedSvg(svg, { title: 'T', subtitle: 'S' });
    expect(out.markup).toContain('fill: rgb(200, 10, 20)');
    expect(out.markup).toContain('stroke-width: 3px');
  });

  it('keeps references to patterns and gradients instead of breaking them', () => {
    const svg = mountSvg(
      '<svg width="300" height="100"><defs><pattern id="p" width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1"/></pattern></defs><rect width="300" height="100" fill="url(#p)"/></svg>'
    );
    const out = buildBrandedSvg(svg, { title: 'T', subtitle: 'S' });
    expect(out.markup).toContain('fill="url(#p)"');
  });

  it('exports a pan/zoom diagram at 100% covering all content, without the on-screen grid', () => {
    const svg = mountSvg(`
      <svg style="width:900px;height:600px" width="100%" height="100%">
        <rect class="fp-svg-bg" width="100%" height="100%" fill="#eee"/>
        <g transform="translate(300,200) scale(2)">
          <rect x="100" y="50" width="200" height="100" fill="#4F0606"/>
        </g>
      </svg>`);
    const out = buildBrandedSvg(svg, { title: 'Workspace', subtitle: 'Diagram', fitToContent: true });
    // content box 200x100 plus 40px padding on each side
    expect(out.markup).toContain('viewBox="60 10 280 180"');
    expect(out.markup).toContain('translate(0,0) scale(1)');
    expect(out.markup).not.toContain('translate(300,200)');
    expect(out.markup).not.toContain('fp-svg-bg');
  });

  it('falls back to the visible size when a pan/zoom diagram is empty', () => {
    const svg = mountSvg('<svg style="width:640px;height:360px" width="100%" height="100%"><g transform="translate(5,5)"></g></svg>');
    const out = buildBrandedSvg(svg, { title: 'Empty', subtitle: 'Diagram', fitToContent: true });
    expect(out.height).toBeGreaterThan(84 + 44);
    expect(new DOMParser().parseFromString(out.markup, 'image/svg+xml').querySelector('parsererror')).toBeNull();
  });

  it('does not change the live diagram on screen', () => {
    const svg = mountSvg('<svg width="300" height="100"><rect class="fp-test-red" width="50" height="50"/></svg>');
    const before = svg.outerHTML;
    buildBrandedSvg(svg, { title: 'T', subtitle: 'S' });
    expect(svg.outerHTML).toBe(before);
  });

  it('renders to a real image with the brand-red bar at the top (what the PNG export draws)', async () => {
    const svg = mountSvg('<svg width="400" height="200"><rect width="400" height="200" fill="#26845B"/></svg>');
    const out = buildBrandedSvg(svg, { title: 'Render check', subtitle: 'PNG', now: FIXED_NOW });
    const url = URL.createObjectURL(new Blob([out.markup], { type: 'image/svg+xml;charset=utf-8' }));
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Branded SVG could not be rendered as an image'));
        img.src = url;
      });
      const canvas = document.createElement('canvas');
      canvas.width = out.width;
      canvas.height = out.height;
      const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, out.width, out.height);
      ctx.drawImage(img, 0, 0, out.width, out.height);

      const bar = ctx.getImageData(10, 2, 1, 1).data;
      expect(bar[0]).toBeCloseTo(79, -1);
      expect(bar[1]).toBeLessThan(20);
      expect(bar[2]).toBeLessThan(20);

      // The diagram itself (green) is drawn below the header, centred in the page.
      const diagram = ctx.getImageData(Math.round(out.width / 2), 84 + 100, 1, 1).data;
      expect(diagram[1]).toBeGreaterThan(100);
      expect(diagram[0]).toBeLessThan(80);
    } finally {
      URL.revokeObjectURL(url);
    }
  });
});
