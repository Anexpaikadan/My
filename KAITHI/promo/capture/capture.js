// Records the real KAITHI app for the promo Reel: a 390×844 phone at 3× (1170×2532), frames streamed from Chrome
// with their own timestamps, then made into constant 30 fps MP4s in promo/reel/assets/rec/.
// Needs the dev server on :8080 and the database (see CLAUDE.md). node promo/capture/capture.js
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const ROOT = process.env.KG_URL || 'http://127.0.0.1:8080/';
const OUT = path.join(__dirname, '..', 'reel', 'assets', 'rec');
const TMP = process.env.TMPDIR_REC || path.join(require('os').tmpdir(), 'kaithi-rec');
const sql = q => execFileSync('mysql', ['-ukg', '-pkgpass', 'kg', '-N', '-e', q], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
const wait = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log(...a);

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--force-device-scale-factor=3'] });
  async function player(name) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: false });
    const page = await ctx.newPage();
    await page.addInitScript(() => { try { sessionStorage.setItem('kg_splash', '1'); sessionStorage.setItem('kg_opened', '1'); } catch {} });
    page.on('pageerror', e => log('  page error', name, e.message));
    await page.goto(ROOT + 'offline.html');
    const tok = await page.evaluate(async (nickname) => {
      const j = await (await fetch('api.php?action=hello', { method: 'POST', headers: { 'X-KG': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname }) })).json();
      localStorage.setItem('kg_token', j.token); localStorage.setItem('kg_nick', j.nickname); localStorage.setItem('kg_min_seen', '1');
      localStorage.setItem('kg_sound', 'off');
      return j.token;
    }, name);
    page.api = (action, body) => page.evaluate(async ([action, body, tok]) =>
      (await fetch('api.php?action=' + action, { method: 'POST', headers: { 'X-KG': '1', 'X-Player-Token': tok, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json(),
      [action, body, tok]);
    page.view = async (code) => (await page.api('poll', { code, since: 0, v: 0 })).view;
    const aid = () => Array.from({ length: 16 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
    page.act = (action, code, body = {}) => page.api(action, { code, action_id: aid(), ...body });
    page.nick = name;
    return page;
  }

  /** Stream frames from one page; stop() writes <name>.mp4 at 30 fps and returns the marks (seconds from start). */
  async function record(page, name) {
    // Chrome runs with --force-device-scale-factor=3, so the stream comes at the full 1170 x 2532
    const cdp = await page.context().newCDPSession(page);
    const frames = [];
    const marks = {};
    const t0 = Date.now() / 1000;
    cdp.on('Page.screencastFrame', async f => {
      frames.push({ t: f.metadata.timestamp, data: f.data });
      try { await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }); } catch {}
    });
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: 1170, maxHeight: 2532 });
    return {
      mark(k) { marks[k] = +(Date.now() / 1000 - t0).toFixed(2); log(`  ${name} @${marks[k]}s ${k}`); },
      async stop(tail = 800) {
        await wait(tail);
        await cdp.send('Page.stopScreencast');
        const dir = path.join(TMP, name);
        fs.rmSync(dir, { recursive: true, force: true });
        fs.mkdirSync(dir, { recursive: true });
        const list = [];
        frames.forEach((f, i) => {
          const p = path.join(dir, `f${String(i).padStart(5, '0')}.jpg`);
          fs.writeFileSync(p, Buffer.from(f.data, 'base64'));
          const next = frames[i + 1] ? frames[i + 1].t : f.t + 1 / 30;
          list.push(`file '${p}'`, `duration ${Math.max(0.001, next - f.t).toFixed(4)}`);
        });
        list.push(`file '${path.join(dir, `f${String(frames.length - 1).padStart(5, '0')}.jpg`)}'`);
        fs.writeFileSync(path.join(dir, 'list.txt'), list.join('\n'));
        const first = frames[0].t - t0;
        const out = path.join(OUT, name + '.mp4');
        execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt'),
          '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '14', '-preset', 'slow', '-movflags', '+faststart', out]);
        const span = frames[frames.length - 1].t - frames[0].t;
        // marks are relative to recording start; the video starts at the first frame
        const shifted = Object.fromEntries(Object.entries(marks).map(([k, v]) => [k, +(v - first).toFixed(2)]));
        log(`  ${name}.mp4: ${frames.length} frames over ${span.toFixed(1)} s (${(frames.length / span).toFixed(1)} fps captured)`, JSON.stringify(shifted));
        return shifted;
      },
    };
  }

  const [anu, biju, chinnu, devu] = [await player('Anu'), await player('Biju'), await player('Chinnu'), await player('Devu')];
  const result = {};

  // ---- 1. Ludo lobby: friends join one by one, the game starts and the board builds in
  log('1. lobby and Ludo start');
  let { code } = await anu.api('room_create', { game: 'ludo', max_players: 4, rounds: 1 });
  await anu.goto(ROOT + 'room.php?r=' + code);
  await anu.locator('#stage .card').first().waitFor();
  await wait(1500);
  // the real Share on WhatsApp button, as a still
  const share = anu.locator('.btn-wa').first();
  if (await share.count()) await share.screenshot({ path: path.join(OUT, 'share-button.png') }); else log('  no .btn-wa found');
  await anu.screenshot({ path: path.join(OUT, 'lobby-empty.png') });
  let rec = await record(anu, 'lobby');
  await wait(700);
  for (const p of [biju, chinnu, devu]) { rec.mark('join-' + p.nick); await p.api('room_join', { code }); await wait(1600); }
  await wait(1200);
  let v = await anu.view(code);
  if (v.room.status === 'waiting') { rec.mark('start-tap'); await anu.locator('#stage .btn-primary').first().click(); }
  await anu.locator('.ld-board').waitFor({ timeout: 10000 });
  rec.mark('board');
  result.lobby = await rec.stop(3500);

  // ---- 2. Ludo: pawns already out on the board, Anu throws and taps a pawn, it hops
  log('2. Ludo roll and hop');
  const rid = sql(`SELECT id FROM rooms WHERE code='${code}'`);
  const roundId = sql(`SELECT id FROM rounds WHERE room_id=${rid} ORDER BY id DESC LIMIT 1`);
  const st = JSON.parse(sql(`SELECT state FROM game_states WHERE round_id=${roundId}`));
  const me = (await anu.view(code)).me.seat;
  const seats = Object.keys(st.pawns);
  const layout = [[6, 19, -1, -1], [3, 24, -1, -1], [12, -1, -1, -1], [9, 30, -1, -1]];
  seats.forEach((s, i) => { st.pawns[s] = layout[(Number(s) - Number(me) + 4) % 4] || st.pawns[s]; });
  st.stage = 'roll'; st.roll = null; st.sixes = 0; st.last = null;
  sql(`UPDATE game_states SET state='${JSON.stringify(st).replace(/'/g, "''")}' WHERE round_id=${roundId}`);
  sql(`UPDATE rounds SET turn_seat=${me}, turn_deadline=NOW(3)+INTERVAL 60 SECOND WHERE id=${roundId}`);
  sql(`UPDATE rooms SET version=version+1 WHERE id=${rid}`);
  await anu.locator('.th-dice.is-mine').waitFor({ timeout: 8000 });
  await wait(1200);
  rec = await record(anu, 'ludo');
  await wait(900);
  rec.mark('throw-tap');
  await anu.locator('.th-dice.is-mine .btn, .th-dice.is-mine button').first().click();
  // with two pawns out, any throw gives a choice: tap the pawn furthest along
  const can = anu.locator('.ld-can').first();
  await can.waitFor({ timeout: 8000 }).catch(() => log('  no choice: the move was made for us'));
  await wait(700);
  if (await can.count()) { rec.mark('pawn-tap'); await can.click({ force: true }); }
  await wait(400);
  rec.mark('hop');
  result.ludo = await rec.stop(2600);

  // ---- 3. Rummy: Start, the deal flies out and the hand fans open
  log('3. Rummy deal');
  ({ code } = await anu.api('room_create', { game: 'rummy', max_players: 3, rounds: 1 }));
  await biju.api('room_join', { code });
  await anu.goto(ROOT + 'room.php?r=' + code);
  await anu.locator('#stage .card').first().waitFor();
  await wait(1500);
  rec = await record(anu, 'rummy');
  await wait(700);
  rec.mark('start-tap');
  await anu.locator('#stage .btn-primary').first().click();
  await anu.locator('.hand .pc').first().waitFor({ timeout: 10000 });
  rec.mark('hand');
  result.rummy = await rec.stop(3800);

  // ---- 4. Kallan-Police: chits fly out, the police taps the Kallan, the stamp and handcuffs
  log('4. Kallan-Police');
  ({ code } = await anu.api('room_create', { game: 'kallan_police', max_players: 4, rounds: 1 }));
  for (const p of [biju, chinnu]) await p.api('room_join', { code });
  const all = [anu, biju, chinnu, devu];
  for (const p of all) if (p !== devu) await p.goto(ROOT + 'room.php?r=' + code);
  await devu.goto(ROOT + 'offline.html');
  await anu.locator('#stage .card').first().waitFor();
  await wait(1200);
  await devu.api('room_join', { code });
  await devu.goto(ROOT + 'room.php?r=' + code);
  // whoever is Police records the shot: their phone has the tap
  let kv = await anu.view(code);
  for (let i = 0; i < 20 && !(kv.round && kv.round.police_seat !== undefined && kv.round.police_seat !== null); i++) { await wait(500); kv = await anu.view(code); }
  let police = null;
  for (const p of all) if ((await p.view(code)).me.seat === kv.round.police_seat) police = p;
  log('  police is', police.nick);
  await police.locator('.table-grid .chit').first().waitFor();
  const rid2 = sql(`SELECT id FROM rooms WHERE code='${code}'`);
  const kround = sql(`SELECT id FROM rounds WHERE room_id=${rid2} ORDER BY id DESC LIMIT 1`);
  const kallan = Number(sql(`SELECT rp.seat FROM kp_chits c JOIN room_players rp ON rp.room_id=${rid2} AND rp.player_id=c.player_id WHERE c.round_id=${kround} AND c.role='kallan'`));
  log('  kallan seat', kallan);
  await wait(2500);
  rec = await record(police, 'kp');
  await wait(1000);
  rec.mark('guess-tap');
  await police.locator(`li[data-seat="${kallan}"] .btn-danger`).click();
  await police.locator('.kp-stamp').first().waitFor({ timeout: 8000 });
  rec.mark('stamp');
  result.kp = await rec.stop(3000);

  // ---- 5. The result: Anu wins Ludo
  log('5. result');
  ({ code } = await anu.api('room_create', { game: 'ludo', max_players: 2, rounds: 1 }));
  await biju.api('room_join', { code });
  await anu.goto(ROOT + 'room.php?r=' + code);
  await anu.locator('.ld-board, #stage .card').first().waitFor();
  await wait(1500);
  const rid3 = sql(`SELECT id FROM rooms WHERE code='${code}'`);
  rec = await record(anu, 'result');
  await wait(600);
  rec.mark('finish');
  sql(`UPDATE rooms SET status='finished', version=version+1 WHERE id=${rid3}`);
  await anu.locator('.final-card').waitFor({ timeout: 10000 });
  result.result = await rec.stop(3500);

  fs.writeFileSync(path.join(OUT, 'marks.json'), JSON.stringify(result, null, 2));
  log(JSON.stringify(result));
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
