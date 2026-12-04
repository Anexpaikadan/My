// Play online on a phone: tap Ludo, Play online, wait the real 20 seconds; computer players fill the table and play their
// own turns at their own pace while this phone plays its turns. Also checks the app feel: the screen is kept on, the UI
// cannot be text-selected or long-pressed, typing fields still can.
// node tests/e2e/online_bots_e2e.js [screenshot folder]   (dev server on :8080, the DB, mysql on the PATH)
const { chromium, devices } = require('playwright');
const { execSync } = require('child_process');
const ROOT = 'http://127.0.0.1:8080/';
const SHOTS = process.argv[2];
let pass = 0, fail = 0;
const check = (c, l, x = '') => { c ? pass++ : fail++; console.log(c ? '  ok   ' : '  FAIL ', l, c ? '' : x); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sql = q => execSync(`${process.env.MYSQL || 'mysql'} -uroot ${process.env.DB || 'kerala_games_dev'} -N -e "${q.replace(/"/g, '\\"')}"`).toString().trim();
(async () => {
  require('fs').rmSync(require('path').join(require('os').tmpdir(), 'kg_rl'), { recursive: true, force: true });
  sql("UPDATE rooms SET status='abandoned' WHERE is_public=1 AND status IN ('waiting','playing')");
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  await ctx.addInitScript(() => { try { sessionStorage.setItem('kg_splash', '1'); } catch {} });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(ROOT + 'offline.html');
  const tok = await page.evaluate(async () => {
    const r = await fetch('api.php?action=hello', { method: 'POST', headers: { 'X-KG': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname: 'Meenu' }) });
    const j = await r.json(); localStorage.setItem('kg_token', j.token); localStorage.setItem('kg_nick', j.nickname); return j.token;
  });
  const api = (action, body, q = '') => page.evaluate(async ([action, body, tok, q]) => (await fetch('api.php?action=' + action + q, { method: body ? 'POST' : 'GET', headers: { 'X-KG': '1', 'X-Player-Token': tok, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })).json(), [action, body, tok, q]);

  await page.goto(ROOT + 'index.php');
  // app feel on the menu
  const feel = await page.evaluate(() => {
    const tile = document.querySelector('.game-tile');
    const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    tile.dispatchEvent(ev);
    const input = document.querySelector('input[type=text], input:not([type]), textarea');
    let inputOk = null;
    if (input) { const e2 = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); input.dispatchEvent(e2); inputOk = !e2.defaultPrevented; }
    return { menuBlocked: ev.defaultPrevented, inputOk, select: getComputedStyle(document.body).userSelect,
      inputSelect: input ? getComputedStyle(input).userSelect : null, over: getComputedStyle(document.documentElement).overscrollBehaviorY,
      wake: 'wakeLock' in navigator };
  });
  check(feel.menuBlocked, 'long-press menu blocked on a game tile');
  check(feel.inputOk !== false, 'typing fields keep their long-press menu', JSON.stringify(feel));
  check(feel.select === 'none' && feel.inputSelect !== 'none', 'the UI is not text-selectable, typing fields are', JSON.stringify(feel));
  check(feel.over === 'none', 'no pull-to-refresh or rubber band', feel.over);
  await page.locator('.game-tile.gt-ludo').click();
  await page.locator('#quick-btn').click();
  await page.waitForURL(/room\.php/);
  const code = new URL(page.url()).searchParams.get('r');
  await page.locator('.notice').first().waitFor();
  const lobby = await page.locator('.notice').first().innerText();
  check(/Computer players fill the empty seats/.test(lobby), 'lobby says it is looking for real players, then computer players', lobby);
  const awake = await page.evaluate(() => window.KG_AWAKE && window.KG_AWAKE());
  console.log('  info  screen wake lock held in headless Chromium:', awake, '(the browser may refuse it without a real screen)');
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/O1-online-search-390.png` });
  const t0 = Date.now();
  await page.locator('.ld-board').waitFor({ timeout: 30000 });
  const waited = (Date.now() - t0) / 1000;
  check(waited > 12 && waited < 26, `game started by itself after the search (${waited.toFixed(1)} s on this screen)`);
  const fit = await page.evaluate(() => {
    const b = document.querySelector('.ld-board').getBoundingClientRect(), c = document.querySelector('#chat').getBoundingClientRect();
    return { stage: document.querySelector('#stage').clientHeight, boardBottom: Math.round(b.bottom), chatTop: Math.round(c.top), w: Math.round(b.width) };
  });
  check(fit.stage > 500 && fit.boardBottom <= fit.chatTop && fit.w > 300, 'the whole board shows on an open table (no voice bar there)', JSON.stringify(fit));
  const badges = await page.locator('.bot-badge').count();
  check(badges >= 3, `3 computer players marked "Computer" (${badges} badges)`);

  // Play: this phone moves through the API on its turns; computer players take their own 2-second turns.
  const aid = () => Math.random().toString(16).slice(2, 18).padEnd(16, '0');
  let botMoves = 0, lastTurn = null, shot = false;
  const t1 = Date.now();
  while (Date.now() - t1 < 150000) {
    const v = (await api('poll', null, `&code=${code}&since=0&v=0`)).view;
    if (v.room.status === 'finished') break;
    const r = v.round;
    if (r && r.phase === 'turns') {
      if (r.turn_seat !== lastTurn) { if (lastTurn !== null && lastTurn !== v.me.seat) botMoves++; lastTurn = r.turn_seat; }
      if (r.turn_seat === v.me.seat) {
        if (r.stage === 'roll') await api('ld_roll', { code, action_id: aid() });
        else if (r.movable && r.movable.length) await api('ld_move', { code, action_id: aid(), pawn: r.movable[0].i });
      }
    }
    if (!shot && Date.now() - t1 > 20000 && SHOTS) { await page.screenshot({ path: `${SHOTS}/O2-online-bots-playing-390.png` }); shot = true; }
    await sleep(400);
  }
  check(botMoves >= 10, `computer players took turns at their own pace (${botMoves} turn changes in ${((Date.now() - t1) / 1000).toFixed(0)} s)`);
  const sec = await page.evaluate(() => document.querySelector('.countdown') && document.querySelector('.countdown').textContent);
  check(errors.length === 0, 'no script errors', errors.slice(0, 3).join(' | '));

  // Keep-awake logic, with a stand-in wake lock (headless Chromium refuses the real one): taken when the app opens,
  // given up when the phone hides the app, taken again when it comes back.
  const c2 = await browser.newContext({ ...devices['Pixel 7'] });
  await c2.addInitScript(() => {
    window.__wl = { asked: 0, held: 0 };
    let hidden = false;
    Object.defineProperty(document, 'hidden', { get: () => hidden });
    window.__hide = (h) => { hidden = h; document.dispatchEvent(new Event('visibilitychange')); };
    Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => {
      window.__wl.asked++; window.__wl.held++;
      const t = new EventTarget(); t.type = 'screen';
      t.release = async () => { window.__wl.held--; t.dispatchEvent(new Event('release')); };
      window.__wl.lock = t; return t;
    } } });
  });
  const p2 = await c2.newPage();
  await p2.goto(ROOT + 'index.php');
  await p2.waitForFunction(() => window.KG_AWAKE && window.KG_AWAKE());
  check(true, 'screen kept on as soon as the app opens');
  await p2.evaluate(() => { window.__hide(true); return window.__wl.lock.release(); });   // the phone drops the lock when hidden
  const off = await p2.evaluate(() => window.KG_AWAKE());
  await p2.evaluate(() => window.__hide(false));
  await p2.waitForFunction(() => window.KG_AWAKE(), null, { timeout: 3000 }).catch(() => {});
  const back = await p2.evaluate(() => [window.KG_AWAKE(), window.__wl.asked]);
  check(!off && back[0] && back[1] === 2, `kept on again after coming back to the app (asked ${back[1]} times)`);
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
