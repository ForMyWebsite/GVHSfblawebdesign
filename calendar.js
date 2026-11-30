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
      ? matching.length + (archived ? ' past ' : ' ') + listingLabel
      : 'No listings';
    clearDate.hidden = !selectedDay;
    empty.hidden = matching.length > 0;
    empty.textContent = topic.value
      ? 'No captured listings match this event type in ' + monthTitle + '.'
      : 'No captured listings for ' + monthTitle + '. Check the organizer calendars below for current dates.';
  }

  function selectDay(day) {
    selectedDay = day;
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
    const matching = monthEvents();
    const weeks = document.createDocumentFragment();

    for (let week = 0; week < Math.ceil((offset + last) / 7); week += 1) {
      const row = document.createElement('tr');
      for (let weekday = 0; weekday < 7; weekday += 1) {
        const cell = document.createElement('td');
        const day = week * 7 + weekday - offset + 1;
        if (day >= 1 && day <= last) {
          const date = month + '-' + String(day).padStart(2, '0');
          const dayEvents = matching.filter(event => event.date === date);
          const dayLabel = document.createElement(dayEvents.length ? 'button' : 'time');
          dayLabel.className = 'month-day';
          dayLabel.textContent = day;
          if (date === today) dayLabel.setAttribute('aria-current', 'date');
          if (dayEvents.length) {
            dayLabel.type = 'button';
            dayLabel.dataset.day = date;
            dayLabel.setAttribute('aria-controls', 'calendar-agenda');
            dayLabel.setAttribute('aria-label', [
              dateFormatter.format(calendarDate(date)),
              dayEvents.length + (dayEvents.length === 1 ? ' listing' : ' listings'),
              ...dayEvents.map(event => event.title),
            ].join('. '));
            dayLabel.setAttribute('aria-pressed', String(selectedDay === date));

            for (const event of dayEvents) {
              const title = document.createElement('span');
              title.className = 'month-event-name';
              title.textContent = event.title;
              dayLabel.append(title);
            }

            const count = document.createElement('span');
            count.className = 'month-event-count';
            count.textContent = dayEvents.length;
            dayLabel.append(count);
          } else {
            dayLabel.dateTime = date;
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
    const url = new URL(location.href);
    url.searchParams.set('month', month);
    if (topic.value) url.searchParams.set('event-topic', topic.value);
    else url.searchParams.delete('event-topic');
    if (linkedEvent()) url.hash = '';
    if (location.protocol !== 'file:') history.replaceState(null, '', url);
    renderMonth();
  }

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
  picker.hidden = false;
  eventCalendar.querySelector('[data-dated-filter]').hidden = false;
  renderMonth();
}
