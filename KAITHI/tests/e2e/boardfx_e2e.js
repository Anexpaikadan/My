// Board animations: cards dealt, a deck card turning over into the hand, an opponent's discard flying in from
// their chip, Kazhutha cards landing from the player who played them, a trick leaving the table, Kallan-Police
// chits dealt round the table, and the Thaayam pawn hop, with the sound for each. Checks look at what is animating
// and which sounds played, not at timing.
// node tests/e2e/boardfx_e2e.js   (dev server on :8080, MYSQL/DB env for the mysql CLI)
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const path = require('path');
const SHOTS = path.join(__dirname, '..', '..', 'replica', 'clone-screens');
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
    await page.addInitScript(() => { window.KG_SFX_LOG = []; });      // the game logs every sound it plays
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
    page.view = async (code) => (await page.api('poll', { code, since: 0, v: 0 })).view;
    const aid = () => Array.from({ length: 16 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
    page.act = (action, code, body = {}) => page.api(action, { code, action_id: aid(), ...body });
    return page;
  }
  /**
   * Start watching a page for a moment that matches test(): resolves true as soon as it is seen, false after
   * the timeout. test() runs in the page on every DOM change and every frame.
   */
  const watch = (page, test, ms = 6000) => page.evaluate(([src, ms]) => new Promise(res => {
    const fn = new Function('return (' + src + ')()');
    let done = false;
    const finish = (v) => { if (!done) { done = true; res(v); } };
    const loop = () => { if (done) return; try { if (fn()) return finish(true); } catch (e) { /* not there yet */ } requestAnimationFrame(loop); };
    loop();
    setTimeout(() => finish(false), ms);
  }), [test.toString(), ms]);
  const sfx = (p) => p.evaluate(() => window.KG_SFX_LOG.map(x => x[0]));
  const clearSfx = (p) => p.evaluate(() => { window.KG_SFX_LOG.length = 0; });
  const count = (list, name) => list.filter(x => x === name).length;
  const enterFromAfar = () => () => [...document.querySelectorAll('[data-flip]')].some(n => n.getAnimations().some(a => {
    const k = a.effect.getKeyframes()[0];
    return k && /translate\(-?\d{2,}/.test(k.transform || '');      // starts at least 10px away: it flies in
  }));

  // ---------------------------------------------------------------- Rummy
  console.log('1. Rummy: deal, deck card turns over, an opponent\'s discard flies in');
  const a = await player('Anu');
  const b = await player('Biju');
  // a 3-seat room with two players stays in the lobby until the host taps Start, so both phones see the deal
  let { code } = await a.api('room_create', { game: 'rummy', max_players: 3, rounds: 1 });
  await b.api('room_join', { code });
  for (const p of [a, b]) await p.goto(ROOT + 'room.php?r=' + code);
  await a.locator('#stage .card').first().waitFor();
  await clearSfx(a);
  const dealt = watch(a, () => document.querySelectorAll('.hand .pc.is-back').length >= 5, 9000);
  const started = await a.act('room_start', code);
  if (!started.ok) console.log('  room_start:', JSON.stringify(started));
  check(await dealt, 'a new deal sends the hand out face down, and the cards turn over as they land');
  await a.locator('.hand .pc').first().waitFor();
  await a.waitForTimeout(1500);
  let heard = await sfx(a);
  check(count(heard, 'flick') >= 5 && heard.includes('fan') && !heard.includes('deal'),
    `sound: a flick for each card dealt, then the hand fans open (${count(heard, 'flick')} flicks)`);
  let rv = await a.view(code);
  const drawer = rv.round.turn_seat === rv.me.seat ? a : b;
  const other = drawer === a ? b : a;
  await clearSfx(drawer);
  const turned = watch(drawer, () => document.querySelector('.hand .pc.is-back') !== null);
  const dr = await drawer.act('rummy_draw', code, { from: 'stock' });
  if (!dr.ok) console.log('  draw:', JSON.stringify(dr));
  check(await turned, 'a card drawn from the deck arrives face down and turns over');
  await drawer.waitForTimeout(500);
  check((await sfx(drawer)).includes('flip'), 'sound: the drawn card snaps as it turns over');
  await drawer.waitForTimeout(800);
  const flies = watch(other, () => { const top = document.querySelector('.piles .pc[style*="--tilt"]');
    return top && top.getAnimations().some(an => /translate\(-?\d{2,}/.test(an.effect.getKeyframes()[0].transform || '')); });
  const dv = await drawer.view(code);
  await drawer.act('rummy_discard', code, { card: dv.round.my_hand[0] });
  check(await flies, 'the other phone sees the discard fly in from the thrower\'s chip');
  check(await other.locator('.piles .pc[style*="--tilt"]').count() === 1, 'the open pile card lies at a slight angle');

  // ---------------------------------------------------------------- Kazhutha
  console.log('2. Kazhutha: a card lands from the player who played it, a trick leaves the table');
  // Kazhutha needs three players
  const c = await player('Chinnu');
  ({ code } = await a.api('room_create', { game: 'kazhutha', max_players: 3, rounds: 1 }));
  await b.api('room_join', { code });
  await c.api('room_join', { code });
  for (const p of [a, b]) await p.goto(ROOT + 'room.php?r=' + code);
  await a.locator('.kz-hand .pc').first().waitFor({ timeout: 8000 });
  await a.waitForTimeout(1200);
  const bySeat = async (seat) => { for (const p of [a, b, c]) if ((await p.view(code)).me.seat === seat) return p; };
  let kv = await a.view(code);
  const lead = await bySeat(kv.round.turn_seat);
  const watcher = lead === a ? b : a;       // a or b: both have the room open
  const lands = watch(watcher, () => { const c = document.querySelector('.trick .pc');
    return c && c.getAnimations().some(an => /translate\(-?\d{2,}/.test(an.effect.getKeyframes()[0].transform || '')); });
  let lv = await lead.view(code);
  await lead.act('kz_play', code, { card: lv.round.legal[0] });
  check(await lands, 'the other phone sees the card fly from the player\'s chip onto the table');
  // play the trick out and the next lead: the old trick's cards leave the table as flying ghosts
  const ghosts = watch(watcher, () => [...document.body.children].some(n => n.classList && n.classList.contains('pc') && n.getAnimations().length), 15000);
  for (let i = 0; i < 5; i++) {
    await a.waitForTimeout(700);
    kv = await a.view(code);
    if (!kv.round || kv.round.phase !== 'turns') break;
    const p = await bySeat(kv.round.turn_seat);
    const pv = await p.view(code);
    if (pv.round.legal && pv.round.legal.length) await p.act('kz_play', code, { card: pv.round.legal[0] });
  }
  check(await ghosts, 'a finished trick flies off the table instead of vanishing');
  check((await sfx(watcher)).includes('sweep'), 'sound: the trick sweeps off the table');

  console.log('3. Kallan-Police: chits dealt round the table, the arrest stamp');
  const d = await player('Devu');
  ({ code } = await a.api('room_create', { game: 'kallan_police', max_players: 4, rounds: 1 }));
  for (const p of [b, c]) await p.api('room_join', { code });
  await a.goto(ROOT + 'room.php?r=' + code);
  await a.locator('#stage .card').first().waitFor();
  await a.waitForTimeout(800);
  const spun = watch(a, () => [...document.querySelectorAll('.table-grid .chit')].filter(n => n.getAnimations().some(an =>
    /rotate\(-?\d{3}/.test(an.effect.getKeyframes()[0].transform || ''))).length >= 3, 9000);
  await clearSfx(a);
  await d.api('room_join', { code });                       // the fourth player fills the room: the round starts
  check(await spun, 'the chits fly out from the middle of the table, spinning, one per player');
  await a.locator('.table-grid .chit').first().waitFor();
  await a.waitForTimeout(1500);
  heard = await sfx(a);
  check(count(heard, 'whoosh') >= 3 && count(heard, 'chit') >= 3, `sound: each chit swishes out and lands with a paper flick (${count(heard, 'whoosh')}/${count(heard, 'chit')})`);
  await clearSfx(a);
  const kpBySeat = async (seat) => { for (const p of [a, b, c, d]) if ((await p.view(code)).me.seat === seat) return p; };
  const kv0 = await a.view(code);
  const police = await kpBySeat(kv0.round.police_seat);
  const suspect = kv0.round.chits.find(ch => ch.seat !== kv0.round.police_seat && !ch.role) || kv0.round.chits.find(ch => ch.seat !== kv0.round.police_seat);
  const stamped = watch(a, () => { const st = document.querySelector('.kp-stamp.is-fresh'); return st && st.getAnimations().length > 0; }, 8000);
  const gr = await police.act('kp_guess', code, { target_seat: suspect.seat });
  if (!gr.ok) console.log('  kp_guess:', JSON.stringify(gr));
  check(await stamped, 'the arrest stamp slams down on the guessed chit');
  const kv1 = await a.view(code);
  const kind = kv1.round.guess && kv1.round.guess.correct ? 'is-caught' : 'is-miss';
  check(await a.locator('.kp-stamp.' + kind).count() === 1, `the stamp shows ${kind === 'is-caught' ? 'handcuffs (caught)' : 'a cross (missed)'}`);
  await a.waitForTimeout(1200);
  check(await a.locator('.kp-stamp').count() === 1, 'the stamp stays on the board while the result shows');
  heard = await sfx(a);
  check(heard.includes('stamp') && (kind === 'is-caught' ? heard.includes('cuffs') : heard.indexOf('whoosh') > heard.indexOf('stamp')),
    `sound: the stamp thuds, then ${kind === 'is-caught' ? 'the handcuffs click' : 'the thief swishes away'}`);
  await a.screenshot({ path: path.join(SHOTS, 'K2-arrest-stamp-390.png') });

  console.log('4. Thaayam: the board builds in, the die nudges, a pawn hops square by square');
  ({ code } = await a.api('room_create', { game: 'thaayam', max_players: 3, rounds: 1 }));
  await b.api('room_join', { code });
  for (const p of [a, b]) await p.goto(ROOT + 'room.php?r=' + code);
  await a.locator('#stage .card').first().waitFor();
  await a.waitForTimeout(800);
  await clearSfx(a);
  const rippled = watch(a, () => [...document.querySelectorAll('.th-board [data-k]')].filter(n => n.getAnimations().length).length >= 20, 9000);
  await a.act('room_start', code);
  check(await rippled, 'a new game: the board squares ripple in from the centre');
  await a.locator('.th-board').waitFor();
  await a.waitForTimeout(1500);
  heard = await sfx(a);
  // Thaayam pawns wait off the board at the start, so only Ludo has pawns to drop in (the Ludo check is below)
  check(count(heard, 'board') === 2, 'sound: the board pieces clatter in as the squares ripple (twice: the start and the edge)');
  const thBySeat = async (seat) => { for (const p of [a, b]) if ((await p.view(code)).me.seat === seat) return p; };
  let tv = await a.view(code);
  const thrower = await thBySeat(tv.round.turn_seat);
  check(await thrower.locator('.th-dice.is-mine').count() === 1, 'the die nudges the player whose throw it is');
  check(await (thrower === a ? b : a).locator('.th-dice.is-mine').count() === 0, '...and not the other player');
  await thrower.waitForTimeout(1000);
  check((await sfx(thrower)).includes('nudge') && !(await sfx(thrower === a ? b : a)).includes('nudge'),
    'sound: the die rattles once with its first wiggle, only for the thrower');
  // play until a pawn already on the board moves, then watch it hop on the other phone
  let hopped = null;
  for (let i = 0; i < 80 && hopped === null; i++) {
    tv = await a.view(code);
    if (!tv.round || tv.round.phase !== 'turns') break;
    const p = await thBySeat(tv.round.turn_seat);
    const pv = await p.view(code);
    if (pv.round.stage === "roll") { const rr = await p.act("th_roll", code); if (!rr.ok) console.log("  roll", JSON.stringify(rr)); continue; }
    const onBoard = pv.round.movable.find(m => pv.round.pawns.find(x => x.seat === pv.me.seat && x.i === m.i).pos >= 0 && m.to < 24);
    const m = onBoard || pv.round.movable[0];
    if (!m) { await p.act('th_roll', code); continue; }
    if (onBoard) {
      const other = p === a ? b : a;
      const key = `p${pv.me.seat}-${m.i}`;
      await other.waitForTimeout(600);
      const w = watch(other, new Function(`return () => { const n = document.querySelector('[data-flip="${key}"]');
        return n && n.getAnimations().some(an => an.effect.getKeyframes().length >= 3 && /translate/.test(an.effect.getKeyframes()[0].transform || '')); }`)(), 5000);
      await p.act('th_move', code, { pawn: m.i });
      hopped = await w;
    } else await p.act('th_move', code, { pawn: m.i });
  }
  check(hopped === true, 'the other phone sees a Thaayam pawn hop square by square to where it lands');

  console.log('  Ludo: the pawns drop into their yards');
  ({ code } = await a.api('room_create', { game: 'ludo', max_players: 3, rounds: 1 }));
  await b.api('room_join', { code });
  await a.goto(ROOT + 'room.php?r=' + code);
  await a.locator('#stage .card').first().waitFor();
  await a.waitForTimeout(800);
  await clearSfx(a);
  await a.act('room_start', code);
  await a.locator('.ld-board').waitFor();
  await a.waitForTimeout(2200);
  heard = await sfx(a);
  check(heard.includes('board') && count(heard, 'step') >= 4, `sound: the Ludo board clatters in and each pawn clicks down (${count(heard, 'step')} clicks)`);

  console.log('5. reduced motion');
  const still = await player('Calm', { reducedMotion: 'reduce' });
  ({ code } = await a.api('room_create', { game: 'rummy', max_players: 3, rounds: 1 }));
  await still.api('room_join', { code });
  await still.goto(ROOT + 'room.php?r=' + code);
  await still.locator('#stage .card').first().waitFor();
  const calmDeal = watch(still, () => document.querySelector('.hand .pc.is-back') !== null, 4000);
  await a.act('room_start', code);
  check(!(await calmDeal), 'with reduced motion nothing is dealt face down: the hand is simply there');
  await still.waitForTimeout(800);
  heard = await sfx(still);
  check(heard.includes('start') && !heard.includes('flick') && !heard.includes('fan'),
    'sound with reduced motion: the start tune still plays, but no card-by-card flicks');

  check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
