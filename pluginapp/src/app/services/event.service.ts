import { Injectable, isDevMode } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment.development';

interface UniqueEvents {
  Events: string[];
  DefaultEvents: string[];
  hideTables?: boolean;
}

export interface EventDetail {
  targetName: string;
  createdDate: string;
  endDate: string;
  durationMs?: string;
  uniqueHash: string;
  taskResultId: string;
  targetDisplayName: string;
  targetId: string;
  requesterDisplayName: string;
  requesterId: string;
  identityRequestId: string;
  type: string;
  identityRequestCompletionStatusString: string;
  taskResultName: string;
  taskResultStatus: string;
  taskResultMessage?: string;
}

export interface EventExecutionMetrics {
  avgDurationMs: number;
  completedCount: number;
  stuckPendingCount: number;
}

interface Events {
  [key: string]: EventDetail[];
}

declare const PluginHelper: {
  getCsrfToken: Function
  getPluginRestUrl: Function
  getCurrentUsername: Function
};

declare const SailPoint: {
  CONTEXT_PATH: string
};

@Injectable({
  providedIn: 'root'
})

export class EventService {
  private headers!: HttpHeaders;
  private iiqUrl: string;
  private pluginUrl: any;
  private token: any;
  private username: string;

  constructor(private http: HttpClient) { 
    if (isDevMode()) {
      console.log("DEV mode");
      this.iiqUrl = '/identityiq'; // use proxy
      this.pluginUrl = '/plugin/rest/EventsDashboardPlugin';
      this.username = environment.username;
      let encoded = btoa(environment.username + ':' + environment.password);
      this.headers = new HttpHeaders({
        "Authorization": "Basic " + encoded,
        "Content-Type": "application/json",
        'Referrer-Policy': 'no-referrer'
      })
    } else {
      console.log("Prod mode?");
      this.pluginUrl = PluginHelper.getPluginRestUrl('EventsDashboardPlugin');
      this.username = PluginHelper.getCurrentUsername();
      this.iiqUrl = "";
      this.token = PluginHelper.getCsrfToken();
      this.headers = new HttpHeaders({
        "X-XSRF-TOKEN": this.token,
        "Content-Type": "application/json"
      })
    }
  }

  getUniqueEvents(): Observable<UniqueEvents> {
    return this.http.get<UniqueEvents>(this.iiqUrl + this.pluginUrl + '/getUniqueEvents', { headers: this.headers });
  }

  getBrowserTimeZone(): string {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
      return 'UTC';
    }
  }

  getEventYears(eventName: string): Observable<number[]> {
    return this.http.get<number[]>(this.iiqUrl + this.pluginUrl + '/getEventYears', {
      headers: this.headers,
      params: { event: eventName, timeZone: this.getBrowserTimeZone() }
    });
  }

  getAllEvents(eventName?: string, limit?: number): Observable<Events> {
    let params: { [key: string]: string } = {};
    if (eventName) params['event'] = eventName;
    if (limit) params['limit'] = limit.toString();

    return this.http.get<Events>(this.iiqUrl + this.pluginUrl + '/getAllEvents', { 
      headers: this.headers,
      params: params
    });
  }

  getEventWithFilter(
    eventName: string,
    pageLimit: number,
    pageNumber: number,
    startDate: string,
    endDate: string,
    status?: string,
    search?: string
  ): Observable<Events> {
    let params: { [key: string]: string } = {
      event: eventName,
      limit: pageLimit.toString(),
      page: pageNumber.toString(),
      startDate: startDate,
      endDate: endDate,
      timeZone: this.getBrowserTimeZone()
    };
    if (status && status !== 'ALL') {
      params['status'] = status;
    }
    if (search && search.trim()) {
      params['search'] = search.trim();
    }
    return this.http.get<Events>(this.iiqUrl + this.pluginUrl + '/getEventWithFilter', { 
      headers: this.headers,
      params: params
    });
  }

  getEventMetrics(eventName: string, year: number): Observable<EventExecutionMetrics> {
    return this.http.get<EventExecutionMetrics>(this.iiqUrl + this.pluginUrl + '/getEventMetrics', {
      headers: this.headers,
      params: {
        event: eventName,
        year: year.toString(),
        timeZone: this.getBrowserTimeZone()
      }
    });
  }

  getIiqBaseUrl(): string {
    return isDevMode() ? 'http://sp.com:8080' : SailPoint.CONTEXT_PATH;
  }

  openTaskResult(taskResultId: string): void {
    if (!taskResultId) {
      return;
    }
    window.open(`${this.getIiqBaseUrl()}/monitor/tasks/renderResults.jsf?TaskResultId=${taskResultId}`, '_blank');
  }

  formatDuration(msInput: string | number | undefined): string {
    if (msInput === undefined || msInput === null || msInput === '') {
      return '—';
    }
    const ms = Number(msInput);
    if (isNaN(ms) || ms < 0) {
      return '—';
    }
    if (ms < 1000) {
      return `${Math.round(ms)}ms`;
    }
    const totalSec = Math.round(ms / 1000);
    if (totalSec < 60) {
      return `${totalSec}s`;
    }
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    if (mins < 60) {
      return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
    }
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
  }

  getEventsCountPerDayForAYear(eventName: string, year: number): Observable<any> {
    let params: { [key: string]: string } = {
      event: eventName,
      year: year.toString(),
      timeZone: this.getBrowserTimeZone()
    };
    return this.http.get<any>(this.iiqUrl + this.pluginUrl + '/getEventsCountPerDayForAYear', {
      headers: this.headers,
      params: params
    });
  }

  getEventsCountPerDayForAMonth(eventName: string, year: number, month: number): Observable<any> {
    let params: { [key: string]: string } = {
      event: eventName,
      year: year.toString(),
      month: month.toString(),
      timeZone: this.getBrowserTimeZone()
    };
    return this.http.get<any>(this.iiqUrl + this.pluginUrl + '/getEventsCountPerDayForAMonth', {
      headers: this.headers,
      params: params
    });
  }

  convertToCSV(data: EventDetail[]): string {
    const headers = ['S.No', 'Identity Request ID', 'Identity Name', 'Identity Display Name', 'Requester', 'Identity Request Status', 'Task Result Name', 'Task Result Status', 'Created Date', 'Completed Date'];
    const rows = data.map((item, index) => [
      index+1,
      item.identityRequestId.toString(),
      item.targetName.toString(),
      item.targetDisplayName,
      item.requesterDisplayName,
      item.identityRequestCompletionStatusString,
      item.taskResultName,
      item.taskResultStatus,
      item.createdDate,
      item.endDate
    ]);
    return [headers.join(','), ...rows.map(row => row.join(','))].join('\n');
  }

  downloadCSV(csvContent: string, fileName: string): void {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    if (link.download !== undefined) {
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', fileName);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  }
}