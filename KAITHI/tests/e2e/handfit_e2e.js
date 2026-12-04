// Hand fit: on each phone size, every Rummy and Kazhutha hand card and hand button is above the chat bar, with no
// sideways overflow. Rummy is checked for both seats, the turn seat after drawing (Throw and Declare showing).
// Needs the dev server on :8080 and the DB. Sizes: KG_SIZES=WxH,... (default 320x568,360x640,375x667,390x844). KG_SHOTS=dir saves
// screenshots. Exits 1 when any view needs scrolling to reach a card or button.
const { chromium } = require('playwright'); const ROOT = 'http://127.0.0.1:8080/'; const S = process.env.KG_SHOTS;
const sizes = (process.env.KG_SIZES || '320x568,360x640,375x667,390x844').split(',').map(s => s.split('x').map(Number));
(async () => {
  const b = await chromium.launch(); let bad = 0;
  for (const [w, h] of sizes) for (const game of ['rummy', 'kazhutha']) {
    require('fs').rmSync('/tmp/kg_rl', { recursive: true, force: true });   // the local rate limit would stop a long run
    const ps = [];
    for (const name of ['Anu', 'Biju', 'Chinnu']) {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
      const p = await ctx.newPage(); await p.goto(ROOT + 'offline.html');
      p.tok = await p.evaluate(async n => { const j = await (await fetch('api.php?action=hello', { method: 'POST', headers: { 'X-KG': '1', 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname: n }) })).json();
        localStorage.setItem('kg_token', j.token); localStorage.setItem('kg_nick', n); localStorage.setItem('kg_min_seen', '1'); return j.token; }, name);
      p.api = (a, body) => p.evaluate(async ([a, body, t]) => (await fetch('api.php?action=' + a, { method: 'POST', headers: { 'X-KG': '1', 'X-Player-Token': t, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json(), [a, body, p.tok]);
      ps.push(p);
    }
    const { code } = await ps[0].api('room_create', { game, max_players: game === 'rummy' ? 2 : 3, rounds: 1 });
    await ps[1].api('room_join', { code }); if (game === 'kazhutha') await ps[2].api('room_join', { code });
    const views = game === 'rummy' ? ps.slice(0, 2) : ps;
    for (const p of views) { await p.goto(ROOT + 'room.php?r=' + code); await p.locator('.stage .pc').first().waitFor(); }
    await views[0].waitForTimeout(2000);
    if (game === 'rummy') { // whoever's turn it is draws, so Throw and Declare show
      for (const p of views) { if (await p.locator('.tools-turn').count()) { await p.locator('.rm-deck').click(); await p.locator('.tools-turn .btn-primary').waitFor(); } }
      await views[0].waitForTimeout(1500);
    }
    for (const [i, p] of views.entries()) {
      const r = await p.evaluate(() => {
        const bar = document.querySelector('#chat-toggle').getBoundingClientRect().top; const st = document.querySelector('#stage');
        const cards = [...document.querySelectorAll('.hand .pc')];
        const tap = [...document.querySelectorAll('.hand button.pc')].map(c => { const r = c.getBoundingClientRect(); const nx = c.nextElementSibling;
          const right = nx && nx.getBoundingClientRect().top === r.top ? nx.getBoundingClientRect().left : r.right; return Math.round(right - r.left); });
        const parts=[]; for (const c of st.querySelectorAll(':scope > *, .hand > *')) { if (!c.offsetParent) continue; const q=c.getBoundingClientRect(); parts.push(c.className.split(' ').slice(0,2).join('.')+':'+Math.round(q.height)); }
        return { parts: parts.join(' '), turn: !!document.querySelector('.tools-turn'), cards: cards.length, cardsUnderBar: cards.filter(c => c.getBoundingClientRect().bottom > bar).length,
          buttonsUnderBar: [...document.querySelectorAll('#stage .btn')].filter(n => n.offsetParent && n.getBoundingClientRect().bottom > bar).length,
          scroll: st.scrollHeight - st.clientHeight, minVisibleW: Math.min(...tap), overflowX: document.documentElement.scrollWidth > innerWidth };
      });
      if (r.cardsUnderBar || r.buttonsUnderBar || r.overflowX) bad++;
      console.log(`${w}x${h} ${game.padEnd(9)} seat${i}`, JSON.stringify(r));
      if (S) await p.screenshot({ path: `${S}/fit-${game}-${w}x${h}-s${i}.png` });
    }
    for (const q of ps) await q.context().close();
  }
  await b.close(); console.log(bad ? `${bad} views need scrolling` : 'all fit'); process.exit(bad ? 1 : 0);
})();
