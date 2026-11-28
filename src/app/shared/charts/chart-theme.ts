import * as echarts from 'echarts';
import type { EChartsOption } from 'echarts';

/** Name under which the FlowPart theme is registered with ECharts. */
export const FLOWPART_CHART_THEME = 'flowpart';

const TEXT_PRIMARY = '#292424';
const TEXT_SECONDARY = '#756B6B';
const AXIS_LINE = '#E9E2E2';
const GRID_LINE = '#F1EBEB';
const FONT_FAMILY =
  '"Plus Jakarta Sans Variable", "Plus Jakarta Sans", -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

/** Brand-led palette: oxblood, ruby, amber, teal-green, steel blue, rose, slate. */
export const FLOWPART_PALETTE = [
  '#4F0606',
  '#C94A4A',
  '#D18B28',
  '#26845B',
  '#4776A8',
  '#E9967A',
  '#756B6B',
];

let themeRegistered = false;

/** Registers the shared ECharts theme exactly once. */
export function registerFlowPartTheme(): void {
  if (themeRegistered) return;
  themeRegistered = true;

  const axis = {
    axisLine: { show: true, lineStyle: { color: AXIS_LINE } },
    axisTick: { show: false },
    axisLabel: { color: TEXT_SECONDARY, fontSize: 11, fontWeight: 500 },
    splitLine: { show: true, lineStyle: { color: GRID_LINE, type: 'dashed' } },
    nameTextStyle: { color: TEXT_SECONDARY, fontSize: 11 },
  };

  echarts.registerTheme(FLOWPART_CHART_THEME, {
    color: FLOWPART_PALETTE,
    backgroundColor: 'transparent',
    textStyle: { fontFamily: FONT_FAMILY, color: TEXT_PRIMARY },
    animationDuration: 900,
    animationEasing: 'cubicOut',
    animationDurationUpdate: 450,
    categoryAxis: { ...axis, splitLine: { show: false } },
    valueAxis: { ...axis, axisLine: { show: false } },
    legend: {
      icon: 'circle',
      itemWidth: 8,
      itemHeight: 8,
      itemGap: 16,
      textStyle: { color: TEXT_SECONDARY, fontSize: 11.5, fontWeight: 500 },
    },
    tooltip: {
      backgroundColor: 'rgba(255,255,255,0.97)',
      borderColor: '#EBE4E4',
      borderWidth: 1,
      padding: [10, 12],
      textStyle: { color: TEXT_PRIMARY, fontSize: 12, fontFamily: FONT_FAMILY },
      extraCssText:
        'border-radius:12px;box-shadow:0 12px 32px rgba(79,6,6,0.16),0 2px 6px rgba(41,36,36,0.06);backdrop-filter:blur(6px);',
      axisPointer: {
        lineStyle: { color: 'rgba(79,6,6,0.28)', type: 'dashed' },
        shadowStyle: { color: 'rgba(79,6,6,0.05)' },
      },
    },
  });
}

/** Mixes a #RRGGBB color toward white by the given ratio (0 = unchanged, 1 = white). */
export function lightenHex(hex: string, ratio: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const channel = (shift: number): number => {
    const c = (n >> shift) & 0xff;
    return Math.round(c + (255 - c) * ratio);
  };
  return `#${[16, 8, 0].map((s) => channel(s).toString(16).padStart(2, '0')).join('')}`;
}

function relativeBrightness(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  return (((n >> 16) & 0xff) * 0.299 + ((n >> 8) & 0xff) * 0.587 + (n & 0xff) * 0.114) / 255;
}

/** Builds a two-stop gradient fill; `horizontal` runs left to right instead of top to bottom. */
export function gradientFill(
  color: string,
  horizontal = false
): echarts.graphic.LinearGradient {
  const light = lightenHex(color, 0.3);
  return horizontal
    ? new echarts.graphic.LinearGradient(0, 0, 1, 0, [
        { offset: 0, color },
        { offset: 1, color: light },
      ])
    : new echarts.graphic.LinearGradient(0, 0, 0, 1, [
        { offset: 0, color: light },
        { offset: 1, color },
      ]);
}

/** Soft vertical fade used under area/line series. */
export function areaFade(color: string): echarts.graphic.LinearGradient {
  return new echarts.graphic.LinearGradient(0, 0, 0, 1, [
    { offset: 0, color: `${color}55` },
    { offset: 1, color: `${color}05` },
  ]);
}

type LooseSeries = Record<string, unknown> & {
  type?: string;
  stack?: string;
  itemStyle?: Record<string, unknown>;
  emphasis?: Record<string, unknown>;
};

function isHorizontalBars(option: EChartsOption): boolean {
  const y = option.yAxis;
  const first = Array.isArray(y) ? y[0] : y;
  return !!first && (first as { type?: string }).type === 'category';
}

function enhanceSeries(series: LooseSeries, horizontal: boolean): LooseSeries {
  const next: LooseSeries = { ...series };
  const itemStyle = { ...(series.itemStyle ?? {}) };

  switch (series.type) {
    case 'bar': {
      const color = itemStyle['color'];
      if (typeof color === 'string' && relativeBrightness(color) < 0.85) {
        itemStyle['color'] = gradientFill(color, horizontal);
      }
      if (itemStyle['borderRadius'] === undefined && !series.stack) {
        itemStyle['borderRadius'] = horizontal ? [0, 7, 7, 0] : [7, 7, 0, 0];
      }
      next.itemStyle = itemStyle;
      next.emphasis = {
        focus: 'series',
        itemStyle: { shadowBlur: 14, shadowColor: 'rgba(79,6,6,0.28)' },
        ...(series.emphasis ?? {}),
      };
      break;
    }
    case 'pie': {
      next.itemStyle = {
        borderColor: '#FFFFFF',
        borderWidth: 3,
        borderRadius: 9,
        shadowBlur: 16,
        shadowColor: 'rgba(79,6,6,0.14)',
        ...itemStyle,
      };
      next.emphasis = {
        scaleSize: 6,
        itemStyle: { shadowBlur: 24, shadowColor: 'rgba(79,6,6,0.3)' },
        ...(series.emphasis ?? {}),
      };
      break;
    }
    case 'line': {
      next['lineStyle'] = { width: 3, cap: 'round', ...((series['lineStyle'] as object) ?? {}) };
      next['symbolSize'] = (series['symbolSize'] as number | undefined) ?? 8;
      next.itemStyle = { borderColor: '#FFFFFF', borderWidth: 2, ...itemStyle };
      break;
    }
    case 'heatmap': {
      next.itemStyle = {
        borderColor: '#FFFFFF',
        borderWidth: 3,
        borderRadius: 6,
        ...itemStyle,
      };
      break;
    }
    default:
      break;
  }
  return next;
}

/**
 * Applies the premium treatment (gradient bars, rounded corners, soft shadows)
 * to a chart option without mutating the caller's object.
 */
export function enhanceChartOptions(option: EChartsOption): EChartsOption {
  if (!option.series) return option;
  const horizontal = isHorizontalBars(option);
  const list = Array.isArray(option.series) ? option.series : [option.series];
  const enhanced = list.map((s) => enhanceSeries(s as LooseSeries, horizontal));
  return {
    ...option,
    series: (Array.isArray(option.series) ? enhanced : enhanced[0]) as EChartsOption['series'],
  };
}
