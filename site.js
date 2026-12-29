const hero = document.querySelector('.hero');
const scenery = document.querySelector('.scenery');
const menuButton = document.querySelector('.menu-toggle');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const saveData = navigator.connection?.saveData;

function buttonIcon(button, icon, label) {
  button.title = button.ariaLabel = label;
  button.querySelector('use').setAttribute('href', `#${icon}`);
}

function showError(status, message, retry) {
  status.hidden = false;
  status.textContent = `${message} `;
  const button = document.createElement('button');
  button.textContent = 'Try again';
  button.onclick = retry;
  status.append(button);
}

scenery.hidden = false;
scenery.onclick = () => {
  const viewing = hero.classList.toggle('landscape');
  buttonIcon(scenery, viewing ? 'close' : 'expand', viewing ? 'Show page' : 'View landscape');
  for (const item of hero.querySelectorAll('header, .intro, .scene-name')) item.inert = viewing;
};
for (const link of document.querySelectorAll('footer a[href="#home"]')) {
  link.onclick = () => {
    if (hero.classList.contains('landscape')) scenery.click();
  };
}
menuButton.onclick = () => {
  const open = menuButton.ariaExpanded !== 'true';
  menuButton.ariaExpanded = String(open);
  if (open) document.querySelector('nav a').focus();
};
document.addEventListener('click', event => {
  if (!menuButton.contains(event.target)) menuButton.ariaExpanded = 'false';
});
document.addEventListener('focusin', event => {
  if (!event.target.closest('nav, .menu-toggle')) menuButton.ariaExpanded = 'false';
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || document.fullscreenElement) return;
  if (menuButton.ariaExpanded === 'true') {
    menuButton.ariaExpanded = 'false';
    menuButton.focus();
  } else if (hero.classList.contains('landscape')) scenery.click();
});

// The stills and time-of-day schedule work independently of WebGL.
const times = document.querySelectorAll('[data-time]');
const skyStatus = document.querySelector('.sky-status');
let requested = times[0];
function localScene() {
  const hour = new Date().getHours();
  return hour < 6 || hour >= 21 ? 'night' : hour >= 17 ? 'evening' : 'morning';
}

async function chooseTime(button) {
  requested = button;
  const name = button.dataset.time === 'auto' ? localScene() : button.dataset.time;
  const picture = hero.querySelector(`.${name}`);
  let image = picture.querySelector('img');
  if (image.complete && !image.naturalWidth) {
    picture.replaceChild(image.cloneNode(), image);
    image = picture.querySelector('img');
  }
  skyStatus.hidden = image.complete;
  skyStatus.textContent = `Loading ${name}…`;
  try {
    await image.decode();
  } catch {
    if (requested !== button) return;
    showError(skyStatus, `Couldn’t load the ${name} scene.`, () => {
      button.focus();
      chooseTime(button);
    });
    return;
  }
  if (requested !== button) return;
  skyStatus.hidden = true;
  hero.dataset.scene = name;
  for (const time of times) time.ariaPressed = String(time === button);
  hero.dispatchEvent(new Event('scenechange'));
}
for (const button of times) button.onclick = () => chooseTime(button);
document.querySelector('.times').hidden = false;
chooseTime(requested);
setInterval(() => {
  if (requested === times[0] && hero.dataset.scene !== localScene() && skyStatus.hidden) chooseTime(requested);
}, 60000);

// Play the chapters once in order. Scrolling away suspends playback;
// only an explicit action can resume a film the visitor paused.
const chapters = [...document.querySelectorAll('.chapters a')];
const player = document.querySelector('.player');
const video = player.querySelector('video');
const filmStatus = player.querySelector('.film-status');
const toggle = player.querySelector('.playback');
const fullscreen = player.querySelector('.fullscreen');
const compact = matchMedia('(max-width: 650px)');
const caption = document.createElement('p');
caption.className = 'film-caption';
player.after(caption);
let current = 0;
let visible = false;
let playing = !reducedMotion.matches && !saveData;

function syncPlayback() {
  if (!playing || !visible || document.hidden) {
    video.pause();
    if (!video.error) filmStatus.hidden = true;
    return;
  }
  video.play().catch(error => {
    if (error.name === 'AbortError') return;
    playing = false;
    buttonIcon(toggle, 'play', 'Play film');
  });
}

function selectFilm(index) {
  current = index;
  const chapter = chapters[index];
  for (const link of chapters) link.removeAttribute('aria-current');
  chapter.setAttribute('aria-current', 'true');
  // Narrow screens scroll the list. Keep the page itself still.
  const list = chapter.parentElement;
  list.scrollTo({
    left: chapter.offsetLeft - (list.clientWidth - chapter.offsetWidth) / 2,
    top: chapter.offsetTop - (list.clientHeight - chapter.offsetHeight) / 2,
    behavior: reducedMotion.matches ? 'auto' : 'smooth',
  });
  caption.textContent = chapter.lastElementChild.textContent;
  video.ariaLabel = chapter.firstElementChild.textContent;
  video.setAttribute('aria-describedby', chapter.lastElementChild.id);
  const src = chapter.href.replace('.mp4', compact.matches ? '-small' : '');
  filmStatus.hidden = true;
  video.poster = `${src}.webp`;
  video.src = `${src}.mp4`;
  updateProgress();
  syncPlayback();
}

function updateProgress() {
  const clock = seconds => `0:${String(Math.floor(seconds)).padStart(2, '0')}`;
  player.style.setProperty('--progress', video.currentTime / video.duration || 0);
  player.querySelector('.duration').textContent = video.duration ? `${clock(video.currentTime)} / ${clock(video.duration)}` : '';
}

