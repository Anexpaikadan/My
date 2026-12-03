// Voice chat end to end: three browsers with fake microphones join one room, talk, mute, leave.
// node tests/e2e/voice_e2e.js   (dev server on :8080; needs Playwright + Chromium)
// Screenshots go to replica/clone-screens/.
const { chromium } = require('playwright');
const path = require('path');
const ROOT = process.env.KG_URL || 'http://127.0.0.1:8080/';
const SHOTS = path.join(__dirname, '..', '..', 'replica', 'clone-screens');
let pass = 0, fail = 0;
const check = (c, label) => { c ? pass++ : fail++; console.log(c ? '  ok   ' : '  FAIL ', label); };

(async () => {
  const browser = await chromium.launch({
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
           '--disable-features=WebRtcHideLocalIpsWithMdns', '--autoplay-policy=no-user-gesture-required'],
  });
  const errors = [];
  async function player(name, viewport) {
    const ctx = await browser.newContext({ viewport, permissions: ['microphone'] });
    const page = await ctx.newPage();
    page.on('console', m => { if (m.type() === 'error') errors.push(name + ': ' + m.text()); });
    page.on('pageerror', e => errors.push(name + ': ' + e.message));
    await page.goto(ROOT + 'offline.html');
    const tok = await page.evaluate(async (nickname) => {
      const r = await fetch('api.php?action=hello', { method: 'POST', headers: { 'X-KG': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname }) });
      const j = await r.json();
      localStorage.setItem('kg_token', j.token);
      localStorage.setItem('kg_nick', j.nickname);
      return j.token;
    }, name);
    page.api = (action, body) => page.evaluate(async ([action, body, tok]) => {
      const r = await fetch('api.php?action=' + action, { method: 'POST', headers: { 'X-KG': '1', 'X-Player-Token': tok, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      return r.json();
    }, [action, body, tok]);
    return page;
  }

  const a = await player('Anu', { width: 390, height: 844 });
  const b = await player('Biju', { width: 1440, height: 900 });
  const c = await player('Chinnu', { width: 390, height: 844 });
  const { code } = await a.api('room_create', { game: 'rummy', max_players: 4, rounds: 1 });
  await b.api('room_join', { code });
  await c.api('room_join', { code });
  for (const p of [a, b, c]) await p.goto(ROOT + 'room.php?r=' + code);

  console.log('1. the voice bar');
  const join = a.getByRole('button', { name: /Join voice/ });
  await join.waitFor();
  check(await join.isVisible(), 'Join voice button in the room');
  check(await a.locator('#voice').getByText('Talk with your friends').isVisible(), 'hint when nobody is talking');
  await a.screenshot({ path: path.join(SHOTS, 'V1-voice-bar-390.png') });

  console.log('2. three players join');
  await join.click();
  await a.getByRole('button', { name: 'Mute', exact: true }).waitFor();
  check(true, 'Anu joined (Mute button shows)');
  await b.locator('#voice').getByText('1 talking:').waitFor({ timeout: 8000 });
  check(true, 'Biju sees 1 talking before joining');
  await b.getByRole('button', { name: /Join voice/ }).click();
  await c.getByRole('button', { name: /Join voice/ }).click();

  // everyone connected: no chip still waiting
  const allConnected = async (p) => {
    await p.waitForFunction(() => {
      const chips = document.querySelectorAll('#voice .vchip');
      return chips.length === 3 && !document.querySelector('#voice .vchip.is-wait');
    }, null, { timeout: 25000 });
  };
  const t0 = Date.now();
  try { await Promise.all([allConnected(a), allConnected(b), allConnected(c)]); check(true, `all three phones connected to each other (${((Date.now() - t0) / 1000).toFixed(1)} s)`); }
  catch { check(false, 'all three phones connected to each other'); }

  // fake mic plays a beep: the others see the speaking ring, which means audio is arriving
  const speaking = (p, name) => p.waitForFunction((n) => [...document.querySelectorAll('#voice .vchip.is-speaking')].some(x => x.textContent.includes(n)), name, { timeout: 10000 })
    .then(() => true, () => false);
  check(await speaking(b, 'Anu'), 'Biju hears Anu (speaking ring lights up from received audio)');
  check(await speaking(a, 'Chinnu'), 'Anu hears Chinnu');
  check(await speaking(c, 'Biju'), 'Chinnu hears Biju');
  await b.screenshot({ path: path.join(SHOTS, 'V2-in-call-1440.png') });
  await a.screenshot({ path: path.join(SHOTS, 'V2-in-call-390.png') });

  console.log('3. mute');
  await a.getByRole('button', { name: 'Mute', exact: true }).click();
  check(await a.getByRole('button', { name: 'Unmute' }).getAttribute('aria-pressed') === 'true', 'Unmute button pressed state');
  await b.waitForFunction(() => [...document.querySelectorAll('#voice .vchip.is-muted')].some(x => x.textContent.includes('Anu')), null, { timeout: 8000 })
    .then(() => check(true, 'others see Anu muted'), () => check(false, 'others see Anu muted'));
  await b.waitForTimeout(800);
  check(!(await b.locator('#voice .vchip.is-speaking', { hasText: 'Anu' }).count()), 'no speaking ring while muted');
  await a.getByRole('button', { name: 'Unmute' }).click();

  console.log('4. mute someone just for me');
  await c.getByRole('button', { name: 'Mute Biju for you' }).click();
  check(await c.getByRole('button', { name: 'Unmute Biju for you' }).isVisible(), 'Chinnu muted Biju on their phone only');
  check(!(await a.locator('#voice .vchip.is-muted', { hasText: 'Biju' }).count()), 'Biju is not muted for the others');

  console.log('5. voice keeps going when the game starts');
  await a.api('room_start', { code });
  await a.locator('.stage').getByText(/Draw|deck|Your turn|turn/i).first().waitFor({ timeout: 10000 }).catch(() => {});
  check(await a.getByRole('button', { name: 'Unmute' }).count() === 0 && await a.getByRole('button', { name: 'Mute', exact: true }).isVisible(), 'call controls still there in the game');
  check(await speaking(b, 'Anu'), 'still hearing each other during the game');
  await a.screenshot({ path: path.join(SHOTS, 'V3-in-game-390.png') });
  await b.screenshot({ path: path.join(SHOTS, 'V3-in-game-1440.png') });

  console.log('6. leaving');
  await c.getByRole('button', { name: /Leave voice/ }).click();
  await c.getByRole('button', { name: /Join voice/ }).waitFor();
  await a.waitForFunction(() => document.querySelectorAll('#voice .vchip').length === 2, null, { timeout: 8000 })
    .then(() => check(true, 'the others see Chinnu leave'), () => check(false, 'the others see Chinnu leave'));
  await c.getByRole('button', { name: /Join voice/ }).click();
  try { await allConnected(a); await allConnected(c); check(true, 'Chinnu rejoins and reconnects'); } catch { check(false, 'Chinnu rejoins and reconnects'); }
  check(await speaking(c, 'Anu'), 'after rejoining, Chinnu hears Anu again');
  await b.close();
  await a.waitForFunction(() => document.querySelectorAll('#voice .vchip').length === 2, null, { timeout: 8000 })
    .then(() => check(true, 'closing the page hangs up for the others'), () => check(false, 'closing the page hangs up for the others'));

  console.log('7. keyboard');
  await a.keyboard.press('Tab');
  const reach = await a.evaluate(() => [...document.querySelectorAll('#voice button')].every(b => b.tabIndex >= 0));
  check(reach, 'every voice button is keyboard reachable');

  const real = errors.filter(e => !/Failed to load resource|favicon|stun/i.test(e));
  check(real.length === 0, 'no console errors' + (real.length ? ': ' + real.join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
