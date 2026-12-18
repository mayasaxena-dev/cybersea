// Pictures from the spreadsheet: the Image column of the Map and Lore tabs, and of a character's
// tab (or Ship), whose info|Name row's Image is their picture. A cell holds a picture placed in
// it, which the sheet sends as "row:N" (the script then sends its bytes, op "image"), an =IMAGE()
// formula, sent as its https address, or the name of a row of the Images tab, sent as what that
// row holds ("images:N" for a placed picture).
//
// Placed pictures come through the script as base64, so they're costly: they load only as they
// near the screen, a few at a time, and are kept in the browser's Cache Storage between visits.
// A kept picture shows at once while the tab it showed on hasn't changed. Replacing a placed
// picture needn't change its tab, so once it's been kept an hour the script is also asked, behind
// the scenes, with the picture's digest: it sends the bytes only if they changed, and the page
// swaps them in. When the tab has changed (rows may have moved), the script is asked first.
import { imgSrc } from './markup.js';
import { esc } from './core.js';

const placed = new Map(); // "tab:row" -> object URL, once fetched (once per page)
const loading = new Map(); // "tab:row" -> promise of it
const MAX_PARALLEL = 3;
const KEEP_MS = 60 * 60 * 1000;
const CACHE = 'cybersea-pictures';

// still: just the picture, for one inside a link (a summary card), so it doesn't open full size.
export function pictureHTML(tab, image, name, cls, { still = false } = {}) {
  const m = String(image || '').match(/^(row|images):(\d+)$/);
  const box = (src, img) => (src && !still ? `<a class="${cls}" href="${esc(src)}" target="_blank" rel="noopener">${img}</a>`
    : `<span class="${cls}"${still ? ' data-still' : ''}>${img}</span>`);
  if (m) {
    const from = m[1] === 'images' ? 'Images' : tab;
    const src = placed.get(`${from}:${m[2]}`);
    // loaded already: open it full size, as load does once it has it
    return box(src, `<img data-tab="${esc(from)}" data-in="${esc(tab)}" data-row="${m[2]}"${src ? ` src="${esc(src)}"` : ''} alt="${esc(name)}">`);
  }
  const src = imgSrc(image);
  return src ? box(src, `<img src="${esc(src)}" alt="${esc(name)}" loading="lazy">`) : '';
}

// At most MAX_PARALLEL script calls for pictures at once.
let running = 0;
const waiting = [];
function limited(fn) {
  return new Promise((resolve, reject) => {
    const go = () => {
      running++;
      fn().then(resolve, reject).finally(() => { running--; waiting.shift()?.(); });
    };
    if (running < MAX_PARALLEL) go(); else waiting.push(go);
  });
}

// Cache Storage, keyed by a made-up address per game, tab and row. Missing (private windows,
// old browsers, plain http) just means no keeping.
const keyUrl = (client, tab, row) => `${location.origin}/__pictures/${encodeURIComponent(client.game.id)}/${encodeURIComponent(tab)}/${row}`;
async function kept(url) {
  try { return await (await caches.open(CACHE)).match(url); } catch { return undefined; }
}
async function keep(url, blob, d, seen) {
  try {
    await (await caches.open(CACHE)).put(url, new Response(blob, { headers: { 'content-type': blob.type, 'x-d': d, 'x-seen': seen, 'x-at': String(Date.now()) } }));
  } catch { /* no Cache Storage: fine */ }
}

// Asks the script for the picture, sending the kept copy's digest; the blob it ends up with.
async function fetchPicture(client, tab, row, url, old, seen) {
  const h = old?.headers;
  let r;
  try {
    r = await limited(() => client.request({ op: 'image', tab, row, have: h?.get('x-d') || undefined }));
  } catch (err) {
    if (old) return old.blob(); // offline, say: the kept copy will do
    throw new Error(err.message || 'Couldn’t load the picture.');
  }
  if (r.same && old) {
    const blob = await old.blob();
    await keep(url, blob, r.d, seen || '');
    return blob;
  }
  const bytes = Uint8Array.from(atob(r.data), c => c.charCodeAt(0));
  const blob = new Blob([bytes], { type: r.type });
  await keep(url, blob, r.d || '', seen || '');
  blob.changed = true;
  return blob;
}

// The picture of a tab's row came in new while the page showed the kept copy: show the new one.
function swap(tab, row, blob) {
  const k = `${tab}:${row}`;
  const was = placed.get(k);
  const src = URL.createObjectURL(blob);
  placed.set(k, src);
  loading.set(k, Promise.resolve(src));
  document.querySelectorAll(`img[data-row="${row}"]`).forEach(img => {
    if (img.dataset.tab !== tab || img.getAttribute('src') !== was) return;
    img.src = src;
    const a = img.closest('a');
    if (a?.getAttribute('href') === was) a.href = src;
  });
}

