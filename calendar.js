const eventCalendar = document.querySelector('[data-event-calendar]');

if (eventCalendar) {
  const picker = eventCalendar.querySelector('[data-month-picker]');
  const monthLabel = eventCalendar.querySelector('[data-month-label]');
  const days = eventCalendar.querySelector('[data-calendar-days]');
  const listTitle = eventCalendar.querySelector('[data-dated-title]');
  const listStatus = eventCalendar.querySelector('[data-dated-status]');
  const empty = eventCalendar.querySelector('[data-dated-empty]');
  const topic = eventCalendar.querySelector('[data-dated-topic]');
  const clearDate = eventCalendar.querySelector('[data-clear-date]');
  const previousMonth = eventCalendar.querySelector('[data-previous-month]');
  const nextMonth = eventCalendar.querySelector('[data-next-month]');
  const publishedMonth = eventCalendar.querySelector('[data-published-month]');
  const dateActions = eventCalendar.querySelector('[data-date-actions]');
  const personalButton = eventCalendar.querySelector('[data-open-personal]');
  const proposalButton = eventCalendar.querySelector('[data-open-proposal]');
  const personalForm = eventCalendar.querySelector('[data-personal-form]');
  const datedList = eventCalendar.querySelector('[data-dated-list]');
  const datedTemplate = eventCalendar.querySelector('[data-dated-event-template]');
  const personalTitle = personalForm.elements.namedItem('title');
  const personalTime = personalForm.elements.namedItem('time');
  const personalDetails = personalForm.elements.namedItem('details');
  const personalStatus = eventCalendar.querySelector('[data-personal-status]');
  const personalAgenda = eventCalendar.querySelector('[data-personal-agenda]');
  const personalList = eventCalendar.querySelector('[data-personal-list]');
  const personalTemplate = eventCalendar.querySelector('[data-personal-template]');
  const personalStoragePrefix = 'concord-together-personal-event:';
  const personalEvents = new Map();
  const events = [...datedList.children].map(row => ({
    row,
    heading: row.querySelector('h4'),
    date: row.querySelector('time').dateTime,
    time: '',
    topic: row.dataset.eventTopic,
    title: row.querySelector('h4').textContent,
  })).sort((first, second) => first.date.localeCompare(second.date));

  const townshipIds = new Set(events.map(event => event.row.id));
  let communityRooms = new Map();
  let privateProposals = new Map();

  const monthFormatter = new Intl.DateTimeFormat('en-US', {
    month: 'long', year: 'numeric', timeZone: 'UTC',
  });
  const shortMonthFormatter = new Intl.DateTimeFormat('en-US', {
    month: 'short', timeZone: 'UTC',
  });
  const dateFormatter = new Intl.DateTimeFormat('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC',
  });
  const timeFormatter = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric', minute: '2-digit', timeZone: 'UTC',
  });
  const todayParts = new Intl.DateTimeFormat('en-US', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'America/New_York',
  }).formatToParts(new Date());
  const todayPart = type => todayParts.find(part => part.type === type).value;
  const today = [todayPart('year'), todayPart('month'), todayPart('day')].join('-');
  const thisMonth = today.slice(0, 7);
  const newestPublishedMonth = events.at(-1).date.slice(0, 7);

  const params = new URLSearchParams(location.search);
  const requestedMonth = params.get('month');
  const requestedTopic = params.get('event-topic');
  const linkedEvent = () => events.find(event => '#' + event.row.id === location.hash);
  const nextEvent = events.find(event => event.date >= today);
  const validMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(requestedMonth) && requestedMonth >= '1900-01';
  let month = linkedEvent()?.date.slice(0, 7)
    || (validMonth ? requestedMonth : nextEvent?.date.slice(0, 7) || thisMonth);
  let selectedDay = '';
  let keyboardDay = '';
  let personalEditorOpen = false;

  if (!linkedEvent() && events.some(event => event.topic === requestedTopic)) {
    topic.value = requestedTopic;
  }

  function calendarDate(key) {
    return new Date(key + 'T00:00:00Z');
  }

  function validDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '1900-01-01') return false;
    const date = calendarDate(value);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }

  function validTime(value) {
    return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  }

  function eventSummary(record) {
    if (!record || !validDate(record.date) || !['string', 'number'].includes(typeof record.id)) return null;
    const id = String(record.id);
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(id) || typeof record.title !== 'string' || !record.title.trim()) return null;
    return {
      id,
      date: record.date,
      title: record.title,
      time: validTime(record.time) ? record.time : '',
      description: typeof record.description === 'string' ? record.description.trim() : '',
      location: typeof record.location === 'string' ? record.location.trim() : '',
      source: record.source,
    };
  }

  function sortByDate(first, second) {
    return first.date.localeCompare(second.date) || first.time.localeCompare(second.time);
  }

  function roomLink(room, title = room.title) {
    const link = document.createElement('a');
    link.href = '#room-' + room.id;
    link.dataset.openRoom = room.id;
    link.textContent = title;
    return link;
  }

  function eventTimeLabel(time) {
    return timeFormatter.format(new Date('1970-01-01T' + time + ':00Z')) + ' Eastern';
  }

  function fillEventDate(date, event) {
    date.dateTime = event.date;
    date.textContent = dateFormatter.format(calendarDate(event.date));
    if (validTime(event.time)) {
      date.dateTime += 'T' + event.time;
      date.textContent += ' at ' + eventTimeLabel(event.time);
    }
  }

  const sourceLabels = new Map([
    ['township-listing', 'Township listing'],
    ['observance', 'Observance'],
    ['community-planning', 'Community planning'],
  ]);

  function createDatedRow(event) {
    const row = datedTemplate.content.firstElementChild.cloneNode(true);
    const date = row.querySelector('time');
    date.dateTime = event.date;
    if (event.time) date.dateTime += 'T' + event.time;
    row.querySelector('[data-event-month]').textContent = shortMonthFormatter.format(calendarDate(event.date));
    row.querySelector('[data-event-day]').textContent = Number(event.date.slice(8));
    row.querySelector('[data-event-year]').textContent = ', ' + event.date.slice(0, 4);

    const pending = event.kind === 'pending';
    let link;
    if (pending) {
      link = document.createElement('a');
      link.href = '#proposal-' + event.id;
      link.dataset.openProposalReview = event.id;
      link.textContent = event.title;
      row.querySelector('.dated-pending-badge').hidden = false;
    } else {
      link = roomLink(event);
    }
    row.querySelector('[data-event-label]').textContent = pending
      ? 'Event request'
      : sourceLabels.get(event.source) || 'Community event';
    row.querySelector('[data-event-title]').append(link);

    const description = row.querySelector('[data-event-description]');
    description.textContent = event.description;
    description.hidden = !event.description;
    const details = row.querySelector('[data-event-details]');
    details.textContent = [
      event.time ? eventTimeLabel(event.time) : '',
      event.location,
    ].filter(Boolean).join(' · ');
    details.hidden = !details.textContent;
    return row;
  }

  function updateTownshipRooms() {
    for (const event of events) {
      const room = communityRooms.get(event.row.id);
      const prior = event.heading.querySelector('a');
      if (room && !prior) event.heading.replaceChildren(roomLink(room, event.title));
      if (!room && prior) event.heading.textContent = event.title;
    }
  }

  function readPersonalEvent(value) {
    try {
      const saved = JSON.parse(value);
      if (typeof saved?.title !== 'string' || !saved.title.trim() || saved.title.length > 80) return null;
      if (!validDate(saved.date)) return null;
      if (saved.time !== '' && !validTime(saved.time)) return null;
      const details = saved.details ?? '';
      if (typeof details !== 'string' || details.length > 160) return null;
      return { date: saved.date, title: saved.title.trim(), time: saved.time, details: details.trim() };
    } catch {
      return null;
    }
  }

  function loadPersonalEvents() {
    try {
      for (const key of Object.keys(localStorage)) {
        if (!key.startsWith(personalStoragePrefix)) continue;
        const event = readPersonalEvent(localStorage.getItem(key));
        if (event) personalEvents.set(key, event);
      }
    } catch {
      personalStatus.textContent = 'Browser storage is unavailable.';
    }
  }

  function personalMonthEvents() {
    return [...personalEvents.entries()]
      .filter(([, event]) => event.date.startsWith(month))
      .sort(([, first], [, second]) => sortByDate(first, second));
  }

  function updatePersonalList() {
    const rows = document.createDocumentFragment();
    const matching = personalMonthEvents().filter(([, event]) => !selectedDay || event.date === selectedDay);
    for (const [key, event] of matching) {
      const row = personalTemplate.content.cloneNode(true);
      row.querySelector('[data-personal-title]').textContent = event.title;
      fillEventDate(row.querySelector('[data-personal-date]'), event);
      const details = row.querySelector('[data-personal-details]');
      details.textContent = event.details;
      details.hidden = !event.details;
      const remove = row.querySelector('[data-remove-personal]');
      remove.dataset.removePersonal = key;
      remove.setAttribute('aria-label', 'Remove ' + event.title);
      rows.append(row);
    }
    personalAgenda.hidden = matching.length === 0;
    personalList.replaceChildren(rows);
  }

  function monthEvents() {
    const township = events
      .filter(event => event.date.startsWith(month) && (!topic.value || event.topic === topic.value))
      .map(event => ({ ...event, kind: 'township' }));
    const community = [...communityRooms.values()]
      .filter(room => !townshipIds.has(room.id) && room.date.startsWith(month))
      .map(room => ({ ...room, kind: 'township', community: true }));
    const proposals = [...privateProposals.values()]
      .filter(proposal => !communityRooms.has(proposal.id) && proposal.date.startsWith(month))
      .map(proposal => ({ ...proposal, kind: 'pending' }));
    return [...township, ...community, ...proposals].sort(sortByDate);
  }

  function updateList() {
    const matching = monthEvents().filter(event => !selectedDay || event.date === selectedDay);
    const visible = matching.map(event => event.row || createDatedRow(event));
    const visibleRows = new Set(visible);
    const hidden = [];
    for (const event of events) {
      event.row.hidden = !visibleRows.has(event.row);
      if (event.row.hidden) hidden.push(event.row);
    }
    datedList.replaceChildren(...visible, ...hidden);

    const monthTitle = monthFormatter.format(calendarDate(month + '-01'));
    const upcoming = matching.length > 0 && matching.every(event => event.date >= today);
    const archived = matching.length > 0 && matching.every(event => event.date < today);
    const listingLabel = matching.length === 1 ? 'listing' : 'listings';
    if (selectedDay) listTitle.textContent = dateFormatter.format(calendarDate(selectedDay));
    else if (upcoming) listTitle.textContent = 'Upcoming in ' + monthTitle;
    else listTitle.textContent = monthTitle + (archived ? ' archive' : ' listings');
    const pendingCount = matching.filter(event => event.kind === 'pending').length;
    listStatus.textContent = matching.length
      ? matching.length + (archived ? ' past ' : ' ') + listingLabel
      : 'No listings';
    if (pendingCount) {
      listStatus.textContent += ' · ' + pendingCount + (pendingCount === 1 ? ' pending request' : ' pending requests');
    }
    clearDate.hidden = !selectedDay;
    empty.hidden = matching.length > 0;
    empty.textContent = topic.value
      ? 'No listings match this event type in ' + monthTitle + '.'
      : 'Use Organizer calendars to find current schedules.';
    dateActions.hidden = !selectedDay;
    proposalButton.dataset.date = selectedDay;
    personalForm.hidden = !selectedDay || !personalEditorOpen;
    personalButton.setAttribute('aria-expanded', String(!personalForm.hidden));
    updatePersonalList();
  }

  function selectDay(day) {
    if (day !== selectedDay) personalEditorOpen = false;
    selectedDay = day;
    personalStatus.textContent = '';
    for (const button of days.querySelectorAll('button[data-day]')) {
      button.setAttribute('aria-pressed', String(button.dataset.day === selectedDay));
    }
    updateList();
  }

  function appendDayEvents(dayLabel, events) {
    const regular = events.filter(event => event.kind !== 'pending');
    const spoken = regular.slice(0, 2);
    for (const event of events) {
      const chip = document.createElement('span');
      chip.className = 'month-event-chip event-chip';
      chip.dataset.kind = event.kind;
      const name = document.createElement('span');
      name.className = 'month-event-name';
      name.textContent = event.title;
      chip.append(name);
      if (event.kind === 'pending') {
        const status = document.createElement('span');
        status.className = 'month-proposal-status';
        status.textContent = 'Pending';
        chip.append(status);
      }
      dayLabel.append(chip);
    }

    const counts = [];
    for (const [kind, label, description] of [
      ['township', 'Public', 'public event'],
      ['personal', 'Mine', 'personal event'],
      ['pending', 'Pending', 'pending request'],
    ]) {
      const entries = events.filter(event => event.kind === kind);
      if (!entries.length) continue;
      const chip = document.createElement('span');
      chip.className = 'month-compact-status event-chip';
      chip.dataset.kind = kind;
      chip.textContent = label;
      counts.push(label + ', ' + entries.length + ' ' + description + (entries.length === 1 ? '' : 's'));
      if (kind === 'pending') spoken.push(entries[0]);
      if (entries.length > 1) {
        const count = document.createElement('span');
        count.className = 'month-compact-status-count';
        count.textContent = ' ' + entries.length;
        chip.append(count);
      }
      dayLabel.append(chip);
    }

    return [
      events.length + (events.length === 1 ? ' event' : ' events'),
      ...counts,
      ...spoken.map(event => {
        if (event.kind === 'pending') return 'Pending proposal ' + event.title;
        if (event.kind === 'personal') return 'Personal event ' + event.title;
        if (event.community) return 'Community event ' + event.title;
        return event.title;
      }),
    ];
  }

  function renderMonth() {
    const start = calendarDate(month + '-01');
    const year = start.getUTCFullYear();
    const monthIndex = start.getUTCMonth();
    const last = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
    const offset = start.getUTCDay();
    const matching = [
      ...monthEvents(),
      ...personalMonthEvents().map(([, event]) => ({ ...event, kind: 'personal' })),
    ];
    if (!keyboardDay.startsWith(month + '-')) {
      keyboardDay = thisMonth === month ? today : month + '-01';
    }
    const weeks = document.createDocumentFragment();

    for (let week = 0; week < Math.ceil((offset + last) / 7); week += 1) {
      const row = document.createElement('tr');
      for (let weekday = 0; weekday < 7; weekday += 1) {
        const cell = document.createElement('td');
        const day = week * 7 + weekday - offset + 1;
        if (day >= 1 && day <= last) {
          const date = month + '-' + String(day).padStart(2, '0');
          const dayEvents = matching.filter(event => event.date === date);
          const dayLabel = document.createElement('button');
          dayLabel.className = 'month-day';
          dayLabel.type = 'button';
          dayLabel.dataset.day = date;
          dayLabel.tabIndex = date === keyboardDay ? 0 : -1;
          const number = document.createElement('span');
          number.className = 'month-day-number';
          number.textContent = day;
          dayLabel.append(number);
          dayLabel.setAttribute('aria-controls', 'calendar-agenda');
          dayLabel.setAttribute('aria-pressed', String(selectedDay === date));
          if (date === today) dayLabel.setAttribute('aria-current', 'date');
          dayLabel.setAttribute('aria-label', [
            dateFormatter.format(calendarDate(date)),
            ...appendDayEvents(dayLabel, dayEvents),
          ].join('. '));
          cell.append(dayLabel);
        }
        row.append(cell);
      }
      weeks.append(row);
    }

    days.replaceChildren(weeks);
    monthLabel.textContent = monthFormatter.format(start);
    previousMonth.disabled = month === '1900-01';
    nextMonth.disabled = month === '9999-12';
    publishedMonth.hidden = month === newestPublishedMonth;
    updateList();
  }

  function setCalendar(newMonth) {
    month = newMonth;
    selectedDay = '';
    personalEditorOpen = false;
    personalStatus.textContent = '';
    const url = new URL(location.href);
    url.searchParams.set('month', month);
    if (topic.value) url.searchParams.set('event-topic', topic.value);
    else url.searchParams.delete('event-topic');
    if (linkedEvent()) url.hash = '';
    if (location.protocol !== 'file:') history.replaceState(null, '', url);
    renderMonth();
  }

  function refreshCalendar() {
    const focusedDay = document.activeElement?.dataset?.day;
    const focusedRemove = document.activeElement?.dataset?.removePersonal;
    const focusedLink = eventCalendar.contains(document.activeElement)
      ? document.activeElement?.closest('[data-open-room], [data-open-proposal-review]')?.hash : '';
    updateTownshipRooms();
    renderMonth();
    if (focusedDay) {
      days.querySelector('[data-day="' + focusedDay + '"]')?.focus({ preventScroll: true });
    }
    if (focusedRemove) {
      const removeButtons = [...personalList.querySelectorAll('[data-remove-personal]')];
      const sameButton = removeButtons.find(button => button.dataset.removePersonal === focusedRemove);
      (sameButton || removeButtons[0] || listTitle).focus({ preventScroll: true });
    }
    if (focusedLink) {
      const sameLink = [...eventCalendar.querySelectorAll('[data-open-room], [data-open-proposal-review]')]
        .find(link => link.hash === focusedLink);
      (sameLink || listTitle).focus({ preventScroll: true });
    }
  }

  document.addEventListener('concord:community-rooms', event => {
    if (!Array.isArray(event.detail)) return;
    communityRooms = new Map();
    for (const record of event.detail) {
      if (record?.status !== 'approved') continue;
      const room = eventSummary(record);
      if (!room) continue;
      communityRooms.set(room.id, room);
    }
    refreshCalendar();
  });

  document.addEventListener('concord:community-proposals', event => {
    if (!Array.isArray(event.detail)) return;
    privateProposals = new Map();
    for (const record of event.detail) {
      if (record?.status !== 'pending') continue;
      const proposal = eventSummary(record);
      if (proposal) privateProposals.set(proposal.id, proposal);
    }
    refreshCalendar();
  });

  personalButton.addEventListener('click', () => {
    personalEditorOpen = !personalEditorOpen;
    personalForm.hidden = !personalEditorOpen;
    personalButton.setAttribute('aria-expanded', String(personalEditorOpen));
    if (personalEditorOpen) personalTitle.focus();
  });

  personalTitle.addEventListener('input', () => personalTitle.setCustomValidity(''));
  personalForm.addEventListener('submit', event => {
    event.preventDefault();
    if (!selectedDay) return;
    const title = personalTitle.value.trim();
    if (!title) {
      personalTitle.setCustomValidity('Enter an event name.');
      personalTitle.reportValidity();
      return;
    }

    const entry = { date: selectedDay, title, time: personalTime.value, details: personalDetails.value.trim() };
    const serialized = JSON.stringify(entry);
    if (!readPersonalEvent(serialized)) {
      personalStatus.textContent = 'Check the event name, time, and details, then try again.';
      return;
    }

    const key = personalStoragePrefix + crypto.getRandomValues(new Uint32Array(4)).join('-');
    try {
      localStorage.setItem(key, serialized);
    } catch {
      personalStatus.textContent = 'This browser could not save the event. Your entry is still in the form.';
      return;
    }

    personalEvents.set(key, entry);
    personalForm.reset();
    renderMonth();
    personalStatus.textContent = 'Personal event saved in this browser.';
    personalTitle.focus();
  });

  personalList.addEventListener('click', event => {
    const button = event.target.closest('[data-remove-personal]');
    if (!button) return;
    const key = button.dataset.removePersonal;
    try {
      localStorage.removeItem(key);
    } catch {
      personalStatus.textContent = 'This browser could not remove the event. Try again.';
      return;
    }

    personalEvents.delete(key);
    refreshCalendar();
    personalStatus.textContent = 'Personal event removed.';
  });

  window.addEventListener('storage', event => {
    if (event.storageArea !== localStorage) return;
    if (event.key === null) {
      personalEvents.clear();
    } else {
      if (!event.key.startsWith(personalStoragePrefix)) return;
      const entry = readPersonalEvent(event.newValue);
      if (entry) personalEvents.set(event.key, entry);
      else personalEvents.delete(event.key);
    }
    refreshCalendar();
  });

  function shiftMonth(offset) {
    const date = calendarDate(month + '-01');
    date.setUTCMonth(date.getUTCMonth() + offset);
    setCalendar(date.toISOString().slice(0, 7));
  }

  previousMonth.addEventListener('click', () => shiftMonth(-1));
  nextMonth.addEventListener('click', () => shiftMonth(1));
  eventCalendar.querySelector('[data-current-month]').addEventListener('click', () => setCalendar(thisMonth));
  publishedMonth.addEventListener('click', () => {
    setCalendar(newestPublishedMonth);
    nextMonth.focus();
  });
  topic.addEventListener('change', () => setCalendar(month));
  function rememberCalendarDate(button) {
    days.querySelector('[tabindex="0"]')?.setAttribute('tabindex', '-1');
    keyboardDay = button.dataset.day;
    button.tabIndex = 0;
  }

  days.addEventListener('focusin', event => {
    const button = event.target.closest('button[data-day]');
    if (button) rememberCalendarDate(button);
  });
  const arrowOffsets = new Map([
    ['ArrowLeft', -1], ['ArrowRight', 1], ['ArrowUp', -7], ['ArrowDown', 7],
  ]);
  days.addEventListener('keydown', event => {
    const offset = arrowOffsets.get(event.key);
    const day = event.target.closest('button[data-day]');
    if (!offset || !day) return;
    event.preventDefault();
    const date = calendarDate(day.dataset.day);
    date.setUTCDate(date.getUTCDate() + offset);
    const nextDay = date.toISOString().slice(0, 10);
    if (!validDate(nextDay)) return;
    if (nextDay.slice(0, 7) !== month) {
      keyboardDay = nextDay;
      setCalendar(nextDay.slice(0, 7));
    }
    days.querySelector('[data-day="' + nextDay + '"]')?.focus();
  });
  days.addEventListener('click', event => {
    const button = event.target.closest('button[data-day]')
      || event.target.closest('td')?.querySelector('button[data-day]');
    if (button) {
      rememberCalendarDate(button);
      selectDay(keyboardDay);
      listTitle.focus();
    }
  });
  clearDate.addEventListener('click', () => {
    const activeDay = days.querySelector('[aria-pressed="true"]');
    selectDay('');
    activeDay?.focus();
  });
  window.addEventListener('hashchange', () => {
    const event = linkedEvent();
    if (!event) return;
    month = event.date.slice(0, 7);
    topic.value = '';
    selectedDay = '';
    personalEditorOpen = false;
    renderMonth();
    event.row.scrollIntoView();
    event.row.focus({ preventScroll: true });
  });

  publishedMonth.textContent = 'Show ' + monthFormatter.format(calendarDate(newestPublishedMonth + '-01'));
  loadPersonalEvents();
  picker.hidden = false;
  eventCalendar.querySelector('[data-dated-filter]').hidden = false;
  renderMonth();
}
