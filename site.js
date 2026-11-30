const header = document.querySelector('.site-header');
const menuToggle = header.querySelector('.menu-toggle');
const navigation = header.querySelector('.site-nav');
header.classList.add('menu-ready');
menuToggle.hidden = false;

function closeNavigationGroup() {
  navigation.querySelector('details[open]')?.removeAttribute('open');
}

menuToggle.addEventListener('click', () => {
  const open = menuToggle.getAttribute('aria-expanded') !== 'true';
  menuToggle.setAttribute('aria-expanded', String(open));
  header.classList.toggle('menu-open', open);
  if (!open) closeNavigationGroup();
});

document.addEventListener('click', event => {
  if (!navigation.contains(event.target)) closeNavigationGroup();
});

navigation.addEventListener('focusout', event => {
  if (event.relatedTarget && !navigation.contains(event.relatedTarget)) closeNavigationGroup();
});

header.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;

  const group = navigation.querySelector('details[open]');
  if (group?.contains(event.target)) {
    closeNavigationGroup();
    group.querySelector('summary').focus();
  } else if (header.classList.contains('menu-open')) {
    menuToggle.click();
    menuToggle.focus();
  } else {
    closeNavigationGroup();
  }
});

const video = document.querySelector('.hero-video');
const videoToggle = document.querySelector('.video-toggle');
if (video && videoToggle) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const reduceMotion = motion.matches || document.documentElement.dataset.motion === 'reduce';
  const pauseIcon = '<path d="M9 5v14M15 5v14"/>';
  const playIcon = '<path d="M9 5v14l11-7Z"/>';
  const syncControl = () => {
    videoToggle.setAttribute('aria-label', video.paused ? 'Play banner video' : 'Pause banner video');
    videoToggle.querySelector('svg').innerHTML = video.paused ? playIcon : pauseIcon;
  };

  const play = () => {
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
  motion.addEventListener('change', event => { if (event.matches) video.pause(); });

  videoToggle.hidden = false;
  if (!reduceMotion && !navigator.connection?.saveData) play();
}
