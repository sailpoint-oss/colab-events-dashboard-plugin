import { Component, OnInit } from '@angular/core';
import { EventService } from './services/event.service';

const STORAGE_KEY_SELECTED_EVENTS = 'edp_selected_events';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css']
})
export class AppComponent implements OnInit {
  events: string[] = [];
  eventDetails: { [key: string]: any[] } = {};
  loadingStates: { [key: string]: boolean } = {};
  isLoading: boolean = true;
  selectedEvent: string[] = [];
  filteredEvents: string[] = [];
  searchTerm: string = '';
  showDropdown: boolean = false;
  hideTables: boolean = false;

  refreshTick: number = 0;

  constructor(private eventService: EventService) {}

  ngOnInit() {

    const headerElement = document.querySelector<HTMLElement>('#spHeaderPanelDiv');
    if (headerElement) {
      //headerElement.remove();
      headerElement.hidden = true;
    }

    this.eventService.getUniqueEvents().subscribe(response => {
      this.events = response.Events;
      this.hideTables = Boolean(response.hideTables);
      this.filteredEvents = [...this.events]; // Initialize filtered events
      
      // Initialize loading states for each event (but don't load data yet)
      this.events.forEach(event => {
        this.eventDetails[event] = []; // Initialize with empty array
        this.loadingStates[event] = false; // Set initial loading state to false
      });

      const savedEvents = this.loadSavedEvents();
      const initialEvents = savedEvents !== null
        ? savedEvents.filter(event => this.events.includes(event))
        : (Array.isArray(response.DefaultEvents)
            ? response.DefaultEvents.filter(event => this.events.includes(event))
            : []);

      initialEvents.forEach(eventName => {
        this.onEventSelected(eventName, false);
      });
      
      this.isLoading = false;
    });
  }

  private loadSavedEvents(): string[] | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_SELECTED_EVENTS);
      if (!raw) {
        return null;
      }
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  private saveSelectedEvents() {
    try {
      localStorage.setItem(STORAGE_KEY_SELECTED_EVENTS, JSON.stringify(this.selectedEvent));
    } catch {
      // ignore storage quota errors
    }
  }

  refreshAll() {
    this.refreshTick++;
    if (!this.hideTables) {
      this.selectedEvent.forEach(eventName => {
        this.loadRecentEvents(eventName);
      });
    }
  }

  private loadRecentEvents(eventName: string) {
    this.loadingStates[eventName] = true;
    this.eventService.getAllEvents(eventName, 15).subscribe({
      next: result => {
        this.eventDetails[eventName] = Object.values(result)[0] || [];
        this.loadingStates[eventName] = false;
      },
      error: () => {
        this.loadingStates[eventName] = false;
      }
    });
  }

  onEventSelected(eventName: string, persist: boolean = true) {
    const index = this.selectedEvent.indexOf(eventName);
    if (index > -1) {
      // Deselect the event
      this.selectedEvent.splice(index, 1);
      // Clear the event data when deselected
      this.eventDetails[eventName] = [];
    } else {
      // Select the event and load its data unless tables are hidden
      this.selectedEvent.push(eventName);
      if (!this.hideTables) {
        this.loadRecentEvents(eventName);
      }
    }
    if (persist) {
      this.saveSelectedEvents();
    }
  }

  isEventSelected(eventName: string): boolean {
    return this.selectedEvent.includes(eventName);
  }

  isEventLoading(eventName: string): boolean {
    return this.loadingStates[eventName] || false;
  }

  filterEvents() {
    if (!this.searchTerm) {
      this.filteredEvents = [...this.events];
      // Don't auto-close dropdown here - let click handler control it
      return;
    }
    
    const filter = this.searchTerm.toLowerCase();
    this.filteredEvents = this.events.filter(event => 
      event.toLowerCase().includes(filter)
    );
    // Don't auto-close dropdown here - let click handler control it
  }

  // Method to handle document clicks - hide dropdown if clicked outside search bar
  onDocumentClick(event: MouseEvent) {
    const target = event.target as HTMLElement;
    // Check if click is outside the search bar container
    const searchBarContainer = document.querySelector('.search-bar-container');
    if (searchBarContainer && !searchBarContainer.contains(target)) {
      this.showDropdown = false;
    }
  }

  // Method to handle search bar click - show dropdown
  onSearchBarClick(event: MouseEvent) {
    event.stopPropagation(); // Prevent event from bubbling up to document
    this.showDropdown = true;
    // If search term is empty, show all events
    if (!this.searchTerm) {
      this.filteredEvents = [...this.events];
    }
  }

  toggleEventSelection(eventName: string) {
    this.onEventSelected(eventName);
    // Close dropdown after selection for better UX
    this.showDropdown = false;
    // Clear search term
    this.searchTerm = '';
    this.filteredEvents = [...this.events];
  }

  removeEvent(eventName: string) {
    this.onEventSelected(eventName);
  }

  clearAllEvents() {
    // Create a copy to avoid modification during iteration
    const eventsToClear = [...this.selectedEvent];
    eventsToClear.forEach(event => {
      this.onEventSelected(event);
    });
  }
}
