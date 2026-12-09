/* MHT patch MhtDecorVideoAnim: decorative videos are saved as animated WebP pictures (an .mht never starts a video: sandbox, no scripts, the player controls are forced), made in the offscreen document; cards of one build wait for one probe */
/* MHT patch MhtDecorVideoPlay: the embedded decorative videos play in the saved page (autoplay, preload, real type), more of them, videos of the saved carousel layers, more carousels at a time, cards up to 30 pictures */
/* MHT patch MhtFillCarousels: the carousels of the rows of a virtual list are walked through while fill lists keeps every row mounted (the copies of the rows get the saved states), cards of one build share one probe, a ring is read on the way back */
/* MHT patch MhtSpeedFilename: filename safety + download fallback, quiet-wait noise filter, per-carousel pace, finer timings */
/* MHT patch MhtCarouselAutoIcons: svg sprite icons, dots with :hover cursor, page order of carousels, autoplay of carousels */
/* MHT patch MhtCarouselFix: pause of the saved autoplay only while it runs, lighter watching, dots go on when the arrow stops, diagnostics in the file */

/* === MHT patch MhtCarouselFix (part diag) ===
   The log lines of the extension ("SaveAsMHT: ...") are also kept and written into the saved file as one more part
   (urn:saveasmht:diagnostics, plain text, never shown by the browser), so what happened while the page was saved can be read
   from the .mht itself. Set MHT_DIAG to false to switch it off. */
const MHT_DIAG = true;
const mhtDiagLog = [];
(function () {
    ['log', 'warn', 'error'].forEach(function (k) {
        const orig = console[k];
        console[k] = function () {
            try {
                const a = Array.prototype.slice.call(arguments);
                if (typeof a[0] === 'string' && a[0].indexOf('SaveAsMHT') === 0) {
                    mhtDiagLog.push(new Date().toISOString().slice(11, 23) + ' ' + k + ' ' + a.map(function (x) {
                        return typeof x === 'string' ? x : (x && x.message ? x.message : JSON.stringify(x));
                    }).join(' ').slice(0, 6000));
                    if (mhtDiagLog.length > 300) mhtDiagLog.shift();
                }
            } catch (e) { }
            return orig.apply(console, arguments);
        };
    });
})();
function mhtDiagPart(boundary) {
    try {
        if (!MHT_DIAG) return '';
        const text = 'SaveAsMHT diagnostics (patch MhtCarouselFix)\n' +
            'saved: ' + new Date().toISOString() + '\n' +
            'timings so far (ms): ' + mhtTickLog.join(', ') + '\n\n' + mhtDiagLog.join('\n') + '\n';
        const b64 = mhtUtf8ToB64(text).replace(/(.{76})/g, '$1\r\n');
        return '--' + boundary + '\r\n' +
            'Content-Type: text/plain; charset=utf-8\r\n' +
            'Content-Transfer-Encoding: base64\r\n' +
            'Content-Location: urn:saveasmht:diagnostics\r\n\r\n' +
            b64 + '\r\n';
    } catch (e) { return ''; }
}

/* MHT patch MhtArrowRowFix: the slides of the row are not counted when an arrow is matched to its row */

/* MHT patch MhtOptions: options page (right click on the icon -> Options). The options are described in dist/settings.js */
import { getSettings as mhtSettings } from './settings.js';
// Puts the diagnostics part (if there is one) into the .mht text: used when the cookies part is not written.
function mhtInsertDiag(text) {
    const bm = text.slice(0, 4096).match(/boundary="([^"]+)"/);
    const pos = bm ? text.lastIndexOf('--' + bm[1] + '--') : -1;
    return pos < 0 || typeof mhtDiagPart !== 'function' ? text : text.slice(0, pos) + mhtDiagPart(bm[1]) + text.slice(pos);
}

/* MHT patch MhtDecorVideosOption: the option "Save decorative videos" (dist/settings.js) switches the search / download / embedding of decorative videos */

/* MHT patch MhtCarouselPrecise: strict proof of carousels that replace one picture in place, no arrow from a button with a label of its own, lighter states */

/* MHT patch MhtSwapPairs: second search of the pairs of arrows on a picture, reasons of refusals in the report */

/* MHT patch MhtGenericCarousels: arrows that are plain elements (in a pair), the lighter states keep the content of a strip, reasons of refusals */chrome.action.onClicked.addListener(function (tab) {
    saveTab(tab);
});
chrome.runtime.onInstalled.addListener(function () {
    chrome.contextMenus.create({
        id: 'save-mht',
        title: 'Save as .mht...',
        contexts: ['all'],
    });
});
chrome.contextMenus.onClicked.addListener(function (info, tab) {
    if (info.menuItemId == 'save-mht') {
        saveTab(tab);
    }
});
/* === MHT patch MhtSpeedFilename (part name) ===
   Why there was no "Save as" dialog for some YouTube pages: chrome.downloads.download() checks the file name and
   rejects it ("Invalid filename") when it holds characters that Chrome treats as illegal in a file name (control and
   format characters such as the zero-width joiner U+200D that emoji sequences like the runner + male sign use, lone
   surrogates, a name that ends with a dot or a space ...). The promise was never awaited, so the error vanished and
   nothing was shown. Now the name is cleaned, the download is awaited and retried with a simpler name, and a failed
   full capture falls back to a plain capture. */
const MHT_NAME_MAX_BYTES = 180;
function mhtSafeBtoa(s) {
    try { return btoa(s); } catch (e) { return mhtUtf8ToB64(s); }
}
function mhtCutBytes(s, maxBytes) {
    const enc = new TextEncoder();
    let out = '';
    let n = 0;
    for (const ch of s) {
        const b = enc.encode(ch).length;
        if (n + b > maxBytes) break;
        out += ch;
        n += b;
    }
    return out;
}
// level 0: everything printable stays (letters, digits, emoji); level 1 (after a refusal): only letters / digits / marks / plain punctuation
function mhtSafeFileNameBase(title, level) {
    let s = String(title == null ? '' : title);
    try { s = s.normalize('NFC'); } catch (e) { }
    s = s.replace(/[<>:"\/\\|?*~]/g, '_');
    let re0 = null;
    let re1 = null;
    try {
        re0 = new RegExp('[\\p{Cc}\\p{Cf}\\p{Cn}\\p{Co}\\p{Cs}\\p{Zl}\\p{Zp}\\uFE00-\\uFE0F]', 'gu');
        re1 = new RegExp("[^\\p{L}\\p{N}\\p{M} _.,;!&+'#@%=()\\[\\]-]", 'gu');
    } catch (e) { re0 = null; re1 = null; }
    if (!re0) {
        re0 = /[\u0000-\u001F\u007F-\u009F\u00AD\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFE00-\uFE0F\uFEFF]/g;
        re1 = /[^A-Za-z0-9\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF _.,;!&+'#@%=()\[\]-]/g;
    }
    s = s.replace(re0, '');
    if (level >= 1) s = s.replace(re1, '');
    s = s.replace(/\s+/g, ' ').replace(/^[\s.]+|[\s.]+$/g, '');
    if (/^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$/i.test(s)) s = '_' + s;
    s = mhtCutBytes(s, MHT_NAME_MAX_BYTES).replace(/[\s.]+$/, '');
    return s;
}
async function mhtPlainCaptureUrl(tabId) {
    const text = await new Promise(function (resolve, reject) {
        chrome.pageCapture.saveAsMHTML({ tabId: tabId }, function (blob) {
            if (!blob) { reject(new Error((chrome.runtime.lastError && chrome.runtime.lastError.message) || 'capture failed')); return; }
            resolve(blob.text());
        });
    });
    return 'data:multipart/related;base64,' + mhtSafeBtoa(text);
}
async function mhtDownloadMht(url, tab) {
    const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
    let host = 'page';
    try { host = new URL(tab.url).hostname.replace(/[^A-Za-z0-9.-]/g, '_') || 'page'; } catch (e) { }
    const names = [];
    [mhtSafeFileNameBase(tab.title, 0), mhtSafeFileNameBase(tab.title, 1), host + '-' + stamp].forEach(function (n) {
        if (n && names.indexOf(n) < 0) names.push(n);
    });
    let lastErr = null;
    for (let i = 0; i < names.length; i++) {
        try {
            await chrome.downloads.download({ conflictAction: 'prompt', filename: names[i] + '.mht', saveAs: true, url: url });
            return;
        } catch (e) {
            lastErr = e;
            const msg = String((e && e.message) || e);
            console.warn('SaveAsMHT: the download was refused for the name "' + names[i] + '":', msg);
            // only a refused NAME is retried; a cancelled dialog or another error ends here (no second dialog)
            if (!/file ?name/i.test(msg) || /cancel/i.test(msg)) break;
        }
    }
    if (lastErr) throw lastErr;
}
async function saveTab(tab) {
    try {
        let url;
        try {
            url = await captureTabWithLink(tab);
        } catch (e) {
            console.warn('SaveAsMHT: the full capture failed, saving a plain capture instead:', e);
            url = await mhtPlainCaptureUrl(tab.id);
        }
        await mhtDownloadMht(url, tab);
    } catch (e) {
        console.error('SaveAsMHT: saving failed:', e);
    }
}
// --- Source URL link: added to the page only for the capture (patch AddSourceLink) ---
/* === MHT YouTube mic guard (patch MhtYtMicGuard, from 1.ps1) ===
   YouTube only: prevents activation of the voice-search button
   during capture. Blocks click() and capture-phase events on
   any element whose aria-label/title/id/class/testid matches
   voice/mic patterns (EN/RU). Does not hide overlays — the
   press never reaches the page. No visual scrolling. */
const MHT_YT_MIC_GUARD = true;
function mhtYtMicGuardInPage() {
  const W = window;
  if (W.__saveAsMhtYtMicGuard) return { installed: true };
  if (!/(^|\.)youtube\.com$/i.test(location.hostname) && !/(^|\.)youtu\.be$/i.test(location.hostname)) return { installed: false, skipped: 'not-youtube' };
  const re = /(voice|mic|microphone|голос|микрофон|диктовк)/i;
  const isMic = function (el) {
    if (!el || el.nodeType !== 1) return false;
    let cand = el;
    try {
      const c = el.closest ? el.closest('button,[role="button"],a,ytd-icon-button,tp-yt-paper-icon-button,[aria-label]') : null;
      if (c) cand = c;
    } catch (e) { }
    const vals = [
      cand.getAttribute ? cand.getAttribute('aria-label') : null,
      cand.getAttribute ? cand.getAttribute('title') : null,
      cand.id || null,
      cand.getAttribute ? cand.getAttribute('data-testid') : null,
      (typeof cand.className === 'string') ? cand.className : ''
    ];
    for (let i = 0; i < vals.length; i++) if (vals[i] && re.test(vals[i])) return true;
    if (cand.id === 'voice-search-button' || el.id === 'voice-search-button') return true;
    return false;
  };
  const origClick = HTMLElement.prototype.click;
  HTMLElement.prototype.click = function () {
    if (isMic(this)) return;
    return origClick.apply(this, arguments);
  };
  const onEvent = function (e) {
    const t = e.target;
    let hit = false;
    try { hit = isMic(t); } catch (err) { }
    if (!hit && t && t.closest) {
      try {
        const b = t.closest('button,[role="button"],a,ytd-icon-button,tp-yt-paper-icon-button');
        if (b) hit = isMic(b);
      } catch (err) { }
    }
    if (hit) {
      e.stopPropagation();
      e.preventDefault();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    }
  };
  const types = ['click', 'pointerdown', 'mousedown', 'mouseup', 'touchstart', 'keydown'];
  for (let i = 0; i < types.length; i++) document.addEventListener(types[i], onEvent, true);
  W.__saveAsMhtYtMicGuard = { origClick: origClick, onEvent: onEvent, types: types };
  return { installed: true };
}
function mhtYtMicGuardCleanupInPage() {
  const W = window;
  const g = W.__saveAsMhtYtMicGuard;
  if (!g) return;
  try { HTMLElement.prototype.click = g.origClick; } catch (e) { }
  try {
    for (let i = 0; i < g.types.length; i++) document.removeEventListener(g.types[i], g.onEvent, true);
  } catch (e) { }
  delete W.__saveAsMhtYtMicGuard;
}
async function mhtYtMicGuard(tabId) {
  if (!MHT_YT_MIC_GUARD) return;
  try { await chrome.scripting.executeScript({ target: { tabId: tabId }, world: 'MAIN', func: mhtYtMicGuardInPage }); } catch (e) { console.warn('SaveAsMHT: yt mic guard failed', e); }
}
async function mhtYtMicGuardCleanup(tabId) {
  if (!MHT_YT_MIC_GUARD) return;
  try { await chrome.scripting.executeScript({ target: { tabId: tabId }, world: 'MAIN', func: mhtYtMicGuardCleanupInPage }); } catch (e) { }
}
/* === END MhtYtMicGuard === */
/* === MHT YouTube scroll volume (patch MhtYtVolume) ===
   YouTube only: determines the scrollbar volume
   (scrollHeight / clientHeight) for the window, expands
   the reported viewport to the full volume so YouTube
   itself loads the next pages (ghost cards are replaced
   by real cards), and waits until the volume stops
   growing. No window.scrollTo / scrollTop scrolling —
   the page never scrolls visually; only the reported
   viewport height is expanded and resize/scroll events
   are dispatched. Original viewport values are restored.
   Runs BEFORE mhtExpandSpacers / mhtLazyThumbs so the
   newly loaded cards are seen by the existing passes. */
const MHT_YT_VOLUME = true;
const MHT_YT_VOLUME_MAX_MS = 20000;
const MHT_YT_VOLUME_STABLE_ROUNDS = 4;
async function mhtYtVolumeInPage(opts) {
  const maxMs = (opts && opts.maxMs) || 20000;
  const stableNeed = (opts && opts.stableRounds) || 4;
  const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  const isYt = /(^|\.)youtube\.com$/i.test(location.hostname) || /(^|\.)youtu\.be$/i.test(location.hostname);
  const rep = { skipped: '', volume: 0, extent: 0, viewport: 0, cardsBefore: 0, cardsAfter: 0, ghostsBefore: 0, ghostsAfter: 0, rounds: 0, ms: 0, nudged: false };
  if (!isYt) { rep.skipped = 'not-youtube'; return rep; }
  const se = document.scrollingElement || document.documentElement;
  const extentNow = function () {
    return Math.ceil(Math.max(se.scrollHeight || 0, document.documentElement.scrollHeight || 0, document.body ? document.body.scrollHeight : 0));
  };
  const viewportNow = function () { return Math.round(window.innerHeight || document.documentElement.clientHeight || 0); };
  const cardsNow = function () {
    return document.querySelectorAll('ytd-rich-item-renderer,ytd-compact-video-renderer,ytd-video-renderer,ytd-thumbnail,ytd-rich-grid-media').length;
  };
  const ghostsNow = function () {
    return document.querySelectorAll('ytd-ghost-grid-renderer,.ghost-card,ytd-continuation-item-renderer').length;
  };
  const t0 = Date.now();
  const realViewport = viewportNow();
  rep.viewport = realViewport;
  rep.extent = extentNow();
  rep.volume = Math.max(0, rep.extent - realViewport);
  rep.cardsBefore = cardsNow();
  rep.ghostsBefore = ghostsNow();
  if (rep.extent < realViewport * 1.5 && rep.ghostsBefore === 0) {
    rep.ms = Date.now() - t0;
    return rep;
  }
  const LIMIT = 400000;
  let curH = Math.min(Math.max(rep.extent + 200, realViewport), LIMIT);
  const undo = [];
  const override = function (obj, name, getter) {
    if (!obj) return;
    let own = null;
    try { own = Object.getOwnPropertyDescriptor(obj, name) || null; } catch (e) { }
    try {
      Object.defineProperty(obj, name, { configurable: true, enumerable: own ? own.enumerable : false, get: getter });
      undo.push(function () { try { if (own) Object.defineProperty(obj, name, own); else delete obj[name]; } catch (e) { } });
    } catch (e) { }
  };
  const fire = function () {
    try { window.dispatchEvent(new Event('resize')); } catch (e) { }
    try { document.dispatchEvent(new Event('scroll', { bubbles: true })); } catch (e) { }
    try { if (window.visualViewport) { window.visualViewport.dispatchEvent(new Event('resize')); window.visualViewport.dispatchEvent(new Event('scroll')); } } catch (e) { }
  };
  const restore = function () {
    for (let i = undo.length - 1; i >= 0; i--) { try { undo[i](); } catch (e) { } }
    undo.length = 0;
    fire();
  };
  override(window, 'innerHeight', function () { return curH; });
  override(document.documentElement, 'clientHeight', function () { return curH; });
  override(window.visualViewport, 'height', function () { return curH; });
  let lastExtent = rep.extent;
  let lastCards = rep.cardsBefore;
  let lastGhosts = rep.ghostsBefore;
  let stable = 0;
  let rounds = 0;
  try {
    fire();
    while (Date.now() - t0 < maxMs && stable < stableNeed) {
      await sleep(250);
      rounds++;
      const ext = extentNow();
      if (ext + 200 > curH + 100 && ext + 200 < (typeof rep !== 'undefined' && rep && rep.extent ? Math.min(LIMIT, Math.round(rep.extent * 1.2) + 1000) : LIMIT)) { curH = ext + 200; fire(); }
      const cards = cardsNow();
      const ghosts = ghostsNow();
      if (ext === lastExtent && cards === lastCards && ghosts === lastGhosts) stable++;
      else { stable = 0; lastExtent = ext; lastCards = cards; lastGhosts = ghosts; }
      if (rounds % 4 === 0) fire();
      if (ghosts === 0 && stable >= 2) break;
    }
    if (ghostsNow() > 0 && Date.now() - t0 < maxMs) {
      const sents = document.querySelectorAll('ytd-continuation-item-renderer');
      if (sents.length) {
        rep.nudged = true;
        const saved = [];
        for (let i = 0; i < sents.length; i++) {
          const el = sents[i];
          saved.push({ el: el, style: el.getAttribute('style') });
          try {
            el.style.setProperty('position', 'fixed', 'important');
            el.style.setProperty('top', '0', 'important');
            el.style.setProperty('left', '0', 'important');
            el.style.setProperty('visibility', 'hidden', 'important');
          } catch (e) { }
        }
        fire();
        await sleep(800);
        for (let k = 0; k < 8 && Date.now() - t0 < maxMs; k++) {
          await sleep(250);
          rounds++;
          const ext2 = extentNow();
          if (ext2 + 200 > curH + 100 && ext2 + 200 < LIMIT) { curH = ext2 + 200; fire(); }
          if (ghostsNow() === 0) break;
        }
        for (let j = 0; j < saved.length; j++) {
          try {
            const s = saved[j];
            if (s.style === null) s.el.removeAttribute('style');
            else s.el.setAttribute('style', s.style);
          } catch (e) { }
        }
        fire();
      }
    }
  } finally {
    restore();
  }
  rep.rounds = rounds;
  rep.ms = Date.now() - t0;
  rep.extent = extentNow();
  rep.viewport = viewportNow();
  rep.volume = Math.max(0, rep.extent - rep.viewport);
  rep.cardsAfter = cardsNow();
  rep.ghostsAfter = ghostsNow();
  return rep;
}
async function mhtYtVolume(tabId) {
  if (!MHT_YT_VOLUME) return;
  try {
    const r = await chrome.scripting.executeScript({ target: { tabId: tabId }, world: 'MAIN', func: mhtYtVolumeInPage, args: [{ maxMs: MHT_YT_VOLUME_MAX_MS, stableRounds: MHT_YT_VOLUME_STABLE_ROUNDS }] });
    const res = r && r[0] && r[0].result;
    if (res) console.log('SaveAsMHT: yt volume filled:', JSON.stringify(res));
  } catch (e) { console.warn('SaveAsMHT: yt volume failed', e); }
}
/* === END MhtYtVolume === */
/* === MHT patch MhtCarouselAutoIcons (part icons) ===
   The icons of many sites are <use href="/sprite.svg#name">. Such an external reference does not work in a saved .mht (the file
   is not saved with the page and the address is no longer the same site), so arrows, carts, hearts ... came out empty.
   Right before the capture every sprite that is used is read (here, the extension may read any address), the used symbols are
   written into the page as an invisible <svg> and the <use> elements point to them with a plain #id. Everything is put back after. */
function mhtSpritesScanInPage() {
    const urls = {};
    document.querySelectorAll('use').forEach(function (u) {
        const raw = u.getAttribute('href') || u.getAttribute('xlink:href') || '';
        const i = raw.indexOf('#');
        if (i <= 0) return;
        try { urls[new URL(raw.slice(0, i), document.baseURI).href] = 1; } catch (e) { }
    });
    return { urls: Object.keys(urls) };
}
function mhtSpritesApplyInPage(texts) {
    const P = 'data-save-as-mht-';
    const SVGNS = 'http://www.w3.org/2000/svg';
    const rep = { used: 0, symbols: 0, missing: 0 };
    const parsed = {};
    const holder = document.createElementNS(SVGNS, 'svg');
    holder.setAttribute(P + 'injected', 'sprite');
    holder.setAttribute('aria-hidden', 'true');
    holder.setAttribute('width', '0');
    holder.setAttribute('height', '0');
    holder.setAttribute('style', 'position:absolute!important;width:0!important;height:0!important;overflow:hidden!important;pointer-events:none!important;left:0!important;top:0!important');
    const made = new Map();
    const byId = function (doc, id) {
        let el = null;
        try { el = doc.getElementById(id); } catch (e) { }
        if (!el) { try { el = doc.querySelector('[id="' + String(id).replace(/(["\\])/g, '\\$1') + '"]'); } catch (e) { } }
        return el;
    };
    // what a symbol needs from the same file (gradients, clip paths, other symbols): copied once with its own id
    const pullRefs = function (doc, node, depth) {
        if (depth > 2) return;
        const html = new XMLSerializer().serializeToString(node);
        const ids = {};
        html.replace(/url\(\s*['"]?#([^)'"\s]+)/g, function (m, id) { ids[id] = 1; return m; });
        html.replace(/(?:xlink:)?href="#([^"]+)"/g, function (m, id) { ids[id] = 1; return m; });
        Object.keys(ids).forEach(function (id) {
            if (document.getElementById(id) || holder.querySelector('[id="' + id + '"]')) return;
            const src = byId(doc, id);
            if (!src || src === node || src.contains(node)) return;
            holder.appendChild(document.importNode(src, true));
            pullRefs(doc, src, depth + 1);
        });
    };
    let n = 0;
    document.querySelectorAll('use').forEach(function (u) {
        const attr = u.hasAttribute('href') ? 'href' : (u.hasAttribute('xlink:href') ? 'xlink:href' : '');
        if (!attr) return;
        const raw = u.getAttribute(attr);
        const i = raw.indexOf('#');
        if (i <= 0 || i === raw.length - 1) return;
        let abs;
        try { abs = new URL(raw.slice(0, i), document.baseURI).href; } catch (e) { return; }
        if (!texts[abs]) { rep.missing++; return; }
        let id = raw.slice(i + 1);
        try { id = decodeURIComponent(id); } catch (e) { }
        const key = abs + '#' + id;
        let nid = made.get(key);
        if (!nid) {
            let doc = parsed[abs];
            if (doc === undefined) {
                try { doc = new DOMParser().parseFromString(texts[abs], 'image/svg+xml'); } catch (e) { doc = null; }
                if (doc && doc.getElementsByTagName('parsererror').length) doc = null;
                parsed[abs] = doc;
            }
            const src = doc ? byId(doc, id) : null;
            if (!src) { rep.missing++; return; }
            const sym = document.createElementNS(SVGNS, 'symbol');
            if (src.localName === 'symbol') {
                Array.prototype.forEach.call(src.attributes, function (a) { if (a.name !== 'id') sym.setAttribute(a.name, a.value); });
                Array.prototype.forEach.call(src.childNodes, function (k) { sym.appendChild(document.importNode(k, true)); });
            } else if (src.localName === 'svg') {
                ['viewBox', 'preserveAspectRatio'].forEach(function (a) { if (src.hasAttribute(a)) sym.setAttribute(a, src.getAttribute(a)); });
                Array.prototype.forEach.call(src.childNodes, function (k) { sym.appendChild(document.importNode(k, true)); });
            } else {
                sym.appendChild(document.importNode(src, true));
            }
            nid = 'mht-sprite-' + (++n) + '-' + String(id).replace(/[^A-Za-z0-9_-]/g, '_');
            sym.setAttribute('id', nid);
            holder.appendChild(sym);
            pullRefs(doc, src, 0);
            made.set(key, nid);
            rep.symbols++;
        }
        u.setAttribute(P + 'sprite-attr', attr);
        u.setAttribute(P + 'sprite-raw', raw);
        u.setAttribute(attr, '#' + nid);
        rep.used++;
    });
    if (rep.symbols) (document.body || document.documentElement).appendChild(holder);
    return rep;
}
function mhtSpritesCleanupInPage() {
    const P = 'data-save-as-mht-';
    document.querySelectorAll('[' + P + 'sprite-attr]').forEach(function (u) {
        const a = u.getAttribute(P + 'sprite-attr');
        const raw = u.getAttribute(P + 'sprite-raw');
        if (a && raw !== null) u.setAttribute(a, raw);
        u.removeAttribute(P + 'sprite-attr');
        u.removeAttribute(P + 'sprite-raw');
    });
    document.querySelectorAll('[' + P + 'injected="sprite"]').forEach(function (e) { e.remove(); });
}
async function mhtSpritesInline(tabId) {
    if (!MHT_SPRITES) return;
    try {
        const found = await chrome.scripting.executeScript({ target: { tabId: tabId, allFrames: true }, func: mhtSpritesScanInPage });
        const cache = new Map();
        const get = function (u) {
            if (!cache.has(u)) {
                cache.set(u, (async function () {
                    const ctl = new AbortController();
                    const tm = setTimeout(function () { ctl.abort(); }, 8000);
                    try {
                        const resp = await fetch(u, { credentials: 'include', signal: ctl.signal });
                        if (!resp.ok) return null;
                        const t = await resp.text();
                        return t.length < 4000000 && t.indexOf('<') >= 0 ? t : null;
                    } catch (e) { return null; } finally { clearTimeout(tm); }
                })());
            }
            return cache.get(u);
        };
        let used = 0;
        for (const r of (found || [])) {
            const res = r && r.result;
            if (!res || !res.urls || !res.urls.length) continue;
            const texts = {};
            for (const u of res.urls) { const t = await get(u); if (t) texts[u] = t; }
            if (!Object.keys(texts).length) continue;
            const a = await chrome.scripting.executeScript({ target: { tabId: tabId, frameIds: [r.frameId] }, func: mhtSpritesApplyInPage, args: [texts] });
            const rep = a && a[0] && a[0].result;
            if (rep) used += rep.used;
        }
        console.log('SaveAsMHT: svg sprite icons inlined:', used);
    } catch (e) { console.warn('SaveAsMHT: svg sprite icons failed', e); }
}
async function mhtSpritesCleanup(tabId) {
    try { await chrome.scripting.executeScript({ target: { tabId: tabId, allFrames: true }, func: mhtSpritesCleanupInPage }); } catch (e) { }
}async function captureTabWithLink(tab) {
    mhtTickReset();
    await mhtYtMicGuard(tab.id); mhtTick('ytMicGuard'); try {
        await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: injectSourceLink,
            args: [tab.url],
        });
    }
    catch (e) {
        console.warn('SaveAsMHT: could not add source link to this page', e);
    }
    try {
        
        await mhtInputLock(tab.id); await mhtPermGuard(tab.id); await mhtGuard(tab.id); await Promise.all([mhtLoopSample(tab.id), mhtMqSample(tab.id)]); mhtTick('loopAndMarquee'); await mhtMotionTime(tab.id); mhtTick('motionTime'); await mhtTrigInstall(tab.id); await mhtAnimState(tab.id); mhtTick('animState'); await mhtExpandVirtualRows(tab.id); mhtTick('linkAndVirtualRows');   await mhtChildFrames(tab.id); mhtTick('childFrames'); await mhtExpandAbsLists(tab.id); mhtTick('fillLists'); await mhtYtVolume(tab.id); mhtTick('ytVolume'); await mhtExpandSpacers(tab.id); mhtTick('spacersOnly'); await mhtCarouselCollect(tab.id); mhtTick('carouselCollect');
    mhtTick('spacers');  await mhtFreezeHidden(tab.id);
        mhtTick('freezeHidden'); await mhtShadowStyles(tab.id);
        mhtTick('shadowStyles'); await mhtLazyThumbs(tab.id);
        mhtTick('lazyThumbs'); await mhtKeepControlColors(tab.id); mhtTick('controlColors'); await mhtMarkNested(tab.id);
        mhtTick('markNested'); await mhtSettleDom(tab.id); mhtTick('settle'); await mhtMotionApply(tab.id); mhtTick('motion'); await mhtTfsApply(tab.id); mhtTick('virtualScroll'); await mhtAutoApply(tab.id); await mhtViewTriggerApply(tab.id); mhtTick('autoMotion'); await mhtMqApply(tab.id); await mhtChildFramesDedupe(tab.id); await mhtCarouselApply(tab.id); await mhtDecorVideosTag(tab.id, true); await mhtMarkNested(tab.id); mhtTick('carousel'); await mhtSpritesInline(tab.id); mhtTick('sprites'); await mhtClickLinks(tab.id); mhtTick('clickLinks'); await mhtTrimTail(tab.id); mhtTick('trimTail'); await mhtOverflowFix(tab.id); return await mhtCaptureWithFrames(tab.id, tab.url);
    }
    finally {
        try {
            mhtTick('captureTotal'); mhtTickReport(); await mhtClickLinksCleanup(tab.id); await mhtTrimTailCleanup(tab.id); await mhtSpritesCleanup(tab.id); await mhtCarouselCleanup(tab.id); await mhtOverflowFixCleanup(tab.id); await mhtMqCleanup(tab.id); await mhtAutoCleanup(tab.id); await mhtViewTriggerCleanup(tab.id); await mhtTfsCleanup(tab.id); await mhtAnimStateCleanup(tab.id); await mhtMotionCleanup(tab.id); await mhtExpandSpacersCleanup(tab.id); await mhtChildFramesCleanup(tab.id); await mhtNestCleanup(tab.id); await mhtStillVideosCleanup(tab.id); await mhtVideoFramesCleanup(tab.id); await mhtLazyThumbsCleanup(tab.id);
            await mhtShadowStylesCleanup(tab.id);
            await chrome.scripting.executeScript({
                target: { tabId: tab.id },
                func: removeSourceLink,
            });
        }
        catch (e) { }
        try { await mhtPermGuardOff(tab.id); } catch (e) { }
        try { try { await mhtYtMicGuardCleanup(tab.id); } catch (e) { } await mhtInputUnlock(tab.id); } catch (e) { }
    }
}
// Runs inside the page
function injectSourceLink(url) {
    const id = '__save_as_mht_source_link__';
    document.getElementById(id)?.remove();
    const a = document.createElement('a');
    a.id = id;
    a.href = url;
    a.target = '_blank';
    a.rel = 'opener';
    a.title = url;
    a.textContent = 'PROCESSING';
    a.style.cssText = [
        'all:initial!important',
        'display:block!important',
        'position:fixed!important',
        'top:8px!important',
        'left:8px!important',
        'z-index:2147483647!important',
        'box-sizing:border-box!important',
        'width:max-content!important', 'inline-size:max-content!important', 'max-width:none!important',
        'padding:7px 18px!important', 'padding-block:7px!important', 'padding-inline:18px!important', 'text-align:center!important',
        'background:#bb1919!important',
        'color:#ffffff!important',
        'border:0!important',
        'border-radius:9999px!important', 'border-start-start-radius:9999px!important', 'border-start-end-radius:9999px!important', 'border-end-start-radius:9999px!important', 'border-end-end-radius:9999px!important',
        'box-shadow:0 2px 10px rgba(0,0,0,.4)!important',
        'font:700 15px/1.4 Arial,Helvetica,sans-serif!important',
        'text-decoration:none!important',
        'white-space:nowrap!important', 'text-transform:uppercase!important',
        'cursor:pointer!important',
        'pointer-events:auto!important',
        'opacity:1!important',
        'visibility:visible!important',
    ].join(';');
    document.documentElement.appendChild(a);
}
// Runs inside the page
function removeSourceLink() {
    document.getElementById('__save_as_mht_source_link__')?.remove();
document.querySelectorAll('[data-save-as-mht-injected]').forEach(function (el) { el.remove(); });
document.querySelectorAll('[data-save-as-mht-vl-style]').forEach(function (el) {
    const v = el.getAttribute('data-save-as-mht-vl-style') || '';
    if (v.charAt(0) === 'S') el.setAttribute('style', v.slice(1)); else el.removeAttribute('style');
    el.removeAttribute('data-save-as-mht-vl-style');
});
    const mhtCs = document.getElementById('__save_as_mht_controls_style__');
    if (mhtCs) mhtCs.remove();
    document.querySelectorAll('[data-save-as-mht-ctl]').forEach(function (el) { el.removeAttribute('data-save-as-mht-ctl'); });
    ;
    document.querySelectorAll('[data-save-as-mht-prev-style]').forEach(function (el) {
        const v = el.getAttribute('data-save-as-mht-prev-style') || '';
        if (v.charAt(0) === 'S') el.setAttribute('style', v.slice(1)); else el.removeAttribute('style');
        el.removeAttribute('data-save-as-mht-prev-style');
    });
}
/* === MHT marquee fill (patch MhtMarqueeFill) ===
   A saved .mht has no scripts, so a text strip that a script moves (a marquee / ticker) stays frozen.
   The old endless-motion pass finds the loop period only from a wrap-around that it has seen or from two equal
   child elements. A strip that is ONE text node with the same phrase repeated has neither, so it stayed static.
   Here the period (the boundary of the strip) is taken from the geometry: the distance between the first word
   of the first copy and the first word of the second copy. The speed and the direction are measured from the live
   page without any scrolling. When the strip is too short to cover the screen, copies of the phrase are added for
   the time of the capture (the strip is filled). The motion is written as a CSS animation of the translate property
   (linear, infinite) in em, so it does not depend on the window or the font size of the saved page.
   Everything is put back after the capture. Set MHT_MARQUEE_FILL to false to switch the patch off. */
const MHT_MARQUEE_FILL = true;
const MHT_MQ_SAMPLE_MS = 900;
const MHT_MQ_MAX = 8;

/* Runs inside the page (every frame): finds repeated-text strips and measures their motion */
async function mhtMqSampleInPage(opts) {
  const W = window;
  const KEY = '__saveAsMhtMq';
  const rep = { cand: 0, moving: 0 };
  try {
    if (W[KEY] && W[KEY].undo) {
      W[KEY].undo.forEach(function (u) { if (u.node.isConnected) u.node.data = u.data; });
    }
  } catch (e) { }
  const st = { items: [], undo: [] };
  W[KEY] = st;
  const body = document.body;
  if (!body) return rep;
  const skipTag = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEMPLATE: 1, TEXTAREA: 1, TITLE: 1, HEAD: 1 };
  const rangeAt = function (node, off, len) {
    const r = document.createRange();
    r.setStart(node, off);
    r.setEnd(node, off + len);
    return r.getBoundingClientRect();
  };
  const cands = [];
  const tw = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  let node = null;
  let scanned = 0;
  while ((node = tw.nextNode()) !== null && scanned < 30000 && cands.length < opts.max * 4) {
    scanned++;
    const d = node.data;
    if (!d || d.length < 6 || d.length > 6000) continue;
    const p = node.parentElement;
    if (!p || skipTag[p.tagName] || p.closest('[data-save-as-mht-injected]')) continue;
    const words = [];
    const offs = [];
    const re = /\S+/g;
    let m = null;
    while ((m = re.exec(d)) !== null) {
      words.push(m[0]);
      offs.push(m.index);
      if (words.length > 800) break;
    }
    if (words.length < 2 || words.length > 800) continue;
    let k = 0;
    for (let q = 1; q <= (words.length >> 1); q++) {
      let ok = true;
      for (let i = q; i < words.length; i++) {
        if (words[i] !== words[i - q]) { ok = false; break; }
      }
      if (ok) { k = q; break; }
    }
    if (!k) continue;
    const last = words.length - 1;
    const r0 = rangeAt(node, offs[0], words[0].length);
    const rk = rangeAt(node, offs[k], words[k].length);
    const rl = rangeAt(node, offs[last], words[last].length);
    if (!(r0.width > 0) || !(rk.width > 0) || !(rl.width > 0)) continue;
    if (Math.abs(rk.top - r0.top) > 3 || Math.abs(rl.top - r0.top) > 3) continue;
    const P = rk.left - r0.left;
    if (!(P > 20)) continue;
    cands.push({
      node: node, el: p, data: d, P: P,
      off0: offs[0], len0: words[0].length,
      offK: offs[k], lenK: words[k].length,
      offL: offs[last], lenL: words[last].length,
      unit: words.slice(0, k).join(' '),
      xs: [], ts: [], bad: false
    });
  }
  rep.cand = cands.length;
  if (!cands.length) return rep;
  const t0 = performance.now();
  const take = function () {
    const t = (performance.now() - t0) / 1000;
    cands.forEach(function (c) {
      if (c.bad) return;
      try {
        c.xs.push(rangeAt(c.node, c.off0, c.len0).left);
        c.ts.push(t);
      } catch (e) { c.bad = true; }
    });
  };
  take();
  while (performance.now() - t0 < opts.ms) {
    await new Promise(function (res) { setTimeout(res, 120); });
    take();
  }
  cands.forEach(function (c) {
    if (c.bad || c.xs.length < 4 || st.items.length >= opts.max) return;
    const ys = [0];
    let acc = 0;
    for (let i = 1; i < c.xs.length; i++) {
      let dx = c.xs[i] - c.xs[i - 1];
      dx -= c.P * Math.round(dx / c.P);
      acc += dx;
      ys.push(acc);
    }
    const n = ys.length;
    let sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0;
    for (let i = 0; i < n; i++) {
      sx += c.ts[i]; sy += ys[i];
      sxx += c.ts[i] * c.ts[i]; sxy += c.ts[i] * ys[i]; syy += ys[i] * ys[i];
    }
    const vt = n * sxx - sx * sx;
    const vy = n * syy - sy * sy;
    const cv = n * sxy - sx * sy;
    if (!(vt > 0) || !(vy > 0)) return;
    const v = cv / vt;
    const r2 = (cv * cv) / (vt * vy);
    if (!(Math.abs(v) >= 4) || r2 < 0.97) return;
    c.v = v;
    st.items.push(c);
  });
  rep.moving = st.items.length;
  return rep;
}

/* Runs inside the page (every frame): fills the strip and writes the endless motion as CSS */
function mhtMqApplyInPage() {
  const W = window;
  const KEY = '__saveAsMhtMq';
  const ATTR = 'data-save-as-mht-mq';
  const st = W[KEY];
  const rep = { applied: 0, filled: 0, neutral: 0, skipped: 0 };
  if (!st || !st.items || !st.items.length) return rep;
  const vwMax = Math.max(W.innerWidth || 0, document.documentElement.clientWidth || 0, (W.screen && W.screen.width) || 0, 1);
  const rangeAt = function (node, off, len) {
    const r = document.createRange();
    r.setStart(node, off);
    r.setEnd(node, off + len);
    return r.getBoundingClientRect();
  };
  const num = function (x) { return Math.round(x * 10000) / 10000; };
  let anims = [];
  try { anims = document.getAnimations ? document.getAnimations() : []; } catch (e) { }
  const busy = function (el, textLen) {
    return anims.some(function (a) {
      try {
        const t = a.effect && a.effect.target;
        if (!t || typeof a.animationName !== 'string' || a.playState !== 'running') return false;
        const related = (t === el) || el.contains(t) ||
          (t !== document.body && t !== document.documentElement && t.contains(el) && (t.textContent || '').length <= textLen * 2 + 100);
        if (!related) return false;
        const props = {};
        a.effect.getKeyframes().forEach(function (kf) { Object.keys(kf).forEach(function (pn) { props[pn] = 1; }); });
        return !!(props.transform || props.translate);
      } catch (e) { return false; }
    });
  };
  const jobs = [];
  let seq = 0;
  st.items.forEach(function (it) {
    try {
      const node = it.node;
      const el = it.el;
      if (!node.isConnected || !el.isConnected || node.data !== it.data) { rep.skipped++; return; }
      if (el.closest('[data-save-as-mht-lp]') || el.querySelector('[data-save-as-mht-lp]') || busy(el, it.data.length)) { rep.skipped++; return; }
      let mv = null;
      for (let q = el, i = 0; q && q !== document.body && q !== document.documentElement && i < 6; q = q.parentElement, i++) {
        const sa = q.style;
        if (sa && ((sa.transform && sa.transform !== 'none') || (sa.translate && sa.translate !== 'none'))) { mv = q; break; }
      }
      if (mv && (mv.textContent || '').length > it.data.length * 2 + 100) mv = null;
      let kind = 'x';
      let tgt = el;
      let ty = 0;
      if (mv) {
        const cs = getComputedStyle(mv);
        if (mv.style.translate && mv.style.translate !== 'none') {
          const parts = String(cs.translate).split(/\s+/);
          if (/px$/.test(parts[0]) && (parts.length < 2 || /px$/.test(parts[1]))) {
            kind = 'b';
            tgt = mv;
            ty = parts.length > 1 ? parseFloat(parts[1]) : 0;
          }
        } else if (cs.transform && cs.transform !== 'none') {
          const mt = new DOMMatrix(cs.transform);
          if (Math.abs(mt.a - 1) < 0.001 && Math.abs(mt.d - 1) < 0.001 && Math.abs(mt.b) < 0.001 && Math.abs(mt.c) < 0.001) {
            kind = 'a';
            tgt = mv;
            ty = mt.m42;
          }
        }
      }
      if (tgt.hasAttribute(ATTR)) { rep.skipped++; return; }
      const id = ++seq;
      tgt.setAttribute(ATTR, String(id));
      jobs.push({ it: it, id: id, kind: kind, tgt: tgt, ty: ty || 0 });
    } catch (e) { rep.skipped++; }
  });
  if (!jobs.length) return rep;
  const neutralRule = function (j) {
    const sel = '[' + ATTR + '="' + j.id + '"]';
    if (j.kind === 'a') return sel + '{transform:translate3d(0px,' + num(j.ty) + 'px,0px)!important}';
    if (j.kind === 'b') return sel + '{translate:0px ' + num(j.ty) + 'px!important}';
    return '';
  };
  const style = document.createElement('style');
  style.setAttribute('data-save-as-mht-injected', '1');
  style.setAttribute('data-save-as-mht-mq-style', '1');
  style.textContent = jobs.map(neutralRule).join('\n');
  (document.head || document.documentElement).appendChild(style);
  const frames = [];
  const rules = [];
  jobs.forEach(function (j) {
    try {
      const it = j.it;
      const node = it.node;
      const r0 = rangeAt(node, it.off0, it.len0);
      const rk = rangeAt(node, it.offK, it.lenK);
      const P = rk.left - r0.left;
      if (!(P > 20)) { rep.skipped++; return; }
      const fs = parseFloat(getComputedStyle(j.tgt).fontSize);
      if (!(fs > 0)) { rep.skipped++; return; }
      const s = it.v < 0 ? -1 : 1;
      const neutral = j.kind !== 'x';
      const margin = neutral ? 0 : Math.min(Math.abs(it.v) * 8, 2 * P);
      const L = r0.left;
      const rl = rangeAt(node, it.offL, it.lenL);
      const totalW = rl.right - r0.left;
      const need = vwMax + 2 * P + 2 * margin;
      if (totalW < need) {
        const copies = Math.ceil((need - totalW) / P);
        if (copies > 80) { rep.skipped++; return; }
        st.undo.push({ node: node, data: node.data });
        let add = '';
        for (let c = 0; c < copies; c++) add += ' ' + it.unit;
        node.data = node.data + add;
        rep.filled++;
      }
      const xHi = s < 0 ? 0 : -P - margin;
      const kk = Math.ceil((L - xHi) / P - 0.000001);
      const d0 = -kk * P;
      const dur = Math.min(3600, Math.max(0.5, P / Math.abs(it.v)));
      const from = num(d0 / fs);
      const to = num((d0 + s * P) / fs);
      const yv = j.kind === 'b' ? (num(j.ty) + 'px') : '0';
      const name = '__mht_mq' + j.id;
      frames.push('@keyframes ' + name + '{from{translate:' + from + 'em ' + yv + '}to{translate:' + to + 'em ' + yv + '}}');
      rules.push('[' + ATTR + '="' + j.id + '"]{animation:' + name + ' ' + num(dur) + 's linear infinite!important}');
      if (j.kind === 'a') rules.push(neutralRule(j));
      if (neutral) rep.neutral++;
      rep.applied++;
    } catch (e) { rep.skipped++; }
  });
  if (!rules.length) {
    style.remove();
    jobs.forEach(function (j) { j.tgt.removeAttribute(ATTR); });
    return rep;
  }
  style.textContent = frames.join('\n') + '\n' + rules.join('\n');
  return rep;
}

/* Runs inside the page (every frame): puts everything of this patch back */
function mhtMqCleanupInPage() {
  const W = window;
  const KEY = '__saveAsMhtMq';
  const st = W[KEY];
  try {
    document.querySelectorAll('style[data-save-as-mht-mq-style]').forEach(function (s) { s.remove(); });
    document.querySelectorAll('[data-save-as-mht-mq]').forEach(function (e) { e.removeAttribute('data-save-as-mht-mq'); });
  } catch (e) { }
  try {
    if (st && st.undo) {
      st.undo.forEach(function (u) { if (u.node.isConnected) u.node.data = u.data; });
    }
  } catch (e) { }
  try { delete W[KEY]; } catch (e) { W[KEY] = null; }
}

async function mhtMqSample(tabId) {
  if (!MHT_MARQUEE_FILL) return;
  try {
    const res = await chrome.scripting.executeScript({
      target: { tabId: tabId, allFrames: true },
      func: mhtMqSampleInPage,
      args: [{ ms: MHT_MQ_SAMPLE_MS, max: MHT_MQ_MAX }],
    });
    let n = 0;
    (res || []).forEach(function (r) { n += (r && r.result && r.result.moving) || 0; });
    console.log('SaveAsMHT: moving repeated-text strips found:', n);
  } catch (e) {
    console.warn('SaveAsMHT: marquee sampling failed', e);
  }
}

async function mhtMqApply(tabId) {
  if (!MHT_MARQUEE_FILL) return;
  try {
    const res = await chrome.scripting.executeScript({
      target: { tabId: tabId, allFrames: true },
      func: mhtMqApplyInPage,
    });
    const out = [];
    (res || []).forEach(function (r) {
      if (r && r.result && (r.result.applied || r.result.skipped)) out.push(JSON.stringify(r.result));
    });
    if (out.length) console.log('SaveAsMHT: marquee strips made endless:', out.join(' '));
  } catch (e) {
    console.warn('SaveAsMHT: marquee apply failed', e);
  }
}

async function mhtMqCleanup(tabId) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tabId, allFrames: true },
      func: mhtMqCleanupInPage,
    });
  } catch (e) { }
}
/* === END MhtMarqueeFill === */
// === MHT permission guard (patch MhtPermGuard) ===
// A page can ask the browser for things that make a window appear in the middle of the capture: the microphone / the camera
// (the voice search of YouTube), the screen, the position, the notifications, the clipboard, a new window, a dialog, the full screen.
// For the time of the capture the calls of the page (not of the user) that would open such a window are refused: they get the
// answer "not allowed" and nothing is asked. Everything is put back at the end (or by itself after MHT_PERM_GUARD_MAX_MS).
// Set MHT_PERM_GUARD to false to switch it off.
const MHT_PERM_GUARD = true;
const MHT_PERM_GUARD_MAX_MS = 6e5;
// Runs in the world of the page (top frame)
function mhtPermGuardInPage(maxMs) {
    const KEY = '__saveAsMhtPermGuard';
    if (window[KEY]) return 'already';
    const undo = [];
    const swap = function (obj, name, fn) {
        try {
            if (!obj) return;
            const d = Object.getOwnPropertyDescriptor(obj, name);
            if (!d || !d.configurable || typeof d.value !== 'function') return;
            Object.defineProperty(obj, name, { value: fn, configurable: true, writable: true, enumerable: d.enumerable });
            undo.push(function () { Object.defineProperty(obj, name, d); });
        } catch (e) { }
    };
    const deny = function () { return function () { return Promise.reject(new DOMException('Not allowed while the page is saved', 'NotAllowedError')); }; };
    if (window.MediaDevices) { swap(MediaDevices.prototype, 'getUserMedia', deny()); swap(MediaDevices.prototype, 'getDisplayMedia', deny()); }
    if (window.Navigator) { swap(Navigator.prototype, 'webkitGetUserMedia', function (c, ok, err) { if (typeof err === 'function') setTimeout(function () { err(new DOMException('Not allowed', 'NotAllowedError')); }, 0); }); }
    ['SpeechRecognition', 'webkitSpeechRecognition'].forEach(function (n) {
        const C = window[n];
        if (C && C.prototype) swap(C.prototype, 'start', function () {
            const self = this;
            setTimeout(function () { try { self.dispatchEvent(new Event('error')); self.dispatchEvent(new Event('end')); } catch (e) { } }, 0);
        });
    });
    if (window.Notification) swap(Notification, 'requestPermission', function () { return Promise.resolve('default'); });
    if (window.Geolocation) {
        swap(Geolocation.prototype, 'getCurrentPosition', function (ok, err) { if (typeof err === 'function') setTimeout(function () { err({ code: 1, message: 'Not allowed' }); }, 0); });
        swap(Geolocation.prototype, 'watchPosition', function (ok, err) { if (typeof err === 'function') setTimeout(function () { err({ code: 1, message: 'Not allowed' }); }, 0); return 0; });
    }
    try { if (navigator.clipboard) { const CP = Object.getPrototypeOf(navigator.clipboard); swap(CP, 'readText', deny()); swap(CP, 'read', deny()); } } catch (e) { }
    swap(window, 'open', function () { return null; });
    swap(window, 'alert', function () { });
    swap(window, 'confirm', function () { return false; });
    swap(window, 'prompt', function () { return null; });
    swap(window, 'print', function () { });
    swap(Element.prototype, 'requestFullscreen', deny());
    swap(Element.prototype, 'webkitRequestFullscreen', deny());
    if (window.HTMLVideoElement) swap(HTMLVideoElement.prototype, 'requestPictureInPicture', deny());
    const timer = setTimeout(function () { try { window[KEY] && window[KEY](); } catch (e) { } }, maxMs);
    window[KEY] = function () {
        clearTimeout(timer);
        undo.reverse().forEach(function (f) { try { f(); } catch (e) { } });
        try { delete window[KEY]; } catch (e) { window[KEY] = null; }
    };
    return 'on';
}
function mhtPermGuardOffInPage() {
    try { if (window.__saveAsMhtPermGuard) window.__saveAsMhtPermGuard(); } catch (e) { }
}
async function mhtPermGuard(tabId) {
    if (!MHT_PERM_GUARD) return;
    try { await chrome.scripting.executeScript({ target: { tabId: tabId }, world: 'MAIN', func: mhtPermGuardInPage, args: [MHT_PERM_GUARD_MAX_MS] }); }
    catch (e) { console.warn('SaveAsMHT: permission guard failed', e); }
}
async function mhtPermGuardOff(tabId) {
    if (!MHT_PERM_GUARD) return;
    try { await chrome.scripting.executeScript({ target: { tabId: tabId }, world: 'MAIN', func: mhtPermGuardOffInPage }); } catch (e) { }
}
// === END MhtPermGuard ===
// === MHT carousel report (patch MhtCarouselReport) ===
// What the carousel step found, pressed, refused and saved is written into the saved page as <meta name="save-as-mht-carousel-report">
// (it is taken out of the live page right after the capture). Open the .mht in a text editor and search for that name.
function mhtCarouselReportInPage(applied) {
    try {
        const store = window.__saveAsMhtCarousel;
        const data = { collect: (store && store.rep) || null, apply: applied || null, at: new Date().toISOString() };
        let json = JSON.stringify(data);
        if (json.length > 7000) json = json.slice(0, 7000) + '...';
        const m = document.createElement('meta');
        m.setAttribute('name', 'save-as-mht-carousel-report');
        m.setAttribute('content', json);
        m.setAttribute('data-save-as-mht-injected', 'car');
        document.head.appendChild(m);
    } catch (e) { }
}
// === END MhtCarouselReport ===
// === MHT click links (patch MhtClickLinks) ===
// A saved page has no JavaScript. On the live page many things that look like links are not links: the round story pictures at the
// top of Instagram, the picture of a post, the comment icon. They are <div role="button"> that a script turns into a page change,
// so in the saved file a click does nothing. For the capture such an element is wrapped into a real <a href target="_blank">
// (display: contents: the layout, the sizes and the look do not change). The address is the one that the site itself opens:
//  - Instagram stories: /stories/<user>/ (the name is taken from the label of the round picture);
//  - a post (article) that has an address of its own (the link with the date, /p/..., /status/...): its pictures and its comment
//    icon open this address. Pictures that already are inside a link, avatars and small icons are left alone.
// The wrappers are put also around the pictures of the saved carousel states. They are taken away right after the capture
// (the cleanup runs before all other cleanups). Set MHT_CLICK_LINKS to false to switch the patch off.
const MHT_CLICK_LINKS = true;
const MHT_CAROUSEL_PARALLEL = 8;
const MHT_CAROUSEL_ROUNDS = 4;   // (patch MhtCarouselRounds) at most so many looks at the page for carousels   // (patch MhtCarouselParallel) carousels that are walked through at the same time, 1 = one after another
// Runs inside the page (top frame)
function mhtClickLinksInPage() {
    const A = 'data-save-as-mht-lnk';
    const rep = { stories: 0, media: 0, comments: 0, posts: 0 };
    try { document.querySelectorAll('a[' + A + ']').forEach(function (a) { while (a.firstChild) a.parentNode.insertBefore(a.firstChild, a); a.remove(); }); } catch (e) { }
    const host = location.hostname;
    const wrap = function (el, href) {
        if (!el || !el.parentNode || !href || el.closest('a[href]') || el.querySelector('a[href]')) return false;
        const a = document.createElement('a');
        a.setAttribute(A, '1');
        a.setAttribute('href', href);
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener');
        a.setAttribute('style', 'display:contents;color:inherit;text-decoration:none;cursor:pointer');
        el.parentNode.insertBefore(a, el);
        a.appendChild(el);
        return true;
    };
    const size = function (el) { const r = el.getBoundingClientRect(); return { w: r.width, h: r.height }; };
    // 1) Instagram: the round pictures with the stories
    if (/(^|\.)instagram\.com$/i.test(host)) {
        const LAB = /^(\u0418\u0441\u0442\u043e\u0440\u0438\u044f|\u0418\u0441\u0442\u043e\u0440\u0438\u0438|Story|Stories|Storys|Hekay\u0259|Hikaye|Historia|Histoire|Storia|Geschichte)\s+([A-Za-z0-9._]{1,30})/i;
        const ALT = /(?:\u0424\u043e\u0442\u043e \u043f\u0440\u043e\u0444\u0438\u043b\u044f|profile picture|Profile photo|Profil \u015f\u0259kli|Profil foto\u011fraf\u0131)\s*(?:of\s+)?([A-Za-z0-9._]{1,30})/i;
        const q = document.querySelectorAll('[role="button"][aria-label]');
        for (let i = 0; i < q.length && i < 600; i++) {
            const b = q[i];
            let user = '';
            const m = LAB.exec(b.getAttribute('aria-label') || '');
            if (m) user = m[2];
            else if (b.querySelector('span[role="link"]')) {
                const im = b.querySelector('img[alt]');
                const m2 = im && ALT.exec(im.getAttribute('alt') || '');
                if (m2 && /(\u0438\u0441\u0442\u043e\u0440\u0438|stor|hekay|hikay|histor)/i.test(b.getAttribute('aria-label') || '')) user = m2[1];
            }
            if (user && wrap(b, location.origin + '/stories/' + user + '/')) rep.stories++;
        }
    }
    // 2) posts (article) with an address of their own: pictures and the comment icon open it
    const PERMA = /\/(p|reel|reels|tv|status|post|posts|photo|video|videos|watch)\/[A-Za-z0-9_.\-]+/i;
    const COMMENT = /\u043a\u043e\u043c\u043c\u0435\u043d\u0442|comment|\u015f\u0259rh|yorum|comentar|kommentar|commenta|commentaire|\u8bc4\u8bba|\u30b3\u30e1\u30f3\u30c8|\ub313\uae00/i;
    const arts = document.querySelectorAll('article');
    for (let ai = 0; ai < arts.length && ai < 400; ai++) {
        const art = arts[ai];
        if (!art.getClientRects().length) continue;
        let link = null;
        const t = art.querySelector('time');
        const tl = t && t.closest('a[href]');
        if (tl && PERMA.test(tl.pathname || '')) link = tl;
        if (!link) {
            const all = art.querySelectorAll('a[href]');
            for (let i = 0; i < all.length && !link; i++) if (/\/(p|status|post|posts|photo|video|videos|watch|tv)\//i.test(all[i].pathname || '')) link = all[i];
            for (let i = 0; i < all.length && !link; i++) if (PERMA.test(all[i].pathname || '')) link = all[i];
        }
        if (!link || !link.href) continue;
        const href = link.href;
        rep.posts++;
        // the comment icon (an element with a label / an icon with a label)
        const cands = art.querySelectorAll('svg[aria-label],[aria-label][role="button"],button[aria-label]');
        for (let i = 0; i < cands.length && i < 300; i++) {
            const el = cands[i];
            if (!COMMENT.test(el.getAttribute('aria-label') || '')) continue;
            const b = el.closest('[role="button"],button') || el;
            if (b.closest('[data-save-as-mht-car-d]')) continue;
            if (wrap(b, href)) rep.comments++;
        }
        // the pictures of the post (also those of the carousel states). Videos keep their own controls and are left alone
        const imgs = art.querySelectorAll('img');
        for (let i = 0; i < imgs.length && i < 500; i++) {
            let el = imgs[i];
            if (el.closest('[data-save-as-mht-car-d]') || el.closest('[role="button"],button')) continue;
            const s = size(el);
            if (s.w < 150 || s.h < 150) continue;
            if (el.parentElement && el.parentElement.tagName === 'PICTURE') el = el.parentElement;
            // the box of the picture: the highest ancestor that has the size of the picture, so that the transparent layers that the
            // site puts over the picture (they catch the click) are inside the link too
            const r0 = el.getBoundingClientRect();
            let box = el;
            for (let p = el.parentElement, k = 0; p && p !== art && k < 16; p = p.parentElement, k++) {
                if (p.tagName === 'A' || p.matches('[role="button"],button,details,summary')) break;
                const r = p.getBoundingClientRect();
                if (r.width > r0.width + 6 || r.height > r0.height + 6) break;
                if (Math.abs(r.width - r0.width) <= 6 && Math.abs(r.height - r0.height) <= 6 && Math.abs(r.left - r0.left) <= 6 && Math.abs(r.top - r0.top) <= 6) box = p;
            }
            if (wrap(box, href)) rep.media++;
        }
    }
    return rep;
}
// Runs inside the page: takes the wrappers away
function mhtClickLinksCleanupInPage() {
    try { document.querySelectorAll('a[data-save-as-mht-lnk]').forEach(function (a) { while (a.firstChild) a.parentNode.insertBefore(a.firstChild, a); a.remove(); }); } catch (e) { }
}
async function mhtClickLinks(tabId) {
    if (!MHT_CLICK_LINKS) return;
    try {
        const r = await chrome.scripting.executeScript({ target: { tabId: tabId }, func: mhtClickLinksInPage });
        const res = r && r[0] && r[0].result;
        if (res && (res.stories || res.media || res.comments)) console.log('SaveAsMHT: click links added:', JSON.stringify(res));
    } catch (e) {
        console.warn('SaveAsMHT: click links failed', e);
    }
}
async function mhtClickLinksCleanup(tabId) {
    if (!MHT_CLICK_LINKS) return;
    try { await chrome.scripting.executeScript({ target: { tabId: tabId }, func: mhtClickLinksCleanupInPage }); } catch (e) { }
}
// === END MhtClickLinks ===
// === MHT input lock (patch MhtInputLock) ===
// While the page is captured the extension presses arrows, moves the viewport and changes the page. A click, a key or the
// wheel of the user in this time would change the picture under the extension (a carousel at another slide, a video opened, the
// page scrolled). For the whole capture every event of the user (mouse, pointer, touch, wheel, keys, drag, selection, context
// menu) is stopped before the page sees it. The events that the extension makes itself are not "trusted" and pass.
// Nothing is added to the page (no layer, no style), so nothing gets into the saved file. The user can still drag the scroll bar
// itself or use the keys of the browser (Ctrl+W ...). The lock is removed at the end of the capture; if the extension is
// stopped in the middle, the page frees itself after MHT_INPUT_LOCK_MAX_MS. Set MHT_INPUT_LOCK to false to switch it off.
const MHT_INPUT_LOCK = true;
const MHT_INPUT_LOCK_MAX_MS = 6e5;
// Runs inside the page (top frame)
function mhtInputLockInPage(maxMs) {
    const KEY = '__saveAsMhtInputLock';
    if (window[KEY]) return 'already';
    const names = ['click', 'dblclick', 'auxclick', 'mousedown', 'mouseup', 'mousemove', 'mouseover', 'mouseout', 'mouseenter', 'mouseleave',
        'pointerdown', 'pointerup', 'pointermove', 'pointerover', 'pointerout', 'pointerenter', 'pointerleave', 'pointercancel', 'contextmenu',
        'wheel', 'keydown', 'keyup', 'keypress', 'touchstart', 'touchmove', 'touchend', 'touchcancel', 'dragstart', 'selectstart',
        'compositionstart', 'paste', 'cut'];
    const stop = function (e) {
        if (!e.isTrusted) return;
        e.preventDefault();
        e.stopImmediatePropagation();
    };
    const opt = { capture: true, passive: false };
    names.forEach(function (n) { window.addEventListener(n, stop, opt); });
    const timer = setTimeout(function () { try { window[KEY] && window[KEY](); } catch (e) { } }, maxMs);
    window[KEY] = function () {
        names.forEach(function (n) { window.removeEventListener(n, stop, opt); });
        clearTimeout(timer);
        try { delete window[KEY]; } catch (e) { window[KEY] = null; }
    };
    return 'locked';
}
function mhtInputUnlockInPage() {
    try { if (window.__saveAsMhtInputLock) window.__saveAsMhtInputLock(); } catch (e) { }
}
async function mhtInputLock(tabId) {
    if (!MHT_INPUT_LOCK) return;
    try { await chrome.scripting.executeScript({ target: { tabId: tabId }, func: mhtInputLockInPage, args: [MHT_INPUT_LOCK_MAX_MS] }); }
    catch (e) { console.warn('SaveAsMHT: input lock failed', e); }
}
async function mhtInputUnlock(tabId) {
    if (!MHT_INPUT_LOCK) return;
    try { await chrome.scripting.executeScript({ target: { tabId: tabId }, func: mhtInputUnlockInPage }); } catch (e) { }
}
// === END MhtInputLock ===
// === MHT trim tail (patch MhtTrimTail) ===
// Feeds with a virtual list (the Instagram home feed, many infinite lists) keep a big inline padding-bottom / height
// that stands for the rows that are not loaded. When the capture mounted everything that the site has in memory,
// what is left of that space is an empty strip below the last row: the saved .mht then ends with a screen full of
// nothing and a long scroll bar. This step measures the real extent of the scroll bar, finds the boxes whose inline
// padding / height is such an empty strip (no picture, no text, no control lies in it) and sets the strip to zero for
// the time of the capture. Nothing is scrolled. The old style attribute is kept in data-save-as-mht-tt and put back
// right after the capture (the cleanup runs before all other cleanups). Set MHT_TRIM_TAIL to false to switch it off.
const MHT_TRIM_TAIL = true;
const MHT_TRIM_MIN_PX = 300;
// Runs inside the page (top frame)
// (patch MhtTrimTail2) the cuts are made with a style sheet, empty skeleton blocks of an endless list are taken out
function mhtTrimTailInPage(minPx) {
    const A = 'data-save-as-mht-tt';
    const SID = '__save_as_mht_trim_style__';
    const rep = { before: 0, after: 0, cut: [], hidden: 0, skipped: '' };
    const de = document.documentElement;
    const body = document.body;
    if (!de || !body) { rep.skipped = 'no body'; return rep; }
    const se = document.scrollingElement || de;
    const sy = Math.round(window.scrollY || se.scrollTop || 0);
    const vh = window.innerHeight || de.clientHeight || 800;
    const extent = function () { return Math.ceil(Math.max(se.scrollHeight || 0, de.scrollHeight || 0, body.scrollHeight || 0)); };
    // marks of an earlier run
    try { document.querySelectorAll('[' + A + ']').forEach(function (e) { e.removeAttribute(A); }); } catch (e) { }
    try { const o = document.getElementById(SID); if (o) o.remove(); } catch (e) { }
    rep.before = extent();
    // The cuts are made with a style sheet and not with the style attribute: a site (Instagram) writes the style attribute again when it
    // draws the list again, and an attribute selector with !important stays.
    const sty = document.createElement('style');
    sty.id = SID;
    sty.setAttribute('data-save-as-mht-injected', 'tt');
    (document.head || de).appendChild(sty);
    const rules = [];
    let nMark = 0;
    const mark = function (el, decl) {
        nMark++;
        el.setAttribute(A, String(nMark));
        rules.push('[' + A + '="' + nMark + '"]{' + decl + '}');
        sty.textContent = rules.join('\n');
    };
    const need = Math.max(minPx, Math.round(vh * 0.6));
    const inlinePx = function (el, prop) {
        const m = new RegExp('(?:^|;)\\s*' + prop + '\\s*:\\s*([\\d.]+)px', 'i').exec(el.getAttribute('style') || '');
        return m ? parseFloat(m[1]) : 0;
    };
    const num = function (v) { const n = parseFloat(v); return isFinite(n) ? n : 0; };
    const tok = function (el) { return (el.tagName + ' ' + (el.getAttribute('class') || '') + ' ' + (el.id || '')).replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase(); };
    const SK = /(^|[^a-z])(ghost|skeleton|shimmer|placeholder|loading|loader|spinner|continuation|sentinel)([^a-z]|$)/;
    // an empty block that stands for what is not loaded yet (a grey card, a spinner): no text, no picture, no control in it
    const skel = function (el, cs) {
        if (!(SK.test(tok(el)) || (cs.animationName !== 'none' && /gradient/.test(cs.backgroundImage)))) return false;
        if (/\S/.test(el.textContent || '')) return false;
        return !el.querySelector('img,video,canvas,picture,iframe,input,textarea,select,button,a[href]');
    };
    // the pieces of the page that carry content (pictures, text, controls), in document coordinates; fixed boxes are not part of the flow
    let boxes = null;
    const content = function () {
        if (boxes) return boxes;
        boxes = [];
        const walk = function (el) {
            for (let c = el.firstElementChild; c; c = c.nextElementSibling) {
                if (boxes.length > 60000) return;
                const t = c.tagName;
                if (t === 'SCRIPT' || t === 'STYLE' || t === 'LINK' || t === 'META' || t === 'NOSCRIPT' || t === 'TEMPLATE' || t === 'HEAD') continue;
                if (c.hasAttribute('data-save-as-mht-injected')) continue;
                const cs = getComputedStyle(c);
                if (cs.display === 'none' || cs.position === 'fixed') continue;
                if (skel(c, cs)) continue;
                if (cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0.05) {
                    let leaf = /^(IMG|VIDEO|CANVAS|IFRAME|INPUT|TEXTAREA|SELECT|OBJECT|EMBED|PICTURE)$/.test(t) || (c.namespaceURI === 'http://www.w3.org/2000/svg' && t === 'svg') || (cs.backgroundImage && cs.backgroundImage !== 'none');
                    if (!leaf) for (let n = c.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && /\S/.test(n.nodeValue)) { leaf = true; break; }
                    if (leaf) {
                        const r = c.getBoundingClientRect();
                        if (r.width > 1 && r.height > 1) boxes.push([r.top + sy, r.bottom + sy]);
                    }
                }
                if (c.namespaceURI !== 'http://www.w3.org/2000/svg') walk(c);
            }
        };
        walk(body);
        return boxes;
    };
    const emptyBetween = function (a, b) {
        if (b - a < need) return false;
        const bx = content();
        for (let i = 0; i < bx.length; i++) if (bx[i][1] > a + 6 && bx[i][0] < b - 6) return false;
        return true;
    };
    const cut = function (el, prop, decl, to, from) {
        mark(el, decl);
        boxes = null;
        rep.cut.push({ tag: el.tagName, prop: prop, from: Math.round(from), to: Math.round(to) });
    };
    // A) boxes of a virtual list with a big inline padding / height that stands for rows that were never loaded
    if (rep.before >= vh * 2) {
        const cand = [];
        const q = document.querySelectorAll('[style*="padding-bottom"],[style*="height"]');
        for (let i = 0; i < q.length && i < 8000; i++) {
            const el = q[i];
            if (el === body || el === de || !el.getClientRects().length) continue;
            if (inlinePx(el, 'padding-bottom') >= need || inlinePx(el, 'height') >= need) cand.push(el);
        }
        cand.sort(function (x, y) { return y.getBoundingClientRect().bottom - x.getBoundingClientRect().bottom; });
        cand.forEach(function (el) {
            if (rep.cut.length >= 6) return;
            const r = el.getBoundingClientRect();
            const top = r.top + sy;
            const bottom = r.bottom + sy;
            const padB = num(getComputedStyle(el).paddingBottom);
            if (inlinePx(el, 'padding-bottom') >= need && el.childElementCount >= 2 && padB >= need && emptyBetween(bottom - padB, bottom)) { cut(el, 'padding-bottom', 'padding-bottom:0 !important', 0, padB); return; }
            const h = inlinePx(el, 'height');
            if (h >= need && el.childElementCount >= 2) {
                let abs = 0;
                let low = 0;
                for (let c = el.firstElementChild; c; c = c.nextElementSibling) {
                    if (getComputedStyle(c).position === 'absolute') abs++;
                    low = Math.max(low, c.getBoundingClientRect().bottom + sy);
                }
                if (abs === el.childElementCount && emptyBetween(low, bottom)) { const to = Math.max(0, Math.round(low - top)); cut(el, 'height', 'height:' + to + 'px !important', to, h); return; }
            }
            if (h >= need && !el.firstElementChild && !(el.textContent || '').trim() && el.parentElement && el.parentElement.childElementCount >= 3) {
                let after = false;
                for (let s = el.nextElementSibling; s && !after; s = s.nextElementSibling) { const sr = s.getBoundingClientRect(); if (sr.height > 4 && getComputedStyle(s).display !== 'none') after = true; }
                if (!after && emptyBetween(top, bottom)) cut(el, 'height', 'height:0 !important;min-height:0 !important', 0, h);
            }
        });
    }
    // B) the grey cards / spinners that stand for the next portion of an endless list: they lie below the last real content and cannot
    // be filled without loading more (the page is not scrolled), so they are taken out of the saved page
    try {
        const bx = content();
        let C = 0;
        for (let i = 0; i < bx.length; i++) if (bx[i][1] > C) C = bx[i][1];
        const E = extent();
        if (C > 100 && E - C >= 40) {
            const all = body.getElementsByTagName('*');
            const below = function (el) { const r = el.getBoundingClientRect(); return r.height > 4 && r.top + sy >= C - 8; };
            const tops = [];
            for (let i = 0; i < all.length && i < 60000; i++) {
                const el = all[i];
                if (el.hasAttribute(A) || el.hasAttribute('data-save-as-mht-injected') || el.closest('[' + A + ']')) continue;
                if (!SK.test(tok(el))) continue;
                const cs = getComputedStyle(el);
                if (cs.display === 'none' || cs.position === 'fixed') continue;
                const r = el.getBoundingClientRect();
                if (r.height < 30 || r.width < 60 || r.top + sy < C - 8) continue;
                if (!skel(el, cs)) continue;
                let p = el;
                while (p.parentElement && p.parentElement !== body && p.parentElement !== de && below(p.parentElement)) p = p.parentElement;
                if (tops.indexOf(p) < 0 && !tops.some(function (t) { return t.contains(p); })) tops.push(p);
            }
            tops.slice(0, 12).forEach(function (el) { mark(el, 'display:none !important'); rep.hidden++; });
        }
    } catch (e) { rep.skipped = 'skeleton step failed'; }
    if (!rep.cut.length && !rep.hidden) { sty.remove(); rep.skipped = rep.skipped || 'nothing to cut'; }
    rep.after = extent();
    return rep;
}
// Runs inside the page: takes the marks and the style sheet away (the style attributes of the site are not touched)
function mhtTrimTailCleanupInPage() {
    try {
        document.querySelectorAll('[data-save-as-mht-tt]').forEach(function (e) { e.removeAttribute('data-save-as-mht-tt'); });
        const o = document.getElementById('__save_as_mht_trim_style__');
        if (o) o.remove();
    } catch (e) { }
}
async function mhtTrimTail(tabId) {
    if (!MHT_TRIM_TAIL) return;
    try {
        const r = await chrome.scripting.executeScript({ target: { tabId: tabId }, func: mhtTrimTailInPage, args: [MHT_TRIM_MIN_PX] });
        const res = r && r[0] && r[0].result;
        if (res && res.cut && res.cut.length) console.log('SaveAsMHT: empty tail of the list cut:', JSON.stringify(res));
    } catch (e) {
        console.warn('SaveAsMHT: trim tail failed', e);
    }
}
async function mhtTrimTailCleanup(tabId) {
    if (!MHT_TRIM_TAIL) return;
    try {
        await chrome.scripting.executeScript({ target: { tabId: tabId }, func: mhtTrimTailCleanupInPage });
    } catch (e) { }
}
// === END MhtTrimTail ===
// === MHT overflow fix (patch MhtOverflowFix) ===
// The temporary changes that the other patches make for the capture (marquee strips filled with extra copies,
// a transform-scroll block turned into a native one, endless loops) can make the live page wider than the screen.
// A saved .mht then shows a horizontal scroll bar that the original site does not have (the original clips
// the overflow in a way that is lost, or the overflow is hidden by a lock that a patch removes for the capture).
// This step runs last, right before the capture. It measures the real horizontal scroll extent of the viewport,
// finds the elements that stick out of the screen and are not clipped by anybody, and clips them at the boundary
// of the nearest full-width, not moving container (overflow-x: clip: no scroll container is created, the strip
// stays filled and keeps moving, sticky / fixed blocks keep working). If a bar is still possible, the horizontal
// axis of the viewport itself is clipped. Only data-save-as-mht-ox / -oxroot attributes and one helper style are used,
// they are removed right after the capture. Set MHT_OVERFLOW_FIX to false to switch the patch off.
const MHT_OVERFLOW_FIX = true;
const MHT_OVERFLOW_MAX_ELEMENTS = 30000;

// Runs inside the page (every frame)
function mhtOverflowFixInPage(maxElements) {
  const A = 'data-save-as-mht-ox';
  const AR = 'data-save-as-mht-oxroot';
  const XHTML = 'http://www.w3.org/1999/xhtml';
  const rep = { frame: location.href, before: 0, cw: 0, sw: 0, culprits: 0, clipped: 0, root: '', after: 0 };
  const de = document.documentElement;
  const body = document.body;
  if (!de || !body) return rep;
  const se = document.scrollingElement || de;
  try {
    document.querySelectorAll('style[data-save-as-mht-oxstyle]').forEach(function (s) { s.remove(); });
    document.querySelectorAll('[' + A + '],[' + AR + ']').forEach(function (e) { e.removeAttribute(A); e.removeAttribute(AR); });
  } catch (e) { }

  // which overflow-x really rules the viewport (body takes over only when html is fully visible)
  const viewportX = function () {
    const d = getComputedStyle(de);
    if (d.overflowX === 'visible' && d.overflowY === 'visible') return getComputedStyle(body).overflowX;
    return d.overflowX;
  };
  // true when the viewport would show a horizontal scroll bar
  const overflowing = function () {
    const x = viewportX();
    if (x !== 'visible' && x !== 'auto') return false;
    return se.scrollWidth > se.clientWidth + 1;
  };
  if (!overflowing()) return rep;
  const cw = se.clientWidth;
  rep.before = 1;
  rep.cw = cw;
  rep.sw = se.scrollWidth;

  const st = document.createElement('style');
  st.setAttribute('data-save-as-mht-injected', '1');
  st.setAttribute('data-save-as-mht-oxstyle', '1');
  st.textContent =
    '[' + A + '][' + A + '][' + A + ']{overflow-x:clip!important}\n' +
    '[' + AR + '][' + AR + '][' + AR + ']{overflow-x:clip!important}\n';
  (document.head || de).appendChild(st);

  const info = new Map();
  const infoOf = function (el) {
    let r = info.get(el);
    if (r) return r;
    const cs = getComputedStyle(el);
    const cn = cs.contain || '';
    const wc = cs.willChange || '';
    r = {
      pos: cs.position,
      ox: cs.overflowX,
      disp: cs.display,
      cb: cs.position !== 'static' || cs.transform !== 'none' ||
        (!!cs.perspective && cs.perspective !== 'none') || (!!cs.filter && cs.filter !== 'none') ||
        /layout|paint|strict|content/.test(cn) || /transform|perspective/.test(wc),
      moving: (!!cs.animationName && cs.animationName !== 'none') || cs.transform !== 'none' ||
        (!!cs.translate && cs.translate !== 'none' && cs.translate !== '0px') ||
        (!!cs.rotate && cs.rotate !== 'none') || (!!cs.scale && cs.scale !== 'none')
    };
    info.set(el, r);
    return r;
  };

  // true when something between the element and the viewport already clips it (or it is fixed: it does not scroll the page)
  const contained = function (el) {
    let pos = infoOf(el).pos;
    if (pos === 'fixed') return true;
    for (let p = el.parentElement; p && p !== body && p !== de; p = p.parentElement) {
      const pi = infoOf(p);
      if (pos === 'fixed') return true;
      if (pos === 'absolute' && !pi.cb) continue;
      if (pi.ox !== 'visible') return true;
      pos = pi.pos;
    }
    return false;
  };

  // a container that can be clipped without changing what is seen: full width of the screen, not moving, overflow visible
  const okTarget = function (p) {
    const pi = infoOf(p);
    if (pi.disp === 'inline' || pi.disp === 'contents' || /^table(-row|-row-group|-header-group|-footer-group|-column|-column-group)?$/.test(pi.disp)) return false;
    if (pi.moving || pi.ox !== 'visible') return false;
    const r = p.getBoundingClientRect();
    return r.width >= cw * 0.98 - 1 && r.left >= -1 && r.right <= cw + 1;
  };
  const targetFor = function (el) {
    let pos = infoOf(el).pos;
    for (let p = el.parentElement; p && p !== body && p !== de; p = p.parentElement) {
      const pi = infoOf(p);
      if (pos === 'absolute' && !pi.cb) continue;
      if (okTarget(p)) return p;
      pos = pi.pos;
    }
    return null;
  };

  // 1) elements that stick out of the screen and are not clipped
  const skipTag = { SCRIPT: 1, STYLE: 1, LINK: 1, META: 1, TITLE: 1, BASE: 1, HEAD: 1, TEMPLATE: 1, NOSCRIPT: 1 };
  const culprits = [];
  const all = body.getElementsByTagName('*');
  const lim = Math.min(all.length, maxElements || 30000);
  for (let i = 0; i < lim && culprits.length < 400; i++) {
    const el = all[i];
    try {
      if (skipTag[el.tagName]) continue;
      if (el.namespaceURI !== XHTML && el.tagName !== 'svg') continue;
      if ((el.id && el.id.indexOf('__save_as_mht') === 0) || el.hasAttribute('data-save-as-mht-injected')) continue;
      const r = el.getBoundingClientRect();
      let reach = r.right;
      if (infoOf(el).ox === 'visible') {
        const cl = el.clientWidth;
        const sw = el.scrollWidth;
        // the text / content of the element itself is wider than its box (a nowrap strip)
        if (cl > 0 && sw > cl + 1) reach = Math.max(reach, r.left + sw);
      }
      if (!(reach > cw + 1)) continue;
      if (contained(el)) continue;
      culprits.push(el);
    } catch (e) { }
  }
  rep.culprits = culprits.length;

  // 2) clip them at the boundary of the nearest suitable container
  const targets = new Set();
  culprits.forEach(function (el) {
    try {
      const t = targetFor(el);
      if (t) targets.add(t);
    } catch (e) { }
  });
  targets.forEach(function (t) { t.setAttribute(A, '1'); });
  rep.clipped = targets.size;

  // 3) the bar is still possible: clip the horizontal axis of the viewport itself
  if (overflowing()) {
    const d = getComputedStyle(de);
    const viaBody = d.overflowX === 'visible' && d.overflowY === 'visible';
    (viaBody ? body : de).setAttribute(AR, '1');
    rep.root = viaBody ? 'body' : 'html';
  }
  rep.after = overflowing() ? 1 : 0;
  return rep;
}

// Runs inside the page (every frame): puts everything of this patch back
function mhtOverflowFixCleanupInPage() {
  try {
    document.querySelectorAll('style[data-save-as-mht-oxstyle]').forEach(function (s) { s.remove(); });
    document.querySelectorAll('[data-save-as-mht-ox],[data-save-as-mht-oxroot]').forEach(function (e) {
      e.removeAttribute('data-save-as-mht-ox');
      e.removeAttribute('data-save-as-mht-oxroot');
    });
  } catch (e) { }
}

async function mhtOverflowFix(tabId) {
  if (!MHT_OVERFLOW_FIX) return;
  try {
    const res = await chrome.scripting.executeScript({
      target: { tabId: tabId, allFrames: true },
      func: mhtOverflowFixInPage,
      args: [MHT_OVERFLOW_MAX_ELEMENTS],
    });
    const out = [];
    (res || []).forEach(function (r) {
      const x = r && r.result;
      if (x && x.before) out.push(JSON.stringify(x));
    });
    if (out.length) console.log('SaveAsMHT: horizontal scroll bar prevented:', out.join(' '));
  } catch (e) {
    console.warn('SaveAsMHT: overflow fix failed', e);
  }
}

async function mhtOverflowFixCleanup(tabId) {
  if (!MHT_OVERFLOW_FIX) return;
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tabId, allFrames: true },
      func: mhtOverflowFixCleanupInPage,
    });
  } catch (e) { }
}
// === END MhtOverflowFix ===
function sanitizeFilename(filename) {
    return filename.replace(/[<>:"/\\|?*\x00-\x1F~]/g, '_');
}
async function captureTabToDataUrl(tabId, pageUrl) {
    const tabText = await new Promise(function (resolve, reject) {
        chrome.pageCapture.saveAsMHTML({ tabId }, function (mhtmlData) {
            return mhtmlData
                ? resolve(mhtmlData.text())
                : reject(new Error(chrome.runtime.lastError.message));
        });
    });
    mhtTick('saveAsMHTML'); const withFonts = await appendFontParts(mhtFixCidFontUrls(mhtFixSavedLinks(mhtLinkFrameParts(mhtDenestParts(tabText))), pageUrl), pageUrl, tabId);
    mhtTick('fonts'); const withImages = await mhtAppendMissingImages(withFonts, pageUrl, tabId);
    mhtTick('images'); const withVideos = await mhtStillVideosPatch(await mhtEmbedDecorVideos(withImages, pageUrl)); const withCookies = await appendCookiesPart(withVideos, pageUrl);
    return `data:multipart/related;base64,${mhtSafeBtoa(withCookies)}`;
}
chrome.tabs.onUpdated.addListener(function (tabId, changeInfo, tab) {
    if (changeInfo.status != 'loading') {
        return;
    }
    setPopup(tabId, tab.url);
});
chrome.tabs.query({}).then(function (tabs) {
    tabs.forEach(function (tab) {
        setPopup(tab.id, tab.url);
    });
});
async function setPopup(tabId, url) {
    if (!/^file:\/\/\/.*\.mht(ml)?$/i.test(url)) {
        return;
    }
    const { text, popup } = (await chrome.permissions.contains({ origins: ['file:///*'] }))
        ? { text: '🛈', popup: 'mht-info.html' }
        : { text: '⚠', popup: 'file-permission.html' };
    chrome.action.setBadgeText({ tabId, text });
    chrome.action.setPopup({ tabId, popup });
}

// === MHT session cookies (patch MhtSessionCookies) ===
const MHT_COOKIES_LOCATION = 'urn:saveasmht:cookies';
function mhtUtf8ToB64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
}
function mhtB64ToUtf8(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
}
async function appendCookiesPart(mhtmlText, pageUrl) {
    try {
        if (!/^https?:/i.test(pageUrl || '')) return mhtmlText;
        if (!(await mhtSettings()).saveCookies) return mhtInsertDiag(mhtmlText); // option "Save cookies" is off: no cookies part, nothing kept in storage
        const cookies = await chrome.cookies.getAll({ url: pageUrl });
        const payload = JSON.stringify({ url: pageUrl, savedAt: new Date().toISOString(), cookies: cookies });
        try { await chrome.storage.local.set({ ['mhtCookies:' + pageUrl]: payload }); } catch (e) { }
        const bm = mhtmlText.slice(0, 4096).match(/boundary="([^"]+)"/);
        if (!bm) return mhtmlText;
        const pos = mhtmlText.lastIndexOf('--' + bm[1] + '--');
        if (pos < 0) return mhtmlText;
        const b64 = mhtUtf8ToB64(payload).replace(/(.{76})/g, '$1\r\n');
        const part = '--' + bm[1] + '\r\n' +
            'Content-Type: application/json\r\n' +
            'Content-Transfer-Encoding: base64\r\n' +
            'Content-Location: ' + MHT_COOKIES_LOCATION + '\r\n\r\n' +
            b64 + '\r\n';
        return mhtmlText.slice(0, pos) + part + mhtDiagPart(bm[1]) + mhtmlText.slice(pos);
    } catch (e) {
        console.warn('SaveAsMHT: cookie capture failed', e);
        return mhtmlText;
    }
}
function extractSavedCookies(mhtText) {
    const m = mhtText.match(/Content-Location: urn:saveasmht:cookies\r?\n\r?\n([A-Za-z0-9+/=\r\n]+)/);
    if (!m) return null;
    try { return JSON.parse(mhtB64ToUtf8(m[1].replace(/\s+/g, ''))); } catch (e) { return null; }
}
async function restoreSavedCookies(list) {
    let ok = 0, fail = 0;
    const now = Date.now() / 1000;
    for (const c of list || []) {
        try {
            if (c.expirationDate && c.expirationDate < now) continue;
            const host = (c.domain || '').replace(/^\./, '');
            if (!host || !c.name) { fail++; continue; }
            const details = {
                url: (c.secure ? 'https://' : 'http://') + host + (c.path || '/'),
                name: c.name,
                value: c.value || '',
                path: c.path || '/',
                secure: !!c.secure,
                httpOnly: !!c.httpOnly,
            };
            if (!c.hostOnly && c.domain) details.domain = c.domain;
            if (c.sameSite) details.sameSite = c.sameSite;
            if (c.expirationDate) details.expirationDate = c.expirationDate;
            if (c.partitionKey) details.partitionKey = c.partitionKey;
            const r = await chrome.cookies.set(details);
            if (r) ok++; else fail++;
        } catch (e) { fail++; }
    }
    console.log('SaveAsMHT: session cookies restored:', ok, 'failed:', fail);
    return ok;
}
function mhtSameOrigin(a, b) {
    try { return new URL(a).origin === new URL(b).origin; } catch (e) { return false; }
}
function waitTabHttpUrl(tabId) {
    return new Promise(function (resolve) {
        const timer = setTimeout(function () { cleanup(); resolve(''); }, 15000);
        function onUpd(id, info, t) {
            const u = (t && t.url) || info.url || '';
            if (id === tabId && /^https?:/i.test(u)) { cleanup(); resolve(u); }
        }
        function cleanup() { clearTimeout(timer); chrome.tabs.onUpdated.removeListener(onUpd); }
        chrome.tabs.onUpdated.addListener(onUpd);
    });
}
const mhtRestoreBusy = new Set();
async function handleMhtLinkTab(tab) {
    if (!tab || tab.id == null || mhtRestoreBusy.has(tab.id)) return;
    let url = tab.pendingUrl || tab.url || '';
    let opener = null;
    try {
        if (tab.openerTabId != null) opener = await chrome.tabs.get(tab.openerTabId).catch(function () { return null; });
        if (!opener && tab.windowId != null) {
            const act = await chrome.tabs.query({ windowId: tab.windowId, active: true });
            if (act && act[0] && act[0].id !== tab.id) opener = act[0];
        }
        if (!opener || !/^file:\/\/\/.*\.mht(ml)?$/i.test(opener.url || '')) return;
        mhtRestoreBusy.add(tab.id);
        if (!/^https?:/i.test(url)) url = await waitTabHttpUrl(tab.id);
        if (!/^https?:/i.test(url)) return;
        let saved = null;
        try {
            const res = await fetch(opener.url);
            saved = extractSavedCookies(await res.text());
        } catch (e) { }
        if (saved && saved.url && !mhtSameOrigin(url, saved.url)) saved = null;
        if (!saved) {
            try {
                const key = 'mhtCookies:' + url;
                const obj = await chrome.storage.local.get(key);
                if (obj && obj[key]) saved = JSON.parse(obj[key]);
            } catch (e) { }
        }
        if (saved && saved.cookies && saved.cookies.length) {
            const ok = await restoreSavedCookies(saved.cookies);
            if (ok > 0) chrome.tabs.reload(tab.id);
        }
    } catch (e) {
        console.warn('SaveAsMHT: session restore failed', e);
    } finally {
        if (mhtRestoreBusy.has(tab.id)) setTimeout(function () { mhtRestoreBusy.delete(tab.id); }, 5000);
    }
}
chrome.tabs.onCreated.addListener(handleMhtLinkTab);

// === MHT embed images (patch MhtEmbedImages) ===
// Chrome does not always put every image that the page shows into the .mht. After the capture the
// worker asks the page for every image it displays (img, video poster, svg image, CSS backgrounds
// of rendered elements) and adds the ones that are missing in the .mht as extra MIME parts.
const MHT_EMBED_IMAGES = true;
const MHT_IMG_MAX_ONE = 25 * 1024 * 1024;
const MHT_IMG_MAX_TOTAL = 120 * 1024 * 1024;
const MHT_IMG_MAX_COUNT = 1000;
// Runs inside the page
function mhtCollectImageUrlsInPage(limit) {
    const out = [];
    const seen = {};
    const t0 = Date.now();
    const add = function (u) {
        if (!u || out.length >= limit || !/^https?:/i.test(u)) return;
        const k = u.split('#')[0];
        if (seen[k]) return;
        seen[k] = 1;
        out.push(k);
    };
    // image that the browser has not picked a source for yet (never loaded): take every candidate
    const addSet = function (set) {
        if (!set) return;
        set.split(',').forEach(function (c) {
            const u = c.trim().split(/\s+/)[0];
            if (!u) return;
            try { add(new URL(u, document.baseURI).href); } catch (e) { }
        });
    };
    const urlsIn = function (v) {
        const r = [];
        if (!v || v === 'none') return r;
        const re = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"'\s]+))\s*\)/gi;
        let m;
        while ((m = re.exec(v)) !== null) r.push(m[1] || m[2] || m[3] || '');
        return r;
    };
    const skip = { SCRIPT: 1, STYLE: 1, LINK: 1, META: 1, TITLE: 1, BASE: 1, HEAD: 1, TEMPLATE: 1, NOSCRIPT: 1 };
    const props = ['backgroundImage', 'borderImageSource', 'listStyleImage', 'webkitMaskImage', 'maskImage'];
    const readStyle = function (cs) {
        for (let k = 0; k < props.length; k++) {
            urlsIn(cs[props[k]]).forEach(add);
        }
    };
    const all = [];
    const mhtGatherEls = function (root) {
        root.querySelectorAll('*').forEach(function (node) {
            all.push(node);
            let sr = null;
            try {
                sr = (chrome.dom && chrome.dom.openOrClosedShadowRoot) ? chrome.dom.openOrClosedShadowRoot(node) : node.shadowRoot;
            } catch (ex) { sr = node.shadowRoot; }
            if (sr) mhtGatherEls(sr);
        });
    };
    mhtGatherEls(document);
    for (let i = 0; i < all.length && Date.now() - t0 < 15000; i++) {
        const el = all[i];
        if (el.namespaceURI === 'http://www.w3.org/2000/svg' && el.tagName !== 'svg' && el.tagName !== 'image') continue; if (skip[el.tagName] || (el.getClientRects().length === 0 && !el.closest('[data-save-as-mht-injected]'))) continue;
        if (el.tagName === 'IMG') {
            const b = el.getBoundingClientRect();
            if (b.width * b.height >= 16 || el.closest('[data-save-as-mht-injected]')) {
                if (el.currentSrc) {
                    add(el.currentSrc); add(el.src); /* Chrome drops srcset in .mht, the saved <img> keeps src */
                } else {
                    add(el.src); if (!el.src) addSet(el.srcset);
                    const pic = el.parentElement;
                    if (pic && pic.tagName === 'PICTURE') {
                        pic.querySelectorAll('source').forEach(function (s) { addSet(s.srcset); });
                    }
                }
            }
        } else if (el.tagName === 'VIDEO') {
            add(el.poster);
        } else if (el.tagName === 'INPUT' && el.type === 'image') {
            add(el.src);
        } else if (el.tagName.toLowerCase() === 'image' && el.href && el.href.baseVal) {
            try { add(new URL(el.href.baseVal, document.baseURI).href); } catch (e) { }
        }
        readStyle(getComputedStyle(el));
        const pb = getComputedStyle(el, '::before');
        if (pb.content !== 'none' && pb.content !== 'normal') readStyle(pb);
        const pa = getComputedStyle(el, '::after');
        if (pa.content !== 'none' && pa.content !== 'normal') readStyle(pa);
    }
    return out;
}
function mhtImageMime(b64, headerType) {
    const ht = (headerType || '').split(';')[0].trim().toLowerCase();
    if (/^image\//.test(ht)) return ht;
    let s = '';
    try { s = atob(b64.slice(0, 400)); } catch (e) { return null; }
    if (s.slice(0, 3) === '\xFF\xD8\xFF') return 'image/jpeg';
    if (s.slice(1, 4) === 'PNG') return 'image/png';
    if (s.slice(0, 4) === 'GIF8') return 'image/gif';
    if (s.slice(0, 4) === 'RIFF' && s.slice(8, 12) === 'WEBP') return 'image/webp';
    if (s.slice(4, 8) === 'ftyp') return 'image/avif';
    if (s.slice(0, 2) === 'BM') return 'image/bmp';
    if (s.indexOf('<svg') >= 0) return 'image/svg+xml';
    return null;
}
async function mhtFetchImage(url) {
    const ctl = new AbortController(); const timer = setTimeout(function () { ctl.abort(); }, 15000); try { const r = await fetch(url, { credentials: 'omit', cache: 'force-cache', signal: ctl.signal }); if (!r.ok) return null; const buf = await r.arrayBuffer(); if (!buf.byteLength || buf.byteLength > MHT_IMG_MAX_ONE) return null;
        const b64 = mhtBufToB64(buf);
        const mime = mhtImageMime(b64, r.headers.get('content-type'));
        return mime ? { b64: b64, mime: mime } : null;
    } catch (e) {
        return null;
    } finally {
        clearTimeout(timer);
    }
}
async function mhtAppendMissingImages(mhtmlText, pageUrl, tabId) {
    if (!MHT_EMBED_IMAGES) return mhtmlText;
    try {
        const info = mhtListParts(mhtmlText);
        if (!info) return mhtmlText;
        const have = new Set();
        info.parts.forEach(function (p) { if (p.loc) have.add(mhtNormUrl(p.loc).split('#')[0]); });
        const inj = await chrome.scripting.executeScript({
            target: { tabId: tabId },
            func: mhtCollectImageUrlsInPage,
            args: [MHT_IMG_MAX_COUNT],
        });
        const urls = (inj && inj[0] && inj[0].result) || [];
        const todo = [];
        urls.forEach(function (u) {
            const n = mhtNormUrl(u).split('#')[0];
            if (!have.has(n) && todo.indexOf(n) < 0) todo.push(n);
        });
        if (!todo.length) return mhtmlText;
        const got = new Map();
        const imgDeadline = Date.now() + MHT_IMG_BUDGET_MS; const res = await mhtMapLimit(todo, MHT_IMG_CONCURRENCY, function (u) { if (Date.now() > imgDeadline) return Promise.resolve(undefined); const startedAt = Date.now(); return mhtFetchImage(u).then(function (r) { return (r === null && Date.now() - startedAt >= 14000) ? undefined : r; }); }); todo.forEach(function (u, i) { if (res[i]) got.set(u, res[i]); }); const missing = todo.filter(function (u, i) { return res[i] === null; });
        if (missing.length) {
            try {
                const inj2 = await chrome.scripting.executeScript({
                    target: { tabId: tabId },
                    func: mhtFetchManyInPage, args: [missing, MHT_IMG_MAX_ONE, 8, 15000, 40000],
                });
                const list = (inj2 && inj2[0] && inj2[0].result) || [];
                list.forEach(function (it) {
                    const mime = it && it.b64 ? mhtImageMime(it.b64, '') : null;
                    if (mime) got.set(it.url, { b64: it.b64, mime: mime });
                });
            } catch (e) {
                console.warn('SaveAsMHT: in-page image fetch failed', e);
            }
        }
        const pos = mhtmlText.lastIndexOf('--' + info.boundary + '--');
        if (pos < 0) return mhtmlText;
        let total = 0;
        let added = 0;
        let out = '';
        got.forEach(function (img, url) {
            if (total + img.b64.length > MHT_IMG_MAX_TOTAL) return;
            total += img.b64.length;
            added++;
            out += '--' + info.boundary + '\r\n' +
                'Content-Type: ' + img.mime + '\r\n' +
                'Content-Transfer-Encoding: base64\r\n' +
                'Content-Location: ' + url + '\r\n\r\n' +
                (img.b64.match(/.{1,76}/g) || []).join('\r\n') + '\r\n';
        });
        console.log('SaveAsMHT: images missing in the capture:', todo.length, ', embedded:', added);
        return mhtmlText.slice(0, pos) + out + mhtmlText.slice(pos);
    } catch (e) {
        console.warn('SaveAsMHT: image embedding failed', e);
        return mhtmlText;
    }
}

// === MHT page state (patch MhtPageState) ===
// 1) (image loading by scrolling was removed, images are embedded by patch MhtEmbedImages)
// 2) Chrome shows every form control (button, input, ...) of a saved .mht as :disabled, so controls
//    without an author color get the grey disabled text color. The live text color of every enabled
//    control is written into a temporary low-priority <style> that is captured with the page.
// Set the constants to false to switch a feature off.


const MHT_KEEP_CONTROL_COLORS = true;

// Runs inside the page
function mhtKeepControlColorsInPage() {
    const A = 'data-save-as-mht-ctl';
    let css = '';
    let n = 0;
    document.querySelectorAll('button, input, select, textarea').forEach(function (el) {
        if (el.matches(':disabled')) return;
        el.setAttribute(A, String(n));
        css += ':where([' + A + '="' + n + '"]){color:' + getComputedStyle(el).color + '}\n';
        n++;
    });
    if (n) {
        const st = document.createElement('style');
        st.id = '__save_as_mht_controls_style__';
        st.textContent = css;
        (document.head || document.documentElement).appendChild(st);
    }
    return n;
}

async function mhtKeepControlColors(tabId) {
    if (!MHT_KEEP_CONTROL_COLORS) return;
    try {
        await chrome.scripting.executeScript({ target: { tabId: tabId }, func: mhtKeepControlColorsInPage });
    } catch (e) {
        console.warn('SaveAsMHT: keeping control colors failed', e);
    }
}

// === MHT shadow styles (patch MhtShadowStyles) ===
// Chrome's pageCapture does not save the styles of a shadow tree: <style> elements inside a shadow
// root, rules added through the CSSOM and adoptedStyleSheets are dropped, only the markup is kept.
// Pages that build a part of the UI in shadow DOM (cookie banners, Dynamic Yield banners, web
// components) look unstyled in the saved .mht and the broken blocks push the rest of the page around.
// Before the capture the worker copies the CSS of every shadow root (open or closed, every frame) and
// of document.adoptedStyleSheets into temporary <link rel="stylesheet" href="data:..."> elements,
// which pageCapture keeps. They are removed from the page right after the capture.
// Set MHT_SHADOW_STYLES to false to switch the feature off.
const MHT_SHADOW_STYLES = true;
// Runs inside the page (in every frame)
function mhtShadowStylesInPage() {
    const MARK = 'data-save-as-mht-sr';
    const CTL = 'data-save-as-mht-sr-ctl';
    const rep = { frame: location.href, roots: 0, styles: 0, adopted: 0, controls: 0, links: 0, unreadable: 0 };
    const shadowOf = function (el) {
        try {
            if (chrome.dom && chrome.dom.openOrClosedShadowRoot) return chrome.dom.openOrClosedShadowRoot(el) || null;
        } catch (e) { }
        return el.shadowRoot || null;
    };
    const roots = [];
    const walk = function (root) {
        roots.push(root);
        const all = root.querySelectorAll('*');
        for (let i = 0; i < all.length; i++) {
            const sr = shadowOf(all[i]);
            if (sr) walk(sr);
        }
    };
    walk(document);
    // leftovers of an earlier capture that did not finish
    roots.forEach(function (root) {
        root.querySelectorAll('[' + MARK + ']').forEach(function (el) { el.remove(); });
        root.querySelectorAll('[' + CTL + ']').forEach(function (el) { el.removeAttribute(CTL); });
    });
    const base = document.baseURI;
    // relative url() would resolve against the data: URL of the <link>, make them absolute
    const absUrls = function (css, from) {
        return css.replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"'\s]+))\s*\)/gi, function (m, a, b, c) {
            const raw = (a || b || c || '').trim();
            if (!raw || /^(data|https?|file|blob|about|chrome-extension):/i.test(raw) || raw.charAt(0) === '#') return m;
            try { return 'url("' + new URL(raw, from).href + '")'; } catch (e) { return m; }
        });
    };
    // text of one stylesheet, null when its rules can not be read (cross-origin <link> without CORS)
    const sheetCss = function (sheet, from, depth) {
        let rules = null;
        try { rules = sheet.cssRules; } catch (e) { return null; }
        if (!rules) return null;
        let css = '';
        for (let i = 0; i < rules.length; i++) {
            const r = rules[i];
            if (r.type === 3 && r.styleSheet && depth < 5) {
                const sub = sheetCss(r.styleSheet, r.styleSheet.href || from, depth + 1);
                if (sub === null) { css += r.cssText + '\n'; continue; }
                const mm = r.media && r.media.mediaText;
                css += (mm && mm !== 'all') ? '@media ' + mm + '{\n' + sub + '}\n' : sub;
            } else {
                css += r.cssText + '\n';
            }
        }
        return absUrls(css, from);
    };
    const withMedia = function (sheet, css) {
        let m = '';
        try { m = sheet.media ? sheet.media.mediaText : ''; } catch (e) { }
        return (m && m !== 'all') ? '@media ' + m + '{\n' + css + '}\n' : css;
    };
    const makeLink = function (css) {
        const bytes = new TextEncoder().encode(css);
        let bin = '';
        for (let i = 0; i < bytes.length; i += 0x8000) {
            bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
        }
        const l = document.createElement('link');
        l.setAttribute('rel', 'stylesheet');
        l.setAttribute('href', 'data:text/css;charset=utf-8;base64,' + btoa(bin));
        l.setAttribute(MARK, '1');
        return l;
    };
    let n = 0;
    roots.forEach(function (root) {
        const isDoc = root === document;
        if (!isDoc) rep.roots++;
        // 1) <style> / <link rel=stylesheet> of a shadow tree: a <link> with the same CSS right after each
        //    of them (pageCapture drops the <style> and keeps the <link> in its place, so :nth-child etc. still match)
        if (!isDoc) {
            const els = root.querySelectorAll('style, link');
            for (let i = 0; i < els.length; i++) {
                const el = els[i];
                if (el.tagName === 'LINK' && (el.getAttribute('rel') || '').toLowerCase().split(/\s+/).indexOf('stylesheet') < 0) continue;
                const sheet = el.sheet;
                if (!sheet || sheet.disabled) continue;
                const css = sheetCss(sheet, sheet.href || base, 0);
                if (css === null) { rep.unreadable++; continue; }
                el.parentNode.insertBefore(makeLink(withMedia(sheet, css)), el.nextSibling);
                rep.styles++;
            }
        }
        // 2) adoptedStyleSheets: one <link> at the end of the root (they come after all other sheets)
        let css = '';
        let ad = [];
        try { ad = Array.prototype.slice.call(root.adoptedStyleSheets || []); } catch (e) { }
        ad.forEach(function (sheet) {
            if (!sheet || sheet.disabled) return;
            const t = sheetCss(sheet, base, 0);
            if (t === null) { rep.unreadable++; return; }
            css += withMedia(sheet, t);
            rep.adopted++;
        });
        // 3) text color of the controls inside a shadow tree (shadow twin of patch MhtPageState)
        if (!isDoc) {
            root.querySelectorAll('button, input, select, textarea').forEach(function (el) {
                if (el.matches(':disabled')) return;
                el.setAttribute(CTL, String(n));
                css += ':where([' + CTL + '="' + n + '"]){color:' + getComputedStyle(el).color + '}\n';
                n++;
                rep.controls++;
            });
        }
        if (css) {
            const link = makeLink(css);
            if (isDoc) (document.head || document.documentElement).appendChild(link); else root.appendChild(link);
            rep.links++;
        }
    });
    return rep;
}
// Runs inside the page (in every frame): removes everything that mhtShadowStylesInPage added
function mhtShadowStylesCleanupInPage() {
    const MARK = 'data-save-as-mht-sr';
    const CTL = 'data-save-as-mht-sr-ctl';
    const shadowOf = function (el) {
        try {
            if (chrome.dom && chrome.dom.openOrClosedShadowRoot) return chrome.dom.openOrClosedShadowRoot(el) || null;
        } catch (e) { }
        return el.shadowRoot || null;
    };
    const walk = function (root) {
        root.querySelectorAll('[' + MARK + ']').forEach(function (el) { el.remove(); });
        root.querySelectorAll('[' + CTL + ']').forEach(function (el) { el.removeAttribute(CTL); });
        const all = root.querySelectorAll('*');
        for (let i = 0; i < all.length; i++) {
            const sr = shadowOf(all[i]);
            if (sr) walk(sr);
        }
    };
    walk(document);
}
async function mhtShadowStyles(tabId) {
    if (!MHT_SHADOW_STYLES) return;
    try {
        const res = await chrome.scripting.executeScript({ target: { tabId: tabId, allFrames: true }, func: mhtShadowStylesInPage });
        console.log('SaveAsMHT: shadow styles:', JSON.stringify((res || []).map(function (r) { return r.result; }).filter(Boolean)));
    } catch (e) {
        console.warn('SaveAsMHT: copying shadow styles failed', e);
    }
}
async function mhtShadowStylesCleanup(tabId) {
    if (!MHT_SHADOW_STYLES) return;
    try {
        await chrome.scripting.executeScript({ target: { tabId: tabId, allFrames: true }, func: mhtShadowStylesCleanupInPage });
    } catch (e) { }
}

// === MHT lazy thumbnails (patch MhtLazyThumbs) ===
// YouTube creates the <img> of a video thumbnail without src and fills it (and adds the class
// ytCoreImageLoaded, CSS: .ytCoreImageHost{visibility:hidden}) only when the card gets close to the
// viewport. The cards that are already rendered below the part the user has looked at stay empty and
// the saved .mht shows empty frames there. Nothing is scrolled: before the capture the worker gives
// every empty thumbnail of a rendered card the URL i.ytimg.com/vi/<video id>/..., waits until it is
// loaded and marks it as loaded the way YouTube does; the images are embedded by patch MhtEmbedImages.
// The end of the rendered cards is the scroll limit (YouTube renders cards only while the user scrolls).
// Everything is removed from the page right after the capture. Only youtube.com pages are touched.
// MHT_LAZY_THUMBS_AHEAD: 0 = every rendered card, N = only cards up to N screens below the visible part.
const MHT_LAZY_THUMBS = true;
const MHT_LAZY_THUMBS_AHEAD = 0;
// Runs inside the page
async function mhtLazyThumbsInPage(ahead) {
    const MARK = 'data-save-as-mht-lazy';
    const CLS_MARK = 'data-save-as-mht-lazy-cls';
    const LOADED = 'ytCoreImageLoaded';
    const rep = { lazy: 0, filled: 0, failed: 0, noId: 0, farAway: 0, avatars: 0 };
    if (!/(^|\.)youtube\.com$/i.test(location.hostname)) return rep;
    const t0 = Date.now();
    const todo = [];
    const imgs = document.querySelectorAll('img.ytCoreImageHost');
    for (let i = 0; i < imgs.length; i++) {
        const img = imgs[i];
        if (img.getAttribute('src') || img.getAttribute('srcset')) continue;
        if (img.getClientRects().length === 0) continue;
        if ((img.getAttribute('class') || '').indexOf('AvatarShape') >= 0) { rep.avatars++; continue; }
        const a = img.closest('a[href]');
        const href = a ? a.href : '';
        let id = '';
        let isShort = false;
        let m = /[?&]v=([\w-]{11})(?![\w-])/.exec(href);
        if (m) {
            id = m[1];
        } else {
            m = /\/(shorts|live)\/([\w-]{11})(?![\w-])/.exec(href);
            if (m) {
                id = m[2];
                isShort = m[1] === 'shorts';
            } else {
                const c = img.closest('[class*="content-id-"]');
                m = c ? /content-id-([\w-]{11})(?![\w-])/.exec(c.getAttribute('class') || '') : null;
                if (m) id = m[1];
            }
        }
        if (!id) { rep.noId++; continue; }
        if (ahead > 0 && img.getBoundingClientRect().top > window.innerHeight * (1 + ahead)) { rep.farAway++; continue; }
        todo.push({ img: img, id: id, isShort: isShort });
    }
    rep.lazy = todo.length;
    const tryLoad = function (img, url) {
        return new Promise(function (resolve) {
            let done = false;
            let timer = 0;
            const fin = function (ok) {
                if (done) return;
                done = true;
                clearTimeout(timer);
                img.removeEventListener('load', onLoad);
                img.removeEventListener('error', onError);
                resolve(ok);
            };
            // i.ytimg.com answers a missing size with a 120x90 placeholder
            const onLoad = function () { fin(img.naturalWidth > 120); };
            const onError = function () { fin(false); };
            timer = setTimeout(function () { fin(false); }, 8000);
            img.addEventListener('load', onLoad);
            img.addEventListener('error', onError);
            img.setAttribute('src', url);
        });
    };
    const fill = async function (it) {
        const img = it.img;
        const names = it.isShort ? ['oardefault.jpg', 'hq720.jpg', 'hqdefault.jpg', 'mqdefault.jpg'] : ['hq720.jpg', 'hqdefault.jpg', 'mqdefault.jpg'];
        for (let k = 0; k < names.length && Date.now() - t0 < 20000; k++) {
            const url = 'https://i.ytimg.com/vi/' + it.id + '/' + names[k];
            img.setAttribute(MARK, url);
            if (await tryLoad(img, url)) {
                if (!img.classList.contains(LOADED)) {
                    img.classList.add(LOADED);
                    img.setAttribute(CLS_MARK, '1');
                }
                rep.filled++;
                return;
            }
        }
        if (img.getAttribute('src') === img.getAttribute(MARK)) img.removeAttribute('src');
        img.removeAttribute(MARK);
        rep.failed++;
    };
    let next = 0;
    const run = async function () {
        while (next < todo.length) {
            const it = todo[next++];
            try { await fill(it); } catch (e) { rep.failed++; }
        }
    };
    const workers = [];
    for (let k = 0; k < Math.min(6, todo.length); k++) workers.push(run());
    await Promise.all(workers);
    return rep;
}
// Runs inside the page: puts the thumbnails back to the state they had before the capture
function mhtLazyThumbsCleanupInPage() {
    const MARK = 'data-save-as-mht-lazy';
    const CLS_MARK = 'data-save-as-mht-lazy-cls';
    document.querySelectorAll('[' + MARK + ']').forEach(function (img) {
        // only when the site has not put its own image there in the meantime
        if (img.getAttribute('src') === img.getAttribute(MARK)) {
            img.removeAttribute('src');
            if (img.getAttribute(CLS_MARK) === '1') img.classList.remove('ytCoreImageLoaded');
        }
        img.removeAttribute(MARK);
        img.removeAttribute(CLS_MARK);
    });
}
async function mhtLazyThumbs(tabId) {
    if (!MHT_LAZY_THUMBS) return;
    try {
        const res = await chrome.scripting.executeScript({ target: { tabId: tabId }, func: mhtLazyThumbsInPage, args: [MHT_LAZY_THUMBS_AHEAD] });
        const r = res && res[0] && res[0].result;
        if (r && (r.lazy || r.avatars)) console.log('SaveAsMHT: lazy thumbnails:', JSON.stringify(r));
    } catch (e) {
        console.warn('SaveAsMHT: loading lazy thumbnails failed', e);
    }
}
async function mhtLazyThumbsCleanup(tabId) {
    if (!MHT_LAZY_THUMBS) return;
    try {
        await chrome.scripting.executeScript({ target: { tabId: tabId }, func: mhtLazyThumbsCleanupInPage });
    } catch (e) { }
}

// === MHT virtual rows (patch MhtVirtualRows) ===
// Some sites (for example grok.com) keep in the DOM only the rows near the viewport (virtual list),
// the other rows live only in the page's memory, so pageCapture can not see them and the saved
// .mht has an empty space instead of the rest of the chat. No scrolling is done: the worker makes
// the scroll viewport as tall as the whole list, so the site itself mounts every row, copies the
// rows, restores the viewport and puts the copies back into the DOM only for the time of the capture.
// Set MHT_VIRTUAL_ROWS to false to switch the feature off. MHT_VIRTUAL_SCROLL_FALLBACK (off by default)
// allows a quick scroll through the list when the viewport trick did not mount every row.
const MHT_VIRTUAL_ROWS = true;
const MHT_VIRTUAL_SCROLL_FALLBACK = false;
// Runs inside the page
async function mhtExpandVirtualRowsInPage(allowScroll) {
    const ROW = '[data-plane-row]';
    const KEY = 'data-plane-row';
    const INJ = 'data-save-as-mht-injected';
    const SAVED = 'data-save-as-mht-vl-style';
    const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
    const yOf = function (el) {
        const m = /translate(?:Y|3d)?\(\s*(?:[^,)]*,\s*)?(-?[\d.]+)px/i.exec(el.getAttribute('style') || '');
        if (m) return parseFloat(m[1]);
        const t = /(?:^|;)\s*top\s*:\s*(-?[\d.]+)px/i.exec(el.getAttribute('style') || '');
        return t ? parseFloat(t[1]) : 0;
    };
    const rowsOf = function (box) {
        return Array.prototype.filter.call(box.children, function (el) {
            return el.hasAttribute(KEY) && !el.hasAttribute(INJ);
        });
    };
    const findScroller = function (box) {
        for (let p = box.parentElement; p && p !== document.documentElement && p !== document.body; p = p.parentElement) {
            const oy = getComputedStyle(p).overflowY;
            if ((oy === 'auto' || oy === 'scroll' || oy === 'overlay') && p.scrollHeight > p.clientHeight + 1) return p;
        }
        return null;
    };
    const restoreStyle = function (el) {
        const v = el.getAttribute(SAVED);
        if (v === null) return;
        if (v.charAt(0) === 'S') el.setAttribute('style', v.slice(1)); else el.removeAttribute('style');
        el.removeAttribute(SAVED);
    };
    const boxes = [];
    document.querySelectorAll(ROW).forEach(function (el) {
        if (el.parentElement && boxes.indexOf(el.parentElement) < 0) boxes.push(el.parentElement);
    });
    const report = [];
    for (let b = 0; b < boxes.length; b++) {
        const box = boxes[b];
        const info = { mountedBefore: rowsOf(box).length, mountedExpanded: 0, copied: 0, injected: 0, covered: false, scroller: false };
        report.push(info);
        const scroller = findScroller(box);
        if (!scroller) continue;
        info.scroller = true;
        const total = function () { return parseFloat(box.style.height) || box.offsetHeight || 0; };
        const covered = function () {
            let bottom = 0;
            rowsOf(box).forEach(function (el) { bottom = Math.max(bottom, yOf(el) + el.offsetHeight); });
            return bottom >= total() - 500;
        };
        const store = {};
        const snap = function (overwrite) {
            rowsOf(box).forEach(function (el) {
                const k = el.getAttribute(KEY);
                if (overwrite || !(k in store)) store[k] = el.cloneNode(true);
            });
        };
        const top0 = scroller.scrollTop;
        try {
            // 1) make the viewport as tall as the list: the site mounts every row by itself
            const prev = scroller.getAttribute('style');
            scroller.setAttribute(SAVED, prev === null ? 'N' : 'S' + prev);
            const need = Math.max(scroller.scrollHeight, box.scrollHeight, total()) + 400;
            scroller.style.setProperty('height', need + 'px', 'important');
            scroller.style.setProperty('max-height', 'none', 'important');
            scroller.style.setProperty('min-height', '0', 'important');
            scroller.style.setProperty('flex', 'none', 'important');
            let last = -1, same = 0;
            for (let t = 0; t < 50 && !(same >= 4 && covered()); t++) {
                await sleep(100);
                const n = rowsOf(box).length;
                snap(false);
                if (n === last) same++; else { same = 0; last = n; }
            }
            snap(true);
            info.mountedExpanded = rowsOf(box).length;
            info.covered = covered();
        } finally {
            restoreStyle(scroller);
            scroller.scrollTop = top0;
        }
        // 2) optional quick scroll through the list (off by default)
        if (allowScroll && !info.covered) {
            const step = Math.max(200, scroller.clientHeight * 0.8);
            for (let pos = 0; pos < scroller.scrollHeight; pos += step) {
                scroller.scrollTop = pos;
                await sleep(150);
                snap(false);
            }
            scroller.scrollTop = top0;
        }
        info.copied = Object.keys(store).length;
        // 3) wait until the site drops the rows that are far from the viewport again
        let last2 = -1, same2 = 0;
        for (let t = 0; t < 30 && same2 < 3; t++) {
            await sleep(100);
            const n = rowsOf(box).length;
            if (n === last2) same2++; else { same2 = 0; last2 = n; }
        }
        // 4) put back the copies of the rows that are not in the DOM now (removed after the capture)
        const present = {};
        rowsOf(box).forEach(function (el) { present[el.getAttribute(KEY)] = 1; });
        Object.keys(store).forEach(function (k) {
            if (present[k]) return;
            const node = store[k];
            node.setAttribute(INJ, '1');
            const y = yOf(node);
            let ref = null;
            const sib = Array.prototype.filter.call(box.children, function (el) { return el.hasAttribute(KEY); });
            for (let i = 0; i < sib.length; i++) {
                if (yOf(sib[i]) > y) { ref = sib[i]; break; }
            }
            box.insertBefore(node, ref);
            info.injected++;
        });
    }
    return report;
}
async function mhtExpandVirtualRows(tabId) {
    if (!MHT_VIRTUAL_ROWS) return;
    try {
        const r = await chrome.scripting.executeScript({
            target: { tabId: tabId },
            func: mhtExpandVirtualRowsInPage,
            args: [MHT_VIRTUAL_SCROLL_FALLBACK],
        });
        const res = r && r[0] && r[0].result;
        if (res && res.length) console.log('SaveAsMHT: virtual rows:', JSON.stringify(res));
    } catch (e) {
        console.warn('SaveAsMHT: virtual rows expansion failed', e);
    }
}
// === MHT freeze hidden (patch MhtFreezeHidden) ===
// Elements that are hidden in the live page by something outside the page's own CSS (ad blocker
// cosmetic filters, other extensions) are not hidden in the saved .mht, because that CSS is not saved.
// Set to false to keep the old behaviour.
const MHT_FREEZE_HIDDEN = true;
// Runs inside the page: marks the topmost display:none elements with an inline display:none !important
function mhtFreezeHiddenInPage() {
    const A = 'data-save-as-mht-prev-style';
    const skip = { SCRIPT: 1, STYLE: 1, LINK: 1, META: 1, TITLE: 1, BASE: 1, HEAD: 1, TEMPLATE: 1, NOSCRIPT: 1, DATALIST: 1, AREA: 1, PARAM: 1, SOURCE: 1, TRACK: 1 };
    const walk = function (el) {
        for (let c = el.firstElementChild; c; c = c.nextElementSibling) {
            if (skip[c.tagName] || c.id === '__save_as_mht_source_link__') continue;
            if (getComputedStyle(c).display === 'none') {
                const prev = c.getAttribute('style');
                c.setAttribute(A, prev === null ? 'N' : 'S' + prev);
                c.style.setProperty('display', 'none', 'important');
            } else {
                walk(c);
            }
        }
    };
    if (document.body) walk(document.body);
}
async function mhtFreezeHidden(tabId) {
    if (!MHT_FREEZE_HIDDEN) return;
    try {
        await chrome.scripting.executeScript({ target: { tabId: tabId }, func: mhtFreezeHiddenInPage });
    } catch (e) {
        console.warn('SaveAsMHT: freezing hidden elements failed', e);
    }
}

// === MHT font URLs (patch MhtFontUrls) ===
// Chrome stores inline <style> as "cid:" parts but leaves relative url() in @font-face untouched,
// and those resolve against "cid:", not against the site, so the embedded fonts never load.
// Rewrite such url() to absolute ones (before the fonts are fetched/embedded).
function mhtAbsFontUrls(css, baseUrl) {
    return css.replace(/@font-face\s*\{[^}]*\}/gi, function (block) {
        return block.replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"'\s]+))\s*\)/gi, function (m, a, b, c) {
            const raw = (a || b || c || '').trim();
            if (!raw || /^(data|https?|file|blob):/i.test(raw) || raw.charAt(0) === '#') return m;
            try { return 'url("' + new URL(raw, baseUrl).href + '")'; } catch (e) { return m; }
        });
    });
}
function mhtFixCidFontUrls(mhtmlText, pageUrl) {
    try {
        const bm = mhtmlText.slice(0, 4096).match(/boundary="([^"]+)"/);
        if (!bm) return mhtmlText;
        const sep = '--' + bm[1];
        const chunks = mhtmlText.split(sep);
        const info = function (c) {
            const e = c.indexOf('\r\n\r\n');
            if (e < 0) return null;
            const raw = c.slice(0, e);
            const head = raw.replace(/\r\n[ \t]+/g, '');
            const get = function (name) {
                const m = head.match(new RegExp('^' + name + ':[ \\t]*(.*)$', 'im'));
                return m ? m[1].trim() : '';
            };
            return { raw: raw, type: get('Content-Type').toLowerCase(), enc: get('Content-Transfer-Encoding').toLowerCase(), loc: get('Content-Location'), body: c.slice(e + 4) };
        };
        const main = chunks.length > 1 ? info(chunks[1]) : null;
        let docUrl = main && /^https?:/i.test(main.loc) ? main.loc : (pageUrl || '');
        if (!/^https?:/i.test(docUrl)) return mhtmlText;
        if (main && main.type === 'text/html') {
            const bh = mhtDecodeText(main).match(/<base\s[^>]*?href\s*=\s*["']([^"']+)["']/i);
            if (bh) { try { docUrl = new URL(bh[1], docUrl).href; } catch (e) { } }
        }
        let fixed = 0;
        for (let i = 1; i < chunks.length; i++) {
            if (chunks[i].slice(0, 2) === '--') break;
            const p = info(chunks[i]);
            if (!p || p.type !== 'text/css' || /^(https?|file):/i.test(p.loc)) continue;
            const text = mhtDecodeText(p);
            if (text.indexOf('@font-face') < 0) continue;
            const abs = mhtAbsFontUrls(text, docUrl);
            if (abs === text) continue;
            const b64 = p.enc ? btoa(abs) : mhtUtf8ToB64(abs);
            const head = /^Content-Transfer-Encoding:/im.test(p.raw)
                ? p.raw.replace(/^Content-Transfer-Encoding:.*$/im, 'Content-Transfer-Encoding: base64')
                : p.raw + '\r\nContent-Transfer-Encoding: base64';
            chunks[i] = head + '\r\n\r\n' + (b64.match(/.{1,76}/g) || []).join('\r\n') + '\r\n';
            fixed++;
        }
        if (!fixed) return mhtmlText;
        console.log('SaveAsMHT: relative font URLs fixed in', fixed, 'inline stylesheet(s)');
        return chunks.join(sep);
    } catch (e) {
        console.warn('SaveAsMHT: font URL fix failed', e);
        return mhtmlText;
    }
}

// === MHT fonts (patch MhtFonts) ===
// Chrome's pageCapture drops web fonts, so offline the page falls back to system fonts.
// After the capture we fetch every font declared in @font-face and append it as an MHT part.
const MHT_FONT_MAX_ONE = 15 * 1024 * 1024;
const MHT_FONT_MAX_TOTAL = 60 * 1024 * 1024;
const MHT_FONT_FORMATS = ['woff2', 'woff', 'truetype', 'opentype', 'collection', 'woff2-variations', 'woff-variations', 'truetype-variations', 'opentype-variations'];
function mhtQpDecode(s) {
    return s.replace(/=\r?\n/g, '').replace(/=([0-9A-Fa-f]{2})/g, function (m, h) { return String.fromCharCode(parseInt(h, 16)); });
}
function mhtListParts(text) {
    const bm = text.slice(0, 4096).match(/boundary="([^"]+)"/);
    if (!bm) return null;
    const chunks = text.split('--' + bm[1]);
    const parts = [];
    for (let i = 1; i < chunks.length; i++) {
        const c = chunks[i];
        if (c.slice(0, 2) === '--') break;
        const hEnd = c.indexOf('\r\n\r\n');
        if (hEnd < 0) continue;
        const head = c.slice(0, hEnd).replace(/\r\n[ \t]+/g, '');
        const get = function (name) {
            const m = head.match(new RegExp('^' + name + ':[ \\t]*(.*)$', 'im'));
            return m ? m[1].trim() : '';
        };
        parts.push({
            type: get('Content-Type').toLowerCase(),
            enc: get('Content-Transfer-Encoding').toLowerCase(),
            loc: get('Content-Location'),
            body: c.slice(hEnd + 4),
        });
    }
    return { boundary: bm[1], parts: parts };
}
function mhtDecodeText(part) {
    try {
        if (part.enc === 'quoted-printable') return mhtQpDecode(part.body);
        if (part.enc === 'base64') return atob(part.body.replace(/\s+/g, ''));
    } catch (e) { return ''; }
    return part.body;
}
function mhtNormUrl(u) {
    try { return new URL(u).href; } catch (e) { return u; }
}
// Adds to "out" the URL of the font that Chrome would pick for each @font-face (first supported src)
function mhtCollectFontUrls(css, baseUrl, out) {
    const faceRe = /@font-face\s*\{([^}]*)\}/gi;
    const urlRe = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"'\s]+))\s*\)\s*(?:format\(\s*(?:"([^"]*)"|'([^']*)'|([^)"'\s]+))\s*\))?/gi;
    let fm;
    while ((fm = faceRe.exec(css)) !== null) {
        const block = fm[1];
        let um;
        urlRe.lastIndex = 0;
        while ((um = urlRe.exec(block)) !== null) {
            const raw = (um[1] || um[2] || um[3] || '').trim();
            const fmt = (um[4] || um[5] || um[6] || '').trim().toLowerCase();
            if (!raw) continue;
            if (fmt && MHT_FONT_FORMATS.indexOf(fmt) < 0) continue;
            if (!/^data:/i.test(raw)) {
                try {
                    const abs = new URL(raw, baseUrl).href;
                    if (/^https?:/i.test(abs)) out.push(abs);
                } catch (e) { }
            }
            break;
        }
    }
}
function mhtBufToB64(buf) {
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
        bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(bin);
}
function mhtFontMime(b64) {
    let sig = '';
    try { sig = atob(b64.slice(0, 8)); } catch (e) { }
    const s4 = sig.slice(0, 4);
    if (s4 === 'wOF2') return 'font/woff2';
    if (s4 === 'wOFF') return 'font/woff';
    if (s4 === 'OTTO') return 'font/otf';
    if (s4 === 'ttcf') return 'font/collection';
    return 'font/ttf';
}
async function mhtFetchFont(url) {
    const ctl = new AbortController();
    const timer = setTimeout(function () { ctl.abort(); }, 30000);
    try {
        const r = await fetch(url, { credentials: 'omit', signal: ctl.signal });
        if (!r.ok) return null;
        const buf = await r.arrayBuffer();
        if (!buf.byteLength || buf.byteLength > MHT_FONT_MAX_ONE) return null;
        return mhtBufToB64(buf);
    } catch (e) {
        return null;
    } finally {
        clearTimeout(timer);
    }
}
// Runs inside the page: fallback for fonts the worker could not download (Referer/cookies checks)
async function mhtFetchFontsInPage(urls, maxOne) {
    const out = [];
    for (const u of urls) {
        try {
            const r = await fetch(u);
            if (!r.ok) continue;
            const buf = await r.arrayBuffer();
            if (!buf.byteLength || buf.byteLength > maxOne) continue;
            const bytes = new Uint8Array(buf);
            let bin = '';
            for (let i = 0; i < bytes.length; i += 0x8000) {
                bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
            }
            out.push({ url: u, b64: btoa(bin) });
        } catch (e) { }
    }
    return out;
}
async function mhtMapLimit(items, limit, fn) {
    const res = new Array(items.length);
    let next = 0;
    async function run() {
        while (next < items.length) {
            const i = next++;
            res[i] = await fn(items[i]);
        }
    }
    const workers = [];
    for (let k = 0; k < Math.min(limit, items.length); k++) workers.push(run());
    await Promise.all(workers);
    return res;
}
async function appendFontParts(mhtmlText, pageUrl, tabId) {
    try {
        const info = mhtListParts(mhtmlText);
        if (!info) return mhtmlText;
        const have = new Set();
        info.parts.forEach(function (p) { if (p.loc) have.add(mhtNormUrl(p.loc)); });
        const first = info.parts[0];
        const docUrl = first && /^https?:/i.test(first.loc) ? first.loc : (pageUrl || '');
        const found = [];
        info.parts.forEach(function (p) {
            if (p.type !== 'text/css' && p.type !== 'text/html') return;
            const text = mhtDecodeText(p);
            if (text.indexOf('@font-face') < 0) return;
            const base = /^(https?|file):/i.test(p.loc) ? p.loc : docUrl;
            mhtCollectFontUrls(text, base, found);
        });
        const todo = [];
        found.forEach(function (u) { if (!have.has(u) && todo.indexOf(u) < 0) todo.push(u); });
        if (!todo.length) return mhtmlText;
        const got = new Map();
        const res = await mhtMapLimit(todo, 6, mhtFetchFont);
        todo.forEach(function (u, i) { if (res[i]) got.set(u, res[i]); });
        const missing = todo.filter(function (u) { return !got.has(u); });
        if (missing.length && tabId != null) {
            try {
                const inj = await chrome.scripting.executeScript({
                    target: { tabId: tabId },
                    func: mhtFetchManyInPage, args: [missing, MHT_FONT_MAX_ONE, 8, 15000, 40000],
                });
                const list = (inj && inj[0] && inj[0].result) || [];
                list.forEach(function (it) { if (it && it.b64) got.set(it.url, it.b64); });
            } catch (e) {
                console.warn('SaveAsMHT: in-page font fetch failed', e);
            }
        }
        const pos = mhtmlText.lastIndexOf('--' + info.boundary + '--');
        if (pos < 0) return mhtmlText;
        let total = 0;
        let added = 0;
        let out = '';
        got.forEach(function (b64, url) {
            if (total + b64.length > MHT_FONT_MAX_TOTAL) return;
            total += b64.length;
            added++;
            out += '--' + info.boundary + '\r\n' +
                'Content-Type: ' + mhtFontMime(b64) + '\r\n' +
                'Content-Transfer-Encoding: base64\r\n' +
                'Content-Location: ' + url + '\r\n\r\n' +
                b64.match(/.{1,76}/g).join('\r\n') + '\r\n';
        });
        console.log('SaveAsMHT: fonts embedded:', added, 'of', todo.length);
        return mhtmlText.slice(0, pos) + out + mhtmlText.slice(pos);
    } catch (e) {
        console.warn('SaveAsMHT: font embedding failed', e);
        return mhtmlText;
    }
}
export {};

// === MHT nested interactive (patch MhtNestedInteractive) ===
// The HTML parser can not rebuild the DOM of a page that nests elements which HTML forbids inside each
// other, although a script can create them: <button> inside <button> (the YouTube player badges),
// <a> inside <a>, <form> inside <form>, a block element inside <p>. Chrome writes the DOM into the .mht
// as it is. When the .mht is opened the parser closes the outer element at the inner start tag, and every
// following </div> then closes one container too many: the player column collapses, the sidebar falls
// below the page, the comments move aside. Before the capture the worker marks the inner element of every
// such pair with a temporary attribute (it also stores the look the element had). After the capture the
// marked start and end tags in the saved HTML are renamed to a neutral element (mht-nested-button, ...)
// that can be nested anywhere, and the stored look is written into its style attribute. The live page is
// only touched by the temporary attribute, which is removed right after the capture.
// Set MHT_FIX_NESTED to false to switch the feature off.
const MHT_FIX_NESTED = true;
const MHT_NEST_PREFIX = 'mht-nested-';
// Runs inside the page (in every frame)
function mhtMarkNestedInPage() {
    const A = 'data-save-as-mht-nest';
    const AS = 'data-save-as-mht-nest-style';
    const HTML = 'http://www.w3.org/1999/xhtml';
    const SVG = 'http://www.w3.org/2000/svg';
    const MATH = 'http://www.w3.org/1998/Math/MathML';
    const rep = { frame: location.href, button: 0, a: 0, form: 0, p: 0 };
    const shadowOf = function (el) {
        try {
            const dom = chrome.dom;
            if (dom && dom.openOrClosedShadowRoot)
                return dom.openOrClosedShadowRoot(el) || null;
        }
        catch (e) { }
        return el.shadowRoot || null;
    };
    // elements that stop the parser's search for an open element (button scope / active formatting elements)
    const SCOPE = { applet: 1, caption: 1, html: 1, table: 1, td: 1, th: 1, marquee: 1, object: 1, template: 1 };
    const SCOPE_BTN = { applet: 1, caption: 1, html: 1, table: 1, td: 1, th: 1, marquee: 1, object: 1, template: 1, button: 1 };
    const MARKERS = { applet: 1, caption: 1, object: 1, marquee: 1, template: 1, td: 1, th: 1 };
    const TPL = { template: 1 };
    const BLOCKS = 'address,article,aside,blockquote,center,details,dialog,dir,div,dl,fieldset,figcaption,figure,footer,header,hgroup,main,menu,nav,ol,p,search,section,summary,ul,pre,listing,form,li,dd,dt,h1,h2,h3,h4,h5,h6,hr,table,xmp';
    // the defaults of the original tag that the renamed element would lose
    const BTN_PROPS = ['display', 'box-sizing', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
        'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
        'border-top-width', 'border-top-style', 'border-top-color', 'border-right-width', 'border-right-style', 'border-right-color',
        'border-bottom-width', 'border-bottom-style', 'border-bottom-color', 'border-left-width', 'border-left-style', 'border-left-color',
        'background-color', 'color', 'cursor', 'text-align', 'text-indent', 'text-transform', 'text-shadow', 'letter-spacing', 'word-spacing',
        'font-family', 'font-size', 'font-weight', 'font-style', 'font-stretch', 'font-variant-caps', 'line-height', 'text-rendering', 'white-space'];
    const A_PROPS = ['display', 'color', 'text-decoration-line', 'text-decoration-style', 'text-decoration-color', 'cursor'];
    const FORM_PROPS = ['display', 'margin-top'];
    const P_PROPS = ['display', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left'];
    // the open <name> element above el that the parser still sees at the start tag of el (null when none)
    const openAbove = function (el, name, stops) {
        for (let p = el.parentNode; p && p.nodeType === 1; p = p.parentNode) {
            const ln = p.localName;
            if (p.namespaceURI === HTML) {
                if (ln === name)
                    return p;
                if (stops[ln])
                    return null;
            }
            else if ((p.namespaceURI === SVG && (ln === 'foreignObject' || ln === 'desc' || ln === 'title')) ||
                (p.namespaceURI === MATH && (ln === 'mi' || ln === 'mo' || ln === 'mn' || ln === 'ms' || ln === 'mtext' || ln === 'annotation-xml'))) {
                return null;
            }
        }
        return null;
    };
    const mark = function (el, tag, props) {
        if (el.namespaceURI !== HTML || el.hasAttribute(A))
            return;
        const cs = getComputedStyle(el);
        let s = '';
        for (let k = 0; k < props.length; k++) {
            const v = cs.getPropertyValue(props[k]);
            if (v)
                s += props[k] + ':' + v + ';';
        }
        el.setAttribute(A, tag);
        el.setAttribute(AS, s);
        rep[tag]++;
    };
    const roots = [];
    const walk = function (root) {
        roots.push(root);
        const all = root.querySelectorAll('*');
        for (let i = 0; i < all.length; i++) {
            const sr = shadowOf(all[i]);
            if (sr)
                walk(sr);
        }
    };
    walk(document);
    roots.forEach(function (root) {
        // leftovers of an earlier capture that did not finish
        root.querySelectorAll('[' + A + ']').forEach(function (el) { el.removeAttribute(A); el.removeAttribute(AS); });
        root.querySelectorAll('button').forEach(function (el) {
            if (openAbove(el, 'button', SCOPE))
                mark(el, 'button', BTN_PROPS);
        });
        root.querySelectorAll('a').forEach(function (el) {
            if (el.namespaceURI === HTML && openAbove(el, 'a', MARKERS))
                mark(el, 'a', A_PROPS);
        });
        root.querySelectorAll('form').forEach(function (el) {
            if (openAbove(el, 'form', TPL))
                mark(el, 'form', FORM_PROPS);
        });
        // a block element start tag closes an open <p>: the <p> that holds such an element is renamed
        root.querySelectorAll('p').forEach(function (p) {
            if (p.namespaceURI !== HTML || !p.querySelector(BLOCKS))
                return;
            const blocks = p.querySelectorAll(BLOCKS);
            for (let i = 0; i < blocks.length; i++) {
                if (blocks[i].namespaceURI === HTML && openAbove(blocks[i], 'p', SCOPE_BTN) === p) {
                    mark(p, 'p', P_PROPS);
                    break;
                }
            }
        });
    });
    return rep;
}
// Runs inside the page (in every frame): removes the temporary attributes of mhtMarkNestedInPage
function mhtNestCleanupInPage() {
    const A = 'data-save-as-mht-nest';
    const AS = 'data-save-as-mht-nest-style';
    const shadowOf = function (el) {
        try {
            const dom = chrome.dom;
            if (dom && dom.openOrClosedShadowRoot)
                return dom.openOrClosedShadowRoot(el) || null;
        }
        catch (e) { }
        return el.shadowRoot || null;
    };
    const walk = function (root) {
        root.querySelectorAll('[' + A + ']').forEach(function (el) { el.removeAttribute(A); el.removeAttribute(AS); });
        const all = root.querySelectorAll('*');
        for (let i = 0; i < all.length; i++) {
            const sr = shadowOf(all[i]);
            if (sr)
                walk(sr);
        }
    };
    walk(document);
}
async function mhtMarkNested(tabId) {
    if (!MHT_FIX_NESTED)
        return;
    try {
        const res = await chrome.scripting.executeScript({ target: { tabId: tabId, allFrames: true }, func: mhtMarkNestedInPage });
        const list = (res || []).map(function (r) { return r.result; }).filter(function (r) { return r && (r.button || r.a || r.form || r.p); });
        if (list.length)
            console.log('SaveAsMHT: nested elements marked:', JSON.stringify(list));
    }
    catch (e) {
        console.warn('SaveAsMHT: marking nested elements failed', e);
    }
}
async function mhtNestCleanup(tabId) {
    if (!MHT_FIX_NESTED)
        return;
    try {
        await chrome.scripting.executeScript({ target: { tabId: tabId, allFrames: true }, func: mhtNestCleanupInPage });
    }
    catch (e) { }
}
// end of the start tag (the index of its ">"), quoted attribute values may contain ">"
function mhtTagEnd(s, from) {
    let q = '';
    for (let k = from; k < s.length; k++) {
        const ch = s.charAt(k);
        if (q) {
            if (ch === q)
                q = '';
        }
        else if (ch === '"' || ch === "'") {
            q = ch;
        }
        else if (ch === '>') {
            return k;
        }
    }
    return -1;
}
// <button data-save-as-mht-nest="button" data-save-as-mht-nest-style="..." ...> -> <mht-nested-button style="..." ...>
function mhtRenameNestedTag(tag, from, to) {
    const sm = /\sdata-save-as-mht-nest-style="([^"]*)"/.exec(tag);
    const snap = sm ? sm[1] : '';
    let t = tag.replace(/\sdata-save-as-mht-nest-style="[^"]*"/, '').replace(/\sdata-save-as-mht-nest="[^"]*"/, '');
    t = '<' + to + ' data-mht-nested="' + from + '"' + t.slice(1 + from.length);
    if (snap) {
        if (/\sstyle="/.test(t)) {
            t = t.replace(/(\sstyle=")/, function (m, a) { return a + snap; });
        }
        else {
            t = t.replace(/\s*\/?>$/, function (m) { return ' style="' + snap + '"' + m; });
        }
    }
    return t;
}
// Renames the marked start tags and their end tags in one HTML document (a string of bytes or characters)
function mhtDenestHtml(html) {
    const RAW = { script: 1, style: 1, textarea: 1, title: 1, xmp: 1, iframe: 1, noembed: 1, noframes: 1, noscript: 1 };
    const VOID = { area: 1, base: 1, br: 1, col: 1, embed: 1, hr: 1, img: 1, input: 1, link: 1, meta: 1, param: 1, source: 1, track: 1, wbr: 1 };
    const n = html.length;
    const edits = [];
    const stack = [];
    let i = 0;
    while (i < n) {
        const lt = html.indexOf('<', i);
        if (lt < 0)
            break;
        const c1 = html.charAt(lt + 1);
        if (c1 === '!' || c1 === '?') {
            if (html.substr(lt, 4) === '<!--') {
                const ce = html.indexOf('-->', lt + 4);
                i = ce < 0 ? n : ce + 3;
            }
            else {
                const ge = html.indexOf('>', lt + 2);
                i = ge < 0 ? n : ge + 1;
            }
            continue;
        }
        const closing = c1 === '/';
        const nameAt = lt + (closing ? 2 : 1);
        const nm = /^[A-Za-z][^\s\/>]*/.exec(html.substr(nameAt, 64));
        if (!nm) {
            i = lt + 1;
            continue;
        }
        const name = nm[0].toLowerCase();
        const te = mhtTagEnd(html, nameAt + nm[0].length);
        if (te < 0)
            break;
        i = te + 1;
        if (closing) {
            for (let k = stack.length - 1; k >= 0; k--) {
                if (stack[k].tag !== name)
                    continue;
                const it = stack[k];
                if (it.to) {
                    edits.push({ s: it.s, e: it.e, t: it.t });
                    edits.push({ s: lt, e: te + 1, t: '</' + it.to + '>' });
                }
                stack.length = k;
                break;
            }
            continue;
        }
        let to = '';
        let startText = '';
        const tagText = html.slice(lt, te + 1);
        if (tagText.indexOf('data-save-as-mht-nest') > 0) {
            const mk = /\sdata-save-as-mht-nest="([a-z]+)"/.exec(tagText);
            if (mk && mk[1] === name) {
                to = MHT_NEST_PREFIX + name;
                startText = mhtRenameNestedTag(tagText, name, to);
            }
        }
        if (!VOID[name])
            stack.push({ tag: name, to: to, s: lt, e: te + 1, t: startText });
        if (RAW[name]) {
            // the text up to the matching end tag is not markup
            const re = new RegExp('</' + name + '[\\s/>]', 'ig');
            re.lastIndex = i;
            const m = re.exec(html);
            i = m ? m.index : n;
        }
    }
    if (!edits.length)
        return { html: html, fixed: 0 };
    edits.sort(function (a, b) { return a.s - b.s; });
    let out = '';
    let last = 0;
    for (let k = 0; k < edits.length; k++) {
        out += html.slice(last, edits[k].s) + edits[k].t;
        last = edits[k].e;
    }
    out += html.slice(last);
    return { html: out, fixed: edits.length / 2 };
}
// Applies mhtDenestHtml to every text/html part of the captured .mht
function mhtDenestParts(mhtmlText) {
    if (!MHT_FIX_NESTED)
        return mhtmlText;
    try {
        const bm = mhtmlText.slice(0, 4096).match(/boundary="([^"]+)"/);
        if (!bm)
            return mhtmlText;
        const sep = '--' + bm[1];
        const chunks = mhtmlText.split(sep);
        let fixed = 0;
        for (let i = 1; i < chunks.length; i++) {
            const c = chunks[i];
            if (c.slice(0, 2) === '--')
                break;
            const e = c.indexOf('\r\n\r\n');
            if (e < 0)
                continue;
            const raw = c.slice(0, e);
            const head = raw.replace(/\r\n[ \t]+/g, '');
            const get = function (name) {
                const m = head.match(new RegExp('^' + name + ':[ \\t]*(.*)$', 'im'));
                return m ? m[1].trim() : '';
            };
            if (get('Content-Type').toLowerCase().split(';')[0].trim() !== 'text/html')
                continue;
            const enc = get('Content-Transfer-Encoding').toLowerCase();
            const text = mhtDecodeText({ type: 'text/html', enc: enc, loc: get('Content-Location'), body: c.slice(e + 4) });
            if (text.indexOf('data-save-as-mht-nest') < 0)
                continue;
            const r = mhtDenestHtml(text);
            if (!r.fixed)
                continue;
            const b64 = (enc === 'quoted-printable' || enc === 'base64') ? btoa(r.html) : mhtUtf8ToB64(r.html);
            const newHead = /^Content-Transfer-Encoding:/im.test(raw)
                ? raw.replace(/^Content-Transfer-Encoding:.*$/im, 'Content-Transfer-Encoding: base64')
                : raw + '\r\nContent-Transfer-Encoding: base64';
            chunks[i] = newHead + '\r\n\r\n' + (b64.match(/.{1,76}/g) || []).join('\r\n') + '\r\n';
            fixed += r.fixed;
        }
        if (!fixed)
            return mhtmlText;
        console.log('SaveAsMHT: nested elements renamed in the saved HTML:', fixed);
        return chunks.join(sep);
    }
    catch (e) {
        console.warn('SaveAsMHT: renaming nested elements failed', e);
        return mhtmlText;
    }
}

// === MHT video frame (patch MhtVideoFrame) ===
// The picture of a <video> is not part of the DOM: a saved page shows a black box in its place, because the
// video source (a blob: or a stream) does not exist when the .mht is opened. Right before the capture the
// worker draws the frame that is on the screen now into a canvas in every frame of the tab (also inside
// shadow roots) and puts it into the poster attribute of that <video>. A poster is drawn in the same box
// as the video, with the same size, position and object-fit, so the frame appears exactly in the player.
// The old poster value is kept in a temporary attribute and is restored right after the capture.
// A page without scripts (an opened .mht) makes the browser show its own controls on every <video>, so a
// temporary style hides them on videos that have no controls attribute, as on the live page.
// Not possible: video of another origin that the page may not read (the canvas is blocked), and protected
// (DRM) video, which gives a black frame; such a video keeps its own poster, if it has one.
// Set MHT_VIDEO_FRAMES to false to switch the feature off.
const MHT_VIDEO_FRAMES = true;
const MHT_VIDEO_FRAMES_MAX = 24;
const MHT_VIDEO_FRAMES_QUALITY = 0.95;
// Runs inside the page (in every frame)
function mhtVideoFramesInPage(quality, max) {
    const P = 'data-save-as-mht-prev-poster';
    const SA = 'data-save-as-mht-video-style';
    const rep = { frame: location.href, videos: 0, set: 0, skipped: 0 };
    const shadowOf = function (el) {
        try {
            const dom = chrome.dom;
            if (dom && dom.openOrClosedShadowRoot)
                return dom.openOrClosedShadowRoot(el) || null;
        }
        catch (e) { }
        return el.shadowRoot || null;
    };
    const roots = [];
    const walk = function (root) {
        roots.push(root);
        const all = root.querySelectorAll('*');
        for (let i = 0; i < all.length; i++) {
            const sr = shadowOf(all[i]);
            if (sr)
                walk(sr);
        }
    };
    walk(document);
    // true when the picture is completely black (a protected video or a video that has not started)
    const isBlack = function (src) {
        const s = document.createElement('canvas');
        s.width = 16;
        s.height = 16;
        const g = s.getContext('2d');
        if (!g)
            return false;
        g.drawImage(src, 0, 0, 16, 16);
        const d = g.getImageData(0, 0, 16, 16).data;
        for (let i = 0; i < d.length; i += 4) {
            if (d[i] > 6 || d[i + 1] > 6 || d[i + 2] > 6)
                return false;
        }
        return true;
    };
    roots.forEach(function (root) {
        // leftovers of an earlier capture that did not finish
        root.querySelectorAll('video[' + P + ']').forEach(function (v) {
            const old = v.getAttribute(P) || '';
            if (old.charAt(0) === 'S')
                v.setAttribute('poster', old.slice(1));
            else
                v.removeAttribute('poster');
            v.removeAttribute(P);
        });
        root.querySelectorAll('style[' + SA + ']').forEach(function (s) { s.remove(); });
        const before = rep.set;
        root.querySelectorAll('video').forEach(function (v) {
            rep.videos++;
            if (rep.set >= max) {
                rep.skipped++;
                return;
            }
            try {
                // a video that is hidden, or has no picture yet, has nothing to show
                if (v.readyState < 2 || !v.videoWidth || !v.videoHeight || !v.getClientRects().length) {
                    rep.skipped++;
                    return;
                }
                const c = document.createElement('canvas');
                c.width = v.videoWidth;
                c.height = v.videoHeight;
                const g = c.getContext('2d');
                if (!g) {
                    rep.skipped++;
                    return;
                }
                g.drawImage(v, 0, 0, c.width, c.height);
                const had = v.hasAttribute('poster');
                if (had && isBlack(c)) {
                    rep.skipped++;
                    return;
                }
                const url = c.toDataURL('image/jpeg', quality);
                if (!url || url.length < 200) {
                    rep.skipped++;
                    return;
                }
                v.setAttribute(P, had ? 'S' + (v.getAttribute('poster') || '') : '');
                v.setAttribute('poster', url);
                rep.set++;
            }
            catch (e) {
                // a canvas that the page may not read (video of another origin)
                rep.skipped++;
                rep.error = String((e && e.name) || e);
            }
        });
        if (rep.set > before) {
            // the browser's own controls are shown on a video when a page has no scripts: hide them where the live page shows none
            const st = document.createElement('style');
            st.setAttribute(SA, '1');
            st.textContent = 'video:not([controls])::-webkit-media-controls,video:not([controls])::-webkit-media-controls-enclosure,video:not([controls])::-webkit-media-controls-panel{display:none!important}';
            (root.nodeType === 9 ? (root.head || root.documentElement) : root).appendChild(st);
        }
    });
    return rep;
}
// Runs inside the page (in every frame): puts the old poster values back
function mhtVideoFramesCleanupInPage() {
    const P = 'data-save-as-mht-prev-poster';
    const SA = 'data-save-as-mht-video-style';
    const shadowOf = function (el) {
        try {
            const dom = chrome.dom;
            if (dom && dom.openOrClosedShadowRoot)
                return dom.openOrClosedShadowRoot(el) || null;
        }
        catch (e) { }
        return el.shadowRoot || null;
    };
    const walk = function (root) {
        root.querySelectorAll('video[' + P + ']').forEach(function (v) {
            const old = v.getAttribute(P) || '';
            if (old.charAt(0) === 'S')
                v.setAttribute('poster', old.slice(1));
            else
                v.removeAttribute('poster');
            v.removeAttribute(P);
        });
        root.querySelectorAll('style[' + SA + ']').forEach(function (s) { s.remove(); });
        const all = root.querySelectorAll('*');
        for (let i = 0; i < all.length; i++) {
            const sr = shadowOf(all[i]);
            if (sr)
                walk(sr);
        }
    };
    walk(document);
}
async function mhtVideoFrames(tabId) {
    if (!MHT_VIDEO_FRAMES)
        return;
    try {
        const res = await chrome.scripting.executeScript({
            target: { tabId: tabId, allFrames: true },
            func: mhtVideoFramesInPage,
            args: [MHT_VIDEO_FRAMES_QUALITY, MHT_VIDEO_FRAMES_MAX],
        });
        const list = (res || []).map(function (r) { return r.result; }).filter(function (r) { return r && r.videos; });
        if (list.length)
            console.log('SaveAsMHT: video frames:', JSON.stringify(list));
    }
    catch (e) {
        console.warn('SaveAsMHT: video frame capture failed', e);
    }
}
async function mhtVideoFramesCleanup(tabId) {
    if (!MHT_VIDEO_FRAMES)
        return;
    try {
        await chrome.scripting.executeScript({ target: { tabId: tabId, allFrames: true }, func: mhtVideoFramesCleanupInPage });
    }
    catch (e) { }
}
// The frames are taken as late as possible, right before the capture, so that they are as fresh as possible
/* === MHT patch MhtStillVideos ===
   Option "Save decorative videos" is OFF: every <video> that has a picture becomes a still picture in the saved page.
   The picture is the frame that mhtVideoFrames put into poster (when the page lets the extension read it), or the poster
   of the site itself (it is saved with the page). In the saved HTML the <video> loses src, <source> / <track> children,
   autoplay, controls and preload, so nothing is loaded from the web and no player is shown (a page without scripts shows
   the browser's own player on every <video>: it is hidden with a temporary style, as mhtVideoFrames does).
   A video that has no picture at all is left as it is (there is nothing to show instead of it). */
const MHT_STILL_MARK = 'data-save-as-mht-still';
const MHT_STILL_STYLE = 'data-save-as-mht-still-style';
let mhtStillUsed = false;
// Runs inside the page (in every frame, shadow roots too)
function mhtStillVideosInPage(mark, styleMark) {
    const rep = { frame: location.href, videos: 0, still: 0, noPicture: 0 };
    const shadowOf = function (el) {
        try { const d = chrome.dom; if (d && d.openOrClosedShadowRoot) return d.openOrClosedShadowRoot(el) || null; } catch (e) { }
        return el.shadowRoot || null;
    };
    const roots = [];
    const walk = function (root) {
        roots.push(root);
        const all = root.querySelectorAll('*');
        for (let i = 0; i < all.length; i++) { const sr = shadowOf(all[i]); if (sr) walk(sr); }
    };
    walk(document);
    roots.forEach(function (root) {
        root.querySelectorAll('style[' + styleMark + ']').forEach(function (s) { s.remove(); });
        let marked = 0;
        root.querySelectorAll('video').forEach(function (v) {
            rep.videos++;
            if ((v.getAttribute('poster') || '').trim()) { v.setAttribute(mark, '1'); rep.still++; marked++; } else rep.noPicture++;
        });
        if (marked) {
            const st = document.createElement('style');
            st.setAttribute(styleMark, '1');
            st.textContent = 'video[' + mark + ']::-webkit-media-controls,video[' + mark + ']::-webkit-media-controls-enclosure,video[' + mark + ']::-webkit-media-controls-panel{display:none!important}';
            (root.nodeType === 9 ? (root.head || root.documentElement) : root).appendChild(st);
        }
    });
    return rep;
}
// Runs inside the page: takes the marks and the temporary style away
function mhtStillVideosCleanupInPage(mark, styleMark) {
    const shadowOf = function (el) {
        try { const d = chrome.dom; if (d && d.openOrClosedShadowRoot) return d.openOrClosedShadowRoot(el) || null; } catch (e) { }
        return el.shadowRoot || null;
    };
    const walk = function (root) {
        root.querySelectorAll('[' + mark + ']').forEach(function (v) { v.removeAttribute(mark); });
        root.querySelectorAll('style[' + styleMark + ']').forEach(function (s) { s.remove(); });
        const all = root.querySelectorAll('*');
        for (let i = 0; i < all.length; i++) { const sr = shadowOf(all[i]); if (sr) walk(sr); }
    };
    walk(document);
}
async function mhtStillVideos(tabId) {
    try {
        if ((await mhtSettings()).saveDecorVideos) return;
        mhtStillUsed = true;
        const res = await chrome.scripting.executeScript({ target: { tabId: tabId, allFrames: true }, func: mhtStillVideosInPage, args: [MHT_STILL_MARK, MHT_STILL_STYLE] });
        const list = (res || []).map(function (r) { return r.result; }).filter(function (r) { return r && r.videos; });
        if (list.length) console.log('SaveAsMHT: videos saved as a still picture:', JSON.stringify(list));
    } catch (e) { console.warn('SaveAsMHT: still videos failed', e); }
}
async function mhtStillVideosCleanup(tabId) {
    if (!mhtStillUsed) return;
    mhtStillUsed = false;
    try { await chrome.scripting.executeScript({ target: { tabId: tabId, allFrames: true }, func: mhtStillVideosCleanupInPage, args: [MHT_STILL_MARK, MHT_STILL_STYLE] }); } catch (e) { }
}
// One HTML document: the marked <video> elements lose their source and everything that starts the player
function mhtStillVideoHtml(html) {
    const drop = /^(src|autoplay|controls|preload)$/i;
    const rc = /<\/video\s*>/gi;
    const re = /<video\b/gi;
    let out = '';
    let pos = 0;
    let patched = 0;
    let m;
    while ((m = re.exec(html)) !== null) {
        const start = m.index;
        if (start < pos) continue;
        const end = mhtTagEnd(html, start);
        if (end < 0) break;
        const tag = html.slice(start, end + 1);
        if (!new RegExp('\\s' + MHT_STILL_MARK + '(?=[\\s=/>])', 'i').test(tag)) { re.lastIndex = end + 1; continue; }
        rc.lastIndex = end + 1;
        const c = rc.exec(html);
        const innerEnd = c ? c.index : end + 1; // the children (sources, tracks, fallback text) are not kept
        const clean = tag.replace(/(\s+)([^\s"'<>\/=]+)(\s*=\s*("[^"]*"|'[^']*'|[^\s"'=<>`]+))?/g, function (all, sp, name) { return drop.test(name) ? '' : all; });
        out += html.slice(pos, start) + clean;
        pos = innerEnd;
        re.lastIndex = innerEnd;
        patched++;
    }
    return { html: out + html.slice(pos), patched: patched };
}
// The whole .mht text: the HTML parts are decoded, changed and written back (the same way as the embedded decorative videos)
async function mhtStillVideosPatch(mhtmlText) {
    try {
        if (!mhtStillUsed || (await mhtSettings()).saveDecorVideos) return mhtmlText;
        const bm = mhtmlText.slice(0, 4096).match(/boundary="([^"]+)"/);
        if (!bm) return mhtmlText;
        const sep = '--' + bm[1];
        const chunks = mhtmlText.split(sep);
        let patched = 0;
        for (let i = 1; i < chunks.length; i++) {
            const c = chunks[i];
            if (c.slice(0, 2) === '--') break;
            const e = c.indexOf('\r\n\r\n');
            if (e < 0) continue;
            const raw = c.slice(0, e);
            const head = raw.replace(/\r\n[ \t]+/g, '');
            const get = function (name) { const hm = head.match(new RegExp('^' + name + ':[ \\t]*(.*)$', 'im')); return hm ? hm[1].trim() : ''; };
            if (get('Content-Type').toLowerCase().split(';')[0].trim() !== 'text/html') continue;
            const enc = get('Content-Transfer-Encoding').toLowerCase();
            const text = mhtDecodeText({ type: 'text/html', enc: enc, loc: get('Content-Location'), body: c.slice(e + 4) });
            if (text.indexOf(MHT_STILL_MARK) < 0) continue;
            const r = mhtStillVideoHtml(text);
            if (!r.patched) continue;
            const b64 = (enc === 'quoted-printable' || enc === 'base64') ? btoa(r.html) : mhtUtf8ToB64(r.html);
            const newHead = /^Content-Transfer-Encoding:/im.test(raw) ? raw.replace(/^Content-Transfer-Encoding:.*$/im, 'Content-Transfer-Encoding: base64') : raw + '\r\nContent-Transfer-Encoding: base64';
            chunks[i] = newHead + '\r\n\r\n' + (b64.match(/.{1,76}/g) || []).join('\r\n') + '\r\n';
            patched += r.patched;
        }
        if (patched) console.log('SaveAsMHT: videos turned into still pictures in the saved page:', patched);
        return patched ? chunks.join(sep) : mhtmlText;
    } catch (e) {
        console.warn('SaveAsMHT: still videos (text) failed', e);
        return mhtmlText;
    }
}

async function mhtCaptureWithFrames(tabId, pageUrl) {
    await mhtVideoFrames(tabId);
    mhtTick('videoFrames'); await mhtStillVideos(tabId); return await mhtCaptureVerified(tabId, pageUrl);
}

// === MHT virtual spacers (patch MhtVirtualSpacers) ===
// Some feeds (for example the Instagram home feed) keep in the DOM only the posts that are near the
// viewport. The posts that are scrolled away are replaced by an empty space: the list box gets a big
// inline padding-top / padding-bottom, the posts themselves live only in the page's memory. pageCapture
// saves the DOM, so the saved .mht has the mounted posts and then a blank area, although the scroll
// bar is long. (patch MhtVirtualRows only knows lists with data-plane-row, for example grok.com.)
// Nothing is scrolled: the worker finds every list box whose padding is a placeholder, measures the
// whole scroll extent (scrollHeight of the document) and makes the page report a viewport
// (window.innerHeight, documentElement.clientHeight, visualViewport.height) as tall as that extent,
// then fires resize/scroll, so the site mounts every row by itself. The rows stay mounted for the
// time of the capture, so the .mht holds exactly the DOM that the site built. Right after the
// capture the real values are put back (a timer in the page does the same if the worker dies).
// Nothing is written into the DOM. Lists that live in their own scroll box (not the window) are
// left alone. Set MHT_VIRTUAL_SPACERS to false to switch the feature off.
const MHT_VIRTUAL_SPACERS = true;
const MHT_SPACERS_MIN_PX = 300;
const MHT_SPACERS_MAX_MS = 15000;
// Runs inside the page (in the MAIN world, the site's own scripts must see the changed viewport)
async function mhtExpandSpacersInPage(minPx, maxMs) {
    const KEY = '__saveAsMhtSpacers';
    const W = window;
    const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
    // leftovers of an earlier capture that did not finish
    try { if (W[KEY] && W[KEY].restore) W[KEY].restore(); } catch (e) { }
    const rep = { boxes: 0, scroller: 'window', rowsBefore: 0, rowsAfter: 0, padBefore: 0, padAfter: 0, extent: 0, viewport: 0, ms: 0, mounted: false, skipped: '' };
    const se = document.scrollingElement || document.documentElement;
    const num = function (v) { const n = parseFloat(v); return isFinite(n) ? n : 0; };
    const inlinePx = function (el, prop) {
        const m = new RegExp('(?:^|;)\\s*' + prop + '\\s*:\\s*([\\d.]+)px', 'i').exec(el.getAttribute('style') || '');
        return m ? parseFloat(m[1]) : 0;
    };
    // 1) list boxes whose inline padding is a placeholder for rows that are not mounted
    const boxes = [];
    const cand = document.querySelectorAll('[style*="padding-top"],[style*="padding-bottom"]');
    for (let i = 0; i < cand.length && boxes.length < 8; i++) {
        const el = cand[i];
        if (Math.max(inlinePx(el, 'padding-top'), inlinePx(el, 'padding-bottom')) < minPx) continue;
        if (el.childElementCount < 1 || !el.getClientRects().length) continue;
        boxes.push(el);
    }
    const absBoxes = [];
{
    // boxes with a big inline height whose rows are all position:absolute and cover only a part of it (patch MhtFillLists)
    const hc = document.querySelectorAll('[style*="height"]');
    for (let i = 0; i < hc.length && boxes.length < 8; i++) {
        const el = hc[i];
        if (boxes.indexOf(el) >= 0 || inlinePx(el, 'height') < minPx || !el.childElementCount || !el.getClientRects().length) continue;
        let n = 0, abs = 0, bottom = 0, minY = Infinity;
        for (let c = el.firstElementChild; c; c = c.nextElementSibling) {
            n++;
            if (getComputedStyle(c).position === 'absolute') abs++;
            const st = c.getAttribute('style') || '';
            const m = /translate(?:Y|3d)?\(\s*(?:[^,)]*,\s*)?(-?[\d.]+)px/i.exec(st) || /(?:^|;)\s*top\s*:\s*(-?[\d.]+)px/i.exec(st);
            bottom = Math.max(bottom, (m ? parseFloat(m[1]) : 0) + (c.offsetHeight || 0)); minY = Math.min(minY, (m ? parseFloat(m[1]) : 0));
        }
        if (n && abs === n && (inlinePx(el, 'height') - bottom >= 400 || minY >= 400)) { boxes.push(el); absBoxes.push(el); }
    }
}
const fallbackOn = arguments.length > 2 ? !!arguments[2] : true;
const ghostBoxes = [];
const sy0 = Math.round(W.scrollY || se.scrollTop || 0);
rep.scrollY = sy0;
let quick = false;
{
    // empty boxes with an inline height that stand where rows were unmounted (patch MhtScrollTop)
    const gc = document.querySelectorAll('[style*="height"]');
    const byParent = new Map();
    for (let i = 0; i < gc.length && i < 8000; i++) {
        const el = gc[i];
        if (el.firstElementChild || (el.textContent || '').trim() || !el.getClientRects().length) continue;
        if (Math.max(inlinePx(el, 'height'), inlinePx(el, 'min-height')) < 120) continue;
        const p = el.parentElement;
        if (!p || boxes.indexOf(p) >= 0) continue;
        byParent.set(p, (byParent.get(p) || 0) + 1);
    }
    byParent.forEach(function (n, p) {
        if (boxes.length >= 8) return;
        if (n >= 2 || (n >= 1 && p.childElementCount >= 3)) { boxes.push(p); ghostBoxes.push(p); }
    });
    rep.ghosts = ghostBoxes.length;
}
if (!boxes.length && fallbackOn && sy0 > 200) { boxes.push(document.body); ghostBoxes.push(document.body); quick = true; rep.fallback = true; }
// the page reports its coordinates as if it was not scrolled
const shiftRects = function () {
    const EP = Element.prototype;
    const origB = EP.getBoundingClientRect;
    const origC = EP.getClientRects;
    const mk = function (r) { return new DOMRect(r.left, r.top + sy0, r.width, r.height); };
    EP.getBoundingClientRect = function () { return mk(origB.call(this)); };
    EP.getClientRects = function () {
        const l = origC.call(this);
        const out = [];
        for (let i = 0; i < l.length; i++) out.push(mk(l[i]));
        out.item = function (i) { return out[i] || null; };
        return out;
    };
    undo.push(function () { EP.getBoundingClientRect = origB; EP.getClientRects = origC; });
    rep.rectShift = sy0;
};
if (!boxes.length) { rep.skipped = 'no spacer'; return rep; }
    // a box inside its own scroll box is not driven by the window: not touched here
    const inOwnScroller = function (box) {
        for (let p = box.parentElement; p && p !== document.documentElement && p !== document.body; p = p.parentElement) {
            const oy = getComputedStyle(p).overflowY;
            if ((oy === 'auto' || oy === 'scroll' || oy === 'overlay') && p.scrollHeight > p.clientHeight + 1) return true;
        }
        return false;
    };
    const live = boxes.filter(function (b) { return !inOwnScroller(b); });
    if (!live.length) { rep.skipped = 'own scroller'; return rep; }
    const padOf = function (box) {
        const cs = getComputedStyle(box);
        return num(cs.paddingTop) + num(cs.paddingBottom);
    };
    const rowsNow = function () { let n = 0; live.forEach(function (b) { n += b.childElementCount; }); return n; };
    const padNow = function () { let n = 0; live.forEach(function (b) { n += padOf(b); }); return Math.round(n); };
    rep.boxes = live.length;
    rep.rowsBefore = rowsNow();
    rep.padBefore = padNow();
    // 2) the scroll extent: the whole height of the scroll bar
    const extentNow = function () {
        return Math.ceil(Math.max(se.scrollHeight || 0, document.documentElement.scrollHeight || 0, document.body ? document.body.scrollHeight : 0));
    };
    const LIMIT = 400000;
    rep.extent = extentNow();
    let curH = Math.min(Math.max(rep.extent + 200, W.innerHeight), LIMIT);
    const needTop = live.some(function (b) { return inlinePx(b, 'padding-top') >= minPx || absBoxes.indexOf(b) >= 0 || ghostBoxes.indexOf(b) >= 0 || sy0 > 200; });
    // 3) the page reports a viewport as tall as the extent (and, when rows above the visible part are
    //    missing too, a scroll position at the top)
    const undo = [];
    const override = function (obj, name, getter) {
        if (!obj) return;
        let own = null;
        try { own = Object.getOwnPropertyDescriptor(obj, name) || null; } catch (e) { }
        try {
            Object.defineProperty(obj, name, { configurable: true, enumerable: own ? own.enumerable : false, get: getter });
            undo.push(function () { try { if (own) Object.defineProperty(obj, name, own); else delete obj[name]; } catch (e) { } });
        } catch (e) { }
    };
    const fire = function () {
        try { W.dispatchEvent(new Event('resize')); } catch (e) { }
        try { document.dispatchEvent(new Event('scroll', { bubbles: true })); } catch (e) { }
        try { if (W.visualViewport) { W.visualViewport.dispatchEvent(new Event('resize')); W.visualViewport.dispatchEvent(new Event('scroll')); } } catch (e) { }
    };
    const state = { done: false, timer: 0, restore: function () { } };
    state.restore = function () {
        if (state.done) return;
        state.done = true;
        clearTimeout(state.timer);
        for (let i = undo.length - 1; i >= 0; i--) undo[i]();
        try { if (W[KEY] === state) delete W[KEY]; } catch (e) { }
        fire();
    };
    // fail-safe: the real values come back even if the worker never calls the cleanup
    state.timer = setTimeout(state.restore, 90000);
    W[KEY] = state;
    override(W, 'innerHeight', function () { return curH; });
    override(document.documentElement, 'clientHeight', function () { return curH; });
    override(W.visualViewport, 'height', function () { return curH; });
    if (needTop) {
        override(W, 'scrollY', function () { return 0; });
        override(W, 'pageYOffset', function () { return 0; });
        override(se, 'scrollTop', function () { return 0; }); if (sy0 > 0) shiftRects();
    }
    // 4) wait until the site has mounted the rows (and the pictures of the rows are loaded)
    const sig = function () { let d = 0; live.forEach(function (b) { d += b.getElementsByTagName('*').length; }); return rowsNow() + ':' + padNow() + ':' + d; };
    const pending = function () { if (quick) return 0;
        let n = 0;
        live.forEach(function (b) {
            b.querySelectorAll('img').forEach(function (im) { if (im.getAttribute('src') && !im.complete) n++; });
        });
        return n;
    };
    const first = sig();
    const t0 = Date.now();
    let last = first;
    let same = 0;
    let tick = 0;
    try {
        fire();
        while (Date.now() - t0 < (quick ? Math.min(maxMs, 4000) : maxMs)) { await sleep(150);
            tick++;
            const ext = extentNow();
            if (ext + 200 > curH + 100 && ext + 200 < (typeof rep !== 'undefined' && rep && rep.extent ? Math.min(LIMIT, Math.round(rep.extent * 1.2) + 1000) : LIMIT)) { curH = ext + 200; fire(); }
            else if (tick % 4 === 0 && same < 4) fire();
            const s = sig();
            if (s === last) same++; else { same = 0; last = s; }
            // nothing changed at all: give the site a bit more time (and two more events) before giving up
            if (same >= (quick ? 4 : (last === first ? 10 : 5)) && pending() === 0) break;
        }
    } catch (e) {
        state.restore();
        throw e;
    }
    rep.rowsAfter = rowsNow();
    rep.padAfter = padNow();
    rep.viewport = curH;
    rep.ms = Date.now() - t0;
    rep.mounted = rep.rowsAfter > rep.rowsBefore;
    return rep;
}
// Runs inside the page (in the MAIN world): puts the real viewport values back
function mhtExpandSpacersCleanupInPage() {
    const s = (window)['__saveAsMhtSpacers'];
    if (s && s.restore) s.restore();
}
async function mhtExpandSpacers(tabId) {
    if (!MHT_VIRTUAL_SPACERS) return;
    try {
        const r = await chrome.scripting.executeScript({
            target: { tabId: tabId },
            world: 'MAIN',
            func: mhtExpandSpacersInPage,
            args: [MHT_SPACERS_MIN_PX, MHT_SPACERS_MAX_MS, MHT_SCROLLTOP_FALLBACK],
        });
        const res = r && r[0] && r[0].result;
        if (res && (res.boxes || res.scrollY > 0)) console.log('SaveAsMHT: virtual spacers:', JSON.stringify(res));
    } catch (e) {
        console.warn('SaveAsMHT: virtual spacers expansion failed', e);
    }
}
async function mhtExpandSpacersCleanup(tabId) {
    if (!MHT_VIRTUAL_SPACERS) return;
    try {
        await chrome.scripting.executeScript({ target: { tabId: tabId }, world: 'MAIN', func: mhtExpandSpacersCleanupInPage });
    } catch (e) { }
}
// === END MhtVirtualSpacers ===
// === MHT scroll top (patch MhtScrollTop) ===
// The page is saved as if it was scrolled to the very top, wherever the scroll bar is now (nothing is scrolled):
//  - empty "ghost" cells (an empty box with an inline height) that stand where the site unmounted the rows are recognised as a virtual list
//  - the page reports its coordinates as if it was not scrolled: getBoundingClientRect / getClientRects get the real scroll offset added
//    (sites that decide by the position of an element on the screen, not by window.scrollY, mount the rows above too)
//  - a scrolled page where nothing else was recognised is still tried for a moment (MHT_SCROLLTOP_FALLBACK)
// The lower limit is the same as before: the whole scroll extent that is loaded now.
const MHT_SCROLLTOP_FALLBACK = true;
// === MHT fill lists (patch MhtFillLists) ===
// (version 3: width of the scroll box is kept, the sentinel is hidden, one pass per scroll box, screenshot while working,
//  cards that the site fills only while they are visible (IntersectionObserver) are filled too;
//  speed tweaks: shorter polling, at most 8 s per scroll box, the second capture is off by default;
//  version 4: a list that lacks rows at its START (the page is scrolled down) is found and filled too)
// 1) Virtual lists that live in the page's own scroll box. Example: civitai.red keeps the gallery in a box
//    with an inline height of tens of thousands of pixels and mounts only the few rows that are near the
//    visible part (absolutely positioned rows, translateY). Nothing is scrolled: the worker finds every
//    such box (inline height, all rows absolute, the mounted rows cover only a part of the height), makes
//    the scroll box as tall as its content (the site's own ResizeObserver mounts the rows), copies the rows,
//    puts the scroll box back and writes the copies into the DOM only for the time of the capture.
//    (Windows that scroll the whole document are handled by patch MhtVirtualSpacers, which now also knows
//    this kind of box.)
// 2) The page is given time to settle right before the capture (carousels and other components that mount
//    their content after the styles / layout changed) and the capture is verified: when the live page shows
//    images that are not in the saved HTML, the capture is repeated (MHT_RECAPTURE_MAX times at most).
// Set a constant to false to switch the feature off.
const MHT_FILL_LISTS = true;
const MHT_FILL_LISTS_MIN_PX = 300;
const MHT_SETTLE = true;
const MHT_SETTLE_QUIET_MS = 350;
const MHT_SETTLE_MAX_MS = 2500;
const MHT_RECAPTURE = false;
const MHT_RECAPTURE_MAX = 1;
// Runs inside the page. detectOnly = true: only count the virtual lists that need filling.
async function mhtExpandAbsListsInPage(minPx, shot, detectOnly, holdMs) {
    const INJ = 'data-save-as-mht-injected';
    const SAVED = 'data-save-as-mht-vl-style';
    const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
    const styleOf = function (el) { return el.getAttribute('style') || ''; };
    const inlinePx = function (el, prop) {
        const m = new RegExp('(?:^|;)\\s*' + prop + '\\s*:\\s*(-?[\\d.]+)px', 'i').exec(styleOf(el));
        return m ? parseFloat(m[1]) : 0;
    };
    const yOf = function (el) {
        const s = styleOf(el);
        let y = 0;
        let m = /translate(?:Y|3d)?\(\s*(?:[^,)]*,\s*)?(-?[\d.]+)px/i.exec(s);
        if (m) y += parseFloat(m[1]);
        m = /(?:^|;)\s*top\s*:\s*(-?[\d.]+)px/i.exec(s);
        if (m) y += parseFloat(m[1]);
        return y;
    };
    const xOf = function (el) {
        const s = styleOf(el);
        let x = 0;
        let m = /translate(?:X|3d)?\(\s*(-?[\d.]+)px/i.exec(s);
        if (m) x += parseFloat(m[1]);
        m = /(?:^|;)\s*left\s*:\s*(-?[\d.]+)px/i.exec(s);
        if (m) x += parseFloat(m[1]);
        return x;
    };
    const keyOf = function (el) { return Math.round(xOf(el)) + ':' + Math.round(yOf(el)); };
    const rowsOf = function (box) {
        return Array.prototype.filter.call(box.children, function (el) { return !el.hasAttribute(INJ); });
    };
    const rec = function (el, withNode) {
        return { key: keyOf(el), node: withNode ? el.cloneNode(true) : null, x: xOf(el), y: yOf(el), w: el.offsetWidth || 0, h: el.offsetHeight || 0 };
    };
    const overlaps = function (a, c) {
        const ix = Math.min(a.x + a.w, c.x + c.w) - Math.max(a.x, c.x);
        const iy = Math.min(a.y + a.h, c.y + c.h) - Math.max(a.y, c.y);
        return ix > 0 && iy > 0 && ix * iy > 0.3 * Math.min(a.w * a.h, c.w * c.h);
    };
    const findScroller = function (box) {
        for (let p = box.parentElement; p && p !== document.documentElement && p !== document.body; p = p.parentElement) {
            const oy = getComputedStyle(p).overflowY;
            if ((oy === 'auto' || oy === 'scroll' || oy === 'overlay') && p.scrollHeight > p.clientHeight + 1) return p;
        }
        return null;
    };
    const isPopulated = function (el) {
        return !!el.querySelector('img,svg,video,canvas,picture') || (el.textContent || '').trim() !== '';
    };
    // 1) boxes: big inline height, every child absolutely positioned, the mounted rows cover only a part of the height
    const boxes = [];
    const diag = [];
    const cand = document.querySelectorAll('[style*="height"]');
    for (let i = 0; i < cand.length && boxes.length < 12; i++) {
        const el = cand[i];
        const h = inlinePx(el, 'height');
        if (h < minPx || el.hasAttribute(INJ) || !el.getClientRects().length) continue;
        const kids = rowsOf(el);
        if (!kids.length) {
            // no row is mounted at all (the list is far from the visible part): a tall "position: relative" box with no content
            if (h >= 1500 && /(?:^|;)\s*position\s*:\s*relative/i.test(styleOf(el)) && el.offsetWidth > 0 && !el.childNodes.length) boxes.push(el);
            continue;
        }
        if (kids[0].hasAttribute('data-plane-row')) continue;
        let abs = 0;
        let bottom = 0;
        let minY = Infinity;
        kids.forEach(function (c) {
            if (getComputedStyle(c).position === 'absolute') abs++;
            bottom = Math.max(bottom, yOf(c) + (c.offsetHeight || 0));
            minY = Math.min(minY, yOf(c));
        });
        // rows are missing at the end of the list (the page is at its top) or at its start (the page is scrolled down)
        if (abs !== kids.length || (h - bottom < 400 && minY < 400)) {
            if (diag.length < 6) diag.push({ h: h, kids: kids.length, abs: abs, minY: Math.round(minY), bottom: Math.round(bottom) });
            continue;
        }
        boxes.push(el);
    }
    // 2) empty "shells" (a box with an inline aspect-ratio and an empty container inside): the site fills them
    //    only while they are visible (cards of carousels and feeds)
    const shells = [];
    const sc2 = document.querySelectorAll('[style*="aspect-ratio"]');
    for (let i = 0; i < sc2.length && shells.length < 400; i++) {
        const el = sc2[i];
        if (el.hasAttribute(INJ) || !el.childElementCount || !el.getClientRects().length || isPopulated(el)) continue;
        if (boxes.some(function (b) { return b.contains(el); })) continue;
        if (el.closest('[' + INJ + ']')) continue;
        shells.push(el);
    }
    // 3) everything that shares a scroll box is filled together, in one pass
    const groups = [];
    const groupOf = function (anchor) {
        const sc = findScroller(anchor);
        if (!sc) return null;
        let g = null;
        groups.forEach(function (x) { if (x.scroller === sc) g = x; });
        if (!g) { g = { scroller: sc, boxes: [], shells: [] }; groups.push(g); }
        return g;
    };
    boxes.forEach(function (box) { const g = groupOf(box); if (g) g.boxes.push(box); });
    shells.forEach(function (el) { const g = groupOf(el); if (g) g.shells.push(el); });
    if (detectOnly) return { n: groups.length, diag: diag };
    const report = [];
    for (let gi = 0; gi < groups.length; gi++) {
        const scroller = groups[gi].scroller;
        const gb = groups[gi].boxes;
        const gs = groups[gi].shells;
        const info = { boxes: gb.length, shells: gs.length, shellsPopulated: 0, shellsFilled: 0, rowsBefore: gb.map(function (b) { return rowsOf(b).length; }), rowsExpanded: [], copied: 0, injected: 0, covered: false, widthBefore: scroller.clientWidth, widthDuring: scroller.clientWidth, hidden: 0, ms: 0 };
        report.push(info);
        const t0 = Date.now();
        const top0 = scroller.scrollTop;
        const left0 = scroller.scrollLeft;
        const total = function (box) { return inlinePx(box, 'height') || box.offsetHeight || 0; };
        const needNow = function () {
            let need = 0;
            const st = scroller.getBoundingClientRect().top;
            gb.forEach(function (box) {
                const r = box.getBoundingClientRect();
                need = Math.max(need, r.bottom - st + scroller.scrollTop, r.top - st + scroller.scrollTop + total(box));
            });
            return Math.ceil(need) + 600;
        };
        const coveredBox = function (box) {
            let bottom = 0;
            let minY = Infinity;
            rowsOf(box).forEach(function (el) { bottom = Math.max(bottom, yOf(el) + el.offsetHeight); minY = Math.min(minY, yOf(el)); });
            return bottom >= total(box) - 500 && minY <= 500;
        };
        const covered = function () { return gb.every(coveredBox); };
        const countSig = function () {
            let n = 0;
            gb.forEach(function (box) { n += rowsOf(box).length * 1000 + box.getElementsByTagName('img').length + total(box); });
            gs.forEach(function (el) { if (isPopulated(el)) n += 7; });
            return n;
        };
        // the picture the user was looking at stays on the screen while the layout is changed
        let overlay = null;
        if (shot) {
            await new Promise(function (r) { const im = new Image(); im.onload = r; im.onerror = r; im.src = shot; });
            overlay = document.createElement('div');
            overlay.setAttribute(INJ, '1');
            overlay.style.cssText = 'all:initial!important;position:fixed!important;left:0!important;top:0!important;width:100vw!important;height:100vh!important;z-index:2147483646!important;pointer-events:none!important;background:#000 url("' + shot + '") 0 0/100% 100% no-repeat!important';
            document.documentElement.appendChild(overlay);
            await sleep(60);
        }
        const hiddenEls = [];
        const shellSnap = [];
        const setH = function (n) { scroller.style.setProperty('height', Math.min(Math.ceil(n), 400000) + 'px', 'important'); };
        const early = gb.map(function () { return []; });
        const seen = gb.map(function () { return {}; });
        let final = gb.map(function () { return []; });
        const restoreAll = function () {
            const v = scroller.getAttribute(SAVED);
            if (v !== null) {
                if (v.charAt(0) === 'S') scroller.setAttribute('style', v.slice(1)); else scroller.removeAttribute('style');
                scroller.removeAttribute(SAVED);
            }
            hiddenEls.forEach(function (h) {
                if (h.prev === null) h.el.removeAttribute('style'); else h.el.setAttribute('style', h.prev);
                h.el.removeAttribute(SAVED);
            });
            hiddenEls.length = 0;
            scroller.scrollTop = top0;
            scroller.scrollLeft = left0;
        };
        try {
            // 3) what follows the lists (the "load more" sentinel, the footer) is hidden for a moment:
            //    otherwise the sentinel sees the tall scroll box and the site loads the next page
            const anchors = gb.concat(gs);
            const sources = gb.slice();
            if (gs.length) {
                const lastShell = gs[gs.length - 1];
                if (!gb.length || (gb[gb.length - 1].compareDocumentPosition(lastShell) & 4)) sources.push(lastShell);
            }
            sources.forEach(function (src) {
                for (let a = src.parentElement; a && a !== scroller; a = a.parentElement) {
                    for (let s = a.nextElementSibling; s; s = s.nextElementSibling) {
                        if (s.hasAttribute(INJ) || s.hasAttribute(SAVED) || anchors.some(function (b) { return s.contains(b); })) continue;
                        const prev = s.getAttribute('style');
                        s.setAttribute(SAVED, prev === null ? 'N' : 'S' + prev);
                        s.style.setProperty('display', 'none', 'important');
                        hiddenEls.push({ el: s, prev: prev });
                    }
                }
            });
            info.hidden = hiddenEls.length;
            // 4) the scroll box becomes as tall as the lists: the site mounts every row by itself.
            //    The width must not change (the site lays the columns out by it), so the scroll bar stays.
            const prevStyle = scroller.getAttribute('style');
            scroller.setAttribute(SAVED, prevStyle === null ? 'N' : 'S' + prevStyle);
            scroller.style.setProperty('max-height', 'none', 'important');
            scroller.style.setProperty('min-height', '0', 'important');
            scroller.style.setProperty('overflow-y', 'scroll', 'important');
            const par = scroller.parentElement;
            if (par) {
                const ps = getComputedStyle(par);
                if (/flex/.test(ps.display) && /column/.test(ps.flexDirection)) scroller.style.setProperty('flex', 'none', 'important');
            }
            let cur = Math.max(scroller.scrollHeight + 600, needNow());
            setH(cur);
            let last = -1;
            let same = 0;
            for (let t = 0; t < 150 && Date.now() - t0 < 8000 && !(same >= 5 && covered()); t++) {
                await sleep(70);
                const want = needNow();
                if (want > cur) { cur = want; setH(cur); }
                gb.forEach(function (box, bi) {
                    rowsOf(box).forEach(function (el) {
                        const k = keyOf(el);
                        if (!seen[bi][k]) { seen[bi][k] = 1; early[bi].push(rec(el, true)); }
                    });
                });
                info.widthDuring = scroller.clientWidth;
                const sig = countSig();
                if (sig === last) same++; else { same = 0; last = sig; }
            }
            // (patch MhtFillCarousels) every row is mounted now. The copies made below can not be pressed in the saved page, so the
            // worker walks through the carousels of the rows right now (mhtFillHeldCarousels) and then lets the list go.
            // When the worker stops beating for holdMs, the list is let go anyway.
            if (holdMs > 0) {
                const H = { state: 'held', n: gi + 1, release: false, beat: Date.now() };
                window.__saveAsMhtFillHold = H;
                const h0 = Date.now();
                try { while (!H.release && Date.now() - H.beat < holdMs) await sleep(100); } finally { H.state = 'done'; }
                info.held = Date.now() - h0;
            }
            gs.forEach(function (el) {
                if (el.isConnected && isPopulated(el)) shellSnap.push({ el: el, kids: Array.prototype.map.call(el.childNodes, function (n) { return n.cloneNode(true); }) });
            });
            info.shellsPopulated = shellSnap.length;
            final = gb.map(function (box) { return rowsOf(box).map(function (el) { return rec(el, true); }); });
            info.rowsExpanded = final.map(function (f) { return f.length; });
            info.covered = covered();
        } finally {
            restoreAll();
        }
        // 5) rows seen only before the final state are kept when they do not overlap
        const keeps = gb.map(function (box, bi) {
            const keep = final[bi].slice();
            early[bi].forEach(function (e) {
                if (!keep.some(function (f) { return f.key === e.key || overlaps(f, e); })) keep.push(e);
            });
            return keep;
        });
        info.copied = keeps.reduce(function (n, k) { return n + k.length; }, 0);
        // 6) wait until the site drops the rows that are far from the visible part again
        let last2 = -1;
        let same2 = 0;
        for (let t = 0; t < 20 && same2 < 3; t++) {
            await sleep(70);
            let n = 0;
            gb.forEach(function (box) { n += rowsOf(box).length; });
            if (n === last2) same2++; else { same2 = 0; last2 = n; }
        }
        // 7) put back the copies of the rows that are not in the DOM now (removed right after the capture)
        gb.forEach(function (box, bi) {
            const sib = rowsOf(box);
            const present = sib.map(function (el) { return rec(el, false); });
            keeps[bi].forEach(function (it) {
                if (present.some(function (p) { return p.key === it.key || overlaps(p, it); })) return;
                const node = it.node;
                node.setAttribute(INJ, '1');
                let ref = null;
                for (let i = 0; i < sib.length; i++) {
                    if (yOf(sib[i]) > it.y) { ref = sib[i]; break; }
                }
                box.insertBefore(node, ref);
                info.injected++;
            });
        });
        // 8) shells that are empty again get the content they had while they were visible (removed right after the capture;
        //    the empty original children are only hidden, the site's own nodes are never removed)
        shellSnap.forEach(function (it) {
            const el = it.el;
            if (!el.isConnected || isPopulated(el)) return;
            Array.prototype.slice.call(el.children).forEach(function (c) {
                if (c.hasAttribute(INJ) || c.hasAttribute(SAVED)) return;
                const prev = c.getAttribute('style');
                c.setAttribute(SAVED, prev === null ? 'N' : 'S' + prev);
                c.style.setProperty('display', 'none', 'important');
            });
            it.kids.forEach(function (k) {
                if (k.nodeType !== 1) return;
                k.setAttribute(INJ, '1');
                el.appendChild(k);
            });
            info.shellsFilled++;
        });
        await sleep(100);
        if (overlay) overlay.remove();
        info.ms = Date.now() - t0;
    }
    return report;
}
async function mhtExpandAbsLists(tabId) {
    if (!MHT_FILL_LISTS) return;
    try {
        const d = await chrome.scripting.executeScript({
            target: { tabId: tabId },
            func: mhtExpandAbsListsInPage,
            args: [MHT_FILL_LISTS_MIN_PX, '', true],
        });
        const det = d && d[0] && d[0].result;
        if (det && !det.n && det.diag && det.diag.length) console.log('SaveAsMHT: fill lists - tall boxes that were not taken:', JSON.stringify(det.diag));
        if (!det || !det.n) return;
        let shot = '';
        try {
            const tab = await chrome.tabs.get(tabId);
            shot = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 100 });
        } catch (e) { shot = ''; }
        // (patch MhtFillCarousels) the carousels of the rows are walked through while every row is mounted
        const hold = MHT_CAROUSEL && MHT_FILL_CAROUSELS;
        const job = chrome.scripting.executeScript({
            target: { tabId: tabId },
            func: mhtExpandAbsListsInPage,
            args: [MHT_FILL_LISTS_MIN_PX, shot, false, hold ? MHT_FILL_CAROUSELS_BEAT_MS : 0],
        });
        if (hold) await mhtFillHeldCarousels(tabId, job);
        const r = await job;
        const res = r && r[0] && r[0].result;
        if (res && res.length) console.log('SaveAsMHT: fill lists:', JSON.stringify(res));
    } catch (e) {
        console.warn('SaveAsMHT: filling virtual lists failed', e);
    }
}
// === MHT fill carousels (patch MhtFillCarousels) ===
// Why the carousels lower on the page did not work: fill lists (patch MhtFillLists) makes a virtual list mount all its rows for a
// moment, copies them and puts the copies back after the site has unmounted the rows again. The carousel step came later and found
// only copies there: a copy has no script, its arrows do nothing (they were refused as "not safe": inside an injected copy).
// Now the list is held while every row is mounted and the carousel step walks through the rows at that moment. The block of every
// saved carousel gets a mark (data-save-as-mht-car-k) that the copy of its row keeps: mhtCarouselApplyInPage writes the states
// into the copy. The page lets the list go by itself when the worker stops beating (MHT_FILL_CAROUSELS_BEAT_MS).
// Set MHT_FILL_CAROUSELS to false to switch it off.
const MHT_FILL_CAROUSELS = true;
const MHT_FILL_CAROUSELS_BEAT_MS = 30000;
// Runs inside the page (isolated world, like fill lists): 0 = read the state, 1 = the worker is still busy, 2 = let the list go
function mhtFillHoldInPage(op) {
    const h = window.__saveAsMhtFillHold;
    if (!h) return '';
    if (op === 1) h.beat = Date.now();
    if (op === 2) h.release = true;
    return h.state + ':' + h.n;
}
async function mhtFillHeldCarousels(tabId, job) {
    const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
    const call = async function (op) {
        try {
            const r = await chrome.scripting.executeScript({ target: { tabId: tabId }, func: mhtFillHoldInPage, args: [op] });
            return (r && r[0] && r[0].result) || '';
        } catch (e) { return ''; }
    };
    let over = false;
    job.then(function () { over = true; }, function () { over = true; });
    let last = '';
    while (!over) {
        await sleep(100);
        if (over) break;
        const st = await call(0);
        if (st.indexOf('held:') !== 0 || st === last) continue;
        last = st;
        let busy = true;
        (async function () { while (busy) { await sleep(3000); if (busy) await call(1); } })();
        try {
            console.log('SaveAsMHT: every row of the list is mounted, its carousels are walked through now (' + st + ')');
            await mhtCarouselCollect(tabId);
        } catch (e) {
            console.warn('SaveAsMHT: carousels of the mounted rows failed', e);
        } finally {
            busy = false;
            await call(2);
        }
    }
}
// === END MhtFillCarousels ===
// Runs inside the page: waits until no element is added to / removed from the DOM for quietMs
// (and the temporary stylesheets of patch MhtShadowStyles are applied), at most maxMs
async function mhtSettleDomInPage(quietMs, maxMs) {
    const rep = { waited: 0, mutations: 0 };
    const t0 = Date.now();
    let last = Date.now();
    const ours = function (n) {
        return n.hasAttribute('data-save-as-mht-injected') || n.hasAttribute('data-save-as-mht-sr') ||
            (n.id || '').indexOf('__save_as_mht') === 0;
    };
    const mo = new MutationObserver(function (list) {
        for (let i = 0; i < list.length; i++) {
            if (list[i].type !== 'childList') continue;
            const nodes = Array.prototype.slice.call(list[i].addedNodes).concat(Array.prototype.slice.call(list[i].removedNodes));
            for (let k = 0; k < nodes.length; k++) {
                if (nodes[k].nodeType === 1 && !ours(nodes[k])) { last = Date.now(); rep.mutations++; return; }
            }
        }
    });
    mo.observe(document.documentElement, { childList: true, subtree: true });
    const linksPending = function () {
        let n = 0;
        document.querySelectorAll('link[data-save-as-mht-sr]').forEach(function (l) { if (!l.sheet) n++; });
        return n;
    };
    try {
        while (Date.now() - t0 < maxMs) {
            await new Promise(function (r) { setTimeout(r, 100); });
            if (Date.now() - last >= quietMs && linksPending() === 0) break;
        }
    } finally {
        mo.disconnect();
    }
    rep.waited = Date.now() - t0;
    return rep;
}
async function mhtSettleDom(tabId) {
    if (!MHT_SETTLE) return;
    try {
        const r = await chrome.scripting.executeScript({
            target: { tabId: tabId },
            func: mhtSettleDomInPage,
            args: [MHT_SETTLE_QUIET_MS, MHT_SETTLE_MAX_MS],
        });
        const res = r && r[0] && r[0].result;
        if (res) console.log('SaveAsMHT: page settled:', JSON.stringify(res));
    } catch (e) {
        console.warn('SaveAsMHT: waiting for the page failed', e);
    }
}
// Runs inside the page: addresses of the images that the page shows now
function mhtLiveImageUrlsInPage() {
    const out = [];
    const seen = {};
    const walk = function (root) {
        root.querySelectorAll('*').forEach(function (el) {
            if (el.tagName === 'IMG' && el.getClientRects().length) {
                const b = el.getBoundingClientRect();
                const u = el.src || el.currentSrc;
                if (b.width * b.height >= 16 && u && /^https?:/i.test(u)) {
                    const k = u.split('#')[0];
                    if (!seen[k]) { seen[k] = 1; out.push(k); }
                }
            }
            let sr = null;
            try {
                sr = (chrome.dom && chrome.dom.openOrClosedShadowRoot) ? chrome.dom.openOrClosedShadowRoot(el) : el.shadowRoot;
            } catch (ex) { sr = el.shadowRoot; }
            if (sr) walk(sr);
        });
    };
    walk(document);
    return out;
}
// How many images that the live page shows are not referenced by the HTML of the finished capture
async function mhtCountMissingImages(tabId, dataUrl) {
    try {
        const head = dataUrl.indexOf(',') + 1;
        const text = atob(dataUrl.slice(head, head + 24 * 1024 * 1024));
        const info = mhtListParts(text);
        if (!info) return 0;
        let html = '';
        info.parts.forEach(function (p) { if (/^text\/html/.test(p.type)) html += mhtDecodeText(p) + '\n'; });
        const inj = await chrome.scripting.executeScript({ target: { tabId: tabId }, func: mhtLiveImageUrlsInPage });
        const urls = (inj && inj[0] && inj[0].result) || [];
        let miss = 0;
        urls.forEach(function (u) {
            let dec = u;
            try { dec = decodeURI(u); } catch (e) { }
            const has = function (s) { return html.indexOf(s) >= 0 || html.indexOf(s.replace(/&/g, '&amp;')) >= 0; };
            if (!has(u) && !has(dec)) miss++;
        });
        console.log('SaveAsMHT: images shown by the page:', urls.length, ', missing in the saved HTML:', miss);
        return miss;
    } catch (e) {
        console.warn('SaveAsMHT: capture check failed', e);
        return 0;
    }
}
async function mhtCaptureVerified(tabId, pageUrl) {
    let url = await captureTabToDataUrl(tabId, pageUrl);
    if (!MHT_RECAPTURE) return url;
    for (let i = 0; i < MHT_RECAPTURE_MAX; i++) {
        const miss = await mhtCountMissingImages(tabId, url);
        if (!miss) break;
        console.log('SaveAsMHT: the page changed during the capture, capturing again (' + (i + 1) + ')');
        await mhtSettleDom(tabId);
        url = await captureTabToDataUrl(tabId, pageUrl);
    }
    return url;
}
// === END MhtFillLists ===
// === MHT speed (patch MhtSpeed) ===
// Where the time goes: the worker itself needs only tens of milliseconds (JavaScript is single-threaded, there is nothing to
// split between threads); the time is spent waiting for the page and for the network. So:
//  - the in-page fallback that fetches images / fonts one by one (no time limit) now runs several requests at a time with limits
//  - the worker fetches up to MHT_IMG_CONCURRENCY images at once and stops starting new ones after MHT_IMG_BUDGET_MS
//  - srcset candidates of an <img> that has a src are not fetched (Chrome keeps only src in the .mht)
//  - children of <svg> are not asked for computed styles (thousands of icon paths)
//  - MHT_TIMINGS prints how long every step took (service worker console, line "SaveAsMHT: timings")
const MHT_TIMINGS = true;
const MHT_IMG_CONCURRENCY = 16;
const MHT_IMG_BUDGET_MS = 40000;
let mhtTickLast = 0;
let mhtTickLog = [];
function mhtTickReset() { mhtDiagLog.length = 0; mhtTickLast = Date.now(); mhtTickLog = []; }
function mhtTick(label) {
    const n = Date.now();
    mhtTickLog.push(label + ' ' + (n - mhtTickLast));
    mhtTickLast = n;
}
function mhtTickReport() {
    if (MHT_TIMINGS && mhtTickLog.length) console.log('SaveAsMHT: timings (ms):', mhtTickLog.join(', '));
    mhtTickLog = [];
}
// Runs inside the page: fetches several addresses at a time (limit), every request has its own time limit (perMs)
// and the whole job has one (totalMs). Same result as mhtFetchFontsInPage: [{ url, b64 }]
async function mhtFetchManyInPage(urls, maxOne, limit, perMs, totalMs) {
    const out = [];
    const t0 = Date.now();
    let next = 0;
    const run = async function () {
        while (next < urls.length && Date.now() - t0 < totalMs) {
            const u = urls[next++];
            const ctl = new AbortController();
            const timer = setTimeout(function () { ctl.abort(); }, perMs);
            try {
                const r = await fetch(u, { signal: ctl.signal });
                if (!r.ok) continue;
                const buf = await r.arrayBuffer();
                if (!buf.byteLength || buf.byteLength > maxOne) continue;
                const bytes = new Uint8Array(buf);
                let bin = '';
                for (let i = 0; i < bytes.length; i += 0x8000) {
                    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
                }
                out.push({ url: u, b64: btoa(bin) });
            } catch (e) { } finally { clearTimeout(timer); }
        }
    };
    const w = [];
    for (let k = 0; k < Math.min(limit, urls.length); k++) w.push(run());
    await Promise.all(w);
    return out;
}
// === END MhtSpeed ===
// === MHT child frames (patch MhtChildFrames) ===
// Why the mail on https://app.mail.ru was missing in the saved .mht: the page is a shell, and the mailbox lives in an
// <iframe> that has no src attribute (the site navigates it with a form target / location.replace). pageCapture saves
// the frame as a separate part of the .mht, but it writes the link "src=cid:..." only into an iframe that HAS a src,
// so the saved shell contained an empty iframe and the saved mailbox stayed an orphan part nobody showed.
// What this patch does (nothing is scrolled, nothing of the site is changed for good):
//  1) FRAME LINKS. Before the capture every child frame gets a temporary id on its <html>, and the parent marks the
//     <iframe> that holds that frame (the child posts one message to its parent; the parent compares event.source with
//     iframe.contentWindow, the message is swallowed in the capture phase, the page never sees it). After the capture
//     the saved HTML of the parent gets src="cid:..." of the saved frame for every marked iframe that lacks it, and
//     the temporary attributes are removed. Works for any depth and for cross-origin frames.
//  2) CHILD FRAMES GET THE SAME PREPARATION AS THE TOP PAGE: hidden elements are frozen (what an ad blocker hides stays
//     hidden), control colors are kept, absolutely positioned virtual lists are filled.
//  3) VIEWPORT-DRIVEN LISTS (every frame, also the top one). Lists made with react-virtualized / AutoSizer, react-window
//     and similar keep in the DOM only the rows near the visible part of their own scroll box: the box has a tall
//     inner container (the whole scroll extent), but only the rows around the viewport are mounted, the rest of the
//     extent is empty. The worker measures the extent (scrollHeight), makes the box and the elements that give it its
//     height as tall as the extent for a moment (the site's own resize observer mounts every row), copies the rows,
//     puts the sizes back and writes the copies into the DOM for the time of the capture. The live page is covered by
//     a picture of itself meanwhile, so nothing flickers. The scroll box stays a scroll box in the saved file.
//  (version 2: the lists are filled BEFORE the older list filler runs - that one used to copy only the rows at the top and
//   left the rest empty; MHT_VP_KEEP_WIDTH: the saved page keeps the width of the window it was saved in, so a narrower
//   window does not push an empty ad column over the scroll bar of a list whose width the site fixed in pixels)
//  (version 4: the red button says PROCESSING on the live page and ORIGINAL LINK only in the saved file; links to web addresses
//   open in a new tab in the saved file; the live page is watched during the capture; layers of lists are not made huge)
//  (version 3: a list counts as complete only when no part of its scroll extent is empty, not just its two ends; the site is
//   given time to load rows; if it still does not give some part, the scroll box is moved to that part under the picture of
//   the page (MHT_VP_SCROLL_HOLES); rows the site mounts again are not doubled; the list goes above overlapping columns)
// Set MHT_CHILD_FRAMES / MHT_FRAME_LINKS / MHT_VP_LISTS / MHT_VP_KEEP_WIDTH / MHT_VP_SCROLL_HOLES to false to switch a part off.
const MHT_CHILD_FRAMES = true;
const MHT_FRAME_LINKS = true;
const MHT_VP_LISTS = true;
const MHT_VP_MIN_GAP = 300;
const MHT_VP_MAX_MS = 15000;
const MHT_VP_SCROLL_HOLES = true;
// the red button of the live page says PROCESSING while the extension works; the saved file gets ORIGINAL LINK
const MHT_SOURCE_LINK_TEXT = true;
// every link to a web address opens in a new tab in the saved file (the saved page stays on the screen)
const MHT_LINKS_NEW_TAB = true;
// watches the live page during the capture: lists the errors the page raised and reloads the page if it lost its content
const MHT_GUARD = true;
const MHT_AUTO_RELOAD = true;
const MHT_VP_KEEP_WIDTH = true;
// Runs inside the page (every frame). pass 1: temporary id + listener, pass 2: the child tells its parent, pass 3: collect
function mhtFramesPassInPage(pass) {
    const KEY = '__saveAsMhtFrames';
    const A = 'data-save-as-mht-fid';
    const C = 'data-save-as-mht-child';
    const W = window;
    const isTop = W === W.top;
    const rep = { frame: location.href, top: isTop, marked: 0 };
    if (pass === 1) {
        try { const o = W[KEY]; if (o && o.l) W.removeEventListener('message', o.l, true); } catch (e) { }
        const st = { n: 0, fid: '', l: null };
        st.l = function (ev) {
            const d = ev && ev.data;
            if (!d || d.__saveAsMht !== 1 || typeof d.fid !== 'string') return;
            try { ev.stopImmediatePropagation(); } catch (e) { }
            const els = document.querySelectorAll('iframe,frame');
            for (let i = 0; i < els.length; i++) {
                let same = false;
                try { same = els[i].contentWindow === ev.source; } catch (e) { }
                if (same) { els[i].setAttribute(C, d.fid); st.n++; }
            }
        };
        W.addEventListener('message', st.l, true);
        if (!isTop) {
            st.fid = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
            document.documentElement.setAttribute(A, st.fid);
        }
        W[KEY] = st;
        return rep;
    }
    const s2 = W[KEY];
    if (!s2) return rep;
    if (pass === 2) {
        if (!isTop && s2.fid) {
            try { W.parent.postMessage({ __saveAsMht: 1, fid: s2.fid }, '*'); } catch (e) { }
        }
        return rep;
    }
    return new Promise(function (resolve) {
        setTimeout(function () { rep.marked = s2.n; resolve(rep); }, 80);
    });
}
// Runs inside the page (every frame): removes the temporary ids and the listener
function mhtFramesCleanupInPage() {
    const W = window;
    try {
        const o = W['__saveAsMhtFrames'];
        if (o && o.l) W.removeEventListener('message', o.l, true);
        delete W['__saveAsMhtFrames'];
    } catch (e) { }
    try { document.documentElement.removeAttribute('data-save-as-mht-fid'); } catch (e) { }
    try {
        document.querySelectorAll('[data-save-as-mht-vp]').forEach(function (el) { el.remove(); });
        const mw = document.getElementById('__save_as_mht_minw__');
        if (mw) mw.remove();
    } catch (e) { }
    try {
        document.querySelectorAll('[data-save-as-mht-child]').forEach(function (el) { el.removeAttribute('data-save-as-mht-child'); });
    } catch (e) { }
}
// Runs inside the page (top frame): a picture of the screen above the page while child frames are rearranged
function mhtShotOverlayInPage(shot, on) {
    const id = '__save_as_mht_shot__';
    const old = document.getElementById(id);
    if (old) old.remove();
    if (!on || !shot) return false;
    const d = document.createElement('div');
    d.id = id;
    d.setAttribute('data-save-as-mht-injected', '1');
    d.style.cssText = 'all:initial!important;position:fixed!important;left:0!important;top:0!important;width:100vw!important;height:100vh!important;z-index:2147483646!important;pointer-events:none!important;background:#000 url("' + shot + '") 0 0/100% 100% no-repeat!important';
    document.documentElement.appendChild(d);
    return true;
}
// Runs inside the page (any frame). detectOnly = true: only counts the lists that need filling.
async function mhtFillViewportListsInPage(detectOnly, minGap, maxMs, keepWidth, scrollHoles) {
    const INJ = 'data-save-as-mht-injected';
    const VP = 'data-save-as-mht-vp';
    const SAVED = 'data-save-as-mht-vl-style';
    const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
    // rows of a list: the children of the inner container that have a height (rows the worker added are rows too)
    const rowsOf = function (box) {
        return Array.prototype.filter.call(box.children, function (el) { return !el.hasAttribute(INJ) && el.offsetHeight > 0; });
    };
    const relPos = function (el, box) {
        const r = el.getBoundingClientRect();
        const b = box.getBoundingClientRect();
        return { x: Math.round(r.left - b.left), y: Math.round(r.top - b.top), w: Math.round(r.width), h: Math.round(r.height) };
    };
    // holes = parts of [0, total] that no row covers (the list is not complete while there is one)
    const holesOf = function (items, total) {
        const a = items.slice().sort(function (p, q) { return p.y - q.y; });
        const holes = [];
        let cur = 0;
        a.forEach(function (it) {
            if (it.y > cur + 6) holes.push([cur, it.y]);
            cur = Math.max(cur, it.y + it.h);
        });
        if (total - cur > 6) holes.push([cur, total]);
        return holes;
    };
    const mountedItems = function (box) {
        return rowsOf(box).map(function (el) { return relPos(el, box); });
    };
    // the element that spans the whole scroll extent and holds the mounted rows (the "inner container" of a virtual list)
    const boxOf = function (sc) {
        const ext = sc.scrollHeight;
        let best = null;
        const walk = function (el, d) {
            for (let c = el.firstElementChild; c; c = c.nextElementSibling) {
                if (c.hasAttribute(INJ)) continue;
                if (c.offsetHeight >= ext - 2 && c.childElementCount > 0) {
                    best = c;
                    if (d < 3) walk(c, d + 1);
                }
            }
        };
        walk(sc, 0);
        return best;
    };
    const found = [];
    const all = document.getElementsByTagName('*');
    const lim = Math.min(all.length, 60000);
    for (let i = 0; i < lim && found.length < 6; i++) {
        const sc = all[i];
        if (sc === document.documentElement || sc === document.body) continue;
        if (sc.clientHeight < 100 || sc.scrollHeight < sc.clientHeight + minGap) continue;
        const oy = getComputedStyle(sc).overflowY;
        if (oy !== 'auto' && oy !== 'scroll' && oy !== 'overlay') continue;
        if (!sc.getClientRects().length) continue;
        const box = boxOf(sc);
        if (!box || box.querySelector('[' + INJ + ']')) continue;
        const total = box.offsetHeight;
        if (holesOf(mountedItems(box), total).length === 0) continue;
        if (found.some(function (f) { return f.sc.contains(sc) || sc.contains(f.sc); })) continue;
        found.push({ sc: sc, box: box });
    }
    if (detectOnly) return { n: found.length };
    const report = [];
    for (let gi = 0; gi < found.length; gi++) {
        const sc = found[gi].sc;
        const box = found[gi].box;
        const info = { rowsBefore: rowsOf(box).length, rowsSeen: 0, injected: 0, holesExpand: -1, holesFinal: -1, steps: 0, chain: 0, ms: 0 };
        report.push(info);
        const t0 = Date.now();
        const top0 = sc.scrollTop;
        const left0 = sc.scrollLeft;
        let need = Math.min(Math.ceil(sc.scrollHeight) + 400, 300000);
        const chain = [sc];
        const ch0 = sc.clientHeight;
        for (let p = sc.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
            const h = p.clientHeight;
            if (h === 0) continue;
            if (Math.abs(h - ch0) <= 3) chain.push(p); else break;
        }
        info.chain = chain.length;
        const byKey = {};
        let seenCount = 0;
        const harvest = function () {
            rowsOf(box).forEach(function (el) {
                const p = relPos(el, box);
                const k = p.x + ':' + p.y;
                if (!byKey[k]) seenCount++;
                byKey[k] = { x: p.x, y: p.y, w: p.w, h: p.h, node: el.cloneNode(true) };
            });
        };
        const sigNow = function () {
            let n = 0;
            rowsOf(box).forEach(function (el) { n += (el.textContent || '').length + el.getElementsByTagName('*').length; });
            return n;
        };
        const setSizes = function (px) {
            chain.forEach(function (el) {
                el.style.setProperty('height', px + 'px', 'important');
                el.style.setProperty('min-height', px + 'px', 'important');
            });
        };
        const holesNow = function () {
            return holesOf(Object.keys(byKey).map(function (k) { return byKey[k]; }), box.offsetHeight);
        };
        const restoreSizes = function () {
            chain.forEach(function (el) {
                const v = el.getAttribute(SAVED);
                if (v === null) return;
                if (v.charAt(0) === 'S') el.setAttribute('style', v.slice(1)); else el.removeAttribute('style');
                el.removeAttribute(SAVED);
            });
        };
        // the rows stay in the order of the page: wait until the site has finished its own re-rendering
        const settle = async function (minPolls, maxPolls) {
            let last = -1;
            let same = 0;
            for (let t = 0; t < maxPolls; t++) {
                await sleep(70);
                const n = rowsOf(box).length;
                if (n === last) same++; else { same = 0; last = n; }
                if (t >= minPolls && same >= 4) break;
            }
        };
        try {
            // phase 1: the box and the elements that give it its height are as tall as its content, the site mounts every row itself
            chain.forEach(function (el) {
                const prev = el.getAttribute('style');
                el.setAttribute(SAVED, prev === null ? 'N' : 'S' + prev);
                el.style.setProperty('height', need + 'px', 'important');
                el.style.setProperty('min-height', need + 'px', 'important');
                el.style.setProperty('max-height', 'none', 'important');
                el.style.setProperty('flex', 'none', 'important');
                // a layer as tall as the whole list would be very heavy for the graphics card
                el.style.setProperty('will-change', 'auto', 'important');
            });
            // the scroll bar stays, so the width of the rows does not change
            sc.style.setProperty('overflow-y', 'scroll', 'important');
            const first = rowsOf(box).length;
            let lastSeen = -1;
            let lastSig = -1;
            let quiet = 0;
            for (let t = 0; t < 400 && Date.now() - t0 < maxMs; t++) {
                await sleep(70);
                harvest();
                // the height of the box grows while the site measures the rows it has not seen yet: the viewport follows it
                const tot = box.offsetHeight;
                if (tot + 400 > need && need < 300000) {
                    need = Math.min(tot + 400, 300000);
                    setSizes(need);
                    quiet = 0;
                }
                const sg = sigNow();
                if (seenCount === lastSeen && sg === lastSig) quiet++; else { quiet = 0; lastSeen = seenCount; lastSig = sg; }
                const holes = holesNow();
                if (holes.length === 0 && quiet >= 9) break;
                // rows keep coming (the site loads them), give it time; nothing new for 2.5 s means it will not come
                if (quiet >= 36) break;
                if (seenCount <= first && t >= 14) break;
            }
            harvest();
            info.holesExpand = holesNow().length;
        } finally {
            restoreSizes();
            sc.scrollTop = top0;
            sc.scrollLeft = left0;
            // the site measures its boxes again (a list of the AutoSizer kind may miss the shrinking)
            try { window.dispatchEvent(new Event('resize')); } catch (e) { }
        }
        await settle(6, 40);
        harvest();
        // phase 2: the site did not give some parts, the scroll box is moved to them (it is covered by the picture of the page)
        if (scrollHoles && holesNow().length > 0) {
            const giveUp = {};
            for (let step = 0; step < 120 && Date.now() - t0 < maxMs; step++) {
                const hs = holesNow().filter(function (h) { return !giveUp[Math.round(h[0] / 50)]; });
                if (!hs.length) break;
                const h0 = hs[0];
                sc.scrollTop = Math.max(0, Math.min(Math.max(0, sc.scrollHeight - sc.clientHeight), h0[0] - 60));
                info.steps++;
                const before = seenCount;
                let lastSeen = -1;
                let lastSig = -1;
                let quiet = 0;
                for (let t = 0; t < 34; t++) {
                    await sleep(70);
                    harvest();
                    const sg = sigNow();
                    if (seenCount === lastSeen && sg === lastSig) quiet++; else { quiet = 0; lastSeen = seenCount; lastSig = sg; }
                    if (t >= 2 && quiet >= 8) break;
                }
                if (seenCount === before) giveUp[Math.round(h0[0] / 50)] = 1;
            }
            sc.scrollTop = top0;
            sc.scrollLeft = left0;
            await settle(6, 40);
            harvest();
        }
        info.rowsSeen = seenCount;
        info.holesFinal = holesNow().length;
        // the clones go into the box, in the order of the page, where the site has no row of its own
        const keys = Object.keys(byKey).sort(function (a, b) { return byKey[a].y - byKey[b].y || byKey[a].x - byKey[b].x; });
        const sib = rowsOf(box);
        const present = sib.map(function (el) { return relPos(el, box); });
        keys.forEach(function (k) {
            const it = byKey[k];
            const clash = present.some(function (p) {
                if (p.x === it.x && p.y === it.y) return true;
                const ix = Math.min(p.x + p.w, it.x + it.w) - Math.max(p.x, it.x);
                const iy = Math.min(p.y + p.h, it.y + it.h) - Math.max(p.y, it.y);
                return ix > 0 && iy > 0 && ix * iy > 0.3 * Math.min(p.w * p.h, it.w * it.h);
            });
            if (clash) return;
            it.node.setAttribute(VP, '1');
            let ref = null;
            for (let i = 0; i < sib.length; i++) {
                if (relPos(sib[i], box).y > it.y) { ref = sib[i]; break; }
            }
            box.insertBefore(it.node, ref);
            present.push({ x: it.x, y: it.y, w: it.w, h: it.h });
            info.injected++;
        });
        info.ms = Date.now() - t0;
        // the scroll bar of the list must stay reachable: the list (and what holds it) goes above elements that lie over it
        // in a narrower window (an ad column, for example); restored with the other temporary styles after the capture
        if (info.injected > 0) {
            const raise = function (el, force) {
                const cs = getComputedStyle(el);
                if (!force && (cs.position === 'static' || cs.zIndex === 'auto')) return;
                if (el.getAttribute(SAVED) === null) {
                    const prev = el.getAttribute('style');
                    el.setAttribute(SAVED, prev === null ? 'N' : 'S' + prev);
                }
                if (cs.position === 'static') el.style.setProperty('position', 'relative', 'important');
                el.style.setProperty('z-index', '2147483000', 'important');
            };
            raise(sc, true);
            for (let p = sc.parentElement; p && p !== document.documentElement; p = p.parentElement) raise(p, false);
        }
    }
    // the site fixed the width of its list in pixels: the saved layout keeps the width of the window it was saved in
    // (a narrower window scrolls sideways instead of squeezing the page and pushing other columns over the list)
    if (keepWidth && report.some(function (x) { return x.injected > 0; })) {
        const w = document.documentElement.clientWidth;
        const old = document.getElementById('__save_as_mht_minw__');
        if (old) old.remove();
        if (w > 300) {
            const st = document.createElement('style');
            st.id = '__save_as_mht_minw__';
            st.textContent = 'html{min-width:' + w + 'px!important;overflow-x:auto!important}';
            (document.head || document.documentElement).appendChild(st);
        }
    }
    return report;
}
// Runs inside the page (any frame), right before the capture: rows the site mounted again by itself while the worker was
// busy with other things replace the worker's copies of the same rows (no row twice)
function mhtVpDedupeInPage() {
    const VP = 'data-save-as-mht-vp';
    const mine = document.querySelectorAll('[' + VP + ']');
    if (!mine.length) return 0;
    const boxes = [];
    for (let i = 0; i < mine.length; i++) {
        const p = mine[i].parentElement;
        if (p && boxes.indexOf(p) < 0) boxes.push(p);
    }
    let removed = 0;
    boxes.forEach(function (box) {
        const b = box.getBoundingClientRect();
        const pos = function (el) {
            const r = el.getBoundingClientRect();
            return { x: Math.round(r.left - b.left), y: Math.round(r.top - b.top), w: Math.round(r.width), h: Math.round(r.height) };
        };
        const own = [];
        const copies = [];
        for (let c = box.firstElementChild; c; c = c.nextElementSibling) {
            if (c.offsetHeight <= 0) continue;
            if (c.hasAttribute(VP)) copies.push(c); else own.push(pos(c));
        }
        const seen = {};
        copies.forEach(function (el) {
            const p = pos(el);
            const k = p.x + ':' + p.y;
            const clash = seen[k] || own.some(function (o) {
                if (o.x === p.x && o.y === p.y) return true;
                const ix = Math.min(o.x + o.w, p.x + p.w) - Math.max(o.x, p.x);
                const iy = Math.min(o.y + o.h, p.y + p.h) - Math.max(o.y, p.y);
                return ix > 0 && iy > 0 && ix * iy > 0.3 * Math.min(o.w * o.h, p.w * p.h);
            });
            if (clash) { el.remove(); removed++; } else seen[k] = 1;
        });
    });
    return removed;
}
async function mhtChildFramesDedupe(tabId) {
    if (!MHT_CHILD_FRAMES || !MHT_VP_LISTS) return;
    try {
        const r = await chrome.scripting.executeScript({ target: { tabId: tabId, allFrames: true }, func: mhtVpDedupeInPage });
        const n = (r || []).reduce(function (a, x) { return a + (x.result || 0); }, 0);
        if (n) console.log('SaveAsMHT: rows the site mounted again, copies dropped:', n);
    } catch (e) { }
}
// Child frames get the preparation the top page gets, the frames are linked, lists that follow the viewport are filled
async function mhtChildFrames(tabId) {
    if (!MHT_CHILD_FRAMES) return;
    let ids = [];
    let all = [0];
    try {
        const r1 = await chrome.scripting.executeScript({ target: { tabId: tabId, allFrames: true }, func: mhtFramesPassInPage, args: [1] });
        all = (r1 || []).map(function (r) { return r.frameId; });
        ids = all.filter(function (f) { return f !== 0; });
        if (ids.length && MHT_FRAME_LINKS) {
            await chrome.scripting.executeScript({ target: { tabId: tabId, allFrames: true }, func: mhtFramesPassInPage, args: [2] });
            const r3 = await chrome.scripting.executeScript({ target: { tabId: tabId, allFrames: true }, func: mhtFramesPassInPage, args: [3] });
            const marked = (r3 || []).map(function (r) { return r.result; }).filter(function (r) { return r && r.marked; });
            console.log('SaveAsMHT: child frames: ' + ids.length + ', linked iframes: ' + marked.reduce(function (n, r) { return n + r.marked; }, 0));
        }
    }
    catch (e) {
        console.warn('SaveAsMHT: marking child frames failed', e);
    }
    if (ids.length) {
        try { await chrome.scripting.executeScript({ target: { tabId: tabId, frameIds: ids }, func: mhtFreezeHiddenInPage }); } catch (e) { }
        try { await chrome.scripting.executeScript({ target: { tabId: tabId, frameIds: ids }, func: mhtKeepControlColorsInPage }); } catch (e) { }
    }
    const handled = await mhtFillViewportLists(tabId, all);
    // frames whose lists were just filled are not given to the older filler (it would wait for rows that are already there)
    const rest = ids.filter(function (f) { return handled.indexOf(f) < 0; });
    if (rest.length && MHT_FILL_LISTS) {
        try {
            const d = await chrome.scripting.executeScript({ target: { tabId: tabId, frameIds: rest }, func: mhtExpandAbsListsInPage, args: [MHT_FILL_LISTS_MIN_PX, '', true] });
            const need = (d || []).filter(function (r) { return r.result && r.result.n; }).map(function (r) { return r.frameId; });
            if (need.length) {
                const r = await chrome.scripting.executeScript({ target: { tabId: tabId, frameIds: need }, func: mhtExpandAbsListsInPage, args: [MHT_FILL_LISTS_MIN_PX, '', false] });
                console.log('SaveAsMHT: fill lists in child frames:', JSON.stringify((r || []).map(function (x) { return x.result; })));
            }
        }
        catch (e) { console.warn('SaveAsMHT: filling lists in child frames failed', e); }
    }
}
// Lists that follow the viewport (every frame): detect, cover the screen with its picture, fill, uncover
async function mhtFillViewportLists(tabId, all) {
    const handled = [];
    if (!MHT_VP_LISTS) return handled;
    let overlayOn = false;
    try {
        const det = await chrome.scripting.executeScript({ target: { tabId: tabId, frameIds: all }, func: mhtFillViewportListsInPage, args: [true, MHT_VP_MIN_GAP, MHT_VP_MAX_MS, MHT_VP_KEEP_WIDTH, MHT_VP_SCROLL_HOLES] });
        const need = (det || []).filter(function (r) { return r.result && r.result.n; }).map(function (r) { return r.frameId; });
        if (!need.length) return handled;
        let shot = '';
        try {
            const tab = await chrome.tabs.get(tabId);
            shot = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 100 });
        } catch (e) { shot = ''; }
        if (shot) {
            try {
                const o = await chrome.scripting.executeScript({ target: { tabId: tabId }, func: mhtShotOverlayInPage, args: [shot, true] });
                overlayOn = !!(o && o[0] && o[0].result);
            } catch (e) { overlayOn = false; }
        }
        for (let i = 0; i < need.length; i++) {
            const r = await chrome.scripting.executeScript({ target: { tabId: tabId, frameIds: [need[i]] }, func: mhtFillViewportListsInPage, args: [false, MHT_VP_MIN_GAP, MHT_VP_MAX_MS, MHT_VP_KEEP_WIDTH, MHT_VP_SCROLL_HOLES] });
            const res = r && r[0] && r[0].result;
            if (res && res.length) {
                console.log('SaveAsMHT: viewport lists (frame ' + need[i] + '):', JSON.stringify(res));
                if (res.some(function (x) { return x.injected > 0; })) handled.push(need[i]);
            }
        }
    }
    catch (e) {
        console.warn('SaveAsMHT: filling viewport lists failed', e);
    }
    finally {
        if (overlayOn) {
            try { await chrome.scripting.executeScript({ target: { tabId: tabId }, func: mhtShotOverlayInPage, args: ['', false] }); } catch (e) { }
        }
    }
    return handled;
}
// After the capture: the child frames lose the temporary ids, the listeners go away, and everything the child frames
// got for the capture (injected rows, frozen styles, colors) is put back, as it is done for the top page
async function mhtChildFramesCleanup(tabId) {
    if (!MHT_CHILD_FRAMES) return;
    try { await chrome.scripting.executeScript({ target: { tabId: tabId, allFrames: true }, func: mhtFramesCleanupInPage }); } catch (e) { }
    try { await chrome.scripting.executeScript({ target: { tabId: tabId, allFrames: true }, func: removeSourceLink }); } catch (e) { }
    mhtGuardAfter(tabId);
}
// In the saved .mht: an iframe marked by the worker gets src="cid:..." of the saved frame that it holds
function mhtLinkFrameParts(mhtmlText) {
    if (!MHT_CHILD_FRAMES || !MHT_FRAME_LINKS) return mhtmlText;
    try {
        if (mhtmlText.indexOf('data-save-as-mht-fid') < 0 && mhtmlText.indexOf('data-save-as-mht-child') < 0) return mhtmlText;
        const bm = mhtmlText.slice(0, 4096).match(/boundary="([^"]+)"/);
        if (!bm) return mhtmlText;
        const sep = '--' + bm[1];
        const chunks = mhtmlText.split(sep);
        const items = [];
        const fidToCid = {};
        for (let i = 1; i < chunks.length; i++) {
            const c = chunks[i];
            if (c.slice(0, 2) === '--') break;
            const e = c.indexOf('\r\n\r\n');
            if (e < 0) continue;
            const raw = c.slice(0, e);
            const head = raw.replace(/\r\n[ \t]+/g, '');
            const get = function (name) {
                const m = head.match(new RegExp('^' + name + ':[ \\t]*(.*)$', 'im'));
                return m ? m[1].trim() : '';
            };
            if (get('Content-Type').toLowerCase().split(';')[0].trim() !== 'text/html') continue;
            const enc = get('Content-Transfer-Encoding').toLowerCase();
            const text = mhtDecodeText({ type: 'text/html', enc: enc, loc: get('Content-Location'), body: c.slice(e + 4) });
            if (text.indexOf('data-save-as-mht-fid') < 0 && text.indexOf('data-save-as-mht-child') < 0) continue;
            const cid = get('Content-ID').replace(/^</, '').replace(/>$/, '');
            const hs = text.search(/<html[\s>]/i);
            if (hs >= 0 && cid) {
                const he = mhtTagEnd(text, hs);
                const fm = he > 0 ? /\sdata-save-as-mht-fid="([^"]*)"/.exec(text.slice(hs, he + 1)) : null;
                if (fm) fidToCid[fm[1]] = cid;
            }
            items.push({ i: i, raw: raw, enc: enc, text: text });
        }
        let linked = 0;
        items.forEach(function (it) {
            const t = it.text;
            let out = '';
            let pos = 0;
            const re = /<(iframe|frame)(?=[\s>\/])/gi;
            let m;
            while ((m = re.exec(t)) !== null) {
                const end = mhtTagEnd(t, m.index);
                if (end < 0) break;
                const tag = t.slice(m.index, end + 1);
                const cm = /\sdata-save-as-mht-child="([^"]*)"/.exec(tag);
                if (!cm) continue;
                let nt = tag.replace(/\sdata-save-as-mht-child="[^"]*"/, '');
                const cid = fidToCid[cm[1]];
                if (cid && !/\ssrcdoc[\s=>]/i.test(nt)) {
                    nt = nt.replace(/\ssrc=("[^"]*"|'[^']*'|[^\s>]+)/i, '');
                    nt = nt.replace(/^<(iframe|frame)/i, function (x) { return x + ' src="cid:' + cid + '"'; });
                    linked++;
                }
                out += t.slice(pos, m.index) + nt;
                pos = end + 1;
                re.lastIndex = end + 1;
            }
            out += t.slice(pos);
            out = out.replace(/(<html\b[^>]*?)\sdata-save-as-mht-fid="[^"]*"/i, '$1');
            it.html = out;
        });
        if (!items.length) return mhtmlText;
        items.forEach(function (it) {
            if (it.html === it.text) return;
            const b64 = (it.enc === 'quoted-printable' || it.enc === 'base64') ? btoa(it.html) : mhtUtf8ToB64(it.html);
            const newHead = /^Content-Transfer-Encoding:/im.test(it.raw)
                ? it.raw.replace(/^Content-Transfer-Encoding:.*$/im, 'Content-Transfer-Encoding: base64')
                : it.raw + '\r\nContent-Transfer-Encoding: base64';
            chunks[it.i] = newHead + '\r\n\r\n' + (b64.match(/.{1,76}/g) || []).join('\r\n') + '\r\n';
        });
        console.log('SaveAsMHT: iframes linked to their saved frames:', linked);
        return chunks.join(sep);
    }
    catch (e) {
        console.warn('SaveAsMHT: linking frames failed', e);
        return mhtmlText;
    }
}
// Runs inside the page (top frame): watches the live page during the capture
function mhtGuardInPage(op) {
    const K = '__saveAsMhtGuard';
    const W = window;
    if (op === 'start') {
        try {
            const old = W[K];
            if (old && old.on) { W.removeEventListener('error', old.on, true); W.removeEventListener('unhandledrejection', old.on, true); }
        } catch (e) { }
        const g = { errs: [], base: document.getElementsByTagName('*').length, on: null };
        g.on = function (ev) {
            if (g.errs.length >= 8) return;
            const r = ev && ev.reason;
            g.errs.push((String((ev && ev.message) || (r && r.message) || (ev && ev.type) || '')).slice(0, 200) + ' @' + String((ev && ev.filename) || '').slice(-70));
        };
        W.addEventListener('error', g.on, true);
        W.addEventListener('unhandledrejection', g.on, true);
        W[K] = g;
        return { base: g.base };
    }
    const g2 = W[K];
    if (!g2) return null;
    try { W.removeEventListener('error', g2.on, true); W.removeEventListener('unhandledrejection', g2.on, true); } catch (e) { }
    delete W[K];
    return { base: g2.base, now: document.getElementsByTagName('*').length, errs: g2.errs };
}
async function mhtGuard(tabId) {
    if (!MHT_GUARD) return;
    try { await chrome.scripting.executeScript({ target: { tabId: tabId }, func: mhtGuardInPage, args: ['start'] }); } catch (e) { }
}
// not awaited: looks at the page a little after everything was put back
async function mhtGuardAfter(tabId) {
    if (!MHT_GUARD) return;
    try {
        await new Promise(function (r) { setTimeout(r, 2500); });
        const r = await chrome.scripting.executeScript({ target: { tabId: tabId }, func: mhtGuardInPage, args: ['end'] });
        const x = r && r[0] && r[0].result;
        if (!x) return;
        console.log('SaveAsMHT: live page after the capture: elements ' + x.base + ' -> ' + x.now + (x.errs.length ? ', errors raised by the page: ' + JSON.stringify(x.errs) : ', no errors raised by the page'));
        if (MHT_AUTO_RELOAD && x.base > 300 && x.now < x.base * 0.3) {
            console.warn('SaveAsMHT: the page lost its content after the capture, reloading it');
            await chrome.tabs.reload(tabId);
        }
    } catch (e) { }
}
// In the saved .mht: the red button says ORIGINAL LINK (the live page says PROCESSING), links to web addresses open in a new tab
function mhtFixSavedLinks(mhtmlText) {
    if (!MHT_SOURCE_LINK_TEXT && !MHT_LINKS_NEW_TAB) return mhtmlText;
    try {
        const bm = mhtmlText.slice(0, 4096).match(/boundary="([^"]+)"/);
        if (!bm) return mhtmlText;
        const sep = '--' + bm[1];
        const chunks = mhtmlText.split(sep);
        let changed = 0;
        let links = 0;
        for (let i = 1; i < chunks.length; i++) {
            const c = chunks[i];
            if (c.slice(0, 2) === '--') break;
            const e = c.indexOf('\r\n\r\n');
            if (e < 0) continue;
            const raw = c.slice(0, e);
            const head = raw.replace(/\r\n[ \t]+/g, '');
            const typeM = head.match(/^Content-Type:[ \t]*([^;\r\n]*)/im);
            if (!typeM || typeM[1].trim().toLowerCase() !== 'text/html') continue;
            const encM = head.match(/^Content-Transfer-Encoding:[ \t]*(.*)$/im);
            const enc = encM ? encM[1].trim().toLowerCase() : '';
            const locM = head.match(/^Content-Location:[ \t]*(.*)$/im);
            const text = mhtDecodeText({ type: 'text/html', enc: enc, loc: locM ? locM[1].trim() : '', body: c.slice(e + 4) });
            let out = text;
            if (MHT_SOURCE_LINK_TEXT && out.indexOf('__save_as_mht_source_link__') >= 0) {
                out = out.replace(/(<a\b[^>]*\bid="__save_as_mht_source_link__"[^>]*>)\s*PROCESSING\s*(<\/a>)/i, '$1ORIGINAL LINK$2');
            }
            if (MHT_LINKS_NEW_TAB && /<a[\s>]/i.test(out)) {
                let res = '';
                let pos = 0;
                const re = /<a(?=[\s>])/gi;
                let m;
                while ((m = re.exec(out)) !== null) {
                    const end = mhtTagEnd(out, m.index);
                    if (end < 0) break;
                    const tag = out.slice(m.index, end + 1);
                    re.lastIndex = end + 1;
                    if (/\starget\s*=/i.test(tag) || /\sdownload[\s=>\/]/i.test(tag)) continue;
                    const hm = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag);
                    const href = hm ? (hm[1] !== undefined ? hm[1] : hm[2]) : '';
                    if (!/^https?:\/\//i.test(href)) continue;
                    res += out.slice(pos, m.index) + '<a target="_blank"' + tag.slice(2);
                    pos = end + 1;
                    links++;
                }
                out = res + out.slice(pos);
            }
            if (out === text) continue;
            const b64 = (enc === 'quoted-printable' || enc === 'base64') ? btoa(out) : mhtUtf8ToB64(out);
            const newHead = /^Content-Transfer-Encoding:/im.test(raw)
                ? raw.replace(/^Content-Transfer-Encoding:.*$/im, 'Content-Transfer-Encoding: base64')
                : raw + '\r\nContent-Transfer-Encoding: base64';
            chunks[i] = newHead + '\r\n\r\n' + (b64.match(/.{1,76}/g) || []).join('\r\n') + '\r\n';
            changed++;
        }
        if (!changed) return mhtmlText;
        console.log('SaveAsMHT: saved links: ' + links + ' links open in a new tab');
        return chunks.join(sep);
    }
    catch (e) {
        console.warn('SaveAsMHT: fixing the links failed', e);
        return mhtmlText;
    }
}
// === END MhtChildFrames ===
// === MHT animation state (patch MhtAnimState) ===
// Why the animation of text and pictures was missing in the saved .mht: a saved page has no JavaScript. Everything that a site
// reveals / moves while the user scrolls (Framer Motion useScroll / whileInView, IntersectionObserver classes, AOS-like scripts,
// parallax, GSAP, ...) is written into the page as the state that it had at the moment of the capture: blocks that the user has not
// scrolled to stay transparent (opacity 0) or pushed away (translate), and nothing ever plays them again in the saved file.
// What this patch does (nothing is scrolled for real, the scroll bar and the screen do not move):
//  1) The worker finds out by itself how long the scroll extent is. Right before the capture the page is moved through the whole
//     extent virtually: window.scrollY / scrollTop report the virtual position and the page body is shifted by the same distance
//     (a Web Animation, it leaves nothing in the DOM), so scroll listeners, getBoundingClientRect and IntersectionObserver of the site
//     see exactly what they would see when the user scrolls there. The site itself reveals / moves its blocks.
//  2) For every element that the site changed on the way (style / class) the state that it had when it was in front of the user
//     (the most visible and the most central position) is remembered. Elements that the user sees right now are left as they are.
//  3) The page returns to the real position, the remembered states are written for the capture (and pinned against late changes
//     of the site), and the previous values are put back right after the capture (the cleanup runs before all other cleanups).
//  4) Responsive images (picture / srcset): Chrome keeps in the .mht only the candidate that it picked for this window, any other
//     window size or zoom showed an empty frame. The picked candidate is made the only one for the time of the capture.
//  5) Animations that are running now are finished (libraries commit their end values to the DOM when an animation ends).
// The pass is made only when the page has something that waits for the scroll position, it is covered by a picture of the screen.
// Not used for pages with a virtual viewport (patch MhtVirtualSpacers), for the hosts of MHT_ANIM_SKIP_HOSTS and for pages that do not scroll.
// Set MHT_ANIM_STATE / MHT_ANIM_IMAGES to false to switch a part off.
const MHT_ANIM_STATE = true;
const MHT_ANIM_IMAGES = true;
const MHT_ANIM_MAX_MS = 3e4;
const MHT_ANIM_FRAME_MS = 700;
const MHT_ANIM_QUIET_MS = 120;
const MHT_ANIM_MAX_FRAMES = 40;
const MHT_ANIM_SKIP_HOSTS = "(^|\\.)youtube\\.com$";
async function mhtAnimStateInPage(opts) {
  const KEY = "__saveAsMhtAnim";
  const W = window;
  const SVGNS = "http://www.w3.org/2000/svg";
  const sleep = function(ms) {
    return new Promise(function(r) {
      setTimeout(r, ms);
    });
  };
  const raf = function() {
    return new Promise(function(r) {
      let d = false;
      const f = function() {
        if (!d) {
          d = true;
          r();
        }
      };
      requestAnimationFrame(f);
      setTimeout(f, 120);
    });
  };
  try {
    if (W[KEY] && W[KEY].restore) W[KEY].restore();
  } catch (e) {
  }
  const rep = { mode: opts.mode, suspects: 0, extent: 0, frames: 0, tracked: 0, baked: 0, pictures: 0, finished: 0, ms: 0, skipped: "" };
  const t0 = Date.now();
  const skipTag = { SCRIPT: 1, STYLE: 1, LINK: 1, META: 1, TITLE: 1, BASE: 1, HEAD: 1, TEMPLATE: 1, NOSCRIPT: 1 };
  const ours = function(el) {
    return !!(el.id && el.id.indexOf("__save_as_mht") === 0) || el.hasAttribute("data-save-as-mht-injected") || el.hasAttribute("data-save-as-mht-sr");
  };
  const se = document.scrollingElement || document.documentElement;
  const sy0 = Math.round(W.scrollY || se.scrollTop || 0);
  const vh = W.innerHeight;
  const vw = W.innerWidth;
  const extentNow = function() {
    return Math.ceil(Math.max(se.scrollHeight || 0, document.documentElement.scrollHeight || 0, document.body ? document.body.scrollHeight : 0));
  };
  const hasContent = function(el) {
    if (/^(IMG|VIDEO|CANVAS|SVG|PICTURE)$/i.test(el.tagName)) return true;
    if (el.querySelector && el.querySelector("img,video,canvas,svg,picture")) return true;
    return !!(el.textContent || "").trim();
  };
  const findSuspects = function() {
    let n = 0;
    const els = document.body ? document.body.getElementsByTagName("*") : [];
    const lim = Math.min(els.length, 12e3);
    for (let i = 0; i < lim; i++) {
      const el = els[i];
      if (skipTag[el.tagName] || el.namespaceURI === SVGNS && el.tagName !== "svg" || ours(el)) continue;
      let sus = false;
      const st = el.getAttribute("style");
      if (st) {
        if (/(?:^|;)\s*opacity\s*:\s*(?:0(?:\.\d+)?|\.\d+)\s*(?:;|!|$)/i.test(st)) sus = true;
        else if (/(?:^|;)\s*transform\s*:[^;]*(?:translate|scale|rotate|matrix)/i.test(st)) sus = true;
      }
      if (!sus) {
        const cs = getComputedStyle(el);
        if (parseFloat(cs.opacity) < 0.05 && cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.transitionDuration) > 0) sus = true;
      }
      if (!sus) continue;
      const r = el.getBoundingClientRect();
      if (r.width * r.height < 64) continue;
      if (!(r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw)) continue;
      if (!hasContent(el)) continue;
      n++;
    }
    return n;
  };
  const looksVirtual = function() {
    if (document.querySelector("[data-plane-row]")) return true;
    const inl = function(el, prop) {
      const m = new RegExp("(?:^|;)\\s*" + prop + "\\s*:\\s*([\\d.]+)px", "i").exec(el.getAttribute("style") || "");
      return m ? parseFloat(m[1]) : 0;
    };
    const c1 = document.querySelectorAll('[style*="padding-top"],[style*="padding-bottom"]');
    for (let i = 0; i < c1.length && i < 400; i++) {
      if (Math.max(inl(c1[i], "padding-top"), inl(c1[i], "padding-bottom")) >= 300 && c1[i].childElementCount >= 1 && c1[i].getClientRects().length) return true;
    }
    const c2 = document.querySelectorAll('[style*="height"]');
    for (let i = 0; i < c2.length && i < 800; i++) {
      const el = c2[i];
      if (inl(el, "height") < 300 || !el.childElementCount || !el.getClientRects().length) continue;
      let abs = 0, n = 0;
      for (let c = el.firstElementChild; c; c = c.nextElementSibling) {
        n++;
        if (getComputedStyle(c).position === "absolute") abs++;
      }
      if (n >= 2 && abs === n && !mhtFreeLayout(el)) return true;
}
return false;
};
const mhtFreeLayout = function (el) {
    const kr = [];
    for (let c = el.firstElementChild; c && kr.length < 80; c = c.nextElementSibling) {
        const r = c.getBoundingClientRect();
        if (r.width * r.height > 0) kr.push(r);
    }
    for (let a = 0; a < kr.length; a++) {
        for (let b = a + 1; b < kr.length; b++) {
            const ix = Math.min(kr[a].right, kr[b].right) - Math.max(kr[a].left, kr[b].left);
            const iy = Math.min(kr[a].bottom, kr[b].bottom) - Math.max(kr[a].top, kr[b].top);
            if (ix > 4 && iy > 4) return true;
        }
    }
    if (kr.length < 3) return false;
    kr.sort(function (a, b) { return a.top - b.top || a.left - b.left; });
    const d0 = kr[1].top - kr[0].top;
    let tiled = 0, uni = 0;
    for (let i = 1; i < kr.length; i++) {
        if (Math.abs(kr[i].top - kr[i - 1].bottom) <= 2 || Math.abs(kr[i].top - kr[i - 1].top) <= 2) tiled++;
        const st = kr[i].top - kr[i - 1].top;
        if (st > 0 && Math.abs(st - d0) <= 2) uni++;
    }
    return !tiled && uni < 2;
};
const hasScrollAnim = function () {
    return document.querySelectorAll('[style*="animation-play-state"],[style*="offset-distance"]').length >= 3;
};
  const maxVNative = Math.max(0, extentNow() - vh);
// ---- transform scroll (patch MhtTransformScroll): the page does not scroll by itself, a tall block is moved with a transform by the site's own script ----
const tfsTy = function (el) {
  const t = getComputedStyle(el).transform;
  if (!t || t === 'none') return 0;
  let m = /^matrix3d\((.+)\)$/.exec(t);
  if (m) return Number(m[1].split(',')[13]) || 0;
  m = /^matrix\((.+)\)$/.exec(t);
  if (m) return Number(m[1].split(',')[5]) || 0;
  return 0;
};
const tfsDetect = function () {
  if (!document.body) return null;
  const lock = function (e) { const o = getComputedStyle(e).overflowY; return o === 'hidden' || o === 'clip'; };
  const locked = lock(document.documentElement) || lock(document.body);
  let best = null, bh = 0, seen = 0;
  const q = [[document.body, 0]];
  while (q.length && seen < 4000) {
    const it = q.shift();
    if (it[1] >= 6) continue;
    for (let c = it[0].firstElementChild; c; c = c.nextElementSibling) {
      seen++;
      if (skipTag[c.tagName] || c.namespaceURI === SVGNS || ours(c)) continue;
      const cs = getComputedStyle(c);
      if (cs.display === 'none') continue;
      const r = c.getBoundingClientRect();
      if (r.height >= vh * 1.5 && r.width >= vw * 0.5 && (cs.transform !== 'none' || /transform/.test(cs.willChange)) && (locked || cs.position === 'fixed')) {
        if (r.height > bh + 2) { best = c; bh = r.height; }
      }
      q.push([c, it[1] + 1]);
    }
  }
  return best ? { el: best, h: bh } : null;
};
const tfsInfo = opts.tfs !== false && maxVNative < vh * 0.25 ? tfsDetect() : null;
const tfsCand = !!tfsInfo;
const tfsOff0 = tfsInfo ? Math.max(0, Math.round(-tfsTy(tfsInfo.el))) : 0;
let maxV0 = tfsInfo ? Math.max(0, Math.round(tfsInfo.h - vh)) : maxVNative;
rep.tfs = tfsInfo ? { h: Math.round(tfsInfo.h), off0: tfsOff0 } : null;
  rep.extent = maxV0 + vh;
  const blocked = function() {
    if (W.__saveAsMhtSpacers) return "virtual viewport is active";
    if (opts.skipHost && new RegExp(opts.skipHost, "i").test(location.hostname)) return "host is skipped";
    if (!document.body) return "no body";
    if (maxV0 < vh * 0.25) return "page does not scroll";
    if (maxV0 > vh * 150) return "page is too long";
    const cs = getComputedStyle(document.body);
    if (getComputedStyle(document.documentElement).overflowY !== "visible" && (cs.overflowY === "auto" || cs.overflowY === "scroll") && document.body.scrollHeight > document.body.clientHeight + 1 && se !== document.body) return "body is a scroll box";
    if (!tfsCand && looksVirtual() && !hasScrollAnim()) return "virtual list";
    return "";
  };
  if (opts.mode === "detect") {
    rep.skipped = blocked();
    if (!rep.skipped) rep.suspects = findSuspects();
    rep.need = !rep.skipped && (rep.suspects > 0 || !!opts.motion);
    rep.ms = Date.now() - t0;
    return rep;
  }
  const undo = [];
  const state = { done: false, timer: 0, restore: function() {
  } };
  state.restore = function() {
    if (state.done) return;
    state.done = true;
    clearTimeout(state.timer);
    for (let i = undo.length - 1; i >= 0; i--) {
      try {
        undo[i]();
      } catch (e) {
      }
    }
    try {
      if (W[KEY] === state) delete W[KEY];
    } catch (e) {
    }
  };
  state.timer = setTimeout(state.restore, 9e4);
  W[KEY] = state;
  const A_IMG = "data-save-as-mht-img";
  if (opts.images !== false) {
    const pin = function(img) {
      if (!img.currentSrc || !img.complete || !img.naturalWidth) return;
      const pic = img.parentElement && img.parentElement.tagName === "PICTURE" ? img.parentElement : null;
      const hasSet = !!img.getAttribute("srcset") || pic && pic.querySelector("source[srcset]");
      if (!hasSet) return;
      const cur = img.currentSrc;
      const desc = function(set) {
        const c = (set || "").split(",");
        for (let k = 0; k < c.length; k++) {
          const p = c[k].trim().split(/\s+/);
          if (!p[0]) continue;
          let abs = "";
          try {
            abs = new URL(p[0], document.baseURI).href;
          } catch (e) {
            abs = p[0];
          }
          if (abs === cur) return p.slice(1).join(" ");
        }
        return null;
      };
      const rec = [];
      const keep = function(el) {
        rec.push([el, el.getAttribute("srcset"), el.getAttribute("media")]);
      };
      let chosen = null;
      if (pic) {
        const srcs = pic.querySelectorAll("source");
        for (let k = 0; k < srcs.length; k++) {
          if (chosen === null && srcs[k].getAttribute("srcset") && desc(srcs[k].getAttribute("srcset")) !== null) chosen = srcs[k];
        }
        for (let k = 0; k < srcs.length; k++) {
          keep(srcs[k]);
          if (srcs[k] === chosen) {
            srcs[k].setAttribute("srcset", cur + " " + desc(srcs[k].getAttribute("srcset")));
            srcs[k].removeAttribute("media");
          } else {
            srcs[k].removeAttribute("srcset");
          }
        }
      }
      if (img.getAttribute("srcset")) {
        keep(img);
        const d = desc(img.getAttribute("srcset"));
        if (chosen) img.removeAttribute("srcset");
        else if (d !== null) img.setAttribute("srcset", cur + " " + d);
        else img.removeAttribute("srcset");
      }
      if (!rec.length) return;
      rep.pictures++;
      undo.push(function() {
        rec.forEach(function(x) {
          if (x[1] === null) x[0].removeAttribute("srcset");
          else x[0].setAttribute("srcset", x[1]);
          if (x[2] === null) x[0].removeAttribute("media");
          else x[0].setAttribute("media", x[2]);
        });
      });
    };
    const imgs = document.getElementsByTagName("img");
    for (let i = 0; i < imgs.length && i < 3e3; i++) {
      try {
        pin(imgs[i]);
      } catch (e) {
      }
    }
  }
  let geoAnim = null;
  const finishAnims = function() {
    let n = 0;
    try {
      document.getAnimations().forEach(function(a) {
        if (a === geoAnim) return;
        try {
          const t = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming() : null;
          if (t && t.endTime === Infinity) return;
          if (a.playState === "running") {
            a.finish();
            n++;
          }
        } catch (e) {
        }
      });
    } catch (e) {
    }
    return n;
  };
  rep.finished += finishAnims();
  if (opts.mode === "light") {
    rep.ms = Date.now() - t0;
    return rep;
  }
  rep.skipped = blocked();
  if (rep.skipped) {
    rep.ms = Date.now() - t0;
    return rep;
  }
let tfsx = null;
if (tfsCand) {
  // The page is moved by the site's own script: its input (wheel) is replayed, the position is read back from the transform of the block.
  // The frame clock of the page is run faster for the time of the pass (the smoothing of such scripts is made of frames), the cover picture hides all of it.
  const tfsStart = async function (el, off0) {
    const nraf = W.requestAnimationFrame.bind(W);
    const ncaf = W.cancelAnimationFrame.bind(W);
    const frame = function () { return new Promise(function (r) { let d = false; const f = function () { if (!d) { d = true; r(); } }; nraf(f); setTimeout(f, 120); }); };
    const off = function () { return -tfsTy(el); };
    const queue = new Map();
    let nid = 9e6, pumping = false, on = false;
    const pump = function () {
      pumping = false;
      if (!on) return;
      // several frames of the page per timer tick: the frame clock of the page runs many times faster than the screen
      for (let round = 0; round < 4 && queue.size && on; round++) {
        const batch = Array.from(queue.values());
        queue.clear();
        const now = performance.now();
        for (let i = 0; i < batch.length; i++) { try { batch[i](now); } catch (e) { } }
      }
      if (queue.size && on && !pumping) { pumping = true; setTimeout(pump, 0); }
    };
    const accelOn = function () {
      if (on) return;
      on = true;
      W.requestAnimationFrame = function (cb) { const k = ++nid; queue.set(k, cb); if (!pumping) { pumping = true; setTimeout(pump, 0); } return k; };
      W.cancelAnimationFrame = function (k) { if (!queue.delete(k)) ncaf(k); };
    };
    const accelOff = function () {
      if (!on) return;
      on = false;
      W.requestAnimationFrame = nraf;
      W.cancelAnimationFrame = ncaf;
      const rest = Array.from(queue.values());
      queue.clear();
      rest.forEach(function (cb) { nraf(cb); });
    };
    const still = async function (maxMs) {
      const t1 = Date.now();
      let last = off(), n = 0;
      while (Date.now() - t1 < maxMs) {
        await frame();
        const o = off();
        if (Math.abs(o - last) < 0.05) { if (++n >= 5) break; } else n = 0;
        last = o;
      }
      return off();
    };
    const send = function (kind, d) {
      const t = document.elementFromPoint(vw / 2, vh / 2) || document.body;
      const init = { deltaX: 0, deltaY: d, deltaZ: 0, deltaMode: 0, bubbles: true, cancelable: true, clientX: vw / 2, clientY: vh / 2, view: W };
      if (kind === 'A') { init.wheelDeltaX = 0; init.wheelDeltaY = -Math.round(d); }
      t.dispatchEvent(new WheelEvent('wheel', init));
    };
    accelOn();
    let kind = '', sign = 1, gain = 1;
    const tries = [['A', 1], ['A', -1], ['B', 1], ['B', -1]];
    for (let i = 0; i < tries.length && !kind; i++) {
      const b = off();
      send(tries[i][0], tries[i][1] * 150);
      const a = await still(3000);
      if (a - b > 5) { kind = tries[i][0]; sign = tries[i][1]; gain = (a - b) / 150; }
    }
    if (!kind) { accelOff(); return null; }
    send(kind, sign * 1e6);
    const mx = Math.round(await still(8000));
    if (mx < 40) { accelOff(); return null; }
    const goto = async function (v) {
      accelOn();
      v = Math.round(v);
      if (v <= 0) { send(kind, -sign * 1e6); return await still(6000); }
      if (v >= mx) { send(kind, sign * 1e6); return await still(6000); }
      for (let it = 0; it < 8; it++) {
        const cur = off();
        const err = v - cur;
        if (Math.abs(err) <= 1.2) break;
        const d = err / gain;
        send(kind, sign * d);
        const a = await still(6000);
        const mv = a - cur;
        if (Math.abs(d) > 20 && Math.abs(mv) > 2) { const g = mv / d; if (g > 0.05 && g < 20) gain = g; }
        else if (Math.abs(mv) < 0.5) break;
      }
      return off();
    };
    return {
      el: el, maxV: mx, variant: kind + (sign < 0 ? '-' : '+'), goto: goto,
      // back to the start position and a calm page (the pages' own transitions of the probe run out) before the recorder starts to count mutations
      park: async function () { await goto(off0); accelOff(); await new Promise(function (r) { setTimeout(r, 1600); }); },
      back: async function () { const r = await goto(off0); accelOff(); return r; },
      stop: function () { accelOff(); }
    };
  };
  try { tfsx = await tfsStart(tfsInfo.el, tfsOff0); } catch (e) { rep.tfsError = String((e && e.message) || e); tfsx = null; }
  if (!tfsx) { rep.skipped = 'transform scroll does not react'; rep.ms = Date.now() - t0; return rep; }
  maxV0 = tfsx.maxV;
  rep.extent = maxV0 + vh;
  rep.tfs.maxV = tfsx.maxV;
  rep.tfs.variant = tfsx.variant;
  try { await tfsx.park(); } catch (e) { }
  // such scripts end their own time-based tweens after the move: wait longer for the page to be calm before a frame is taken (the wait ends as soon as nothing changes any more)
  opts.frameMs = Math.max(opts.frameMs, 1200);
  undo.push(function () { try { tfsx.stop(); } catch (e) { } });
  if (maxV0 > vh * 150) { try { await tfsx.back(); } catch (e) { } rep.skipped = 'page is too long'; rep.ms = Date.now() - t0; return rep; }
  W.__saveAsMhtTfs = { el: tfsInfo.el, maxV: tfsx.maxV, sy0: tfsOff0 };
}
  const seen0 = /* @__PURE__ */ new WeakSet();
  {
    const els = document.body.getElementsByTagName("*");
    for (let i = 0; i < els.length && i < 2e4; i++) {
      const r = els[i].getBoundingClientRect();
      if (r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw) seen0.add(els[i]);
    }
    seen0.add(document.body);
    seen0.add(document.documentElement);
  }
  let curV = sy0;
  const override = function(obj, name, getter) {
    if (!obj) return;
    let own = null;
    try {
      own = Object.getOwnPropertyDescriptor(obj, name) || null;
    } catch (e) {
    }
    try {
      Object.defineProperty(obj, name, { configurable: true, enumerable: own ? own.enumerable : false, get: getter });
      undo.push(function() {
        try {
          if (own) Object.defineProperty(obj, name, own);
          else delete obj[name];
        } catch (e) {
        }
      });
    } catch (e) {
    }
  };
  const spoofOn = function() {
    override(W, "scrollY", function() {
      return curV;
    });
    override(W, "pageYOffset", function() {
      return curV;
    });
    override(se, "scrollTop", function() {
      return curV;
    });
    if (se !== document.documentElement) override(document.documentElement, "scrollTop", function() {
      return curV;
    });
    if (W.visualViewport) override(W.visualViewport, "pageTop", function() {
      return curV;
    });
  };
  const spoofOff = function() {
    for (let i = undo.length - 1; i >= 0; i--) {
      if (undo[i].isSpoof) {
        try {
          undo[i]();
        } catch (e) {
        }
        undo.splice(i, 1);
      }
    }
  };
  const nBefore = undo.length; if (!tfsx) spoofOn();
  for (let i = nBefore; i < undo.length; i++) undo[i].isSpoof = true;
  const moveTo = function(v) {
    curV = v;
    try {
      if (geoAnim) geoAnim.cancel();
    } catch (e) {
    }
    const T = "translateY(" + (sy0 - v) + "px)";
    try {
      geoAnim = document.body.animate([{ transform: T }, { transform: T }], { duration: 1, fill: "forwards" });
      geoAnim.finish();
    } catch (e) {
      geoAnim = null;
    }
  };
  const geoOff = function() {
    try {
      if (geoAnim) geoAnim.cancel();
    } catch (e) {
    }
    geoAnim = null;
  };
  undo.push(geoOff);
  const fire = function() {
    try {
      document.dispatchEvent(new Event("scroll", { bubbles: true }));
    } catch (e) {
    }
    try {
      if (W.visualViewport) W.visualViewport.dispatchEvent(new Event("scroll"));
    } catch (e) {
    }
  };
  const hist = /* @__PURE__ */ new Map();
  let pending = [];
  let lastMut = Date.now();
  // (patch MhtSpeedFilename) elements that rewrite style / class again and again (autoplay, timers, tickers) are noise:
  // they must not keep the page "busy", otherwise every frame waits for the whole frameMs on such pages
  const mhtNoise = new WeakMap();
  const mhtRealMut = function (list) {
    const now = Date.now();
    let real = false;
    for (let i = 0; i < list.length; i++) {
      const el = list[i].target;
      if (!el) continue;
      let r = mhtNoise.get(el);
      if (!r || now - r.t > 1500) { r = { t: now, n: 0 }; mhtNoise.set(el, r); }
      r.n++;
      if (r.n <= 4) real = true;
    }
    return real;
  };
  const mo = new MutationObserver(function(list) {
    pending = pending.concat(list);
    // transform scroll pages: scripts that write the same class / style every frame are not a change, the page is calm
    if (!(W.__saveAsMhtMo && W.__saveAsMhtMo.mute && W.__saveAsMhtMo.mute(list)) && (!tfsx || list.some(function (m) { return m.type !== 'attributes' || m.oldValue !== m.target.getAttribute(m.attributeName); })) && mhtRealMut(list)) lastMut = Date.now();
  });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["style", "class"], attributeOldValue: true, subtree: true });
  undo.push(function() {
    try {
      mo.disconnect();
    } catch (e) {
    }
  });
  const scores = /* @__PURE__ */ new Map();
  const stickyBox = /* @__PURE__ */ new WeakMap();
  const boxOf = function(el) {
    if (stickyBox.has(el)) return stickyBox.get(el);
    let box = null;
    for (let p = el, k = 0; p && p !== document.body && k < 10; p = p.parentElement, k++) {
      if (getComputedStyle(p).position === "sticky") {
        box = p.parentElement;
        break;
      }
    }
    stickyBox.set(el, box);
    return box;
  };
  const frameIdx = { n: -1 };
  const takePending = function() {
    const recs = pending;
    pending = [];
    const changed = /* @__PURE__ */ new Set();
    recs.forEach(function(m) {
      const el = m.target;
      if (!el || el.nodeType !== 1 || ours(el) || skipTag[el.tagName]) return;
      let h = hist.get(el);
      if (!h) {
        h = { base: { style: null, class: null, set: {} }, list: [] };
        hist.set(el, h);
      }
      if (!h.base.set[m.attributeName]) {
        h.base.set[m.attributeName] = 1;
        h.base[m.attributeName] = m.oldValue;
      }
      changed.add(el);
    });
    changed.forEach(function(el) {
      hist.get(el).list.push({ f: frameIdx.n, style: el.getAttribute("style"), cls: el.getAttribute("class") });
    });
  };
  const scoreFrame = function() {
    const opc = /* @__PURE__ */ new Map();
    const eff = function(el) {
      if (!el || el === document.documentElement) return 1;
      if (opc.has(el)) return opc.get(el);
      const cs = getComputedStyle(el);
      let o = parseFloat(cs.opacity);
      if (!isFinite(o)) o = 1;
      if (cs.display === "none" || cs.visibility === "hidden") o = 0;
      const v = o * eff(el.parentElement);
      opc.set(el, v);
      return v;
    };
    hist.forEach(function(h, el) {
      if (!el.isConnected || seen0.has(el)) return;
      const r = el.getBoundingClientRect();
      let s = 0, d = 1;
      if (r.width > 0 && r.height > 0) {
        const box = boxOf(el);
        const ox = Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0));
        let oy;
        let cy = r.top + r.height / 2;
        if (box) {
          const b = box.getBoundingClientRect();
          oy = b.bottom > 0 && b.top < vh ? Math.min(r.height, vh) : 0;
          cy = b.top + b.height / 2;
        } else {
          oy = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
        }
        const denom = Math.min(r.width, vw) * Math.min(r.height, vh);
        s = denom > 0 ? ox * oy / denom : 0;
        s *= eff(el);
        d = Math.abs(cy - vh / 2) / vh;
      }
      let m = scores.get(el);
      if (!m) {
        m = {};
        scores.set(el, m);
      }
      m[frameIdx.n] = { s, d };
    });
  };
  const settle = async function(maxMs) {
    await raf();
    await raf();
    const t1 = Date.now();
    while (Date.now() - t1 < maxMs) {
      finishAnims();
      if (Date.now() - lastMut >= opts.quietMs) break;
      await sleep(40);
    }
    await raf();
  };
  const maxV = maxV0;
  const nFrames = Math.max(2, Math.min(opts.maxFrames, Math.ceil(maxV / Math.max(120, vh * 0.5)) + 1));
  const positions = [];
  for (let i = 0; i < nFrames; i++) positions.push(Math.round(maxV * i / (nFrames - 1)));
  const layoutH = function() {
    return Math.max(document.body.offsetHeight || 0, document.documentElement.offsetHeight || 0);
  };
  const layoutH0 = layoutH();
  const grew = function() {
    return layoutH() > layoutH0 + Math.max(300, vh * 0.5);
  };
  try {
    if (W.__saveAsMhtMo && W.__saveAsMhtMo.begin) await W.__saveAsMhtMo.begin({ sy0: tfsx ? tfsOff0 : sy0, vh: vh, vw: vw, maxV: maxV, seen0: seen0, t0: t0, maxMs: tfsx ? Math.min(opts.maxMs, Math.round(positions.length * 800) + 9000) : opts.maxMs, suspects: opts.suspects || 0, tfsEl: tfsx ? tfsx.el : null, geoOn: function () { return !!geoAnim; }, goto: async function (v) { if (tfsx) { await tfsx.goto(v); } else { moveTo(v); } fire(); await settle(opts.frameMs); pending = []; } }); for (let i = 0; i < positions.length && Date.now() - t0 < opts.maxMs; i++) {
      frameIdx.n = i;
if (!tfsx && W.__saveAsMhtTrg) await W.__saveAsMhtTrg.sweep(i > 0 ? positions[i - 1] : positions[0], positions[i], vh, function (v) { moveTo(v); fire(); }, raf);
      if (tfsx) { await tfsx.goto(positions[i]); } else { moveTo(positions[i]); } fire();
      await settle(opts.frameMs);
      takePending();
      scoreFrame();
      rep.frames++; if (W.__saveAsMhtMo && W.__saveAsMhtMo.frame && W.__saveAsMhtMo.frame(i, positions[i]) === false) break;
      if (grew()) {
        rep.stoppedGrowing = true;
        break;
      }
    } if (W.__saveAsMhtMo && W.__saveAsMhtMo.refine) await W.__saveAsMhtMo.refine(); if (W.__saveAsMhtMo.refine2) await W.__saveAsMhtMo.refine2();
  } catch (e) {
    rep.error = String(e && e.message || e);
  }
  if (tfsx) { try { await tfsx.back(); } catch (e) { } } geoOff(); spoofOff(); fire();
  try {
    W.dispatchEvent(new Event("resize"));
  } catch (e) {
  }
  frameIdx.n = 9999;
  await settle(opts.frameMs);
  pending = [];
  try {
    mo.disconnect();
  } catch (e) {
  }
  try { if (W.__saveAsMhtMo && W.__saveAsMhtMo.end) W.__saveAsMhtMo.end(); } catch (e) { } const plan = [];
  hist.forEach(function(h, el) {
    if (!el.isConnected || seen0.has(el)) return;
    const m = scores.get(el);
    if (!m) return;
    let best = -1, bf = null;
    Object.keys(m).forEach(function(k) {
      const q = m[k].s - 0.02 * m[k].d;
      if (m[k].s > 0.01 && q > best) {
        best = q;
        bf = Number(k);
      }
    });
    if (bf === null) return;
    let st = { style: h.base.style, cls: h.base.class };
    if (!h.base.set.style) st.style = el.getAttribute("style");
    if (!h.base.set.class) st.cls = el.getAttribute("class");
    for (let k = 0; k < h.list.length; k++) {
      if (h.list[k].f <= bf) st = { style: h.list[k].style, cls: h.list[k].cls };
    }
    plan.push({ el, style: st.style, cls: st.cls });
  });
  rep.tracked = hist.size;
  const setAttr = function(el, name, val) {
    if (val === null || val === void 0) {
      if (el.hasAttribute(name)) el.removeAttribute(name);
    } else if (el.getAttribute(name) !== val) el.setAttribute(name, val);
  };
  const pins = /* @__PURE__ */ new Map();
  plan.forEach(function(p) {
    const cs = p.el.getAttribute("style"), cc = p.el.getAttribute("class");
    if (cs === p.style && cc === p.cls) return;
    pins.set(p.el, { style: p.style, cls: p.cls, pStyle: cs, pCls: cc });
    setAttr(p.el, "style", p.style);
    setAttr(p.el, "class", p.cls);
  });
  rep.baked = pins.size;
  if (pins.size) {
    const keepEls = Array.from(pins.keys());
    const po = new MutationObserver(function(list) {
      for (let i = 0; i < list.length; i++) {
        const el = list[i].target, p = pins.get(el);
        if (!p) continue;
        const nm = list[i].attributeName;
        const cur = el.getAttribute(nm);
        const want = nm === "style" ? p.style : p.cls;
        if (cur === want) continue;
        if (nm === "style") p.pStyle = cur;
        else p.pCls = cur;
        setAttr(el, nm, want);
      }
    });
    keepEls.forEach(function(el) {
      po.observe(el, { attributes: true, attributeFilter: ["style", "class"] });
    });
    undo.push(function() {
      try {
        po.disconnect();
      } catch (e) {
      }
      pins.forEach(function(p, el) {
        if (!el.isConnected) return;
        setAttr(el, "style", p.pStyle);
        setAttr(el, "class", p.pCls);
      });
    });
    await raf();
  }
  rep.ms = Date.now() - t0;
  return rep;
}
function mhtAnimStateCleanupInPage() {
  const s = window["__saveAsMhtAnim"];
  if (s && s.restore) s.restore();
  try {
    document.dispatchEvent(new Event("scroll", { bubbles: true }));
  } catch (e) {
  }
}
async function mhtAnimState(tabId) {
  if (!MHT_ANIM_STATE && !MHT_ANIM_IMAGES) return;
  let overlayOn = false;
  try {
    const base = { maxMs: MHT_ANIM_MAX_MS + (MHT_VIEW_TRIGGER ? MHT_TRIG_FINE_MS : 0), frameMs: MHT_ANIM_FRAME_MS, quietMs: MHT_ANIM_QUIET_MS, maxFrames: MHT_ANIM_MAX_FRAMES, skipHost: MHT_ANIM_SKIP_HOSTS, images: MHT_ANIM_IMAGES, motion: MHT_MOTION && MHT_MOTION_SCROLL, tfs: MHT_TRANSFORM_SCROLL };
    const run = function(mode) {
      return chrome.scripting.executeScript({ target: { tabId }, world: "MAIN", func: mhtAnimStateInPage, args: [Object.assign({}, base, { mode })] });
    };
    let need = false;
    if (MHT_ANIM_STATE) {
      const d = await run("detect");
      const det = d && d[0] && d[0].result;
      need = !!(det && det.need); base.suspects = (det && det.suspects) || 0;
    }
    if (!need) {
      const l = await run("light");
      const lr = l && l[0] && l[0].result;
      if (lr && (lr.pictures || lr.finished)) console.log("SaveAsMHT: animation state (light):", JSON.stringify(lr));
      return;
    }
    let shot = "";
    try {
      const tab = await chrome.tabs.get(tabId);
      shot = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "jpeg", quality: 70 });
    } catch (e) {
      shot = "";
    }
    if (shot) {
      try {
        const o = await chrome.scripting.executeScript({ target: { tabId }, func: mhtShotOverlayInPage, args: [shot, true] });
        overlayOn = !!(o && o[0] && o[0].result);
      } catch (e) {
        overlayOn = false;
      }
    }
    const r = await run("run");
    const res = r && r[0] && r[0].result;
    if (res) console.log("SaveAsMHT: animation state:", JSON.stringify(res));
  } catch (e) {
    console.warn("SaveAsMHT: animation state failed", e);
  } finally {
    if (overlayOn) {
      try {
        await chrome.scripting.executeScript({ target: { tabId }, func: mhtShotOverlayInPage, args: ["", false] });
      } catch (e) {
      }
    }
  }
}
async function mhtAnimStateCleanup(tabId) {
  if (!MHT_ANIM_STATE && !MHT_ANIM_IMAGES) return;
  try {
    await chrome.scripting.executeScript({ target: { tabId }, world: "MAIN", func: mhtAnimStateCleanupInPage });
  } catch (e) {
  }
}
// === END MhtAnimState ===
// === MHT motion (patch MhtMotion) ===
// A saved .mht has no scripts, so everything the site's JavaScript did with the page in reaction to
// scrolling or time (parallax, text and images that fade / slide in, sticky sections that move text
// sideways, headers that change colour, animations made with element.animate()) stays frozen in one
// frame. The worker watches what the page does while the existing scroll sweep (MhtAnimState) walks
// over the whole scroll extent WITHOUT really scrolling, notes how every element looks at every
// scroll position and writes it back into the page as plain CSS scroll-driven animations
// (animation-timeline: scroll(root)), which a browser plays without any script. Animations made with
// the Web Animations API are written as @keyframes with the same timing and the same phase.
// Nothing is changed for good: the helper style and the data-save-as-mht-mo attributes are removed
// right after the capture. Set MHT_MOTION to false to switch the whole feature off.
const MHT_MOTION = true;
const MHT_MOTION_TIME = true;
const MHT_MOTION_SCROLL = true;
const MHT_MOTION_MAX_EL = 1500;
const MHT_MOTION_MAX_CSS = 700000;
// The sweep stops early when nothing at all reacted to the first N screens and the page has no hidden elements (0 = never stop early)
const MHT_MOTION_IDLE_VH = 4;
// Runs inside the page (MAIN world, the same world as the scroll sweep)
function mhtMotionInitInPage(opts) {
  const W = window;
  const KEY = "__saveAsMhtMo";
  try {
    if (W[KEY] && W[KEY].clear) W[KEY].clear();
  } catch (e) {
  }
  const ATTR = "data-save-as-mht-mo";
  const skipTag = { SCRIPT: 1, STYLE: 1, LINK: 1, META: 1, TITLE: 1, BASE: 1, HEAD: 1, TEMPLATE: 1, NOSCRIPT: 1 };
  const ours = function(el) {
    return !!(el.id && el.id.indexOf("__save_as_mht") === 0) || el.hasAttribute("data-save-as-mht-injected") || el.hasAttribute("data-save-as-mht-sr");
  };
  const sleep = function(ms) {
    return new Promise(function(r) {
      setTimeout(r, ms);
    });
  };
  const kebab = function(s) {
    return s.replace(/[A-Z]/g, function(m) {
      return "-" + m.toLowerCase();
    });
  };
  const splitTop = function(s) {
    const out = [];
    let depth = 0, cur = "";
    for (let i = 0; i < s.length; i++) {
      const ch = s.charAt(i);
      if (ch === "(") depth++;
      else if (ch === ")") depth--;
      if (ch === "," && depth === 0) {
        out.push(cur.trim());
        cur = "";
      } else cur += ch;
    }
    if (cur.trim() || out.length) out.push(cur.trim());
    return out;
  };
  const fmt = function(n) {
    return String(Math.round(n * 1e3) / 1e3);
  };
  const T1 = ["opacity", "transform", "translate", "rotate", "scale", "filter", "clip-path", "visibility", "background-color", "color", "box-shadow", "offset-distance", "offset-rotate", "z-index", "display"];
  const INL = /^(--[\w-]+|opacity|transform|translate|rotate|scale|filter|backdrop-filter|clip-path|clip|visibility|color|background-color|background-position(-x|-y)?|background-size|box-shadow|text-shadow|border-(top-|right-|bottom-|left-)?color|outline-color|fill|stroke|stroke-dasharray|stroke-dashoffset|stroke-width|stroke-opacity|fill-opacity|width|height|min-width|min-height|max-width|max-height|top|left|right|bottom|inset|margin(-top|-right|-bottom|-left)?|padding(-top|-right|-bottom|-left)?|object-position|mask-position|mask-size|-webkit-mask-position|-webkit-mask-size|border-radius|flex-basis|gap)$/;
  const rep = { waapi: 0, tracks: 0, reveals: 0, continuous: 0, cands: 0, noisy: 0, refine: 0, ms: 0, skippedCss: 0 };
  const regs = /* @__PURE__ */ new Map();
  const keyframes = /* @__PURE__ */ new Map();
  const rawRules = /* @__PURE__ */ new Map();
  let kfN = 0;
  const kfName = function(body) {
    let n = keyframes.get(body);
    if (!n) {
      n = "__mht_k" + ++kfN;
      keyframes.set(body, n);
    }
    return n;
  };
  const addAnim = function(el, spec) {
    let l = regs.get(el);
    if (!l) {
      l = [];
      regs.set(el, l);
    }
    l.push(spec);
  };
  const addRaw = function(el, decl) {
    rawRules.set(el, (rawRules.get(el) || "") + decl);
  };
  const api = { rep, stats: rep };
  const undo = [];
  let timer = 0;
  api.clear = function() {
    clearTimeout(timer);
    for (let i = undo.length - 1; i >= 0; i--) {
      try {
        undo[i]();
      } catch (e) {
      }
    }
    undo.length = 0;
    try {
      document.querySelectorAll("[" + ATTR + "]").forEach(function(el) {
        el.removeAttribute(ATTR);
      });
      document.querySelectorAll("style[data-save-as-mht-motion]").forEach(function(el) {
        el.remove();
      });
    } catch (e) {
    }
    try {
      if (W[KEY] === api) delete W[KEY];
    } catch (e) {
    }
  };
  timer = setTimeout(api.clear, 12e4);
  W[KEY] = api;
  api.collectTime = function() {
    let list = [];
    try {
      list = document.getAnimations();
    } catch (e) {
    }
    for (let li = 0; li < list.length; li++) {
      const a = list[li];
      try {
        if (typeof CSSAnimation !== "undefined" && a instanceof CSSAnimation) continue;
        if (typeof CSSTransition !== "undefined" && a instanceof CSSTransition) continue;
        const ef = a.effect;
        if (!ef || typeof ef.getKeyframes !== "function") continue;
        const el = ef.target;
        if (!el || ef.pseudoElement || !el.isConnected || ours(el) || skipTag[el.tagName]) continue;
        if (a.playState === "idle") continue;
        const kfs = ef.getKeyframes();
        if (!kfs.length) continue;
        const tm = ef.getTiming();
        const ct = ef.getComputedTiming();
        const body = kfs.map(function(kf) {
          const decl = [];
          Object.keys(kf).forEach(function(k) {
            if (k === "offset" || k === "computedOffset" || k === "easing" || k === "composite") return;
            const v = kf[k];
            if (v === null || v === void 0 || v === "") return;
            const prop = k === "cssFloat" ? "float" : k === "cssOffset" ? "offset" : kebab(k);
            decl.push(prop + ":" + v);
          });
          if (kf.easing && kf.easing !== "linear") decl.push("animation-timing-function:" + kf.easing);
          const off = typeof kf.computedOffset === "number" ? kf.computedOffset : 0;
          return fmt(off * 100) + "%{" + decl.join(";") + "}";
        }).join("");
        const spec = {
          name: kfName(body),
          dur: "1000ms",
          tim: tm.easing && tm.easing !== "linear" && kfs.length === 2 ? tm.easing : "linear",
          del: "0ms",
          it: tm.iterations === Infinity ? "infinite" : String(tm.iterations),
          dir: tm.direction || "normal",
          fill: tm.fill && tm.fill !== "auto" ? tm.fill : "none",
          st: a.playState === "paused" ? "paused" : "running",
          tl: "auto",
          rs: "normal",
          re: "normal"
        };
        const tl = a.timeline;
        const isDoc = !tl || typeof DocumentTimeline !== "undefined" && tl instanceof DocumentTimeline;
        if (isDoc) {
          let rate = a.playbackRate;
          if (!rate) rate = 1;
          if (rate < 0) continue;
          let d = Number(ct.duration);
          if (!isFinite(d) || d <= 0) d = 1;
          const cur = a.currentTime === null || a.currentTime === void 0 ? 0 : Number(a.currentTime);
          spec.dur = fmt(d / rate) + "ms";
          spec.del = fmt((Number(tm.delay) - cur) / rate) + "ms";
        } else if (typeof ScrollTimeline !== "undefined" && tl instanceof ScrollTimeline) {
          spec.dur = "auto";
          spec.del = "0ms";
          if (typeof ViewTimeline !== "undefined" && tl instanceof ViewTimeline) {
            const sub = tl.subject;
            if (!sub || !sub.isConnected) continue;
            const nm = "--mht-vt" + ++kfN;
            addRaw(sub, "view-timeline-name:" + nm + ";view-timeline-axis:" + (tl.axis || "block") + ";");
            spec.tl = nm;
          } else {
            const src = tl.source;
            if (!(src === document.scrollingElement || src === document.documentElement)) continue;
            spec.tl = "scroll(root " + (tl.axis || "block") + ")";
          }
          try {
            const rs = a.rangeStart, re = a.rangeEnd;
            const str = function(v) {
              if (!v) return "normal";
              if (typeof v === "string") return v;
              if (v.rangeName) return v.rangeName + " " + String(v.offset);
              return String(v);
            };
            spec.rs = str(rs);
            spec.re = str(re);
          } catch (e) {
          }
        } else continue;
        addAnim(el, spec);
        rep.waapi++;
      } catch (e) {
      }
    }
  };
  const rec = { on: false, ctx: null, pre: /* @__PURE__ */ new Map(), cand: /* @__PURE__ */ new Map(), noisy: /* @__PURE__ */ new Set(), mc: /* @__PURE__ */ new Map(), obs: null, pos: [], posX: [], fixedCache: /* @__PURE__ */ new Map(), scratch: null };
  const readT1 = function(el, cs) {
    const c = new Array(T1.length), e = new Array(T1.length);
    const st = el.style;
    for (let i = 0; i < T1.length; i++) {
      let v = cs.getPropertyValue(T1[i]); if (T1[i] === 'transform' && el === document.body && rec.ctx && rec.ctx.geoOn && rec.ctx.geoOn()) v = rec.bodyT0 || 'none';
      c[i] = v;
      const iv = st ? st.getPropertyValue(T1[i]) : "";
      e[i] = iv || v;
    }
    return { c, e };
  };
  const CXN = ["width", "height", "min-width", "min-height", "max-width", "max-height", "top", "left", "right", "bottom", "margin-top", "margin-right", "margin-bottom", "margin-left", "padding-top", "padding-right", "padding-bottom", "padding-left", "background-position", "background-size", "object-position", "border-radius", "flex-basis", "gap", "text-shadow", "fill", "stroke", "stroke-width", "stroke-dasharray", "stroke-dashoffset", "backdrop-filter"];
const readCx = function (cs) {
    const o = {};
    for (let i = 0; i < CXN.length; i++) o[CXN[i]] = cs.getPropertyValue(CXN[i]);
    return o;
};
const xv = function (s, n) {
    return s.x[n] || s.cx && s.cx[n] || "";
};
const readInline = function(el) {
    const x = {};
    const st = el.style;
    if (!st) return x;
    for (let i = 0; i < st.length; i++) {
      const n = st[i];
      if (T1.indexOf(n) >= 0 || !INL.test(n)) continue;
      x[n] = st.getPropertyValue(n);
    }
    return x;
  };
  const parseOld = function(text) {
    const x = {};
    if (!text) return x;
    if (!rec.scratch) rec.scratch = document.createElement("div");
    rec.scratch.setAttribute("style", text);
    const st = rec.scratch.style;
    for (let i = 0; i < st.length; i++) {
      const n = st[i];
      if (T1.indexOf(n) >= 0 || !INL.test(n)) continue;
      x[n] = st.getPropertyValue(n);
    }
    return x;
  };
  const admit = function(el, why) {
    if (rec.cand.has(el)) return rec.cand.get(el);
    if (rec.cand.size >= opts.maxEl) return null;
    if (!el || el.nodeType !== 1 || skipTag[el.tagName] || ours(el)) return null;
    if (el.namespaceURI === "http://www.w3.org/2000/svg" && el.tagName !== "svg" && !el.style) return null;
    const c = { el, why, old: null, oldSeen: false, s: [] };
    rec.cand.set(el, c);
    return c;
  };
  const sample = function(c, p) {
    const el = c.el;
    const cs = getComputedStyle(el);
    const t = readT1(el, cs);
    c.s.push({ p, c: t.c, e: t.e, x: readInline(el), cx: readCx(cs), disp: cs.display });
  };
  api.mute = function(list) {
    if (!rec.on) return false;
    for (let i = 0; i < list.length; i++) {
      const t = list[i].target;
      if (!t || !rec.noisy.has(t)) return false;
    }
    return list.length > 0;
  };
  api.begin = async function(ctx) {
    if (!opts.scroll) return;
    const t0 = Date.now();
    rec.ctx = ctx; try { rec.bodyT0 = getComputedStyle(document.body).getPropertyValue('transform'); } catch (e) { rec.bodyT0 = 'none'; } if (ctx.tfsEl) { rec.tfsEl = ctx.tfsEl; rec.noisy.add(ctx.tfsEl); }
    const els = document.body ? document.body.getElementsByTagName("*") : [];
    const lim = Math.min(els.length, 15e3);
    let pre = 0, tierB = 0;
    for (let i = 0; i < lim; i++) {
      const el = els[i];
      if (skipTag[el.tagName] || ours(el)) continue;
      if (!el.style) continue;
      const cs = getComputedStyle(el);
      const t = readT1(el, cs);
      t.cx = readCx(cs); rec.pre.set(el, t);
      const o = parseFloat(t.c[0]);
      const inlineMotion = !!(el.style.opacity || el.style.transform || el.style.translate || el.style.scale || el.style.rotate);
      const wc = cs.willChange || "";
      let tierA = o < 0.999 || t.c[7] !== "visible" || inlineMotion && t.c[1] !== "none" || /transform|opacity/.test(wc) || !!el.style.getPropertyValue("offset-distance") || cs.animationName !== "none" && /paused/.test(cs.animationPlayState);
      if (tierA && pre < 700) {
        pre++;
        admit(el, "pre");
      } else if (t.c[1] !== "none" && tierB < 200) {
        tierB++;
        admit(el, "pre");
      }
    }
    rec.obs = new MutationObserver(function(list) {
      for (let i = 0; i < list.length; i++) {
        const m = list[i];
        const el = m.target;
        const an = m.attributeName || "";
        if (!el || el.nodeType !== 1 || an.indexOf("data-save-as-mht") === 0) continue;
        if (skipTag[el.tagName] || ours(el)) continue;
        rec.mc.set(el, (rec.mc.get(el) || 0) + 1);
        if (!rec.noisy.has(el)) rec.mutSeen = true;
        const c = admit(el, "mut");
        if (c && an === "style" && !c.oldSeen) {
          c.oldSeen = true;
          c.old = m.oldValue;
        }
        if (c && an === "class" && el !== document.body && el !== document.documentElement) {
          const ds = el.getElementsByTagName("*");
          for (let k = 0; k < ds.length && k < 40; k++) admit(ds[k], "desc");
        }
      }
    });
    rec.obs.observe(document.documentElement, { attributes: true, subtree: true, attributeOldValue: true });
    rec.on = true;
    undo.push(function() {
      try {
        rec.obs && rec.obs.disconnect();
      } catch (e) {
      }
      rec.on = false;
    });
    try {
      document.getAnimations().forEach(function(a) {
        const ef = a.effect;
        const el = ef && ef.target;
        if (!el) return;
        const tl = a.timeline;
        if (tl && typeof ScrollTimeline !== "undefined" && tl instanceof ScrollTimeline) return;
        const t = ef.getComputedTiming ? ef.getComputedTiming() : null;
        if (t && t.endTime === Infinity && a.playState === "running") {
          rec.noisy.add(el);
          rep.noisy++;
        }
      });
    } catch (e) {
    }
    await sleep(140);
    rec.mc.forEach(function(n, el) {
      if (n >= 3) {
        rec.noisy.add(el);
        rep.noisy++;
      }
    });
    rec.mc.clear();
    rec.mutSeen = false;
    rep.begin = Date.now() - t0;
  };
  api.frame = function(i, pos) {
    if (!rec.on) return true;
    if (i < 0) {
      if (rec.posX.indexOf(pos) < 0) rec.posX.push(pos);
    } else if (rec.pos.indexOf(pos) < 0) rec.pos.push(pos);
    rec.cand.forEach(function(c) {
      if (rec.noisy.has(c.el) || !c.el.isConnected) return;
      try {
        sample(c, pos);
      } catch (e) {
      }
    });
    rep.frames = (rep.frames || 0) + 1;
    if (i >= 3 && opts.idleVh > 0 && !rec.ctx.suspects && !rec.mutSeen && pos >= Math.min(rec.ctx.maxV, opts.idleVh * rec.ctx.vh)) {
      rep.idleStop = true;
      return false;
    }
    return true;
  };
  const fixedLike = function(el) {
    if (rec.fixedCache.has(el)) return rec.fixedCache.get(el);
    let r = false;
    for (let p = el, k = 0; p && p !== document.documentElement && p !== rec.tfsEl && k < 40; p = p.parentElement, k++) {
      const pos = getComputedStyle(p).position;
      if (pos === "fixed" || pos === "sticky") {
        r = true;
        break;
      }
    }
    rec.fixedCache.set(el, r);
    return r;
  };
  const buildSeq = function(c, withExtra) {
    const ctx = rec.ctx;
    const byPos = /* @__PURE__ */ new Map();
    c.s.forEach(function(s) {
      byPos.set(s.p, s);
    });
    const pre = rec.pre.get(c.el);
    const oldX = parseOld(c.old);
    const preS = pre ? { p: ctx.sy0, c: pre.c, e: pre.e, x: oldX, cx: pre.cx, disp: "" } : null;
    const first = c.s.length ? c.s[0] : null;
    const allPos = rec.pos.slice();
    if (withExtra) rec.posX.forEach(function(p) {
      if (allPos.indexOf(p) < 0) allPos.push(p);
    });
    if (allPos.indexOf(ctx.sy0) < 0) allPos.push(ctx.sy0);
    allPos.sort(function(a, b) {
      return a - b;
    });
    const seq = [];
    let started = false;
    for (let i = 0; i < allPos.length; i++) {
      const p = allPos[i];
      let s = byPos.get(p);
      if (s) started = true;
      else if (!started || !first) s = preS ? { p, c: preS.c, e: preS.e, x: preS.x, cx: preS.cx, disp: "" } : null;
      else {
        s = null;
      }
      if (!s) continue;
      seq.push(s);
    }
    return seq;
  };
  const varying = function(seq) {
    const props = [];
    for (let j = 0; j < T1.length; j++) {
      let diff = false;
      for (let i = 1; i < seq.length; i++) {
        if (seq[i].c[j] !== seq[0].c[j]) {
          diff = true;
          break;
        }
      }
      if (diff) props.push({ k: "t", j, name: T1[j] });
    }
    const names = {};
    seq.forEach(function(s) {
      Object.keys(s.x).forEach(function(n) {
        names[n] = 1;
      });
    });
    Object.keys(names).forEach(function(n) {
      let diff = false;
      for (let i = 1; i < seq.length; i++) {
        if (xv(seq[i], n) !== xv(seq[0], n)) {
          diff = true;
          break;
        }
      }
      if (diff) props.push({ k: "x", name: n });
    });
    return props;
  };
  const stateKey = function(s, props) {
    let k = "";
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      k += (p.k === "t" ? s.c[p.j] : xv(s, p.name)) + "\u0001";
    }
    return k;
  };
  const stepInterval = function(c) {
    if (!c.el.isConnected) return null;
    if (!rec.ctx.seen0.has(c.el) && !fixedLike(c.el)) return null;
    const seq = buildSeq(c, true);
    if (seq.length < 2) return null;
    const props = varying(seq);
    if (!props.length) return null;
    const keys = seq.map(function(s) {
      return stateKey(s, props);
    });
    let tr = 0, a = 0, b = 0;
    for (let i = 1; i < keys.length; i++) {
      if (keys[i] !== keys[i - 1]) {
        tr++;
        a = seq[i - 1].p;
        b = seq[i].p;
      }
    }
    if (tr !== 1) return null;
    return { a, b };
  };
  api.refine = async function() {
    if (!rec.on || !rec.ctx || !rec.ctx.goto) return;
    const ctx = rec.ctx;
    for (let round = 0; round < 8; round++) {
      if (Date.now() - ctx.t0 > ctx.maxMs * 0.8) break;
      const groups = /* @__PURE__ */ new Map();
      rec.cand.forEach(function(c) {
        if (rec.noisy.has(c.el)) return;
        let iv = null;
        try {
          iv = stepInterval(c);
        } catch (e) {
        }
        if (iv && iv.b - iv.a > 6) {
          const k = iv.a + "|" + iv.b;
          groups.set(k, (groups.get(k) || 0) + 1);
        }
      });
      let best = null, bn = 0;
      groups.forEach(function(n, k) {
        if (n > bn) {
          bn = n;
          best = k;
        }
      });
      if (!best) break;
      const ab = best.split("|").map(Number);
      const mid = Math.round((ab[0] + ab[1]) / 2);
      if (rec.pos.indexOf(mid) >= 0 || rec.posX.indexOf(mid) >= 0) break;
      await ctx.goto(mid);
      api.frame(-1, mid);
      rep.refine++;
    }
  };
  api.refine2 = async function () {
    if (!rec.on || !rec.ctx || !rec.ctx.goto) return;
    const ctx = rec.ctx;
    const step = Math.max(90, Math.round(ctx.vh * 0.12));
    const endBy = ctx.t0 + ctx.maxMs * 0.95;
    let extra = 0;
    for (let round = 0; round < 7 && extra < 60; round++) {
        if (Date.now() > endBy) break;
        const w = new Map();
        rec.cand.forEach(function (c) {
            if (rec.noisy.has(c.el) || !c.el.isConnected || !c.s.length) return;
            if (!ctx.seen0.has(c.el) && !fixedLike(c.el)) return;
            let seq, props;
            try {
                seq = buildSeq(c, true);
                if (seq.length < 2) return;
                props = varying(seq);
            } catch (e) {
                return;
            }
            if (!props.length) return;
            let prev = stateKey(seq[0], props);
            for (let i = 1; i < seq.length; i++) {
                const k = stateKey(seq[i], props);
                if (k !== prev && seq[i].p - seq[i - 1].p > step) {
                    const key = seq[i - 1].p + "|" + seq[i].p;
                    w.set(key, (w.get(key) || 0) + 1);
                }
                prev = k;
            }
        });
        if (!w.size) break;
        const list = Array.from(w.entries()).sort(function (a, b) {
            return b[1] - a[1];
        }).slice(0, 30);
        let did = 0;
        for (let q = 0; q < list.length; q++) {
            if (Date.now() > endBy || extra >= 60) break;
            const ab = list[q][0].split("|").map(Number);
            const mid = Math.round((ab[0] + ab[1]) / 2);
            if (rec.pos.indexOf(mid) >= 0 || rec.posX.indexOf(mid) >= 0) continue;
            await ctx.goto(mid);
            api.frame(-1, mid);
            extra++;
            did++;
        }
        if (!did) break;
    }
    if (extra) rec.adaptive = true;
    rep.adaptive = extra;
};
api.end = function() {
    if (!rec.on) return;
    const ctx = rec.ctx;
    const t0 = Date.now();
    try {
      rec.obs && rec.obs.disconnect();
    } catch (e) {
    }
    rec.on = false;
    const vh = ctx.vh;
    const maxV = Math.max(1, ctx.maxV, rec.pos.length ? Math.max.apply(null, rec.pos) : 0);
    const loopFor = function(f) {
      rec.cand.forEach(function(c) {
        if (rec.noisy.has(c.el) || !c.el.isConnected || !c.s.length) return;
        f(c);
      });
    };
    loopFor(function(c) {
      let seq, props;
      const trOf = function(q) {
        const pr = varying(q);
        let n = 0;
        for (let i = 1; i < q.length; i++) {
          if (stateKey(q[i], pr) !== stateKey(q[i - 1], pr)) n++;
        }
        return n;
      };
      try {
        seq = buildSeq(c, false);
        if (seq.length < 2) return;
        if (rec.posX.length && (ctx.seen0.has(c.el) || fixedLike(c.el))) {
          const s2 = buildSeq(c, true);
          if (rec.adaptive || trOf(s2) <= trOf(seq)) seq = s2;
        }
        props = varying(seq);
      } catch (e) {
        return;
      }
      if (!props.length) return;
      const el = c.el;
      if (seq.every(function(s) {
        return s.disp === "none";
      })) return;
      const key = function(s) {
        return stateKey(s, props);
      };
      const keys = seq.map(key);
      let tr = 0, ia = 0, ib = 0;
      for (let i = 1; i < keys.length; i++) {
        if (keys[i] !== keys[i - 1]) {
          tr++;
          ia = seq[i - 1].p;
          ib = seq[i].p;
        }
      }
      const decl = function(s) {
        let d = "";
        props.forEach(function(p) {
          if (p.k === "t") d += p.name + ":" + (s.e[p.j] || "initial") + ";";
          else d += p.name + ":" + (xv(s, p.name) || "unset") + ";";
        });
        return d;
      };
      let spec = null;
      const reveal = tr === 1 && !ctx.seen0.has(el) && !fixedLike(el);
      if (reveal) {
        let T = NaN;
        try {
          const r = el.getBoundingClientRect();
          if (r.width > 0 || r.height > 0) T = r.top + ctx.sy0;
        } catch (e) {
        }
        let sa = ia;
        if (isFinite(T)) sa = Math.max(ia, Math.min(ib, T - 0.95 * vh));
        const len = Math.max(60, Math.round(0.15 * vh));
        const sb = sa + len;
        const from = decl(seq[0]), to = decl(seq[seq.length - 1]);
        if (from === to) return;
const tt = W.__saveAsMhtTrg ? W.__saveAsMhtTrg.transitions(el, props, seq[0], seq[seq.length - 1]) : null;
if (tt) {
  tt.forEach(function (g) {
    let n = keyframes.get(g.body);
    if (!n) { n = '__mht_tt' + ++kfN; keyframes.set(g.body, n); }
    addAnim(el, { name: n, dur: g.dur, tim: g.tim, del: g.del, it: '1', dir: 'normal', fill: 'both', st: 'paused', tl: 'auto', rs: 'normal', re: 'normal' });
  });
  rep.reveals++;
  rep.tracks++;
  return;
}
        spec = {
          name: kfName("0%{" + from + "}100%{" + to + "}"),
          dur: "auto",
          tim: "linear",
          del: "0ms",
          it: "1",
          dir: "normal",
          fill: "both",
          st: "running",
          tl: "scroll(root block)",
          rs: Math.round(sa) + "px",
          re: Math.round(sb) + "px"
        };
        rep.reveals++;
      } else {
        const frames = [];
        for (let i = 0; i < seq.length; i++) {
          if (i > 0 && i < seq.length - 1 && keys[i] === keys[i - 1] && keys[i] === keys[i + 1]) continue;
          frames.push({ p: seq[i].p, d: decl(seq[i]) });
        }
        if (frames.length < 2) return;
        if (frames[0].p > 0) frames.unshift({ p: 0, d: frames[0].d });
        let body = "";
        frames.forEach(function(f) {
          body += fmt(Math.min(100, Math.max(0, f.p / maxV * 100))) + "%{" + f.d + "}";
        });
        const last = frames[frames.length - 1];
        if (last.p < maxV) body += "100%{" + last.d + "}";
        spec = {
          name: kfName(body),
          dur: "auto",
          tim: "linear",
          del: "0ms",
          it: "1",
          dir: "normal",
          fill: "both",
          st: "running",
          tl: "scroll(root block)",
          rs: "0px",
          re: Math.round(maxV) + "px"
        };
        rep.continuous++;
      }
      addAnim(el, spec);
      rep.tracks++;
    });
    rep.cands = rec.cand.size;
    rep.endMs = Date.now() - t0;
  };
  api.flush = function() {
    const out = [];
    const used = /* @__PURE__ */ new Set();
    let id = 0, size = 0;
    const targets = /* @__PURE__ */ new Set();
    regs.forEach(function(l, el) {
      targets.add(el);
    });
    rawRules.forEach(function(l, el) {
      targets.add(el);
    });
    targets.forEach(function(el) {
      if (!el.isConnected) return;
      const list = regs.get(el) || [];
      id++;
      el.setAttribute(ATTR, String(id));
      let rule = "[" + ATTR + '="' + id + '"]{' + (rawRules.get(el) || "");
      if (list.length) {
        const cols = { name: [], dur: [], tim: [], del: [], it: [], dir: [], fill: [], st: [], tl: [], rs: [], re: [] };
        try {
          const cs = getComputedStyle(el);
          const nm = cs.animationName;
          if (nm && nm !== "none") {
            const names = splitTop(nm);
            const cyc = function(v, d) {
              const a = splitTop(v || "");
              return a.length && a[0] ? a : [d];
            };
            const L = {
              dur: cyc(cs.animationDuration, "0s"),
              tim: cyc(cs.animationTimingFunction, "ease"),
              del: cyc(cs.animationDelay, "0s"),
              it: cyc(cs.animationIterationCount, "1"),
              dir: cyc(cs.animationDirection, "normal"),
              fill: cyc(cs.animationFillMode, "none"),
              st: cyc(cs.animationPlayState, "running"),
              tl: cyc(cs.animationTimeline, "auto"),
              rs: cyc(cs.animationRangeStart, "normal"),
              re: cyc(cs.animationRangeEnd, "normal")
            };
            for (let i = 0; i < names.length; i++) {
              cols.name.push(names[i]);
              Object.keys(L).forEach(function(k) {
                cols[k].push(L[k][i % L[k].length]);
              });
            }
          }
        } catch (e) {
        }
        list.forEach(function(sp) {
          used.add(sp.name);
          Object.keys(cols).forEach(function(k) {
            cols[k].push(sp[k === "name" ? "name" : k]);
          });
        });
        const P = [["name", "animation-name"], ["dur", "animation-duration"], ["tim", "animation-timing-function"], ["del", "animation-delay"], ["it", "animation-iteration-count"], ["dir", "animation-direction"], ["fill", "animation-fill-mode"], ["st", "animation-play-state"], ["tl", "animation-timeline"], ["rs", "animation-range-start"], ["re", "animation-range-end"]];
        P.forEach(function(p) {
          rule += p[1] + ":" + cols[p[0]].join(",") + " !important;";
        });
      }
      rule += "}";
      size += rule.length;
      if (size > opts.maxCss) {
        rep.skippedCss++;
        el.removeAttribute(ATTR);
        return;
      }
      out.push(rule);
    });
    let css = "";
    keyframes.forEach(function(name, body) {
      if (used.has(name)) css += "@keyframes " + name + "{" + body + "}\n";
    });
    css += out.join("\n");
    rep.targets = id;
    rep.cssBytes = css.length;
    return { css, rep };
  };
  if (opts.time) api.collectTime();
  return rep;
}
function mhtMotionFlushInPage() {
  const a = window["__saveAsMhtMo"];
  if (!a || !a.flush) return null;
  return a.flush();
}
function mhtMotionInjectInPage(css) {
  document.querySelectorAll("style[data-save-as-mht-motion]").forEach(function(el) {
    el.remove();
  });
  if (!css) return false;
  const st = document.createElement("style");
  st.setAttribute("data-save-as-mht-injected", "1");
  st.setAttribute("data-save-as-mht-motion", "1");
  st.textContent = css;
  (document.head || document.documentElement).appendChild(st);
  return true;
}
function mhtMotionClearInPage() {
  const a = window["__saveAsMhtMo"];
  if (a && a.clear) a.clear();
  document.querySelectorAll("[data-save-as-mht-mo]").forEach(function(el) {
    el.removeAttribute("data-save-as-mht-mo");
  });
}
async function mhtMotionTime(tabId) {
  if (!MHT_MOTION) return;
  try {
    const r = await chrome.scripting.executeScript({ target: { tabId }, world: "MAIN", func: mhtMotionInitInPage, args: [{ scroll: MHT_MOTION_SCROLL, time: MHT_MOTION_TIME, maxEl: MHT_MOTION_MAX_EL, maxCss: MHT_MOTION_MAX_CSS, idleVh: MHT_MOTION_IDLE_VH }] });
    const res = r && r[0] && r[0].result;
    if (res && res.waapi) console.log("SaveAsMHT: motion (Web Animations):", JSON.stringify(res));
  } catch (e) {
    console.warn("SaveAsMHT: motion init failed", e);
  }
}
async function mhtMotionApply(tabId) {
  if (!MHT_MOTION) return;
  try {
    const r = await chrome.scripting.executeScript({ target: { tabId }, world: "MAIN", func: mhtMotionFlushInPage });
    const res = r && r[0] && r[0].result;
    if (!res) return;
    console.log("SaveAsMHT: motion:", JSON.stringify(res.rep));
    if (res.css) await chrome.scripting.executeScript({ target: { tabId }, func: mhtMotionInjectInPage, args: [res.css] });
  } catch (e) {
    console.warn("SaveAsMHT: motion apply failed", e);
  }
}
async function mhtMotionCleanup(tabId) {
  if (!MHT_MOTION) return;
  try {
    await chrome.scripting.executeScript({ target: { tabId }, world: "MAIN", func: mhtMotionClearInPage });
  } catch (e) {
  }
}
// === END MhtMotion ===

// === MHT transform scroll (patch MhtTransformScroll) ===
// Some sites do not scroll the page at all: the body is locked (overflow: hidden) and a tall block is moved with a transform by the site's own script
// (smooth / virtual scrolling made of wheel events). A saved .mht has no scripts, so such a page could not be scrolled and none of its scroll animations
// could play. The scroll pass (MhtAnimState) replays the wheel input of the page through the whole extent of that block, the motion recorder (MhtMotion)
// writes what every element does on the way as scroll-driven CSS, and here, only for the time of the capture, the block is turned into an ordinary
// part of the page (no transform, no lock) so the saved page scrolls with its own scroll bar and the recorded animations play on it.
// Nothing stays changed: the helper style and the data-save-as-mht-tfs* attributes are removed right after the capture.
// Set MHT_TRANSFORM_SCROLL to false to switch the whole feature off.
const MHT_TRANSFORM_SCROLL = true;
// Runs inside the page (MAIN world: the block was found by the pass that runs in the same world)
function mhtTfsApplyInPage() {
  const W = window;
  const st = W.__saveAsMhtTfs;
  if (!st || !st.el || !st.el.isConnected || st.applied) return null;
  const el = st.el, de = document.documentElement, body = document.body;
  if (!body) return null;
  const wraps = [];
  for (let p = el.parentElement; p && p !== body && p !== de; p = p.parentElement) wraps.push(p);
  const H = Math.ceil(st.maxV + W.innerHeight);
  const css =
    'html[data-save-as-mht-tfsroot]{overflow-y:auto!important;height:auto!important}\n' +
    'body[data-save-as-mht-tfsroot]{overflow:visible!important;height:auto!important;min-height:' + H + 'px!important;position:relative!important}\n' +
    '[data-save-as-mht-tfswrap]{position:static!important;transform:none!important;overflow:visible!important;height:auto!important;max-height:none!important;clip-path:none!important}\n' +
    '[data-save-as-mht-tfs]{position:absolute!important;top:0!important;left:0!important;transform:none!important;translate:none!important}\n';
  el.setAttribute('data-save-as-mht-tfs', '1');
  wraps.forEach(function (p) { p.setAttribute('data-save-as-mht-tfswrap', '1'); });
  de.setAttribute('data-save-as-mht-tfsroot', '1');
  body.setAttribute('data-save-as-mht-tfsroot', '1');
  const s = document.createElement('style');
  s.setAttribute('data-save-as-mht-injected', '1');
  s.setAttribute('data-save-as-mht-tfsstyle', '1');
  s.textContent = css;
  (document.head || de).appendChild(s);
  st.applied = true;
  st.style = s;
  if (st.sy0 > 0) { try { W.scrollTo(0, st.sy0); } catch (e) { } }
  return { wraps: wraps.length, height: H, sy0: st.sy0 };
}
// Runs inside the page (MAIN world): puts everything that mhtTfsApplyInPage changed back
function mhtTfsCleanupInPage() {
  const W = window;
  const st = W.__saveAsMhtTfs;
  try {
    document.querySelectorAll('style[data-save-as-mht-tfsstyle]').forEach(function (e) { e.remove(); });
    document.querySelectorAll('[data-save-as-mht-tfs],[data-save-as-mht-tfswrap],[data-save-as-mht-tfsroot]').forEach(function (e) {
      e.removeAttribute('data-save-as-mht-tfs');
      e.removeAttribute('data-save-as-mht-tfswrap');
      e.removeAttribute('data-save-as-mht-tfsroot');
    });
  } catch (e) { }
  try { if (st && st.applied) W.scrollTo(0, 0); } catch (e) { }
  try { delete W.__saveAsMhtTfs; } catch (e) { W.__saveAsMhtTfs = null; }
}
async function mhtTfsApply(tabId) {
  if (!MHT_TRANSFORM_SCROLL) return;
  try {
    const r = await chrome.scripting.executeScript({ target: { tabId: tabId }, world: 'MAIN', func: mhtTfsApplyInPage });
    const res = r && r[0] && r[0].result;
    if (res) console.log('SaveAsMHT: transform scroll made native for the capture:', JSON.stringify(res));
  } catch (e) {
    console.warn('SaveAsMHT: transform scroll apply failed', e);
  }
}
async function mhtTfsCleanup(tabId) {
  if (!MHT_TRANSFORM_SCROLL) return;
  try {
    await chrome.scripting.executeScript({ target: { tabId: tabId }, world: 'MAIN', func: mhtTfsCleanupInPage });
  } catch (e) { }
}
// === END MhtTransformScroll ===// === MHT auto motion (patch MhtAutoMotion) ===
// A saved .mht has no scripts. Three things that a site does with scripts (or with a timer) were lost in it:
//  1) Endless motion that a script writes into the page on every frame (a marquee / ticker / "rail", a spinner): the saved page keeps
//     one frozen frame. The worker watches the page for a moment before the capture, finds the elements whose inline style is rewritten
//     on every frame, measures their motion and, if it is a steady endless translation (with a wrap-around) or a steady rotation,
//     writes it back as a plain CSS animation (translate / rotate property, linear, infinite) that a browser plays without any script.
//     The period of a wrap-around is taken from the wrap that was seen, or from the distance between two equal neighbours of the
//     moving block (a marquee repeats its text). The loop is kept inside the part of the block that covers the screen.
//  2) A finite CSS animation that a script starts when a block comes into view (a class such as is-inview is added: a handwriting
//     that is drawn, a text that slides in). The class is saved, so the animation plays once, right when the saved file is opened,
//     while the block is far below the screen, and nobody sees it. Such an animation (a block that is below the first screen) is written
//     as a scroll-driven animation (animation-timeline: scroll(root)) over a short piece of the scroll bar just before the block
//     reaches the screen, so it plays when the saved page is scrolled there. The keyframes stay the ones of the site.
//  3) A decorative video (muted, looping / autoplaying, without controls: a background video) is not part of an .mht, and a saved
//     page may not load anything that is not inside the file, so it stayed a still picture. Such a video is downloaded by the worker
//     and put into the saved page as a data: address, so it plays by itself. Videos that look like a player (controls, sound,
//     a player container, a very long file, a blob / stream address) are left alone: for them the poster frame is used as before.
// Nothing is scrolled and nothing stays changed: the helper style and the data-save-as-mht-lp / -sa / -dv attributes are removed
// right after the capture. Set MHT_AUTO_MOTION to false to switch the whole patch off, or one part off with its own constant.
const MHT_AUTO_MOTION = true;
const MHT_AUTO_LOOPS = true;
const MHT_AUTO_LOOPS_MS = 1300;
const MHT_AUTO_LOOPS_PROBE_MS = 450;
// Patch RailLoopRelative: the period of a saved endless loop is written in percent of the element's own size
// (a saved page has another font size / window / zoom than the live page, a pixel period makes the strip jump
// on every wrap) and the loop phase is made neutral so that the strip always covers the screen.
const MHT_LOOP_RELATIVE = true;
const MHT_AUTO_ONCE = true;
const MHT_DECOR_VIDEOS = true;
const MHT_DECOR_VIDEOS_MAX_COUNT = 40;
const MHT_DECOR_VIDEOS_MAX_ONE = 20 * 1024 * 1024;
const MHT_DECOR_VIDEOS_MAX_TOTAL = 120 * 1024 * 1024;
const MHT_DECOR_VIDEOS_MAX_DUR = 180;
const MHT_DECOR_VIDEOS_FETCH_MS = 90000;
let mhtDvList = [];
// Runs inside the page: watches the page, measures the endless motion of the elements that a script moves on every frame
async function mhtAutoLoopSampleInPage(opts) {
    const W = window;
    const KEY = '__saveAsMhtAutoLoop';
    try {
        if (W[KEY] && W[KEY].stop) W[KEY].stop();
    } catch (e) { }
    const skipTag = { SCRIPT: 1, STYLE: 1, LINK: 1, META: 1, TITLE: 1, BASE: 1, HEAD: 1, TEMPLATE: 1, NOSCRIPT: 1, HTML: 1, BODY: 1 };
    const counts = new Map();
    const track = new Map();
    const state = { specs: [], stop: null, rep: { tracked: 0, loops: 0, spins: 0 } };
    const obs = new MutationObserver(function (list) {
        for (let i = 0; i < list.length; i++) {
            const el = list[i].target;
            if (!el || el.nodeType !== 1 || skipTag[el.tagName]) continue;
            counts.set(el, (counts.get(el) || 0) + 1);
        }
    });
    obs.observe(document.documentElement, { attributes: true, subtree: true, attributeFilter: ['style'] });
    state.stop = function () {
        try { obs.disconnect(); } catch (e) { }
    };
    W[KEY] = state;
    const readM = function (el) {
        const t = getComputedStyle(el).transform;
        if (!t || t === 'none') return [1, 0, 0, 1, 0, 0];
        try {
            const m = new DOMMatrix(t);
            return [m.a, m.b, m.c, m.d, m.e, m.f];
        } catch (e) {
            return null;
        }
    };
    const frame = function () {
        return new Promise(function (resolve) {
            let done = false;
            const f = function () {
                if (!done) {
                    done = true;
                    resolve();
                }
            };
            try { requestAnimationFrame(f); } catch (e) { }
            setTimeout(f, 40);
        });
    };
    const t0 = performance.now();
    let probed = false;
    for (;;) {
        await frame();
        const now = performance.now();
        const spent = now - t0;
        counts.forEach(function (n, el) {
            if (n >= 5 && !track.has(el) && el.isConnected && track.size < 12) track.set(el, []);
        });
        track.forEach(function (arr, el) {
            if (!el.isConnected) return;
            const m = readM(el);
            if (m) arr.push({ t: now, m: m });
        });
        if (!probed && spent >= opts.probeMs) {
            probed = true;
            if (!track.size) break;
        }
        if (spent >= opts.ms) break;
    }
    try { obs.disconnect(); } catch (e) { }
    const median = function (a) {
        const s = a.slice().sort(function (x, y) { return x - y; });
        return s.length ? s[s.length >> 1] : 0;
    };
    const fit = function (ts, ys) {
        const n = ts.length;
        let st = 0, sy = 0;
        for (let i = 0; i < n; i++) {
            st += ts[i];
            sy += ys[i];
        }
        const mt = st / n, my = sy / n;
        let stt = 0, sty = 0, syy = 0;
        for (let i = 0; i < n; i++) {
            stt += (ts[i] - mt) * (ts[i] - mt);
            sty += (ts[i] - mt) * (ys[i] - my);
            syy += (ys[i] - my) * (ys[i] - my);
        }
        if (stt <= 0) return null;
        const k = sty / stt;
        const r2 = syy > 0 ? (sty * sty) / (stt * syy) : 0;
        return { k: k, r2: r2 };
    };
    // one number per sample (a position or an angle); wrap = true when a sudden jump back is a wrap-around of an endless loop
    const analyse = function (ts, vs, minRate, minR2, wrap) {
        const n = vs.length;
        if (n < 12) return null;
        const pairs = [];
        for (let i = 1; i < n; i++) {
            const dt = ts[i] - ts[i - 1];
            if (dt < 1) continue;
            pairs.push({ t: ts[i], dt: dt, dx: vs[i] - vs[i - 1], jump: 0 });
        }
        if (pairs.length < 10) return null;
        const s0 = median(pairs.map(function (p) { return p.dx / p.dt; }));
        if (Math.abs(s0) < minRate) return null;
        const jumps = [];
        let good = 0, bad = 0;
        pairs.forEach(function (p) {
            const expect = s0 * p.dt;
            const dev = p.dx - expect;
            if (wrap && Math.abs(dev) > Math.max(30, 8 * Math.abs(expect)) && Math.sign(dev) === -Math.sign(s0)) {
                p.jump = Math.abs(dev);
                jumps.push(p.jump);
            } else if (Math.abs(dev) <= Math.max(1.5, 0.6 * Math.abs(expect))) good++;
            else bad++;
        });
        if (good < 0.85 * (good + bad)) return null;
        const T = [ts[0]], C = [0];
        let cum = 0;
        pairs.forEach(function (p) {
            cum += p.jump ? s0 * p.dt : p.dx;
            T.push(p.t);
            C.push(cum);
        });
        const f = fit(T, C);
        if (!f || f.r2 < minR2 || Math.abs(f.k) < minRate) return null;
        return { rate: f.k * 1000, r2: f.r2, wrapW: jumps.length ? median(jumps) : 0 };
    };
    track.forEach(function (arr, el) {
        try {
            state.rep.tracked++;
            if (arr.length < 12) return;
            const ts = arr.map(function (s) { return s.t; });
            const xs = arr.map(function (s) { return s.m[4]; });
            const ys = arr.map(function (s) { return s.m[5]; });
            const ax = analyse(ts, xs, 0.006, 0.95, true);
            const ay = analyse(ts, ys, 0.006, 0.95, true);
            if (ax && (!ay || Math.abs(ax.rate) >= Math.abs(ay.rate) * 5)) {
                state.specs.push({ el: el, kind: 't', axis: 'x', v: ax.rate, wrapW: ax.wrapW });
                state.rep.loops++;
                return;
            }
            if (ay && (!ax || Math.abs(ay.rate) >= Math.abs(ax.rate) * 5)) {
                state.specs.push({ el: el, kind: 't', axis: 'y', v: ay.rate, wrapW: ay.wrapW });
                state.rep.loops++;
                return;
            }
            // steady rotation of an element that only rotates
            let still = true;
            arr.forEach(function (s) {
                const m = s.m;
                if (Math.abs(m[4]) > 0.6 || Math.abs(m[5]) > 0.6) still = false;
                if (Math.abs(m[0] * m[0] + m[1] * m[1] - (m[2] * m[2] + m[3] * m[3])) > 0.02) still = false;
            });
            if (!still) return;
            const ang = [];
            let prev = 0, acc = 0;
            arr.forEach(function (s, i) {
                const a = Math.atan2(s.m[1], s.m[0]) * 180 / Math.PI;
                if (i === 0) acc = a;
                else {
                    let d = a - prev;
                    d -= 360 * Math.round(d / 360);
                    acc += d;
                }
                prev = a;
                ang.push(acc);
            });
            const ar = analyse(ts, ang, 0.003, 0.97, false);
            if (ar) {
                state.specs.push({ el: el, kind: 'r', v: ar.rate });
                state.rep.spins++;
            }
        } catch (e) { }
    });
    return state.rep;
}
// Runs inside the page: writes what was measured, and the finite animations that wait for a scroll, as CSS into the page
function mhtAutoApplyInPage(opts) {
    const W = window;
    const KEY = '__saveAsMhtAutoLoop';
    const A_LOOP = 'data-save-as-mht-lp';
    const A_ONCE = 'data-save-as-mht-sa';
    const rep = { loops: 0, spins: 0, once: 0, scanned: 0, skippedCss: 0 };
    const skipTag = { SCRIPT: 1, STYLE: 1, LINK: 1, META: 1, TITLE: 1, BASE: 1, HEAD: 1, TEMPLATE: 1, NOSCRIPT: 1 };
    const ours = function (el) {
        return !!(el.id && el.id.indexOf('__save_as_mht') === 0) || el.hasAttribute('data-save-as-mht-injected');
    };
    const splitTop = function (s) {
        const out = [];
        let depth = 0, cur = '';
        for (let i = 0; i < s.length; i++) {
            const ch = s.charAt(i);
            if (ch === '(') depth++;
            else if (ch === ')') depth--;
            if (ch === ',' && depth === 0) {
                out.push(cur.trim());
                cur = '';
            } else cur += ch;
        }
        if (cur.trim() || out.length) out.push(cur.trim());
        return out;
    };
    const num = function (v) {
        return Math.round(v * 1000) / 1000;
    };
    const parseDur = function (s) {
        const m = /^(-?[\d.]+)(ms|s)$/.exec((s || '').trim());
        if (!m) return 0;
        return m[2] === 'ms' ? parseFloat(m[1]) / 1000 : parseFloat(m[1]);
    };
    const readM = function (el) {
        const t = getComputedStyle(el).transform;
        if (!t || t === 'none') return [1, 0, 0, 1, 0, 0];
        try {
            const m = new DOMMatrix(t);
            return [m.a, m.b, m.c, m.d, m.e, m.f];
        } catch (e) {
            return null;
        }
    };
    // what the element animates now (one entry per animation-name)
    const readAnims = function (cs) {
        const out = [];
        const nm = cs.animationName;
        if (!nm || nm === 'none') return out;
        const names = splitTop(nm);
        const cyc = function (v, d) {
            const a = splitTop(v || '');
            return a.length && a[0] ? a : [d];
        };
        const L = {
            dur: cyc(cs.animationDuration, '0s'),
            tim: cyc(cs.animationTimingFunction, 'ease'),
            del: cyc(cs.animationDelay, '0s'),
            it: cyc(cs.animationIterationCount, '1'),
            dir: cyc(cs.animationDirection, 'normal'),
            fill: cyc(cs.animationFillMode, 'none'),
            st: cyc(cs.animationPlayState, 'running'),
            tl: cyc(cs.animationTimeline, 'auto'),
            rs: cyc(cs.animationRangeStart, 'normal'),
            re: cyc(cs.animationRangeEnd, 'normal')
        };
        for (let i = 0; i < names.length; i++) {
            const e = { name: names[i] };
            Object.keys(L).forEach(function (k) {
                e[k] = L[k][i % L[k].length];
            });
            out.push(e);
        }
        return out;
    };
    const P = [['name', 'animation-name'], ['dur', 'animation-duration'], ['tim', 'animation-timing-function'], ['del', 'animation-delay'], ['it', 'animation-iteration-count'], ['dir', 'animation-direction'], ['fill', 'animation-fill-mode'], ['st', 'animation-play-state'], ['tl', 'animation-timeline'], ['rs', 'animation-range-start'], ['re', 'animation-range-end']];
    const rules = [];
    const frames = [];
    let ruleBytes = 0;
    let idLoop = 0, idOnce = 0, kfN = 0;
    const emit = function (el, attr, id, ents, extra) {
        let rule = '[' + attr + '="' + id + '"]{';
        P.forEach(function (p) {
            rule += p[1] + ':' + ents.map(function (e) { return e[p[0]]; }).join(',') + ' !important;';
        });
        rule += (extra || '') + '}';
        ruleBytes += rule.length;
        if (ruleBytes > 400000) {
            rep.skippedCss++;
            return false;
        }
        el.setAttribute(attr, String(id));
        rules.push(rule);
        return true;
    };
    // ---- 1) endless motion measured before the capture ----
    const st = W[KEY];
    if (opts.loops && st && st.specs) {
        const vw = W.innerWidth || document.documentElement.clientWidth || 1000;
        st.specs.forEach(function (spec) {
            try {
                const el = spec.el;
                if (!el || !el.isConnected) return;
                const cs = getComputedStyle(el);
                const ents = readAnims(cs);
                if (spec.kind === 'r') {
                    const sp = Math.abs(spec.v);
                    if (!(sp >= 3)) return;
                    const name = '__mht_lp' + ++kfN;
                    frames.push('@keyframes ' + name + '{from{rotate:0deg}to{rotate:' + (spec.v < 0 ? '-360' : '360') + 'deg}}');
                    ents.push({ name: name, dur: num(360 / sp) + 's', tim: 'linear', del: '0s', it: 'infinite', dir: 'normal', fill: 'none', st: 'running', tl: 'auto', rs: 'normal', re: 'normal' });
                    if (emit(el, A_LOOP, ++idLoop, ents)) rep.spins++;
                    return;
                }
                const m = readM(el);
                if (!m) return;
                const horiz = spec.axis === 'x';
                const xcap = horiz ? m[4] : m[5];
                const r = el.getBoundingClientRect();
                const size = horiz ? Math.max(r.width, el.scrollWidth || 0) : Math.max(r.height, el.scrollHeight || 0);
                let Wp = spec.wrapW;
                if (!(Wp > 20)) {
                    // the period is the distance between two equal neighbours (a marquee repeats its text)
                    const kids = el.children;
                    if (kids.length >= 2) {
                        const a = kids[0], b = kids[1];
                        const ta = (a.textContent || '').replace(/\s+/g, ' ').trim();
                        const tb = (b.textContent || '').replace(/\s+/g, ' ').trim();
                        const same = a.tagName === b.tagName && a.childElementCount === b.childElementCount && (ta ? ta === tb : a.innerHTML === b.innerHTML);
                        if (same) {
                            const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
                            Wp = Math.abs(horiz ? rb.left - ra.left : rb.top - ra.top);
                        }
                    }
                }
                if (!(Wp > 20) || Wp > size * 1.01) return;
                const v = Math.abs(spec.v);
                let top = xcap;
                if (horiz) {
                    const left0 = r.left - xcap;
                    const xMin = vw - (left0 + size);
                    const xMax = -left0;
                    if (spec.v < 0) {
                        for (let k = Math.max(0, Math.floor((xMax - xcap) / Wp)); k >= 0; k--) {
                            const c = xcap + Wp * k;
                            if (c - Wp >= xMin - 1 && c <= xMax + 1) {
                                top = c;
                                break;
                            }
                        }
                    } else {
                        for (let k = Math.max(0, Math.floor((xcap - xMin) / Wp)); k >= 0; k--) {
                            const c = xcap - Wp * k;
                            if (c >= xMin - 1 && c + Wp <= xMax + 1) {
                                top = c;
                                break;
                            }
                        }
                    }
                }
                let d0 = top - xcap;
                let d1 = spec.v < 0 ? d0 - Wp : d0 + Wp;
                let delay = spec.v < 0 ? -d0 / v : d0 / v;
                // Patch RailLoopRelative: describe the loop relative to the element's own size
                let relX = null;
                if (opts.rel) {
                    try {
                        const sc = horiz ? m[0] : m[3];
                        if (Math.abs(m[1]) < 0.001 && Math.abs(m[2]) < 0.001 && Math.abs(sc) > 0.001) {
                            // layout size of the element along the loop axis (translate % is relative to it)
                            const base = (horiz ? r.width : r.height) / Math.abs(sc);
                            if (base > 20 && Wp <= base * 1.01) {
                                let ratio = Wp / base;
                                const nCopies = Math.round(base / Wp);
                                // n identical copies: the period is exactly 1/n of the strip, whatever the font size is
                                if (nCopies >= 2 && Math.abs(base / Wp - nCopies) < 0.02) ratio = 1 / nCopies;
                                relX = { ratio: ratio, extra: '' };
                                const vp = horiz ? vw : (W.innerHeight || document.documentElement.clientHeight || 800);
                                const nat = (horiz ? r.left : r.top) - xcap;
                                // the strip covers the screen with (n-1) copies: run over [-1 period .. 0] of the element itself
                                if (Math.abs(sc - 1) < 0.001 && nat <= 1 && nat + base - base * ratio >= vp - 1) {
                                    d0 = spec.v < 0 ? 0 : -Wp;
                                    d1 = spec.v < 0 ? -Wp : 0;
                                    delay = 0;
                                    relX.extra = 'transform:matrix(' + [m[0], m[1], m[2], m[3], horiz ? 0 : m[4], horiz ? m[5] : 0].map(num).join(',') + ') !important;';
                                }
                            }
                        }
                    } catch (e) {
                        relX = null;
                    }
                }
                const pv = function (d) {
                    if (relX) {
                        const pct = Math.round(d / Wp * relX.ratio * 1e8) / 1e6;
                        return horiz ? 'translate:' + pct + '% 0' : 'translate:0 ' + pct + '%';
                    }
                    return horiz ? 'translate:' + num(d) + 'px 0' : 'translate:0 ' + num(d) + 'px';
                };
                const name = '__mht_lp' + ++kfN;
                frames.push('@keyframes ' + name + '{from{' + pv(d0) + '}to{' + pv(d1) + '}}');
                ents.push({ name: name, dur: num(Wp / v) + 's', tim: 'linear', del: num(delay) + 's', it: 'infinite', dir: 'normal', fill: 'none', st: 'running', tl: 'auto', rs: 'normal', re: 'normal' });
                if (emit(el, A_LOOP, ++idLoop, ents, relX && relX.extra)) rep.loops++;
            } catch (e) { }
        });
    }
    // ---- 2) finite CSS animations of blocks below the first screen: they would play unseen when the saved file is opened ----
    if (opts.once && document.body) {
        const vh = W.innerHeight || document.documentElement.clientHeight || 800;
        const sy = W.scrollY || document.documentElement.scrollTop || 0;
        const maxV = Math.max(0, (document.documentElement.scrollHeight || 0) - vh);
        const len = Math.max(80, Math.round(vh * 0.3));
        const fixedCache = new Map();
        const fixedUp = function (el) {
            let r = false;
            for (let p = el, k = 0; p && p !== document.documentElement && k < 40; p = p.parentElement, k++) {
                if (fixedCache.has(p)) {
                    r = fixedCache.get(p);
                    break;
                }
                if (getComputedStyle(p).position === 'fixed') {
                    r = true;
                    break;
                }
            }
            fixedCache.set(el, r);
            return r;
        };
        const all = document.body.getElementsByTagName('*');
        const lim = Math.min(all.length, 20000);
        for (let i = 0; i < lim; i++) {
            const el = all[i];
            try {
                if (skipTag[el.tagName] || ours(el)) continue;
                const cs = getComputedStyle(el);
                const nm = cs.animationName;
                if (!nm || nm === 'none') continue;
                rep.scanned++;
                const ents = readAnims(cs);
                let geo;
                let changed = false;
                ents.forEach(function (e) {
                    if (!e.name || e.name === 'none' || e.name.indexOf('__mht_') === 0) return;
                    if (e.it === 'infinite' || e.st !== 'running') return;
                    const itn = parseFloat(e.it);
                    if (!(itn > 0) || !isFinite(itn)) return;
                    if (e.tl && e.tl !== 'auto') return;
                    if (!(parseDur(e.dur) > 0)) return;
                    if (geo === undefined) {
                        geo = null;
                        if (cs.display !== 'none' && el.getClientRects().length && !fixedUp(el)) {
                            const r = el.getBoundingClientRect();
                            const T = r.top + sy;
                            if (T >= vh * 0.95) geo = { T: T };
                        }
                    }
                    if (!geo) return;
                    let a = Math.round(geo.T - vh * 0.9);
                    a = Math.max(0, Math.min(a, Math.max(0, maxV - len)));
                    e.dur = 'auto';
                    e.del = '0s';
                    e.it = '1';
                    e.fill = 'both';
                    e.tl = 'scroll(root block)';
                    e.rs = a + 'px';
                    e.re = (a + len) + 'px';
                    changed = true;
                });
                if (changed && emit(el, A_ONCE, ++idOnce, ents)) rep.once++;
            } catch (e) { }
        }
    }
    if (rules.length) {
        document.querySelectorAll('style[data-save-as-mht-auto]').forEach(function (s) { s.remove(); });
        const style = document.createElement('style');
        style.setAttribute('data-save-as-mht-injected', '1');
        style.setAttribute('data-save-as-mht-auto', '1');
        style.textContent = frames.join('\n') + '\n' + rules.join('\n');
        (document.head || document.documentElement).appendChild(style);
    }
    return rep;
}
// Runs inside the page (in every frame): puts everything of this patch back
function mhtAutoCleanupInPage() {
    const W = window;
    const KEY = '__saveAsMhtAutoLoop';
    try {
        if (W[KEY] && W[KEY].stop) W[KEY].stop();
        delete W[KEY];
    } catch (e) { }
    const shadowOf = function (el) {
        try {
            const dom = chrome.dom;
            if (dom && dom.openOrClosedShadowRoot) return dom.openOrClosedShadowRoot(el) || null;
        } catch (e) { }
        return el.shadowRoot || null;
    };
    const walk = function (root) {
        root.querySelectorAll('[data-save-as-mht-lp],[data-save-as-mht-sa],[data-save-as-mht-dv]').forEach(function (el) {
            el.removeAttribute('data-save-as-mht-lp');
            el.removeAttribute('data-save-as-mht-sa');
            el.removeAttribute('data-save-as-mht-dv');
        });
        root.querySelectorAll('style[data-save-as-mht-auto]').forEach(function (s) { s.remove(); });
        const all = root.querySelectorAll('*');
        for (let i = 0; i < all.length; i++) {
            const sr = shadowOf(all[i]);
            if (sr) walk(sr);
        }
    };
    walk(document);
}
async function mhtLoopSample(tabId) {
    if (!MHT_AUTO_MOTION || !MHT_AUTO_LOOPS) return;
    try {
        const r = await chrome.scripting.executeScript({ target: { tabId: tabId }, func: mhtAutoLoopSampleInPage, args: [{ ms: MHT_AUTO_LOOPS_MS, probeMs: MHT_AUTO_LOOPS_PROBE_MS }] });
        const res = r && r[0] && r[0].result;
        if (res && res.tracked) console.log('SaveAsMHT: endless motion watched:', JSON.stringify(res));
    } catch (e) {
        console.warn('SaveAsMHT: endless motion watch failed', e);
    }
}
async function mhtAutoApply(tabId) {
    if (!MHT_AUTO_MOTION) return;
    try {
        const r = await chrome.scripting.executeScript({ target: { tabId: tabId }, func: mhtAutoApplyInPage, args: [{ loops: MHT_AUTO_LOOPS, once: MHT_AUTO_ONCE && !MHT_VIEW_TRIGGER, rel: MHT_LOOP_RELATIVE }] });
        const res = r && r[0] && r[0].result;
        if (res) console.log('SaveAsMHT: auto motion:', JSON.stringify(res));
    } catch (e) {
        console.warn('SaveAsMHT: auto motion failed', e);
    }
    await mhtDecorVideosTag(tabId);
}
async function mhtAutoCleanup(tabId) {
    try {
        await chrome.scripting.executeScript({ target: { tabId: tabId, allFrames: true }, func: mhtAutoCleanupInPage });
    } catch (e) { }
    mhtDvList = [];
}
// Runs inside the page (in every frame): marks the decorative videos
function mhtDecorVideosTagInPage(maxDur, keep) {
    const A = 'data-save-as-mht-dv';
    const out = [];
    const token = Math.random().toString(36).slice(2, 8);
    const shadowOf = function (el) {
        try {
            const dom = chrome.dom;
            if (dom && dom.openOrClosedShadowRoot) return dom.openOrClosedShadowRoot(el) || null;
        } catch (e) { }
        return el.shadowRoot || null;
    };
    const roots = [];
    const walk = function (root) {
        roots.push(root);
        const all = root.querySelectorAll('*');
        for (let i = 0; i < all.length; i++) {
            const sr = shadowOf(all[i]);
            if (sr) walk(sr);
        }
    };
    walk(document);
    let n = 0;
    roots.forEach(function (root) {
        if (!keep) root.querySelectorAll('video[' + A + ']').forEach(function (v) { v.removeAttribute(A); });
        root.querySelectorAll('video').forEach(function (v) {
            try {
                if (v.controls || v.hasAttribute('controls')) return;
                if (keep && v.hasAttribute(A)) return;
                if (v.closest('[data-save-as-mht-car-hide]')) return; // the hidden original of a saved carousel (its layers are shown)
                // (patch MhtDecorVideoPlay) a copy made by the extension (a row of a list, a layer of a carousel) loses the muted property
                // (a site sets the property, not the attribute): a looping copy without controls counts as muted
                const muted = v.muted || v.defaultMuted || v.hasAttribute('muted') || (!!v.closest('[data-save-as-mht-injected]') && (v.loop || v.hasAttribute('loop')));
                const loop = v.loop || v.hasAttribute('loop');
                const auto = v.autoplay || v.hasAttribute('autoplay') || (!v.paused && !v.ended);
                if (!muted || !(loop || auto)) return;
                let url = v.currentSrc || v.src || '';
                if (!url) {
                    const s = v.querySelector('source[src]');
                    if (s) url = s.src;
                }
                if (!/^https?:/i.test(url)) return;
                if (/\.(m3u8|mpd)([?#]|$)/i.test(url)) return;
                const d = v.duration;
                if (isFinite(d) && d > maxDur) return;
                if (!(muted && loop && auto)) {
                    for (let p = v.parentElement, k = 0; p && k < 8; p = p.parentElement, k++) {
                        const cn = p.className && typeof p.className === 'object' ? p.className.baseVal : p.className;
                        const s = (cn || '') + ' ' + (p.id || '') + ' ' + (p.getAttribute('role') || '');
                        if (/player|plyr|vjs|video-js|jwplayer|mejs|lightbox|modal/i.test(s)) return;
                    }
                }
                const id = token + '-' + (n++);
                v.setAttribute(A, id);
                out.push({ id: id, url: url, loop: !!loop, auto: !!auto });
            } catch (e) { }
        });
    });
    return out;
}
function mhtVideoMime(b64, headerType, url) {
    const ht = (headerType || '').split(';')[0].trim().toLowerCase();
    if (/^video\//.test(ht)) return ht;
    let s = '';
    try { s = atob(b64.slice(0, 64)); } catch (e) { }
    if (s.slice(4, 8) === 'ftyp') return 'video/mp4';
    if (s.slice(0, 4) === '\x1A\x45\xDF\xA3') return 'video/webm';
    if (s.slice(0, 4) === 'OggS') return 'video/ogg';
    if (/\.webm([?#]|$)/i.test(url)) return 'video/webm';
    if (/\.ogv([?#]|$)/i.test(url)) return 'video/ogg';
    if (/\.(mp4|m4v|mov)([?#]|$)/i.test(url)) return 'video/mp4';
    return null;
}
async function mhtFetchVideo(url) {
    const ctl = new AbortController();
    const timer = setTimeout(function () { ctl.abort(); }, MHT_DECOR_VIDEOS_FETCH_MS);
    try {
        const r = await fetch(url, { credentials: 'omit', cache: 'force-cache', signal: ctl.signal });
        if (!r.ok) return null;
        if (r.status === 206) {
            const cr = /^bytes 0-(\d+)\/(\d+)$/.exec(r.headers.get('content-range') || '');
            if (!cr || Number(cr[1]) + 1 !== Number(cr[2])) return null;
        }
        const len = Number(r.headers.get('content-length') || 0);
        if (len > MHT_DECOR_VIDEOS_MAX_ONE) {
            ctl.abort();
            return null;
        }
        const buf = await r.arrayBuffer();
        if (!buf.byteLength || buf.byteLength > MHT_DECOR_VIDEOS_MAX_ONE) return null;
        const b64 = mhtBufToB64(buf);
        const mime = mhtVideoMime(b64, r.headers.get('content-type'), url);
        return mime ? { b64: b64, mime: mime } : null;
    } catch (e) {
        return null;
    } finally {
        clearTimeout(timer);
    }
}
// Marks the decorative videos of the tab and starts to download them (the result is awaited when the capture is ready)
async function mhtDecorVideosTag(tabId, more) {
    if (!more) mhtDvList = [];
    if (!MHT_AUTO_MOTION || !MHT_DECOR_VIDEOS) return;
    if (!(await mhtSettings()).saveDecorVideos) return; // option "Save decorative videos" is off: only the screenshots of the videos are saved
    try {
        const res = await chrome.scripting.executeScript({ target: { tabId: tabId, allFrames: true }, func: mhtDecorVideosTagInPage, args: [MHT_DECOR_VIDEOS_MAX_DUR, !!more] });
        const list = [];
        (res || []).forEach(function (r) {
            (r.result || []).forEach(function (it) { list.push(it); });
        });
        const byUrl = new Map();
        // (patch MhtDecorVideoPlay) the second search (after the carousels) adds to the list; a known address is not downloaded twice
        const keep = more ? mhtDvList.slice() : [];
        keep.forEach(function (it) { if (!byUrl.has(it.url)) byUrl.set(it.url, it.p); });
        list.forEach(function (it) {
            if (keep.length >= MHT_DECOR_VIDEOS_MAX_COUNT) return;
            if (!byUrl.has(it.url)) byUrl.set(it.url, mhtFetchVideoAnim(it.url));
            it.p = byUrl.get(it.url);
            keep.push(it);
        });
        mhtDvList = keep;
        if (keep.length) console.log('SaveAsMHT: decorative videos found:', keep.map(function (it) { return it.url; }).join(' '));
    } catch (e) {
        console.warn('SaveAsMHT: decorative video search failed', e);
    }
}
// === MHT decorative videos as animated pictures (patch MhtDecorVideoAnim) ===
// Chrome opens an .mht sandboxed and without scripts: autoplay does not work there and every <video> gets the browser's own
// player controls. An animated picture plays without both, so every downloaded decorative video is turned into an animated
// WebP in the offscreen document of the extension (offscreen.html, dist/offscreen.js) right after the download (the work runs
// while the page is still being prepared), and the <video> of the saved HTML becomes an <img>. A video that could not be
// turned stays an embedded video (as before). Set MHT_DECOR_ANIM to false to keep the videos.
const MHT_DECOR_ANIM = true;
const MHT_DECOR_ANIM_OPTS = { fps: 10, maxSec: 10, maxFrames: 80, maxW: 480, quality: 0.75, maxBytes: 10 * 1024 * 1024 };
const MHT_DECOR_ANIM_PARALLEL = 3;
const MHT_DECOR_ANIM_MS = 45000;
let mhtDvAnimReady = null;
let mhtDvAnimActive = 0;
function mhtDvAnimDoc() {
    if (!mhtDvAnimReady) mhtDvAnimReady = (async function () {
        if (!chrome.offscreen) { console.warn('SaveAsMHT: no chrome.offscreen (permission "offscreen"): decorative videos stay videos'); return false; }
        try {
            if (chrome.runtime.getContexts) {
                const l = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
                if (l && l.length) return true;
            }
            await chrome.offscreen.createDocument({ url: 'offscreen.html', reasons: ['BLOBS'], justification: 'turns the decorative videos of a saved page into animated pictures' });
            return true;
        } catch (e) {
            if (/single offscreen|already/i.test(String(e && e.message))) return true;
            console.warn('SaveAsMHT: offscreen document failed', e);
            return false;
        }
    })();
    return mhtDvAnimReady;
}
async function mhtDvAnim(got) {
    if (!MHT_DECOR_ANIM || !(await mhtDvAnimDoc())) return null;
    while (mhtDvAnimActive >= MHT_DECOR_ANIM_PARALLEL) await new Promise(function (r) { setTimeout(r, 50); });
    mhtDvAnimActive++;
    try {
        const r = await Promise.race([
            chrome.runtime.sendMessage({ target: 'mht-offscreen', type: 'anim', b64: got.b64, mime: got.mime, opts: MHT_DECOR_ANIM_OPTS }),
            new Promise(function (res) { setTimeout(function () { res({ error: 'timeout' }); }, MHT_DECOR_ANIM_MS); }),
        ]);
        if (r && r.b64) return r;
        console.log('SaveAsMHT: a decorative video stays a video:', (r && r.error) || 'no answer');
        return null;
    } catch (e) {
        console.log('SaveAsMHT: a decorative video stays a video:', String((e && e.message) || e));
        return null;
    } finally {
        mhtDvAnimActive--;
    }
}
async function mhtDvAnimClose() {
    const p = mhtDvAnimReady;
    mhtDvAnimReady = null;
    if (!p || !(await p)) return;
    try { await chrome.offscreen.closeDocument(); } catch (e) { }
}
// the download of a decorative video, and its animated picture made as soon as the video is there
function mhtFetchVideoAnim(url) {
    return mhtFetchVideo(url).then(function (got) {
        if (!got || !MHT_DECOR_ANIM) return got;
        return mhtDvAnim(got).then(function (a) { if (a) got.anim = a; return got; }, function () { return got; });
    });
}
// <video ...> start tag -> <img> with the same attributes (class, style, sizes, data-, aria- ...) without the ones of a player
function mhtDvImgTag(tag, imgUrl) {
    const drop = /^(src|srcset|poster|autoplay|loop|muted|playsinline|webkit-playsinline|preload|controls|controlslist|disablepictureinpicture|disableremoteplayback|crossorigin|pip|type|alt)$/i;
    let attrs = '';
    tag.replace(/^<video/i, '').replace(/\/?>$/, '').replace(/([^\s"'<>\/=]+)(\s*=\s*("[^"]*"|'[^']*'|[^\s"'=<>`]+))?/g, function (all, name) {
        if (!drop.test(name)) attrs += ' ' + all;
        return '';
    });
    return '<img' + attrs + ' alt="" src="' + imgUrl + '">';
}
// === END MhtDecorVideoAnim (functions) ===
// Changes the marked <video> start tags (and the <source> that the browser picked) of one HTML document: src becomes a data: address
function mhtDvPatchHtml(html, items) {
    let out = '';
    let pos = 0;
    let patched = 0;
    const re = /<video\b/gi;
    let m;
    const setSrcRaw = function (tag, dataUrl) {
        return tag.replace(/(\ssrc\s*=\s*)("[^"]*"|'[^']*'|[^\s>]+)/i, function (all, a) { return a + '"' + dataUrl + '"'; });
    };
    // (patch MhtDecorVideoPlay) the <source> that gets the data gets its real type too (a .webm address may serve MP4)
    const setSrc = function (tag, dataUrl) {
        const t = setSrcRaw(tag, dataUrl);
        const mime = /^data:([^;,]+)/.exec(dataUrl);
        return mime && /^<source\b/i.test(t) && /\stype\s*=/i.test(t) ? t.replace(/\stype\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/i, ' type="' + mime[1] + '"') : t;
    };
    const addFlag = function (tag, name) {
        if (new RegExp('\\s' + name + '(?=[\\s=/>])', 'i').test(tag)) return tag;
        return tag.replace(/(\s*\/?>)$/, function (x) { return ' ' + name + x; });
    };
    while ((m = re.exec(html)) !== null) {
        const start = m.index;
        const end = mhtTagEnd(html, start);
        if (end < 0) break;
        let tag = html.slice(start, end + 1);
        const im = /\sdata-save-as-mht-dv="([^"]*)"/.exec(tag);
        if (!im) continue;
        tag = tag.replace(/\sdata-save-as-mht-dv="[^"]*"/, '');
        const it = items.get(im[1]);
        if (!it) {
            out += html.slice(pos, start) + tag;
            pos = end + 1;
            re.lastIndex = end + 1;
            continue;
        }
        // (patch MhtDecorVideoAnim) the whole <video>...</video> becomes one animated <img>
        if (it.imgUrl) {
            const rcv = /<\/video\s*>/gi;
            rcv.lastIndex = end + 1;
            const cv = rcv.exec(html);
            const stop = cv ? cv.index + cv[0].length : end + 1;
            out += html.slice(pos, start) + mhtDvImgTag(tag, it.imgUrl);
            pos = stop;
            re.lastIndex = stop;
            patched++;
            continue;
        }
        let inner = '';
        let innerEnd = end + 1;
        if (/\ssrc\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/i.test(tag)) {
            tag = setSrc(tag, it.dataUrl);
        } else {
            const rc = /<\/video/gi;
            rc.lastIndex = end + 1;
            const cm = rc.exec(html);
            innerEnd = cm ? cm.index : end + 1;
            inner = html.slice(end + 1, innerEnd);
            const rs = /<source\b/gi;
            let sm;
            let firstTag = null;
            let done = false;
            let rebuilt = '';
            let ipos = 0;
            while (!done && (sm = rs.exec(inner)) !== null) {
                const se = mhtTagEnd(inner, sm.index);
                if (se < 0) break;
                const stag = inner.slice(sm.index, se + 1);
                const sv = /\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(stag);
                if (!sv) continue;
                const sUrl = sv[1] || sv[2] || sv[3] || '';
                if (firstTag === null) firstTag = { s: sm.index, e: se, tag: stag };
                if (mhtNormUrl(sUrl) === mhtNormUrl(it.url)) {
                    rebuilt += inner.slice(ipos, sm.index) + setSrc(stag, it.dataUrl);
                    ipos = se + 1;
                    done = true;
                }
            }
            if (!done && firstTag) {
                rebuilt += inner.slice(ipos, firstTag.s) + setSrc(firstTag.tag, it.dataUrl);
                ipos = firstTag.e + 1;
                done = true;
            }
            if (!done) {
                out += html.slice(pos, start) + tag;
                pos = end + 1;
                re.lastIndex = end + 1;
                continue;
            }
            inner = rebuilt + inner.slice(ipos);
        }
        tag = addFlag(tag, 'muted');
        tag = addFlag(tag, 'playsinline');
        // (patch MhtDecorVideoPlay) a saved page has no scripts: a decorative (muted) video that the site started by a script
        // (on hover, when it comes into view) plays only with autoplay; preload="none" would keep it from loading
        tag = addFlag(tag, 'autoplay');
        tag = tag.replace(/\spreload\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/i, ' preload="auto"');
        if (it.loop) tag = addFlag(tag, 'loop');
        out += html.slice(pos, start) + tag + inner;
        pos = innerEnd;
        re.lastIndex = innerEnd;
        patched++;
    }
    out += html.slice(pos);
    return { html: out, patched: patched };
}
// Puts the downloaded decorative videos into the saved HTML documents (as data: addresses: a page of an .mht plays a video only from there)
async function mhtEmbedDecorVideos(mhtmlText, pageUrl) {
    if (!MHT_AUTO_MOTION || !MHT_DECOR_VIDEOS || !mhtDvList.length) return mhtmlText;
    try {
        const items = new Map();
        let total = 0;
        let anims = 0;
        for (let i = 0; i < mhtDvList.length; i++) {
            const it = mhtDvList[i];
            const got = await it.p;
            if (!got) continue;
            const size = got.anim ? got.anim.b64.length : got.b64.length;
            if (total + size > MHT_DECOR_VIDEOS_MAX_TOTAL * 1.4) continue;
            total += size;
            // (patch MhtDecorVideoAnim) the animated picture replaces the video when there is one
            items.set(it.id, { url: it.url, loop: it.loop, auto: it.auto, dataUrl: 'data:' + got.mime + ';base64,' + got.b64, imgUrl: got.anim ? 'data:image/webp;base64,' + got.anim.b64 : '' });
            if (got.anim) anims++;
        }
        await mhtDvAnimClose();
        if (anims) console.log('SaveAsMHT: decorative videos saved as animated pictures (they play without scripts and without a click):', anims);
        if (!items.size) return mhtmlText;
        const bm = mhtmlText.slice(0, 4096).match(/boundary="([^"]+)"/);
        if (!bm) return mhtmlText;
        const sep = '--' + bm[1];
        const chunks = mhtmlText.split(sep);
        let patched = 0;
        for (let i = 1; i < chunks.length; i++) {
            const c = chunks[i];
            if (c.slice(0, 2) === '--') break;
            const e = c.indexOf('\r\n\r\n');
            if (e < 0) continue;
            const raw = c.slice(0, e);
            const head = raw.replace(/\r\n[ \t]+/g, '');
            const get = function (name) {
                const hm = head.match(new RegExp('^' + name + ':[ \\t]*(.*)$', 'im'));
                return hm ? hm[1].trim() : '';
            };
            if (get('Content-Type').toLowerCase().split(';')[0].trim() !== 'text/html') continue;
            const enc = get('Content-Transfer-Encoding').toLowerCase();
            const text = mhtDecodeText({ type: 'text/html', enc: enc, loc: get('Content-Location'), body: c.slice(e + 4) });
            if (text.indexOf('data-save-as-mht-dv=') < 0) continue;
            const r = mhtDvPatchHtml(text, items);
            if (!r.patched) continue;
            const b64 = (enc === 'quoted-printable' || enc === 'base64') ? btoa(r.html) : mhtUtf8ToB64(r.html);
            const newHead = /^Content-Transfer-Encoding:/im.test(raw)
                ? raw.replace(/^Content-Transfer-Encoding:.*$/im, 'Content-Transfer-Encoding: base64')
                : raw + '\r\nContent-Transfer-Encoding: base64';
            chunks[i] = newHead + '\r\n\r\n' + (b64.match(/.{1,76}/g) || []).join('\r\n') + '\r\n';
            patched += r.patched;
        }
        if (!patched) return mhtmlText;
        console.log('SaveAsMHT: decorative videos embedded in the saved page:', patched);
        return chunks.join(sep);
    } catch (e) {
        console.warn('SaveAsMHT: embedding decorative videos failed', e);
        return mhtmlText;
    }
}
// === END MhtAutoMotion ===


//# sourceMappingURL=worker.js.map
// === MHT view trigger (patch MhtViewTrigger) ===
// A finite animation (CSS animation, or a reveal made with a CSS transition) that a site starts when a block comes
// onto the screen is saved with its OWN duration, delay and easing (time based, not tied to the scroll bar). In the
// saved page it waits paused and starts when the block reaches the same place of the screen as on the live site:
// a view timeline of the block (inset = the rootMargin of the site's observer, range = its threshold) sets a flag on
// <html>, a style query sees the flag and lets the animation run. No pixel positions of the scroll bar are stored,
// so another window size or zoom does not move the start. Set MHT_VIEW_TRIGGER to false for the old behaviour.
const MHT_VIEW_TRIGGER = true;
// extra time that the scroll pass gets for the small measuring steps of the recorder (FINE_MS in mhtTrgRecorderInPage)
const MHT_TRIG_FINE_MS = 12000;
// start used when nothing was measured: the same as rootMargin "0px 0px -10% 0px"
const MHT_TRIG_DEFAULT_MARGIN = '-10%';
// Runs inside the page (isolated world), after mhtAutoApplyInPage
function mhtViewTriggerApplyInPage(opts) {
    const W = window;
    const A = 'data-save-as-mht-sa';
    const AV = 'data-save-as-mht-sv';
    const AR = 'data-save-as-mht-sroot';
    const AT = 'data-save-as-mht-trg';
    const root = document.documentElement;
    const body = document.body;
    const rep = { targets: 0, triggers: 0, measured: 0, assumed: 0, transitions: 0 };
    if (!body) return rep;
    const skipTag = { SCRIPT: 1, STYLE: 1, LINK: 1, META: 1, TITLE: 1, BASE: 1, HEAD: 1, TEMPLATE: 1, NOSCRIPT: 1 };
    const splitTop = function (s) {
        const out = [];
        let depth = 0, cur = '';
        for (let i = 0; i < s.length; i++) {
            const ch = s.charAt(i);
            if (ch === '(') depth++;
            else if (ch === ')') depth--;
            if (ch === ',' && depth === 0) {
                out.push(cur.trim());
                cur = '';
            } else cur += ch;
        }
        if (cur.trim() || out.length) out.push(cur.trim());
        return out;
    };
    const seconds = function (s) {
        const v = parseFloat(s);
        if (!isFinite(v)) return 0;
        return /ms$/.test((s || '').trim()) ? v / 1000 : v;
    };
    const P = [['name', 'animationName', 'animation-name', 'none'], ['dur', 'animationDuration', 'animation-duration', '0s'], ['tim', 'animationTimingFunction', 'animation-timing-function', 'ease'], ['del', 'animationDelay', 'animation-delay', '0s'], ['it', 'animationIterationCount', 'animation-iteration-count', '1'], ['dir', 'animationDirection', 'animation-direction', 'normal'], ['fill', 'animationFillMode', 'animation-fill-mode', 'none'], ['st', 'animationPlayState', 'animation-play-state', 'running'], ['tl', 'animationTimeline', 'animation-timeline', 'auto'], ['rs', 'animationRangeStart', 'animation-range-start', 'normal'], ['re', 'animationRangeEnd', 'animation-range-end', 'normal']];
    const readAnims = function (cs) {
        const nm = cs.animationName;
        if (!nm || nm === 'none') return [];
        const cols = P.map(function (p) {
            const a = splitTop(cs[p[1]] || '');
            return a.length && a[0] ? a : [p[3]];
        });
        return splitTop(nm).map(function (n, i) {
            const e = {};
            P.forEach(function (p, k) { e[p[0]] = cols[k][i % cols[k].length]; });
            e.name = n;
            return e;
        });
    };
    const decls = function (ents) {
        return P.map(function (p) {
            return p[2] + ':' + ents.map(function (e) { return e[p[0]]; }).join(',') + ' !important;';
        }).join('');
    };
    const vh = W.innerHeight || root.clientHeight || 800;
    const sy = W.scrollY || root.scrollTop || 0;
    const docH = Math.max(root.scrollHeight || 0, body.scrollHeight || 0);
    const readData = function (el) {
        try { return JSON.parse(el.getAttribute(AT) || 'null'); } catch (e) { return null; }
    };
    // the rule that most observers of this page use is the best guess for a block that has no record
    let common = null;
    {
        const count = new Map();
        document.querySelectorAll('[' + AT + ']').forEach(function (el) {
            const d = readData(el);
            if (!d || d.b === undefined || parseFloat(d.b) > 0) return;
            const k = d.b + '|' + d.t;
            const n = (count.get(k) || 0) + 1;
            count.set(k, n);
            if (!common || n > common.n) common = { n: n, b: d.b, t: d.t };
        });
    }
    const fixedUp = function (el) {
        for (let p = el, k = 0; p && p !== root && k < 40; p = p.parentElement, k++) {
            const pos = getComputedStyle(p).position;
            if (pos === 'fixed') return true;
        }
        return false;
    };
    // the element whose arrival on the screen starts the animation: the nearest one that has a record, else itself
    const sourceOf = function (el) {
        for (let p = el; p && p !== body && p !== root; p = p.parentElement) {
            const d = readData(p);
            if (d) return { el: p, data: d };
        }
        return { el: el, data: null };
    };
    // a view timeline follows the nearest scroll container; a box with hidden overflow that nobody scrolls is one too,
    // so the timeline is put on the outermost such box and the start is shifted by the place of the block inside it
    const viewBox = function (s) {
        let box = s;
        for (let p = s.parentElement; p && p !== body && p !== root; p = p.parentElement) {
            const cs = getComputedStyle(p);
            const free = function (v) { return v === 'visible' || v === 'clip'; };
            if (free(cs.overflowX) && free(cs.overflowY)) continue;
            if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && p.scrollHeight > p.clientHeight + 1) break;
            box = p;
        }
        return box;
    };
    const neg = function (len) {
        const m = /^(-?[\d.]+)(px|%)$/.exec(String(len || '').trim());
        if (!m) return '0px';
        const v = -parseFloat(m[1]);
        return (v === 0 ? 0 : v) + m[2];
    };
    // an observer sees a box where its transform puts it, a view timeline sees the place in the layout:
    // how far the transform moves the top of the box, and how high the moved box is
    const moved = function (el, tf) {
        const r = el.getBoundingClientRect();
        const w = el.offsetWidth !== undefined ? el.offsetWidth : r.width;
        const h = el.offsetHeight !== undefined ? el.offsetHeight : r.height;
        const none = function (v) { return !v || v === 'none'; };
        if (none(tf.transform) && none(tf.translate) && none(tf.scale) && none(tf.rotate)) return { dy: 0, h: h };
        const probe = document.createElement('div');
        probe.setAttribute('data-save-as-mht-injected', '1');
        probe.style.cssText = 'all:initial;display:block;position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;';
        probe.style.width = w + 'px';
        probe.style.height = h + 'px';
        probe.style.transformOrigin = tf.origin;
        ['transform', 'translate', 'scale', 'rotate'].forEach(function (k) { if (!none(tf[k])) probe.style.setProperty(k, tf[k]); });
        root.appendChild(probe);
        const b = probe.getBoundingClientRect();
        probe.remove();
        return { dy: Math.abs(b.top) < vh ? b.top : 0, h: b.height };
    };
    // now = the transform at this moment, before = the transform while the block waits (first frame of its reveal)
    const shifts = function (s) {
        const cs = getComputedStyle(s);
        const now = { transform: cs.transform, translate: cs.translate, scale: cs.scale, rotate: cs.rotate, origin: cs.transformOrigin };
        const first = Object.assign({}, now);
        (s.getAnimations ? s.getAnimations() : []).forEach(function (a) {
            if (!a.animationName || !a.effect || !isFinite(a.effect.getTiming().iterations)) return;
            const k = a.effect.getKeyframes()[0];
            if (!k || k.computedOffset !== 0) return;
            ['transform', 'translate', 'scale', 'rotate'].forEach(function (n) { if (k[n] !== undefined) first[n] = k[n]; });
        });
        return { now: moved(s, now), before: moved(s, first) };
    };
    const flags = new Map(); // key -> flag
    const boxes = new Map(); // view box -> flags
    const targets = [];
    const flagFor = function (el) {
        const src = sourceOf(el);
        let s = src.el;
        while (s.parentElement && s.parentElement !== body && getComputedStyle(s).display === 'inline' && !/^(img|svg|video|canvas|iframe)$/i.test(s.tagName)) s = s.parentElement;
        if (!s.getClientRects().length) return null;
        let inset, t = 0, delay = 0, measured = true;
        const d = src.data;
        if (d && d.px !== undefined) {
            inset = d.px + 'px';
        } else if (d) {
            inset = neg(d.b);
            t = d.t || 0;
            delay = d.d || 0;
        } else if (common) {
            inset = neg(common.b);
            t = common.t || 0;
            measured = false;
        } else {
            inset = neg(opts.def);
            measured = false;
        }
        const r = s.getBoundingClientRect();
        const box = viewBox(s);
        // a block at the very end of the page can never rise above the lower margin: it starts when it is visible
        if (!measured) {
            const px = /%$/.test(inset) ? vh * parseFloat(inset) / 100 : parseFloat(inset);
            if (r.top + sy > docH - px - 2) inset = '0px';
        }
        const sh = shifts(s);
        let start = t > 0 ? 'entry-crossing ' + Math.round(t * 10000) / 100 + '%' : 'cover 0%';
        if (box !== s) start = 'cover ' + Math.round(r.top - sh.now.dy - box.getBoundingClientRect().top + sh.before.dy + t * sh.before.h) + 'px';
        else if (Math.abs(sh.before.dy) >= 1) start = 'cover ' + Math.round(sh.before.dy + t * sh.before.h) + 'px';
        let list = boxes.get(box);
        if (!list) {
            list = [];
            boxes.set(box, list);
        }
        const key = inset + '|' + start;
        let f = null;
        list.forEach(function (x) { if (x.key === key) f = x; });
        if (!f) {
            const n = flags.size + 1;
            f = { n: n, key: key, inset: inset, start: start };
            flags.set(n, f);
            list.push(f);
        }
        return { flag: f, delay: delay, measured: measured };
    };
    const all = body.getElementsByTagName('*');
    for (let i = 0; i < all.length && i < 20000; i++) {
        const el = all[i];
        try {
            if (skipTag[el.tagName] || el.hasAttribute('data-save-as-mht-injected') || (el.id && el.id.indexOf('__save_as_mht') === 0)) continue;
            const cs = getComputedStyle(el);
            if (!cs.animationName || cs.animationName === 'none') continue;
            const ents = readAnims(cs);
            let below;
            const picked = ents.filter(function (e) {
                const reveal = e.name.indexOf('__mht_tt') === 0;
                if (!reveal && (e.name === 'none' || e.name.indexOf('__mht_') === 0 || e.st !== 'running')) return false;
                if (!(parseFloat(e.it) > 0) || !isFinite(parseFloat(e.it))) return false;
                if (e.tl && e.tl !== 'auto') return false;
                if (!(seconds(e.dur) > 0)) return false;
                if (reveal) return true;
                // blocks of the first screen play when the saved page is opened, as on the site
                if (below === undefined) below = cs.display !== 'none' && el.getClientRects().length > 0 && !fixedUp(el) && el.getBoundingClientRect().top + sy >= vh * 0.95;
                return below;
            });
            if (!picked.length) continue;
            const tr = flagFor(el);
            if (!tr) continue;
            picked.forEach(function (e) {
                if (e.name.indexOf('__mht_tt') === 0) rep.transitions++;
                if (tr.delay) e.del = (Math.round((seconds(e.del) * 1000 + tr.delay)) / 1000) + 's';
                // before the start the block shows the first frame
                if (e.fill === 'none') e.fill = 'backwards';
                else if (e.fill === 'forwards') e.fill = 'both';
            });
            targets.push({ el: el, ents: ents, picked: picked, flag: tr.flag });
            if (tr.measured) rep.measured++; else rep.assumed++;
        } catch (e) { }
    }
    if (!targets.length) return rep;
    let css = '';
    flags.forEach(function (f) {
        css += '@keyframes __mht_on' + f.n + '{from{--mht-on' + f.n + ':1}to{--mht-on' + f.n + ':1}}\n';
    });
    // the flags live on <html>, so that every block can ask for them
    const rcs = getComputedStyle(root);
    const rents = readAnims(rcs);
    const scope = rcs.getPropertyValue('timeline-scope').trim();
    const names = scope && scope !== 'none' ? splitTop(scope) : [];
    flags.forEach(function (f) {
        names.push('--mht-tr' + f.n);
        rents.push({ name: '__mht_on' + f.n, dur: 'auto', tim: 'linear', del: '0s', it: '1', dir: 'normal', fill: 'forwards', st: 'running', tl: '--mht-tr' + f.n, rs: f.start, re: 'exit-crossing 100%' });
    });
    root.setAttribute(AR, '1');
    css += 'html[' + AR + '="1"]{timeline-scope:' + names.join(',') + ' !important;' + decls(rents) + '}\n';
    let boxId = 0;
    boxes.forEach(function (list, box) {
        boxId++;
        const cs = getComputedStyle(box);
        const own = cs.getPropertyValue('view-timeline-name').trim();
        const n = [], ax = [], ins = [];
        if (own && own !== 'none') {
            const a = splitTop(cs.getPropertyValue('view-timeline-axis') || 'block');
            const s = splitTop(cs.getPropertyValue('view-timeline-inset') || 'auto');
            splitTop(own).forEach(function (x, k) {
                n.push(x);
                ax.push(a[k % a.length] || 'block');
                ins.push(s[k % s.length] || 'auto');
            });
        }
        list.forEach(function (f) {
            n.push('--mht-tr' + f.n);
            ax.push('block');
            ins.push('auto ' + f.inset);
        });
        box.setAttribute(AV, String(boxId));
        css += '[' + AV + '="' + boxId + '"]{view-timeline-name:' + n.join(',') + ' !important;view-timeline-axis:' + ax.join(',') + ' !important;view-timeline-inset:' + ins.join(',') + ' !important}\n';
    });
    let id = 0;
    targets.forEach(function (t) {
        id++;
        const states = function (value) {
            return t.ents.map(function (e) { return t.picked.indexOf(e) >= 0 ? value : e.st; }).join(',');
        };
        const waiting = t.ents.map(function (e) {
            return t.picked.indexOf(e) >= 0 ? Object.assign({}, e, { st: 'paused' }) : e;
        });
        const sel = '[' + A + '="' + id + '"]';
        t.el.setAttribute(A, String(id));
        css += sel + '{' + decls(waiting) + '}\n';
        css += '@container style(--mht-on' + t.flag.n + ': 1){' + sel + '{animation-play-state:' + states('running') + ' !important}}\n';
    });
    const style = document.createElement('style');
    style.setAttribute('data-save-as-mht-injected', '1');
    style.setAttribute('data-save-as-mht-auto', '1');
    style.textContent = css;
    (document.head || root).appendChild(style);
    rep.targets = targets.length;
    rep.triggers = flags.size;
    return rep;
}
// Runs inside the page: removes the temporary attributes of this patch
function mhtViewTriggerCleanupInPage() {
    const names = ['data-save-as-mht-sa', 'data-save-as-mht-sv', 'data-save-as-mht-sroot', 'data-save-as-mht-trg'];
    names.forEach(function (n) {
        document.querySelectorAll('[' + n + ']').forEach(function (el) { el.removeAttribute(n); });
    });
}
// Puts the recorder into a page that was opened before the extension was loaded (does nothing when it is there)
async function mhtTrigInstall(tabId) {
    if (!MHT_VIEW_TRIGGER) return;
    try {
        await chrome.scripting.executeScript({ target: { tabId: tabId }, world: 'MAIN', func: mhtTrgRecorderInPage });
    } catch (e) {
        console.warn('SaveAsMHT: view trigger recorder failed', e);
    }
}
async function mhtViewTriggerApply(tabId) {
    if (!MHT_VIEW_TRIGGER) return;
    try {
        const p = await chrome.scripting.executeScript({
            target: { tabId: tabId }, world: 'MAIN',
            func: function () { const a = window['__saveAsMhtTrg']; return a ? a.publish() : null; },
        });
        const r = await chrome.scripting.executeScript({ target: { tabId: tabId }, func: mhtViewTriggerApplyInPage, args: [{ def: MHT_TRIG_DEFAULT_MARGIN }] });
        console.log('SaveAsMHT: view trigger:', JSON.stringify({ records: p && p[0] && p[0].result, applied: r && r[0] && r[0].result }));
    } catch (e) {
        console.warn('SaveAsMHT: view trigger failed', e);
    }
}
async function mhtViewTriggerCleanup(tabId) {
    try {
        await chrome.scripting.executeScript({ target: { tabId: tabId }, func: mhtViewTriggerCleanupInPage });
    } catch (e) { }
}
// Runs inside the page (MAIN world). Injected by the worker: right when a page is committed (chrome.webNavigation) and again before a capture.
// It changes nothing on the page: it only remembers by which rule a site starts the animation of an element (observer rootMargin / threshold,
// or how many pixels of the block were on the screen), see the notes of the patch MhtViewTrigger below.
function mhtTrgRecorderInPage() {
    'use strict';
    const W = window;
    const KEY = '__saveAsMhtTrg';
    if (W[KEY]) return;
    const OUT = 'data-save-as-mht-trg';
    const FINE_MS = 12000;
    const early = document.readyState === 'loading';
    const data = new WeakMap(); // element -> { io, late, px }
    const lastHit = new WeakMap(); // observed element -> the last "is intersecting" callback
    let sweepUntil = 0;
    let fine = false;
    let fineSpent = 0;
    let lastScroll = 0;
    let posCount = 0;
    let sweepStep = 0;
    let mo = null;

    const entryOf = function (el) {
        let d = data.get(el);
        if (!d) {
            d = { io: null, late: null, px: null };
            data.set(el, d);
        }
        return d;
    };
    const bottomMargin = function (cfg) {
        const p = String(cfg.m || '0px').trim().split(/\s+/);
        return p.length > 2 ? p[2] : p[0];
    };
    const makeIo = function (cfg, ratio, delay) {
        const list = cfg.t && cfg.t.length ? cfg.t : [0];
        let t = list[0];
        // several thresholds: the one that was crossed when the class changed
        if (list.length > 1 && ratio < 0.95) {
            list.forEach(function (x) { if (x <= ratio + 0.001) t = x; });
        }
        return { b: bottomMargin(cfg), t: t, d: Math.round(delay || 0) };
    };
    // a record of an observer that does not widen the screen wins over a "preload" observer
    const better = function (a, b) {
        return !a || (parseFloat(a.b) > 0 && parseFloat(b.b) <= 0);
    };
    const gained = function (r) {
        const now = r.target.getAttribute(r.attributeName);
        if (now === r.oldValue) return false;
        if (r.attributeName !== 'class') return now !== null;
        const old = ' ' + String(r.oldValue || '').replace(/\s+/g, ' ') + ' ';
        return String(now || '').split(/\s+/).some(function (c) { return c && old.indexOf(' ' + c + ' ') < 0; });
    };
    const byPosition = function (el) {
        const now = performance.now();
        // while the worker moves the page, only its small steps are a valid measurement
        if (now < sweepUntil) {
            if (!fine) return;
        } else if (now - lastScroll > 250) return;
        const d = data.get(el);
        if (d && d.io) return;
        if (posCount > 6000) return;
        posCount++;
        const r = el.getBoundingClientRect();
        if (!(r.height > 0)) return;
        const vh = W.innerHeight;
        const visible = vh - r.top;
        if (visible < -2 || visible > vh * 0.6) return;
        const e = entryOf(el);
        // between two small steps the real start lies somewhere inside the last step: take its middle
        const px = Math.round(Math.max(0, visible - (fine ? sweepStep / 2 : 0)));
        if (e.px === null || px < e.px) e.px = px;
    };
    const handle = function (records, hit) {
        for (let i = 0; i < records.length; i++) {
            const r = records[i];
            const el = r.target;
            if (!el || el.nodeType !== 1 || el === document.documentElement || el === document.body) continue;
            if (!gained(r)) continue;
            if (hit) {
                let found = null;
                for (let k = 0; k < hit.entries.length && !found; k++) {
                    const en = hit.entries[k];
                    if (en.isIntersecting && (en.target === el || en.target.contains(el))) found = en;
                }
                if (found) {
                    // the record belongs to the element that the observer watches: its box starts the animation
                    const subject = found.target;
                    const e = entryOf(subject);
                    const rec = makeIo(hit.cfg, found.intersectionRatio, 0);
                    if (better(e.io, rec)) e.io = rec;
                    continue;
                }
            }
            // the class is changed a moment after the callback (timer, framework re-render)
            let linked = false;
            for (let s = el, k = 0; s && k < 4 && !linked; s = s.parentElement, k++) {
                const h = lastHit.get(s);
                if (!h) continue;
                const age = performance.now() - h.time;
                if (age > 1500 || parseFloat(bottomMargin(h.cfg)) > 0) continue;
                const e = entryOf(s);
                if (!e.late) e.late = makeIo(h.cfg, h.ratio, age > 60 ? age : 0);
                linked = true;
            }
            if (!linked) byPosition(el);
        }
    };
    const flush = function () {
        if (mo) handle(mo.takeRecords(), null);
    };
    try {
        mo = new MutationObserver(function (list) {
            try { handle(list, null); } catch (e) { }
        });
        mo.observe(document, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['class', 'data-inview', 'data-visible', 'data-animated'] });
    } catch (e) { }
    W.addEventListener('scroll', function () { lastScroll = performance.now(); }, { capture: true, passive: true });

    const Native = W.IntersectionObserver;
    if (Native) {
        const configs = new WeakMap();
        try {
            W.IntersectionObserver = new Proxy(Native, {
                construct: function (target, args, newTarget) {
                    const cb = args[0];
                    if (typeof cb !== 'function') return Reflect.construct(target, args, newTarget);
                    const cfg = { m: '0px', t: [0] };
                    const wrapped = function (entries) {
                        try { flush(); } catch (e) { }
                        try {
                            return cb.apply(this, arguments);
                        } finally {
                            try {
                                const now = performance.now();
                                entries.forEach(function (en) {
                                    if (en.isIntersecting) lastHit.set(en.target, { cfg: cfg, ratio: en.intersectionRatio, time: now });
                                });
                                handle(mo.takeRecords(), { cfg: cfg, entries: entries });
                            } catch (e) { }
                        }
                    };
                    const passed = Array.prototype.slice.call(args);
                    passed[0] = wrapped;
                    const obs = Reflect.construct(target, passed, newTarget);
                    try {
                        cfg.m = obs.rootMargin;
                        cfg.t = Array.prototype.slice.call(obs.thresholds);
                        configs.set(obs, cfg);
                    } catch (e) { }
                    return obs;
                }
            });
        } catch (e) { }
    }

    W[KEY] = {
        early: early,
        // small virtual steps between two positions of the worker's sweep: measures the blocks that no observer record covers (scroll listeners)
        sweep: async function (from, to, vh, move, raf) {
            sweepUntil = performance.now() + 60000;
            fine = false;
            if (fineSpent >= FINE_MS || !(to > from)) return;
            const t0 = performance.now();
            const step = Math.max(24, Math.round(vh * 0.04));
            for (let v = from; v < to && fineSpent + (performance.now() - t0) < FINE_MS;) {
                sweepStep = Math.min(step, to - v);
                v += sweepStep;
                fine = true;
                move(v);
                await raf();
                await raf();
                flush();
                fine = false;
            }
            fineSpent += performance.now() - t0;
        },
        // a reveal made with a CSS transition: the same duration, delay and easing, written as keyframes
        transitions: function (el, props, from, to) {
            try {
                const cs = getComputedStyle(el);
                const split = function (s) {
                    const out = [];
                    let depth = 0, cur = '';
                    for (let i = 0; i < s.length; i++) {
                        const ch = s.charAt(i);
                        if (ch === '(') depth++;
                        else if (ch === ')') depth--;
                        if (ch === ',' && depth === 0) {
                            out.push(cur.trim());
                            cur = '';
                        } else cur += ch;
                    }
                    out.push(cur.trim());
                    return out;
                };
                const sec = function (s) {
                    const v = parseFloat(s);
                    if (!isFinite(v)) return 0;
                    return /ms$/.test(s) ? v / 1000 : v;
                };
                // a block that has its own finite CSS animation below the first screen is replayed by that animation
                const own = split(cs.animationName);
                const its = split(cs.animationIterationCount);
                const finite = own.some(function (n, i) { return n !== 'none' && n.indexOf('__mht_') !== 0 && its[i % its.length] !== 'infinite'; });
                if (finite && el.getBoundingClientRect().top + W.scrollY >= W.innerHeight * 0.95) return [];
                const tp = split(cs.transitionProperty), td = split(cs.transitionDuration), tl = split(cs.transitionDelay), tf = split(cs.transitionTimingFunction);
                const val = function (s, p) {
                    if (p.k === 't') return s.e[p.j] || 'initial';
                    return s.x[p.name] || (s.cx && s.cx[p.name]) || 'unset';
                };
                const groups = new Map();
                const instant = [];
                let covered = 0;
                props.forEach(function (p) {
                    let at = -1;
                    tp.forEach(function (n, i) {
                        if (n === 'all' || n === p.name || (n.length > 2 && p.name.indexOf(n + '-') === 0)) at = i;
                    });
                    const dur = at < 0 ? 0 : sec(td[at % td.length]);
                    if (!(dur > 0)) {
                        instant.push(p);
                        return;
                    }
                    const g = { dur: dur + 's', del: sec(tl[at % tl.length]) + 's', tim: tf[at % tf.length], props: [] };
                    const k = g.dur + '|' + g.del + '|' + g.tim;
                    if (!groups.has(k)) groups.set(k, g);
                    groups.get(k).props.push(p);
                    if (p.name !== 'visibility' && p.name !== 'display' && p.name !== 'z-index') covered++;
                });
                if (!covered) return null;
                const list = Array.from(groups.values());
                if (instant.length) list.push({ dur: '0.001s', del: '0s', tim: 'linear', props: instant });
                return list.map(function (g) {
                    const decl = function (s) {
                        return g.props.map(function (p) { return p.name + ':' + val(s, p) + ';'; }).join('');
                    };
                    return { dur: g.dur, del: g.del, tim: g.tim, body: '/*tt*/0%{' + decl(from) + '}100%{' + decl(to) + '}' };
                });
            } catch (e) {
                return null;
            }
        },
        // writes the records into temporary attributes, the worker's own (isolated) world reads them
        publish: function () {
            flush();
            sweepUntil = 0;
            fine = false;
            fineSpent = 0;
            let io = 0, pos = 0;
            const all = document.getElementsByTagName('*');
            for (let i = 0; i < all.length; i++) {
                const d = data.get(all[i]);
                if (!d) continue;
                const rec = d.io || d.late || (d.px !== null ? { px: d.px } : null);
                if (!rec) continue;
                if (rec.px === undefined) io++; else pos++;
                all[i].setAttribute(OUT, JSON.stringify(rec));
            }
            return { early: early, observer: io, position: pos };
        }
    };
}
// The recorder must be in the page before the site's scripts create their observers: inject it when the page is committed
function mhtTrgEarly(tabId) {
    try {
        chrome.scripting.executeScript({ target: { tabId: tabId, frameIds: [0] }, world: 'MAIN', injectImmediately: true, func: mhtTrgRecorderInPage }).catch(function () { });
    } catch (e) { }
}
if (chrome.webNavigation && chrome.webNavigation.onCommitted) {
    chrome.webNavigation.onCommitted.addListener(function (d) {
        if (MHT_VIEW_TRIGGER && d.frameId === 0 && /^(https?|file):/.test(d.url || '')) mhtTrgEarly(d.tabId);
    });
}
// === END MhtViewTrigger ===
/* === MHT carousel (patch MhtCarousel) ===
   A saved .mht has no scripts, so the arrows, dots, titles and thumbnails that switch the pictures of a carousel do nothing.
   Before the capture the worker finds such blocks on the live page, presses their controls (nothing is scrolled), keeps a
   copy of every state, measures the animation of the change (type, step, duration, easing) and presses the controls back.
   Right before the capture the states are written into the page as layers, and the controls as <details name=...> elements:
   the browser keeps only one of them open, and CSS (:has) shows the matching state and plays the animation. No scripts and
   no form controls are used (form controls are disabled inside a .mht). Everything is removed right after the capture.
   Links with a real address, form submit buttons, players and calendars are never pressed.
   Set MHT_CAROUSEL to false to switch the patch off. */
const MHT_CAROUSEL = true;
const MHT_CAROUSEL_ALL_FRAMES = false;
const MHT_CAROUSEL_MAX = 60;
const MHT_CAROUSEL_MAX_STATES = 30;
const MHT_CAROUSEL_MAX_MS = 240000;// (patch MhtCarouselAutoIcons) switches
const MHT_SPRITES = true;                      // inline the external SVG sprites (<use href="sprite.svg#id">)
const MHT_CAROUSEL_AUTO = true;                // copy the autoplay of a carousel (measured) into the saved page
const MHT_CAROUSEL_AUTO_FIRST_MS = 6500;       // how long to wait for the first turn
const MHT_CAROUSEL_AUTO_NEXT_MS = 9000;        // how long to wait for the next turn
const MHT_CAROUSEL_AUTO_MAX_MS = 18000;        // the whole watching of one carousel at most
const MHT_CAROUSEL_AUTO_HOVER_PAUSE = true;
// (patch MhtCarouselPrecise) carousels that replace one picture in place (cards of posts with several pictures)
const MHT_CAROUSEL_SWAP = true;
const MHT_CAROUSEL_SWAP_MAX = 60;       // how many of them at most
const MHT_CAROUSEL_SWAP_STATES = 30;    // how many pictures of one such carousel at most    // the saved autoplay stands still while the mouse is over the carousel
// Runs inside the page (isolated world): finds the carousels and keeps a copy of every state
async function mhtCarouselCollectInPage(opts) {
    const W = window;
    const KEY = '__saveAsMhtCarousel';
    const P = 'data-save-as-mht-';
    const t0 = Date.now();
    const rep = { arrows: 0, groups: 0, saved: [], skipped: [], ms: 0 };
    const store = (W[KEY] && W[KEY].list) ? W[KEY] : { list: [] };
    W[KEY] = store;
    store.rep = rep;
    store.round = (store.round || 0) + 1;
    store.tried = store.tried || new Set();
    rep.round = store.round;
    const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
    const frame = function () {
        return new Promise(function (r) {
            let done = false;
            const end = function () { if (!done) { done = true; r(performance.now()); } };
            requestAnimationFrame(end);
            setTimeout(end, 50);
        });
    };
    const timeLeft = function () { return opts.maxMs - (Date.now() - t0); };
    const arr = function (l) { return Array.prototype.slice.call(l); };
    const cls = function (el) { return el.getAttribute('class') || ''; };
    const css = function (el, pseudo) { return getComputedStyle(el, pseudo || null); };
    const ours = function (el) { return !!el.closest('[' + P + 'injected],#__save_as_mht_source_link__'); };
    const rectOf = function (el) { return el.getBoundingClientRect(); };
    const shown = function (el) {
        if (!el.isConnected || !el.getClientRects().length) return false;
        const r = rectOf(el);
        return r.width > 0 && r.height > 0 && css(el).visibility !== 'hidden';
    };
    const opacityUpTo = function (el, stop) {
        let o = 1;
        for (let p = el; p && p.nodeType === 1; p = p.parentElement) {
            const v = parseFloat(css(p).opacity);
            if (!isNaN(v)) o *= v;
            if (p === stop) break;
        }
        return o;
    };
    // ---------- words of a control ----------
    const split = function (s) { return String(s || '').replace(/([a-z0-9])([A-Z])/g, '$1 $2'); };
    const labelOf = function (el) {
        const out = [el.getAttribute('aria-label'), el.getAttribute('title')];
        const text = (el.textContent || '').trim();
        if (text.length <= 30) out.push(text);
        const lab = el.querySelector('[aria-label],svg title,img[alt]');
        if (lab && text.length <= 30) out.push(lab.getAttribute('aria-label') || lab.getAttribute('alt') || lab.textContent);
        return out.filter(Boolean).join(' | ');
    };
    const techOf = function (el) {
        let s = cls(el) + ' ' + (el.id || '');
        arr(el.attributes).forEach(function (a) { if (a.name.indexOf('data-') === 0 && a.name.indexOf(P) !== 0) s += ' ' + a.name + ' ' + String(a.value).slice(0, 40); });
        return split(s);
    };
    const NEXT_LABEL = /(^|[^a-z])(next|forward)(?![a-z])|далее|впер[её]д|следующ|дальше|siguiente|suivant|weiter|nächste|avanti|pr[oó]ximo|seguinte|nast[eę]pn|sonraki|ileri|növbəti|irəli|下一|次へ|다음|^\s*[›»→❯▶⟩〉>]\s*($|\|)/i;
    const PREV_LABEL = /(^|[^a-z])(prev|previous|back)(?![a-z])|назад|предыдущ|anterior|pr[eé]c[eé]dent|zur[uü]ck|indietro|poprzedn|[oö]nceki|geri|əvvəlki|上一|前へ|이전|^\s*[‹«←❮◀⟨〈<]\s*($|\|)/i;
    const NEXT_TECH = /(^|[^a-z])(next|nxt)(?![a-z])|(arrow|chevron|btn|button|nav|control|ctrl)[-_ ]{0,2}right(?![a-z])|(^|[^a-z])right[-_ ]{0,2}(arrow|chevron|btn|button|nav|control|ctrl)/i;
    const PREV_TECH = /(^|[^a-z])(prev|previous|prv)(?![a-z])|(arrow|chevron|btn|button|nav|control|ctrl)[-_ ]{0,2}left(?![a-z])|(^|[^a-z])left[-_ ]{0,2}(arrow|chevron|btn|button|nav|control|ctrl)/i;
    const BAD = /like|share|comment|follow|subscri|(^|[^a-z])save|delete|remove|(^|[^a-z])buy|cart|checkout|(^|[^a-z])pay|order|submit|(^|[^a-z])send|log ?in|log ?out|sign ?(in|up|out)|register|download|close|cancel|report|block|reply|accept|agree|video|track|episode|month|week|page|post|story|article|step|нрав|поделит|коммент|подпис|сохран|удал|купить|корзин|заказ|оплат|отправ|войти|выйти|регистр|скачать|закрыть|отмен|жалоб|заблок|ответ|принять|согласен|разреш|видео|трек|серия|месяц|недел|страниц|публикац|стать|шаг/i;
    const UNSAFE_BOX = /ytp-|video-js|vjs-|plyr|jwplayer|mejs-|calendar|datepicker|date-picker|daterange|flatpickr/i;
    const dirOf = function (el) {
        const data = (el.getAttribute('data-slide') || el.getAttribute('data-bs-slide') || el.getAttribute('data-direction') || '').toLowerCase();
        if (/^(next|right|forward)$/.test(data)) return 'next';
        if (/^(prev|previous|left|back)$/.test(data)) return 'prev';
        const l = labelOf(el);
        const ln = NEXT_LABEL.test(l);
        const lp = PREV_LABEL.test(l);
        if (ln !== lp) return ln ? 'next' : 'prev';
        // (patch MhtArrowStrict) a label that names something else (search, voice search, more ...) decides: such a button is not an arrow, whatever its class says.
        // (The buttons of the new design of YouTube all have "Next" in the class: ytSpecButtonShapeNext..., the microphone included.)
        // Only the classes of the known libraries (slick-next, swiper-button-next ...) are believed when there is a label of another meaning.
        const raw = (cls(el) + ' ' + (el.id || '')).toLowerCase();
        if (l.trim() && !ARROW_TOKEN.test(raw)) return null;
        const t = raw;
        const tn = NEXT_TECH.test(t);
        const tp = PREV_TECH.test(t);
        if (tn !== tp) return tn ? 'next' : 'prev';
        return null;
    };
    const clickable = function (el) {
        if (el.namespaceURI !== 'http://www.w3.org/1999/xhtml') return false;
        if (el.tagName === 'BUTTON' || el.tagName === 'LABEL' || el.hasAttribute('onclick') || el.hasAttribute('data-slide') || el.hasAttribute('data-bs-slide') || el.hasAttribute('data-slide-to') || el.hasAttribute('data-bs-slide-to')) return true;
        const role = el.getAttribute('role');
        if (role === 'button' || role === 'tab') return true;
        if (el.tagName === 'A' && /^(#|javascript:)/i.test(el.getAttribute('href') || '')) return true;
        if (css(el).cursor === 'pointer') return true;
        // (patch MhtCarouselAuto) the dots of some sliders show the pointer only on :hover (keen-slider: .keen-slider__dots-dot:hover),
        // so the cursor of such a dot says nothing: a small empty mark with the class of a dot counts as pressable
        if (/^(SPAN|DIV|LI|I|B|EM)$/.test(el.tagName) && DOT_TOKEN.test(split(cls(el))) && !(el.textContent || '').trim() && !el.querySelector('img,a,video')) {
            const dr = rectOf(el);
            if (dr.width > 0 && dr.width <= 32 && dr.height > 0 && dr.height <= 32) return true;
        }
        return false;
    };
    const safe = function (el) {
        if (ours(el)) return false;
        const a = el.closest('a[href]') || el.querySelector('a[href]');
        if (a) {
            const h = (a.getAttribute('href') || '').trim();
            if (h && h.charAt(0) !== '#' && !/^javascript:/i.test(h)) return false;
            if (a.target === '_blank' || a.hasAttribute('download')) return false;
        }
        if (el.closest('form')) {
            const b = el.closest('button,input') || el.querySelector('button,input');
            if (b && b.type !== 'button' && b.type !== 'radio') return false;
        }
        if (BAD.test(split(el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('title') || '') + ' ' + ((el.textContent || '').trim().slice(0, 60)))) {
            // "next slide", "next photo" and the like stay usable
            if (!/slide|photo|image|picture|go to page|слайд|фото|изображ/i.test(labelOf(el))) return false;
        }
        for (let p = el, k = 0; p && k < 7; p = p.parentElement, k++) {
            if (UNSAFE_BOX.test(cls(p))) return false;
        }
        return true;
    };
    const disabled = function (el) {
        return !!el.disabled || el.getAttribute('aria-disabled') === 'true' || /(^|[-_ ])disabled($|[-_ ])/i.test(cls(el)) || css(el).pointerEvents === 'none';
    };
    const CAROUSELISH = /carousel|slider|swiper|slick|splide|slideshow|slide-show|gallery|glide|flickity|owl-|embla|keen-/i;
    const carouselish = function (el) {
        return CAROUSELISH.test(cls(el) + ' ' + (el.getAttribute('aria-roledescription') || '') + ' ' + (el.id || '') + ' ' + el.tagName);
    };
    const isMedia = function (el) {
        const t = el.tagName;
        if (t === 'IMG' || t === 'VIDEO' || t === 'CANVAS' || t === 'svg') return true;
        return css(el).backgroundImage.indexOf('url(') >= 0;
    };
    const mediaCache = new Map();
    const mediaIn = function (root) {
        if (mediaCache.has(root)) return mediaCache.get(root);
        const out = [];
        const all = root.getElementsByTagName('*');
        for (let i = 0; i < all.length && i < 900 && out.length < 60; i++) {
            const el = all[i];
            if (el.namespaceURI === 'http://www.w3.org/2000/svg' && el.tagName !== 'svg') continue;
            const r = rectOf(el);
            if (r.width < 56 || r.height < 56 || !isMedia(el) || ours(el)) continue;
            out.push(el);
        }
        mediaCache.set(root, out);
        return out;
    };
    const rootLike = function (el) { return !el || el === document.body || el === document.documentElement; };
    // the block that a control belongs to: the first ancestor with a picture next to the control
    const scopeFor = function (ctl, levels) {
        const r = rectOf(ctl);
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        for (let p = ctl.parentElement, k = 0; !rootLike(p) && k < levels; p = p.parentElement, k++) {
            const hit = mediaIn(p).some(function (m) {
                if (ctl.contains(m) || m.contains(ctl) && m.tagName !== 'DIV') return false;
                const q = rectOf(m);
                return cy >= q.top - 60 && cy <= q.bottom + 90 && cx >= q.left - 140 && cx <= q.right + 140;
            });
            if (hit) return p;
            if (carouselish(p) && p.getElementsByTagName('*').length > 6) {
                const q = rectOf(p);
                if (cy >= q.top - 60 && cy <= q.bottom + 60) return p;
            }
        }
        return null;
    };
    const CTL_QUERY = 'button,[role="button"],a,label,[aria-label],[title],[class*="next" i],[class*="prev" i],[class*="arrow" i],[class*="chevron" i],[data-slide],[data-bs-slide],[onclick]';
    
    // ---------- nothing is pressed that is not proven to belong to a carousel (patch MhtCarouselSafe) ----------
    // A press reaches the page like a real click, so it must never reach anything but a control of a carousel: a menu, a video, a
    // link to another page, a "more" button. Before the first press the block has to be PROVEN a carousel by its structure
    // (a row of equal slides of which only some lie in the window of the block, or slides one over another of which only one is
    // shown); the control has to be a real control (a button, role button / tab, a link to nothing, a control with the class of a
    // known carousel library), it has to lie next to that row and not inside a slide, and its label must not be about something
    // else ("next video", "more", "1 day ago"). Whatever is not proven is left alone, the reason is written to rep.rejected.
    // The words of a label alone prove nothing: "Next" is also the button that opens a description or goes to the next page.
    rep.blocked = [];
    rep.rejected = [];
    let guardUntil = 0;
    let pressCount = 0;
    let navHooked = false;
    const provenRoots = [];
    const XHTML = 'http://www.w3.org/1999/xhtml';
    const LIBMARK = /(^|[^a-z])(swiper|slick|splide|glide|owl|flickity|carousel|embla|keen-slider|tns|slideshow|slider|gallery)(?![a-z])/i;
    const ARROW_TOKEN = /(^|[^a-z])(swiper-button|slick-(next|prev)|owl-(next|prev)|flickity-prev-next-button|carousel-control|splide__arrow|glide__arrow|tns-(next|prev)|keen-slider__arrow)(?![a-z])/i;
    const DOT_TOKEN = /(^|[^a-z])(dot|dots|bullet|swiper-pagination-bullet|owl-dot|indicator|pagination-bullet)(?![a-z])/i;
    const DENY_LABEL = /search|\u043f\u043e\u0438\u0441\u043a|voice|\u0433\u043e\u043b\u043e\u0441|\bmic\b|\u043c\u0438\u043a\u0440\u043e\u0444\u043e\u043d|menu|\u043c\u0435\u043d\u044e|setting|\u043d\u0430\u0441\u0442\u0440\u043e\u0439|filter|\u0444\u0438\u043b\u044c\u0442\u0440|translat|\u043f\u0435\u0440\u0435\u0432\u0435\u0441\u0442|account|\u0430\u043a\u043a\u0430\u0443\u043d\u0442|notif|\u0443\u0432\u0435\u0434\u043e\u043c|video|\u0432\u0438\u0434\u0435\u043e|\u0440\u043e\u043b\u0438\u043a|track|\u0442\u0440\u0435\u043a|song|\u043f\u0435\u0441\u043d|episode|\u044d\u043f\u0438\u0437\u043e\u0434|\u0441\u0435\u0440\u0438\u044f|playlist|\u043f\u043b\u0435\u0439\u043b\u0438\u0441\u0442|chapter|\u0433\u043b\u0430\u0432\u0430|article|\u0441\u0442\u0430\u0442\u044c\u044f|more|\u0435\u0449[\u0435\u0451]|\u043f\u043e\u0434\u0440\u043e\u0431\u043d|\u0440\u0430\u0437\u0432\u0435\u0440\u043d|show |read |\u0447\u0438\u0442\u0430\u0442\u044c|comment|\u043a\u043e\u043c\u043c\u0435\u043d\u0442|reply|\u043e\u0442\u0432\u0435\u0442|\bago\b|\S\s+\u043d\u0430\u0437\u0430\u0434\s*$/i;
    const evidence = function (el) {
        return LIBMARK.test(split(cls(el)) + ' ' + (el.id || '')) || /carousel|slide|\u043a\u0430\u0440\u0443\u0441\u0435\u043b|\u0441\u043b\u0430\u0439\u0434/i.test(el.getAttribute('aria-roledescription') || '');
    };
    const strongNear = function (S, Wn, top) {
        for (let p = S, k = 0; p && k < 8; p = p.parentElement, k++) { if (evidence(p)) return true; if (p === top) break; }
        return !!(Wn && evidence(Wn)) || arr(S.children).slice(0, 8).some(evidence);
    };
    const overlap = function (a, b) {
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        return w > 0 && h > 0 ? w * h : 0;
    };
    // is S a row of slides? returns the description or null
    const judge = function (S, top) {
        const kids = arr(S.children).filter(function (k) { return !ours(k) && !/^(SCRIPT|STYLE|TEMPLATE|LINK)$/.test(k.tagName); });
        const by = {};
        kids.forEach(function (k) { (by[k.tagName] = by[k.tagName] || []).push(k); });
        let G = [];
        Object.keys(by).forEach(function (key) { if (by[key].length > G.length) G = by[key]; });
        if (G.length < 2) return null;
        if (G.every(function (k) { return /^(BUTTON|INPUT|LABEL|SELECT|OPTION|A)$/.test(k.tagName) && !k.querySelector('img,picture,video,canvas'); })) return null;
        const rects = G.map(rectOf);
        const wins = [];
        for (let p = S, n = 0; p && !rootLike(p) && n < 6; p = p.parentElement, n++) {
            const o = css(p);
            if (/hidden|clip|auto|scroll/.test(o.overflowX + ' ' + o.overflowY)) wins.push(p);
        }
        const strong = strongNear(S, wins[0] || null, top);
        if (!strong && !G.some(function (k, i) { return (isMedia(k) && rects[i].width >= 56 && rects[i].height >= 56) || mediaIn(k).length > 0; })) return null;
        const placed = G.filter(function (k, i) { return rects[i].width >= 1 && rects[i].height >= 1; });
        const hiddenN = G.length - placed.length;
        for (let wi = 0; wi < wins.length; wi++) {
            const Wn = wins[wi];
            const wr = rectOf(Wn);
            if (wr.width < 40 || wr.height < 30) continue;
            let nIn = 0;
            let nOut = hiddenN;
            G.forEach(function (k, i) {
                const r = rects[i];
                if (r.width < 1 || r.height < 1) return;
                const a = overlap(r, wr) / (r.width * r.height);
                if (a >= 0.3) nIn++; else if (a < 0.1) nOut++;
            });
            if (nIn < 1 || nOut < 1) continue;
            const lefts = placed.map(function (k) { return rectOf(k).left; });
            const tops = placed.map(function (k) { return rectOf(k).top; });
            const horizontal = (Math.max.apply(null, lefts) - Math.min.apply(null, lefts)) >= (Math.max.apply(null, tops) - Math.min.apply(null, tops));
            if (!horizontal && !strong) continue;
            // the slides are big, unlike a row of buttons / chips / icons (the buttons of a header are not slides)
            const ws = placed.map(function (k) { return rectOf(k).width; }).sort(function (x, y) { return x - y; });
            const hs = placed.map(function (k) { return rectOf(k).height; }).sort(function (x, y) { return x - y; });
            const medW = ws[ws.length >> 1];
            const medH = hs[hs.length >> 1];
            if (medW < 56 || medH < 40 || (horizontal ? medW < wr.width * 0.1 : medH < wr.height * 0.1)) continue;
            return { S: S, W: Wn, G: G, horizontal: horizontal };
        }
        // no window that clips: the slides lie one over another and only one is shown (fade), or the others are not displayed at all
        if (!placed.length || G.length < 2) return null;
        const r0 = rectOf(placed[0]);
        if (r0.width < 120 || r0.height < 80) return null;
        const same = placed.every(function (k) { const r = rectOf(k); return Math.abs(r.left - r0.left) <= 6 && Math.abs(r.top - r0.top) <= 6 && Math.abs(r.width - r0.width) <= 6 && Math.abs(r.height - r0.height) <= 6; });
        if (!same) return null;
        const faded = placed.filter(function (k) { const o = css(k); return parseFloat(o.opacity) < 0.05 || o.visibility === 'hidden'; }).length;
        if (placed.length - faded < 1 || faded + hiddenN < 1) return null;
        return { S: S, W: null, G: G, horizontal: true, stack: true, box: r0 };
    };
    const stripCache = new Map();
    const findStrips = function (scope) {
        if (stripCache.has(scope)) return stripCache.get(scope);
        const out = [];
        const nodes = [scope].concat(arr(scope.getElementsByTagName('*')).slice(0, 1500));
        for (let i = 0; i < nodes.length && out.length < 6; i++) {
            const S = nodes[i];
            if (ours(S) || S.namespaceURI !== XHTML || S.childElementCount < 2 || S.childElementCount > 120 || /^(TABLE|TBODY|TR|SELECT|FORM|NAV)$/.test(S.tagName)) continue;
            const j = judge(S, scope);
            if (j) out.push(j);
        }
        stripCache.set(scope, out);
        return out;
    };
    const stripRect = function (st) { return st.W ? rectOf(st.W) : st.box; };
    const nearRect = function (r, wr, px, py) {
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        return cx >= wr.left - px && cx <= wr.right + px && cy >= wr.top - py && cy <= wr.bottom + py;
    };
    // the arrow has to lie next to the row and not inside a slide
    const armOK = function (a, st) {
        if (st.G.some(function (k) { return k.contains(a); })) return false;
        // the arrow and the row belong to one small block: their common ancestor is near the row and is not the page
        const target = st.W || st.S;
        let lca = null;
        for (let p = a.parentElement; p; p = p.parentElement) { if (p.contains(target)) { lca = p; break; } }
        if (!lca || rootLike(lca)) return false;
        let depth = 0;
        for (let p = target; p && p !== lca; p = p.parentElement) depth++;
        if (depth > 6 || lca.getElementsByTagName('*').length - target.getElementsByTagName('*').length > 1500) return false;
        const wr = stripRect(st);
        const r = rectOf(a);
        // a pair of arrows (previous + next) may stand next to the row; a single arrow must lie on the row, over its edge (a button
        // "next" under a row of pictures that has no partner is something else, e.g. "show more")
        if (st.loose) return nearRect(r, wr, 170, 110);
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        return cx >= wr.left - 40 && cx <= wr.right + 40 && cy >= wr.top - 10 && cy <= wr.bottom + 10;
    };
    // ---------- (patch MhtCarouselPrecise) a carousel that shows ONE picture and replaces it in place ----------
    // The card of a post with several pictures: two round arrows on a picture, no row of slides. There is no row to prove the
    // carousel with, so the proof is made from the arrows and from what they stand on, and it is strict:
    // both arrows are there, both are only a picture (an icon, no text), alike (size, one line), on the opposite sides of one block
    // of the size of a card, which shows one big picture; previous is on the left half, next on the right half, both in the middle
    // band of the block. Nothing else is pressed (and the first press is still a test: the block must change).
    let swapCount = 0;
    const swapWhy = {}; // why a pair of arrows was not taken (written into the report)
    const proveSwap = function (c) {
        const swapWhyAdd = function (r) { swapWhy[r] = (swapWhy[r] || 0) + 1; return null; };
        if (!opts.swap || !c.prev || !c.next) return null;
        if (swapCount >= (opts.swapMax || 30)) return swapWhyAdd('limit of carousels');
        const iconOnly = function (t) { return !(t.textContent || '').trim() && !!t.querySelector('svg,img'); };
        if (!iconOnly(c.prev) || !iconOnly(c.next)) return swapWhyAdd('an arrow has text or no icon');
        const rp = rectOf(c.prev), rn = rectOf(c.next);
        if (rp.width < 14 || rp.width > 90 || Math.abs(rp.width - rn.width) > 6 || Math.abs(rp.height - rn.height) > 6) return swapWhyAdd('arrows: size');
        const cyp = rp.top + rp.height / 2, cyn = rn.top + rn.height / 2;
        if (Math.abs(cyp - cyn) > 8 || rp.left >= rn.left) return swapWhyAdd('arrows: not in one line');
        for (let p = c.prev.parentElement, k = 0; p && !rootLike(p) && k < 6; p = p.parentElement, k++) {
            if (!p.contains(c.next)) continue;
            const b = rectOf(p);
            if (b.width < 120 || b.height < 120) continue;
            if (b.width > 1000 || b.height > 1000 || p.getElementsByTagName('*').length > 600) return swapWhyAdd('block too big');
            const pics = mediaIn(p).filter(function (m) { const q = rectOf(m); return q.width >= 0.5 * b.width && q.height >= 0.4 * b.height; });
            if (!pics.length) continue;
            const mid = b.left + b.width / 2;
            if (rp.left + rp.width / 2 >= mid || rn.left + rn.width / 2 <= mid) return swapWhyAdd('previous not on the left / next not on the right');
            if (cyp < b.top + 0.2 * b.height || cyp > b.bottom - 0.2 * b.height) return swapWhyAdd('arrows not in the middle band');
            if (rp.left < b.left - 4 || rn.right > b.right + 4) return swapWhyAdd('arrows outside of the block');
            swapCount++;
            return { S: p, W: null, G: [], horizontal: true, swap: true, box: b, loose: true };
        }
        return swapWhyAdd('no block of card size with one big picture');
    };
    const proveCluster = function (c) {
        const strips = findStrips(c.scope);
        const loose = !!(c.prev && c.next);
        for (let i = 0; i < strips.length; i++) {
            const st = Object.assign({}, strips[i], { loose: loose });
            if (['prev', 'next'].every(function (d) { return !c[d] || armOK(c[d], st); })) return st;
        }
        return null;
    };
    const stripNear = function (box) {
        const br = rectOf(box);
        for (let p = box.parentElement, k = 0; p && !rootLike(p) && k < 8; p = p.parentElement, k++) {
            const strips = findStrips(p);
            for (let i = 0; i < strips.length; i++) {
                if (!strips[i].G.some(function (g) { return g.contains(box); }) && nearRect(br, stripRect(strips[i]), 260, 260)) return strips[i];
            }
        }
        return null;
    };
    // what an arrow is allowed to be
    const strictArrow = function (t) {
        if (t.closest('form,[role="search"],search,ytd-searchbox,[role="toolbar"],[role="menubar"],[role="navigation"],[id*="search" i]')) return false;
        const tag = t.tagName;
        const role = t.getAttribute('role');
        const semantic = tag === 'BUTTON' || (tag === 'INPUT' && /^(button|image)$/i.test(t.type)) || role === 'button' || role === 'tab' ||
            (tag === 'A' && /^(#|javascript:)/i.test(t.getAttribute('href') || '')) || t.hasAttribute('data-slide') || t.hasAttribute('data-bs-slide') ||
            ARROW_TOKEN.test(split(cls(t)));
        if (!semantic) return false;
        const lab = (t.getAttribute('aria-label') || t.getAttribute('title') || (t.textContent || '').trim()).trim();
        if (lab && (lab.split(/\s+/).length > 5 || /\d/.test(lab) || DENY_LABEL.test(lab))) return false;
        return true;
    };
    // what a dot / a thumbnail is allowed to be: 'semantic' or 'generic' (a small mark without any meaning of its own)
    const strictUnit = function (t) {
        const tag = t.tagName;
        const role = t.getAttribute('role');
        if (tag === 'BUTTON' || role === 'tab' || role === 'button' || t.hasAttribute('data-slide-to') || t.hasAttribute('data-bs-slide-to')) return 'semantic';
        if ((tag === 'LABEL' && t.control && t.control.type === 'radio') || (tag === 'INPUT' && t.type === 'radio')) return 'semantic';
        if (tag === 'A' && /^(#|javascript:)/i.test(t.getAttribute('href') || '')) return 'semantic';
        if (DOT_TOKEN.test(split(cls(t)))) return 'semantic';
        const r = rectOf(t);
        if (r.width <= 32 && r.height <= 32 && !(t.textContent || '').trim() && !t.querySelector('img,a,video')) return 'generic';
        return null;
    };
    // the last gate: every press passes here. Returns the reason why not, or ''
    const pressBlocked = function (el) {
        if (!el || !el.isConnected) return 'the control is gone';
        if (!provenRoots.some(function (r) { return r.contains(el); })) return 'not inside a block that is proven to be a carousel';
        const hp = el.getAttribute('aria-haspopup');
        if (hp && hp !== 'false') return 'opens a popup';
        if (el.hasAttribute('aria-expanded')) return 'toggles something';
        if (el.closest('form,[role="search"],search,ytd-searchbox,[role="toolbar"],[role="menubar"],[role="navigation"],[id*="search" i]')) return 'inside a search, a form or a toolbar';
        if (el.closest('[role="menu"],[role="menubar"],[role="menuitem"],[role="listbox"],[role="dialog"],[role="alertdialog"],[role="tree"],select,[role="search"]')) return 'inside a menu or a dialog';
        if (el.closest('[data-href],[data-url],[data-link],[data-navigate],[routerlink],[ng-reflect-router-link]')) return 'goes to another address';
        if (/^(VIDEO|AUDIO|IFRAME|OBJECT|EMBED|SELECT|TEXTAREA|SUMMARY|DETAILS)$/.test(el.tagName)) return 'not a control: ' + el.tagName;
        if (el.tagName === 'INPUT' && !/^(button|radio)$/i.test(el.type)) return 'a field';
        if (el.tagName === 'BUTTON' && el.form && el.type === 'submit') return 'sends a form';
        if (el.querySelector('video,audio,iframe,select,textarea,input:not([type="radio"])')) return 'holds a player or a field';
        if (++pressCount > (opts.maxPresses || 600)) return 'too many presses';
        return '';
    };
    const navGuard = function (e) {
        if (Date.now() < guardUntil && e.cancelable && e.navigationType !== 'traverse' && !e.hashChange) {
            e.preventDefault();
            rep.blockedNav = (rep.blockedNav || 0) + 1;
        }
    };
        // (patch MhtGenericCarousels) a plain element (div, span, li, i ...) is no "semantic" control, and the list of known libraries is never
    // complete: such an element counts as an arrow when it is clickable (the pointer), small and roughly square, has (almost) no text,
    // no link or field inside, and says previous / next / left / right / back / forward / arrow in its class or id, AND it stands in
    // a pair (both directions), which is then proven a carousel like any other pair. A lone one is dropped (see the proof loop).
    const weakArrows = new Set();
    const genericArrow = function (t) {
        if (t.closest('form,[role="search"],search,[role="toolbar"],[role="menubar"],[id*="search" i]')) return false;
        if ((t.textContent || '').trim().length > 2 || t.querySelector('a[href],input,select,textarea,video')) return false;
        const r = rectOf(t);
        if (r.width < 18 || r.width > 120 || r.height < 18 || r.height > 120 || r.width / r.height > 1.7 || r.height / r.width > 1.7) return false;
        return /(^|[^a-z])(prev|previous|next|left|right|back|forward|arrow)(?![a-z])/.test((cls(t) + ' ' + (t.id || '')).toLowerCase());
    };
    const arrowTarget = function (el) {
        const t = el.closest('button,[role="button"],a,label') || el;
        if (!clickable(t) || !safe(t) || !shown(t)) return null;
        if (!strictArrow(t)) { if (!genericArrow(t)) return null; weakArrows.add(t); }
        const own = labelOf(t);
        // (patch MhtCarouselPrecise) a button that carries a label of its own which says nothing about a direction (Remix, Download,
        // More options ...) is not an arrow, whatever icon it holds. Only the known libraries are believed.
        if (own.trim() && !NEXT_LABEL.test(own) && !PREV_LABEL.test(own) && !/(^|[^a-z])(left|right)(?![a-z])/i.test(own) && !ARROW_TOKEN.test(split(cls(t)))) return null;
        const r = rectOf(t);
        if (r.width < 6 || r.height < 6 || r.width > 220 || r.height > 900 || (r.height > 220 && r.width > 130)) return null;
        return t;
    };
    // ---------- 1) arrows ----------
    const clusters = [];
    arr(document.querySelectorAll(CTL_QUERY)).slice(0, 30000).forEach(function (el) {
        if (clusters.length >= 60 || !el.getClientRects().length) return;
        const d = dirOf(el);
        if (!d) return;
        const t = arrowTarget(el);
        if (!t) return;
        const scope = scopeFor(t, 9);
        if (!scope) return;
        let c = null;
        for (let i = 0; i < clusters.length && !c; i++) {
            const o = clusters[i];
            if ((o.scope === scope || o.scope.contains(scope) || scope.contains(o.scope)) && (!o[d] || o[d] === t || o[d].contains(t))) c = o;
        }
        if (!c) { c = { scope: scope, prev: null, next: null }; clusters.push(c); }
        else if (scope.contains(c.scope)) c.scope = scope;
        if (!c[d]) c[d] = t;
    });
    for (let ci = clusters.length - 1; ci >= 0; ci--) {
        const cw = clusters[ci];
        if ((weakArrows.has(cw.prev) || weakArrows.has(cw.next)) && !(cw.prev && cw.next)) {
            if (rep.rejected.length < 20) rep.rejected.push('a lone generic arrow: ' + (cls(cw.prev || cw.next) || '').slice(0, 30));
            clusters.splice(ci, 1);
        }
    }
    for (let ci = clusters.length - 1; ci >= 0; ci--) {
        const c0 = clusters[ci];
        const st = proveCluster(c0) || proveSwap(c0);
        if (!st) {
            if (rep.rejected.length < 20) rep.rejected.push('arrows without a carousel: ' + labelOf(c0.next || c0.prev).slice(0, 30));
            clusters.splice(ci, 1);
            continue;
        }
        c0.proof = st;
        provenRoots.push(c0.scope);
    }
    // ---------- (patch MhtSwapPairs) pairs of round arrows on a picture that the general search did not bring in ----------
    // The general search joins arrows by their words and by the blocks around them; a card that it missed (no cluster, nothing
    // in the list of rejected) is looked for here in a simpler way: a parent with exactly two icon-only buttons, one left of the
    // other, and the same strict proof as above (proveSwap). Nothing is pressed here.
    if (opts.swap) {
        const known = new Set();
        clusters.forEach(function (c) { if (c.prev) known.add(c.prev); if (c.next) known.add(c.next); });
        const byParent = new Map();
        arr(document.querySelectorAll('button,[role="button"]')).slice(0, 30000).forEach(function (b) {
            if (known.has(b) || (b.textContent || '').trim() || !b.querySelector('svg,img') || !b.getClientRects().length) return;
            const r = rectOf(b);
            if (r.width < 14 || r.width > 90 || r.height < 14 || r.height > 90 || !b.parentElement) return;
            if (!byParent.has(b.parentElement)) byParent.set(b.parentElement, []);
            byParent.get(b.parentElement).push(b);
        });
        let pairsFound = 0;
        byParent.forEach(function (list, p) {
            if (clusters.length >= 60 || list.length !== 2) return;
            const left = rectOf(list[0]).left <= rectOf(list[1]).left ? list[0] : list[1];
            const right = left === list[0] ? list[1] : list[0];
            const wordsOk = function (t) { const l = labelOf(t); return !l.trim() || NEXT_LABEL.test(l) || PREV_LABEL.test(l) || /(^|[^a-z])(left|right)(?![a-z])/i.test(l); };
            const bad = [left, right].map(function (t) { return !clickable(t) ? 'not clickable' : !safe(t) ? 'not safe' : !shown(t) ? 'hidden' : !wordsOk(t) ? 'label ' + labelOf(t).slice(0, 16) : ''; }).filter(Boolean);
            if (bad.length) { const why = 'pair: ' + bad[0]; swapWhy[why] = (swapWhy[why] || 0) + 1; return; }
            const c0 = { scope: p, prev: left, next: right };
            const st = proveSwap(c0);
            if (!st) return;
            c0.proof = st;
            provenRoots.push(c0.scope);
            clusters.push(c0);
            pairsFound++;
        });
        rep.pairs = pairsFound;
    }
    rep.arrows = clusters.length; rep.swap = swapCount; rep.swapWhy = swapWhy; rep.weak = weakArrows.size;
    // ---------- 2) groups of dots / titles / thumbnails ----------
    const ACTIVE = /(^|[-_ ])(active|selected|current|checked)($|[-_ ])/i;
    const marked = function (u, t) {
        return [u, t].some(function (e) {
            const cur = e.getAttribute('aria-current');
            if (e.tagName === 'LABEL' && e.control && e.control.checked) return true;
            return e.getAttribute('aria-selected') === 'true' || e.getAttribute('aria-pressed') === 'true' || (!!cur && cur !== 'false') || ACTIVE.test(split(cls(e)));
        });
    };
    const look = function (el) {
        const one = function (s) { return [s.backgroundColor, s.opacity, s.width, s.height, s.transform, s.borderTopColor, s.color].join(';'); };
        return one(css(el)) + one(css(el, '::before')) + (el.firstElementChild ? one(css(el.firstElementChild)) : '');
    };
    const unitsOf = function (box) {
        const out = [];
        arr(box.children).forEach(function (u) {
            if (ours(u) || !u.getClientRects().length) return;
            let t = clickable(u) ? u : null;
            if (!t) {
                const q = u.querySelectorAll('*');
                for (let i = 0; i < q.length && i < 12 && !t; i++) if (clickable(q[i])) t = q[i];
            }
            const kind = t && safe(t) ? strictUnit(t) : null;
            if (kind) out.push({ u: u, t: t, generic: kind === 'generic' });
        });
        return out;
    };
    const activeIndex = function (units, dots) {
        const m = [];
        units.forEach(function (x, i) { if (marked(x.u, x.t)) m.push(i); });
        if (m.length === 1) return m[0];
        if (dots && units.length >= 3) {
            const looks = units.map(function (x) { return look(x.t) + look(x.u); });
            const odd = looks.map(function (v, i) { return looks.filter(function (w) { return w === v; }).length === 1 ? i : -1; }).filter(function (i) { return i >= 0; });
            if (odd.length === 1) return odd[0];
        }
        return -1;
    };
    const groups = [];
    const seenBox = new Set();
    const itemQuery = 'button,[role="tab"],[role="button"],label[for],li,[data-slide-to],[data-bs-slide-to],[class*="dot" i],[class*="bullet" i],[class*="thumb" i],[class*="tab" i],[class*="slide" i],[onclick]';
    const items = arr(document.querySelectorAll(itemQuery)).slice(0, 30000);
    arr(document.getElementsByTagName('*')).slice(0, 40000).forEach(function (el) {
        if ((el.tagName === 'DIV' || el.tagName === 'SPAN' || el.tagName === 'IMG') && el.getClientRects().length && css(el).cursor === 'pointer' &&
            el.parentElement && css(el.parentElement).cursor !== 'pointer') items.push(el);
    });
    items.forEach(function (it) {
        if (groups.length >= 40 || !it.getClientRects().length) return;
        let u = it;
        while (u.parentElement && u.parentElement.childElementCount === 1) u = u.parentElement;
        const box = u.parentElement;
        if (rootLike(box) || seenBox.has(box) || box.childElementCount < 2 || box.childElementCount > 40) return;
        seenBox.add(box);
        if (ours(box) || box.closest('[role="menu"],[role="menubar"],[role="listbox"],select')) return;
        const units = unitsOf(box);
        if (units.length < 2 || units.length > opts.maxStates || units.length < box.childElementCount - 2) return;
        if (units.some(function (x) { return x.t.tagName !== units[0].t.tagName; })) return;
        if (units.some(function (x) { return dirOf(x.t); })) return;
        const dots = units.every(function (x) {
            const r = rectOf(x.u);
            return r.width >= 3 && r.height >= 2 && r.width <= 64 && r.height <= 48 && (x.u.textContent || '').trim().length <= 3 && !x.u.querySelector('img');
        });
        const hints = split(cls(box) + ' ' + (box.getAttribute('role') || '') + ' ' + cls(units[0].u) + ' ' + cls(units[0].t) + ' ' + (units[0].t.getAttribute('aria-label') || ''));
        const dotHint = /dot|bullet|paginat|indicator|pager|slide|слайд/i.test(hints);
        const tabs = units.every(function (x) { return x.t.getAttribute('role') === 'tab' || x.t.hasAttribute('data-slide-to') || x.t.hasAttribute('data-bs-slide-to'); });
        const active = activeIndex(units, dots);
        const round = dots && units.every(function (x) { const r = rectOf(x.t); return r.width <= 24 && r.height <= 24 && parseFloat(css(x.t).borderTopLeftRadius) > 0; });
        if (dots) { if (!(tabs || ((dotHint || round) && active >= 0))) return; }
        else {
            if (!(tabs || active >= 0 || /thumb|swatch|gallery|slide|switch|preview/i.test(hints))) return;
            if (box.closest('nav,header,footer') && !tabs) return;
            if (units.some(function (x) { return (x.u.textContent || '').trim().length > 80; })) return;
        }
        const scope = scopeFor(box, 6);
        if (!scope && !dots) return;
        const strip = stripNear(box);
        if (!strip) { if (rep.rejected.length < 20) rep.rejected.push('marks without a carousel next to them: ' + units.length); return; }
        if (units.some(function (x) { return x.generic; }) && units.length !== strip.G.length) return;
        if (!dots && (units.some(function (x) { return x.generic; }) || units.length !== strip.G.length)) return;
        provenRoots.push(box);
        groups.push({ box: box, scope: scope, dots: dots, used: false, strip: strip });
    });
    rep.groups = groups.length;
    // ---------- pressing a control ----------
    const fire = function (el) {
        const r = rectOf(el);
        const init = { bubbles: true, cancelable: true, composed: true, view: W, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true };
        ['pointerover', 'pointerenter', 'mouseover', 'mouseenter', 'pointerdown', 'mousedown', 'pointerup', 'mouseup'].forEach(function (n) {
            const o = Object.assign({}, init);
            if (/enter$/.test(n)) o.bubbles = false;
            try { el.dispatchEvent(new (n.indexOf('pointer') === 0 ? PointerEvent : MouseEvent)(n, o)); } catch (e) { }
        });
        if (typeof el.click === 'function') el.click(); else el.dispatchEvent(new MouseEvent('click', init));
    };
    const stayHere = function (ev) {
        const t = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
        if (t) ev.preventDefault();
    };
    const address = function () {
        const u = new URL(location.href);
        ['img_index', 'slide', 'image', 'photo', 'index'].forEach(function (k) { u.searchParams.delete(k); });
        return u.origin + u.pathname + u.search;
    };
    const dialogs = function () { return arr(document.querySelectorAll('dialog[open],[role="dialog"],[aria-modal="true"]')).filter(function (d) { return d.getClientRects().length; }).length; };
    const press = function (el) {
        const block = pressBlocked(el);
        if (block) { if (rep.blocked.length < 20) rep.blocked.push(block); return function () { }; }
        guardUntil = Date.now() + 5000;
        if (!navHooked && W.navigation && W.navigation.addEventListener) { try { W.navigation.addEventListener('navigate', navGuard); navHooked = true; } catch (e) { } }
        
        const sx = W.scrollX, sy = W.scrollY, url = address(), dl = dialogs();
        W.addEventListener('click', stayHere, true);
        try { fire(el); } finally { W.removeEventListener('click', stayHere, true); }
        return function () {
            if (W.scrollX !== sx || W.scrollY !== sy) W.scrollTo({ left: sx, top: sy, behavior: 'instant' });
            if (address() !== url) { history.back(); throw new Error('the control opens another address'); }
            if (dialogs() > dl) {
                (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true }));
                throw new Error('the control opens a dialog');
            }
        };
    };
    // ---------- looking at a block ----------
    const inList = function (el, list) { return list.some(function (x) { return x && (x === el || x.contains(el)); }); };
    const keyOf = function (el, s) {
        if (el.tagName === 'IMG') return el.currentSrc || el.getAttribute('src') || '';
        if (el.tagName === 'VIDEO') return el.currentSrc || el.getAttribute('poster') || '';
        const m = /url\(["']?([^"')]+)/.exec(s.backgroundImage);
        return m ? m[1] : '';
    };
    const snapshot = function (root, excl) {
        const map = new Map();
        const walk = function (el, po) {
            if (map.size > 2500 || (el !== root && (el.hasAttribute(P + 'injected') || inList(el, excl)))) return;
            const s = css(el);
            if (s.display === 'none') return;
            const o = po * (parseFloat(s.opacity) || 0);
            const r = rectOf(el);
            let text = '';
            for (let n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 3) text += n.nodeValue;
            text = text.trim().replace(/\d+(:\d+)+/g, '#').slice(0, 80);
            map.set(el, { x: r.left, y: r.top, w: r.width, h: r.height, o: s.visibility === 'hidden' ? 0 : o, k: keyOf(el, s), t: text, z: s.zIndex, parent: el.parentElement });
            for (let c = el.firstElementChild; c; c = c.nextElementSibling) if (el.namespaceURI !== 'http://www.w3.org/2000/svg') walk(c, o);
        };
        walk(root, 1);
        return map;
    };
    const signature = function (v, excl) {
        const box = rectOf(v);
        const out = [];
        snapshot(v, excl).forEach(function (n) {
            if ((!n.k && !n.t) || n.o <= 0.5 || n.w <= 0 || n.h <= 0) return;
            const ix = Math.min(n.x + n.w, box.right) - Math.max(n.x, box.left);
            const iy = Math.min(n.y + n.h, box.bottom) - Math.max(n.y, box.top);
            if (ix <= 0 || iy <= 0 || ix * iy < 0.3 * Math.min(n.w * n.h, box.width * box.height)) return;
            out.push((n.k || n.t) + '@' + Math.round((n.x - box.left) / 12) + ',' + Math.round((n.y - box.top) / 12) + ':' + n.z);
        });
        return out.sort().join('|');
    };
    const finiteRunning = function (root, excl) {
        return document.getAnimations().some(function (a) {
            const t = a.effect && a.effect.target;
            if (!t || !root.contains(t) || inList(t, excl) || a.playState !== 'running') return false;
            const c = a.effect.getComputedTiming();
            return isFinite(c.endTime) && c.endTime < 5000;
        });
    };
    const settle = async function (v, excl) {
        const start = Date.now();
        let last = signature(v, excl);
        let since = Date.now();
        while (Date.now() - start < 3000) {
            await sleep(70);
            const s = signature(v, excl);
            if (s !== last) { last = s; since = Date.now(); }
            if (Date.now() - start >= 280 && Date.now() - since >= 250 && !finiteRunning(v, excl)) break;
        }
        const pending = function () {
            const box = rectOf(v);
            return arr(v.querySelectorAll('img')).some(function (i) {
                const r = rectOf(i);
                return !i.complete && r.right > box.left - box.width && r.left < box.right + box.width && r.width > 0;
            });
        };
        const w0 = Date.now();
        while (pending() && Date.now() - w0 < 3000) await sleep(100);
        return signature(v, excl);
    };
    // ---------- first press: which block changes and how it is animated ----------
    const probeRaw = async function (root, ctl, excl) {
        const noisyA = snapshot(root, excl);
        await sleep(250);
        const before = snapshot(root, excl);
        const noisy = new Set();
        before.forEach(function (n, el) {
            const a = noisyA.get(el);
            if (a && (Math.abs(a.x - n.x) > 1 || Math.abs(a.y - n.y) > 1 || Math.abs(a.o - n.o) > 0.05)) noisy.add(el);
        });
        const tracked = function () {
            return arr(root.querySelectorAll('img,video,picture,canvas,li,[style*="transform"],[style*="opacity"],[style*="url("],[class*="slide" i]')).slice(0, 160);
        };
        const sample = function (t) {
            const m = new Map();
            tracked().forEach(function (el) {
                if (inList(el, excl) || !el.getClientRects().length) return;
                const r = rectOf(el);
                m.set(el, { x: r.left, y: r.top, o: css(el).visibility === 'hidden' ? 0 : opacityUpTo(el, root) });
            });
            return { t: t, m: m };
        };
        const anims = new Map();
        const old = new Set(document.getAnimations());
        const frames = [sample(performance.now())];
        const finish = press(ctl);
        const start = performance.now();
        let lastChange = start;
        while (performance.now() - start < 2600) {
            const now = await frame();
            document.getAnimations().forEach(function (a) {
                const t = a.effect && a.effect.target;
                if (!t || old.has(a) || anims.has(a) || !root.contains(t) || inList(t, excl)) return;
                const c = a.effect.getTiming();
                const kf = a.effect.getKeyframes();
                const props = a.transitionProperty || Object.keys(kf[0] || {}).join(' ');
                anims.set(a, { target: t, dur: Number(c.duration) || 0, easing: (kf[0] && kf[0].easing && kf[0].easing !== 'linear') ? kf[0].easing : c.easing, props: props });
            });
            const f = sample(now);
            const prev = frames[frames.length - 1];
            let diff = f.m.size !== prev.m.size;
            f.m.forEach(function (v, el) {
                const q = prev.m.get(el);
                if (!noisy.has(el) && (!q || Math.abs(q.x - v.x) > 0.4 || Math.abs(q.y - v.y) > 0.4 || Math.abs(q.o - v.o) > 0.004)) diff = true;
            });
            frames.push(f);
            if (diff) lastChange = now;
            if (now - start > 600 && now - lastChange > 400) break;
        }
        finish();
        await settle(root, excl);
        const after = snapshot(root, excl);
        const changed = [];
        after.forEach(function (n, el) {
            if (noisy.has(el) || (!n.k && !n.t && !/^(IMG|VIDEO|CANVAS)$/.test(el.tagName))) return;
            const b = before.get(el);
            if (!b) { if (n.o > 0.1) changed.push(el); return; }
            if (Math.abs(b.x - n.x) > 3 || Math.abs(b.y - n.y) > 3 || Math.abs(b.o - n.o) > 0.3 || b.k !== n.k || b.t !== n.t || b.z !== n.z) changed.push(el);
        });
        before.forEach(function (n, el) {
            if (!noisy.has(el) && (n.k || n.t) && n.o > 0.1 && !after.has(el) && n.parent && n.parent.isConnected && root.contains(n.parent)) changed.push(n.parent);
        });
        // an arrow that appears or goes away after the press is not the content that is switched
        const arrowPart = function (el) {
            const b = el.closest('button,[role="button"],a');
            return !!b && !!dirOf(b);
        };
        for (let i = changed.length - 1; i >= 0; i--) if (arrowPart(changed[i])) changed.splice(i, 1);
        if (!changed.length) return null;
        let v = changed[0];
        changed.forEach(function (el) { while (v && !v.contains(el)) v = v.parentElement; });
        const bad = /^(IMG|VIDEO|CANVAS|PICTURE|IFRAME|svg|LI|P|A|BUTTON|LABEL|SPAN|H[1-6]|TABLE|TBODY|THEAD|TR|TD|TH|INPUT|SELECT)$/;
        while (v && (bad.test(v.tagName) || /^(inline|contents)$/.test(css(v).display))) v = v.parentElement;
        // the box that clips the moving strip. The size is taken together with the switched content: a list of slides
        // may be 1 pixel wide with all its slides placed over it (Instagram)
        const clips = function (e) { return /hidden|clip|auto|scroll/.test(css(e).overflowX); };
        if (v) {
            const own = rectOf(v);
            const u = { l: own.left, t: own.top, r: own.right, b: own.bottom };
            changed.forEach(function (el) {
                const r = rectOf(el);
                if (!v.contains(el) || r.width <= 0 || r.height <= 0) return;
                u.l = Math.min(u.l, r.left); u.t = Math.min(u.t, r.top); u.r = Math.max(u.r, r.right); u.b = Math.max(u.b, r.bottom);
            });
            const thin = own.width < 40 || own.height < 20;
            if (thin || !clips(v)) {
                let first = null;
                for (let p = v.parentElement, k = 0; !rootLike(p) && k < 6; p = p.parentElement, k++) {
                    const a = rectOf(p);
                    if (a.width > (u.r - u.l) * 1.35 + 40 || a.height > (u.b - u.t) * 1.35 + 60) break;
                    if (bad.test(p.tagName) || css(p).display === 'contents') continue;
                    if (!first && a.width >= 40 && a.height >= 20) first = p;
                    if (clips(p) && a.width >= 40 && a.height >= 20) { v = p; first = null; break; }
                }
                if (thin && first && (rectOf(v).width < 40 || rectOf(v).height < 20)) v = first;
            }
        }
        
        // a strip that clips itself and moves inside a narrower clipping box (Glide, some Splide/Keen layouts): the box is the window
        for (let k = 0; v && k < 3 && v.parentElement && !rootLike(v.parentElement); k++) {
            const pr = v.parentElement;
            const pa = rectOf(pr);
            const pb = rectOf(v);
            if (!bad.test(pr.tagName) && clips(pr) && pa.width >= 40 && pa.height >= 20 && (pa.width < pb.width * 0.75 || pa.height < pb.height * 0.75)) v = pr; else break;
        }
        if (rootLike(v)) return null;
        const vr = rectOf(v);
        if (vr.width < 40 || vr.height < 20 || vr.width * vr.height > 3 * W.innerWidth * W.innerHeight || v.getElementsByTagName('*').length > 1500) return null;
        if (!mediaIn(v).length && !v.querySelector('img') && !isMedia(v)) {
            let ok = false;
            for (let p = v, k = 0; p && k < 4; p = p.parentElement, k++) if (carouselish(p)) ok = true;
            if (!ok) return null;
        }
        return { v: v, anim: analyse(frames, anims, v, noisy) };
    };
    const analyse = function (frames, anims, v, noisy) {
        const last = frames[frames.length - 1];
        const moves = [];
        const fades = [];
        last.m.forEach(function (end, el) {
            if (!v.contains(el) || el === v || noisy.has(el)) return;
            const series = frames.filter(function (f) { return f.m.has(el); }).map(function (f) { return { t: f.t, p: f.m.get(el) }; });
            const a = series[0].p;
            if (Math.max(a.o, end.o) <= 0.1) return;
            const dx = end.x - a.x, dy = end.y - a.y;
            if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
                const axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
                const total = axis === 'x' ? dx : dy;
                const between = series.filter(function (s) { const q = (s.p[axis] - a[axis]) / total; return q > 0.03 && q < 0.97; }).length;
                moves.push({ axis: axis, d: total, between: between, series: series, from: a[axis], val: axis });
            }
            const lo = Math.min(a.o, end.o), hi = Math.max(a.o, end.o);
            const mid = series.filter(function (s) { return s.p.o > 0.04 && s.p.o < 0.96 && (hi - lo > 0.3 || Math.abs(s.p.o - end.o) > 0.1); }).length;
            if (mid >= 2) fades.push({ series: series, from: a.o, d: end.o - a.o, between: mid, val: 'o' });
        });
        const res = { type: 'none', dur: 0, easing: 'ease', step: 0, sign: -1 };
        const sliding = moves.filter(function (m) { return m.between >= 2; });
        if (moves.length) {
            const axis = moves.filter(function (m) { return m.axis === 'x'; }).length * 2 >= moves.length ? 'x' : 'y';
            const l = moves.filter(function (m) { return m.axis === axis; }).sort(function (a, b) { return Math.abs(a.d) - Math.abs(b.d); });
            const mid = l[Math.floor(l.length / 2)];
            res.step = Math.abs(mid.d);
            res.sign = mid.d < 0 ? -1 : 1;
            res.axis = axis;
        }
        let used = null;
        if (sliding.length) { res.type = 'slide'; used = sliding.sort(function (a, b) { return b.between - a.between; })[0]; res.axis = used.axis; res.sign = used.d < 0 ? -1 : 1; }
        else if (fades.length) { res.type = 'fade'; used = fades.sort(function (a, b) { return b.between - a.between || Math.abs(b.d) - Math.abs(a.d); })[0]; }
        // a CSS transition / animation tells its own time and easing
        let best = null;
        anims.forEach(function (a) {
            if (!(v.contains(a.target) || a.target.contains(v)) || a.dur < 40 || a.dur > 6000) return;
            if (!/transform|translate|left|top|margin|opacity|scale|clip/i.test(a.props)) return;
            const fits = res.type === 'fade' ? /opacity/i.test(a.props) : /transform|translate|left|top|margin/i.test(a.props);
            const score = (fits ? 100000 : 0) + a.dur;
            if (!best || score > best.score) best = { score: score, a: a };
        });
        if (best) {
            if (res.type === 'none') res.type = (moves.length && /transform|translate|left|margin/i.test(best.a.props)) ? 'slide' : 'fade';
            res.dur = Math.round(best.a.dur);
            res.easing = best.a.easing || 'ease';
        } else if (used) {
            // animated by a script: time and easing are taken from the frames that were seen
            const s = used.series;
            const prog = s.map(function (q) { return { t: q.t, v: used.d ? (q.p[used.val] - used.from) / used.d : 1 }; });
            let i0 = 0;
            while (i0 + 1 < prog.length && Math.abs(prog[i0 + 1].v) < 0.004) i0++;
            let i1 = prog.length - 1;
            while (i1 > i0 && Math.abs(prog[i1 - 1].v - 1) < 0.004) i1--;
            const span = prog[i1].t - prog[i0].t;
            if (span >= 40) {
                res.dur = Math.round(span);
                const pts = [];
                const stepN = Math.max(1, Math.ceil((i1 - i0) / 24));
                for (let i = i0 + stepN; i < i1; i += stepN) pts.push((Math.round(prog[i].v * 1000) / 1000) + ' ' + (Math.round((prog[i].t - prog[i0].t) / span * 1000) / 10) + '%');
                res.easing = pts.length ? 'linear(0, ' + pts.join(', ') + ', 1)' : 'ease';
            }
        }
        if (!res.dur) res.type = 'none';
        if (res.type === 'slide' && !res.step) res.type = 'fade';
        return res;
    };
    // ---------- copies ----------
    let pseudoId = 0;
    const strip = function (el) {
        arr(el.attributes).forEach(function (a) { if (a.name.indexOf(P) === 0 && a.name !== P + 'dv') el.removeAttribute(a.name); });
    };
    const copyImage = function (o, n) {
        const src = o.currentSrc || o.src;
        if (src) n.setAttribute('src', src);
        ['srcset', 'sizes', 'loading'].forEach(function (a) { n.removeAttribute(a); });
    };
    const copyView = function (v, excl) {
        const copy = v.cloneNode(true);
        const from = [v].concat(arr(v.querySelectorAll('*')));
        const to = [copy].concat(arr(copy.querySelectorAll('*')));
        const later = [];
        from.forEach(function (o, i) {
            const n = to[i];
            if (o !== v && o.hasAttribute(P + 'injected')) { later.push(function () { n.remove(); }); return; }
            if (excl.indexOf(o) >= 0) n.style.setProperty('visibility', 'hidden', 'important');
            const tag = o.tagName;
            if (tag === 'SCRIPT') later.push(function () { n.remove(); });
            else if (tag === 'IMG') copyImage(o, n);
            else if (tag === 'SOURCE' && o.parentElement && o.parentElement.tagName === 'PICTURE') later.push(function () { n.remove(); });
            else if (tag === 'CANVAS' || tag === 'VIDEO') {
                let url = '';
                const decor = tag === 'VIDEO' && !o.controls && (o.muted || o.hasAttribute('muted')) && (o.loop || o.autoplay);
                if (!decor) {
                    try {
                        if (tag === 'CANVAS') url = o.toDataURL('image/png');
                        else if (o.readyState >= 2 && o.videoWidth) {
                            const c = document.createElement('canvas');
                            c.width = o.videoWidth; c.height = o.videoHeight;
                            c.getContext('2d').drawImage(o, 0, 0);
                            url = c.toDataURL('image/jpeg', 0.92);
                        }
                    } catch (e) { url = ''; }
                    if (!url && tag === 'VIDEO') url = o.poster || '';
                }
                if (url) later.push(function () {
                    const img = document.createElement('img');
                    arr(n.attributes).forEach(function (a) { if (!/^(src|poster|width|height|autoplay|loop|muted|preload|playsinline)$/.test(a.name)) img.setAttribute(a.name, a.value); });
                    const s = css(o);
                    img.style.width = s.width; img.style.height = s.height; img.style.objectFit = tag === 'VIDEO' ? (s.objectFit === 'fill' ? 'contain' : s.objectFit) : s.objectFit;
                    img.setAttribute('src', url);
                    n.replaceWith(img);
                });
            } else if (tag === 'INPUT') {
                if (o.checked) n.setAttribute('checked', ''); else n.removeAttribute('checked');
                if (o.type === 'radio') n.removeAttribute('name');
            }
            if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') n.style.color = css(o).color;
            if ((o.scrollLeft || o.scrollTop) && n.children.length) {
                const x = -o.scrollLeft, y = -o.scrollTop;
                arr(n.children).forEach(function (k) { k.style.translate = x + 'px ' + y + 'px'; });
                n.style.overflow = 'hidden';
            }
            strip(n);
        });
        later.forEach(function (f) { f(); });
        // (patch MhtCarouselPrecise) a layer keeps only what can be seen: a big part that lies completely outside of the block is emptied
        // (its size stays). A strip of 20 slides was copied 20 times (45 000 elements): the saved page scrolled badly there.
        const vb = rectOf(v);
        // the box of an element is not where its content is (a flex track is as wide as the window and its slides run out of it): the
        // "outside" test is made on the box of the whole content of the element (the union of the boxes of all that is inside)
        const where = new Map();
        for (let i = 0; i < from.length; i++) where.set(from[i], i);
        const U = new Array(from.length);
        for (let i = from.length - 1; i >= 0; i--) {
            const o = from[i];
            const r0 = rectOf(o);
            let u = (r0.width > 0 || r0.height > 0) ? { l: r0.left, t: r0.top, r: r0.right, b: r0.bottom } : null;
            for (let k = 0; k < o.children.length; k++) {
                const j = where.get(o.children[k]);
                const w = j === undefined ? null : U[j];
                if (w) u = u ? { l: Math.min(u.l, w.l), t: Math.min(u.t, w.t), r: Math.max(u.r, w.r), b: Math.max(u.b, w.b) } : w;
            }
            U[i] = u;
        }
        const gone = new Set();
        for (let i = 1; i < from.length; i++) {
            const o = from[i], n = to[i];
            if (!n.parentNode || o.children.length < 1 || !U[i]) continue;
            let inside = false;
            for (let a = n.parentNode; a; a = a.parentNode) if (gone.has(a)) { inside = true; break; }
            if (inside) continue;
            const u = U[i];
            if (!(u.r <= vb.left - 8 || u.l >= vb.right + 8 || u.b <= vb.top - 8 || u.t >= vb.bottom + 8)) continue;
            if (o.getElementsByTagName('*').length < 12) continue;
            n.replaceChildren();
            n.style.setProperty('min-width', (u.r - u.l) + 'px', 'important');
            n.style.setProperty('min-height', (u.b - u.t) + 'px', 'important');
            gone.add(n);
        }
        return copy;
    };
    const FROZEN = ['display', 'box-sizing', 'width', 'height', 'min-width', 'min-height', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
        'border-top-width', 'border-top-style', 'border-top-color', 'border-right-width', 'border-right-style', 'border-right-color',
        'border-bottom-width', 'border-bottom-style', 'border-bottom-color', 'border-left-width', 'border-left-style', 'border-left-color',
        'border-top-left-radius', 'border-top-right-radius', 'border-bottom-left-radius', 'border-bottom-right-radius',
        'background-color', 'background-image', 'background-size', 'background-position', 'background-repeat', 'color', 'opacity',
        'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'text-transform', 'text-align', 'text-decoration-line', 'text-indent', 'white-space',
        'flex-direction', 'align-items', 'justify-content', 'flex-grow', 'flex-shrink', 'row-gap', 'column-gap', 'overflow-x', 'overflow-y',
        'box-shadow', 'filter', 'backdrop-filter', 'transform', 'transform-origin', 'translate', 'scale', 'rotate', 'fill', 'stroke', 'stroke-width', 'object-fit', 'mask-image'];
    const INNER = ['position', 'top', 'right', 'bottom', 'left', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'visibility', 'z-index'];
    const declarations = function (s, list) {
        return list.map(function (p) { const x = s.getPropertyValue(p); return x && !(p === 'visibility' && x === 'visible') ? p + ':' + x + '!important;' : ''; }).join('');
    };
    const freeze = function (el) {
        const rules = [];
        const make = function (o, depth) {
            const html = o.namespaceURI === 'http://www.w3.org/1999/xhtml';
            let tag = o.localName;
            if (html && /^(button|a|input|label|li|summary|details|select|textarea|form|p)$/.test(tag)) tag = depth ? 'span' : 'div';
            const n = html ? document.createElement(tag) : document.createElementNS(o.namespaceURI, tag);
            arr(o.attributes).forEach(function (a) {
                if (/^(id|name|href|type|for|tabindex|style|disabled|srcset|sizes|loading)$/.test(a.name) || a.name.indexOf('on') === 0 || a.name.indexOf(P) === 0) return;
                try { n.setAttributeNS(a.namespaceURI, a.name, a.value); } catch (e) { }
            });
            if (o.tagName === 'IMG') copyImage(o, n);
            const s = css(o);
            let st = declarations(s, depth ? FROZEN.concat(INNER) : FROZEN);
            if (!html && o.localName !== 'svg') st = declarations(s, ['fill', 'stroke', 'stroke-width', 'opacity', 'color', 'visibility', 'transform']);
            n.setAttribute('style', st);
            ['::before', '::after'].forEach(function (ps) {
                if (!html) return;
                const q = css(o, ps);
                if (q.content === 'none' || q.content === 'normal') return;
                const id = n.getAttribute(P + 'car-p') || String(++pseudoId);
                n.setAttribute(P + 'car-p', id);
                rules.push('[' + P + 'car-p="' + id + '"]' + ps + '{content:' + q.content + '!important;' + declarations(q, FROZEN.concat(INNER)) + '}');
            });
            let into = n;
            if (o.tagName === 'BUTTON' && !/flex|grid|none/.test(s.display)) {
                n.style.setProperty('display', 'flex', 'important');
                n.style.setProperty('flex-direction', 'column', 'important');
                n.style.setProperty('justify-content', 'center', 'important');
                into = document.createElement('span');
                into.setAttribute('style', 'display:block!important;position:static!important;margin:0!important;padding:0!important;border:0!important');
                n.appendChild(into);
            }
            if (o.tagName === 'INPUT' && o.value && /button|submit/.test(o.type)) n.textContent = o.value;
            for (let c = o.firstChild; c; c = c.nextSibling) {
                if (c.nodeType === 3) into.appendChild(document.createTextNode(c.nodeValue));
                else if (c.nodeType === 1 && c.tagName !== 'SCRIPT' && c.tagName !== 'STYLE') into.appendChild(make(c, depth + 1));
            }
            return n;
        };
        return { node: make(el, 0), rules: rules };
    };
    const padBox = function (el) {
        const r = rectOf(el), s = css(el);
        const bl = parseFloat(s.borderLeftWidth) || 0, bt = parseFloat(s.borderTopWidth) || 0;
        return { l: r.left + bl, t: r.top + bt, w: r.width - bl - (parseFloat(s.borderRightWidth) || 0), h: r.height - bt - (parseFloat(s.borderBottomWidth) || 0) };
    };
    const control = function (kind, index, el, v) {
        if (!el || !el.getClientRects().length) return null;
        const r = rectOf(el);
        const s = css(el);
        if (s.visibility === 'hidden' && kind !== 'dot') return null;
        let op = el.offsetParent;
        if (op === document.body || op === document.documentElement) op = null;
        const w = el.offsetWidth || r.width, h = el.offsetHeight || r.height;
        const f = freeze(el);
        const m = /^matrix\(([^)]+)\)$/.exec(s.transform);
        if (m) {
            const q = m[1].split(',').map(parseFloat);
            f.node.style.setProperty('transform', 'matrix(' + q[0] + ',' + q[1] + ',' + q[2] + ',' + q[3] + ',0,0)', 'important');
            f.node.style.setProperty('transform-origin', '50% 50%', 'important');
        }
        f.node.style.setProperty('translate', 'none', 'important');
        f.node.style.setProperty('width', w + 'px', 'important');
        f.node.style.setProperty('height', h + 'px', 'important');
        f.node.style.setProperty('box-sizing', 'border-box', 'important');
        const o = opacityUpTo(el, document.body);
        const z = (function () { for (let p = el; p && p !== v && p !== document.body; p = p.parentElement) { const n = parseInt(css(p).zIndex, 10); if (n > 0) return n; } return 0; })();
        return {
            kind: kind, index: index, el: el, node: f.node, rules: f.rules, w: w, h: h, cx: r.left + r.width / 2, cy: r.top + r.height / 2,
            op: op, opBox: op ? padBox(op) : null, parent: el.parentElement, parentBox: el.parentElement ? padBox(el.parentElement) : null,
            vBox: padBox(v), off: !!el.disabled, hover: o < 0.1, z: z,
        };
    };
    // ---------- one carousel ----------
    const done = store.list.map(function (e) { return e.v; });
    const overlapsDone = function (v) { return done.some(function (d) { return d === v || d.contains(v) || v.contains(d); }); };
    const findArrow = function (c, d) {
        const ref = c.v ? rectOf(c.v) : rectOf(c.scope);
        let best = null;
        arr(c.scope.querySelectorAll(CTL_QUERY)).forEach(function (el) {
            if (!el.getClientRects().length || dirOf(el) !== d) return;
            const t = arrowTarget(el);
            if (!t) return;
            if (c.proof && !armOK(t, c.proof)) return;
            const r = rectOf(t);
            const cy = r.top + r.height / 2;
            if (cy < ref.top - 120 || cy > ref.bottom + 160) return;
            let score = Math.abs(cy - (ref.top + ref.bottom) / 2);
            const o = c.orig[d] || c.orig[d === 'next' ? 'prev' : 'next'];
            if (c.orig[d] && (c.orig[d].label !== (t.getAttribute('aria-label') || '') || c.orig[d].tag !== t.tagName)) score += 500;
            else if (o && o.tag !== t.tagName) score += 200;
            if (!best || score < best.score) best = { el: t, score: score };
        });
        return best ? best.el : null;
    };
    const usable = function (c, d) { const el = findArrow(c, d); return el && !disabled(el) ? el : null; };
    const dotUnits = function (g) { return g && g.box.isConnected ? unitsOf(g.box) : []; };
    const exclusions = function (c) {
        const l = [];
        if (c.scope) ['prev', 'next'].forEach(function (d) { const e = findArrow(c, d); if (e) l.push(e); });
        if (c.group) l.push(c.group.box);
        return l;
    };
    const capture = function (c, sig) {
        const excl = exclusions(c);
        const ctls = [];
        if (c.scope) ['prev', 'next'].forEach(function (d) { const x = control(d, -1, findArrow(c, d), c.v); if (x) ctls.push(x); });
        dotUnits(c.group).forEach(function (u, j) {
            const x = control('dot', j, u.u, c.v);
            if (!x) return;
            const num = /\d+/.exec(u.t.getAttribute('aria-label') || '');
            x.target = u.t; x.num = num ? +num[0] : 0; x.active = marked(u.u, u.t); x.goal = j;
            ctls.push(x);
        });
        const box = rectOf(c.v);
        const pos = new Map();
        c.v.querySelectorAll('img').forEach(function (i) {
            const k = i.currentSrc || i.src;
            const r = rectOf(i);
            if (k && r.width > 0 && !ours(i)) pos.set(k, pos.has(k) ? null : { x: r.left - box.left, y: r.top - box.top });
        });
        return { sig: sig, view: copyView(c.v, excl), ctls: ctls, pos: pos };
    };
        // ---------- (patch MhtCarouselAuto) a carousel that turns its pages on its own ----------
    // After the walk the carousel is looked at for a while. When it moves by itself, the time between two turns is measured and
    // the order of the pages is noted; mhtCarouselApplyInPage writes the same into the saved page with CSS animations.
    // The walk presses with mouse events of "entering" and never "leaves", and many sliders stop their autoplay while the mouse is
    // over them: so the mouse is let go first.
    const listeners = [];
    const releaseHover = function (c) {
        const els = [];
        const add = function (e) { if (e && e.nodeType === 1 && els.indexOf(e) < 0) els.push(e); };
        for (let p = c.v, k = 0; p && !rootLike(p) && k < 3; p = p.parentElement, k++) add(p);
        if (c.scope) { add(c.scope); ['prev', 'next'].forEach(function (d) { try { add(findArrow(c, d)); } catch (e) { } }); }
        if (c.group) { add(c.group.box); try { dotUnits(c.group).forEach(function (u) { add(u.u); add(u.t); }); } catch (e) { } }
        els.forEach(function (el) {
            const r = rectOf(el);
            const base = { bubbles: true, cancelable: true, composed: true, view: W, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true, relatedTarget: document.body };
            ['pointerout', 'pointerleave', 'mouseout', 'mouseleave'].forEach(function (n) {
                const o = Object.assign({}, base);
                if (/leave$/.test(n)) o.bubbles = false;
                try { el.dispatchEvent(new (n.indexOf('pointer') === 0 ? PointerEvent : MouseEvent)(n, o)); } catch (e) { }
            });
        });
    };
    const listen = async function (c, states, init) {
        if (!opts.auto || !c.v || states.length < 2) return;
        const n = states.length;
        const excl = exclusions(c);
        releaseHover(c);
        await sleep(120);
        const t0 = Date.now();
        const hardEnd = t0 + (opts.autoMax || 18000);
        let deadline = t0 + (opts.autoFirst || 6500);
        let last = signature(c.v, excl);
        const k0 = states.findIndex(function (x) { return x.sig === last; });
        const flips = [];
        let checked = Date.now();
        // (patch MhtCarouselFix) the carousel is looked at only when something in it changed (or once in 1.5 s)
        let dirty = true, lastLook = 0;
        const mo = new MutationObserver(function () { dirty = true; });
        try { mo.observe(c.v, { subtree: true, attributes: true, childList: true }); } catch (e) { }
        while (flips.length < 3 && Date.now() < Math.min(deadline, hardEnd)) {
            await sleep(100);
            if (!c.v.isConnected) { mo.disconnect(); return; }
            const tn = Date.now();
            if (!dirty && tn - lastLook < 1500) { checked = tn; continue; }
            dirty = false;
            lastLook = tn;
            const now = signature(c.v, excl);
            const seenAt = Date.now();
            if (now === last) { checked = seenAt; continue; }
            // the turn began somewhere between the two looks: the middle is the best guess
            const start = Math.round((checked + seenAt) / 2);
            last = await settle(c.v, excl);
            checked = Date.now();
            const at = last;
            flips.push({ t: start, k: states.findIndex(function (x) { return x.sig === at; }) });
            const gap = flips.length > 1 ? start - flips[flips.length - 2].t : 0;
            deadline = Date.now() + Math.max(opts.autoNext || 9000, gap * 1.6);
        }
        mo.disconnect(); if (flips.length < 2) return;
        const ks = [k0].concat(flips.map(function (f) { return f.k; }));
        let plus = 0, minus = 0, bad = 0;
        for (let i = 1; i < ks.length; i++) {
            if (ks[i] < 0 || ks[i - 1] < 0) continue;
            const d = (ks[i] - ks[i - 1] + n) % n;
            if (d === 1) plus++; else if (d === n - 1) minus++; else bad++;
        }
        const gaps = [];
        for (let i = 1; i < flips.length; i++) gaps.push(flips[i].t - flips[i - 1].t);
        gaps.sort(function (x, y) { return x - y; });
        // the average of all turns (the error of one look is spread over them)
        const period = (flips[flips.length - 1].t - flips[0].t) / (flips.length - 1);
        if (bad || plus + minus < 1 || (plus && minus) || period < 700 || gaps[0] < 0.6 * period) return;
        const info = { period: Math.round(period / 10) * 10, dir: plus >= minus ? 1 : -1, pause: opts.autoPause !== false };
        if (c.entry) c.entry.auto = info;
        if (c.report) c.report.auto = info.period + 'ms' + (info.dir < 0 ? ' backwards' : '');
    };const finishCarousel = function (c, states, init, loop) {
        const v = c.v;
        const kids = arr(v.children).filter(function (k) { return !k.hasAttribute(P + 'injected'); });
        const h0 = v.offsetHeight, w0 = v.offsetWidth;
        const keep = kids.map(function (k) { return k.getAttribute('style'); });
        kids.forEach(function (k) { if (k.style) k.style.setProperty('display', 'none', 'important'); });
        const fill = h0 > 0 && Math.abs(v.offsetHeight - h0) <= 2 && Math.abs(v.offsetWidth - w0) <= 2;
        kids.forEach(function (k, i) { if (keep[i] === null) k.removeAttribute('style'); else k.setAttribute('style', keep[i]); });
        const s = css(v);
        const layer = {};
        ['display', 'flex-direction', 'flex-wrap', 'justify-content', 'align-items', 'align-content', 'row-gap', 'column-gap', 'grid-template-columns', 'grid-template-rows', 'grid-auto-flow',
            'padding-top', 'padding-right', 'padding-bottom', 'padding-left'].forEach(function (p) { layer[p] = s.getPropertyValue(p); });
        if (/^(none|inline)$/.test(layer.display)) layer.display = 'block';
        // the controls that the page shows now: they are hidden under the saved ones
        const originals = [];
        if (c.scope) ['prev', 'next'].forEach(function (d) { const e = findArrow(c, d); if (e) originals.push(e); });
        dotUnits(c.group).forEach(function (u) { originals.push(u.u); });
        store.list.push({ originals: originals, v: v, states: states, init: init, loop: loop, anim: c.anim, fill: fill, layer: layer, width: padBox(v).w, height: padBox(v).h });
        c.entry = store.list[store.list.length - 1]; done.push(v); v.setAttribute(P + 'car-k', String(store.list.length - 1));
        rep.saved.push({ tag: v.tagName, cls: cls(v).slice(0, 40), states: states.length, loop: loop, dots: c.group ? dotUnits(c.group).length : 0, arrows: !!c.scope, anim: c.anim.type, ms: c.anim.dur, easing: String(c.anim.easing).slice(0, 60) }); c.report = rep.saved[rep.saved.length - 1]; c.report.why = c.why || ''; c.report.units = c.group ? dotUnits(c.group).length : 0; c.report.viaDots = c.viaDots || 0; c.report.sec = Math.round((Date.now() - t0) / 100) / 10; if (opts.auto) listeners.push(listen(c, states, init).catch(function (e) { }));
    };
    
    
    // ---------- carousels are independent: several are walked through at the same time (patch MhtCarouselParallel) ----------
    // The first press of a carousel (probe) measures how the picture is animated, it must not be disturbed by presses of the
    // other carousels, so the probes run one after another and the other carousels wait for the end of a probe.
    let activeN = 0;   // presses that are in flight
    let probeBusy = null;
    const probe = async function (root, ctl, excl) {
        while (probeBusy) await probeBusy;
        let release;
        probeBusy = new Promise(function (r) { release = r; });
        try { while (activeN > 0) await sleep(40); return await probeRaw(root, ctl, excl); }
        finally { probeBusy = null; release(); }
    };
    // ---------- presses that the page may ignore while it is busy (patch MhtCarouselRobust) ----------
    // Some sites (Instagram) do not react to a control for a moment after the picture was changed. The old code took
    // "the picture did not change" for "the last picture" and saved only the first two states. Now a press that changed
    // nothing is repeated after a pause, and the pause that was needed is remembered for the next presses.
    const pace = { cool: 0, last: 0 };
    // (patch MhtSpeedFilename) the pause between presses is kept per carousel: one shared pace made the carousels wait for each
    // other, so MHT_CAROUSEL_PARALLEL did nothing once any press had been ignored. What was learned is still passed on.
    const paceAll = pace;
    const paceMap = new WeakMap();
    const paceOf = function (v) {
        if (!v || typeof v !== 'object') return paceAll;
        let p = paceMap.get(v);
        if (!p) { p = { cool: paceAll.cool, last: 0 }; paceMap.set(v, p); }
        return p;
    };
    const learnIn = function (p, ms) {
        const c = Math.min(2500, ms + 100);
        if (c > p.cool) p.cool = c;
        if (c > paceAll.cool) paceAll.cool = c;
    };
    const calm = async function (pp) {
        while (probeBusy) await probeBusy;
        const pq = pp || pace; const wait = pq.last + pq.cool - Date.now();
        if (wait > 0) await sleep(Math.min(wait, 3000));
    };
    const waitUsable = async function (c, d, ms, deep) {
        const pace = (c && c.v) ? paceOf(c.v) : paceAll;
        let el = usable(c, d);
        const t0 = Date.now();
        const base = ms === undefined ? ((Date.now() - pace.last < 2500) ? 700 : 200) : ms;
        while (!el && timeLeft() > 0) {
            // a control that is there but locked for a moment (the page does not react while it changes the picture) is waited for longer
            // than a control that is not there (the end of the row); the longer the page was seen to ignore presses, the longer
            const ar = findArrow(c, d);
            const locked = !!ar && !(ar.disabled || ar.getAttribute('aria-disabled') === 'true' || /(^|[^a-z])(disabled|inactive)([^a-z]|$)/i.test(split(cls(ar))));
            if (Date.now() - t0 >= (locked ? (deep ? 8000 : Math.max(base, Math.min(8000, 2500 + pace.cool * 3))) : base)) break;
            await sleep(80);
            el = usable(c, d);
        }
        return el;
    };
    const learn = function (ms) { pace.cool = Math.max(pace.cool, Math.min(2500, ms + 100)); };
    // presses the control that get() returns until the block shows another picture; returns the signature of the block
    const tapDot = async function (get, v, excl, expectChange) {
        const pace = paceOf(v);
        const learn = function (ms) { learnIn(pace, ms); };
        await calm(pace); const before = signature(v, excl);
        let s = before;
        const waits = [0, 500, 1000];
        for (let k = 0; k < waits.length; k++) {
            if (k) {
                await sleep(waits[k]);
                if (signature(v, excl) !== before) { learn(waits[k]); s = await settle(v, excl); break; }
            }
            const el = get();
            if (!el) continue;      // the control is locked for a moment (or gone): wait and look again
            pace.last = Date.now();
            activeN++;
            try { const f = press(el); s = await settle(v, excl); f(); } finally { activeN--; }
            if (s !== before || !expectChange) { if (k && s !== before) learn(waits[k]); break; }
        }
        pace.last = Date.now();
        return s;
    };
    
    // ---------- a carousel that was left away from its first picture is brought back; one that failed is tried once more (patch MhtCarouselRescue) ----------
    const rescue = async function (c) {
        if (!c.v || !c.origin || !c.v.isConnected) return;
        for (let i = 0; i < 8 && timeLeft() > 0; i++) {
            if (signature(c.v, exclusions(c)) === c.origin) return;
            const dir = (usable(c, 'prev') || await waitUsable(c, 'prev', 300, true)) ? 'prev' : 'next';
            const before = signature(c.v, exclusions(c));
            const s = await tapDot(function () { return usable(c, dir); }, c.v, exclusions(c), true);
            if (s === before) break;
        }
    };
        // (patch MhtFillCarousels) the cards of one list are built alike: the first press of a card (the probe, it stops every other
    // press while it runs) tells which block changes and how it is animated; the next cards of the same build take that over
    const tplDone = new Map();
    const tplWait = new Map();   // (patch MhtDecorVideoAnim) the probe of a build that is running now
    const tplKey = function (c) { return c.proof && c.proof.swap && c.prev && c.next && !c.retried ? [c.scope.tagName, cls(c.scope), cls(c.prev), cls(c.next)].join('|') : ''; };
    const tplPath = function (from, to) {
        let a = from, up = 0;
        while (a && !a.contains(to)) { a = a.parentElement; up++; }
        if (!a) return null;
        const down = [];
        for (let p = to; p !== a; p = p.parentElement) down.unshift(arr(p.parentElement.children).indexOf(p));
        return { up: up, down: down };
    };
    const tplUse = function (key, c) {
        const t = key ? tplDone.get(key) : null;
        if (!t) return null;
        let a = c.scope;
        for (let i = 0; i < t.path.up && a; i++) a = a.parentElement;
        for (let i = 0; i < t.path.down.length && a; i++) a = a.children[t.path.down[i]];
        if (!a || rootLike(a) || a.tagName !== t.tag || cls(a) !== t.cls || a.contains(c.next) !== t.holds || overlapsDone(a)) return null;
        const r = rectOf(a);
        if (r.width < 40 || r.height < 20 || (!mediaIn(a).length && !a.querySelector('img'))) return null;
        return { v: a, anim: Object.assign({}, t.anim) };
    };
    const runArrows = async function (c) {
        c.orig = {};
        c.started = true;
        ['prev', 'next'].forEach(function (d) { if (c[d]) c.orig[d] = { label: c[d].getAttribute('aria-label') || '', tag: c[d].tagName }; });
        const first = usable(c, 'next') ? 'next' : 'prev';
        const ctl = usable(c, first);
        if (!ctl || (c.v === undefined && overlapsDone(ctl))) return;
        const startBlock = c.scope;
        const arrows = [findArrow(c, 'prev'), findArrow(c, 'next')];
        const sig0 = signature(startBlock, []);
        const tplK = tplKey(c); let tplHit = tplUse(tplK, c);
        // (patch MhtDecorVideoAnim) another card of this build is being probed: wait for it (8 s at most) instead of probing too.
        // The probes run one by one and stop every press, so cards that probed at the same time made the walk slower, not faster.
        if (!tplHit && tplK && tplWait.has(tplK)) {
            const w = tplWait.get(tplK);
            await Promise.race([w, sleep(8000)]);
            tplHit = tplUse(tplK, c);
            if (!tplHit && tplWait.get(tplK) === w) tplWait.delete(tplK);
        }
        let tplOwn = null;
        if (!tplHit && tplK && !tplWait.has(tplK)) tplWait.set(tplK, new Promise(function (r) { tplOwn = r; }));
        let found = tplHit || await probe(startBlock, ctl,  arrows.concat(groups.filter(function (g) { return g.dots && startBlock.contains(g.box); }).map(function (g) { return g.box; })));
        
        if (!found && signature(startBlock, []) === sig0) {
            // nothing changed at all: the page may have ignored the press while it was busy; press once more after a pause
            for (let k = 0; k < 2 && !found && timeLeft() > 0; k++) {
                await sleep(700 + k * 600);
                const again = usable(c, first);
                if (!again) break;
                found = await probe(startBlock, again, arrows.concat(groups.filter(function (g) { return g.dots && startBlock.contains(g.box); }).map(function (g) { return g.box; })));
            }
        }
        if (tplOwn) {
            if (found && !overlapsDone(found.v) && !tplDone.has(tplK)) { const pth = tplPath(startBlock, found.v); if (pth) tplDone.set(tplK, { key: tplK, path: pth, tag: found.v.tagName, cls: cls(found.v), holds: found.v.contains(c.next), anim: Object.assign({}, found.anim) }); }
            tplWait.delete(tplK);
            tplOwn();
            tplOwn = null;
        }
        if (!found || overlapsDone(found.v)) {
            const b = usable(c, first === 'next' ? 'prev' : 'next');
            if (b || await waitUsable(c, first === 'next' ? 'prev' : 'next', 300, true)) { await tapDot(function () { return usable(c, first === 'next' ? 'prev' : 'next'); }, startBlock, [], true); }
            return;
        }
        c.v = found.v;
        c.anim = found.anim;
        if (tplK && !tplHit) { const pth = tplPath(startBlock, found.v); if (pth) c.tpl = { key: tplK, path: pth, tag: found.v.tagName, cls: cls(found.v), holds: found.v.contains(c.next), anim: Object.assign({}, found.anim) }; }
        if (first === 'prev') c.anim.sign = -c.anim.sign;
        const opposite = first === 'next' ? 'prev' : 'next';
        if (!tplHit && (usable(c, opposite) || await waitUsable(c, opposite, 300, true))) await tapDot(function () { return usable(c, opposite); }, c.v, exclusions(c), true);
        // dots / thumbnails that belong to this block
        const vr = rectOf(c.v);
        let best = null;
        groups.forEach(function (g) {
            if (g.used || !g.box.isConnected) return;
            const r = rectOf(g.box);
            if (r.top < vr.top - 120 || r.top > vr.bottom + 180 || r.right < vr.left || r.left > vr.right) return;
            let up = 0;
            let p = c.v;
            while (p && !p.contains(g.box)) { p = p.parentElement; up++; }
            if (!p || rootLike(p) || up > 18 || done.some(function (d) { return p.contains(d); })) return;
            const score = up * 100 + Math.abs(r.top - vr.bottom) / 10 + (g.dots ? 0 : 50);
            if (!best || score < best.score) best = { g: g, score: score };
        });
        if (best) { c.group = best.g; best.g.used = true; }
        const go = async function (d) {
            const pace = paceOf(c.v);
            const learn = function (ms) { learnIn(pace, ms); };
            let el = usable(c, d) || await waitUsable(c, d);
            if (!el) return null;
            await calm(pace); const before = signature(c.v, exclusions(c));
            let s = before;
            const waits = [0, 500, 1000];
            for (let k = 0; k < waits.length; k++) {
                if (k) {
                    await sleep(waits[k]);
                    if (signature(c.v, exclusions(c)) !== before) { learn(waits[k]); s = await settle(c.v, exclusions(c)); break; }
                    el = usable(c, d) || await waitUsable(c, d, 400);
                    if (!el) break;
                }
                pace.last = Date.now();
                activeN++;
                try { const f = press(el); s = await settle(c.v, exclusions(c)); f(); } finally { activeN--; }
                if (s !== before) { if (k) learn(waits[k]); break; }
            }
            pace.last = Date.now();
            return s;
        };
        const origin = await settle(c.v, exclusions(c));
        c.origin = origin;
        // to the beginning
        let sig = origin;
        const seen = new Set([sig]);
        const backStates = [capture(c, sig)];
        for (let i = 0; i < (c.proof && c.proof.swap ? Math.min(opts.maxStates, opts.swapStates || 12) : opts.maxStates) && timeLeft() > 0; i++) { const s = await go('prev');
            if (s === null || s === sig) break;
            sig = s;
            if (seen.has(s)) break;
            seen.add(s);
            backStates.push(capture(c, s));
        }
        // and through every state to the end
        // (patch MhtFillCarousels) the way back came round to the first state: the carousel is a ring and every state is known already
        const ringDone = backStates.length > 1 && sig === origin;
        const states = ringDone ? [backStates[0]].concat(backStates.slice(1).reverse()) : [backStates[backStates.length - 1].sig === sig ? backStates[backStates.length - 1] : capture(c, sig)];
        let loop = ringDone;
        while (!ringDone && states.length < (c.proof && c.proof.swap ? Math.min(opts.maxStates, opts.swapStates || 12) : opts.maxStates) && timeLeft() > 0) { const s = await go('next');
            if (s === null) { c.why = 'next: no usable arrow after page ' + states.length; break; }
            if (s === states[states.length - 1].sig) { c.why = 'next: nothing changed after page ' + states.length; break; }
            if (s === states[0].sig) { loop = true; break; }
            if (states.some(function (x) { return x.sig === s; })) break;
            states.push(capture(c, s));
        }
        if (timeLeft() <= 0) c.why = 'time budget over';
        // (patch MhtCarouselFix) the arrow stopped (or did not work any more) but the dots show more pages: go on with the dots
        if (!loop && c.group && timeLeft() > 0 && states.length < opts.maxStates) {
            const moreDots = dotUnits(c.group).length;
            for (let j = states.length; j < moreDots && states.length < opts.maxStates && timeLeft() > 0; j++) {
                const jj = j;
                const sj = await tapDot(function () { const q = dotUnits(c.group)[jj]; return q ? q.t : null; }, c.v, exclusions(c), true);
                if (sj === null || states.some(function (x) { return x.sig === sj; })) { c.why = (c.why ? c.why + '; ' : '') + 'dot ' + (j + 1) + ': no new page'; break; }
                states.push(capture(c, sj));
                c.viaDots = (c.viaDots || 0) + 1;
            }
        }
        let at = loop ? 0 : states.length - 1;
        let init = states.findIndex(function (x) { return x.sig === origin; });
        if (init < 0) init = 0;
        // one press of the dot that leads to the first picture is quicker than going back step by step (the loop below checks the result)
        if (states.length > 2 && c.group && init !== at && dotUnits(c.group).length === states.length) {
            await tapDot(function () { const q = dotUnits(c.group)[init]; return q ? q.t : null; }, c.v, exclusions(c), true);
        }
        // back to where the page was
        for (let i = 0; i < states.length + 1 && states.length > 1; i++) {
            const now = signature(c.v, exclusions(c));
            if (now === states[init].sig) break;
            const k = states.findIndex(function (x) { return x.sig === now; });
            if (k >= 0) at = k;
            const d = loop ? ((init - at + states.length) % states.length <= states.length / 2 ? 'next' : 'prev') : (at > init ? 'prev' : 'next');
            if (await go(d) === null && await go(d === 'next' ? 'prev' : 'next') === null) break;
        }
        if (states.length < 2) return;
        // which state does every dot lead to?
        const all = [];
        states.forEach(function (st) { st.ctls.forEach(function (x) { if (x.kind === 'dot') all.push(x); }); });
        const units = dotUnits(c.group);
        const numbered = states.every(function (st, i) { return st.ctls.some(function (x) { return x.kind === 'dot' && x.active && x.num === i + 1; }); });
        // the dots were seen at work: in every state exactly one dot is marked as the active one and it is the dot with the number of the state.
        // Then dot i leads to state i, no test press is needed
        const ordered = !numbered && units.length === states.length && states.length > 2 && states.every(function (st, i) {
            const on = st.ctls.filter(function (x) { return x.kind === 'dot' && x.active; });
            return on.length === 1 && on[0].index === i;
        });
        const home = async function () {
            for (let i = 0; i < states.length; i++) {
                if (signature(c.v, exclusions(c)) === states[init].sig) return;
                const u = dotUnits(c.group);
                if (units.length === states.length && u[init]) { await tapDot(function () { const q = dotUnits(c.group)[init]; return q ? q.t : null; }, c.v, exclusions(c), true); }
                else if (await go('prev') === null) await go('next');
            }
        };
        if (numbered) {
            // "slide 3": the number in the name of the dot (also right when only a part of the dots is shown)
            all.forEach(function (x) { x.goal = x.num >= 1 && x.num <= states.length ? x.num - 1 : null; });
        } else {
            const goals = [];
            if (ordered) { units.forEach(function (u, i) { goals[i] = i; }); }
            else if (units.length === states.length) { const j = (init + 1) % states.length;
                const s = await tapDot(function () { const q = dotUnits(c.group)[j]; return q ? q.t : null; }, c.v, exclusions(c), true);
                if (s === states[j].sig) units.forEach(function (u, i) { goals[i] = i; });
            } else if (units.length > 1 && units.length < states.length) {
                // fewer dots than states (one dot per page): every dot is tried
                for (let j = 0; j < units.length && timeLeft() > 0; j++) {
                    if (!dotUnits(c.group)[j]) break;
                    const s = await tapDot(function () { const q = dotUnits(c.group)[j]; return q ? q.t : null; }, c.v, exclusions(c), true);
                    const k = states.findIndex(function (x) { return x.sig === s; });
                    if (k >= 0) goals[j] = k;
                }
            }
            all.forEach(function (x) { x.goal = goals[x.index] === undefined ? null : goals[x.index]; });
            if (units.length > 1) await home();
        }
        await rescue(c);
        finishCarousel(c, states, init, loop);
        if (c.tpl && !tplDone.has(c.tpl.key)) tplDone.set(c.tpl.key, c.tpl);
    };
    const runGroup =  async function (g) {
        const c = { group: g, scope: null };
        let units = dotUnits(g);
        if (units.length < 2) return;
        let init = activeIndex(units, g.dots);
        if (init < 0) init = 0;
        let base = g.scope || scopeFor(g.box, 6) || g.box.parentElement;
        if (!base) return;
        for (let k = 0; k < 2 && base.parentElement && !rootLike(base.parentElement); k++) {
            const r = rectOf(base.parentElement);
            if (r.width * r.height > 2.5 * W.innerWidth * W.innerHeight) break;
            base = base.parentElement;
        }
        if (overlapsDone(g.box) || done.some(function (d) { return (g.scope || base).contains(d); })) return;
        const j = (init + 1) % units.length;
        const found = await probe(base, units[j].t, [g.box]);
        units = dotUnits(g);
        if (units[init]) { await tapDot(function () { const q = dotUnits(g)[init]; return q ? q.t : null; }, found ? found.v : base, [g.box], true); }
        if (!found || overlapsDone(found.v)) return;
        c.v = found.v;
        c.anim = found.anim;
        if (j < init) c.anim.sign = -c.anim.sign;
        const states = [];
        const origin = await settle(c.v, [g.box]);
        states[init] = capture(c, origin);
        for (let i = 0; i < units.length && timeLeft() > 0; i++) {
            if (i === init) continue;
            if (!dotUnits(g)[i]) break;
            const s = await tapDot(function () { const q = dotUnits(g)[i]; return q ? q.t : null; }, c.v, [g.box], true);
            states[i] = capture(c, s);
        }
        if (dotUnits(g)[init]) await tapDot(function () { const q = dotUnits(g)[init]; return q ? q.t : null; }, c.v, [g.box], true);
        for (let i = 0; i < units.length; i++) if (!states[i]) return;
        if (states.every(function (s) { return s.sig === origin; })) return;
        g.used = true;
        finishCarousel(c, states, init, false);
    };
    // several carousels at the same time (patch MhtCarouselParallel): the page is the same, the blocks do not touch each other
    let notStarted = 0;
    const pool = async function (list, work, size) {
        let next = 0;
        const run = async function () {
            while (next < list.length && store.list.length < opts.max && timeLeft() > 0) {
                const item = list[next++];
                try { await work(item); }
                catch (e) { rep.skipped.push(String(e && e.message || e).slice(0, 120)); }
            }
        };
        const workers = [];
        for (let k = 0; k < Math.min(size, list.length); k++) workers.push(run());
        await Promise.all(workers);
        notStarted += Math.max(0, list.length - next);
    };
    const PAR = Math.max(1, Math.min(8, opts.parallel || 4));
    // a second look at the page (the site goes on mounting rows): what was walked through is not touched again
    for (let ti = clusters.length - 1; ti >= 0; ti--) {
        const cc = clusters[ti];
        if (store.tried.has(cc.next || cc.prev) || (cc.scope && done.some(function (d) { return cc.scope.contains(d); }))) clusters.splice(ti, 1);
    }
    // (patch MhtCarouselAuto) page order: a carousel that has only dots (no arrows) used to wait until every carousel with arrows
    // was done, so the first one on the page was walked through last. Dots that belong to a carousel with arrows are still left to it.
    const ownedByArrows = function (g) {
        const r = rectOf(g.box);
        return clusters.some(function (cc) {
            const rects = [];
            if (cc.proof) rects.push(stripRect(cc.proof));
            if (cc.scope) rects.push(rectOf(cc.scope));
            return rects.some(function (vr) { return r.top >= vr.top - 80 && r.top <= vr.bottom + 180 && r.right >= vr.left && r.left <= vr.right; });
        });
    };
    const lone = groups.filter(function (g) { return !g.used && g.box.isConnected && !ownedByArrows(g); });
    const firstList = clusters.map(function (cc) { return { c: cc, top: cc.proof ? stripRect(cc.proof).top : (cc.scope ? rectOf(cc.scope).top : 0) }; })
        .concat(lone.map(function (g) { return { g: g, top: g.strip ? stripRect(g.strip).top : rectOf(g.box).top }; }))
        .sort(function (x, y) { return x.top - y.top; });
    rep.scanMs = Date.now() - t0;   // (patch MhtDecorVideoAnim) how long the search took before the first press
    await pool(firstList, async function (it) {
        if (it.c) { await runArrows(it.c); return; }
        if (it.g.used || !it.g.box.isConnected) return;
        mediaCache.clear();
        await runGroup(it.g);
    }, PAR);
    // a carousel that was started but not saved is walked through once more, alone and after the others (the page is calmer then)
    const isSaved = function (c) { return !!(c.v && done.indexOf(c.v) >= 0); };
    const failed = clusters.filter(function (c) { return c.started && !isSaved(c); });
    if (failed.length && timeLeft() > 0) {
        for (let fi = 0; fi < failed.length; fi++) {
            try { await rescue(failed[fi]); } catch (e) { }
            failed[fi].v = undefined;
            failed[fi].retried = true;
        }
        await pool(failed, runArrows, 1);
    }
    clusters.forEach(function (c) { if (c.started) store.tried.add(c.next || c.prev); });
    rep.log = clusters.map(function (c) { return { arrow: labelOf(c.next || c.prev).slice(0, 20), started: !!c.started, retried: !!c.retried, saved: isSaved(c) }; });
    await pool(groups, async function (g) {
        if (g.used || !g.box.isConnected) return;
        mediaCache.clear();
        await runGroup(g);
    }, PAR);
    rep.notStarted = notStarted; await Promise.all(listeners);
    if (navHooked) { try { W.navigation.removeEventListener('navigate', navGuard); } catch (e) { } navHooked = false; }
    rep.ms = Date.now() - t0;
    return rep;
}
// Runs inside the page (isolated world), right before the capture: writes the saved states into the page
function mhtCarouselApplyInPage() {
    const store = window['__saveAsMhtCarousel'];
    const P = 'data-save-as-mht-';
    const rep = { applied: 0, skipped: [] };
    if (!store || !store.list.length) return rep;
    const arr = function (l) { return Array.prototype.slice.call(l); };
    const inject = function (el) { el.setAttribute(P + 'injected', 'car'); return el; };
    const q = function (name, value) { return '[' + P + name + (value === undefined ? '' : '="' + value + '"') + ']'; };
    const position = function (el) {
        if (getComputedStyle(el).position !== 'static') return;
        if (!el.hasAttribute(P + 'car-style')) el.setAttribute(P + 'car-style', el.hasAttribute('style') ? 'S' + el.getAttribute('style') : 'N');
        el.style.setProperty('position', 'relative', 'important');
    };
    let css = q('car-hide') + '{display:none!important}' +
        q('car-orig') + ',' + q('car-orig') + ' *{visibility:hidden!important;pointer-events:none!important}' +
        'details' + q('car-d') + '{display:block!important;position:absolute!important;margin:0!important;padding:0!important;border:0!important;min-width:0!important;min-height:0!important;background:none!important;box-shadow:none!important}' +
        'details' + q('car-d') + '>summary{display:block!important;list-style:none!important;margin:0!important;padding:0!important;border:0!important;width:100%!important;height:100%!important;cursor:pointer!important;background:none!important;user-select:none}' +
        'details' + q('car-d') + '>summary::-webkit-details-marker{display:none!important}' +
        'details' + q('car-d') + '>summary::marker{content:""}' +
        'details' + q('car-d') + '>summary *{cursor:pointer!important}';
    // (patch MhtFillCarousels) an element of a block that the site unmounted -> the same element in the copy of its row
    // (the copy is the row as it was right after the walk: the same tree, the same path of child numbers)
    const carTwin = function (old, cv) {
        let o = old, n = cv;
        while (!n.hasAttribute(P + 'injected') && o.parentElement && n.parentElement) { o = o.parentElement; n = n.parentElement; }
        const top = o, ctop = n.hasAttribute(P + 'injected') ? n : null;
        return function (el) {
            if (!el) return null;
            if (el === old) return cv;
            if (el.isConnected) return el.contains(cv) ? el : null;
            if (!ctop || !top.contains(el)) return null;
            const path = [];
            for (let p = el; p !== top; p = p.parentElement) path.push(arr(p.parentElement.children).indexOf(p));
            let m = ctop;
            for (let i = path.length - 1; i >= 0 && m; i--) m = m.children[path[i]];
            return m && m.tagName === el.tagName ? m : null;
        };
    };
    store.list.forEach(function (c, g) {
        let v = c.v;
        // (patch MhtFillCarousels) the site unmounted the block after the walk (a row of a virtual list): the copy of its row is used
        let twin = function (e) { return e; };
        if (!v.isConnected) {
            const cv = arr(document.querySelectorAll('[' + P + 'car-k="' + g + '"]')).filter(function (e) { return e.isConnected && !e.closest('[' + P + 'injected="car"]'); })[0];
            if (cv) { twin = carTwin(v, cv); v = cv; rep.copies = (rep.copies || 0) + 1; }
        }
        if (!v.isConnected) { rep.skipped.push('block is gone'); return; }
        // a strip that moves on its own is already saved by the motion patches
        const moving = q('lp') + ',' + q('mq') + ',' + q('tfs');
        if (v.matches(moving) || v.querySelector(moving)) { rep.skipped.push('moves on its own'); return; }
        const n = c.states.length;
        const id = 'c' + g;
        const kids = arr(v.children).filter(function (k) { return !k.hasAttribute(P + 'injected'); });
        const decor = new Map();
        // (patch MhtDecorVideoPlay) every address of a video (src, currentSrc, each <source>) leads to its mark: a copy has no currentSrc
        const dvUrls = function (x) { const l = [x.currentSrc, x.getAttribute('src') ? x.src : '']; x.querySelectorAll('source[src]').forEach(function (s) { l.push(s.src); }); return l.filter(Boolean); };
        v.querySelectorAll('video' + q('dv')).forEach(function (x) { dvUrls(x).forEach(function (u) { if (!decor.has(u)) decor.set(u, x.getAttribute(P + 'dv')); }); });
        position(v);
        const stage = inject(document.createElement('mht-car-stage'));
        stage.setAttribute(P + 'car-stage', id);
        stage.setAttribute('style', (c.fill ? 'display:block!important;position:absolute!important;left:0!important;top:0!important;width:100%!important;height:100%!important;' :
            'position:relative!important;display:grid!important;grid-template-columns:minmax(0,1fr)!important;width:100%!important;flex:1 0 100%!important;align-self:stretch!important;') +
            'overflow:hidden!important;isolation:isolate!important;margin:0!important;padding:0!important;border:0!important;background:none!important;box-sizing:border-box!important;border-radius:inherit!important');
        c.states.forEach(function (s, i) {
            const tag = /^(DIV|UL|OL|SECTION|ARTICLE|FIGURE|MAIN|ASIDE|HEADER|FOOTER|NAV)$/.test(v.tagName) ? v.tagName.toLowerCase() : 'div';
            const layer = document.createElement(tag);
            arr(s.view.attributes).forEach(function (a) { if (a.name !== 'id') layer.setAttribute(a.name, a.value); });
            const st = layer.style;
            ['opacity', 'visibility', 'transform', 'translate', 'transition', 'animation', 'inset'].forEach(function (p) { st.removeProperty(p); });
            Object.keys(c.layer).forEach(function (p) { st.setProperty(p, c.layer[p], 'important'); });
            const fixed = {
                'box-sizing': 'border-box', width: '100%', 'min-width': '0', 'max-width': 'none', 'max-height': 'none', margin: '0', border: '0',
                background: 'transparent', 'box-shadow': 'none', overflow: 'hidden', transition: 'none',
            };
            if (c.fill) Object.assign(fixed, { position: 'absolute', left: '0', top: '0', height: '100%' });
            else Object.assign(fixed, { position: 'relative', 'grid-area': '1 / 1' });
            Object.keys(fixed).forEach(function (p) { st.setProperty(p, fixed[p], 'important'); });
            layer.setAttribute(P + 'car-g', id);
            layer.setAttribute(P + 'car-i', String(i));
            for (let k = s.view.firstChild; k; k = k.nextSibling) layer.appendChild(k.cloneNode(true));
            layer.querySelectorAll('video').forEach(function (x) { let d = null; dvUrls(x).forEach(function (u) { if (!d && decor.has(u)) d = decor.get(u); }); if (d) x.setAttribute(P + 'dv', d); else x.removeAttribute(P + 'dv'); });
            stage.appendChild(layer);
        });
        // controls
        const overlays = new Map();
        const pairs = new Map();
        const seenOrig = new Set();
        c.states.forEach(function (s, i) {
            s.ctls.forEach(function (x) {
                let anchor = twin(x.op), box = x.opBox;
                if (anchor && anchor !== v && v.contains(anchor)) { anchor = v; box = x.vBox; }
                if (!anchor || !anchor.isConnected) { anchor = twin(x.parent); box = x.parentBox; if (anchor && anchor !== v && v.contains(anchor)) { anchor = v; box = x.vBox; } }
                if (!anchor || !anchor.isConnected) { anchor = v; box = x.vBox; }
                while (/^(BUTTON|A|P|LABEL|SPAN|TABLE|TBODY|TR)$/.test(anchor.tagName) && anchor.parentElement && anchor !== v) {
                    anchor = anchor.parentElement;
                    const r = anchor.getBoundingClientRect();
                    box = { l: r.left, t: r.top, w: r.width, h: r.height };
                }
                position(anchor);
                anchor.setAttribute(P + 'car-anchor', id);
                const ctlEl = twin(x.el);
                if (ctlEl && ctlEl.isConnected && !seenOrig.has(ctlEl)) { seenOrig.add(ctlEl); ctlEl.setAttribute(P + 'car-orig', id); }
                if (!overlays.has(anchor)) overlays.set(anchor, new Map());
                const byState = overlays.get(anchor);
                if (!byState.has(i)) {
                    const o = inject(document.createElement('mht-car-overlay'));
                    o.setAttribute(P + 'car-g', id);
                    o.setAttribute(P + 'car-s', String(i));
                    o.setAttribute('style', 'display:block!important;position:absolute!important;left:0!important;top:0!important;width:100%!important;height:100%!important;margin:0!important;padding:0!important;border:0!important;background:none!important;box-shadow:none!important;z-index:' + Math.max(5, x.z + 1) + '!important;pointer-events:none!important;overflow:visible!important');
                    byState.set(i, o);
                }
                let to = null, dir = 1;
                if (!x.off) {
                    if (x.kind === 'next') to = i + 1 < n ? i + 1 : (c.loop ? 0 : null);
                    else if (x.kind === 'prev') { to = i > 0 ? i - 1 : (c.loop ? n - 1 : null); dir = -1; }
                    else if (x.goal !== null && x.goal !== i && x.goal < n) { to = x.goal; dir = x.goal > i ? 1 : -1; }
                }
                // place: kept relative to the nearer edge (or the middle) of the box, so another window size still fits
                const left = x.cx - x.w / 2 - box.l, top = x.cy - x.h / 2 - box.t;
                const place = function (start, size, total, a, b) {
                    const mid = start + size / 2 - total / 2;
                    const px = function (z) { return Math.round(z * 100) / 100 + 'px'; };
                    if (Math.abs(mid) <= total * 0.2) return a + ':calc(50% + ' + px(start - total / 2) + ')!important;' + b + ':auto!important;';
                    if (mid < 0) return a + ':' + px(start) + '!important;' + b + ':auto!important;';
                    return b + ':' + px(total - start - size) + '!important;' + a + ':auto!important;';
                };
                const style = place(left, x.w, box.w, 'left', 'right') + place(top, x.h, box.h, 'top', 'bottom') + 'width:' + x.w + 'px!important;height:' + x.h + 'px!important;';
                let holder;
                const face = x.node.cloneNode(true);
                face.style.setProperty('margin', '0', 'important');
                face.style.setProperty('position', 'relative', 'important');
                ['top', 'left', 'right', 'bottom'].forEach(function (p) { face.style.setProperty(p, 'auto', 'important'); });
                face.style.removeProperty('visibility');
                const shownAs = face.style.getPropertyValue('display');
                if (/^(inline|inline-block|list-item|table-cell)$/.test(shownAs)) face.style.setProperty('display', 'block', 'important');
                else if (/^inline-(flex|grid)$/.test(shownAs)) face.style.setProperty('display', shownAs.slice(7), 'important');
                face.style.setProperty('vertical-align', 'top', 'important');
                if (to === null) {
                    holder = document.createElement('mht-car-item');
                    holder.setAttribute('style', 'display:block!important;position:absolute!important;margin:0!important;padding:0!important;border:0!important;background:none!important;' + style);
                    holder.appendChild(face);
                } else {
                    const key = i + '-' + to + '-' + dir;
                    pairs.set(key, { f: i, t: to, dir: dir, steps: x.kind === 'dot' ? Math.abs(to - i) : 1 });
                    holder = document.createElement('details');
                    holder.setAttribute('name', 'mht-car-' + id);
                    holder.setAttribute(P + 'car-d', id);
                    holder.setAttribute(P + 'car-t', String(to));
                    holder.setAttribute(P + 'car-a', key);
                    holder.setAttribute('style', style);
                    const sum = document.createElement('summary');
                    const label = x.el.getAttribute('aria-label') || (x.target && x.target.getAttribute('aria-label')) || x.el.getAttribute('title') || '';
                    if (label) { sum.setAttribute('aria-label', label); sum.setAttribute('title', label); }
                    sum.appendChild(face);
                    holder.appendChild(sum);
                }
                if (x.hover) holder.setAttribute(P + 'car-hover', id);
                byState.get(i).appendChild(holder);
                css += x.rules.join('');
            });
        });
        c.originals.forEach(function (origEl) { const el = twin(origEl); if (el && el.isConnected && overlays.size) el.setAttribute(P + 'car-orig', id); });
        // CSS: which state is shown and how it comes in
        const open = function (extra) { return ':root:has(details' + q('car-d', id) + (extra || '') + '[open]) '; };
        const L = q('car-g', id) + q('car-i');
        const S = q('car-g', id) + q('car-s');
        css += L + L + '{visibility:hidden;opacity:0;z-index:0}' + L + L + q('car-i', c.init) + '{visibility:visible;opacity:1;z-index:2}';
        css += S + S + '{visibility:hidden;opacity:0}' + S + S + q('car-s', c.init) + '{visibility:visible;opacity:1}';
        css += S + ' details{pointer-events:none}' + S + q('car-s', c.init) + ' details{pointer-events:auto}';
        css += open() + L + L + '{visibility:hidden;opacity:0;z-index:0}';
        css += open() + S + S + '{visibility:hidden;opacity:0}' + open() + S + S + ' details{pointer-events:none}';
        for (let t = 0; t < n; t++) {
            const w = q('car-t', t);
            css += open(w) + L + q('car-i', t) + q('car-i') + '{visibility:visible;opacity:1;z-index:2}';
            css += open(w) + S + q('car-s', t) + q('car-s') + '{visibility:visible;opacity:1}';
            css += open(w) + S + q('car-s', t) + q('car-s') + ' details{pointer-events:auto}';
        }
        css += q('car-anchor', id) + ' ' + q('car-hover', id) + '{opacity:0}' + q('car-anchor', id) + ':hover ' + q('car-hover', id) + '{opacity:1}';
        const a = c.anim;
        if (a.type !== 'none' && a.dur > 0) {
            const ease = /^[a-z0-9 ,.%()+\-]+$/i.test(a.easing) ? a.easing : 'ease';
            const frames = new Set();
            const size = a.axis === 'y' ? c.height : c.width;
            const move = function (pct) { return (a.axis === 'y' ? 'translateY(' : 'translateX(') + pct + '%)'; };
            pairs.forEach(function (p, key) {
                let inName, outName;
                if (a.type === 'slide') {
                    const step = a.step > 0 && a.step < size * 0.95 ? a.step : size;
                    let far = step * p.steps;
                    if (p.steps === 1) {
                        const moved = [];
                        c.states[p.f].pos.forEach(function (at, k) {
                            const other = c.states[p.t].pos.get(k);
                            if (at && other) { const d = Math.abs(other[a.axis || 'x'] - at[a.axis || 'x']); if (d > 8 && d <= size * 1.05) moved.push(d); }
                        });
                        moved.sort(function (m, k) { return m - k; });
                        if (moved.length) far = moved[Math.floor(moved.length / 2)];
                    }
                    const pct = Math.round(Math.min(size, far) / size * 10000) / 100;
                    // sign: where the content went when the page moved forward
                    const from = -a.sign * p.dir * pct;
                    const tagName = (from < 0 ? 'm' : 'p') + String(Math.abs(from)).replace('.', '_');
                    inName = 'mhtcar-' + id + '-in-' + tagName;
                    outName = 'mhtcar-' + id + '-out-' + tagName;
                    if (!frames.has(tagName)) {
                        frames.add(tagName);
                        css += '@keyframes ' + inName + '{0%{transform:' + move(from) + ';visibility:visible;opacity:1}100%{transform:' + move(0) + ';visibility:visible;opacity:1}}';
                        css += '@keyframes ' + outName + '{0%{transform:' + move(0) + ';visibility:visible;opacity:1}99.9%{visibility:visible;opacity:1}100%{transform:' + move(-from) + ';visibility:hidden;opacity:0}}';
                    }
                } else {
                    inName = 'mhtcar-' + id + '-in-f';
                    outName = 'mhtcar-' + id + '-out-f';
                    if (!frames.has('f')) {
                        frames.add('f');
                        css += '@keyframes ' + inName + '{0%{visibility:visible;opacity:0}100%{visibility:visible;opacity:1}}';
                        css += '@keyframes ' + outName + '{0%{visibility:visible;opacity:1}99.9%{visibility:visible}100%{visibility:hidden;opacity:0}}';
                    }
                }
                const sel = open(q('car-a', key));
                const time = ' ' + a.dur + 'ms ' + ease + ' both';
                css += sel + L + q('car-i', p.t) + q('car-i') + q('car-i') + '{animation:' + inName + time + '}';
                css += sel + L + q('car-i', p.f) + q('car-i') + q('car-i') + '{animation:' + outName + time + ';z-index:1}';
            });
        }
                // (patch MhtCarouselAuto) the page turned its pages by itself: the same is done here with CSS, until a control is pressed
        const au = c.auto;
        if (au && au.period >= 700 && n >= 2) {
            const T = Math.max(700, Math.round(au.period / 10) * 10);
            const D = T * n;
            const dir = au.dir < 0 ? -1 : 1;
            const kind = (a.type !== 'none' && a.dur > 0) ? a.type : 'none';
            const dur = kind === 'none' ? 0 : Math.round(Math.min(a.dur, T * 0.6));
            const axisY = a.axis === 'y';
            const sizeAxis = axisY ? c.height : c.width;
            const stepPx = a.step > 0 && a.step < sizeAxis * 0.95 ? a.step : sizeAxis;
            const pctAuto = sizeAxis > 0 ? Math.round(Math.min(sizeAxis, stepPx) / sizeAxis * 10000) / 100 : 100;
            const fromAuto = -a.sign * dir * pctAuto;
            const moveAuto = function (p) { return (axisY ? 'translateY(' : 'translateX(') + p + '%)'; };
            const pcAuto = function (ms) { return (Math.round(ms / D * 100000) / 1000) + '%'; };
            const keyframes = function (name, frames) {
                const byMs = new Map();
                frames.forEach(function (f) { byMs.set(Math.max(0, Math.min(D, Math.round(f[0]))), f[1]); });
                let out = '@keyframes ' + name + '{';
                Array.from(byMs.keys()).sort(function (x, y) { return x - y; }).forEach(function (k) { out += pcAuto(k) + '{' + byMs.get(k) + '}'; });
                return out + '}';
            };
            const hid = 'visibility:hidden;opacity:0;z-index:0;';
            const slideOn = kind === 'slide';
            const hold = 'visibility:visible;opacity:1;z-index:2;' + (slideOn ? 'transform:' + moveAuto(0) + ';' : '');
            const holdOut = hold.replace('z-index:2', 'z-index:1');
            const inStart = slideOn ? 'visibility:visible;opacity:1;z-index:2;transform:' + moveAuto(fromAuto) + ';' : (kind === 'fade' ? 'visibility:visible;opacity:0;z-index:2;' : hold);
            const outEnd = slideOn ? 'visibility:visible;opacity:1;z-index:1;transform:' + moveAuto(-fromAuto) + ';' : (kind === 'fade' ? 'visibility:visible;opacity:0;z-index:1;' : holdOut);
            const shown = 'visibility:visible;opacity:1;';
            const unseen = 'visibility:hidden;opacity:0;';
            const closed = ':root:not(:has(details' + q('car-d', id) + '[open])) ';
            const delay = dur ? '-' + dur + 'ms' : '0ms';
            for (let k = 0; k < n; k++) {
                const idx = dir > 0 ? (k - c.init + n) % n : (c.init - k + n) % n;
                const s = idx * T, e = s + T;
                const lf = [[0, hid], [D, hid]];
                if (s > 0) lf.push([s - 1, hid]);
                lf.push([s, inStart]);
                if (dur) lf.push([s + dur, hold]);
                lf.push([e - 1, hold]);
                if (dur) {
                    lf.push([e, holdOut], [e + dur, outEnd], [e + dur + 1, hid]);
                } else {
                    lf.push([e, hid]);
                }
                // what runs past the end of the cycle goes on at its beginning
                const wrapped = [];
                lf.forEach(function (f) { if (f[0] >= D && f[1] !== hid) wrapped.push([f[0] - D, f[1]]); else if (f[0] > D) wrapped.push([f[0] - D, f[1]]); });
                const lfAll = lf.filter(function (f) { return f[0] <= D; }).concat(wrapped);
                const of = [[0, unseen], [D, unseen]];
                if (s > 0) of.push([s - 1, unseen]);
                of.push([s, shown], [e - 1, shown]);
                if (e < D) of.push([e, unseen]); else of.push([D, shown]);
                css += keyframes('mhtauto-' + id + '-' + k, lfAll) + keyframes('mhtautoc-' + id + '-' + k, of);
                css += closed + q('car-g', id) + q('car-i', k) + '{animation:mhtauto-' + id + '-' + k + ' ' + D + 'ms linear ' + delay + ' infinite}';
                css += closed + q('car-g', id) + q('car-s', k) + '{animation:mhtautoc-' + id + '-' + k + ' ' + D + 'ms linear ' + delay + ' infinite}';
            }
            css += closed + S + ' details{pointer-events:auto}';
            if (au.pause !== false) css += ':root:not(:has(details' + q('car-d', id) + '[open])):has(mht-car-stage' + q('car-stage', id) + ':hover,' + q('car-anchor', id) + ':hover) ' + q('car-g', id) + '{animation-play-state:paused!important}';
        }kids.forEach(function (k) {
            k.setAttribute(P + 'car-hide', id);
            // (patch MhtDecorVideoPlay) the hidden original is never shown (the layers are): its video is not embedded a second time
            if (k.matches('video')) k.removeAttribute(P + 'dv');
            k.querySelectorAll('video' + q('dv')).forEach(function (x) { x.removeAttribute(P + 'dv'); });
        });
        v.appendChild(stage);
        overlays.forEach(function (byState, anchor) { byState.forEach(function (o) { anchor.appendChild(o); }); });
        rep.applied++;
    });
    const st = inject(document.createElement('style'));
    st.id = '__save_as_mht_carousel_style__';
    st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
    return rep;
}
// Runs inside the page: removes everything of this patch
function mhtCarouselCleanupInPage() {
    const P = 'data-save-as-mht-';
    document.querySelectorAll('[' + P + 'injected="car"]').forEach(function (el) { el.remove(); });
    ['car-hide', 'car-orig', 'car-anchor', 'car-k'].forEach(function (a) {
        document.querySelectorAll('[' + P + a + ']').forEach(function (el) { el.removeAttribute(P + a); });
    });
    document.querySelectorAll('[' + P + 'car-style]').forEach(function (el) {
        const v = el.getAttribute(P + 'car-style') || '';
        if (v.charAt(0) === 'S') el.setAttribute('style', v.slice(1)); else el.removeAttribute('style');
        el.removeAttribute(P + 'car-style');
    });
    delete window['__saveAsMhtCarousel'];
}
async function mhtCarouselCollect(tabId) {
    if (!MHT_CAROUSEL) return;
    try {
        for (let round = 0; round < MHT_CAROUSEL_ROUNDS; round++) {
            const r = await chrome.scripting.executeScript({
                target: { tabId: tabId, allFrames: MHT_CAROUSEL_ALL_FRAMES },
                func: mhtCarouselCollectInPage,
                args: [{ max: MHT_CAROUSEL_MAX, maxStates: MHT_CAROUSEL_MAX_STATES, maxMs: MHT_CAROUSEL_MAX_MS, parallel: MHT_CAROUSEL_PARALLEL, auto: MHT_CAROUSEL_AUTO, autoFirst: MHT_CAROUSEL_AUTO_FIRST_MS, autoNext: MHT_CAROUSEL_AUTO_NEXT_MS, autoMax: MHT_CAROUSEL_AUTO_MAX_MS, autoPause: MHT_CAROUSEL_AUTO_HOVER_PAUSE, swap: MHT_CAROUSEL_SWAP, swapMax: MHT_CAROUSEL_SWAP_MAX, swapStates: MHT_CAROUSEL_SWAP_STATES}],
            });
            // The site goes on mounting rows while the first carousels are walked through (a feed with hundreds of posts): look again, until a
            // look finds nothing new (at least two looks are made)
            let fresh = 0;
            (r || []).forEach(function (x) {
                if (x && x.result) { fresh += (x.result.saved || []).length; console.log('SaveAsMHT: carousels found (look ' + (round + 1) + '):', JSON.stringify(x.result)); }
            });
            if (round >= 1 && !fresh) break;
            try { await mhtSettleDom(tabId); } catch (e) { }
        }
    } catch (e) {
        console.warn('SaveAsMHT: looking for carousels failed', e);
    }
}
async function mhtCarouselApply(tabId) {
    if (!MHT_CAROUSEL) return;
    try {
        const r = await chrome.scripting.executeScript({ target: { tabId: tabId, allFrames: MHT_CAROUSEL_ALL_FRAMES }, func: mhtCarouselApplyInPage });
        const res = r && r[0] && r[0].result;
        if (res && (res.applied || res.skipped.length)) console.log('SaveAsMHT: carousels saved:', JSON.stringify(res));
        try { await chrome.scripting.executeScript({ target: { tabId: tabId, allFrames: MHT_CAROUSEL_ALL_FRAMES }, func: mhtCarouselReportInPage, args: [res || null] }); } catch (e) { }
    } catch (e) {
        console.warn('SaveAsMHT: saving carousels failed', e);
    }
}
async function mhtCarouselCleanup(tabId) {
    if (!MHT_CAROUSEL) return;
    try {
        await chrome.scripting.executeScript({ target: { tabId: tabId, allFrames: MHT_CAROUSEL_ALL_FRAMES }, func: mhtCarouselCleanupInPage });
    } catch (e) { }
}
// === END MhtCarousel ===
