// Game music: the right loop starts with a game and stops with the result, loops on its exact bars, steps back
// when the game is minimised, and has its own switch in the top bar that is remembered.
// node tests/e2e/music_e2e.js   (dev server on :8080, MYSQL/DB env for the mysql CLI)
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const path = require('path');
const ROOT = process.env.KG_URL || 'http://127.0.0.1:8080/';
const SHOTS = path.join(__dirname, '..', '..', 'replica', 'clone-screens');
const sql = q => execFileSync(process.env.MYSQL || 'mysql', ['-uroot', process.env.DB || 'kg', '-N', '-e', q]).toString().trim();
let pass = 0, fail = 0;
const check = (c, label) => { c ? pass++ : fail++; console.log(c ? '  ok   ' : '  FAIL ', label); };

(async () => {
  // audio may start without a tap here, so the real Web Audio graph runs headless
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  async function player(name, opts = {}) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, ...opts });
    const page = await ctx.newPage();
    await page.addInitScript(() => { window.KG_SFX_LOG = []; });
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
    const aid = () => Array.from({ length: 16 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
    page.act = (action, code, body = {}) => page.api(action, { code, action_id: aid(), ...body });
    page.now = () => page.evaluate(() => window.KG_SOUND.musicNow);
    page.until = (fn, ms = 8000) => page.waitForFunction(fn, null, { timeout: ms }).then(() => true, () => false);
    return page;
  }

  console.log('1. Ludo: the dice-game loop plays during the game');
  const a = await player('Anu');
  const b = await player('Biju');
  let { code } = await a.api('room_create', { game: 'ludo', max_players: 3, rounds: 1 });
  await b.api('room_join', { code });
  await a.goto(ROOT + 'room.php?r=' + code);
  await a.locator('#stage .card').first().waitFor();
  await a.waitForTimeout(1000);
  check(await a.now() === null, 'no music in the lobby');
  await a.act('room_start', code);
  check(await a.until(() => window.KG_SOUND.musicNow && window.KG_SOUND.musicNow.name === 'dice'), 'the game starts: the bright dice-game loop starts');
  let m = await a.now();
  check(m && Math.abs(m.loopEnd - m.loopStart - 64) < 0.001 && m.loopStart < 0.1, `it loops on its exact 64 s of bars (from ${m && m.loopStart.toFixed(3)} s)`);
  const g0 = (await a.now()).gain;
  check(g0 < 0.1, `it starts quiet (volume ${g0}) under the start tune...`);
  check(await a.until(() => { const n = window.KG_SOUND.musicNow; return n.level > 0.2 && Math.abs(n.gain - n.level) < 0.02; }),
    '...then fades up to its level once the tune has ended');
  m = await a.now();
  check(m.level <= 0.3, `well under the effects (level ${m.level} of 1)`);

  console.log('2. minimised to chat: the music steps back');
  await a.locator('#min-btn').click();
  check(await a.until(() => window.KG_SOUND.musicNow.gain < 0.15), 'minimised: the music halves while you chat');
  await a.locator('.game-bubble').click();
  check(await a.until(() => window.KG_SOUND.musicNow.gain > 0.2), 'opened again: back to its level');

  console.log('3. the sound button steps down like a ringer: sound and music -> effects only -> silent');
  const btn = a.locator('#sound-btn');
  const step = () => btn.getAttribute('data-step');
  check(await step() === 'on', 'the sound button starts at sound and music');
  const fits = await a.evaluate(() => { const h = document.querySelector('.topbar'); const t = document.querySelector('#game-name');
    return h.scrollWidth <= h.clientWidth + 1 && t.scrollWidth <= t.clientWidth + 1; });
  check(fits, 'the top bar fits on a 390 px phone, with the game name in full');
  await btn.click();
  check(await a.until(() => window.KG_SOUND.musicNow === null) && await step() === 'fx', 'tap 1: the music fades out, the effects stay');
  check((await a.locator('.toast').last().textContent()) === 'Music and background off · sound effects on', 'a short message says what the tap did');
  await a.screenshot({ path: path.join(SHOTS, 'M1-music-off-390.png'), clip: { x: 0, y: 0, width: 390, height: 120 } });
  await a.reload();
  await a.locator('.ld-board').waitFor();
  await a.waitForTimeout(1500);
  check(await a.now() === null && await step() === 'fx', 'music off is remembered after a reload');
  await btn.click();
  check(await step() === 'off' && await a.evaluate(() => !window.KG_SOUND.on), 'tap 2: everything silent');
  await btn.click();
  check(await step() === 'on' && await a.until(() => window.KG_SOUND.musicNow && window.KG_SOUND.musicNow.name === 'dice'),
    'tap 3: sound and music both come back');

  console.log('4. the result: the music stops for the win or lose tune');
  const rid = sql(`SELECT id FROM rooms WHERE code = '${code}'`);
  sql(`UPDATE rooms SET status = 'finished', version = version + 1 WHERE id = ${rid}`);
  await a.locator('.final-card').waitFor({ timeout: 8000 });
  check(await a.until(() => window.KG_SOUND.musicNow === null), 'the result card: the music fades out');

  console.log('5. card games get the mellow loop');
  ({ code } = await a.api('room_create', { game: 'rummy', max_players: 3, rounds: 1 }));
  await b.api('room_join', { code });
  await a.goto(ROOT + 'room.php?r=' + code);
  await a.locator('#stage .card').first().waitFor();
  await a.act('room_start', code);
  check(await a.until(() => window.KG_SOUND.musicNow && window.KG_SOUND.musicNow.name === 'cards'), 'Rummy: the mellow card-game loop');
  m = await a.now();
  check(Math.abs(m.loopEnd - m.loopStart - 76.8) < 0.001, 'it loops on its exact 76.8 s of bars');
  check(m.state === 'running', 'the audio is really running (not just scheduled)');

  console.log('6. your own move sounds once, on the tap (no echo when the server confirms it)');
  const sfxOf = (p) => p.evaluate(() => window.KG_SFX_LOG.filter(x => !/^(music|amb)/.test(x[0])).map(x => x[0]));
  const clear = (p) => p.evaluate(() => { window.KG_SFX_LOG.length = 0; });
  await b.goto(ROOT + 'room.php?r=' + code);
  await a.locator('.hand .pc').first().waitFor();
  await b.locator('.hand .pc').first().waitFor();
  await a.waitForTimeout(1500);
  const rv = (await a.api('poll', { code, since: 0, v: 0 })).view;
  const mover = rv.round.turn_seat === rv.me.seat ? a : b;
  const watcher = mover === a ? b : a;
  for (const p of [mover, watcher]) await clear(p);
  await mover.locator('.rm-deck.is-live').click();
  await mover.waitForTimeout(1500);
  let mine = await sfxOf(mover);
  check(mine.filter(x => x === 'draw').length === 1 && !mine.includes('play') && !mine.includes('tap'),
    `drawing: one "draw" on the tap, no echo and no extra click (${mine.join(' ')})`);
  let theirs = await sfxOf(watcher);
  check(theirs.includes('draw') && !theirs.includes('play'), `the other phone hears a draw, not a card going down (${theirs.join(' ')})`);
  for (const p of [mover, watcher]) await clear(p);
  await mover.locator('.hand .pc').first().click();
  await mover.locator('.tools-turn .btn-primary').click();
  await mover.waitForTimeout(1500);
  await watcher.until(() => window.KG_SFX_LOG.some(x => x[0] === 'turn'), 5000);   // the chime lands 350 ms after the poll brings the throw
  mine = await sfxOf(mover);
  check(mine.filter(x => x === 'play').length === 1 && mine.filter(x => x === 'tap').length === 0,
    `throwing: one "play", and the card pick has no extra click (${mine.join(' ')})`);
  theirs = await sfxOf(watcher);
  check(theirs.filter(x => x === 'play').length === 1 && theirs.indexOf('turn') > theirs.indexOf('play'), `the other phone hears the throw once, then its turn chime (${theirs.join(' ')})`);

  check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
