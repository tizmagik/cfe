const events = document.getElementById('events');
const poster = document.getElementById('poster');
const details = document.getElementById('event-details');
const title = document.getElementById('event-title');
const signup = document.getElementById('signup');
const controls = document.getElementById('flyer-controls');
const viewer = document.getElementById('viewer');
const full = viewer.querySelector('img');

function start(flyers) {
  let index = 0;
  function show(next) {
    index = (next + flyers.length) % flyers.length;
    const flyer = flyers[index];
    poster.src = flyer.src;
    poster.alt = flyer.title + ' flyer';
    title.textContent = flyer.title;
    details.textContent = flyer.details;
    details.hidden = !flyer.details;
    signup.hidden = !flyer.signupUrl;
    if (flyer.signupUrl) signup.href = flyer.signupUrl;
    else signup.removeAttribute('href');
    document.getElementById('position').textContent = (index + 1) + ' of ' + flyers.length;
  }

  function expand() {
    full.src = poster.src;
    full.alt = poster.alt;
    viewer.querySelector('a').href = poster.src;
    viewer.showModal();
  }
  document.getElementById('enlarge').onclick = expand;
  document.getElementById('view-flyer').onclick = expand;
  viewer.querySelector('button').onclick = () => viewer.close();
  viewer.onclick = e => { if (e.target === viewer) viewer.close(); };

  if (flyers.length > 1) {
    controls.hidden = false;
    document.getElementById('previous').onclick = () => show(index - 1);
    document.getElementById('next').onclick = () => show(index + 1);
    events.onkeydown = e => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        show(index + (e.key === 'ArrowRight' ? 1 : -1));
      }
    };
    let start;
    poster.addEventListener('touchstart', e => {
      start = e.touches.length === 1 ? e.touches[0] : null;
    }, { passive: true });
    poster.addEventListener('touchend', e => {
      if (!start || e.touches.length) return;
      const dx = e.changedTouches[0].clientX - start.clientX;
      const dy = e.changedTouches[0].clientY - start.clientY;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) show(index + (dx < 0 ? 1 : -1));
      start = null;
    }, { passive: true });
  }
  show(0);
  events.hidden = false;
}

// The rest of the homepage works independently, including when there are no flyers.
fetch('/api/flyers')
  .then(response => response.ok ? response.json() : null)
  .then(data => { if (data?.flyers?.length) start(data.flyers); })
  .catch(() => { events.hidden = true; })
  .finally(() => document.documentElement.classList.toggle('with-events', !events.hidden));
