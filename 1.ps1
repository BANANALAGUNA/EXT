# patch_0.2.0_scroll_mic_carousel.ps1
# ============================================================
# MHT Fix — Scroll Volume + Mic Guard + Carousel Deep
# Target : 0.2.0_0/dist/worker.js  (SaveAsMHT 0.2.0)
# Fixes  : 1) Instagram carousel far down + empty slides
#          2) YouTube home skeleton cards at the end
#          3) YouTube voice/mic button pressed during save
# Method : whitespace-insensitive matcher (squashed anchors),
#          short unique tokens, Substring replacement
#          (no .Replace() count arg), UTF8 BOM, backups.
# Usage  : powershell -ExecutionPolicy Bypass -File .\patch_0.2.0_scroll_mic_carousel.ps1
# Rollback: powershell -ExecutionPolicy Bypass -File .\patch_0.2.0_scroll_mic_carousel.ps1 -Rollback
# ============================================================
param(
  [string]$ExtDir = "0.2.0_0",
  [switch]$Rollback
)
$ErrorActionPreference = "Stop"

function Get-SquashedWithMap {
  param([string]$Text)
  $sb = [System.Text.StringBuilder]::new()
  $map = [System.Collections.Generic.List[int]]::new()
  for ($i = 0; $i -lt $Text.Length; $i++) {
    $c = $Text[$i]
    if ([char]::IsWhiteSpace($c)) { continue }
    [void]$sb.Append($c)
    $map.Add($i)
  }
  return @{ Squashed = $sb.ToString(); Map = $map }
}
function Get-Squashed {
  param([string]$s)
  return -join ($s.ToCharArray() | Where-Object { -not [char]::IsWhiteSpace($_) })
}
function Find-Squashed {
  param([string]$Haystack, [string]$Needle, [int]$StartPos = 0)
  $needleSq = Get-Squashed -s $Needle
  if ([string]::IsNullOrEmpty($needleSq)) { return $null }
  $h = Get-SquashedWithMap -Text $Haystack
  $sq = $h.Squashed
  $map = $h.Map
  $sqStart = 0
  if ($StartPos -gt 0) {
    $cnt = 0
    $lim = [Math]::Min($StartPos, $Haystack.Length)
    for ($i = 0; $i -lt $lim; $i++) {
      if (-not [char]::IsWhiteSpace($Haystack[$i])) { $cnt++ }
    }
    $sqStart = $cnt
  }
  $idx = $sq.IndexOf($needleSq, $sqStart, [System.StringComparison]::Ordinal)
  if ($idx -lt 0) { return $null }
  $origStart = $map[$idx]
  $origEnd = $map[$idx + $needleSq.Length - 1] + 1
  return @{ Start = $origStart; End = $origEnd; SquashedIndex = $idx }
}
function Insert-BeforeSquashed {
  param([string]$Text, [string]$Needle, [string]$Insertion)
  $f = Find-Squashed -Haystack $Text -Needle $Needle
  if ($null -eq $f) { return @{ Text = $Text; Found = $false } }
  $new = $Text.Substring(0, $f.Start) + $Insertion + $Text.Substring($f.Start)
  return @{ Text = $new; Found = $true }
}
function Insert-AfterSquashed {
  param([string]$Text, [string]$Needle, [string]$Insertion)
  $f = Find-Squashed -Haystack $Text -Needle $Needle
  if ($null -eq $f) { return @{ Text = $Text; Found = $false } }
  $new = $Text.Substring(0, $f.End) + $Insertion + $Text.Substring($f.End)
  return @{ Text = $new; Found = $true }
}

$TargetFile = Join-Path $ExtDir "dist\worker.js"
if (-not (Test-Path -LiteralPath $TargetFile)) {
  Write-Host "ERROR: not found: $TargetFile" -ForegroundColor Red
  Write-Host "Run from repo root (next to 0.2.0_0 folder) or pass -ExtDir <path>."
  exit 1
}

if ($Rollback) {
  $bak = "$TargetFile.bak"
  if (-not (Test-Path -LiteralPath $bak)) {
    $cands = Get-ChildItem -LiteralPath (Split-Path $TargetFile) -Filter "worker.js.bak.*" | Sort-Object LastWriteTime -Descending
    if ($cands) { $bak = $cands[0].FullName }
  }
  if (-not (Test-Path -LiteralPath $bak)) {
    Write-Host "ERROR: backup not found: $TargetFile.bak*" -ForegroundColor Red
    exit 1
  }
  Copy-Item -LiteralPath $bak -Destination $TargetFile -Force
  Write-Host "Rollback OK: restored $bak -> $TargetFile" -ForegroundColor Green
  exit 0
}

# --- read (BOM-aware) ---
$orig = [System.IO.File]::ReadAllText($TargetFile)

# --- idempotency ---
$already = Find-Squashed -Haystack $orig -Needle "MHT_MIC_GUARD"
if ($null -ne $already) {
  Write-Host "Already patched (MHT_MIC_GUARD found). Nothing to do." -ForegroundColor Yellow
  exit 0
}

