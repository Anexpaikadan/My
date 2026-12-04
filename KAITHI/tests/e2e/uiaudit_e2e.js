// UI/UX sweep: every page and every game screen at a phone size and a desktop size, measured, not eyeballed.
// For each screen it lists: tap targets under 44 px, text under 4.5:1 contrast (3:1 when large), controls with no
// accessible name, images with no alt, text under 12 px, sideways overflow, a page that scrolls, duplicate ids,
// and console errors. Prints a report; exits 1 only on console errors (the rest is for a person to judge).
// node tests/e2e/uiaudit_e2e.js   (dev server on :8080, DB as in config.php)
// KG_LANG=ml for the Malayalam screens; KG_SHOTS=<dir> also saves a screenshot of each screen.
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const ROOT = process.env.KG_URL || 'http://127.0.0.1:8080/';
let SIZES = { phone: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
              desk: { viewport: { width: 1440, height: 900 } } };
// KG_SIZES=360x640,320x568 audits other phone sizes instead; KG_FONT=125 sets the root text size (a phone's large-text
// setting); KG_CALM=1 turns on reduced motion
if (process.env.KG_SIZES) SIZES = Object.fromEntries(process.env.KG_SIZES.split(',').map(wh => { const [width, height] = wh.split('x').map(Number);
  return ['p' + width, { viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]; }));
const sql = q => execFileSync('mysql', ['-ukg', '-pkgpass', 'kg', '-N', '-e', q]).toString();

// Runs inside the page: returns a list of findings for the screen as it is now.
function audit() {
  const out = [];
  const vis = n => { const r = n.getBoundingClientRect(); const s = getComputedStyle(n);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05
      && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth && !n.closest('[aria-hidden="true"],[inert]'); };
  const desc = n => (n.tagName.toLowerCase() + (n.id ? '#' + n.id : '') + (n.className && typeof n.className === 'string' ? '.' + n.className.trim().split(/\s+/).slice(0, 2).join('.') : '')
    + ' "' + (n.getAttribute('aria-label') || n.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30) + '"');
  // tap targets
  for (const n of document.querySelectorAll('button, a[href], input, select, textarea, [role=button], summary, [tabindex]:not([tabindex="-1"])')) {
    if (!vis(n) || n.disabled) continue;
    const r = n.getBoundingClientRect();
    if (r.width < 44 || r.height < 44) {
      const inText = n.tagName === 'A' && getComputedStyle(n).display === 'inline';
      out.push(['tap', `${Math.round(r.width)}x${Math.round(r.height)} ${desc(n)}${inText ? ' (inline link)' : ''}`]);
    }
    const name = (n.getAttribute('aria-label') || n.getAttribute('aria-labelledby') && document.getElementById(n.getAttribute('aria-labelledby'))?.textContent
      || n.textContent || n.getAttribute('title') || n.getAttribute('alt') || n.value || n.placeholder || '').trim();
    const labelled = n.id && document.querySelector(`label[for="${n.id}"]`) || n.closest('label');
    if (!name && !labelled) out.push(['name', desc(n)]);
  }
  // neighbouring tap targets closer than 8px apart (easy to hit the wrong one)
  const onTop = n => { const r = n.getBoundingClientRect(); const x = Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1), y = Math.min(Math.max(r.top + r.height / 2, 0), innerHeight - 1);
    const hit = document.elementFromPoint(x, y); return hit && (n === hit || n.contains(hit)); };
  const taps = [...document.querySelectorAll('button, a[href], [role=button], summary, input, select')].filter(n => vis(n) && !n.disabled && onTop(n)).map(n => [n, n.getBoundingClientRect()]);
  for (let i = 0; i < taps.length; i++) for (let j = i + 1; j < taps.length; j++) {
    const [na, a] = taps[i], [nb, b] = taps[j];
    if (na.contains(nb) || nb.contains(na) || (na.classList.contains('tab') && nb.classList.contains('tab'))) continue;
    const gx = Math.max(b.left - a.right, a.left - b.right), gy = Math.max(b.top - a.bottom, a.top - b.bottom);
    if (gx < 0 && gy < 0) out.push(['overlap', `${desc(na)} and ${desc(nb)}`]);
    else if (Math.max(gx, gy) < 8 && Math.min(gx, gy) < 0 && (a.width < 64 || b.width < 64 || a.height < 64 || b.height < 64)) out.push(['spacing', `${Math.round(Math.max(gx, gy))}px ${desc(na)} | ${desc(nb)}`]);
  }
  for (const n of document.querySelectorAll('img')) if (vis(n) && !n.hasAttribute('alt')) out.push(['alt', n.src.split('/').pop()]);
  // text: size and contrast
  const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
  const rgba = s => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
  const bgOf = n => { let col = [0, 0, 0, 0], stack = [];
    for (let e = n; e; e = e.parentElement) { const s = getComputedStyle(e);
      if (s.backgroundImage !== 'none' && !/gradient/.test(s.backgroundImage)) return null;   // a picture behind: can't judge
      if (/gradient/.test(s.backgroundImage)) { const m = s.backgroundImage.match(/rgba?\([^)]+\)/); if (m) { stack.push(rgba(m[0])); break; } }
      const c = rgba(s.backgroundColor); if (c && c[3] > 0) { stack.push(c); if (c[3] >= 1) break; } }
    stack.push([10, 14, 24, 1]);
    col = stack.reduceRight((acc, c) => c ? [0, 1, 2].map(i => c[i] * c[3] + acc[i] * (1 - c[3])) : acc, [10, 14, 24]);
    return col; };
  const seen = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let t; (t = walker.nextNode());) {
    if (!t.textContent.trim()) continue;
    const n = t.parentElement; if (!n || seen.has(n) || !vis(n)) continue; seen.add(n);
    const s = getComputedStyle(n); const px = parseFloat(s.fontSize);
    if (px < 12) out.push(['small', `${px}px ${desc(n)}`]);
    const fg = rgba(s.color); const bg = bgOf(n); if (!fg || !bg) continue;
    let opa = 1; for (let e = n; e; e = e.parentElement) opa *= +getComputedStyle(e).opacity;
    const a = fg[3] * opa; const f = [0, 1, 2].map(i => fg[i] * a + bg[i] * (1 - a));
    const L1 = lum(f), L2 = lum(bg); const ratio = (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05);
    const large = px >= 24 || (px >= 18.66 && +s.fontWeight >= 700);
    if (ratio < (large ? 3 : 4.5)) out.push(['contrast', `${ratio.toFixed(2)}:1 ${px}px ${desc(n)}`]);
  }
  const se = document.scrollingElement;
  if (se.scrollWidth > se.clientWidth + 1) out.push(['overflow-x', `page is ${se.scrollWidth}px wide in ${se.clientWidth}px`]);
  if (se.scrollHeight > se.clientHeight + 1) out.push(['page-scroll', `page scrolls ${se.scrollHeight - se.clientHeight}px`]);
  for (const n of document.querySelectorAll('body *')) { if (!vis(n)) continue; const r = n.getBoundingClientRect();
    if (r.right > innerWidth + 1 && getComputedStyle(n).position !== 'fixed' && !n.closest('[style*="overflow"], .opps, .hand, .chat-log, #stage')) { out.push(['offscreen', `${desc(n)} right edge ${Math.round(r.right)} > ${innerWidth}`]); break; } }
  // text cut off with no ellipsis: a box that hides overflow and is narrower than its own text
  for (const n of document.querySelectorAll('body *')) { if (!vis(n) || !n.childNodes.length) continue; const s = getComputedStyle(n);
    if (s.overflowX === 'visible' || s.textOverflow === 'ellipsis' || !n.textContent.trim()) continue;
    if (/^(auto|scroll)$/.test(s.overflowX)) continue;
    if (n.scrollWidth > n.clientWidth + 2 && [...n.childNodes].some(c => c.nodeType === 3 && c.textContent.trim())) out.push(['clipped', `${n.scrollWidth}>${n.clientWidth} ${desc(n)}`]); }
  const ids = {}; for (const n of document.querySelectorAll('[id]')) ids[n.id] = (ids[n.id] || 0) + 1;
  for (const [k, v] of Object.entries(ids)) if (v > 1) out.push(['dup-id', `#${k} x${v}`]);
  return out;
}

