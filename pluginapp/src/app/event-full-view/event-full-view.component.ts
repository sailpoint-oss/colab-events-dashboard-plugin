import { Component, ElementRef, HostListener, Input, ViewChild, isDevMode } from '@angular/core';
import { EventDetail, EventService } from '../services/event.service';

declare const SailPoint: {
  CONTEXT_PATH: string
};

@Component({
  selector: 'app-event-full-view',
  templateUrl: './event-full-view.component.html',
  styleUrls: ['./event-full-view.component.css']
})

export class EventFullViewComponent {
  @Input() eventName!: string;
  @Input() eventData!: EventDetail[];
  isVisible = false;

  private iiqUrl: string;

  constructor(private eventService: EventService) {
    if (isDevMode()) {
      this.iiqUrl = 'http://localhost'; // use proxy
    } else {
      this.iiqUrl = SailPoint.CONTEXT_PATH;
    }
  }

  show(): void {
    console.log('show');
    this.isVisible = true;
    document.body.style.overflow = 'hidden'; // Prevent background scrolling
    if (!this.eventData || this.eventData.length === 0) {
      this.fetchEventData();
    }
  }

  close(): void {
    console.log('close');
    this.isVisible = false;
    document.body.style.overflow = ''; // Restore default scrolling
  }

  openIdentityRequest(identityRequestId: string): void {
    const url = `${this.iiqUrl}/identityRequest/identityRequest.jsf#/request/${identityRequestId}`;
    window.open(url, '_blank');
  }

  openIdentity(targetId: string): void {
    const url = `${this.iiqUrl}/define/identity/identity.jsf?id=${targetId}`;
    window.open(url, '_blank');
  }
  pageLimit: number = 15;
  pageLimitOptions: number[] = [15, 30, 50, 80, 100];
  pageNumber: number = 1;
  hasMorePages: boolean = true;
  dateFilter: string = 'today';
  dateFilterOptions = [
    { value: 'today', label: 'Today' },
    { value: 'yesterday', label: 'From Yesterday' },
    { value: 'last4days', label: 'Last 4 Days' },
    { value: 'last7days', label: 'Last 7 Days' },
    { value: 'custom', label: 'Custom' },
    { value: 'all', label: 'All' }
  ];
  showRowsDropdown = false;
  showDateDropdown = false;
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
  @ViewChild('rowsDropdown') rowsDropdownRef?: ElementRef<HTMLElement>;
  @ViewChild('dateDropdown') dateDropdownRef?: ElementRef<HTMLElement>;
  @ViewChild('statusDropdown') statusDropdownRef?: ElementRef<HTMLElement>;
  startDate: string = new Date().toISOString().split('T')[0];
  endDate: string = new Date().toISOString().split('T')[0];
  isDownloading: boolean = false;
  isPageLoading: boolean = false;
  startNo: number = 1;

  get selectedDateFilterLabel(): string {
    return this.dateFilterOptions.find(opt => opt.value === this.dateFilter)?.label || 'Today';
  }

  get selectedStatusLabel(): string {
    return this.statusOptions.find(opt => opt.value === this.statusFilter)?.label || 'All Statuses';
  }

  toggleRowsDropdown(event: MouseEvent): void {
    event.stopPropagation();
    this.showRowsDropdown = !this.showRowsDropdown;
    this.showDateDropdown = false;
    this.showStatusDropdown = false;
  }

  selectPageLimit(limit: number): void {
    this.pageLimit = limit;
    this.showRowsDropdown = false;
  }

  toggleDateDropdown(event: MouseEvent): void {
    event.stopPropagation();
    this.showDateDropdown = !this.showDateDropdown;
    this.showRowsDropdown = false;
    this.showStatusDropdown = false;
  }

  selectDateFilter(value: string): void {
    this.dateFilter = value;
    this.showDateDropdown = false;
    this.onDateFilterChange();
  }

  toggleStatusDropdown(event: MouseEvent): void {
    event.stopPropagation();
    this.showStatusDropdown = !this.showStatusDropdown;
    this.showRowsDropdown = false;
    this.showDateDropdown = false;
  }

  selectStatusFilter(value: string): void {
    this.statusFilter = value;
    this.showStatusDropdown = false;
  }

