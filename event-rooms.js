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
  const channels = {
    announcement: { title: 'Announcements', description: 'Schedule changes, arrival details, and updates from the event team.' },
    chat: { title: 'General chat', description: 'Ask about the event and talk with other attendees.' },
  };
  const relatedResources = {
    'council-public-meeting': ['Government and public meetings', 'resources.html#government'],
    'noise-ordinance-hearing': ['Government and public meetings', 'resources.html#government'],
    'conditional-use-hearing': ['Government and public meetings', 'resources.html#government'],
    'winter-reading-planning': ['Library resources', 'resources.html?category=education#browse-directory'],
    'winter-trail-planning': ['Parks and trail resources', 'resources.html?category=parks#browse-directory'],
    'winter-donation-planning': ['Local support organizations', 'resources.html?category=support#browse-directory'],
    'local-history-visit-planning': ['Local parks and historic places', 'resources.html?category=parks#browse-directory'],
  };

  let overview;
  let publishedRooms;
  let ownProposals;
  let profileAction;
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
        <label>Your display name<input name="displayName" required maxlength="60" autocomplete="nickname"></label>
        <label>Group or role <small>(optional)</small><input name="affiliation" maxlength="80"></label>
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
    <dialog class="proposal-dialog profile-dialog" aria-labelledby="profile-title">
      <div class="proposal-heading">
        <h3 id="profile-title">Your room profile</h3>
        <form method="dialog"><button class="button" type="submit" aria-label="Close profile">Close</button></form>
      </div>
      <p>Your display name and optional group or role appear with your messages. A first name or nickname is enough.</p>
      <form data-profile-form>
        <label>Display name<input name="displayName" required maxlength="60" autocomplete="nickname" autofocus></label>
        <label>Group or role <small>(optional)</small><input name="affiliation" maxlength="80"></label>
        <p class="form-error" role="status" hidden></p>
        <button class="button button-primary" type="submit">Save profile</button>
      </form>
    </dialog>
  `;

  const screen = workspace.querySelector('.rooms-view');
  const alert = workspace.querySelector('.rooms-alert');
  const dialog = workspace.querySelector('.proposal-dialog');
  const profileDialog = workspace.querySelector('.profile-dialog');
  const profileForm = workspace.querySelector('[data-profile-form]');
  const profileTitle = profileDialog.querySelector('h3');
  const profileSubmit = profileForm.querySelector('[type="submit"]');
  const proposalForm = workspace.querySelector('[data-proposal-form]');
  const proposeButton = workspace.querySelector('[data-open-proposal]');
  document.body.append(dialog, profileDialog);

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
    const source = {
      'township-listing': 'Township listing',
      'organizer-listing': 'Organizer listing',
      'community-planning': 'Planning idea',
      observance: 'Observance',
    }[event.source];
    if (source) return source;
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
    const signature = JSON.stringify(overview.rooms.map(({ id, title, date, time, location, description, source }) =>
      [id, title, date, time, location, description, source]));
    if (publishedRooms !== signature) {
      document.dispatchEvent(new CustomEvent('concord:community-rooms', { detail: overview.rooms }));
      publishedRooms = signature;
    }
    const proposals = overview.proposals.filter(event => event.isOwn).map(
      ({ id, title, date, time, status, description, location }) => ({ id, title, date, time, status, description, location }),
    );
    const proposalSignature = JSON.stringify(proposals);
    if (ownProposals !== proposalSignature) {
      document.dispatchEvent(new CustomEvent('concord:community-proposals', { detail: proposals }));
      ownProposals = proposalSignature;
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

    if (active === 'proposals' && overview.session.isBoard) {
      const board = element('div', 'board-access');
      board.append(button('Exit board review', 'board-logout'));
      screen.append(board);
    }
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
    addFact(facts, 'Location', event.location || 'Location not listed');
    addFact(facts, 'Host', event.host);
    if (privateProposal) addFact(facts, 'Private contact', event.contact);
    addFact(facts, 'Accessibility and attendance', event.accessibility);
    details.append(element('h4', '', 'Event details'), facts);
    const related = relatedResources[event.id];
    if (related) {
      const link = element('a', 'text-link room-resource', related[0]);
      link.href = related[1];
      details.append(link);
    }
    return details;
  }

  function membership(event) {
    const facts = element('div', 'room-membership');
    if (event.scenarioMemberCount > 30) {
      facts.append(element('span', 'room-planning-count', event.scenarioMemberCount + ' members · Planning count'));
    }
    const count = element('span', 'room-member-count');
    updateMemberCount(count, event.memberCount);
    facts.append(count);
    return facts;
  }

  function updateMemberCount(element, count = 0) {
    if (element) element.textContent = count + (count === 1 ? ' profile joined' : ' profiles joined');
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
      const row = element('li', post.mine ? 'room-message room-message-mine' : 'room-message');
      if (post.channel !== 'announcement') {
        const initial = Array.from(post.author.trim())[0]?.toUpperCase() || '•';
        const avatar = element('span', 'message-avatar', initial);
        avatar.setAttribute('aria-hidden', 'true');
        row.append(avatar);
      }
      const bubble = element('div', 'message-bubble');
      const meta = element('div', 'message-meta');
      meta.append(element('strong', '', post.author));
      if (post.isBoard) meta.append(element('span', 'message-role', 'Board'));
      else if (post.channel === 'announcement' && !post.isGuide) meta.append(element('span', 'message-role', 'Host'));
      if (post.affiliation) meta.append(element('span', 'message-affiliation', post.affiliation));
      if (post.visibility === 'members') meta.append(element('span', 'message-role', 'Members only'));
      bubble.append(meta, element('p', '', post.text));
      if (post.createdAt) {
        const stamp = new Date(post.createdAt);
        if (!Number.isNaN(stamp.valueOf())) {
          const time = element('time', '', postTime.format(stamp));
          time.dateTime = post.createdAt;
          bubble.append(time);
        }
      }
      row.append(bubble);
      list.append(row);
    }
    if (atEnd) list.scrollTop = list.scrollHeight;
  }

  function renderDetail(route, { event, messages }) {
    const isProposal = route.type === 'proposal';
    const sameConversation = current?.route.id === route.id && current.route.type === route.type && current.channel === thread;
    const draft = sameConversation ? screen.querySelector('[name="text"]')?.value : '';
    current = { route, channel: thread, event, messages };

    const back = element('a', 'room-back', isProposal ? '← All proposals' : '← All public rooms');
    back.href = '#event-rooms';
    back.dataset.roomsBack = isProposal ? 'proposals' : 'public';

    const head = element('header', 'room-title');
    const title = element('h3', '', event.title);
    title.id = route.type + '-' + route.id;
    title.tabIndex = -1;
    head.append(element('span', 'room-status', statusLabel(event)), title);
    const titleTools = element('div', 'room-title-tools');
    if (!isProposal) {
      titleTools.append(membership(event));
      if (!event.joined) titleTools.append(button('Join event room', 'join', true));
      else titleTools.append(element('span', 'room-joined', 'Joined'));
      head.append(titleTools);
    }

    const description = element('section', 'room-overview');
    description.append(element('h4', '', 'About this event'), element('p', '', event.description));

    const columns = element('div', 'room-columns');
    const conversation = element('section', 'room-conversation');
    conversation.setAttribute('aria-label', isProposal ? 'Private board conversation' : 'Event room conversation');
    const roomHeader = element('header', 'room-conversation-heading');
    if (isProposal) {
      roomHeader.append(
        element('h4', '', 'Board conversation'),
        element('p', 'room-context', 'Visible to the submitter and board reviewers.'),
      );
      const decisionActions = element('div', 'decision-actions');
      if (overview.session.isBoard && event.status === 'pending') {
        decisionActions.append(button('Approve and publish', 'approve', true), button('Decline proposal', 'decline'));
        roomHeader.append(decisionActions);
      }
      if (event.status === 'approved') {
        const published = element('a', 'text-link', 'Open published event room');
        published.href = '#room-' + event.id;
        roomHeader.append(published);
      }
      conversation.append(roomHeader);
    } else {
      const channelControls = element('div', 'room-channels');
      channelControls.setAttribute('role', 'group');
      channelControls.setAttribute('aria-label', 'Event room channels');
      for (const [id, channel] of Object.entries(channels)) {
        const control = selectButton(channel.title, id, thread === id);
        control.setAttribute('aria-controls', 'room-channel-panel');
        channelControls.append(control);
      }
      roomHeader.append(
        element('h4', '', channels[thread].title),
        element('p', 'room-context', channels[thread].description),
      );
      conversation.append(channelControls, roomHeader);
    }

    const isAnnouncement = !isProposal && thread === 'announcement';
    const messagesList = element('ol', isAnnouncement ? 'room-messages room-announcements' : 'room-messages');
    if (!isProposal) messagesList.id = 'room-channel-panel';
    messagesList.setAttribute('aria-live', 'polite');
    messagesList.setAttribute('aria-label', isProposal ? 'Board replies' : isAnnouncement ? 'Announcements' : 'General chat');
    messagesList.tabIndex = 0;
    conversation.append(messagesList);
    if (isProposal || (event.joined && (!isAnnouncement || event.canAnnounce))) {
      if (!overview.session.hasProfile) {
        conversation.append(button('Set your display name', 'edit-profile', true));
      } else {
        const composer = element('form', 'room-composer');
        composer.dataset.messageForm = '';
        const label = isProposal ? (overview.session.isBoard ? 'Message the proposer' : 'Message the board')
          : isAnnouncement ? 'Write an announcement' : 'Write a message';
        const textLabel = element('label', '', label);
        textLabel.htmlFor = 'room-message';
        const input = element('textarea');
        input.id = 'room-message';
        input.name = 'text';
        input.maxLength = 800;
        input.rows = 3;
        input.required = true;
        input.value = draft || '';
        const visibility = element('p', 'composer-visibility', isProposal
          ? 'Only the submitter and board reviewers can read this message.'
          : 'Anyone who opens this room can read this message. Keep personal contact information private.');
        visibility.id = 'room-message-visibility';
        input.setAttribute('aria-describedby', visibility.id);
        const send = element('button', 'button button-primary', isAnnouncement ? 'Send announcement' : 'Send message');
        send.type = 'submit';
        const bottom = element('div', 'composer-footer');
        bottom.append(element('small', '', 'Messaging as ' + overview.session.displayName), send);
        composer.append(textLabel, visibility, input, bottom);
        conversation.append(composer);
      }
    } else if (!event.joined) {
      conversation.append(element('p', 'room-read-only', 'You’re reading the public channel. Join the room to send messages in General chat.'));
    } else if (isAnnouncement) {
      conversation.append(element('p', 'room-read-only', 'The event host and reviewers can post updates here.'));
    }

    columns.append(conversation, eventFacts(event, isProposal));
    screen.replaceChildren(back, head, description, columns);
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
      if (current?.route.id !== route.id) thread = 'announcement';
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
    let reviewError;
    const reviewKey = new URLSearchParams(location.hash.slice(1)).get('review');
    if (reviewKey) {
      history.replaceState(null, '', '#event-rooms');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
      try {
        await request('board', { key: reviewKey });
        active = 'proposals';
      } catch (error) {
        reviewError = error.message;
      }
    }

    try {
      await loadOverview();
      await renderRoute();
      if (reviewError) showAlert(reviewError);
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
    } else if (name === 'join' || name === 'edit-profile') {
      profileAction = name;
      fillProfileForm(profileForm);
      profileTitle.textContent = name === 'join' ? 'Join event room' : 'Set your display name';
      profileSubmit.textContent = name === 'join' ? 'Save and join' : 'Save profile';
      profileForm.querySelector('.form-error').hidden = true;
      profileDialog.showModal();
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
        else {
          const decision = name === 'approve' ? 'approved' : 'declined';
          await request(routePath(current.route) + '/decision', { decision });
        }
        await loadOverview();
        await renderRoute();
        showAlert(name === 'approve' ? 'Event approved and added to the public calendar.'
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
      fillProfileForm(proposalForm);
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
      const { displayName, affiliation, ...input } = Object.fromEntries(new FormData(proposalForm));
      overview.session = await request('profile', { displayName, affiliation });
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

  function fillProfileForm(form) {
    form.elements.displayName.value = overview?.session.hasProfile ? overview.session.displayName : '';
    form.elements.affiliation.value = overview?.session.affiliation || '';
  }

  profileForm.addEventListener('submit', async event => {
    event.preventDefault();
    const notice = profileForm.querySelector('.form-error');
    notice.hidden = true;
    profileSubmit.disabled = true;
    const route = current?.route;
    const action = profileAction;
    try {
      overview.session = await request('profile', Object.fromEntries(new FormData(profileForm)));
      if (action === 'join' && route?.type === 'room') await request(routePath(route) + '/join', {});
      profileDialog.close();
      await loadOverview();
      await renderRoute();
      showAlert(action === 'join' ? 'You joined this event room.' : 'Display name saved.');
    } catch (error) {
      notice.textContent = error.message;
      notice.hidden = false;
    } finally {
      profileSubmit.disabled = false;
    }
  });

  screen.addEventListener('submit', async event => {
    const form = event.target;
    if (!form.matches('[data-message-form]')) return;
    event.preventDefault();
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    showAlert('');
    const route = current.route;
    const path = routePath(route);
    const body = { text: form.elements.text.value };
    if (route.type === 'room') {
      body.channel = thread;
      body.visibility = 'public';
    }
    try {
      await request(path + '/messages', body);
      form.reset();
      if (location.hash === '#' + route.type + '-' + route.id) {
        const data = await request(path);
        if (location.hash !== '#' + route.type + '-' + route.id) return;
        current.messages = data.messages;
        renderMessages(data.messages);
        form.elements.text.focus({ preventScroll: true });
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
          current.event = data.event;
          updateMemberCount(screen.querySelector('.room-member-count'), data.event.memberCount);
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