(async () => {
  const browser = await chromium.launch();
  const report = {}; const errors = [];
  async function player(name, size) {
    const ctx = await browser.newContext(SIZES[size]);
    await ctx.addInitScript(() => { sessionStorage.setItem('kg_splash', '1'); });
    if (process.env.KG_FONT) await ctx.addInitScript(f => { document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = f + '%'; }); }, process.env.KG_FONT);
    if (process.env.KG_LANG) await ctx.addCookies([{ name: 'kg_lang', value: process.env.KG_LANG, url: ROOT }]);
    const page = await ctx.newPage();
    if (process.env.KG_CALM) await page.emulateMedia({ reducedMotion: 'reduce' });
    page.on('pageerror', e => errors.push(`${name}/${size}: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`${name}/${size}: ${m.text()}`); });
    await page.goto(ROOT + 'offline.html');
    const tok = await page.evaluate(async (nickname) => {
      const j = await (await fetch('api.php?action=hello', { method: 'POST', headers: { 'X-KG': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname }) })).json();
      localStorage.setItem('kg_token', j.token); localStorage.setItem('kg_nick', j.nickname); localStorage.setItem('kg_min_seen', '1');
      return j.token;
    }, name);
    page.api = (action, body) => page.evaluate(async ([action, body, tok]) =>
      (await fetch('api.php?action=' + action, { method: 'POST', headers: { 'X-KG': '1', 'X-Player-Token': tok, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json(),
      [action, body, tok]);
    return page;
  }
  const shot = async (page, label) => { await page.waitForTimeout(900); report[label] = await page.evaluate(audit);
    if (process.env.KG_SHOTS) await page.screenshot({ path: `${process.env.KG_SHOTS}/${label.replace(/[^a-z0-9]+/gi, '-')}.png` }); };

  for (const size of Object.keys(SIZES)) {
    const a = await player('Anu', size), b = await player('Biju', size), c = await player('Chinnu', size), d = await player('Devu', size);
    for (const pg of ['index.php', 'app.php']) { await a.goto(ROOT + pg); await shot(a, `${size} ${pg}`); }
    await a.goto(ROOT + 'index.php');
    await a.locator('.game-tile').first().waitFor();
    await a.locator('.game-tile').first().click();
    await a.locator('#game-sheet[open]').waitFor();
    await shot(a, `${size} index.php game sheet`);
    for (const [game, n] of [['kallan_police', 4], ['rummy', 2], ['kazhutha', 3], ['thaayam', 2], ['ludo', 2]]) {
      const { code } = await a.api('room_create', { game, max_players: n + (game === 'rummy' ? 1 : 0), rounds: 1 });
      await b.goto(ROOT + 'join.php?r=' + code); await shot(b, `${size} join.php (${game})`);
      await a.goto(ROOT + 'room.php?r=' + code); await a.locator('#stage').waitFor();
      await shot(a, `${size} ${game} lobby`);
      for (const p of [b, c, d].slice(0, n - 1)) await p.api('room_join', { code });
      if (game === 'rummy') { await b.api('room_join', { code }); await a.api('room_start', { code }); }
      await a.waitForTimeout(1800);
      await shot(a, `${size} ${game} playing`);
      await a.locator('#chat-toggle, .chat-bar, [data-chat-toggle]').first().click({ timeout: 2000 }).catch(() => {});
      await shot(a, `${size} ${game} chat open`);
      sql(`UPDATE rooms SET status='finished', version=version+1 WHERE code='${code}'`);
      await a.waitForTimeout(2500);
      await shot(a, `${size} ${game} result`);
    }
    for (const p of [a, b, c, d]) await p.context().close();
  }
  // summary
  const kinds = {};
  for (const [label, list] of Object.entries(report)) {
    if (!list.length) continue;
    console.log(`\n== ${label}`);
    const seen = new Set();
    for (const [k, msg] of list) { const key = k + msg; if (seen.has(key)) continue; seen.add(key); kinds[k] = (kinds[k] || 0) + 1; console.log(`  ${k.padEnd(11)} ${msg}`); }
  }
  console.log('\nSummary:', JSON.stringify(kinds), `screens: ${Object.keys(report).length}`);
  console.log(errors.length ? 'Console errors:\n  ' + errors.join('\n  ') : 'No console errors');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})();
