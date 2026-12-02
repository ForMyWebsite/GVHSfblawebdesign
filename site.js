const header = document.querySelector('.site-header');
const menuToggle = header.querySelector('.menu-toggle');
header.classList.add('menu-ready');
menuToggle.hidden = false;

menuToggle.addEventListener('click', () => {
  const expanded = menuToggle.getAttribute('aria-expanded') !== 'true';
  menuToggle.setAttribute('aria-expanded', String(expanded));
  header.classList.toggle('menu-open', expanded);
});

header.addEventListener('keydown', event => {
  if (event.key === 'Escape' && header.classList.contains('menu-open')) {
    menuToggle.click();
    menuToggle.focus();
  }
});

const homeBulletin = document.querySelector('.home-bulletin');
if (homeBulletin) {
  homeBulletin.insertAdjacentHTML('beforebegin', `
    <form class="quick-search shell" role="search" action="resources.html">
      <label for="home-service-search">Search local services</label>
      <input id="home-service-search" name="q" type="search" placeholder="Try library or trash pickup" required>
      <button class="button button-primary" type="submit">Search</button>
    </form>
  `);
}

const workspace = document.querySelector('[data-section-workspace]');
if (workspace) {
  const panels = [...workspace.querySelectorAll('.section-panels > [data-section-panel]')];
  const links = [...workspace.querySelectorAll('.section-navigation a[href^="#"]')];
  const hasOrganizerFilter = new URLSearchParams(location.search).has('category');
  const defaultPanel = (hasOrganizerFilter && panels.find(panel => panel.id === 'event-sources')) || panels[0];
  let currentPanel;

  function showSection(hash) {
    const target = document.getElementById(hash.slice(1));
    const roomLink = /^#(?:room|proposal)-[\w-]+$/.test(hash);
    const destination = target?.closest('[data-section-panel]')
      || (roomLink && workspace.querySelector('#event-rooms'));
    const panel = panels.includes(destination) ? destination
      : hash && currentPanel ? currentPanel : defaultPanel;
    if (!panel || currentPanel === panel) return;

    currentPanel = panel;
    for (const item of panels) item.hidden = item !== panel;
    for (const link of links) {
      if (link.hash === '#' + panel.id) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }

    if (destination === panel) requestAnimationFrame(() => (target || panel).scrollIntoView());
  }

  showSection(location.hash);
  window.addEventListener('hashchange', () => showSection(location.hash));
  workspace.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey
        || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[href^="#"]');
    if (link) showSection(link.hash);
  });
}

const photoFolders = {
  a: 'home',
  b: 'resident-services',
  c: 'community-calendar',
  d: 'about',
  e: 'display-settings',
};
const photoExtensions = {
  a1: 'png',
  a2: 'jpeg',
  a3: 'png',
  b1: 'webp',
  b2: 'jpeg',
  b3: 'webp',
  c1: 'jpeg',
  c2: 'jpeg',
};
const photoSlots = document.querySelectorAll('.photo-slot[id^="picture-"]');
let photoDialog;

function enlargePhoto(source, caption) {
  if (!photoDialog) {
    photoDialog = document.createElement('dialog');
    photoDialog.className = 'photo-dialog';
    photoDialog.setAttribute('aria-label', 'Photo preview');
    photoDialog.innerHTML = `
      <form method="dialog"><button class="button" autofocus>Close photo</button></form>
      <figure><img alt=""><figcaption></figcaption></figure>
    `;
    document.body.append(photoDialog);
  }
  photoDialog.querySelector('img').src = source;
  photoDialog.querySelector('figcaption').textContent = caption;
  photoDialog.showModal();
}

function loadPhoto(slot) {
  const id = slot.id.slice('picture-'.length);
  const folder = photoFolders[id[0]];
  const caption = slot.querySelector('figcaption span')?.textContent.trim();
  if (!folder || !caption) return;

  const extensions = new Set([photoExtensions[id] || 'jpg', 'jpg']);
  const uppercaseId = id.toUpperCase();
  const filenames = [...extensions].flatMap(extension => [
    id + '.' + extension,
    uppercaseId + '.' + extension,
    id + '.' + extension.toUpperCase(),
    uppercaseId + '.' + extension.toUpperCase(),
  ]);
  const folderPath = 'assets/media/' + folder + '/';
  let nextFilename = 0;
  const photo = new Image();
  photo.alt = '';
  photo.decoding = 'async';
  photo.addEventListener('load', () => {
    if (typeof HTMLDialogElement === 'function') {
      const button = document.createElement('button');
      button.className = 'photo-preview';
      button.type = 'button';
      button.setAttribute('aria-label', 'Enlarge photo: ' + caption);
      button.append(photo);
      button.addEventListener('click', () => enlargePhoto(photo.src, caption));
      slot.prepend(button);
    } else {
      slot.prepend(photo);
    }
    slot.classList.add('photo-slot-filled');
  }, { once: true });
  function tryNextPhoto() {
    if (nextFilename < filenames.length) {
      photo.src = folderPath + filenames[nextFilename];
      nextFilename += 1;
    }
  }

  photo.addEventListener('error', tryNextPhoto);
  tryNextPhoto();
}

if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      loadPhoto(target);
    }
  }, { rootMargin: '350px' });
  for (const slot of photoSlots) observer.observe(slot);
} else {
  photoSlots.forEach(loadPhoto);
}

const video = document.querySelector('.hero-video');
const videoFeedback = document.querySelector('.hero-media');
if (video && videoFeedback) {
  const deviceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const preference = document.documentElement.dataset.motion;
  const shouldAutoplay = () => preference === 'autoplay'
    || (preference !== 'reduce' && !deviceMotion.matches);
  let unavailable = false;
  const sources = [...new Set([
    video.getAttribute('src'),
    'assets/media/home/home-banner.mp4',
    video.dataset.video,
  ].filter(Boolean))];
  let sourceIndex = 0;

  const status = document.createElement('p');
  status.className = 'video-status';
  status.setAttribute('role', 'status');
  status.hidden = true;
  videoFeedback.append(status);

  function showStatus(message) {
    status.textContent = message;
    status.hidden = !message;
  }

  async function startVideo() {
    if (!shouldAutoplay() || unavailable) return;
    video.autoplay = true;
    try {
      await video.play();
    } catch (error) {
      if (error.name === 'NotAllowedError') {
        showStatus('Your browser blocked the banner from starting automatically.');
      }
    }
  }

  video.addEventListener('playing', () => showStatus(''));
  video.addEventListener('error', () => {
    sourceIndex += 1;
    if (sourceIndex < sources.length) {
      video.src = sources[sourceIndex];
      if (shouldAutoplay()) startVideo();
      return;
    }
    unavailable = true;
    video.hidden = true;
    showStatus('Banner video unavailable. Use assets/media/home/home-banner.mp4 or assets/home-banner.mp4.');
  });

  function applyMotion() {
    if (shouldAutoplay()) startVideo();
    else {
      video.autoplay = false;
      video.pause();
      showStatus('Banner motion is off. To enable autoplay, use Display settings.');
    }
  }

  video.defaultMuted = true;
  video.muted = true;
  video.playsInline = true;
  video.hidden = false;
  video.autoplay = shouldAutoplay();
  video.preload = video.autoplay ? 'auto' : 'metadata';
  video.src = sources[sourceIndex];
  applyMotion();
  deviceMotion.addEventListener('change', applyMotion);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && video.paused) startVideo();
  });
}
