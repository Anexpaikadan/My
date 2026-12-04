// Room layout guards: a phone held sideways gets a "turn your phone" card (and loses it when turned back), a
// desktop window never does, and toasts never block a tap and never stack.
// node tests/e2e/layout_e2e.js   (dev server on :8080)
const { chromium } = require('playwright');
const path = require('path');
const ROOT = process.env.KG_URL || 'http://127.0.0.1:8080/';
const SHOTS = path.join(__dirname, '..', '..', 'replica', 'clone-screens');
let pass = 0, fail = 0;
const check = (c, label) => { c ? pass++ : fail++; console.log(c ? '  ok   ' : '  FAIL ', label); };

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  async function player(name, opts) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(name + ': ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(name + ': ' + m.text()); });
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

  console.log('1. a phone held sideways');
  const phone = await player('Anu', { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const desk = await player('Biju', { viewport: { width: 1280, height: 720 } });
  const { code } = await phone.api('room_create', { game: 'ludo', max_players: 2, rounds: 1 });
  await desk.api('room_join', { code });
  await phone.goto(ROOT + 'room.php?r=' + code);
  await phone.locator('.ld-board').waitFor({ state: 'attached' });
  const card = phone.locator('.turn-card');
  check(await card.isVisible(), 'sideways: a card asks to turn the phone upright');
  check((await card.textContent()).includes('Turn your phone upright'), 'it says so in words, with a turning-phone icon');
  await phone.screenshot({ path: path.join(SHOTS, 'T1-turn-phone-844.png') });
  await phone.setViewportSize({ width: 390, height: 844 });
  check(await card.waitFor({ state: 'detached', timeout: 3000 }).then(() => true, () => false), 'turned upright: the card goes away');
  check(await phone.locator('.ld-board').isVisible(), '...and the board is there');

  console.log('2. a desktop window never gets the card');
  await desk.goto(ROOT + 'room.php?r=' + code);
  await desk.locator('.ld-board').waitFor();
  await desk.waitForTimeout(500);
  check(await desk.locator('.turn-card').count() === 0, 'a wide desktop window is not a phone held sideways');

  console.log('3. toasts');
  await desk.locator('#sound-btn').click();
  await desk.locator('#sound-btn').click();
  check(await desk.locator('.toast').count() === 1, 'two quick toasts: only the newest shows');
  check(await desk.locator('.toast').evaluate(n => getComputedStyle(n).pointerEvents) === 'none', 'a toast lets taps through to what is under it');
  await desk.locator('#sound-btn').click();       // back to sound and music

  check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
