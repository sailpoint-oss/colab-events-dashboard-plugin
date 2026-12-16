import { Component, ElementRef, HostListener, Input, ViewChild, isDevMode, OnInit, OnChanges, SimpleChanges } from '@angular/core';
import { ChartConfiguration, ChartData, ChartType } from 'chart.js';
import { EventFullViewComponent } from '../event-full-view/event-full-view.component';
import { EventPeriodModalComponent } from '../event-period-modal/event-period-modal.component';
import { EventDetail, EventService } from '../services/event.service';
import { Observable, forkJoin } from 'rxjs';

declare const SailPoint: {
  CONTEXT_PATH: string
};

interface StackedBarMonth {
  month: string;
  Success: number;
  Pending: number;
  Incomplete: number;
  Failure: number;
  total: number;
  [key: string]: number | string;
}

type StatusKey = 'Success' | 'Pending' | 'Incomplete' | 'Failure';

interface EventMetrics {
  total: number;
  success: number;
  successRate: string;
  pending: number;
  incomplete: number;
  failure: number;
  failureRate: string;
  dailyAvg: string;
  peakDay: string;
  peakCount: number;
  avgDuration: string;
  stuckPendingCount: number;
}

@Component({
  selector: 'app-event',
  templateUrl: './event.component.html',
  styleUrls: ['./event.component.css']
})
export class EventComponent implements OnInit, OnChanges {
  @Input() eventName!: string;
  @Input() eventData!: EventDetail[];
  @Input() isLoading!: boolean;
  @Input() hideTables: boolean = false;
  @Input() refreshTrigger: number = 0;
  @ViewChild('fullView') fullView!: EventFullViewComponent;
  @ViewChild('periodModal') periodModal!: EventPeriodModalComponent;
  @ViewChild('yearDropdown') yearDropdownRef?: ElementRef<HTMLElement>;
  @ViewChild('barChartCanvas') barChartCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('lineChartCanvas') lineChartCanvas?: ElementRef<HTMLCanvasElement>;

  showYearDropdown = false;

  private iiqUrl: string;
  years: number[] = [];
  selectedYear: number = new Date().getFullYear();
  chartLoading = false;
  chartDataLoaded = false;
  toastVisible = false;
  toastMessage = '';
  eventMetrics: EventMetrics = {
    total: 0,
    success: 0,
    successRate: '—',
    pending: 0,
    incomplete: 0,
    failure: 0,
    failureRate: '0%',
    dailyAvg: '0',
    peakDay: '—',
    peakCount: 0,
    avgDuration: '—',
    stuckPendingCount: 0
  };

  barSeriesKeys: StatusKey[] = ['Success', 'Pending', 'Incomplete', 'Failure'];
  barColors: Record<StatusKey, string> = {
    Success: '#23bd5a',
    Pending: '#f2be1d',
    Incomplete: '#B35CFF',
    Failure: '#e24d4d'
  };

