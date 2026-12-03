// Game window: minimise to the round button, group chat behind it, your-turn colour, seconds, reopen.
// node tests/e2e/game_window_e2e.js   (dev server on :8080)
const { chromium } = require('playwright');
const path = require('path');
const ROOT = process.env.KG_URL || 'http://127.0.0.1:8080/';
const SHOTS = path.join(__dirname, '..', '..', 'replica', 'clone-screens');
let pass = 0, fail = 0;
const check = (c, label) => { c ? pass++ : fail++; console.log(c ? '  ok   ' : '  FAIL ', label); };

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  async function player(name, viewport) {
    const ctx = await browser.newContext({ viewport });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(name + ': ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(name + ': ' + m.text()); });
    await page.goto(ROOT + 'offline.html');
    const tok = await page.evaluate(async (nickname) => {
      const j = await (await fetch('api.php?action=hello', { method: 'POST', headers: { 'X-KG': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname }) })).json();
      localStorage.setItem('kg_token', j.token); localStorage.setItem('kg_nick', j.nickname);
      return j.token;
    }, name);
    page.api = (action, body) => page.evaluate(async ([action, body, tok]) =>
      (await fetch('api.php?action=' + action, { method: 'POST', headers: { 'X-KG': '1', 'X-Player-Token': tok, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json(),
      [action, body, tok]);
    return page;
  }
  const a = await player('Anu', { width: 390, height: 844 });
  const b = await player('Biju', { width: 1440, height: 900 });
  const { code } = await a.api('room_create', { game: 'ludo', max_players: 2, rounds: 1 });
  await a.goto(ROOT + 'room.php?r=' + code);
  await a.locator('#stage .card').first().waitFor();

  console.log('1. minimise in the lobby');
  const minBtn = a.getByRole('button', { name: /Minimize game/ });
  // wait for the end state: the page arrives with a view transition, and the stage redraws as the first poll lands
  const minShown = await minBtn.waitFor({ state: 'visible', timeout: 10000 }).then(() => true, () => false);
  check(minShown, 'minimise button in the top bar');
  await minBtn.click();
  const bubble = a.locator('.game-bubble');
  await bubble.waitFor();                      // after the shrink animation
  check(await bubble.isVisible(), 'round game button appears');
  check(!(await a.locator('#stage').isVisible()), 'game is hidden');
  check(await a.locator('#chat-input').isVisible(), 'the group chat fills the screen, ready to type');
  await a.waitForTimeout(320);                 // the 280 ms pop-in scales the button, so measure after it
  const box = await bubble.boundingBox();
  check(box && box.x < 20 && Math.abs(box.width - box.height) < 2, 'round button on the left edge');
  check(/1\/2/.test(await bubble.textContent()), 'in the lobby it shows players joined (1/2)');
  await a.locator('#chat-input').fill('Waiting for Biju');
  await a.keyboard.press('Enter');
  await a.locator('.msg-body', { hasText: 'Waiting for Biju' }).waitFor();
  check(true, 'chatting while the game is minimised');
  await a.screenshot({ path: path.join(SHOTS, 'G1-minimised-lobby-390.png') });

  console.log('2. game starts: the window pops up');
  await b.api('room_join', { code });
  await a.locator('.ld-board').waitFor({ timeout: 8000 });
  check(await a.locator('#stage').isVisible() && !(await bubble.isVisible()), 'game window opens by itself when the game starts');

  console.log('3. your turn on the round button');
  await minBtn.click();
  await a.waitForTimeout(600);
  const t = await a.evaluate(() => document.querySelector('.game-bubble').className);
  const mineFirst = /is-mine/.test(t);                // seat 0 (Anu) throws first in game 1
  check(mineFirst, 'button lights up when it is your turn');
  check(/Your turn/.test(await a.locator('.gb-label').textContent()), 'label says Your turn');
  const s1 = parseInt(await a.locator('.gb-secs').textContent(), 10);
  await a.waitForTimeout(2100);
  const s2 = parseInt(await a.locator('.gb-secs').textContent(), 10);
  check(s1 > 0 && s2 < s1, `seconds count down (${s1} → ${s2})`);
  await a.screenshot({ path: path.join(SHOTS, 'G2-your-turn-bubble-390.png') });

  console.log('4. drag, then tap to open');
  const before = await bubble.boundingBox();
  await a.mouse.move(before.x + 30, before.y + 30);
  await a.mouse.down();
  await a.mouse.move(before.x + 30, before.y + 200, { steps: 8 });
  await a.mouse.up();
  const after = await bubble.boundingBox();
  check(after.y > before.y + 120 && await bubble.isVisible(), 'dragging moves the button down and keeps the game minimised');
  await bubble.click();
  check(await a.locator('.ld-board').isVisible(), 'tapping the button opens the game again');

  console.log('5. somebody else’s turn, keyboard, desktop');
  await a.getByRole('button', { name: /Throw/ }).click();
  await b.goto(ROOT + 'room.php?r=' + code);
  await b.locator('.ld-board').waitFor();
  await b.getByRole('button', { name: /Minimize game/ }).focus();
  await b.keyboard.press('Enter');
  await b.waitForTimeout(500);
  check(await b.locator('.game-bubble').isVisible(), 'keyboard can minimise');
  await b.screenshot({ path: path.join(SHOTS, 'G3-minimised-1440.png') });
  await b.locator('.game-bubble').focus();
  await b.keyboard.press('Enter');
  check(await b.locator('.ld-board').isVisible(), 'keyboard can reopen from the round button');
  await b.reload();
  await b.locator('.ld-board').waitFor();
  check(!(await b.locator('.game-bubble').isVisible()), 'reload keeps the last state (open)');

  console.log('6. review fixes');
  // phone chat drawer comes back as it was
  await a.locator('#chat-toggle').click();
  check(await a.locator('#chat').evaluate(n => n.classList.contains('is-open')), 'phone: chat drawer open');
  await a.getByRole('button', { name: /Minimize game/ }).click();
  await a.locator('.game-bubble').waitFor();
  await a.locator('.game-bubble').click();
  check(await a.locator('#chat').evaluate(n => n.classList.contains('is-open')), 'reopening the game keeps the chat drawer open');
  await a.locator('#chat-toggle').click();
  // a cancelled gesture does not leave the button stuck to the pointer
  await a.getByRole('button', { name: /Minimize game/ }).click();
  await bubble.waitFor();
  await a.waitForTimeout(350);                 // let the pop-in finish before measuring
  const top0 = (await bubble.boundingBox()).y;
  await bubble.dispatchEvent('pointerdown', { pointerId: 7, clientY: top0 + 30, isPrimary: true, button: 0 });
  await bubble.dispatchEvent('pointercancel', { pointerId: 7 });
  await bubble.dispatchEvent('pointermove', { pointerId: 7, clientY: top0 + 260, isPrimary: true });
  check(Math.abs((await bubble.boundingBox()).y - top0) < 2, 'after a cancelled gesture the button stays put');
  // results / closed rooms don't show a stale turn
  await a.evaluate(() => {});
  const { execFileSync } = require('child_process');
  execFileSync(process.env.MYSQL || 'mysql', ['-uroot', process.env.DB || 'kg', '-e',
    `UPDATE rooms SET status = 'abandoned', version = version + 1 WHERE code = '${code}'`]);
  await a.waitForFunction(() => document.querySelector('.gb-label')?.textContent === 'Closed', null, { timeout: 8000 })
    .then(() => check(true, 'closed room: button says Closed, no turn or countdown'), () => check(false, 'closed room: button says Closed'));
  check(!(await bubble.evaluate(n => n.classList.contains('is-mine'))) && (await a.locator('.gb-secs').textContent()) === '', 'no your-turn colour or seconds on a closed room');

  const real = errors.filter(e => !/Failed to load resource|favicon/i.test(e));
  check(real.length === 0, 'no console errors' + (real.length ? ': ' + real.join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
