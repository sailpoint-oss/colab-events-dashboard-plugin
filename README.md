<div align="center">
<h1>Events Dashboard Plugin</h1>
    <p>Provides a centralized dashboard for visualizing and monitoring IdentityIQ events and requests.</p>
   </div>
   
![Events Dashboard Plugin](docs/images/dashboard-overview.png)
___

**Requirements**
> **Supported Identity IQ version** -  9.0 or above (Apache Tomcat 10 & 11)\
> **Supported Java Version** - JDK 17 or above\
> **Supported browser** - Any Chromium or Firefox browser
___
## Installation
* Download the latest [EventsDashboardPlugin-\<version>-bin.zip](https://github.com/sailpoint-oss/colab-events-dashboard-plugin/releases/latest) & zip.sha256 from the GitHub Releases page, or build it from source. 
* [Verify downloaded Zip](#Verifying-Downloaded-Plugin-ZIP-Matches-Tagged-Source)
* Simply drag and drop the plugin ZIP to install it.

| | |
| :---: | :---: |
| ![image](docs/images/installed-zip.png) | ![image](docs/images/installed.png) |
___
## Verifying Downloaded Plugin ZIP Matches Tagged Source
Verify that downloaded plugin ZIP matches the tagged GitHub release and source code before installing:

1. **Verify the SHA-256 checksum** against the `.sha256` file published on the GitHub Release:
   ```bash
   # macOS
   shasum -a 256 -c EventsDashboardPlugin-<version>-bin.zip.sha256
   ```
   ```bash
   # Linux
   sha256sum -c EventsDashboardPlugin-<version>-bin.zip.sha256
   ```
   ```powershell
   # Windows PowerShell
   (Get-FileHash .\EventsDashboardPlugin-<version>-bin.zip -Algorithm SHA256).Hash -eq ((Get-Content .\EventsDashboardPlugin-<version>-bin.zip.sha256).Split(' ', [System.StringSplitOptions]::RemoveEmptyEntries)[0]).Trim()
   ```
___
## Configuration
* By default, the dashboard displays all events available in the system.
* Click **Configure** on the plugin in IdentityIQ to open **Events Dashboard Plugin Configuration**:
  * **Events To Display** : Restrict which lifecycle/request events appear in the dashboard search dropdown. Leave empty to display all events.
  * **Events To Display On Load** : Choose which events auto-load when a user opens the dashboard for the first time. Leave empty for a blank dashboard on first load.
  * **Hide Tables** : When checked, hides the **Recent Requests** table on each event card so only KPI metrics and charts load (users can still inspect tables via **Full View** or clicking chart bars/dots).
* Click **Save** at the bottom to apply changes.
  
  ![Events Dashboard Plugin Configuration](docs/images/plugin-configuration.png)
___
## Permisssion
* Anyone with the **System Administrator** Capability can access the dashboard
* Full dashboard access (all identities' events) can be given by assigning the **Events Dashboard Plugin Access** Capability
* Self-service access (only events where the logged-in user is the requester or requestee) can be given by assigning the **Events Dashboard Plugin Self Access** Capability

     ![image](docs/images/capabilities.png)
___
## Usage
* Navigate to the IdentityIQ home page and click the **Events Dashboard** table icon in the top-right navigation bar to open the dashboard.

  ![Nav Bar Icon](docs/images/navbar-icon.png)
* Users with **Events Dashboard Plugin Self Access** see only requests where they are the requester or requestee; users with **Events Dashboard Plugin Access** or **System Administrator** see all requests.

  ![Events Dashboard Overview](docs/images/dashboard-overview.png)

### 1. Event Search, Persistence & Refresh
* Use the searchable multi-select dropdown to add or remove one or more lifecycle/request events via chips, click **Clear all** to reset, or click **Refresh** to reload all active event cards.
* Selected events are remembered per browser in `localStorage` (falling back to **Events To Display On Load** on first visit).

  ![Events Search](docs/images/events-search.png)

### 2. Per-Event KPI Metrics & Year Filter
* Use the **Year** dropdown on each event card to switch years; only years that contain events for that event type are listed.
* The 5-card KPI strip displays:
  * **Total Events**: Total volume for the selected year, daily average, and peak day (`dd-mm-yyyy`).
  * **Success Rate**: Completion percentage and total succeeded requests.
  * **In Progress / Pending**: Combined `Pending` and `Incomplete` count plus `Stuck >24h` count. Clicking this card opens **Full View** pre-filtered to in-progress requests.
  * **Failures**: Failed request count and failure rate. Clicking this card opens **Full View** pre-filtered to `Failure` requests.
  * **Avg Completion**: Mean execution duration across completed requests in the selected year.

   ![Per Events KPI](docs/images/per-event.png)

### 3. Interactive Charts & PNG Export
* **Monthly Events** (stacked bar chart by `Success`, `Pending`, `Incomplete`, `Failure`) and **Daily Events Trend** (area/line chart with `dd-mm-yyyy` dates) are grouped in your browser's timezone so counts align with IdentityIQ timestamps.
* Click **PNG** on either chart card to download a clean card image including the chart title, event description, and graph.
* When **Hide Tables** is unchecked in plugin configuration, a **Recent Requests** table appears below the charts showing the latest 15 requests with duration, status pills, task-result copy, and direct links to Identity Request, Identity, and Task Result pages in IIQ.

| | |
| :---: | :---: |
| ![Per Events KPI](docs/images/monthly.png) | ![Per Events KPI](docs/images/yearly.png) |

### 4. Period Drilldown Modal (Click Any Bar or Dot)
* Click any month bar in **Monthly Events** or any date dot in **Daily Events Trend** to open a dedicated drilldown modal locked to that month or day.
* Adjust **Results per Page** (defaults to `15`), filter by **Status** (`All Statuses`, `Success`, `Pending`, `Incomplete`, `In Progress`, `Failure`), search by Request ID / Identity / Requester, navigate with **Previous** / **Next**, or click **Download CSV** for that period.

  ![Period Drilldown Modal](docs/images/period-drilldown-modal.png)

### 5. Full View
* Click **Full View** on an event card to search across the full request history using **Rows** (`15`–`100`), **Date Range** (`Today`, `From Yesterday`, `Last 4 Days`, `Last 7 Days`, `Custom`, `All`), **Status**, and the text **Search** box (`Request ID`, `Identity`, `Requester`).
* Click Request ID, Identity, Requester, or Task Result to open the corresponding IdentityIQ page in a new tab, hover over Task Result to view task messages, or click **Download CSV** to export all matching requests for the selected filters (ignoring the **Rows** page limit).

  ![Full View Modal](docs/images/full-view-modal.png)
___
## Building from Source
Pre-built binaries are not committed to source control. To build the plugin ZIP and its SHA-256 checksum locally, supply your IdentityIQ web application root directory (which contains `WEB-INF/lib/identityiq.jar`) via the `iiq.home` Maven property or `IIQ_HOME` environment variable:

```bash
# Install Angular dependencies once
npm --prefix pluginapp ci

# Package the plugin ZIP and generate target/EventsDashboardPlugin-<version>-bin.zip.sha256
mvn clean package -Diiq.home="/path/to/tomcat/webapps/identityiq"
```

On Windows PowerShell:
```powershell
mvn clean package "-Diiq.home=E:\SailPoint\Tomcat\webapps\ROOT"
```
___
## Feedback
* For bugs, feature enhancement requests, issues, or questions please contact me on [LinkedIn](https://www.linkedin.com/in/shandeepsrinivas/) or [c.shandeep@gmail.com](mailto:c.shandeep@gmail.com)
