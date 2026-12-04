// Voice chat when things go wrong: four phones joining at once, quick rejoins, a reload mid-call, the microphone
// stopping (a phone call took it), the server dropping a phone that was away too long, and a phone nothing can reach.
// node tests/e2e/voice_recover_e2e.js   (dev server on :8080; needs Playwright + Chromium)
const { chromium } = require('playwright');
const ROOT = 'http://127.0.0.1:8080/';
let pass = 0, fail = 0;
const check = (c, l) => { c ? pass++ : fail++; console.log(c ? '  ok   ' : '  FAIL ', l); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
    '--disable-features=WebRtcHideLocalIpsWithMdns', '--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  async function player(name, noRoute) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ['microphone'] });
    await ctx.addInitScript((noRoute) => {
      const O = window.RTCPeerConnection; window.__pcs = [];
      window.RTCPeerConnection = function (cfg) {
        // a phone on a network nothing can get through: relay only, and no relay
        const pc = new O(noRoute ? { iceServers: [], iceTransportPolicy: 'relay' } : cfg); window.__pcs.push(pc); return pc;
      };
      window.RTCPeerConnection.prototype = O.prototype;
      const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); window.__mics = 0;
      navigator.mediaDevices.getUserMedia = async (c) => { window.__mics++; const s = await g(c); window.__lastMic = s; return s; };
    }, !!noRoute);
    const page = await ctx.newPage();
    page.on('console', m => { if (m.type() === 'error') errors.push(name + ': ' + m.text()); });
    page.on('pageerror', e => errors.push(name + ': ' + e.message));
    await page.goto(ROOT + 'offline.html');
    const tok = await page.evaluate(async (nickname) => {
      const r = await fetch('api.php?action=hello', { method: 'POST', headers: { 'X-KG': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname }) });
      const j = await r.json(); localStorage.setItem('kg_token', j.token); localStorage.setItem('kg_nick', j.nickname); return j.token;
    }, name);
    page.api = (action, body) => page.evaluate(async ([action, body, tok]) => (await fetch('api.php?action=' + action, { method: 'POST', headers: { 'X-KG': '1', 'X-Player-Token': tok, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json(), [action, body, tok]);
    return page;
  }
  // audio bytes Biju receives from each live connection, over 1.5 s
  const hears = (p) => p.evaluate(async () => {
    const live = window.__pcs.filter(pc => pc.connectionState === 'connected');
    const rd = async () => Promise.all(live.map(async pc => { let n = 0; (await pc.getStats()).forEach(s => { if (s.type === 'inbound-rtp' && s.kind === 'audio') n += s.packetsReceived; }); return n; }));
    const a = await rd(); await new Promise(r => setTimeout(r, 1500)); const b = await rd();
    return b.filter((x, i) => x > a[i]).length;
  });
  const join = (p) => p.getByRole('button', { name: /Join voice/ }).click();

  console.log('0. four phones join at the same moment, rejoin fast, reload');
  const flow = (p) => p.evaluate(async () => {
    const live = window.__pcs.filter(pc => pc.connectionState === 'connected');
    const rd = async () => Promise.all(live.map(async pc => { let n = 0; (await pc.getStats()).forEach(s => { if (s.type === 'inbound-rtp' && s.kind === 'audio') n += s.packetsReceived; }); return n; }));
    const a = await rd(); await new Promise(r => setTimeout(r, 1500)); const b = await rd();
    return { live: live.length, open: window.__pcs.filter(pc => pc.connectionState !== 'closed').length, growing: b.filter((x, i) => x > a[i]).length };
  });
  async function settled(ps, n, ms = 30000) {
    const t0 = Date.now(); let st;
    while (Date.now() - t0 < ms) {
      st = await Promise.all(ps.map(flow));
      if (st.every(s => s.live === n - 1 && s.growing === n - 1 && s.open === n - 1)) return [true, ((Date.now() - t0) / 1000).toFixed(1), st];
      await sleep(1000);
    }
    return [false, ms / 1000, st];
  }
  {
    const q = [];
    for (const n of ['Deepa', 'Eldho', 'Fathima', 'Gopi']) q.push(await player(n));
    const r4 = await q[0].api('room_create', { game: 'kallan_police', max_players: 4, rounds: 3 });
    for (const p of q.slice(1)) await p.api('room_join', { code: r4.code });
    for (const p of q) { await p.goto(ROOT + 'room.php?r=' + r4.code); await p.getByRole('button', { name: /Join voice/ }).waitFor(); }
    await Promise.all(q.map(join));
    let [ok, t] = await settled(q, 4);
    check(ok, `four phones joining at once: every pair connected, audio both ways (${t} s)`);
    await q[2].getByRole('button', { name: /Leave voice/ }).click();
    await join(q[2]);
    [ok, t] = await settled(q, 4);
    check(ok, `leave and rejoin straight away: everyone back, no leftover connections (${t} s)`);
    await q[1].reload();
    await q[1].getByRole('button', { name: /Join voice/ }).waitFor();
    await join(q[1]);
    [ok, t] = await settled(q, 4);
    check(ok, `reload mid-call and join again (${t} s)`);
    await Promise.all([0, 3].map(i => q[i].getByRole('button', { name: /Leave voice/ }).click()));
    await sleep(1500);
    await Promise.all([0, 3].map(i => join(q[i])));
    [ok, t] = await settled(q, 4);
    check(ok, `two leave and come back at once (${t} s)`);
    await q[0].api('room_start', { code: r4.code });
    await sleep(3000);
    [ok] = await settled(q, 4, 10000);
    check(ok, 'the game starts: everyone still hears everyone');
    for (const p of q) await p.context().close();
  }
  const a = await player('Anu'), b = await player('Biju'), c = await player('Chinnu', true);
  const { code } = await a.api('room_create', { game: 'rummy', max_players: 4, rounds: 1 });
  await b.api('room_join', { code }); await c.api('room_join', { code });
  for (const p of [a, b]) { await p.goto(ROOT + 'room.php?r=' + code); await p.getByRole('button', { name: /Join voice/ }).waitFor(); }
  await join(a); await join(b);
  await b.waitForFunction(() => document.querySelectorAll('#voice .vchip').length === 2 && !document.querySelector('#voice .vchip.is-wait'), null, { timeout: 20000 });
  check(await hears(b) === 1, 'Biju hears Anu');

  console.log('1. the microphone stops (a phone call took it)');
  await a.evaluate(() => { const t = window.__lastMic.getAudioTracks()[0]; t.stop(); t.dispatchEvent(new Event('ended')); });
  await a.waitForFunction(() => window.__mics >= 2, null, { timeout: 8000 }).then(() => check(true, 'Anu\'s phone asks for the mic again by itself'), () => check(false, 'Anu\'s phone asks for the mic again by itself'));
  await sleep(1500);
  check(await hears(b) === 1, 'Biju hears Anu again on the same call (no reconnect)');
  check(await a.evaluate(() => window.__pcs.filter(pc => pc.connectionState === 'connected').length) === 1, 'still one connection, not a new call');
  check(await a.getByText('Your microphone is back').isVisible().catch(() => false), 'Anu is told the mic is back');

  console.log('2. muted, then the mic stops: stays muted');
  await a.getByRole('button', { name: 'Mute', exact: true }).click();
  await a.evaluate(() => { const t = window.__lastMic.getAudioTracks()[0]; t.stop(); t.dispatchEvent(new Event('ended')); });
  await a.waitForFunction(() => window.__mics >= 3, null, { timeout: 8000 }).catch(() => {});
  await sleep(500);
  check(await a.evaluate(() => window.__lastMic.getAudioTracks()[0].enabled === false), 'the new mic starts muted');
  check(await a.getByRole('button', { name: 'Unmute' }).isVisible(), 'the Unmute button is still shown');

  console.log('3. the server drops Anu (phone away too long): back in by itself, still muted');
  await a.api('voice_leave', { code });
  await a.getByText('Back in voice chat').waitFor({ timeout: 10000 }).then(() => check(true, 'Anu rejoins by herself'), () => check(false, 'Anu rejoins by herself'));
  await b.waitForFunction(() => document.querySelectorAll('#voice .vchip').length === 2 && !document.querySelector('#voice .vchip.is-wait'), null, { timeout: 20000 })
    .then(() => check(true, 'Biju reconnects to Anu'), () => check(false, 'Biju reconnects to Anu'));
  check(await a.getByRole('button', { name: 'Unmute' }).isVisible(), 'Anu is still muted after coming back');
  check(await b.locator('#voice .vchip.is-muted', { hasText: 'Anu' }).count() === 1, 'Biju sees Anu muted');
  await a.getByRole('button', { name: 'Unmute' }).click();
  await sleep(1000);
  check(await hears(b) === 1, 'Biju hears Anu after she unmutes');

  console.log('4. leaving on purpose does not rejoin');
  await a.getByRole('button', { name: /Leave voice/ }).click();
  await sleep(5000);
  check(await a.getByRole('button', { name: /Join voice/ }).isVisible(), 'Anu stays out after Leave voice');
  await join(a);
  await a.getByRole('button', { name: 'Mute', exact: true }).waitFor();

  console.log('5. a phone nothing can reach');
  await c.goto(ROOT + 'room.php?r=' + code); await c.getByRole('button', { name: /Join voice/ }).waitFor();
  await join(c);
  await b.waitForFunction(() => !!document.querySelector('#voice .vchip.is-fail'), null, { timeout: 90000 })
    .then(() => check(true, 'Biju\'s chip for Chinnu says it can\'t connect (within 90 s)'), () => check(false, 'chip says it can\'t connect'));
  const t = await b.locator('#voice .vchip.is-fail .vchip-fail').getAttribute('title').catch(() => '');
  check(/Can.t reach Chinnu/.test(t || ''), 'its label explains: ' + t);
  check(await b.getByText(/Can.t reach Chinnu.s phone/).first().isVisible().catch(() => false), 'and Biju is told in words (a toast), not only a tooltip');
  check(await hears(b) === 1, 'Anu and Biju still hear each other');

  const real = errors.filter(e => !/Failed to load resource|favicon|stun/i.test(e));
  check(real.length === 0, 'no console errors' + (real.length ? ': ' + real.slice(0, 5).join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
