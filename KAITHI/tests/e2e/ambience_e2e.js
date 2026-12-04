// Kerala ambience: a looping bed (cicadas or rain) with spaced calls (frogs, a crow) plays in the room, sits at half
// level under the game music, follows the music switch, and picks its scene from the clock (overridable for tests).
// node tests/e2e/ambience_e2e.js   (dev server on :8080, MYSQL/DB env for the mysql CLI)
const { chromium } = require('playwright');
const ROOT = process.env.KG_URL || 'http://127.0.0.1:8080/';
let pass = 0, fail = 0;
const check = (c, label) => { c ? pass++ : fail++; console.log(c ? '  ok   ' : '  FAIL ', label); };

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  async function player(name, scene) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.addInitScript((scene) => { window.KG_SFX_LOG = []; if (scene) window.KG_AMB_SCENE = scene; }, scene);
    page.on('pageerror', e => errors.push(name + ': ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(name + ': ' + m.text()); });
    page.on('response', r => { if (r.url().includes('/ambience/') && r.status() >= 400) errors.push(name + ': ' + r.status() + ' ' + r.url()); });
    await page.goto(ROOT + 'offline.html');
    const tok = await page.evaluate(async (nickname) => {
      const j = await (await fetch('api.php?action=hello', { method: 'POST', headers: { 'X-KG': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname }) })).json();
      localStorage.setItem('kg_token', j.token); localStorage.setItem('kg_nick', j.nickname); localStorage.setItem('kg_min_seen', '1');
      return j.token;
    }, name);
    page.api = (action, body) => page.evaluate(async ([action, body, tok]) =>
      (await fetch('api.php?action=' + action, { method: 'POST', headers: { 'X-KG': '1', 'X-Player-Token': tok, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json(),
      [action, body, tok]);
    page.amb = () => page.evaluate(() => window.KG_SOUND.ambNow);
    page.until = (fn, ms = 8000) => page.waitForFunction(fn, null, { timeout: ms }).then(() => true, () => false);
    return page;
  }

  console.log('1. the lobby at night: cicadas, with frogs now and then');
  const a = await player('Anu', 'night');
  const b = await player('Biju');
  let { code } = await a.api('room_create', { game: 'ludo', max_players: 3, rounds: 1 });
  await b.api('room_join', { code });
  await a.goto(ROOT + 'room.php?r=' + code);
  await a.locator('#stage .card').first().waitFor();
  check(await a.until(() => { const n = window.KG_SOUND.ambNow; return n && n.loopEnd && Math.abs(n.gain - n.level) < 0.02; }),
    'the ambience starts in the lobby and fades up to its level');
  let n = await a.amb();
  check(n.scene === 'night', `the night scene (${n.scene})`);
  check(Math.abs(n.loopEnd - n.loopStart - 24) < 0.001 && n.loopStart < 0.1, `the cicada bed loops on its exact 24 s (from ${n.loopStart.toFixed(3)} s)`);
  check(n.level > 0.15 && n.level <= 0.22, `quiet, with no music yet (level ${n.level})`);
  check(await a.evaluate(() => window.KG_SOUND.musicNow) === null, 'no music in the lobby, only the ambience');
  check(await a.until(() => window.KG_SFX_LOG.some(x => x[0] === 'amb-call:amb-frog-1'), 22000), 'a frog croaks within 20 s');

  console.log('2. the game starts: the music comes in and the ambience steps back to half');
  await a.api('room_start', { code, action_id: 'ambstart' + Date.now().toString(36) });
  check(await a.until(() => window.KG_SOUND.musicNow && window.KG_SOUND.musicNow.name === 'dice'), 'the dice-game music starts');
  check(await a.until(() => { const x = window.KG_SOUND.ambNow; return x && Math.abs(x.level - 0.11) < 0.005; }), 'the ambience sits at half level under the music');
  check(await a.until(() => { const x = window.KG_SOUND.ambNow; return Math.abs(x.gain - x.level) < 0.01; }), '...and settles there');
  await a.locator('#min-btn').click();
  check(await a.until(() => window.KG_SOUND.ambNow.level < 0.06), 'minimised to chat: it steps back with the music');
  await a.locator('.game-bubble').click();
  check(await a.until(() => window.KG_SOUND.ambNow.level > 0.1), 'opened again: back up');

  console.log('3. the music step of the sound button covers the ambience too');
  const btn = a.locator('#sound-btn');
  await btn.click();
  check(await a.until(() => window.KG_SOUND.ambNow === null && window.KG_SOUND.musicNow === null), 'music off: the ambience fades out with it');
  await a.reload();
  await a.locator('.ld-board').waitFor();
  await a.waitForTimeout(1500);
  check(await a.amb() === null, 'still off after a reload');
  await btn.click();
  await btn.click();
  check(await a.until(() => window.KG_SOUND.ambNow && window.KG_SOUND.ambNow.scene === 'night'), 'sound and music back on: the ambience returns');

  console.log('4. the monsoon: rain');
  const c = await player('Chinnu', 'rain');
  ({ code } = await c.api('room_create', { game: 'rummy', max_players: 3, rounds: 1 }));
  await c.goto(ROOT + 'room.php?r=' + code);
  await c.locator('#stage .card').first().waitFor();
  check(await c.until(() => { const x = window.KG_SOUND.ambNow; return x && x.loopEnd; }), 'the rain bed starts');
  n = await c.amb();
  check(n.scene === 'rain' && Math.abs(n.loopEnd - n.loopStart - 36) < 0.001, `rain, looping on its exact 36 s (${n.scene})`);

  console.log('5. the clock picks the scene when nothing overrides it');
  const scene = await b.evaluate(() => { const d = new Date(), h = d.getHours(), night = h < 6 || h >= 18, wet = d.getMonth() >= 5 && d.getMonth() <= 8;
    return wet ? (night ? 'rain-night' : 'rain') : (night ? 'night' : 'day'); });
  await b.api('room_join', { code });
  await b.goto(ROOT + 'room.php?r=' + code);
  await b.locator('#stage .card').first().waitFor();
  check(await b.until(() => !!window.KG_SOUND.ambNow) && (await b.amb()).scene === scene, `by the clock: ${scene}`);

  check(errors.length === 0, 'no console errors and no missing files' + (errors.length ? ': ' + errors.join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
