(() => {
  const workspace = document.querySelector('[data-community-rooms]');
  if (!workspace) return;

  const formatter = new Intl.DateTimeFormat('en-US', {
    weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  });
  const postTime = new Intl.DateTimeFormat('en-US', {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
    timeZone: 'America/New_York',
  });
  const shortDate = new Intl.DateTimeFormat('en-US', {
    month: 'short', day: 'numeric', timeZone: 'UTC',
  });
  const clockTime = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric', minute: '2-digit', timeZone: 'UTC',
  });

  let overview;
  let publishedRooms;
  let active = 'public';
  let thread = 'announcement';
  let current;
  let hasServer = true;

  workspace.innerHTML = `
    <div class="rooms-heading">
      <div>
        <h2>Event rooms</h2>
        <p>Follow event updates, talk with attendees, or submit an event for review.</p>
      </div>
      <button class="button button-primary" type="button" data-open-proposal>Propose an event</button>
    </div>
    <p class="rooms-alert" role="status" hidden></p>
    <div class="rooms-view"></div>
    <dialog class="proposal-dialog" aria-labelledby="proposal-title">
      <div class="proposal-heading">
        <h3 id="proposal-title">Propose a community event</h3>
        <form method="dialog"><button class="button" type="submit" aria-label="Close proposal">Close</button></form>
      </div>
      <p>The board can ask questions in a private conversation before it decides whether to publish your event.</p>
      <form data-proposal-form>
        <label class="proposal-wide">Event name<input name="title" required maxlength="100" autofocus></label>
        <label>Date<input name="date" type="date" required></label>
        <div class="proposal-times">
          <label>Start time<input name="time" type="time" required></label>
          <label>End time <small>(optional)</small><input name="endTime" type="time"></label>
        </div>
        <label>Location<input name="location" required maxlength="120"></label>
        <label>Host or organization<input name="host" required maxlength="100"></label>
        <label class="proposal-wide">Organization email or phone
          <input name="contact" required maxlength="120" aria-describedby="private-contact-note">
          <small id="private-contact-note">Only you and the board can see this. Use the host’s public contact information.</small>
        </label>
        <label class="proposal-wide">Event description<textarea name="description" required maxlength="1200" rows="4"></textarea></label>
        <label class="proposal-wide">Accessibility or attendance details <small>(optional)</small>
          <textarea name="accessibility" maxlength="300" rows="2"></textarea>
        </label>
        <p class="form-error proposal-wide" role="status" hidden></p>
        <button class="button button-primary" type="submit">Send for review</button>
      </form>
    </dialog>
  `;

  const screen = workspace.querySelector('.rooms-view');
  const alert = workspace.querySelector('.rooms-alert');
  const dialog = workspace.querySelector('.proposal-dialog');
  const proposalForm = workspace.querySelector('[data-proposal-form]');
  const proposeButton = workspace.querySelector('[data-open-proposal]');
  document.body.append(dialog);

  function element(tag, className = '', text = '') {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function button(label, action, primary = false) {
    const node = element('button', primary ? 'button button-primary' : 'button', label);
    node.type = 'button';
    node.dataset.roomAction = action;
    return node;
  }

  function selectButton(label, action, selected) {
    const node = button(label, action);
    node.setAttribute('aria-pressed', String(selected));
    return node;
  }

  function statusLabel(event) {
    if (event.source === 'township-listing') return 'Township listing';
    return { pending: 'In review', approved: 'Approved', declined: 'Declined' }[event.status] || '';
  }

  async function request(path, body) {
    let response;
    try {
      response = await fetch('/api/' + path, {
        credentials: 'same-origin',
        ...(body === undefined ? {} : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
      });
    } catch {
      throw new Error('The event rooms server is unavailable. Try again when it reconnects.');
    }
    if (!response.headers.get('Content-Type')?.includes('application/json')) {
      throw new Error('Start the Concord Together server to use event rooms.');
    }
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'The request could not be completed.');
    return data;
  }

  function showAlert(text = '') {
    alert.textContent = text;
    alert.hidden = !text;
  }

  function today() {
    const parts = new Intl.DateTimeFormat('en-US', {
      year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'America/New_York',
    }).formatToParts();
    const get = key => parts.find(part => part.type === key).value;
    return [get('year'), get('month'), get('day')].join('-');
  }

  function parseRoute() {
    const match = location.hash.match(/^#(room|proposal)-([\w-]+)$/);
    return match ? { type: match[1], id: match[2] } : null;
  }

  function routePath(route) {
    return (route.type === 'room' ? 'rooms/' : 'proposals/') + encodeURIComponent(route.id);
  }

  async function loadOverview() {
    overview = await request('community');
    const signature = JSON.stringify(overview.rooms.map(({ id, title, date, time }) => [id, title, date, time]));
    if (publishedRooms !== signature) {
      document.dispatchEvent(new CustomEvent('concord:community-rooms', { detail: overview.rooms }));
      publishedRooms = signature;
    }
    const boardActive = overview.session.isBoard;
    proposeButton.hidden = boardActive;
    document.querySelectorAll('#upcoming [data-open-proposal]').forEach(control => {
      control.hidden = boardActive;
    });
    hasServer = true;
  }

  function roomIndex(list) {
    list.replaceChildren();
    const records = active === 'public' ? overview.rooms : overview.proposals;
    if (!records.length) {
      list.append(element('li', 'rooms-empty', active === 'public'
        ? 'Public rooms appear here after approval.'
        : overview.session.isBoard ? 'There are no proposals to review.' : 'You have no proposals yet.'));
      return;
    }
    for (const event of records) {
      const row = element('li', 'room-row');
      const link = element('a', 'room-row-link');
      link.href = '#' + (active === 'public' ? 'room-' : 'proposal-') + event.id;
      const date = element('time', 'room-row-date', shortDate.format(new Date(event.date + 'T00:00:00Z')));
      date.dateTime = event.date;
      const details = element('div', 'room-row-description');
      details.append(element('strong', '', event.title));
      if (event.location) details.append(element('span', '', event.location));
      link.append(date, details, element('small', 'room-status', active === 'public' && event.joined ? 'Joined' : statusLabel(event)));
      row.append(link);
      list.append(row);
    }
  }

  function renderIndex() {
    current = null;
    screen.replaceChildren();
    if (!overview) {
      screen.append(button('Try again', 'retry', true));
      return;
    }
    const tabs = element('div', 'room-tabs');
    tabs.setAttribute('aria-label', 'Event room lists');
    tabs.setAttribute('role', 'group');
    tabs.append(
      selectButton('Public rooms', 'list-public', active === 'public'),
      selectButton(overview.session.isBoard ? 'Review queue' : 'My proposals', 'list-proposals', active === 'proposals'),
    );
    const list = element('ul', 'room-list');
    roomIndex(list);
    screen.append(tabs, list);

    if (active !== 'proposals') return;
    const board = element('div', 'board-access');
    if (overview.session.isBoard) {
      board.append(element('p', '', 'Board review is active in this browser.'), button('Exit board review', 'board-logout'));
    } else {
      board.innerHTML = `
        <form data-board-form>
          <label for="board-key">Board reviewer key</label>
          <div class="board-key-row">
            <input type="password" id="board-key" name="key" required maxlength="160" autocomplete="off">
            <button class="button" type="submit">Open review queue</button>
          </div>
          <p class="form-error" role="status" hidden></p>
        </form>
      `;
    }
    screen.append(board);
  }

  function addFact(list, label, value) {
    if (!value) return;
    const item = element('div');
    item.append(element('dt', '', label), element('dd', '', value));
    list.append(item);
  }

  function eventFacts(event, privateProposal) {
    const details = element('aside', 'room-facts');
    const facts = element('dl');
    const fullDate = formatter.format(new Date(event.date + 'T00:00:00Z'));
    const time = value => clockTime.format(new Date('2000-01-01T' + value + ':00Z'));
    addFact(facts, 'Date', fullDate);
    if (event.time) addFact(facts, 'Time', time(event.time) + (event.endTime ? ' – ' + time(event.endTime) : '') + ' Eastern');
    addFact(facts, 'Location', event.location);
    addFact(facts, 'Host', event.host);
    if (privateProposal) addFact(facts, 'Private contact', event.contact);
    addFact(facts, 'Accessibility and attendance', event.accessibility);
    details.append(element('h4', '', 'Event details'), facts);
    if (event.description) details.append(element('p', 'room-description', event.description));
    return details;
  }

  function renderMessages(messages) {
    const list = screen.querySelector('.room-messages');
    if (!list) return;
    const filtered = current.route.type === 'proposal' ? messages : messages.filter(post => post.channel === thread);
    const signature = JSON.stringify(filtered);
    if (list.dataset.signature === signature) return;
    const atEnd = list.scrollHeight - list.clientHeight - list.scrollTop < 24;
    list.dataset.signature = signature;
    list.replaceChildren();
    if (!filtered.length) {
      const message = current.route.type === 'proposal' ? 'No replies yet. Questions and decisions will appear here.'
        : thread === 'announcement' ? 'No announcements yet.' : 'No discussion posts yet.';
      list.append(element('li', 'rooms-empty', message));
      return;
    }
    for (const post of filtered) {
      const row = element('li', 'room-message');
      const meta = element('div', 'message-meta');
      const stamp = new Date(post.createdAt);
      const time = element('time', '', Number.isNaN(stamp.valueOf()) ? '' : postTime.format(stamp));
      time.dateTime = post.createdAt;
      meta.append(element('strong', '', post.author));
      if (post.isBoard) meta.append(element('span', 'message-role', 'Board'));
      meta.append(time);
      row.append(meta, element('p', '', post.text));
      list.append(row);
    }
    if (atEnd) list.scrollTop = list.scrollHeight;
  }

  function renderDetail(route, data) {
    const isProposal = route.type === 'proposal';
    const sameConversation = current?.route.id === route.id && current.route.type === route.type && current.channel === thread;
    const draft = sameConversation ? screen.querySelector('[name="text"]')?.value : '';
    current = { route, channel: thread, ...data };
    const { event, messages } = data;

    const back = element('a', 'room-back', isProposal ? '← All proposals' : '← All public rooms');
    back.href = '#event-rooms';
    back.dataset.roomsBack = isProposal ? 'proposals' : 'public';

    const head = element('header', 'room-title');
    const title = element('h3', '', event.title);
    title.id = route.type + '-' + route.id;
    title.tabIndex = -1;
    head.append(element('span', 'room-status', statusLabel(event)), title);

    const columns = element('div', 'room-columns');
    columns.append(eventFacts(event, isProposal));
    const conversation = element('section', 'room-conversation');
    conversation.setAttribute('aria-label', isProposal ? 'Private board conversation' : 'Event room conversation');
    if (isProposal) {
      conversation.append(element('h4', '', 'Board conversation'));
      conversation.append(element('p', 'room-context', 'Visible to the submitter and board reviewers.'));
      const decisionActions = element('div', 'decision-actions');
      if (overview.session.isBoard && event.status === 'pending') {
        decisionActions.append(button('Approve and publish', 'approve', true), button('Decline proposal', 'decline'));
        conversation.append(decisionActions);
      }
      if (event.status === 'approved') {
        const published = element('a', 'text-link', 'Open published event room');
        published.href = '#room-' + event.id;
        conversation.append(published);
      }
    } else if (!event.joined) {
      conversation.append(
        element('h4', '', 'Join the event room'),
        element('p', 'room-context', 'Join to read announcements and talk with others who are interested in this event.'),
        button('Join event room', 'join', true),
      );
    } else {
      const channels = element('div', 'room-tabs room-channels');
      channels.setAttribute('role', 'group');
      channels.setAttribute('aria-label', 'Event room channels');
      channels.append(
        selectButton('Announcements', 'announcement', thread === 'announcement'),
        selectButton('General chat', 'chat', thread === 'chat'),
      );
      conversation.append(channels);
    }

    if (isProposal || event.joined) {
      const messagesList = element('ol', 'room-messages');
      messagesList.setAttribute('aria-live', 'polite');
      conversation.append(messagesList);
      if (isProposal || thread === 'chat' || event.canAnnounce) {
        const composer = element('form', 'room-composer');
        composer.dataset.messageForm = '';
        const label = isProposal ? 'Message the board or submitter'
          : thread === 'announcement' ? 'Write an announcement' : 'Write a message';
        const textLabel = element('label', '', label);
        textLabel.htmlFor = 'room-message';
        const input = element('textarea');
        input.id = 'room-message';
        input.name = 'text';
        input.maxLength = 800;
        input.rows = 3;
        input.required = true;
        input.value = draft || '';
        const send = element('button', 'button button-primary', thread === 'announcement' && !isProposal ? 'Post announcement' : 'Send message');
        send.type = 'submit';
        const bottom = element('div', 'composer-footer');
        bottom.append(element('small', '', 'Posting as ' + overview.session.displayName), send);
        composer.append(textLabel, input, bottom);
        conversation.append(composer);
      }
    }

    columns.append(conversation);
    screen.replaceChildren(back, head, columns);
    renderMessages(messages);
  }

  async function renderRoute() {
    if (!overview) {
      renderIndex();
      return;
    }
    const requested = location.hash;
    const route = parseRoute();
    if (!route) {
      renderIndex();
      return;
    }
    try {
      const data = await request(routePath(route));
      if (requested !== location.hash) return;
      renderDetail(route, data);
      document.getElementById(route.type + '-' + route.id)?.focus({ preventScroll: true });
    } catch (error) {
      if (requested !== location.hash) return;
      showAlert(error.message);
      renderIndex();
    }
  }

  async function initialize() {
    showAlert('');
    try {
      await loadOverview();
      await renderRoute();
    } catch (error) {
      hasServer = false;
      showAlert(error.message);
      renderIndex();
    }
  }

  async function action(name, control) {
    showAlert('');
    if (name.startsWith('list-')) {
      active = name.slice(5);
      renderIndex();
      screen.querySelector('[aria-pressed="true"]')?.focus();
    } else if (name === 'retry') {
      await initialize();
    } else if (name === 'announcement' || name === 'chat') {
      if (thread !== name) {
        thread = name;
        renderDetail(current.route, current);
        screen.querySelector('.room-channels [aria-pressed="true"]')?.focus();
      }
    } else {
      control.disabled = true;
      try {
        if (name === 'board-logout') await request('board/logout', {});
        else if (name === 'join') await request(routePath(current.route) + '/join', {});
        else {
          const decision = name === 'approve' ? 'approved' : 'declined';
          await request(routePath(current.route) + '/decision', { decision });
        }
        await loadOverview();
        await renderRoute();
        showAlert(name === 'join' ? 'You joined this event room.'
          : name === 'approve' ? 'Event approved and added to the public calendar.'
          : name === 'decline' ? 'Proposal declined.' : 'You exited board review.');
      } catch (error) {
        showAlert(error.message);
      } finally {
        control.disabled = false;
      }
    }
  }

  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-open-proposal]');
    if (trigger) {
      if (overview?.session.isBoard) return;
      if (!hasServer) {
        location.hash = 'event-rooms';
        showAlert('Start the Concord Together server to submit proposals.');
        return;
      }
      const error = proposalForm.querySelector('.form-error');
      error.hidden = true;
      proposalForm.elements.date.value = trigger.dataset.date || today();
      dialog.showModal();
    }
    const roomBack = event.target.closest('[data-rooms-back]');
    if (roomBack) active = roomBack.dataset.roomsBack;
    const control = event.target.closest('[data-room-action]');
    if (control) action(control.dataset.roomAction, control);
  });

  proposalForm.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = proposalForm.querySelector('[type="submit"]');
    const notice = proposalForm.querySelector('.form-error');
    submit.disabled = true;
    notice.hidden = true;
    try {
      const input = Object.fromEntries(new FormData(proposalForm));
      const { event: saved } = await request('proposals', input);
      dialog.close();
      proposalForm.reset();
      active = 'proposals';
      location.hash = 'proposal-' + saved.id;
      showAlert('Proposal sent for review.');
      await loadOverview();
    } catch (error) {
      if (dialog.open) {
        notice.textContent = error.message;
        notice.hidden = false;
      } else showAlert(error.message);
    } finally {
      submit.disabled = false;
    }
  });

  screen.addEventListener('submit', async event => {
    const form = event.target;
    if (!form.matches('[data-board-form], [data-message-form]')) return;
    event.preventDefault();
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    showAlert('');
    try {
      if (form.matches('[data-board-form]')) {
        await request('board', { key: form.elements.key.value });
        await loadOverview();
        renderIndex();
        showAlert('Board review is active.');
      } else {
        const route = current.route;
        const path = routePath(route);
        const body = { text: form.elements.text.value };
        if (route.type === 'room') body.channel = thread;
        await request(path + '/messages', body);
        form.reset();
        if (location.hash === '#' + route.type + '-' + route.id) {
          const data = await request(path);
          current.messages = data.messages;
          renderMessages(data.messages);
        }
      }
    } catch (error) {
      showAlert(error.message);
    } finally {
      submit.disabled = false;
    }
  });

  window.addEventListener('hashchange', () => {
    if (!location.hash.startsWith('#room-')) thread = 'announcement';
    renderRoute();
  });

  // Update messages without rebuilding the composer or interrupting a draft.
  let refreshing = false;
  setInterval(async () => {
    if (document.hidden || !overview || refreshing) return;
    refreshing = true;
    const requested = location.hash;
    try {
      await loadOverview();
      const route = parseRoute();
      if (requested !== location.hash) return;
      if (route && current?.route.id === route.id) {
        const data = await request(routePath(route));
        if (requested !== location.hash) return;
        const before = current.event;
        if (data.event.status !== before.status || data.event.joined !== before.joined
            || data.event.canAnnounce !== before.canAnnounce) renderDetail(route, data);
        else {
          current.messages = data.messages;
          renderMessages(data.messages);
        }
      } else {
        const list = screen.querySelector('.room-list');
        if (list && !list.contains(document.activeElement)) roomIndex(list);
      }
    } catch {
      // Keep the last successful view while the connection is unavailable.
    } finally {
      refreshing = false;
    }
  }, 6000);

  initialize();
})();
