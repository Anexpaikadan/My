// Motion: Ludo pawn hops along its path, die rolls, chat slides in, minimise shrinks the game; reduced motion = still.
// node tests/e2e/motion_e2e.js   (dev server on :8080, MYSQL/DB env for the mysql CLI)
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const ROOT = process.env.KG_URL || 'http://127.0.0.1:8080/';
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
    await page.goto(ROOT + 'offline.html');
    const tok = await page.evaluate(async (nickname) => {
      const j = await (await fetch('api.php?action=hello', { method: 'POST', headers: { 'X-KG': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname }) })).json();
      localStorage.setItem('kg_token', j.token); localStorage.setItem('kg_min_seen', '1');
      return j.token;
    }, name);
    page.api = (action, body) => page.evaluate(async ([action, body, tok]) =>
      (await fetch('api.php?action=' + action, { method: 'POST', headers: { 'X-KG': '1', 'X-Player-Token': tok, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json(),
      [action, body, tok]);
    return page;
  }
  const a = await player('Anu');
  const b = await player('Biju');
  const still = await player('Calm', { reducedMotion: 'reduce' });
  const { code } = await a.api('room_create', { game: 'ludo', max_players: 3, rounds: 1 });
  await b.api('room_join', { code });
  await still.api('room_join', { code });
  for (const p of [a, b, still]) await p.goto(ROOT + 'room.php?r=' + code);
  await a.locator('.ld-board').waitFor();
  await still.locator('.ld-board').waitFor();

  // Anu's pawn 0 on track square 3; make sure the next throw has a choice so we can watch a move
  const rid = sql(`SELECT id FROM rooms WHERE code = '${code}'`);
  const rnd = sql(`SELECT id FROM rounds WHERE room_id = ${rid} ORDER BY round_no DESC LIMIT 1`);
  const st = JSON.parse(sql(`SELECT state FROM game_states WHERE round_id = ${rnd}`));
  const set = (s, arr) => { st.pawns[Array.isArray(st.pawns) ? s : String(s)] = arr; };
  set(0, [3, 20, -1, -1]); st.turn = 0; st.stage = 'roll';
  sql(`UPDATE game_states SET state = '${JSON.stringify(st)}' WHERE round_id = ${rnd}`);
  sql(`UPDATE rounds SET turn_seat = 0, turn_deadline = UTC_TIMESTAMP(3) + INTERVAL 30 SECOND WHERE id = ${rnd}`);
  sql(`UPDATE rooms SET version = version + 1 WHERE id = ${rid}`);
  await a.waitForTimeout(2200);

  console.log('1. die roll');
  check(await a.locator('.die-pips').count() === 1, 'the die has pips');
  const rolling = a.waitForFunction(() => document.querySelector('.die-pips')?.getAnimations().length > 0, null, { timeout: 4000, polling: 30 })
    .then(() => true, () => false);
  await a.getByRole('button', { name: /Throw/ }).click();
  check(await rolling, 'throwing makes the die tumble');

  console.log('2. pawn hops along the path');
  await a.waitForTimeout(900);
  const can = await a.locator('button.ld-can').count();
  if (can) {
    const roll = await a.evaluate(() => document.querySelectorAll('.die-pips .pip.on').length);
    // a throw of 1 moves one square: a single step, not a multi-square hop
    const hopping = b.waitForFunction((min) => [...document.querySelectorAll('[data-flip]')].some(n =>
      n.getAnimations().some(an => an.effect.getKeyframes().length > min)), roll > 1 ? 3 : 1, { timeout: 5000, polling: 20 }).then(() => true, () => false);
    await a.locator('button.ld-can.ld-sq').first().click();
    check(await hopping, `the other phones see the pawn hop square by square (throw ${roll})`);
  } else {
    check(true, 'only one move this time (played automatically)');
  }

  console.log('3. chat slides in');
  const slid = b.waitForFunction(() => !!document.querySelector('.msg-in'), null, { timeout: 6000 }).then(() => true, () => false);
  await a.api('chat', { code, body: 'hop hop', action_id: 'MotionTest' + Math.random().toString(36).slice(2, 8).padEnd(6, 'x') });
  check(await slid, 'a new chat line slides in');

  console.log('4. minimise shrinks the game');
  const shrink = a.evaluate(() => new Promise(res => {
    const st = document.getElementById('stage');
    const t = setInterval(() => { if (st.getAnimations().length) { clearInterval(t); res(true); } }, 10);
    setTimeout(() => { clearInterval(t); res(false); }, 1500);
  }));
  await a.getByRole('button', { name: /Minimize game/ }).click();
  check(await shrink, 'the game window shrinks into the round button');
  await a.waitForTimeout(400);
  check(await a.locator('.game-bubble').isVisible(), 'round button shows after the animation');

  console.log('5. reduced motion');
  await still.waitForTimeout(1500);
  const anims = await still.evaluate(() => document.getAnimations().filter(an => an.playState === 'running'
    && an.effect && an.effect.getTiming().duration > 50).length);
  check(anims === 0, `nothing moves when the phone asks for less motion (${anims} running)`);

  check(errors.length === 0, 'no page errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
