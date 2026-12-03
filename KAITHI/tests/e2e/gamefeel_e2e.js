// Game feel: splash screen, menu build-in, page transition with the game icon, callout banners, result card.
// node tests/e2e/gamefeel_e2e.js   (dev server on :8080, MYSQL/DB env for the mysql CLI)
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
  async function player(name, opts = {}) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, ...opts });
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

  console.log('1. splash screen');
  const a = await player('Anu');
  await a.goto(ROOT + 'index.php');
  const splash = a.getByRole('button', { name: 'Tap to play' });
  check(await splash.isVisible(), 'the splash shows on the first visit');
  check(await a.locator('.sp-icon').count() === 5, 'it shows all five game icons');
  const ready = await a.locator('.splash.is-ready').waitFor({ timeout: 6000 }).then(() => true, () => false);
  check(ready, '"Tap to play" appears once the sounds have loaded (or after 3.5 s at most)');
  await splash.click();
  await splash.waitFor({ state: 'hidden' });
  check(await a.evaluate(() => document.body.classList.contains('home-in')), 'the tap hands over to the menu, which builds itself in');
  await a.reload();
  check(!(await a.evaluate(() => document.documentElement.classList.contains('show-splash'))), 'the splash shows once per visit, not on every reload');
  const landed = await a.waitForFunction(() => [...document.querySelectorAll('.game-tile')].every(t => getComputedStyle(t).opacity === '1'),
    null, { timeout: 4000 }).then(() => true, () => false);
  check(landed, 'every game tile ends fully visible');

  console.log('2. into the room: page transition and the game icon');
  await a.locator('.game-tile[data-game=ludo]').click();
  await a.locator('#game-sheet').waitFor();
  await a.locator('#game-sheet button[type=submit]').click();
  await a.waitForURL(/room\.php/);
  const code = new URL(a.url()).searchParams.get('r');
  const badge = await a.evaluate(() => { const h = document.querySelector('.topbar-home'); return [h.dataset.game, getComputedStyle(h).viewTransitionName]; });
  check(badge[0] === 'ludo', 'the room\'s top bar shows the game from the first frame (rendered by the server)');
  check(badge[1] === 'game-icon', 'the top-bar badge shares the pop-up icon\'s transition name, so the icon flies across');

  console.log('3. callout banners');
  const b = await player('Biju');
  await a.locator('#stage .card').first().waitFor();
  const seen = a.evaluate(() => new Promise(res => {
    const got = [];
    new MutationObserver(() => {
      document.querySelectorAll('.callout strong').forEach(n => { if (!got.includes(n.textContent)) got.push(n.textContent); });
      if (got.length >= 2) res(got);
    }).observe(document.body, { childList: true, subtree: true });
    setTimeout(() => res(got), 9000);
  }));
  await b.api('room_join', { code });
  await a.api('room_start', { code });
  const words = await seen;
  check(words.includes('Game on!'), 'the game start sweeps "Game on!" across');
  const turnSeat = Number(sql(`SELECT turn_seat FROM rounds WHERE room_id = (SELECT id FROM rooms WHERE code = '${code}') ORDER BY round_no DESC LIMIT 1`));
  const mySeat = Number(sql(`SELECT seat FROM room_players WHERE room_id = (SELECT id FROM rooms WHERE code = '${code}') ORDER BY seat LIMIT 1`));
  if (turnSeat === mySeat) check(words.includes('Your turn!'), 'then "Your turn!" (queued, never on top of the first)');
  else console.log('  (skip) the first turn went to the other player');
  const blocks = await a.evaluate(() => { const n = document.createElement('div'); n.className = 'callout'; document.body.append(n);
    const pe = getComputedStyle(n).pointerEvents; n.remove(); return pe; });
  check(blocks === 'none', 'callouts never block a tap (pointer-events: none)');

  console.log('4. result card');
  const rid = sql(`SELECT id FROM rooms WHERE code = '${code}'`);
  sql(`UPDATE room_players SET score = CASE WHEN seat = ${mySeat} THEN 3 ELSE 1 END WHERE room_id = ${rid}`);
  sql(`UPDATE rooms SET status = 'finished', version = version + 1 WHERE id = ${rid}`);
  await a.locator('.final-card').waitFor({ timeout: 8000 });
  check(await a.locator('.final-card.is-fresh .result-hero.is-win').count() === 1, 'the winner sees the trophy hero, with the big moment playing');
  check((await a.locator('.rh-title').textContent()) === 'You win!', 'it says "You win!"');
  await a.waitForTimeout(1600);
  check((await a.locator('.rank-score').first().textContent()) === '3', 'scores count up and land on the real number');
  await a.screenshot({ path: path.join(SHOTS, 'F1-result-win-390.png') });
  await b.goto(ROOT + 'room.php?r=' + code);
  await b.locator('.final-card').waitFor({ timeout: 8000 });
  check(await b.locator('.result-hero.is-lose').count() === 1 && (await b.locator('.rh-title').textContent()) === 'Good game!',
    'the other player sees a silver medal and "Good game!"');
  sql(`UPDATE rooms SET version = version + 1 WHERE id = ${rid}`);       // a redraw of the same result
  await a.waitForTimeout(2500);
  check(await a.locator('.final-card').count() === 1 && await a.locator('.final-card.is-fresh').count() === 0,
    'a redraw of the same result does not replay the big moment');

  console.log('5. reduced motion');
  const still = await player('Calm', { reducedMotion: 'reduce' });
  await still.goto(ROOT + 'index.php');
  await still.getByRole('button', { name: 'Tap to play' }).click();
  check(await still.evaluate(() => [...document.querySelectorAll('.game-tile')].every(t => getComputedStyle(t).opacity === '1')),
    'with reduced motion the menu is there at once');

  check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