// seen: the digest of the tab the picture shows on, as this page has it.
function picture(client, tab, row, seen) {
  const k = `${tab}:${row}`;
  if (!loading.has(k)) {
    const url = keyUrl(client, tab, row);
    let recheck = null; // the kept copy shown, if the script should be asked about it after
    const p = (async () => {
      const old = await kept(url);
      const h = old?.headers;
      if (old && seen && h.get('x-seen') === seen) {
        if (Date.now() - Number(h.get('x-at')) >= KEEP_MS) recheck = old;
        return old.blob();
      }
      return fetchPicture(client, tab, row, url, old, seen);
    })().then(blob => {
      const src = URL.createObjectURL(blob);
      placed.set(k, src);
      if (recheck) fetchPicture(client, tab, row, url, recheck, seen).then(b => { if (b.changed) swap(tab, row, b); }, () => {});
      return src;
    });
    p.catch(() => loading.delete(k)); // a later render tries again
    loading.set(k, p);
  }
  return loading.get(k);
}

function load(client, img) {
  img.dataset.wait = '';
  const seen = client.tab(img.dataset.in || img.dataset.tab).server.d || '';
  picture(client, img.dataset.tab, +img.dataset.row, seen).then(url => {
    img.src = url;
    const box = img.parentElement;
    if (box?.tagName !== 'SPAN' || 'still' in box.dataset) return;
    const a = document.createElement('a'); // opens the picture full size
    Object.assign(a, { className: box.className, href: url, target: '_blank', rel: 'noopener' });
    box.replaceWith(a);
    a.append(img);
  }, err => {
    const note = document.createElement('span');
    note.className = 'imgfail';
    note.textContent = `${img.alt}: ${err.message}`;
    img.replaceWith(note);
  });
}

// Fill in the placed pictures under root as pages render them, once each comes near the screen.
export function showPictures(root, client) {
  const near = 'IntersectionObserver' in window
    ? new IntersectionObserver(entries => entries.forEach(e => {
      if (!e.isIntersecting) return;
      near.unobserve(e.target);
      if (!e.target.hasAttribute('src') && e.target.isConnected) load(client, e.target);
    }), { rootMargin: '400px' })
    : null;
  const fill = () => root.querySelectorAll('img[data-row]:not([src]):not([data-wait]):not([data-near])').forEach(img => {
    if (!near) { load(client, img); return; }
    img.dataset.near = '';
    near.observe(img);
  });
  new MutationObserver(fill).observe(root, { childList: true, subtree: true });
  fill();
}

// A picked file as {type, data (base64), url}, to upload. The script places it in a cell from a
// data URL, and Sheets turns that down ("could not retrieve image from link") when the picture is
// WebP or over about a megapixel (1024 x 1024 in area). So a picture over that area, or longer
// than maxSide, is scaled down, and anything that isn't a small PNG, JPEG or GIF is re-encoded:
// PNG when it has see-through pixels, else JPEG. Players download each picture through the
// script, so a big PNG goes as JPEG when that is much smaller. GIFs small enough go as they are,
// so they stay animated.
const MAX_SEND = 2 * 1024 * 1024;
const MAX_SIDE = 2048;
const MAX_AREA = 1024 * 1024; // pixels
const SMALL = 1024 * 1024; // bytes: a PNG, JPEG or GIF this small and within the limits goes as it is
export async function shrink(file, maxSide = MAX_SIDE) {
  if (!/^image\/(png|jpeg|gif|webp)$/.test(file.type)) throw new Error('Pick a PNG, JPEG, GIF or WebP picture.');
  const img = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height), Math.sqrt(MAX_AREA / (img.width * img.height)));
  let blob = file;
  if (scale < 1 || file.type === 'image/webp' || (file.size > SMALL && file.type !== 'image/gif')) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.floor(img.width * scale));
    c.height = Math.max(1, Math.floor(img.height * scale));
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const encode = type => new Promise(res => c.toBlob(res, type, 0.85));
    const jpeg = () => {
      // JPEG has no see-through pixels: put the picture on white.
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      return encode('image/jpeg');
    };
    let out;
    if (file.type !== 'image/jpeg' && seeThrough(ctx, c.width, c.height)) {
      out = await encode('image/png');
      if (out && out.size > MAX_SEND) out = await jpeg();
    } else out = await jpeg();
    if (!out) throw new Error('Couldn’t read that picture.');
    if (out.size < file.size || scale < 1 || file.type === 'image/webp') blob = out;
  }
  img.close?.();
  if (blob.size > MAX_SEND) throw new Error(file.type === 'image/gif' && blob === file ? 'That GIF is too big (over 2 MB).' : 'That picture is too big, even scaled down.');
  const data = await new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1] || '');
    r.onerror = () => rej(new Error('Couldn’t read that file.'));
    r.readAsDataURL(blob);
  });
  return { type: blob.type || file.type, data, url: URL.createObjectURL(blob) };
}

// Whether any pixel of the canvas is partly see-through.
function seeThrough(ctx, w, h) {
  const px = ctx.getImageData(0, 0, w, h).data;
  for (let i = 3; i < px.length; i += 4) if (px[i] < 255) return true;
  return false;
}