# --- backup ---
$stamp = Get-Date -Format "yyyyMMdd_HHmmss"
$bakStamped = "$TargetFile.bak.$stamp"
Copy-Item -LiteralPath $TargetFile -Destination $bakStamped -Force
Copy-Item -LiteralPath $TargetFile -Destination "$TargetFile.bak" -Force
Write-Host "Backup: $bakStamped" -ForegroundColor Cyan
Write-Host "Backup: $TargetFile.bak (latest)" -ForegroundColor Cyan

# ============================================================
# JS blocks (single-quoted here-strings: no PS interpolation)
# ============================================================
$jsModules = @'
/* === MHT mic guard (patch MhtMicGuard) ===
   Prevents accidental activation of voice/mic buttons during capture.
   Universal: blocks click() and click events on any element whose
   aria-label/title/id/class/testid matches voice/mic patterns (EN/RU).
   Does not hide overlays — the press never reaches the page. */
const MHT_MIC_GUARD = true;
function mhtMicGuardInPage() {
  const W = window;
  if (W.__saveAsMhtMicGuard) return { installed: true };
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
  W.__saveAsMhtMicGuard = { origClick: origClick, onEvent: onEvent, types: types };
  return { installed: true };
}
function mhtMicGuardCleanupInPage() {
  const W = window;
  const g = W.__saveAsMhtMicGuard;
  if (!g) return;
  try { HTMLElement.prototype.click = g.origClick; } catch (e) { }
  try {
    for (let i = 0; i < g.types.length; i++) document.removeEventListener(g.types[i], g.onEvent, true);
  } catch (e) { }
  delete W.__saveAsMhtMicGuard;
}
async function mhtMicGuard(tabId) {
  if (!MHT_MIC_GUARD) return;
  try { await chrome.scripting.executeScript({ target: { tabId: tabId }, func: mhtMicGuardInPage }); } catch (e) { console.warn('SaveAsMHT: mic guard failed', e); }
}
async function mhtMicGuardCleanup(tabId) {
  if (!MHT_MIC_GUARD) return;
  try { await chrome.scripting.executeScript({ target: { tabId: tabId }, func: mhtMicGuardCleanupInPage }); } catch (e) { }
}
/* === END MhtMicGuard === */
/* === MHT scroll volume (patch MhtScrollVolume) ===
   Determines scrollbar volume (scrollHeight/clientHeight) for the
   window and inner containers, scrolls them programmatically to
   trigger virtual lists (Instagram feed, YouTube grid) and waits
   until content stops growing. No user scrolling required;
   original scroll positions are restored. */
