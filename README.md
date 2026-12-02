# Concord Together

Concord Together is an independent community resource website prototype for Concord Township, Delaware County, Pennsylvania. It gives residents a way to find services, plan around township events, and work through tasks such as moving to the township. Resident Services includes local guidance and contact information.

## Run in GitHub Codespaces

1. Open the same **Codespace** that contains your uploaded media.
2. Open a terminal in the repository and run:

   ```sh
   python3 server.py --port 8080
   ```

3. In the **Ports** tab, open port **8080** in a browser. If it is missing, choose **Forward a Port** and enter **8080**. Keep the terminal running while using the site. Press **Ctrl+C** to stop it.

The same command runs the site locally from the repository folder. Open `http://localhost:8080` on the same device. Python 3.11 or newer is the only server requirement. If a static server is already using port 8080, stop that server first with **Ctrl+C** in its terminal.

### Board review in a private preview

To enable board review for a demo, start the server with a reviewer key. In a Bash terminal, enter the key at the hidden prompt.

```sh
read -rsp 'Board reviewer key: ' CONCORD_BOARD_KEY
printf '\n'
export CONCORD_BOARD_KEY
python3 server.py --port 8080
```

In a separate browser profile, open the private preview address followed by `/events.html#review=YOUR_REVIEWER_KEY`. Use a URL-safe key made of letters, numbers, dashes, and underscores. The hub exchanges the key for reviewer access and clears it from the address bar. Keep that link private. In the first profile, submit a sample proposal from a date or from Event rooms. The submitter sees a labeled proposal chip on their own calendar while it is in review. Reviewers can ask questions or approve and publish the event. Open the published room, enter a display name to join, and try an announcement as the host or reviewer and a chat message as an attendee. Member numbers marked “demo” are sample values for the presentation.

The queue and rooms are shared by browsers connected to this server. Proposals and host contact information stay visible to the submitter and reviewer. The app places proposals in its review queue. Township officials receive them only if they are given access to that installation. Use a private Codespaces preview and sample contact details for the demonstration.

## Pages and interactions

| Page | Purpose |
| --- | --- |
| **Home** | Find the calendar, resident services, township updates, and local places. |
| **Resident Services** | Search and save resources, or jump to resident guides, government, business, and township updates on one page. |
| **Community Calendar** | Browse dates and event details, add private reminders, propose events, and join approved event rooms. |
| **About the Hub** | Review research sources, accessibility controls, and FBLA project evidence. |
| **Display settings** | Change the site palette, contrast, text size, and motion from any page. Settings are stored in the current browser. |

## Design rationale

- The navigation focuses on the four main pages. Resident Services groups municipal information and practical guides by task.
- Bold Archivo headings, Manrope body text, shared focus styles, and repeating content landmarks create a consistent hierarchy. Photo slots sit within related content, separate from the page titles.
- The month grid keeps private reminders separate from published events. Proposals go to a private board conversation and appear in the shared calendar after approval.
- Browser storage keeps reminders, saved resources, and display preferences on the current browser. SQLite stores shared proposals, memberships, announcements, and chat. Only members can open room conversations, and only the host or board can post announcements.

## FBLA rubric evidence

The reference is the supplied *2026–2027 Website Design Competitive Events Guidelines*, Community Resource Website topic. The site addresses the website-related criteria. Presentation delivery and event protocols are evaluated during the event.

| Website criterion | Evidence to review |
| --- | --- |
| Planning, development, and implementation | Review the design decisions above and the design and development notes in the site. Walk through a task from its home-page entry point to the provider. |
| Features and community relevance | Search and save a resource, propose a community event, review it in a second browser profile, and join the approved room. |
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

Chromium checks at 320, 390, 834, 1100, and 1440 pixels covered all five pages, sidebar navigation and direct section links, photo previews, and adding and removing events. Selected automated accessibility rules passed at 390 and 1440 pixels. The static township listings were verified with JavaScript disabled. A temporary test clip verified banner playback and reduced motion. Physical device, participant, and field testing remain evaluation targets.

## Photo and video handoff

The [photo list](PHOTO-LIST.md) describes all 12 photos and gives their exact paths. Upload them in the appropriate folder under [assets/media](assets/media). The site displays named uploads automatically.

Use `assets/media/home/home-banner.mp4` for the original clip. An existing `assets/home-banner.mp4` also works. Regular code updates leave media files in place. Keep a separate backup of media that lives only in a Codespace, especially videos too large to commit to ordinary Git.

## Calendar and news sources

The November 29, 2026 township recording supplies the first six dated listings and three township headlines. Event times, locations, and changes come from the organizer. The recorded events are a dated snapshot. Add current information through the event room or update the dated entries when independently verified.

## Offline demonstration

Download or clone the repository to the presentation device ahead of time. Start the local Python server and test the pages with the network disconnected. Keep the pages and their bundled assets together. Use the local directory, resident guides, and event rooms during the demo. Two browser profiles on the same device can share the local server without a connection to an external service.
