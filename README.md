# Concord Together

Concord Together is an independent community resource website prototype for Concord Township, Delaware County, Pennsylvania. It gives residents a way to search for services, find current event calendars, and work through common tasks such as moving to the township. The site links to the organizations responsible for each service.

## Run in GitHub Codespaces

1. In GitHub, pick **Code**, open **Codespaces**, and select **Create codespace**.
2. Open a terminal in the repository and run:

   ```sh
   python3 -m http.server 8080 --bind 0.0.0.0
   ```

3. In the **Ports** tab, open port **8080** in a browser. If it is missing, choose **Forward a Port** and enter **8080**. Keep the terminal running while using the site. Press **Ctrl+C** to stop it.

The same command runs the site locally from the repository folder. Open `http://localhost:8080` on the same device. Python 3 is the only server requirement.

## Pages and interactions

| Page | Purpose |
| --- | --- |
| **Home** | Puts township meetings and community calendars near the top, with direct paths to common services and the moving checklist. |
| **Resources** | Search or filter by category, follow a provider link, or save useful resources to the current browser. |
| **Events** | Browse a dated month calendar and filter upcoming listings recorded from the township homepage. Follow organizer links for changes and dates beyond the snapshot. |
| **Township updates** | Find the township’s open space, budget, and audit announcements and the public records behind them. |
| **Government** | Connects residents with council meetings, boards, public records, and elections. |
| **Doing Business** | Helps businesses find verified contacts for permits, zoning, and registration. |
| **Resident guides** | Walks through moving, finding help, visiting parks, and participating in local government. |
| **Sources & project notes** | Documents content sources, media, project rationale, privacy, and evaluation targets. |

## Design rationale

- A resident can start with a specific search, a subject category, or a multi-step guide. Those entry points cover different levels of familiarity with the township and its services.
- A shared header, footer, typography, and keyboard focus treatment orient visitors across pages. Earth tones and serif headlines connect the civic subject to a local, park-oriented sense of place. High-contrast body text supports scanning and reading.
- Directory results give a short explanation before the official link. Calendars link to organizers so visitors can check current dates, locations, registration requirements, and closures at the source.
- Static files and browser storage allow the core interactions to work on a local server. Official links depend on connectivity.

## FBLA rubric evidence

The reference is the supplied *2026–2027 Website Design Competitive Events Guidelines*, Community Resource Website topic. The site addresses the website-related criteria. Presentation delivery and event protocols are evaluated during the event.

| Website criterion | Evidence to review |
| --- | --- |
| Planning, development, and implementation | Review the design decisions above and the design and development notes in the site. Walk through a task from its home-page entry point to the provider. |
| Features and community relevance | Search the resident directory, save a resource, choose an organizer calendar, and walk through a resident guide. |
| Visual design and accessibility | Inspect responsive layouts, heading order, keyboard focus, the skip link, and the homepage motion controls. |
| Content quality and sources | Compare guidance with linked providers and review the credits on the project notes page. |
| Cross-platform support | Repeat a task using desktop, tablet, and phone layouts. See the browser and viewport checks below. |
| Interactivity and consistency | Search, filter, save, reload, and clear the search. Check that page navigation, footers, and focus behavior are consistent across the site. |
| Metrics and terminology | Review the evaluation plan below and on the project notes page. |

## Evaluation plan

| Metric | Target and method |
| --- | --- |
| Task completion rate | At least 90% unassisted completion. Use food assistance, a public meeting calendar, and save/reopen as test tasks. Record success, first click, and errors. |
| Median time on task | At most 45 seconds per task. Report the median among completed attempts and record unfinished attempts separately in the completion rate. |
| Core Web Vitals | LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1 at the 75th percentile after deployment. Use lab results to diagnose issues and field data to assess these targets. |
| Accessibility | Zero serious or critical automated findings, with manual keyboard, zoom, contrast, and reduced-motion checks across layouts. |

Collect evidence about the test conditions, including date, browser, viewport, and whether the connection was offline, throttled, or unthrottled. Record the observed results separately from the targets above.

## Prototype verification

All eight pages loaded in Chromium at 1440 × 1000, 834 × 1112, 390 × 844, and 320 × 720 without horizontal overflow or failed local requests. To verify the interaction flows, the checks submitted the homepage search, filtered the directory and calendar by topic and date, navigated the event archive, saved and reopened a resource, and used the mobile menu and keyboard skip link. The hero was tested for muted autoplay, manual play and pause, and the still frame under reduced motion. The homepage and Government banner were also checked for scroll-driven depth and its reduced-motion fallback. With JavaScript disabled, navigation and directory listings remained readable.

Automated axe checks at 1440 and 390 pixels wide reported zero violations for the selected WCAG A and AA rules on all eight pages. These checks used viewport emulation in one browser. The evaluation targets above call for testing on physical devices and collecting field data after deployment.

## Banner media

The banner and landscape photos come from the township website as shown in the supplied November 29, 2026 screen recording. The banner animates a cropped aerial still and plays silently. The original recording stays outside the repository. Scroll-driven image movement is available in supporting browsers and disabled when reduced motion is requested. See the [media credits](about.html#media).

## Calendar and news sources

The November 29, 2026 township recording supplies the first six dated listings and three township headlines. Event times, locations, and changes come from the organizer. The calendar is a maintained snapshot, so review the official schedules before each demonstration and update the dated entries in `events.html` when verified details change.

## Offline demonstration

Download or clone the repository to the presentation device ahead of time. Start the local Python server and test the pages with the network disconnected. Keep the pages and their bundled assets together. Use the local directory, resident guides, and source references during the demo. Official links open when an Internet connection is available.
