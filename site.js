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

const video = document.querySelector('.hero-video');
const videoToggle = document.querySelector('.video-toggle');
if (video && !video.hidden && videoToggle) {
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