video.onloadedmetadata = video.ontimeupdate = updateProgress;
video.onwaiting = () => {
  filmStatus.textContent = 'Loading film…';
  filmStatus.hidden = false;
};
video.onplaying = () => {
  filmStatus.hidden = true;
  buttonIcon(toggle, 'pause', 'Pause film');
};
video.onpause = () => buttonIcon(toggle, 'play', 'Play film');
video.onended = () => {
  if (!reducedMotion.matches && !saveData && current < chapters.length - 1) {
    selectFilm(current + 1);
  } else {
    playing = false;
    buttonIcon(toggle, 'replay', reducedMotion.matches || saveData ? 'Replay film' : 'Replay films');
  }
};
video.onerror = () => {
  playing = false;
  showError(filmStatus, 'Film unavailable.', () => {
    toggle.focus();
    playing = true;
    selectFilm(current);
  });
};
toggle.onclick = video.onclick = () => {
  if (video.ended || video.error) {
    playing = true;
    selectFilm(video.ended && !reducedMotion.matches && !saveData ? 0 : current);
  } else {
    playing = video.paused;
    syncPlayback();
  }
};
player.querySelector('.rewind').onclick = () => {
  video.currentTime = 0;
  playing = true;
  syncPlayback();
};
chapters.forEach((chapter, index) => {
  chapter.onclick = event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    playing = true;
    selectFilm(index);
    if (!visible) player.scrollIntoView({ block: 'center' });
  };
});
fullscreen.hidden = !document.fullscreenEnabled && !video.webkitEnterFullscreen;
fullscreen.onclick = () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else if (document.fullscreenEnabled) player.requestFullscreen();
  else video.webkitEnterFullscreen();
};
document.onfullscreenchange = () => {
  const full = !!document.fullscreenElement;
  buttonIcon(fullscreen, full ? 'close' : 'expand', full ? 'Exit full screen' : 'Full screen');
};
video.controls = false;
player.querySelector('.transport').hidden = false;
selectFilm(0);
compact.onchange = () => selectFilm(current);
new IntersectionObserver(([entry]) => {
  visible = entry.intersectionRatio >= .5;
  syncPlayback();
}, { threshold: .5 }).observe(video);
document.addEventListener('visibilitychange', syncPlayback);
reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches) {
    playing = false;
    syncPlayback();
  }
});

const gallery = document.querySelector('#collection');
const frame = gallery.querySelector('.gallery-image');
const wallpapers = [
  ['night-train', 'Night Train', 'A train crossing a viaduct under a crescent moon'],
  ['inland-sea', 'Inland Sea · Morning', 'A sailboat on blue water in the morning light', 'morning'],
  ['last-light', 'Inland Sea · Evening', 'The setting sun over a sailboat and rose-colored islands', 'evening'],
  ['after-rain', 'Inland Sea · Night', 'Moonlight over the sailboat after rain', 'night'],
  ['courtyard', 'Courtyard', 'Branches casting shadows across a sunlit archway'],
  ['ringrise', 'Ringrise', 'A ringed planet above a frozen landscape'],
  ['totality', 'Totality', 'A solar eclipse above a glowing horizon'],
  ['waves', 'Waves', 'Overlapping ribbons of blue, peach and coral'],
];
let wallpaper = 0;

function showWallpaper(index) {
  wallpaper = (index + wallpapers.length) % wallpapers.length;
  const [file, name, description] = wallpapers[wallpaper];
  gallery.querySelector('h3').textContent = name;
  gallery.querySelector('p span').textContent = `${wallpaper + 1} of ${wallpapers.length}`;
  gallery.querySelector('canvas').hidden = true;
  gallery.querySelector('.playback').hidden = true;
  const focus = { 'night-train': 49, courtyard: 61, totality: 18 };
  gallery.style.setProperty('--focus', `${focus[file] ?? 50}%`);
  gallery.dispatchEvent(new Event('scenechange'));
  const image = new Image();
  image.alt = description;
  image.loading = 'lazy';
  const status = document.createElement('div');
  status.setAttribute('role', 'status');
  status.textContent = 'Loading wallpaper…';
  image.onload = () => status.remove();
  image.onerror = () => {
    image.remove();
    showError(status, 'Wallpaper unavailable.', () => {
      gallery.querySelector('.next').focus();
      showWallpaper(wallpaper);
    });
  };
  frame.replaceChildren(image, status);
  image.src = `assets/wallpapers/${file}.webp`;
}
showWallpaper(0);
document.querySelector('.scene-name').onclick = () => showWallpaper(wallpapers.findIndex(item => item[3] === hero.dataset.scene));
gallery.querySelector('.previous').onclick = () => showWallpaper(wallpaper - 1);
gallery.querySelector('.next').onclick = () => showWallpaper(wallpaper + 1);
for (const button of gallery.querySelectorAll('.previous, .next')) button.hidden = false;
gallery.onkeydown = event => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    showWallpaper(wallpaper + (event.key === 'ArrowLeft' ? -1 : 1));
  }
};
let start;
frame.ontouchstart = event => { start = event.touches.length === 1 ? event.touches[0] : null; };
frame.ontouchend = event => {
  if (!start) return;
  const end = event.changedTouches[0];
  const distance = start.clientX - end.clientX;
  if (Math.abs(distance) > Math.max(50, 2 * Math.abs(start.clientY - end.clientY))) showWallpaper(wallpaper + Math.sign(distance));
  start = null;
};
document.documentElement.classList.add('enhanced');
