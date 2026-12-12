const byId = id => document.getElementById(id);
const login = byId('login');
const upload = byId('upload');
const image = byId('image');
const preview = byId('preview');
const message = byId('message');
const limit = 1_400_000;

function clearUpload() {
  upload.reset();
  if (preview.src) URL.revokeObjectURL(preview.src);
  preview.removeAttribute('src');
  preview.hidden = true;
  byId('choose').textContent = 'Choose an image';
}

function showManager(signedIn) {
  login.reset();
  login.hidden = signedIn;
  byId('manager').hidden = byId('logout').hidden = !signedIn;
  if (!signedIn) {
    clearUpload();
    byId('flyers').replaceChildren();
  }
}

async function api(path = '', method = 'GET', data) {
  const headers = {};
  if (method !== 'GET') headers['X-Flyer-Admin'] = '1';
  if (data && !(data instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    data = JSON.stringify(data);
  }
  const response = await fetch('/api/flyers' + path, { method, headers, body: data, cache: 'no-store' });
  if (response.status === 401) showManager(false);
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error || 'Please try again in a moment.');
  return result;
}

// Serialize changes so a slower response never restores an outdated order.
let busy = false;
async function run(action) {
  if (busy) return;
  busy = true;
  message.textContent = '';
  document.querySelectorAll('button, input').forEach(control => control.disabled = true);
  try {
    await action();
  } catch (error) {
    message.textContent = error.message;
    if (byId('manager').hidden) login.hidden = false;
  } finally {
    document.querySelectorAll('button, input').forEach(control => control.disabled = false);
    busy = false;
    if (message.textContent) message.focus();
  }
}

async function refresh() {
  const { flyers } = await api();
  byId('empty').hidden = flyers.length > 0;
  byId('flyers').replaceChildren(...flyers.map(flyer => {
    const row = byId('row').content.firstElementChild.cloneNode(true);
    row.querySelector('img').src = flyer.src;
    row.querySelector('h3').textContent = flyer.title;
    row.querySelector('p').textContent = flyer.details;
    const pin = row.querySelector('.pin');
    pin.textContent = flyer.pinned ? 'Unpin' : 'Pin first';
    pin.setAttribute('aria-pressed', flyer.pinned);
    pin.setAttribute('aria-label', pin.textContent + ' — ' + flyer.title);
    pin.onclick = () => run(async () => {
      await api('/pin', 'PUT', { id: flyer.pinned ? null : flyer.id });
      message.textContent = flyer.pinned ? 'Newest flyers will appear first.' : flyer.title + ' is pinned first.';
      await refresh();
    });
    const remove = row.querySelector('.link');
    remove.setAttribute('aria-label', 'Remove ' + flyer.title);
    remove.onclick = () => {
      if (!confirm('Remove “' + flyer.title + '” from the homepage? This cannot be undone.')) return;
      run(async () => {
        await api('/' + encodeURIComponent(flyer.id), 'DELETE');
        message.textContent = 'Flyer removed.';
        await refresh();
      });
    };
    return row;
  }));
}

login.onsubmit = event => {
  event.preventDefault();
  run(async () => {
    await api('/session', 'POST', { code: byId('code').value.trim() });
    showManager(true);
    await refresh();
  });
};

byId('logout').onclick = () => run(async () => {
  await api('/session', 'DELETE');
  showManager(false);
});

image.onchange = () => {
  if (preview.src) URL.revokeObjectURL(preview.src);
  const file = image.files[0];
  if (file) preview.src = URL.createObjectURL(file);
  preview.hidden = !file;
  byId('choose').textContent = file ? 'Change image' : 'Choose an image';
};

async function prepare(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Choose a JPEG, PNG or WebP image.');
  }
  await preview.decode().catch(() => { throw new Error('The image could not be opened. Choose another file.'); });
  const { naturalWidth: width, naturalHeight: height } = preview;
  const longest = Math.max(width, height);
  if (file.size <= limit && longest <= 5120) return file;

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  for (let scale = Math.min(1, 2560 / longest); scale * longest >= 640; scale *= 0.8) {
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(preview, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9));
    if (blob && blob.size <= limit) return new File([blob], 'flyer.jpg', { type: blob.type });
  }
  throw new Error('This image is too large. Please choose a smaller version.');
}

upload.onsubmit = event => {
  event.preventDefault();
  const data = new FormData(upload);
  run(async () => {
    message.textContent = 'Publishing…';
    data.set('image', await prepare(data.get('image')));
    await api('', 'POST', data);
    clearUpload();
    message.textContent = 'Flyer published on the homepage.';
    await refresh();
  });
};

window.addEventListener('pageshow', () => run(async () => {
  const { authenticated } = await api('/session');
  showManager(authenticated);
  if (authenticated) await refresh();
}));
