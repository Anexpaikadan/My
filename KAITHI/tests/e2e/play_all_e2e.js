// Every game played to the end with every player's screen open (320, 360, 390 and 1280 wide): no script errors, every
// screen shows the result, the host's Rematch starts a new game.
// node tests/e2e/play_all_e2e.js [games] [screenshot folder]   (dev server on :8080, the DB, mysql on the PATH)
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const ROOT = 'http://127.0.0.1:8080/';
let pass = 0, fail = 0;
const check = (c, l) => { c ? pass++ : fail++; console.log(c ? '  ok   ' : '  FAIL ', l); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sql = q => execSync(`${process.env.MYSQL || 'mysql'} -uroot ${process.env.DB || 'kerala_games_dev'} -N -e "${q.replace(/"/g, '\\"')}"`).toString().trim();
const expire = code => sql(`UPDATE rounds r JOIN rooms ro ON ro.id=r.room_id SET r.turn_deadline=UTC_TIMESTAMP(3) - INTERVAL 1 SECOND WHERE ro.code='${code}' AND r.turn_deadline IS NOT NULL`);
const rnd = a => a[Math.floor(Math.random() * a.length)];
(async () => {
  const browser = await chromium.launch();
  const games = (process.argv[2] || 'kallan_police,rummy,kazhutha,thaayam,ludo').split(',');
  for (const game of games) {
    require('fs').rmSync(require('path').join(require('os').tmpdir(), 'kg_rl'), { recursive: true, force: true });
    const n = { kallan_police: 4, rummy: 3, kazhutha: 4, thaayam: 3, ludo: 4 }[game];
    const sizes = [[390, 844], [360, 640], [1280, 800], [320, 568]];
    const errors = [];
    const ps = [];
    for (let i = 0; i < n; i++) {
      const ctx = await browser.newContext({ viewport: { width: sizes[i][0], height: sizes[i][1] } });
      const page = await ctx.newPage();
      const nm = ['Anu', 'Biju', 'Chinnu', 'Devu'][i];
      page.on('pageerror', e => errors.push(`${nm}: ${e.message}`));
      page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`${nm}: ${m.text()}`); });
      await page.goto(ROOT + 'offline.html');
      const tok = await page.evaluate(async (nickname) => {
        const r = await fetch('api.php?action=hello', { method: 'POST', headers: { 'X-KG': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname }) });
        const j = await r.json(); localStorage.setItem('kg_token', j.token); localStorage.setItem('kg_nick', j.nickname); return j.token;
      }, nm);
      page.api = (action, body, q = '') => page.evaluate(async ([action, body, tok, q]) => (await fetch('api.php?action=' + action + q, { method: body ? 'POST' : 'GET', headers: { 'X-KG': '1', 'X-Player-Token': tok, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })).json(), [action, body, tok, q]);
      ps.push(page);
    }
    const { code } = await ps[0].api('room_create', { game, max_players: n, rounds: 2 });
    for (const p of ps.slice(1)) await p.api('room_join', { code });
    for (const p of ps) await p.goto(ROOT + 'room.php?r=' + code);
    let v = (await ps[0].api('poll', null, `&code=${code}&since=0&v=0`)).view;
    if (v.room.status === 'waiting') await ps[0].api('room_start', { code });
    const seatOf = new Map();
    for (const p of ps) seatOf.set((await p.api('poll', null, `&code=${code}&since=0&v=0`)).view.me.seat, p);
    const aid = () => Math.random().toString(16).slice(2, 18).padEnd(16, '0');
    let steps = 0, rounds = new Set(), shots = 0;
    const t0 = Date.now();
    while (steps++ < 3000 && Date.now() - t0 < 300000) {
      v = (await ps[0].api('poll', null, `&code=${code}&since=0&v=0`)).view;
      if (v.room.status === 'finished') break;
      const r = v.round;
      if (!r || !['turns', 'guess'].includes(r.phase)) { await sleep(300); expire(code); continue; }
      if (!rounds.has(r.no)) { rounds.add(r.no); await sleep(900); }
      const turn = game === 'kallan_police' ? r.police_seat : r.turn_seat;
      const p = seatOf.get(turn);
      const my = (await p.api('poll', null, `&code=${code}&since=0&v=0`)).view.round;
      const act = (a, b) => p.api(a, { code, action_id: aid(), ...b });
      if (game === 'kallan_police') await act('kp_guess', { target_seat: rnd(my.chits.filter(c => c.role === null && c.seat !== turn)).seat });
      else if (game === 'kazhutha') await act('kz_play', { card: rnd(my.legal) });
      else if (game === 'thaayam' || game === 'ludo') {
        const pre = game === 'thaayam' ? 'th' : 'ld';
        if (my.stage === 'roll') await act(pre + '_roll', {}); else await act(pre + '_move', { pawn: rnd(my.movable).i });
      } else if (game === 'rummy') {
        if (!my.drawn) await act('rummy_draw', { from: 'stock' });
        else if (Math.random() < 0.04) {
          const card = my.my_hand[0], rest = my.my_hand.slice(1);
          await act('rummy_declare', { groups: [rest.slice(0, 4), rest.slice(4, 8), rest.slice(8, 13)], card });
        } else await act('rummy_discard', { card: rnd(my.my_hand) });
      }
      if (steps % 25 === 0) await sleep(400);           // let the screens catch up and animate now and then
      if (process.argv[3] && steps % 60 === 0 && shots < 2) { shots++; await ps[shots].screenshot({ path: `${process.argv[3]}/${game}-mid-${shots}.png` }); }
    }
    await sleep(2500);
    v = (await ps[0].api('poll', null, `&code=${code}&since=0&v=0`)).view;
    check(v.room.status === 'finished', `${game}: played to the end (${steps} moves, ${rounds.size} rounds)`);
    // every screen shows the result, nothing hidden off screen
    for (const [i, p] of ps.entries()) {
      const shown = await p.evaluate(() => {
        const t = document.body.innerText;
        return /wins|won|Winner|Final|Rematch|Play again|game over/i.test(t);
      });
      check(shown, `${game}: seat ${i} screen shows the final result`);
    }
    if (process.argv[3]) {
      await ps[0].screenshot({ path: `${process.argv[3]}/${game}-end-390.png` });
      await ps[3 % n].screenshot({ path: `${process.argv[3]}/${game}-end-${['390', '360', '1280', '320'][3 % n]}.png` });
    }
    // rematch from the host's screen
    const again = ps[0].getByRole('button', { name: /Rematch|Play again/i }).first();
    if (await again.count()) {
      await again.click();
      await sleep(2500);
      v = (await ps[0].api('poll', null, `&code=${code}&since=0&v=0`)).view;
      check(['playing', 'waiting'].includes(v.room.status), `${game}: rematch starts a new game (${v.room.status})`);
    } else check(false, `${game}: no Rematch button on the host's screen`);
    await sleep(1500);
    check(errors.length === 0, `${game}: no script errors on any screen` + (errors.length ? ': ' + [...new Set(errors)].slice(0, 4).join(' | ') : ''));
    for (const p of ps) await p.context().close();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
