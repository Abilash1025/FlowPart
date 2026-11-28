import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnChanges,
  OnDestroy,
  SimpleChanges,
  ViewChild,
  input,
} from '@angular/core';
import * as echarts from 'echarts';
import type { ECharts, EChartsOption } from 'echarts';
import {
  enhanceChartOptions,
  FLOWPART_CHART_THEME,
  registerFlowPartTheme,
} from '../../charts/chart-theme';

@Component({
  selector: 'app-echart',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div #chartHost class="fp-echart-host" [style.height]="height()"></div>`,
  styles: [
    `
      :host {
        display: block;
        width: 100%;
      }
      .fp-echart-host {
        width: 100%;
        min-height: 180px;
      }
    `,
  ],
})
export class EChartComponent implements AfterViewInit, OnChanges, OnDestroy {
  @ViewChild('chartHost', { static: true }) chartHost!: ElementRef<HTMLDivElement>;

  readonly options = input.required<EChartsOption>();
  readonly height = input<string>('260px');

  private chartInstance: ECharts | null = null;
  private resizeObserver: ResizeObserver | null = null;

  ngAfterViewInit(): void {
    this.initChart();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['options'] && this.chartInstance) {
      this.chartInstance.setOption(enhanceChartOptions(this.options()), { notMerge: true });
    }
  }

  private initChart(): void {
    const el = this.chartHost?.nativeElement;
    if (!el) return;
    registerFlowPartTheme();
    this.chartInstance = echarts.init(el, FLOWPART_CHART_THEME);
    this.chartInstance.setOption(enhanceChartOptions(this.options()), { notMerge: true });

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.chartInstance?.resize();
      });
      this.resizeObserver.observe(el);
    }
  }

  getDataUrl(): string | null {
    if (!this.chartInstance) return null;
    return this.chartInstance.getDataURL({
      type: 'png',
      pixelRatio: 2,
      backgroundColor: '#FFFFFF',
    });
  }

  ngOnDestroy(): void {
    this.resizeObserver?.disconnect();
    this.chartInstance?.dispose();
    this.chartInstance = null;
  }
}
