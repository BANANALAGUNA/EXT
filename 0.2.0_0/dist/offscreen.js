// MHT patch MhtDecorVideoAnim: offscreen document of the extension (offscreen.html).
// A page of an .mht never starts a <video> by itself (Chrome opens an .mht sandboxed and without scripts: autoplay is off and
// the browser shows its own player controls). An animated picture plays there without scripts, so the worker sends every
// decorative video here: the frames are read from the video (a blob of the extension: nothing is tainted), each frame is
// encoded as a WebP picture by the canvas and the frames are joined into one animated WebP (RIFF: VP8X + ANIM + ANMF).
const MHT_ANIM_PER_VIDEO_MS = 25000;

chrome.runtime.onMessage.addListener(function (m, sender, reply) {
    if (!m || m.target !== 'mht-offscreen' || m.type !== 'anim') return false;
    mhtAnim(m.b64, m.mime, m.opts || {}).then(reply, function (e) { reply({ error: String((e && e.message) || e) }); });
    return true;
});

function mhtWait(el, ev, ms) {
    return new Promise(function (resolve, reject) {
        const t = setTimeout(function () { done(); reject(new Error(ev + ': timeout')); }, ms);
        const ok = function () { done(); resolve(); };
        const bad = function () { done(); reject(new Error('the video can not be read')); };
        const done = function () { clearTimeout(t); el.removeEventListener(ev, ok); el.removeEventListener('error', bad); };
        el.addEventListener(ev, ok);
        el.addEventListener('error', bad);
    });
}

async function mhtAnim(b64, mime, o) {
    const fps = o.fps || 10, maxSec = o.maxSec || 10, maxFrames = o.maxFrames || 80, maxW = o.maxW || 480;
    const quality = o.quality || 0.75, maxBytes = o.maxBytes || 10 * 1024 * 1024;
    const t0 = Date.now();
    const bin = atob(b64);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([u8], { type: mime || 'video/mp4' }));
    const v = document.createElement('video');
    v.muted = true;
    v.preload = 'auto';
    v.playsInline = true;
    try {
        const loaded = mhtWait(v, 'loadeddata', 15000);
        v.src = url;
        await loaded;
        const dur = Math.min(isFinite(v.duration) ? v.duration : 0, maxSec);
        if (!(dur > 0) || !v.videoWidth || !v.videoHeight) throw new Error('no frames');
        const w = Math.min(maxW, v.videoWidth);
        const h = Math.max(1, Math.round(v.videoHeight * w / v.videoWidth));
        const n = Math.max(1, Math.min(maxFrames, Math.round(dur * fps)));
        const step = dur / n;
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const g = c.getContext('2d', { alpha: false });
        const frames = [];
        let bytes = 0;
        for (let i = 0; i < n; i++) {
            if (Date.now() - t0 > MHT_ANIM_PER_VIDEO_MS) throw new Error('too slow');
            const at = Math.min(i * step, Math.max(0, v.duration - 0.001));
            if (Math.abs(v.currentTime - at) > 0.0005) {
                const seeked = mhtWait(v, 'seeked', 5000);
                v.currentTime = at;
                await seeked;
            }
            g.drawImage(v, 0, 0, w, h);
            const blob = await new Promise(function (r) { c.toBlob(r, 'image/webp', quality); });
            if (!blob) throw new Error('no webp encoder');
            const data = mhtWebpFrame(new Uint8Array(await blob.arrayBuffer()));
            const ms = Math.round((i + 1) * step * 1000) - Math.round(i * step * 1000);
            const last = frames[frames.length - 1];
            if (last && mhtSame(last.data, data)) { last.ms += ms; continue; }   // a frame like the one before: one frame, longer
            bytes += data.length;
            if (bytes > maxBytes) throw new Error('too big');
            frames.push({ data: data, ms: ms });
        }
        const out = mhtWebpAnim(w, h, frames);
        return { b64: mhtToB64(out), w: w, h: h, frames: frames.length, ms: Date.now() - t0 };
    } finally {
        v.removeAttribute('src');
        try { v.load(); } catch (e) { }
        URL.revokeObjectURL(url);
    }
}

function mhtSame(a, b) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
}
function mhtToB64(u8) {
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
}
// a still WebP -> the chunks that make one frame (ALPH and VP8 / VP8L, with their headers and padding)
function mhtWebpFrame(u8) {
    const tag = function (p) { return String.fromCharCode(u8[p], u8[p + 1], u8[p + 2], u8[p + 3]); };
    if (u8.length < 20 || tag(0) !== 'RIFF' || tag(8) !== 'WEBP') throw new Error('not a webp');
    const parts = [];
    for (let p = 12; p + 8 <= u8.length;) {
        const size = u8[p + 4] | (u8[p + 5] << 8) | (u8[p + 6] << 16) | (u8[p + 7] << 24);
        const end = p + 8 + size + (size & 1);
        const t = tag(p);
        if (t === 'ALPH' || t === 'VP8 ' || t === 'VP8L') parts.push(u8.subarray(p, Math.min(end, u8.length)));
        p = end;
    }
    if (!parts.length) throw new Error('no frame in the webp');
    const len = parts.reduce(function (n, x) { return n + x.length; }, 0);
    const out = new Uint8Array(len);
    let o = 0;
    parts.forEach(function (x) { out.set(x, o); o += x.length; });
    return out;
}
// frames [{ data, ms }] of the size w x h -> an animated WebP that loops for ever
function mhtWebpAnim(w, h, frames) {
    const u24 = function (a, p, v) { a[p] = v & 255; a[p + 1] = (v >> 8) & 255; a[p + 2] = (v >> 16) & 255; };
    const u32 = function (a, p, v) { a[p] = v & 255; a[p + 1] = (v >> 8) & 255; a[p + 2] = (v >> 16) & 255; a[p + 3] = (v >>> 24) & 255; };
    const chunk = function (fourcc, payload) {
        const pad = payload.length & 1;
        const c = new Uint8Array(8 + payload.length + pad);
        for (let i = 0; i < 4; i++) c[i] = fourcc.charCodeAt(i);
        u32(c, 4, payload.length);
        c.set(payload, 8);
        return c;
    };
    const alpha = frames.some(function (f) { return f.data[0] === 65 && f.data[1] === 76 && f.data[2] === 80 && f.data[3] === 72; });
    const vp8x = new Uint8Array(10);
    vp8x[0] = 0x02 | (alpha ? 0x10 : 0);
    u24(vp8x, 4, w - 1);
    u24(vp8x, 7, h - 1);
    const anim = new Uint8Array(6);   // background 0,0,0,0, loop count 0 = for ever
    const list = [chunk('VP8X', vp8x), chunk('ANIM', anim)];
    frames.forEach(function (f) {
        const head = new Uint8Array(16);
        u24(head, 6, w - 1);
        u24(head, 9, h - 1);
        u24(head, 12, Math.max(1, Math.min(0xFFFFFF, f.ms)));
        head[15] = 0x02;               // no blending, no disposal: every frame covers the whole picture
        const body = new Uint8Array(16 + f.data.length);
        body.set(head, 0);
        body.set(f.data, 16);
        list.push(chunk('ANMF', body));
    });
    const total = 4 + list.reduce(function (n, x) { return n + x.length; }, 0);
    const out = new Uint8Array(8 + total);
    out.set([82, 73, 70, 70], 0);
    u32(out, 4, total);
    out.set([87, 69, 66, 80], 8);
    let o = 12;
    list.forEach(function (x) { out.set(x, o); o += x.length; });
    return out;
}