  public barChartOptions: ChartConfiguration['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    onHover: (event, elements) => {
      const target = event?.native?.target as HTMLElement | null;
      if (target) {
        target.style.cursor = elements.length ? 'pointer' : 'default';
      }
    },
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          usePointStyle: true,
          boxWidth: 10
        }
      },
      tooltip: {
        mode: 'index',
        intersect: false
      }
    },
    scales: {
      x: {
        stacked: true,
        grid: {
          display: false
        }
      },
      y: {
        stacked: true,
        beginAtZero: true,
        title: {
          display: true,
          text: 'Events'
        }
      }
    }
  };
  public barChartData: ChartData<'bar'> = {
    labels: [],
    datasets: []
  };
  public barChartType: ChartType = 'bar';

  public lineChartOptions: ChartConfiguration['options'] = {
    responsive: true,
    maintainAspectRatio: false,
    onHover: (event, elements) => {
      const target = event?.native?.target as HTMLElement | null;
      if (target) {
        target.style.cursor = elements.length ? 'pointer' : 'default';
      }
    },
    plugins: {
      legend: {
        display: false
      },
      tooltip: {
        mode: 'index',
        intersect: false
      }
    },
    scales: {
      x: {
        grid: {
          color: 'rgba(148, 163, 184, 0.25)'
        }
      },
      y: {
        beginAtZero: true,
        title: {
          display: true,
          text: 'Events'
        }
      }
    }
  };
  public lineChartData: ChartData<'line'> = {
    labels: [],
    datasets: [
      {
        label: 'Daily Events',
        data: [],
        tension: 0.35,
        borderColor: '#3b82f6',
        backgroundColor: 'rgba(59, 130, 246, 0.25)',
        fill: true,
        pointRadius: 4,
        pointBackgroundColor: '#1d4ed8',
        pointHoverRadius: 6
      }
    ]
  };
  public lineChartType: ChartType = 'line';

  private toastTimer: any;

  constructor(private eventService: EventService) {
    if (isDevMode()) {
      this.iiqUrl = 'http://sp.com:8080'; // use proxy
    } else {
      this.iiqUrl = SailPoint.CONTEXT_PATH;
    }
  }

  ngOnInit() {
    this.loadAvailableYears();
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['eventName'] && !changes['eventName'].firstChange) {
      this.loadAvailableYears();
    } else if (changes['refreshTrigger'] && !changes['refreshTrigger'].firstChange) {
      this.loadAvailableYears();
    }
  }

  loadAvailableYears() {
    if (!this.eventName) {
      return;
    }

    this.chartLoading = true;
    this.chartDataLoaded = false;

    this.eventService.getEventYears(this.eventName).subscribe({
      next: availableYears => {
        this.years = Array.isArray(availableYears) ? availableYears : [];
        if (this.years.length > 0) {
          if (!this.years.includes(this.selectedYear)) {
            this.selectedYear = this.years[0];
          }
          this.fetchChartData(this.selectedYear);
        } else {
          this.chartLoading = false;
          this.chartDataLoaded = true;
        }
      },
      error: () => {
        this.years = [];
        this.chartLoading = false;
        this.chartDataLoaded = true;
      }
    });
  }

  onYearChange() {
    this.fetchChartData(this.selectedYear);
  }

  toggleYearDropdown(event: MouseEvent) {
    event.stopPropagation();
    this.showYearDropdown = !this.showYearDropdown;
  }

  selectYear(year: number) {
    this.showYearDropdown = false;
    if (this.selectedYear !== year) {
      this.selectedYear = year;
      this.onYearChange();
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent) {
    const target = event.target as Node;
    if (this.yearDropdownRef && !this.yearDropdownRef.nativeElement.contains(target)) {
      this.showYearDropdown = false;
    }
  }

  fetchChartData(year: number) {
    if (!this.eventName) {
      return;
    }

    this.chartLoading = true;
    this.chartDataLoaded = false;
    this.barChartData.labels = [];
    this.barChartData.datasets = [];
    this.lineChartData.labels = [];
    this.lineChartData.datasets[0].data = [];
    this.eventMetrics = {
      total: 0,
      success: 0,
      successRate: '—',
      pending: 0,
      incomplete: 0,
      failure: 0,
      failureRate: '0%',
      dailyAvg: '0',
      peakDay: '—',
      peakCount: 0,
      avgDuration: '—',
      stuckPendingCount: 0
    };

    // Make 12 API calls (one for each month) and consolidate the data
    const monthlyObservables: Observable<any>[] = [];
    for (let month = 1; month <= 12; month++) {
      monthlyObservables.push(
        this.eventService.getEventsCountPerDayForAMonth(this.eventName, year, month)
      );
    }

    this.eventService.getEventMetrics(this.eventName, year).subscribe({
      next: metrics => {
        this.eventMetrics.avgDuration = this.eventService.formatDuration(metrics?.avgDurationMs);
        this.eventMetrics.stuckPendingCount = Number(metrics?.stuckPendingCount || 0);
      }
    });

    // Combine all observables and consolidate results
    forkJoin(monthlyObservables).subscribe({
      next: (responses: any[]) => {
        const consolidatedData: any[] = [];
        responses.forEach((response: any) => {
          const rawData = response?.[this.eventName] || Object.values(response)[0] as any[] | undefined;
          if (Array.isArray(rawData)) {
            consolidatedData.push(...rawData);
          }
        });
        this.buildChartDataFromApi(consolidatedData, year);
        this.chartLoading = false;
        this.chartDataLoaded = true;
      },
      error: () => {
        this.chartLoading = false;
        this.chartDataLoaded = true;
      }
    });
  }

  buildChartDataFromApi(data: any[], year: number) {
    const monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthly = monthLabels.map(label => ({
      month: label,
      Success: 0,
      Pending: 0,
      Incomplete: 0,
      Failure: 0,
      total: 0
    }));

    const dailyCounts = new Map<string, number>();
    
    data.forEach(item => {
      const date = this.parseDate(item.createdDate);
      if (!date || date.getUTCFullYear() != year) {
        return;
      }

      const monthIndex = date.getUTCMonth();
      const normalizedStatus = this.normalizeStatus(item.identityRequestCompletionStatusString);
      const count = Number(item.count) || 0;
      
      monthly[monthIndex][normalizedStatus] += count;
      monthly[monthIndex].total += count;

      const dayKey = date.toISOString().split('T')[0];
      dailyCounts.set(dayKey, (dailyCounts.get(dayKey) || 0) + count);
    });

    const barDatasets: any[] = this.barSeriesKeys.map(status => {
      const statusKey = status as StatusKey;
      return {
        label: statusKey,
        data: monthly.map(month => month[statusKey] as number),
        backgroundColor: this.barColors[statusKey],
        borderWidth: 0,
        stack: 'status'
      };
    });

    const sortedDays = Array.from(dailyCounts.keys()).sort();
    const dailyPoints = sortedDays.map(dateKey => ({
      date: dateKey,
      count: dailyCounts.get(dateKey) || 0
    }));

    const total = monthly.reduce((sum, m) => sum + m.total, 0);
    const success = monthly.reduce((sum, m) => sum + m.Success, 0);
    const pending = monthly.reduce((sum, m) => sum + m.Pending, 0);
    const incomplete = monthly.reduce((sum, m) => sum + m.Incomplete, 0);
    const failure = monthly.reduce((sum, m) => sum + m.Failure, 0);

    let peakDay = '—';
    let peakCount = 0;
    dailyPoints.forEach(point => {
      if (point.count > peakCount) {
        peakCount = point.count;
        peakDay = point.date;
      }
    });

    this.eventMetrics = {
      ...this.eventMetrics,
      total,
      success,
      successRate: total > 0 ? ((success / total) * 100).toFixed(1) + '%' : '—',
      pending,
      incomplete,
      failure,
      failureRate: total > 0 ? ((failure / total) * 100).toFixed(1) + '%' : '0%',
      dailyAvg: dailyPoints.length > 0 ? (total / dailyPoints.length).toFixed(1) : '0',
      peakDay: peakDay !== '—' ? this.formatDisplayDate(peakDay) : '—',
      peakCount
    };

    this.barChartData = {
      labels: monthLabels,
      datasets: barDatasets
    };

    this.lineChartData = {
      labels: dailyPoints.map(point => this.formatDisplayDate(point.date)),
      datasets: [
        {
          label: 'Daily Events',
          data: dailyPoints.map(point => point.count),
          tension: 0.35,
          borderColor: '#3b82f6',
          backgroundColor: 'rgba(59, 130, 246, 0.25)',
          fill: true,
          pointRadius: 4,
          pointBackgroundColor: '#1d4ed8',
          pointHoverRadius: 6
        }
      ]
    };
  }

  normalizeStatus(status: string): 'Success' | 'Pending' | 'Incomplete' | 'Failure' {
    if (status === 'Success') {
      return 'Success';
    }
    if (status === 'Failure') {
      return 'Failure';
    }
    if (status === 'Incomplete') {
      return 'Incomplete';
    }
    return 'Pending';
  }

  getStatusCount(row: StackedBarMonth, status: string): number {
    const value = row[status];
    return typeof value === 'number' ? value : Number(value || 0);
  }

  parseDate(value?: string): Date | null {
    if (!value) {
      return null;
    }

    const normalized = value.trim();
    const regex = /^(\d{1,2})\/(\d{1,2})\/(\d{4}) at (\d{1,2}):(\d{2}):(\d{2})\s*(AM|PM)?/i;
    const match = normalized.match(regex);

    if (match) {
      const day = Number(match[1]);
      const month = Number(match[2]);
      const year = Number(match[3]);
      let hour = Number(match[4]);
      const minute = Number(match[5]);
      const second = Number(match[6]);
      const period = (match[7] || '').toUpperCase();

      if (period === 'PM' && hour < 12) {
        hour += 12;
      } else if (period === 'AM' && hour === 12) {
        hour = 0;
      }

      const iso = `${year.toString().padStart(4, '0')}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}T${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}:${second.toString().padStart(2, '0')}Z`;
      const parsed = new Date(iso);
      return isNaN(parsed.getTime()) ? null : parsed;
    }

    const parsed = new Date(normalized);
    return isNaN(parsed.getTime()) ? null : parsed;
  }

  parseYear(value?: string): number | null {
    const date = this.parseDate(value);
    return date ? date.getFullYear() : null;
  }

  copyTaskResultName(taskResultName: string) {
    if (!taskResultName) {
      return;
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(taskResultName).then(() => {
        this.showToast('Copied to clipboard');
      }).catch(() => {
        this.fallbackCopyText(taskResultName);
      });
    } else {
      this.fallbackCopyText(taskResultName);
    }
  }

  private fallbackCopyText(text: string) {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
    this.showToast('Copied to clipboard');
  }

  showToast(message: string) {
    this.toastMessage = message;
    this.toastVisible = true;
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
    }
    this.toastTimer = setTimeout(() => {
      this.toastVisible = false;
    }, 2200);
  }

  openIdentityRequest(identityRequestId: string): void {
    const url = `${this.iiqUrl}/identityRequest/identityRequest.jsf#/request/${identityRequestId}`;
    window.open(url, '_blank');
  }

  openIdentity(targetId: string): void {
    const url = `${this.iiqUrl}/define/identity/identity.jsf?id=${targetId}`;
    window.open(url, '_blank');
  }

  openTaskResult(taskResultId: string): void {
    this.eventService.openTaskResult(taskResultId);
  }

  formatDuration(msInput: string | number | undefined): string {
    return this.eventService.formatDuration(msInput);
  }

  openFullViewWithStatus(status: string): void {
    this.fullView.openWithFilter(status, `${this.selectedYear}-01-01`, `${this.selectedYear}-12-31`);
  }

  exportChartPng(chartType: 'monthly' | 'daily'): void {
    const canvas = chartType === 'monthly'
      ? this.barChartCanvas?.nativeElement
      : this.lineChartCanvas?.nativeElement;
    if (!canvas) {
      return;
    }

    const title = chartType === 'monthly' ? 'Monthly Events' : 'Daily Events Trend';
    const subtitle = chartType === 'monthly'
      ? `${this.eventName.trim()} · Status breakdown for ${this.selectedYear}`
      : `${this.eventName.trim()} · Daily volume across ${this.selectedYear}`;

    const scale = canvas.clientWidth ? canvas.width / canvas.clientWidth : 1;
    const padX = Math.round(20 * scale);
    const padTop = Math.round(18 * scale);
    const headerHeight = Math.round(52 * scale);
    const padBottom = Math.round(16 * scale);

    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = canvas.width + padX * 2;
    exportCanvas.height = canvas.height + headerHeight + padTop + padBottom;

    const ctx = exportCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);

      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = Math.max(1, Math.round(scale));
      ctx.strokeRect(0, 0, exportCanvas.width, exportCanvas.height);

      ctx.fillStyle = '#0f2942';
      ctx.font = `600 ${Math.round(16 * scale)}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
      ctx.fillText(title, padX, padTop + Math.round(16 * scale));

      ctx.fillStyle = '#64748b';
      ctx.font = `400 ${Math.round(13 * scale)}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
      ctx.fillText(subtitle, padX, padTop + Math.round(38 * scale));

      ctx.drawImage(canvas, padX, padTop + headerHeight);
    }

    const link = document.createElement('a');
    link.href = exportCanvas.toDataURL('image/png');
    link.download = `${this.eventName.trim()}_${chartType}_${this.selectedYear}.png`;
    link.click();
  }

  onBarChartClick(clickEvent: { active?: object[] }): void {
    if (!clickEvent?.active?.length) {
      return;
    }
    const activePoint = clickEvent.active[0] as { index?: number };
    if (activePoint.index === undefined) {
      return;
    }
    const monthIndex = activePoint.index;
    const month = monthIndex + 1;
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const lastDay = new Date(this.selectedYear, month, 0).getDate();
    const mm = String(month).padStart(2, '0');
    const startDate = `${this.selectedYear}-${mm}-01`;
    const endDate = `${this.selectedYear}-${mm}-${String(lastDay).padStart(2, '0')}`;
    this.periodModal.open(startDate, endDate, `${monthNames[monthIndex]} ${this.selectedYear}`);
  }

  onLineChartClick(clickEvent: { active?: object[] }): void {
    if (!clickEvent?.active?.length) {
      return;
    }
    const activePoint = clickEvent.active[0] as { index?: number };
    if (activePoint.index === undefined) {
      return;
    }
    const dateLabel = this.lineChartData.labels?.[activePoint.index] as string | undefined;
    if (!dateLabel) {
      return;
    }
    const isoDate = this.toIsoDate(dateLabel);
    this.periodModal.open(isoDate, isoDate, dateLabel);
  }

  private formatDisplayDate(isoDate: string): string {
    const parts = isoDate.split('-');
    if (parts.length !== 3) {
      return isoDate;
    }
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }

  private toIsoDate(displayDate: string): string {
    const parts = displayDate.split('-');
    if (parts.length === 3 && parts[2].length === 4) {
      return `${parts[2]}-${parts[1]}-${parts[0]}`;
    }
    return displayDate;
  }
}
