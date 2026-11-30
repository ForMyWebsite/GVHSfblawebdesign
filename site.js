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

const directoryFold = document.querySelector('.directory-fold');
const filters = new URLSearchParams(location.search);
if (directoryFold && ['q', 'category', 'saved'].some(key => filters.has(key))) {
  directoryFold.open = true;
}

function revealSection(hash = location.hash) {
  const section = document.getElementById(hash.slice(1));
  let opened = false;
  for (let parent = section?.parentElement; parent; parent = parent.parentElement) {
    if (parent instanceof HTMLDetailsElement && !parent.open) {
      parent.open = true;
      opened = true;
    }
  }
  if (opened) section.scrollIntoView();
}

revealSection();
window.addEventListener('hashchange', () => revealSection());
document.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (link) revealSection(link.hash);
});

const video = document.querySelector('.hero-video');
const pauseButton = document.querySelector('.video-toggle');
if (video && pauseButton) {
  const deviceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const preference = document.documentElement.dataset.motion;
  const shouldAutoplay = () => preference === 'autoplay'
    || (preference !== 'reduce' && !deviceMotion.matches);
  let pausedByVisitor = false;
  let unavailable = false;

  const status = document.createElement('p');
  status.className = 'video-status';
  status.setAttribute('role', 'status');
  status.hidden = true;
  pauseButton.before(status);

  function showStatus(message) {
    status.textContent = message;
    status.hidden = !message;
  }

  async function startVideo() {
    if (!shouldAutoplay() || pausedByVisitor || unavailable) return;
    video.autoplay = true;
    try {
      await video.play();
    } catch (error) {
      if (error.name === 'NotAllowedError') {
        showStatus('Your browser blocked the banner from starting automatically.');
      }
    }
  }

  pauseButton.setAttribute('aria-label', 'Pause banner video');
  pauseButton.querySelector('svg').innerHTML = '<path d="M9 5v14M15 5v14"/>';
  pauseButton.hidden = true;
  video.addEventListener('playing', () => {
    showStatus('');
    pauseButton.hidden = false;
  });
  video.addEventListener('pause', () => { pauseButton.hidden = true; });
  video.addEventListener('error', () => {
    unavailable = true;
    video.hidden = true;
    pauseButton.hidden = true;
    showStatus('Banner unavailable. Check that assets/home-banner.mp4 exists and plays in your browser.');
  });

  pauseButton.addEventListener('click', () => {
    pausedByVisitor = true;
    video.autoplay = false;
    video.pause();
    showStatus('Banner paused for this visit.');
    status.tabIndex = -1;
    status.focus({ preventScroll: true });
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
  if (!video.hasAttribute('src')) video.src = video.dataset.video;
  applyMotion();
  deviceMotion.addEventListener('change', applyMotion);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && video.paused) startVideo();
  });
}
