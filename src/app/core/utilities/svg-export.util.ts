import { format } from 'date-fns';

const SVG_NS = 'http://www.w3.org/2000/svg';
const BRAND = '#4F0606';
const TEXT_PRIMARY = '#292424';
const TEXT_SECONDARY = '#756B6B';
const BORDER = '#E9E2E2';
const EXPORT_FONT = "'Segoe UI', 'Helvetica Neue', Arial, sans-serif";

const HEADER_HEIGHT = 84;
const FOOTER_HEIGHT = 44;
const SIDE_PADDING = 36;
const MIN_FRAME_WIDTH = 920;
const CONTENT_PADDING = 40;

/** CSS properties copied from the live element so the exported file does not depend on app stylesheets. */
const INLINED_PROPERTIES = [
  'fill',
  'fill-opacity',
  'stroke',
  'stroke-width',
  'stroke-opacity',
  'stroke-dasharray',
  'stroke-linecap',
  'stroke-linejoin',
  'opacity',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'text-anchor',
  'dominant-baseline',
  'letter-spacing',
  'visibility',
] as const;

export interface SvgExportOptions {
  /** Main heading, normally the project name. */
  title: string;
  /** Secondary line, normally the view name (for example "Gantt Timeline"). */
  subtitle: string;
  /**
   * Set when the diagram is drawn inside a pan/zoom group.
   * The whole drawing is exported at 100% instead of the current on-screen view.
   */
  fitToContent?: boolean;
  /** Clock override, used by tests for deterministic output. */
  now?: Date;
}

export interface BrandedSvg {
  markup: string;
  width: number;
  height: number;
}

interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseLength(value: string | null): number | null {
  if (!value || value.endsWith('%')) return null;
  const n = parseFloat(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Copies computed presentation styles from a live SVG tree onto its clone. */
function inlineComputedStyles(source: Element, clone: Element): void {
  const sourceNodes = [source, ...Array.from(source.querySelectorAll('*'))];
  const cloneNodes = [clone, ...Array.from(clone.querySelectorAll('*'))];
  const count = Math.min(sourceNodes.length, cloneNodes.length);

  for (let i = 0; i < count; i += 1) {
    const computed = window.getComputedStyle(sourceNodes[i]);
    const target = cloneNodes[i] as SVGElement;
    for (const prop of INLINED_PROPERTIES) {
      const value = computed.getPropertyValue(prop);
      // Paint servers (patterns, gradients) keep their original attribute reference.
      if (!value || value.includes('url(')) continue;
      target.style.setProperty(prop, value);
    }
  }
}

/** Finds the drawing's own coordinate space: viewBox first, then numeric size, then content bounds. */
function resolveNaturalBounds(svg: SVGSVGElement): Bounds {
  const viewBox = svg.viewBox?.baseVal;
  if (viewBox && viewBox.width > 0 && viewBox.height > 0) {
    return { x: viewBox.x, y: viewBox.y, width: viewBox.width, height: viewBox.height };
  }

  const width = parseLength(svg.getAttribute('width'));
  const height = parseLength(svg.getAttribute('height'));
  if (width && height) return { x: 0, y: 0, width, height };

  const rect = svg.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0) {
    return { x: 0, y: 0, width: rect.width, height: rect.height };
  }
  return { x: 0, y: 0, width: 960, height: 540 };
}

/** Bounds of everything drawn inside the pan/zoom group, at 100% scale. */
function resolveContentBounds(svg: SVGSVGElement): { bounds: Bounds; groupIndex: number } | null {
  const groups = Array.from(svg.children).filter(
    (el) => el.tagName.toLowerCase() === 'g' && el.hasAttribute('transform')
  ) as SVGGElement[];
  const group = groups[0];
  if (!group) return null;

  const box = group.getBBox();
  if (box.width <= 0 || box.height <= 0) return null;
  return {
    bounds: {
      x: box.x - CONTENT_PADDING,
      y: box.y - CONTENT_PADDING,
      width: box.width + CONTENT_PADDING * 2,
      height: box.height + CONTENT_PADDING * 2,
    },
    groupIndex: Array.from(svg.children).indexOf(group),
  };
}

function brandMarkSvg(x: number, y: number): string {
  return `<g transform="translate(${x},${y})">
    <rect width="40" height="40" rx="11" fill="${BRAND}" />
    <g transform="translate(8,8) scale(1)" fill="#FFFFFF" stroke="#FFFFFF">
      <rect x="1" y="2" width="9" height="9" rx="2.5" stroke="none" />
      <rect x="14" y="2" width="9" height="9" rx="2.5" fill-opacity="0.72" stroke="none" />
      <rect x="7.5" y="14" width="9" height="9" rx="2.5" stroke="none" />
      <path d="M10 6.5H14M5.5 11V15.5Q5.5 18.5 8 18.5M18.5 11V15.5Q18.5 18.5 16 18.5" fill="none" stroke-width="1.8" stroke-linecap="round" />
    </g>
  </g>`;
}

/**
 * Wraps a live diagram in a branded, print-ready frame:
 * title header, white canvas, the diagram at true size, and a footer with date.
 * The returned markup is self-contained (no external CSS, fonts or images).
 */
export function buildBrandedSvg(svg: SVGSVGElement, options: SvgExportOptions): BrandedSvg {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  inlineComputedStyles(svg, clone);

  let bounds: Bounds;
  const content = options.fitToContent ? resolveContentBounds(svg) : null;
  if (content) {
    bounds = content.bounds;
    const cloneGroup = clone.children[content.groupIndex] as SVGGElement;
    cloneGroup.setAttribute('transform', 'translate(0,0) scale(1)');
    // Replace the on-screen dotted grid with a clean white page.
    clone.querySelectorAll('.fp-svg-bg').forEach((el) => el.remove());
  } else {
    bounds = resolveNaturalBounds(svg);
  }

  const frameWidth = Math.max(MIN_FRAME_WIDTH, bounds.width + SIDE_PADDING * 2);
  const frameHeight = HEADER_HEIGHT + bounds.height + SIDE_PADDING / 2 + FOOTER_HEIGHT;
  const contentX = (frameWidth - bounds.width) / 2;
  const contentY = HEADER_HEIGHT;

  clone.removeAttribute('class');
  clone.removeAttribute('style');
  clone.setAttribute('xmlns', SVG_NS);
  clone.setAttribute('x', String(contentX));
  clone.setAttribute('y', String(contentY));
  clone.setAttribute('width', String(bounds.width));
  clone.setAttribute('height', String(bounds.height));
  clone.setAttribute('viewBox', `${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`);
  clone.setAttribute('overflow', 'hidden');

  const inner = new XMLSerializer().serializeToString(clone);
  const generated = format(options.now ?? new Date(), 'd MMM yyyy, HH:mm');
  const title = escapeXml(options.title.length > 70 ? `${options.title.slice(0, 69)}…` : options.title);
  const subtitle = escapeXml(options.subtitle);

  const markup = `<svg xmlns="${SVG_NS}" width="${frameWidth}" height="${frameHeight}" viewBox="0 0 ${frameWidth} ${frameHeight}" font-family="${EXPORT_FONT}">
  <title>${title} — ${subtitle}</title>
  <rect width="${frameWidth}" height="${frameHeight}" fill="#FFFFFF" />
  <rect x="0" y="0" width="${frameWidth}" height="6" fill="${BRAND}" />
  ${brandMarkSvg(SIDE_PADDING, 26)}
  <text x="${SIDE_PADDING + 54}" y="44" font-size="22" font-weight="800" fill="${TEXT_PRIMARY}">${title}</text>
  <text x="${SIDE_PADDING + 54}" y="64" font-size="13" font-weight="600" fill="${BRAND}">${subtitle}</text>
  <text x="${frameWidth - SIDE_PADDING}" y="44" font-size="15" font-weight="800" fill="${BRAND}" text-anchor="end">FlowPart</text>
  <text x="${frameWidth - SIDE_PADDING}" y="62" font-size="11.5" fill="${TEXT_SECONDARY}" text-anchor="end">${escapeXml(generated)}</text>
  <line x1="${SIDE_PADDING}" y1="${HEADER_HEIGHT - 6}" x2="${frameWidth - SIDE_PADDING}" y2="${HEADER_HEIGHT - 6}" stroke="${BORDER}" />
  ${inner}
  <line x1="${SIDE_PADDING}" y1="${frameHeight - FOOTER_HEIGHT + 4}" x2="${frameWidth - SIDE_PADDING}" y2="${frameHeight - FOOTER_HEIGHT + 4}" stroke="${BORDER}" />
  <text x="${SIDE_PADDING}" y="${frameHeight - 16}" font-size="11" fill="${TEXT_SECONDARY}">Created with FlowPart · your data stays in your browser</text>
</svg>`;

  return { markup, width: frameWidth, height: frameHeight };
}
