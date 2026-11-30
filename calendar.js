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
  const personalForm = eventCalendar.querySelector('[data-personal-form]');
  const personalTitle = personalForm.elements.namedItem('title');
  const personalTime = personalForm.elements.namedItem('time');
  const personalDetails = personalForm.elements.namedItem('details');
  const personalStatus = eventCalendar.querySelector('[data-personal-status]');
  const personalAgenda = eventCalendar.querySelector('[data-personal-agenda]');
  const personalList = eventCalendar.querySelector('[data-personal-list]');
  const personalTemplate = eventCalendar.querySelector('[data-personal-template]');
  const personalStoragePrefix = 'concord-together-personal-event:';
  const personalEvents = new Map();
  const events = [...eventCalendar.querySelector('[data-dated-list]').children].map(row => ({
    row,
    date: row.querySelector('time').dateTime,
    topic: row.dataset.eventTopic,
    title: row.querySelector('h4').textContent,
  })).sort((first, second) => first.date.localeCompare(second.date));

  const monthFormatter = new Intl.DateTimeFormat('en-US', {
    month: 'long', year: 'numeric', timeZone: 'UTC',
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

  if (!linkedEvent() && events.some(event => event.topic === requestedTopic)) {
    topic.value = requestedTopic;
  }

  function calendarDate(key) {
    return new Date(key + 'T00:00:00Z');
  }

  function readPersonalEvent(value) {
    try {
      const saved = JSON.parse(value);
      if (typeof saved?.title !== 'string' || !saved.title.trim() || saved.title.length > 80) return null;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(saved.date) || saved.date < '1900-01-01') return null;
      if (calendarDate(saved.date).toISOString().slice(0, 10) !== saved.date) return null;
      if (typeof saved.time !== 'string' || (saved.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(saved.time))) return null;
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
      .sort(([, first], [, second]) => first.date.localeCompare(second.date) || first.time.localeCompare(second.time));
  }

  function updatePersonalList() {
    const rows = document.createDocumentFragment();
    const matching = personalMonthEvents().filter(([, event]) => !selectedDay || event.date === selectedDay);
    for (const [key, event] of matching) {
      const row = personalTemplate.content.cloneNode(true);
      row.querySelector('[data-personal-title]').textContent = event.title;
      const date = row.querySelector('[data-personal-date]');
      date.dateTime = event.date;
      date.textContent = dateFormatter.format(calendarDate(event.date));
      if (event.time) {
        date.dateTime += 'T' + event.time;
        date.textContent += ' at ' + timeFormatter.format(new Date('1970-01-01T' + event.time + ':00Z')) + ' Eastern';
      }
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
    return events.filter(event => event.date.startsWith(month) && (!topic.value || event.topic === topic.value));
  }

  function updateList() {
    const matching = monthEvents().filter(event => !selectedDay || event.date === selectedDay);
    for (const event of events) {
      event.row.hidden = !matching.includes(event);
    }

    const monthTitle = monthFormatter.format(calendarDate(month + '-01'));
    const upcoming = matching.length > 0 && matching.every(event => event.date >= today);
    const archived = matching.length > 0 && matching.every(event => event.date < today);
    const listingLabel = matching.length === 1 ? 'listing' : 'listings';
    if (selectedDay) listTitle.textContent = dateFormatter.format(calendarDate(selectedDay));
    else if (upcoming) listTitle.textContent = 'Upcoming in ' + monthTitle;
    else listTitle.textContent = monthTitle + (archived ? ' archive' : ' listings');
    listStatus.textContent = matching.length
      ? matching.length + (archived ? ' past township ' : ' township ') + listingLabel
      : 'No township listings';
    clearDate.hidden = !selectedDay;
    empty.hidden = matching.length > 0;
    empty.textContent = topic.value
      ? 'No captured listings match this event type in ' + monthTitle + '.'
      : 'Check the organizer calendars below for current dates.';
    personalForm.hidden = !selectedDay;
    updatePersonalList();
  }

  function selectDay(day) {
    selectedDay = day;
    personalStatus.textContent = '';
    for (const button of days.querySelectorAll('button[data-day]')) {
      button.setAttribute('aria-pressed', String(button.dataset.day === selectedDay));
    }
    updateList();
  }

  function renderMonth() {
    const start = calendarDate(month + '-01');
    const year = start.getUTCFullYear();
    const monthIndex = start.getUTCMonth();
    const last = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
    const offset = start.getUTCDay();
    const matching = [
      ...monthEvents(),
      ...personalMonthEvents().map(([, event]) => ({ ...event, personal: true })),
    ];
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
          dayLabel.textContent = day;
          dayLabel.setAttribute('aria-controls', 'calendar-agenda');
          dayLabel.setAttribute('aria-pressed', String(selectedDay === date));
          if (date === today) dayLabel.setAttribute('aria-current', 'date');
          const visibleEvents = dayEvents.slice(0, 2);
          dayLabel.setAttribute('aria-label', [
            dateFormatter.format(calendarDate(date)),
            dayEvents.length + (dayEvents.length === 1 ? ' event' : ' events'),
            ...visibleEvents.map(event => event.personal ? 'Personal event ' + event.title : event.title),
          ].join('. '));

          if (dayEvents.length) {
            dayLabel.classList.add('month-has-events');
            for (const event of visibleEvents) {
              const title = document.createElement('span');
              title.className = 'month-event-name';
              title.textContent = event.title;
              dayLabel.append(title);
            }

            if (dayEvents.length > visibleEvents.length) {
              const more = document.createElement('span');
              more.className = 'month-event-overflow';
              more.textContent = '+' + (dayEvents.length - visibleEvents.length) + ' more';
              dayLabel.append(more);
            }
            const count = document.createElement('span');
            count.className = 'month-event-count';
            count.textContent = dayEvents.length > 9 ? '9+' : dayEvents.length;
            dayLabel.append(count);
          }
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
    personalStatus.textContent = '';
    const url = new URL(location.href);
    url.searchParams.set('month', month);
    if (topic.value) url.searchParams.set('event-topic', topic.value);
    else url.searchParams.delete('event-topic');
    if (linkedEvent()) url.hash = '';
    if (location.protocol !== 'file:') history.replaceState(null, '', url);
    renderMonth();
  }

  function refreshPersonalEvents() {
    const focusedDay = document.activeElement?.dataset?.day;
    const focusedRemove = document.activeElement?.dataset?.removePersonal;
    renderMonth();
    if (focusedDay) {
      days.querySelector('[data-day="' + focusedDay + '"]')?.focus({ preventScroll: true });
    }
    if (focusedRemove) {
      const removeButtons = [...personalList.querySelectorAll('[data-remove-personal]')];
      const sameButton = removeButtons.find(button => button.dataset.removePersonal === focusedRemove);
      (sameButton || removeButtons[0] || listTitle).focus({ preventScroll: true });
    }
  }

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
    refreshPersonalEvents();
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
    refreshPersonalEvents();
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
  days.addEventListener('click', event => {
    const button = event.target.closest('button[data-day]');
    if (button) {
      selectDay(button.dataset.day);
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
