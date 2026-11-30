# Concord Together

Concord Together is an independent community resource website prototype for Concord Township, Delaware County, Pennsylvania. It gives residents a way to find services, plan around township events, and work through tasks such as moving to the township. The site links to the organizations responsible for each service.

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
| **Home** | Find the calendar, resident services, township updates, and local places. |
| **Resident Services** | Search and save resources, or jump to resident guides, government, business, and township updates on one page. |
| **Community Calendar** | Browse the monthly township listings, choose a date, and add or remove personal events stored in this browser. |
| **About the Hub** | Review research sources, accessibility controls, and FBLA project evidence. |
| **Display settings** | Change the site palette, contrast, text size, and motion from any page. Settings are stored in the current browser. |

## Design rationale

- The navigation focuses on the four main pages. Resident Services groups municipal information and practical guides by task.
- Bold Archivo headings, Manrope body text, shared focus styles, and repeating content landmarks create a consistent hierarchy. Photo slots sit within related content, separate from the page titles.
- The month grid distinguishes verified township listings from personal entries. A visitor can add an event without publishing it to a shared calendar.
- The static site supports offline practice. The calendar, filters, saved resources, and display settings use the browser. Official provider links require an internet connection.

## FBLA rubric evidence

The reference is the supplied *2026–2027 Website Design Competitive Events Guidelines*, Community Resource Website topic. The site addresses the website-related criteria. Presentation delivery and event protocols are evaluated during the event.

| Website criterion | Evidence to review |
| --- | --- |
| Planning, development, and implementation | Review the design decisions above and the design and development notes in the site. Walk through a task from its home-page entry point to the provider. |
| Features and community relevance | Search and save a resource, find a public meeting, add a personal calendar event, and use a resident guide. |
| Visual design and accessibility | Inspect responsive layouts, heading order, keyboard focus, the skip link, and the palette, contrast, text size, and motion controls. |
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

Chromium checks at 320, 390, 834, 1100, and 1440 pixels covered all five pages, saved display preferences, and adding and removing events. Selected automated accessibility rules passed at 390 and 1440 pixels. The static township listings were verified with JavaScript disabled. A temporary test clip verified banner playback and reduced motion. Physical device, participant, and field testing remain evaluation targets.

## Photo and video handoff

The [photo list](PHOTO-LIST.md) gives each slot an ID and location or subject. Send new photos as separate files with the matching ID.

The homepage banner displays the page title and service links while the exact clip is pending. To add the clip after transfer, place it at `assets/home-banner.mp4` and remove the `hidden` attribute from the video element in `index.html`. Video is muted by default and its decorative scroll movement follows the device and site motion preferences. The initial color background also works without video.

## Calendar and news sources

The November 29, 2026 township recording supplies the first six dated listings and three township headlines. Event times, locations, and changes come from the organizer. The calendar is a maintained snapshot, so review the official schedules before each demonstration and update the dated entries in `events.html` when verified details change.

## Offline demonstration

Download or clone the repository to the presentation device ahead of time. Start the local Python server and test the pages with the network disconnected. Keep the pages and their bundled assets together. Use the local directory, resident guides, and source references during the demo. Official links open when an Internet connection is available.