const MHT_SCROLL_VOLUME = true;
const MHT_SCROLL_MAX_MS = 15000;
const MHT_SCROLL_STEP_RATIO = 0.8;
const MHT_SCROLL_STABLE_ROUNDS = 3;
function mhtScrollVolumeInPage(opts) {
  const maxMs = (opts && opts.maxMs) || 15000;
  const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  const isVisible = function (el) {
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0.05;
  };
  const findContainers = function () {
    const list = [];
    const se = document.scrollingElement || document.documentElement;
    if (se) list.push(se);
    if (document.body && document.body !== se) list.push(document.body);
    const all = document.querySelectorAll('div,section,main,article,ul,ol,nav,aside,header,footer,ytd-rich-grid-renderer,ytd-browse,ytm-rich-grid-renderer,[class*="scroll"],[class*="feed"],[class*="grid"]');
    for (let i = 0; i < all.length; i++) {
      const el = all[i];
      if (list.indexOf(el) >= 0) continue;
      if (!isVisible(el)) continue;
      const cs = getComputedStyle(el);
      const oy = cs.overflowY;
      if (oy !== 'auto' && oy !== 'scroll' && oy !== 'overlay') continue;
      if (el.scrollHeight > el.clientHeight + 50) list.push(el);
    }
    return list;
  };
  const forceImages = function () {
    const imgs = document.querySelectorAll('img');
    for (let i = 0; i < imgs.length; i++) {
      const img = imgs[i];
      if (img.loading === 'lazy') img.loading = 'eager';
      const ds = img.getAttribute('data-src');
      if (ds && !img.getAttribute('src')) img.src = ds;
      const dss = img.getAttribute('data-srcset');
      if (dss && !img.getAttribute('srcset')) img.srcset = dss;
      if (img.decode) { try { img.decode().catch(function () { }); } catch (e) { } }
    }
  };
  const countImgs = function () {
    const imgs = document.querySelectorAll('img[src]:not([src=""])');
    return imgs.length;
  };
  const scrollContainer = async function (el, deadline) {
    const isWindow = (el === document.scrollingElement || el === document.documentElement || el === document.body);
    const getTop = function () { return isWindow ? (window.scrollY || document.documentElement.scrollTop || 0) : el.scrollTop; };
    const setTop = function (v) { if (isWindow) window.scrollTo(0, v); else el.scrollTop = v; };
    const getH = function () { return isWindow ? (document.scrollingElement || document.documentElement).scrollHeight : el.scrollHeight; };
    const getCH = function () { return isWindow ? window.innerHeight : el.clientHeight; };
    const orig = getTop();
    let stable = 0;
    let lastH = getH();
    let lastN = countImgs();
    forceImages();
    while (Date.now() < deadline && stable < MHT_SCROLL_STABLE_ROUNDS) {
      const h = getH();
      const ch = getCH();
      const maxTop = Math.max(0, h - ch);
      const cur = getTop();
      const step = Math.max(200, Math.floor(ch * MHT_SCROLL_STEP_RATIO));
      const next = Math.min(maxTop, cur + step);
      if (next === cur) {
        await sleep(400);
        forceImages();
        const nh = getH();
        const nn = countImgs();
        if (nh === lastH && nn === lastN) stable++; else { stable = 0; lastH = nh; lastN = nn; }
        if (stable >= MHT_SCROLL_STABLE_ROUNDS) break;
        continue;
      }
      setTop(next);
      await sleep(350);
      forceImages();
      const nh = getH();
      const nn = countImgs();
      if (nh === lastH && nn === lastN) stable++; else { stable = 0; lastH = nh; lastN = nn; }
      if (next >= maxTop && stable >= 1) {
        await sleep(500);
        const fh = getH();
        if (fh === lastH) stable++;
      }
    }
    setTop(orig);
    await sleep(200);
    return { h: getH(), stable: stable };
  };
  return (async function () {
    const t0 = Date.now();
    const deadline = t0 + maxMs;
    const containers = findContainers();
    const rep = { containers: containers.length, details: [] };
    for (let i = 0; i < containers.length; i++) {
      if (Date.now() > deadline) break;
      try {
        const r = await scrollContainer(containers[i], deadline);
        rep.details.push(r);
      } catch (e) { rep.details.push({ error: String(e && e.message || e).slice(0, 120) }); }
    }
    forceImages();
    await sleep(300);
    rep.at = new Date().toISOString();
    return rep;
  })();
}
async function mhtScrollVolume(tabId) {
  if (!MHT_SCROLL_VOLUME) return;
  try {
    const r = await chrome.scripting.executeScript({ target: { tabId: tabId }, func: mhtScrollVolumeInPage, args: [{ maxMs: MHT_SCROLL_MAX_MS }] });
    const res = r && r[0] && r[0].result;
    if (res) console.log('SaveAsMHT: scroll volume filled:', JSON.stringify(res));
  } catch (e) { console.warn('SaveAsMHT: scroll volume failed', e); }
}
/* === END MhtScrollVolume === */
'@

# ============================================================
# Apply 4 insertions (anchors = short unique tokens)
# ============================================================
$text = $orig
$results = @()

$r = Insert-BeforeSquashed -Text $text -Needle "async function captureTabWithLink(tab)" -Insertion ($jsModules + [Environment]::NewLine)
$text = $r.Text; $results += @{ Name = "modules before captureTabWithLink"; Found = $r.Found }

$r = Insert-AfterSquashed -Text $text -Needle "mhtTickReset();" -Insertion ([Environment]::NewLine + "    await mhtMicGuard(tab.id); mhtTick('micGuard');")
$text = $r.Text; $results += @{ Name = "mic install after mhtTickReset"; Found = $r.Found }

$r = Insert-BeforeSquashed -Text $text -Needle "await mhtCarouselCollect(tab.id);" -Insertion "await mhtScrollVolume(tab.id); mhtTick('scrollVolume'); "
$text = $r.Text; $results += @{ Name = "scroll volume before mhtCarouselCollect"; Found = $r.Found }

$r = Insert-BeforeSquashed -Text $text -Needle "await mhtInputUnlock(tab.id);" -Insertion "try { await mhtMicGuardCleanup(tab.id); } catch (e) { } "
$text = $r.Text; $results += @{ Name = "mic cleanup before mhtInputUnlock"; Found = $r.Found }

$failed = $results | Where-Object { -not $_.Found }
foreach ($x in $results) {
  if ($x.Found) { Write-Host ("OK  : " + $x.Name) -ForegroundColor Green }
  else { Write-Host ("FAIL: " + $x.Name) -ForegroundColor Red }
}
if ($failed) {
  Write-Host "Patch aborted: not all anchors found. File NOT written." -ForegroundColor Red
  Write-Host "Backup kept at $bakStamped"
  exit 1
}

# --- write with UTF8 BOM ---
$utf8bom = [System.Text.UTF8Encoding]::new($true)
[System.IO.File]::WriteAllText($TargetFile, $text, $utf8bom)
Write-Host "Patched OK: $TargetFile (UTF8 BOM)" -ForegroundColor Green
Write-Host "Next: reload extension at chrome://extensions and save again."
