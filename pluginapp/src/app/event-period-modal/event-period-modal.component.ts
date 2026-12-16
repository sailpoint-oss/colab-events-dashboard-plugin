import { Component, ElementRef, HostListener, Input, ViewChild, isDevMode } from '@angular/core';
import { EventDetail, EventService } from '../services/event.service';

declare const SailPoint: {
  CONTEXT_PATH: string;
};

@Component({
  selector: 'app-event-period-modal',
  templateUrl: './event-period-modal.component.html',
  styleUrls: ['./event-period-modal.component.css']
})
export class EventPeriodModalComponent {
  @Input() eventName!: string;

  isVisible = false;
  periodLabel = '';
  startDate = '';
  endDate = '';

  eventData: EventDetail[] = [];
  pageLimit = 15;
  pageLimitOptions: number[] = [15, 30, 50, 80, 100];
  showLimitDropdown = false;
  showStatusDropdown = false;
  statusFilter = 'ALL';
  statusOptions = [
    { value: 'ALL', label: 'All Statuses' },
    { value: 'Success', label: 'Success' },
    { value: 'Pending', label: 'Pending' },
    { value: 'Incomplete', label: 'Incomplete' },
    { value: 'IN_PROGRESS', label: 'In Progress' },
    { value: 'Failure', label: 'Failure' }
  ];
  searchQuery = '';
  @ViewChild('limitDropdown') limitDropdownRef?: ElementRef<HTMLElement>;
  @ViewChild('statusDropdown') statusDropdownRef?: ElementRef<HTMLElement>;
  pageNumber = 1;
  hasMorePages = false;
  startNo = 1;
  isPageLoading = false;
  isDownloading = false;

  private iiqUrl: string;

  constructor(private eventService: EventService) {
    this.iiqUrl = isDevMode() ? 'http://localhost' : SailPoint.CONTEXT_PATH;
  }

  open(startDate: string, endDate: string, periodLabel: string): void {
    this.startDate = startDate;
    this.endDate = endDate;
    this.periodLabel = periodLabel;
    this.pageLimit = 15;
    this.statusFilter = 'ALL';
    this.searchQuery = '';
    this.pageNumber = 1;
    this.eventData = [];
    this.isVisible = true;
    document.body.style.overflow = 'hidden';
    this.fetchEventData();
  }

  close(): void {
    this.isVisible = false;
    document.body.style.overflow = '';
  }

  onPageLimitChange(): void {
    this.pageLimit = Number(this.pageLimit);
    this.pageNumber = 1;
    this.fetchEventData();
  }

  get selectedStatusLabel(): string {
    return this.statusOptions.find(opt => opt.value === this.statusFilter)?.label || 'All Statuses';
  }

  toggleLimitDropdown(event: MouseEvent): void {
    event.stopPropagation();
    this.showLimitDropdown = !this.showLimitDropdown;
    this.showStatusDropdown = false;
  }

  selectPageLimit(limit: number): void {
    this.showLimitDropdown = false;
    if (this.pageLimit !== limit) {
      this.pageLimit = limit;
      this.onPageLimitChange();
    }
  }

  toggleStatusDropdown(event: MouseEvent): void {
    event.stopPropagation();
    this.showStatusDropdown = !this.showStatusDropdown;
    this.showLimitDropdown = false;
  }

  selectStatusFilter(value: string): void {
    this.showStatusDropdown = false;
    if (this.statusFilter !== value) {
      this.statusFilter = value;
      this.pageNumber = 1;
      this.fetchEventData();
    }
  }

  applySearch(): void {
    this.pageNumber = 1;
    this.fetchEventData();
  }

  openTaskResult(taskResultId: string): void {
    this.eventService.openTaskResult(taskResultId);
  }

  formatDuration(msInput: string | number | undefined): string {
    return this.eventService.formatDuration(msInput);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as Node;
    if (this.limitDropdownRef && !this.limitDropdownRef.nativeElement.contains(target)) {
      this.showLimitDropdown = false;
    }
    if (this.statusDropdownRef && !this.statusDropdownRef.nativeElement.contains(target)) {
      this.showStatusDropdown = false;
    }
  }

  previousPage(): void {
    if (this.pageNumber > 1) {
      this.pageNumber--;
      this.fetchEventData();
    }
  }

  nextPage(): void {
    if (this.hasMorePages) {
      this.pageNumber++;
      this.fetchEventData();
    }
  }

  fetchEventData(): void {
    const limit = Number(this.pageLimit);
    this.isPageLoading = true;
    this.eventService
      .getEventWithFilter(
        this.eventName,
        limit,
        this.pageNumber,
        this.startDate,
        this.endDate,
        this.statusFilter,
        this.searchQuery
      )
      .subscribe({
        next: response => {
          this.eventData = response[this.eventName] || (Object.values(response)[0] as EventDetail[]) || [];
          this.hasMorePages = this.eventData.length === limit;
          this.startNo = limit * (this.pageNumber - 1) + 1;
        },
        error: () => {
          this.eventData = [];
          this.hasMorePages = false;
        },
        complete: () => {
          this.isPageLoading = false;
        }
      });
  }

  downloadEvents(): void {
    this.isDownloading = true;
    this.eventService.getEventWithFilter(
      this.eventName,
      0,
      0,
      this.startDate,
      this.endDate,
      this.statusFilter,
      this.searchQuery
    ).subscribe({
      next: data => {
        const rows = data[this.eventName] || (Object.values(data)[0] as EventDetail[]) || [];
        if (!rows || rows.length === 0) {
          alert('No data available for this period.');
          this.isDownloading = false;
          return;
        }
        const csvContent = this.eventService.convertToCSV(rows);
        const safePeriod = this.periodLabel.replace(/\s+/g, '_');
        this.eventService.downloadCSV(csvContent, `${this.eventName}_${safePeriod}_events.csv`);
        this.isDownloading = false;
      },
      error: error => {
        console.error('Error downloading period events:', error);
        this.isDownloading = false;
      }
    });
  }

  openIdentityRequest(identityRequestId: string): void {
    window.open(`${this.iiqUrl}/identityRequest/identityRequest.jsf#/request/${identityRequestId}`, '_blank');
  }

  openIdentity(targetId: string): void {
    window.open(`${this.iiqUrl}/define/identity/identity.jsf?id=${targetId}`, '_blank');
  }
}
