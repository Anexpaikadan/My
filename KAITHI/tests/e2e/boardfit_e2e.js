// Board fit: Thaayam, Ludo and Kallan-Police at phone sizes. Every stage button (Throw, "This is the Kallan") must be
// above the chat bar for every seat (KG_ALL=1, default the first two seats). Needs the dev server on :8080 and the DB.
// KG_SIZES=WxH,... (default 320x568,375x667), KG_GAMES=game:players,... , KG_SHOTS=dir. Exits 1 on a hidden button.
const { chromium } = require('playwright'); const ROOT = 'http://127.0.0.1:8080/'; const SH = process.env.KG_SHOTS;
const sizes = (process.env.KG_SIZES || '320x568,375x667').split(',').map(s => s.split('x').map(Number));
const GAMES = Object.fromEntries((process.env.KG_GAMES || 'thaayam:2,ludo:2,kallan_police:4').split(',').map(x => [x.split(':')[0], +x.split(':')[1]]));
(async () => { const b = await chromium.launch(); let bad = 0;
  for (const [w, h] of sizes) for (const [game, n] of Object.entries(GAMES)) {
    // the local rate limit (files in /tmp/kg_rl) would stop a long run from making rooms
    require('fs').rmSync('/tmp/kg_rl', { recursive: true, force: true });
    const ps = [];
    for (const name of ['Anu', 'Biju', 'Chinnu', 'Devu'].slice(0, n)) {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true }); const p = await ctx.newPage(); await p.goto(ROOT + 'offline.html');
      p.tok = await p.evaluate(async n => { const j = await (await fetch('api.php?action=hello', { method: 'POST', headers: { 'X-KG': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname: n }) })).json();
        localStorage.setItem('kg_token', j.token); localStorage.setItem('kg_nick', n); localStorage.setItem('kg_min_seen', '1'); return j.token; }, name);
      p.api = (a, body) => p.evaluate(async ([a, body, t]) => (await fetch('api.php?action=' + a, { method: 'POST', headers: { 'X-KG': '1', 'X-Player-Token': t, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json(), [a, body, p.tok]);
      ps.push(p); }
    const { code } = await ps[0].api('room_create', { game, max_players: n, rounds: 5 });
    for (const p of ps.slice(1)) await p.api('room_join', { code });
    const views = process.env.KG_ALL ? ps : ps.slice(0, 2);
    for (const p of views) { await p.goto(ROOT + 'room.php?r=' + code); await p.locator('#chat-toggle').waitFor(); }
    await views[0].waitForTimeout(4000);
    for (const [i, p] of views.entries()) {
      const r = await p.evaluate(() => { const bar = document.querySelector('#chat-toggle').getBoundingClientRect().top; const st = document.querySelector('#stage');
        const parts = [...st.children].filter(c => c.offsetParent).map(c => c.className.split(' ').slice(0, 2).join('.') + ':' + Math.round(c.getBoundingClientRect().height)).join(' ');
        const btns = [...st.querySelectorAll('.btn, .chit-pick, button.chit')].filter(n => n.offsetParent && n.getBoundingClientRect().bottom > bar).map(n => n.textContent.trim().slice(0, 14));
        const board = st.querySelector('.ld-board, .th-board'); return { parts, under: btns, board: board ? Math.round(board.getBoundingClientRect().width) : null, scroll: st.scrollHeight - st.clientHeight }; });
      if (r.under.length) bad++;
      console.log(`${w}x${h} ${game.padEnd(13)} seat${i}`, JSON.stringify(r));
      if (SH) await p.screenshot({ path: `${SH}/bf-${game}-${w}x${h}-s${i}.png` });
    }
    for (const q of ps) await q.context().close();
  }
  await b.close(); console.log(bad ? bad + ' views with buttons under the bar' : 'all buttons on screen'); process.exit(bad ? 1 : 0); })();