  openWithFilter(status: string, startDate: string, endDate: string): void {
    this.statusFilter = status;
    this.dateFilter = 'custom';
    this.startDate = startDate;
    this.endDate = endDate;
    this.pageNumber = 1;
    this.isVisible = true;
    document.body.style.overflow = 'hidden';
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
    if (this.rowsDropdownRef && !this.rowsDropdownRef.nativeElement.contains(target)) {
      this.showRowsDropdown = false;
    }
    if (this.dateDropdownRef && !this.dateDropdownRef.nativeElement.contains(target)) {
      this.showDateDropdown = false;
    }
    if (this.statusDropdownRef && !this.statusDropdownRef.nativeElement.contains(target)) {
      this.showStatusDropdown = false;
    }
  }

  onDateFilterChange() {
    const today = new Date();
    switch (this.dateFilter) {
      case 'today':
        this.startDate = today.toISOString().split('T')[0];
        this.endDate = today.toISOString().split('T')[0];
        break;
      case 'yesterday':
        const yesterday = new Date(today);
        yesterday.setDate(today.getDate() - 1);
        this.startDate = yesterday.toISOString().split('T')[0];
        this.endDate = yesterday.toISOString().split('T')[0];
        break;
      case 'last4days':
        const fourDaysAgo = new Date(today);
        fourDaysAgo.setDate(today.getDate() - 4);
        this.startDate = fourDaysAgo.toISOString().split('T')[0];
        this.endDate = today.toISOString().split('T')[0];
        break;
      case 'last7days':
        const sevenDaysAgo = new Date(today);
        sevenDaysAgo.setDate(today.getDate() - 7);
        this.startDate = sevenDaysAgo.toISOString().split('T')[0];
        this.endDate = today.toISOString().split('T')[0];
        break;
      case 'all':
        const infinity = new Date();
        infinity.setFullYear(1970);
        infinity.setMonth(0);
        infinity.setDate(1);
        this.startDate = infinity.toISOString().split('T')[0];
        this.endDate = today.toISOString().split('T')[0];
        break;
    }
  }

  applyFilters() {
    this.pageNumber = 1;
    console.log('Applying Filters..');
    console.log("eventName - " + this.eventName);
    console.log("pageLimit - " + this.pageLimit);
    console.log("pageNumber - " + this.pageNumber);
    console.log("startDate - " + this.startDate);
    console.log("endDate - " + this.endDate);
    this.fetchEventData();
  }

  previousPage() {
    if (this.pageNumber > 1) {
      this.pageNumber--;
      this.fetchEventData();
    }
  }

  nextPage() {
    this.pageNumber++;
    this.fetchEventData();
  }

  fetchEventData() {
    this.isPageLoading = true;
    this.eventService.getEventWithFilter(
      this.eventName,
      this.pageLimit,
      this.pageNumber,
      this.startDate,
      this.endDate,
      this.statusFilter,
      this.searchQuery
    ).subscribe({
      next: response => {
        this.eventData = response[this.eventName] || Object.values(response)[0] as EventDetail[] || [];
        this.hasMorePages = this.eventData.length === Number(this.pageLimit);
        this.startNo = ((Number(this.pageLimit) * this.pageNumber) - Number(this.pageLimit)) + 1;
      },
      error: () => {
        this.eventData = this.eventData || [];
      },
      complete: () => {
        this.isPageLoading = false;
      }
    });
  }

  downloadEvents() {
    this.isDownloading = true;
    this.eventService.getEventWithFilter(
      this.eventName,
      0,
      0,
      this.startDate,
      this.endDate,
      this.statusFilter,
      this.searchQuery
    )
      .subscribe({
        next: (data) => {
          const eventData = data[this.eventName];
          if (!eventData || eventData.length === 0) {
            alert('Data not available for selected Filters, Try different filter');
            this.isDownloading = false;
            return;
          }
          const csvContent = this.eventService.convertToCSV(eventData);
          this.eventService.downloadCSV(csvContent, `${this.eventName}_events.csv`);
          this.isDownloading = false;
        },
        error: (error) => {
          console.error('Error downloading events:', error);
          this.isDownloading = false;
        }
      });
  }
}
