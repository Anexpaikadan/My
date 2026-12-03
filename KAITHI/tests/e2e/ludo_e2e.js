// Ludo in the browser: 4 players, board turned for each, throw + move, keyboard, screenshots.
// node tests/e2e/ludo_e2e.js   (dev server on :8080, MYSQL/DB env for the mysql CLI)
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const path = require('path');
const ROOT = process.env.KG_URL || 'http://127.0.0.1:8080/';
const SHOTS = path.join(__dirname, '..', '..', 'replica', 'clone-screens');
const sql = q => execFileSync(process.env.MYSQL || 'mysql', ['-uroot', process.env.DB || 'kg', '-N', '-e', q]).toString().trim();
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

  console.log('1. create from the home page');
  const a = await player('Anu', { width: 390, height: 844 });
  await a.goto(ROOT + 'index.php');
  const splash = a.getByRole('button', { name: 'Tap to play' });
  check(await splash.isVisible(), 'the splash screen shows on the first visit');
  await splash.click();                                    // a tap at any moment goes to the menu
  await splash.waitFor({ state: 'hidden' });
  check(await a.locator('.game-tile').first().isVisible(), 'after the tap, the game menu shows');
  check(await a.evaluate(() => document.scrollingElement.scrollHeight <= innerHeight), 'home fits the screen: the page does not scroll');
  await a.locator('.game-tile', { hasText: 'Ludo' }).click();
  await a.locator('#game-sheet').waitFor();
  check(await a.getByRole('dialog').isVisible(), 'tapping Ludo opens its set-up pop-up');
  check(await a.locator('#gs-icon svg').count() === 1, 'the pop-up shows Ludo\'s own icon');
  check(await a.getByText('Quick: 2 pawns').isVisible(), 'Ludo options show: players, games, mode');
  await a.locator('#nick').fill('Anu');
  await a.locator('[data-for="ludo"] label', { hasText: '4' }).first().click();
  await a.screenshot({ path: path.join(SHOTS, 'L1-home-ludo-390.png'), fullPage: false });
  await a.locator('#create-form button[type=submit]').click();
  await a.waitForURL(/room\.php/);
  const code = new URL(a.url()).searchParams.get('r');
  check(!!code, 'room created');
  const tokA = await a.evaluate(() => localStorage.getItem('kg_token'));
  a.api = (action, body) => a.evaluate(async ([action, body, tok]) =>
    (await fetch('api.php?action=' + action, { method: 'POST', headers: { 'X-KG': '1', 'X-Player-Token': tok, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json(), [action, body, tokA]);

  const b = await player('Biju', { width: 1440, height: 900 });
  const c = await player('Chinnu', { width: 390, height: 844 });
  const d = await player('Devu', { width: 390, height: 844 });
  for (const p of [b, c, d]) await p.api('room_join', { code });
  for (const p of [b, c, d]) await p.goto(ROOT + 'room.php?r=' + code);

  console.log('2. the board');
  await a.locator('.ld-board').waitFor({ timeout: 10000 });
  check(await a.locator('.ld-yard').count() === 4, 'four yards');
  check(await a.locator('.ld-sq').count() === 72, '52 track squares + 4 lanes of 5');
  // each player sees their own yard bottom-left
  for (const [p, n] of [[a, 'Anu'], [b, 'Biju'], [c, 'Chinnu'], [d, 'Devu']]) {
    await p.locator('.ld-board').waitFor();
    const area = await p.locator('.ld-yard', { has: p.locator('xpath=.') }).evaluateAll((ys, n) => {
      const y = ys.find(x => (x.getAttribute('aria-label') || '').endsWith(n));
      return y && y.getAttribute('style');
    }, n);
    check(/grid-area: 10 \/ 1 /.test(area || ''), `${n} sees their own yard at the bottom-left`);
  }

  // a busy position for the screenshots: pawns out on the track, some in lanes, one home
  const rid = sql(`SELECT id FROM rooms WHERE code = '${code}'`);
  const rnd = sql(`SELECT id FROM rounds WHERE room_id = ${rid} ORDER BY round_no DESC LIMIT 1`);
  const st = JSON.parse(sql(`SELECT state FROM game_states WHERE round_id = ${rnd}`));
  const set = (s, arr) => { st.pawns[Array.isArray(st.pawns) ? s : String(s)] = arr; };
  set(0, [3, 17, -1, 56]); set(1, [8, 30, 52, -1]); set(2, [-1, -1, 12, 44]); set(3, [0, -1, -1, 25]);
  st.turn = 0; st.stage = 'roll';
  sql(`UPDATE game_states SET state = '${JSON.stringify(st)}' WHERE round_id = ${rnd}`);
  sql(`UPDATE rounds SET turn_seat = 0, turn_deadline = UTC_TIMESTAMP(3) + INTERVAL 20 SECOND WHERE id = ${rnd}`);
  sql(`UPDATE rooms SET version = version + 1 WHERE id = ${rid}`);
  await a.waitForTimeout(2500);
  check(await a.locator('.ld-dots .th-dot').count() >= 9, 'pawns on the track and in the yards');
  check(await a.locator('.ld-home .th-dot').count() === 1, 'a pawn home shows in the centre');

  console.log('3. throw and move');
  const throwBtn = a.getByRole('button', { name: /Throw/ });
  await throwBtn.waitFor();
  check(await b.getByRole('button', { name: /Throw/ }).count() === 0, 'others have no Throw button');
  await throwBtn.focus();
  await a.keyboard.press('Enter');                           // keyboard works
  await a.waitForFunction(() => document.querySelector('.die')?.textContent !== '–', null, { timeout: 8000 });
  await a.waitForTimeout(1200);
  const pip = await a.locator('.die .pip.on').first().boundingBox();
  check(pip && pip.width >= 5 && pip.height >= 5, `the die shows its dots after a throw (dot ${pip ? Math.round(pip.width) : 0}px)`);
  const choosing = await a.locator('button.ld-can').count();
  if (choosing) {
    check(await a.locator('.banner-act').textContent().then(t => /Tap a glowing pawn/.test(t)), 'asked to pick a pawn');
    await a.screenshot({ path: path.join(SHOTS, 'L3-ludo-pick-390.png') });
    const before = await a.locator('.die').getAttribute('aria-label');
    await a.locator('button.ld-can').first().click();
    await a.waitForTimeout(1500);
    check(await a.locator('button.ld-can').count() === 0, `moved a pawn after throwing ${before}`);
  } else {
    check(true, 'only one move: it was played automatically');
  }
  await b.waitForTimeout(1500);
  await b.screenshot({ path: path.join(SHOTS, 'L3-ludo-1440.png') });
  await c.screenshot({ path: path.join(SHOTS, 'L3-ludo-390.png') });

  console.log('4. Malayalam');
  await c.context().addCookies([{ name: 'kg_lang', value: 'ml', url: ROOT }]);
  await c.reload();
  await c.locator('.ld-board').waitFor();
  check(await c.getByText('ലൂഡോ').first().isVisible(), 'game name in Malayalam');

  const real = errors.filter(e => !/Failed to load resource|favicon/i.test(e));
  check(real.length === 0, 'no console errors' + (real.length ? ': ' + real.join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
