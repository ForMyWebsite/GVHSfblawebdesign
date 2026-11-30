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

  const play = () => {
    video.defaultMuted = true;
    video.muted = true;
    if (!video.hasAttribute('src')) video.src = video.dataset.video;
    video.play().catch(syncControl);
  };

  video.addEventListener('playing', syncControl);
  video.addEventListener('pause', syncControl);
  video.addEventListener('error', () => {
    video.style.visibility = 'hidden';
    videoToggle.hidden = true;
  });
  videoToggle.addEventListener('click', () => video.paused ? play() : video.pause());
  motion.addEventListener('change', event => {
    if (event.matches) {
      video.autoplay = false;
      video.pause();
    }
  });

  const start = () => {
    video.hidden = false;
    videoToggle.hidden = false;
    video.autoplay = !reduceMotion();
    if (video.autoplay) play();
  };

  if (video.hidden) {
    fetch(video.dataset.video, { method: 'HEAD' })
      .then(response => { if (response.ok) start(); })
      .catch(() => {});
  } else {
    start();
  }
}
