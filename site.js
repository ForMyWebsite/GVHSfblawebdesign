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
const videoToggle = document.querySelector('.video-toggle');
if (video && videoToggle) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const reduceMotion = () => motion.matches || document.documentElement.dataset.motion === 'reduce';
  const pauseIcon = '<path d="M9 5v14M15 5v14"/>';
  const playIcon = '<path d="M9 5v14l11-7Z"/>';
  const syncControl = () => {
    videoToggle.setAttribute('aria-label', video.paused ? 'Play banner video' : 'Pause banner video');
    videoToggle.querySelector('svg').innerHTML = video.paused ? playIcon : pauseIcon;
  };

  const status = document.createElement('p');
  status.className = 'video-status';
  status.setAttribute('role', 'status');
  status.hidden = true;
  videoToggle.before(status);

  function showStatus(message) {
    status.textContent = message;
    status.hidden = !message;
  }

  function play() {
    video.play().catch(error => {
      if (error.name === 'NotAllowedError') {
        showStatus('Your browser blocked autoplay. Select Play to start the banner.');
      }
      syncControl();
    });
  }

  video.addEventListener('playing', () => {
    showStatus('');
    syncControl();
  });
  video.addEventListener('pause', syncControl);
  video.addEventListener('error', () => {
    video.hidden = true;
    videoToggle.hidden = true;
    showStatus('Banner unavailable. Check that assets/home-banner.mp4 exists and plays in your browser.');
  });
  videoToggle.addEventListener('click', () => {
    if (video.paused) play();
    else {
      video.autoplay = false;
      video.pause();
    }
  });

  function applyMotion() {
    video.autoplay = !reduceMotion();
    if (video.autoplay) play();
    else {
      video.pause();
      showStatus('Reduced motion is on. Select Play to watch the banner.');
    }
  }

  video.defaultMuted = true;
  video.muted = true;
  video.playsInline = true;
  video.hidden = false;
  videoToggle.hidden = false;
  video.autoplay = !reduceMotion();
  video.preload = video.autoplay ? 'auto' : 'metadata';
  if (!video.hasAttribute('src')) video.src = video.dataset.video;
  applyMotion();
  motion.addEventListener('change', applyMotion);
}
