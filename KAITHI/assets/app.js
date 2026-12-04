/* Kerala Chat-Room Games — browser client. Plain JS, no build step. */
(() => {
  'use strict';

  // ------------------------------------------------------------ helpers
  const $ = (sel, root = document) => root.querySelector(sel);

  /** Build DOM safely. User text always goes in as text nodes, never HTML. */
  function el(tag, props, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) {
      if (c == null || c === false) continue;
      n.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return n;
  }

  /** Inline SVG icon from assets/icons.js (tools/draw_icons.py). Decorative unless a label is given. */
  const ICONS = window.KG_ICONS || {};
  const svgTpl = document.createElement('template');
  function icon(name, cls = '', label = null) {
    const d = ICONS[name];
    if (!d) return document.createTextNode('');
    svgTpl.innerHTML = `<svg class="ico ico-${name}${cls ? ' ' + cls : ''}" viewBox="${d[0]}" focusable="false">${d[1]}</svg>`;
    const n = svgTpl.content.firstChild;
    if (label) { n.setAttribute('role', 'img'); n.setAttribute('aria-label', label); } else n.setAttribute('aria-hidden', 'true');
    return n;
  }

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  };

  // ------------------------------------------------------------ language
  const I18N = window.KG_I18N || { lang: 'en', s: {} };

  /** Translate a key, filling {placeholders}. */
  function T(key, p = {}) {
    const s = I18N.s[key];
    if (s == null) return key;
    return s.replace(/\{(\w+)\}/g, (m, k) => (p[k] != null ? String(p[k]) : m));
  }

  /** Like T, but placeholders may be DOM nodes (a bold name, a live countdown). Returns a list for el(). */
  function TN(key, p = {}) {
    const s = I18N.s[key] ?? key;
    const out = [];
    let last = 0;
    s.replace(/\{(\w+)\}/g, (m, k, idx) => {
      out.push(s.slice(last, idx));
      out.push(p[k] != null ? p[k] : m);
      last = idx + m.length;
      return m;
    });
    out.push(s.slice(last));
    return out.filter(x => x !== '');
  }

  function errText(ex) {
    if (I18N.lang !== 'en' && I18N.s['err.' + ex.code]) return T('err.' + ex.code);
    return ex.message;
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-set-lang]');
    if (!b) return;
    const path = location.pathname.replace(/[^/]*$/, '');
    document.cookie = `kg_lang=${b.dataset.setLang}; path=${path}; max-age=31536000; samesite=lax`;
    location.reload();
  });

  // ------------------------------------------------------------ sound
  // Everything is synthesised in the browser: original short themes, no audio files needed.
  // A slot can be swapped for your own sound file (one you own or have a licence for) by listing it in
  // assets/sounds/sounds.json, e.g. {"win": "my-win.mp3"}. Every theme stops after 4 seconds.
  const Sound = (() => {
    const MAX = 4;
    let ctx = null;
    let master = null;
    let noiseBuf = null;
    let bus = null;          // the theme playing now, so a new one can cut it
    let fileAudio = null;
    let on = store.get('kg_sound') !== 'off';
    let files = {};
    fetch('assets/sounds/sounds.json', { cache: 'no-cache' })
      .then(r => (r.ok ? r.json() : {})).then(j => { files = j && typeof j === 'object' ? j : {}; }).catch(() => {});

    function ensure() {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.9;
        master.connect(ctx.destination);
        noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }

    // ---- building blocks
    const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
    function voice(out, t0, dur, { type = 'sine', f = 440, f2 = null, vol = 0.1, attack = 0.01, release = 0.08, lp = null, lp2 = null, vib = 0 } = {}) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f, t0);
      if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
      if (vib) {
        const lfo = ctx.createOscillator();
        const depth = ctx.createGain();
        lfo.frequency.value = 6;
        depth.gain.value = vib;
        lfo.connect(depth).connect(o.frequency);
        lfo.start(t0);
        lfo.stop(t0 + dur + 0.1);
      }
      let node = o;
      if (lp) {
        const fl = ctx.createBiquadFilter();
        fl.type = 'lowpass';
        fl.frequency.setValueAtTime(lp, t0);
        if (lp2) fl.frequency.exponentialRampToValueAtTime(lp2, t0 + dur);
        node.connect(fl);
        node = fl;
      }
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
      g.gain.setValueAtTime(vol, Math.max(t0 + attack, t0 + dur - release));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      node.connect(g).connect(out);
      o.start(t0);
      o.stop(t0 + dur + 0.05);
    }
    function noise(out, t0, dur, { vol = 0.05, type = 'bandpass', f = 1000, f2 = null, q = 1 } = {}) {
      const s = ctx.createBufferSource();
      s.buffer = noiseBuf;
      const fl = ctx.createBiquadFilter();
      fl.type = type;
      fl.frequency.setValueAtTime(f, t0);
      if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
      fl.Q.value = q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      s.connect(fl).connect(g).connect(out);
      s.start(t0);
      s.stop(t0 + dur + 0.02);
    }
    const kick = (out, t, vol = 0.55) => voice(out, t, 0.28, { f: 140, f2: 42, vol, attack: 0.003, release: 0.22 });
    const brass = (out, t, notes, dur, vol = 0.05, bright = 1800) =>
      notes.forEach(m => voice(out, t, dur, { type: 'sawtooth', f: mtof(m), vol, attack: 0.02, release: 0.12, lp: bright, lp2: bright * 0.5 }));

    // ---- the themes (original compositions), each under 4 seconds
    const THEMES = {
      // App opens: a night chase. Pulsing D-minor bass, brass hits, hi-hats, a siren rising at the end.
      open(out, t) {
        const step = 60 / 140 / 2;
        const bass = [38, 38, 38, 41, 38, 38, 36, 38, 38, 38, 38, 41, 43, 41, 40, 38];
        bass.forEach((m, i) => voice(out, t + i * step, step * 0.8, { type: 'sawtooth', f: mtof(m), vol: 0.16, attack: 0.005, release: 0.05, lp: 650 }));
        for (let i = 0; i < 16; i += 4) kick(out, t + i * step);
        for (let i = 1; i < 16; i += 2) noise(out, t + i * step, 0.05, { type: 'highpass', f: 7000, vol: 0.025 });
        brass(out, t, [62, 65, 69], 0.32, 0.045);
        brass(out, t + 3 * step, [62, 65, 69], 0.18, 0.04);
        brass(out, t + 8 * step, [58, 62, 65], 0.32, 0.045);
        brass(out, t + 12 * step, [60, 64, 67], 0.3, 0.045);
        brass(out, t + 16 * step, [62, 65, 69, 74], 0.75, 0.05, 2400);
        voice(out, t + 2.5, 1.2, { type: 'triangle', f: 520, f2: 1250, vol: 0.05, attack: 0.2, release: 0.4 });
      },
      // Somebody wins: a chenda-style drum roll, then a bright brass fanfare and a cymbal.
      win(out, t) {
        for (let i = 0; i < 16; i++) noise(out, t + i * 0.06, 0.05, { f: 900, q: 2.5, vol: 0.03 + i * 0.007 });
        [1.0, 1.18].forEach(x => noise(out, t + x, 0.12, { f: 700, q: 2, vol: 0.14 }));
        kick(out, t + 1.0);
        [[72, 1.0], [76, 1.14], [79, 1.28]].forEach(([m, x]) => brass(out, t + x, [m], 0.14, 0.06, 2800));
        brass(out, t + 1.42, [84], 0.5, 0.06, 3000);
        kick(out, t + 2.0, 0.6);
        brass(out, t + 2.0, [60, 64, 67, 72], 1.5, 0.045, 2600);
        noise(out, t + 2.0, 1.4, { type: 'highpass', f: 5000, vol: 0.06 });
        [84, 88, 91, 96].forEach((m, i) => voice(out, t + 2.05 + i * 0.09, 0.35, { type: 'triangle', f: mtof(m), vol: 0.04 }));
      },
      // You lose: a sad comic trombone, four falling notes, the last one wobbling.
      lose(out, t) {
        [[55, 0], [54, 0.55], [53, 1.1]].forEach(([m, x]) =>
          voice(out, t + x, 0.45, { type: 'sawtooth', f: mtof(m), vol: 0.13, attack: 0.04, release: 0.1, lp: 1400, lp2: 500 }));
        voice(out, t + 1.65, 1.9, { type: 'sawtooth', f: mtof(52), vol: 0.13, attack: 0.05, release: 0.5, lp: 1500, lp2: 300, vib: 7 });
      },
      // A game starts: a rising whoosh into a drum hit and one brass chord.
      start(out, t) {
        noise(out, t, 0.8, { f: 300, f2: 3500, q: 1.5, vol: 0.07 });
        kick(out, t + 0.8);
        noise(out, t + 0.8, 0.15, { f: 800, q: 2, vol: 0.1 });
        brass(out, t + 0.8, [62, 65, 69], 0.45, 0.05, 2200);
      },
      // The Police catches the Kallan: a short two-tone siren.
      caught(out, t) {
        for (let i = 0; i < 4; i++) voice(out, t + i * 0.3, 0.3, { type: 'triangle', f: i % 2 ? 960 : 700, vol: 0.06, attack: 0.02, release: 0.05 });
      },
    };

    function playFile(name) {
      if (fileAudio) { fileAudio.pause(); fileAudio = null; }
      const a = new Audio('assets/sounds/' + encodeURIComponent(files[name]));
      a.volume = 0.9;
      fileAudio = a;
      a.play().catch(() => {});
      setTimeout(() => { if (fileAudio === a) { a.pause(); fileAudio = null; } }, MAX * 1000);
    }

    async function playTheme(name) {
      if (!on || !ensure()) return;
      if (files[name]) { playFile(name); return; }
      if (ctx.state !== 'running') { try { await ctx.resume(); } catch { return; } }
      // The opening tune plays on the very first tap, while it is still loading: wait up to 1.5 s for it.
      const file = (SFX[name] || [])[0];
      if (file && !buffers[file] && pending[file]) await Promise.race([pending[file], new Promise(r => setTimeout(r, 1500))]);
      if (playSample(name)) return;                     // recorded tune; the synth version if it never loads
      if (bus) { const old = bus; old.gain.setTargetAtTime(0, ctx.currentTime, 0.05); setTimeout(() => old.disconnect(), 400); }
      bus = ctx.createGain();
      bus.connect(master);
      const t = ctx.currentTime + 0.05;
      bus.gain.setValueAtTime(1, t);
      bus.gain.setValueAtTime(1, t + MAX - 0.25);
      bus.gain.linearRampToValueAtTime(0, t + MAX);   // hard stop at 4 seconds
      try { THEMES[name](bus, t); } catch { /* never break the game for a sound */ }
    }

    // short effects used during play
    function tone(freq, start, dur, type = 'sine', vol = 0.12) {
      voice(master, ctx.currentTime + start, dur, { type, f: freq, vol, attack: 0.01, release: Math.min(0.08, dur / 2) });
    }
    const SHORT = {
      turn: () => { tone(660, 0, 0.12); tone(880, 0.13, 0.2); },
      flip: () => { tone(320, 0, 0.06, 'triangle', 0.1); tone(520, 0.05, 0.09, 'triangle', 0.1); },
      card: () => tone(240, 0, 0.05, 'square', 0.04),
      chat: () => tone(1046, 0, 0.08, 'sine', 0.05),
      tick: () => tone(1250, 0, 0.04, 'square', 0.03),
      good: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.1, 0.22, 'triangle', 0.1)),
      bad: () => { tone(330, 0, 0.22, 'sawtooth', 0.06); tone(220, 0.2, 0.35, 'sawtooth', 0.06); },
    };

    // ---- recorded effects (assets/sfx, Kenney CC0; see AUDIO.md). Each event has 1-3 takes; one is picked at random
    // (never the same twice in a row) with a little pitch jitter, so repeats never sound identical.
    const SFX = {
      dice: ['dice-shake-1', 'dice-shake-2'], land: ['die-land-1', 'die-land-2', 'die-land-3'],
      step: ['pawn-step-1', 'pawn-step-2', 'pawn-step-3'], capture: ['capture-1', 'capture-2'], home: ['pawn-home'],
      play: ['card-play-1', 'card-play-2', 'card-play-3'], draw: ['card-draw-1', 'card-draw-2', 'card-draw-3'],
      pick: ['card-pick-1', 'card-pick-2'], deal: ['deal'], fan: ['fan'], chit: ['chit-1', 'chit-2', 'chit-3'],
      // board animations: each sound lands with its movement
      flick: ['flick-1', 'flick-2', 'flick-3'], flip: ['flip-1', 'flip-2'], sweep: ['sweep-1', 'sweep-2'],
      whoosh: ['whoosh-1', 'whoosh-2'], stamp: ['stamp-1', 'stamp-2'], cuffs: ['cuffs'], board: ['board-1', 'board-2'],
      nudge: ['nudge-1', 'nudge-2'],
      turn: ['turn'], tick: ['tick'], tap: ['tap-1', 'tap-2'], 'sheet-open': ['open'], 'sheet-close': ['close'],
      minimize: ['minimize'], maximize: ['maximize'], denied: ['denied'], 'msg-in': ['msg-in'], 'msg-out': ['msg-out'],
      toggle: ['toggle'], good: ['good'], bad: ['bad'],
      win: ['win'], lose: ['lose'], start: ['start'], caught: ['caught'], open: ['opening'],   // recorded tunes (music, true pitch)
    };
    const ALIAS = { card: 'play', flip: 'deal', chat: 'msg-in' };       // older names used around the code
    const GAP = { tick: 300, step: 60, tap: 50, 'msg-in': 250, flick: 30, sweep: 300, whoosh: 120 };       // per-sound rate limit (ms)
    const MUSIC = new Set(['win', 'lose', 'start', 'caught', 'open']);
    const VOL = { tap: 0.55, step: 0.8, pick: 0.7, tick: 0.8, flick: 0.6, flip: 0.7, nudge: 0.6 };
    const MAX_VOICES = 8;
    const buffers = {};
    let loading = null;
    const pending = {};
    let voices = 0;
    const lastAt = {};
    const lastTake = {};
    let loadedN = 0;
    let totalN = 0;
    const progressFns = [];
    function loadSfx() {
      if (loading || !ctx) return loading;
      const files = [...new Set(['opening', ...Object.values(SFX).flat()])];     // the opening tune is asked for first
      totalN = files.length;
      const tick = () => { loadedN++; progressFns.forEach(fn => fn(loadedN / totalN)); };
      loading = Promise.all(files.map(f => (pending[f] = fetch('assets/sfx/' + f + '.mp3?v=' + (window.KG_ASSET_V || ''))
        .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
        .then(b => new Promise((res, rej) => ctx.decodeAudioData(b, res, rej)))
        .then(buf => { buffers[f] = buf; }).catch(() => { /* a missing file stays silent; the synth stand-in covers it */ })
        .finally(tick))));
      return loading;
    }
    function playSample(name, opts = {}) {
      const takes = SFX[name];
      if (!takes) return false;
      const now = performance.now();
      if (now - (lastAt[name] || 0) < (GAP[name] ?? 35)) return true;      // rate limit: drop, don't stack
      const ready = takes.filter(t => buffers[t]);
      if (!ready.length) return false;
      if (voices >= MAX_VOICES) return true;
      let take = ready[Math.floor(Math.random() * ready.length)];
      if (ready.length > 1 && take === lastTake[name]) take = ready[(ready.indexOf(take) + 1) % ready.length];
      lastTake[name] = take;
      lastAt[name] = now;
      const src = ctx.createBufferSource();
      src.buffer = buffers[take];
      const jitter = MUSIC.has(name) ? 0 : 0.08;                                       // music stays in tune
      src.playbackRate.value = (opts.rate || 1) * (1 + (Math.random() - 0.5) * jitter);  // ±4% pitch on effects
      const g = ctx.createGain();
      g.gain.value = (opts.vol ?? 1) * (VOL[name] ?? 1);
      src.connect(g).connect(master);
      voices++;
      src.onended = () => { voices--; };
      src.start(ctx.currentTime + (opts.delay || 0));
      if (MUSIC.has(name)) duckFor(buffers[take].duration + (opts.delay || 0));   // a tune: the game music steps back
      return true;
    }

    // ---- background music during a game (assets/music, CC0; see AUDIO.md). One seamless loop per kind of game,
    // well under the effects. It steps back for tunes, a voice call and the minimised (chat) view, and stops with
    // the result. Its own switch (kg_music) and the main sound switch both silence it.
    const BGM = {
      cards: { file: 'bgm-cards', len: 76.8, vol: 1 },      // Rummy, Kazhutha, Kallan-Police: mellow, about 100 bpm
      dice: { file: 'bgm-dice', len: 64.0, vol: 0.8 },      // Ludo, Thaayam: bright and bouncy, 150 bpm
    };
    const BGM_LEVEL = 0.3;
    let musicOn = store.get('kg_music') !== 'off';
    let bgm = null;                // { name, src, gain }
    let wanted = null;             // the track the page asked for (kept while music or sound is off)
    const bgmBufs = {};
    const duck = { tune: 1, call: 1, min: 1 };
    let tuneTimer = null;
    function loadBgm(name) {
      if (!bgmBufs[name]) {
        bgmBufs[name] = fetch('assets/music/' + BGM[name].file + '.mp3?v=' + (window.KG_ASSET_V || ''))
          .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
          .then(b => new Promise((res, rej) => ctx.decodeAudioData(b, res, rej)))
          .catch(() => { delete bgmBufs[name]; return null; });     // no music is fine: the game plays on
      }
      return bgmBufs[name];
    }
    function bgmLevel() {
      if (!bgm || !musicOn || !on) return 0;
      return BGM_LEVEL * BGM[bgm.name].vol * duck.tune * duck.call * duck.min;
    }
    function rampBgm(tc = 0.35) {
      rampAmb(Math.max(tc, 0.3));                      // the ambience follows the music's ducking, and halves under it
      if (!bgm) return;
      const g = bgm.gain.gain;
      g.cancelScheduledValues(ctx.currentTime);
      g.setTargetAtTime(bgmLevel(), ctx.currentTime, tc);
    }
    function stopBgm(fade = 1.2) {
      if (!bgm) return;
      const b = bgm;
      bgm = null;
      rampAmb(1);                                      // music gone: the ambience comes back up
      b.gain.gain.cancelScheduledValues(ctx.currentTime);
      b.gain.gain.setTargetAtTime(0, ctx.currentTime, fade / 3);
      setTimeout(() => { try { b.src.stop(); } catch { /* already stopped */ } b.gain.disconnect(); }, fade * 1000 + 300);
    }
    function music(name) {
      if (window.KG_SFX_LOG && name !== wanted) window.KG_SFX_LOG.push(['music:' + (name || 'stop'), Math.round(performance.now())]);
      wanted = name || null;
      if (!wanted || !BGM[wanted]) { if (ctx) stopBgm(); return; }
      if (bgm && bgm.name === wanted) return;
      if (!musicOn || !on || !ensure()) return;
      stopBgm();
      const want = wanted;
      loadBgm(want).then(buf => {
        if (!buf || wanted !== want || bgm || !musicOn || !on) return;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        // MP3 starts with a few ms of encoder silence: loop on the exact bars, from the first real sample
        const d = buf.getChannelData(0);
        let lead = 0;
        while (lead < d.length && lead < ctx.sampleRate * 0.1 && Math.abs(d[lead]) < 1e-4) lead++;
        src.loop = true;
        src.loopStart = lead / buf.sampleRate;
        src.loopEnd = Math.min(buf.duration, src.loopStart + BGM[want].len);
        const gain = ctx.createGain();
        gain.gain.value = 0;
        src.connect(gain).connect(master);
        src.start(ctx.currentTime + 0.05, src.loopStart);
        bgm = { name: want, src, gain };
        rampBgm(0.8);                                           // fade in over about 2 s
      });
    }
    /** A recorded tune is playing: the music steps back until it ends. */
    function duckFor(secs) {
      duck.tune = 0.2;
      rampBgm(0.08);
      clearTimeout(tuneTimer);
      tuneTimer = setTimeout(() => { duck.tune = 1; rampBgm(0.6); }, secs * 1000);
    }

    function musicSwitched() {
      ambSwitched();
      if (!musicOn || !on) { if (ctx) stopBgm(0.4); return; }
      const w = wanted;
      wanted = null;
      music(w);
    }

    // ---- Kerala ambience in the room (assets/ambience, CC0 recordings; see AUDIO.md). A looping bed plus calls
    // spaced out at random, picked from the phone's clock and month: cicadas and a crow by day, cicadas and frogs
    // at night, rain in the monsoon (June to September, with frogs at night). It sits under the music (half level
    // while music plays), steps back with it, and follows the music switch.
    const AMB_SCENES = {
      day: { bed: 'amb-cicada', bedVol: 1, calls: [{ takes: ['amb-crow-1'], every: [35, 80], vol: [0.35, 0.6], burst: [1, 2] }] },
      night: { bed: 'amb-cicada', bedVol: 0.7, calls: [{ takes: ['amb-frog-1', 'amb-frog-2', 'amb-frog-3', 'amb-frog-4'], every: [7, 20], vol: [0.3, 0.6], burst: [1, 4] }] },
      rain: { bed: 'amb-rain', bedVol: 1, calls: [] },
      'rain-night': { bed: 'amb-rain', bedVol: 1, calls: [{ takes: ['amb-frog-1', 'amb-frog-2', 'amb-frog-3', 'amb-frog-4'], every: [6, 16], vol: [0.3, 0.55], burst: [2, 5] }] },
    };
    const AMB_LEN = { 'amb-cicada': 24, 'amb-rain': 36 };    // exact loop lengths (a crossfade is baked into each file)
    const AMB_LEVEL = 0.22;
    let ambWanted = false;
    let amb = null;                // { scene, src, bus, timer }
    const ambBufs = {};
    function ambScene() {
      if (window.KG_AMB_SCENE && AMB_SCENES[window.KG_AMB_SCENE]) return window.KG_AMB_SCENE;   // tests
      const d = new Date(), h = d.getHours(), night = h < 6 || h >= 18, wet = d.getMonth() >= 5 && d.getMonth() <= 8;
      return wet ? (night ? 'rain-night' : 'rain') : (night ? 'night' : 'day');
    }
    function loadAmb(f) {
      if (!ambBufs[f]) {
        ambBufs[f] = fetch('assets/ambience/' + f + '.mp3?v=' + (window.KG_ASSET_V || ''))
          .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
          .then(b => new Promise((res, rej) => ctx.decodeAudioData(b, res, rej)))
          .catch(() => { delete ambBufs[f]; return null; });
      }
      return ambBufs[f];
    }
    function ambLevel() {
      if (!amb || !musicOn || !on) return 0;
      return AMB_LEVEL * (bgm ? 0.5 : 1) * duck.tune * duck.call * duck.min;
    }
    function rampAmb(tc = 0.5) {
      if (!amb) return;
      amb.bus.gain.cancelScheduledValues(ctx.currentTime);
      amb.bus.gain.setTargetAtTime(ambLevel(), ctx.currentTime, tc);
    }
    const rnd = ([a, b]) => a + Math.random() * (b - a);
    function ambCall(a, c) {
      a.timers.push(setTimeout(() => {
        if (amb !== a) return;
        if (!document.hidden) {
          const n = Math.round(rnd(c.burst));          // a frog answers itself a few times, a crow calls once or twice
          for (let i = 0; i < n; i++) {
            loadAmb(c.takes[Math.floor(Math.random() * c.takes.length)]).then(buf => {
              if (!buf || amb !== a) return;
              const src = ctx.createBufferSource();
              src.buffer = buf;
              src.playbackRate.value = 1 + (Math.random() - 0.5) * 0.1;
              const g = ctx.createGain();
              g.gain.value = rnd(c.vol);
              let node = src.connect(g);
              if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = (Math.random() - 0.5) * 1.4; node = node.connect(p); }
              node.connect(a.bus);
              src.start(ctx.currentTime + i * rnd([0.25, 0.7]));
            });
          }
          if (window.KG_SFX_LOG) window.KG_SFX_LOG.push(['amb-call:' + c.takes[0], Math.round(performance.now())]);
        }
        ambCall(a, c);
      }, rnd(c.every) * 1000));
    }
    function stopAmb(fade = 1.2) {
      if (!amb) return;
      const a = amb;
      amb = null;
      a.timers.forEach(clearTimeout);
      a.bus.gain.cancelScheduledValues(ctx.currentTime);
      a.bus.gain.setTargetAtTime(0, ctx.currentTime, fade / 3);
      setTimeout(() => { try { a.src && a.src.stop(); } catch { /* already stopped */ } a.bus.disconnect(); }, fade * 1000 + 300);
    }
    function ambience(want) {
      want = !!want;
      if (window.KG_SFX_LOG && want !== ambWanted) window.KG_SFX_LOG.push(['amb:' + (want ? ambScene() : 'stop'), Math.round(performance.now())]);
      ambWanted = want;
      if (!want) { if (ctx) stopAmb(); return; }
      if (amb || !musicOn || !on || !ensure()) return;
      const scene = ambScene(), S = AMB_SCENES[scene];
      const bus = ctx.createGain();
      bus.gain.value = 0;
      bus.connect(master);
      const a = amb = { scene, src: null, bus, timers: [] };
      loadAmb(S.bed).then(buf => {
        if (!buf || amb !== a) return;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const d = buf.getChannelData(0);
        let lead = 0;                                  // skip the MP3's encoder silence, as the music does
        while (lead < d.length && lead < ctx.sampleRate * 0.1 && Math.abs(d[lead]) < 1e-4) lead++;
        src.loop = true;
        src.loopStart = lead / buf.sampleRate;
        src.loopEnd = Math.min(buf.duration, src.loopStart + AMB_LEN[S.bed]);
        const g = ctx.createGain();
        g.gain.value = S.bedVol;
        src.connect(g).connect(bus);
        src.start(ctx.currentTime + 0.05, src.loopStart);
        a.src = src;
        rampAmb(1);                                    // fades in over about 3 s
      });
      S.calls.forEach(c => ambCall(a, c));
    }
    function ambSwitched() {
      if (!musicOn || !on) { if (ctx) stopAmb(0.4); return; }
      if (ambWanted && !amb) { ambWanted = false; ambience(true); }
    }

    // Nothing plays while the app is in the background; the sound comes back with it.
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) ctx.suspend().catch(() => {});
      else if (on) ctx.resume().catch(() => {});
    });

    // First tap of a visit: unlock audio (browsers require a tap) and play the opening theme once.
    function welcome() {
      if (!on) return;
      ensure();
      loadSfx();
      let opened = true;
      try { opened = sessionStorage.getItem('kg_opened') === '1'; sessionStorage.setItem('kg_opened', '1'); } catch { /* private mode */ }
      if (!opened && document.body.dataset.page !== 'admin') playTheme('open');
    }
    document.addEventListener('pointerdown', welcome);

    return {
      welcome,
      /** Load every sound now (the splash screen calls this before the first tap); onProgress gets 0..1. */
      preload(onProgress) {
        if (onProgress) progressFns.push(onProgress);
        if (!ensure()) { onProgress && onProgress(1); return Promise.resolve(); }
        const p = loadSfx();
        if (totalN && onProgress) onProgress(loadedN / totalN);
        return p || Promise.resolve();
      },
      play(name, opts) {
        if (window.KG_SFX_LOG) window.KG_SFX_LOG.push([name, Math.round(performance.now())]);   // tests read what played, and when
        if (!on) return;
        if (THEMES[name]) { playTheme(name); return; }
        if (!ctx || ctx.state !== 'running') return;
        name = ALIAS[name] || name;
        try {
          if (!playSample(name, opts) && SHORT[name]) SHORT[name]();   // synth only until the file has loaded
        } catch { /* never break the game for a sound */ }
      },
      get on() { return on; },
      toggle() {
        on = !on;
        store.set('kg_sound', on ? 'on' : 'off');
        if (on) { ensure(); loadSfx(); }
        else {
          if (bus) bus.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
          if (fileAudio) { fileAudio.pause(); fileAudio = null; }
        }
        musicSwitched();
        return on;
      },
      /** Background music for this screen: 'cards', 'dice' or null (stop). Safe to call on every update. */
      music,
      /** Kerala ambience in the room: true while in a room, false to stop. Safe to call on every update. */
      ambience,
      /** The ambience playing now (tests and the console): null, or its scene, target level and loop points. */
      get ambNow() {
        return amb ? { scene: amb.scene, level: +ambLevel().toFixed(3), gain: +amb.bus.gain.value.toFixed(3), loopStart: amb.src ? amb.src.loopStart : null, loopEnd: amb.src ? amb.src.loopEnd : null } : null;
      },
      /** Load and decode a track ahead (in the lobby), so the game start doesn't pay for it. */
      prepareMusic(name) { if (BGM[name] && musicOn && on && ctx) loadBgm(name); },
      /** Step the music back for a reason ('call', 'min'): level 0..1, 1 = full. */
      duck(reason, level) {
        if (duck[reason] === level) return;
        duck[reason] = level;
        rampBgm(0.5);
      },
      get musicOn() { return musicOn; },
      /** What is playing now (for tests and the console): null, or the track, its target level and loop points. */
      get musicNow() {
        return bgm ? { name: bgm.name, level: +bgmLevel().toFixed(3), gain: +bgm.gain.gain.value.toFixed(3), loopStart: bgm.src.loopStart, loopEnd: bgm.src.loopEnd, state: ctx.state } : null;
      },
      toggleMusic() {
        musicOn = !musicOn;
        store.set('kg_music', musicOn ? 'on' : 'off');
        musicSwitched();
        return musicOn;
      },
    };
  })();

  // A soft tap for any button that has no sound of its own (sheet tiles open, dice shake, minimise, the toggle...).
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button, .btn');
    if (!b || b.disabled || b.matches('[data-sfx], [data-sound-toggle], #min-btn, .game-tile, .game-bubble')) return;
    Sound.play('tap');
  }, true);

  // ---- something broke in the page: a calm card instead of a frozen screen. One card at a time; network
  // refusals already show a toast, so only real script errors come here.
  let errCard = null;
  function showErrorCard(detail) {
    if (errCard) return;
    const text = String(detail && (detail.stack || detail.message) || detail || 'Unknown error').slice(0, 1500)
      + '\n' + location.pathname + ' · ' + navigator.userAgent;
    const copy = el('button', { class: 'btn btn-ghost', type: 'button', onclick: async () => {
      try { await navigator.clipboard.writeText(text); copy.textContent = T('err.copied'); } catch { /* no clipboard */ }
    } }, T('err.copy'));
    errCard = el('div', { class: 'err-card', role: 'alertdialog', 'aria-labelledby': 'err-title', 'aria-describedby': 'err-body' },
      el('h2', { id: 'err-title' }, T('err.title')),
      el('p', { id: 'err-body' }, T('err.body')),
      el('div', { class: 'err-actions' },
        el('button', { class: 'btn btn-primary', type: 'button', onclick: () => location.reload() }, T('err.retry')),
        copy,
        el('button', { class: 'btn btn-ghost', type: 'button', onclick: () => { errCard.remove(); errCard = null; } }, T('common.close'))));
    document.body.append(errCard);
    errCard.querySelector('.btn-primary').focus();
  }
  window.addEventListener('error', (e) => {
    if (!e.error && e.target && e.target !== window) return;   // a missing image or sound, not a crash
    if (/ResizeObserver loop/.test(e.message || '')) return;    // a browser layout warning, not a crash
    showErrorCard(e.error || e.message);
  });
  window.addEventListener('unhandledrejection', (e) => showErrorCard(e.reason));
  window.KG_ERROR = showErrorCard;

  window.KG_SOUND = Sound; // handy for checking sounds from the browser console

  // Sound on/off buttons (top bar in a game, corner of the home page)
  // Sound button, three steps like a phone's ringer: sound and music -> effects only -> silent -> sound and music.
  const soundStep = () => (!Sound.on ? 'off' : Sound.musicOn ? 'on' : 'fx');
  function paintSoundButtons() {
    const step = soundStep();
    document.querySelectorAll('[data-sound-toggle]').forEach(b => {
      b.replaceChildren(icon({ on: 'volume', fx: 'music-off', off: 'volume-off' }[step]));
      b.setAttribute('aria-pressed', String(Sound.on));
      b.dataset.step = step;
      b.setAttribute('aria-label', T('sound.' + step));
      b.title = T('sound.' + step);
    });
  }
  let soundNote = null;
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-sound-toggle]')) return;
    const step = soundStep();
    if (step === 'on') Sound.toggleMusic();                       // -> effects only
    else if (step === 'fx') Sound.toggle();                       // -> silent
    else { Sound.toggle(); if (!Sound.musicOn) Sound.toggleMusic(); }   // -> sound and music
    if (Sound.on) Sound.play('toggle');
    paintSoundButtons();
    // say what the tap did (the icon alone is easy to misread)
    document.querySelectorAll('.toast').forEach(n => n.remove());       // one toast at a time
    soundNote = el('div', { class: 'toast', role: 'status', text: T('sound.now_' + soundStep()) });
    document.body.append(soundNote);
    const n = soundNote;
    setTimeout(() => { n.classList.add('is-out'); setTimeout(() => n.remove(), 200); }, 2200);
  });
  document.addEventListener('DOMContentLoaded', paintSoundButtons);
  if (document.readyState !== 'loading') paintSoundButtons();
  // Browsers only allow vibration after the player has tapped the page; before that the call is refused with a
  // console error, so skip it.
  function buzz(ms) {
    const tapped = !navigator.userActivation || navigator.userActivation.hasBeenActive;
    if (Sound.on && navigator.vibrate && tapped) { try { navigator.vibrate(ms); } catch { /* ignore */ } }
  }

  // ------------------------------------------------------------ API
  function actionId() {
    const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    const b = new Uint8Array(16);
    crypto.getRandomValues(b);
    return Array.from(b, x => abc[x % abc.length]).join('');
  }

  async function api(action, { body = null, query = {} } = {}) {
    const params = new URLSearchParams({ action, ...query });
    const headers = { 'X-KG': '1' };
    const tok = store.get('kg_token');
    if (tok) headers['X-Player-Token'] = tok;
    const opts = { method: body ? 'POST' : 'GET', headers, credentials: 'same-origin' };
    if (body) {
      headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    let data;
    try {
      const res = await fetch('api.php?' + params.toString(), opts);
      data = await res.json();
    } catch {
      const e = new Error(T('err.network'));
      e.code = 'network';
      throw e;
    }
    if (!data.ok) {
      const e = new Error(data.message || T('err.server'));
      e.code = data.error;
      throw e;
    }
    return data;
  }

  async function sayHello(nickname) {
    const j = await api('hello', { body: { nickname } });
    store.set('kg_token', j.token);
    store.set('kg_nick', j.nickname);
    return j;
  }

  function showError(node, msg) {
    node.textContent = msg;
    node.hidden = !msg;
  }

  function busy(btn, on, label) {
    if (!btn) return;
    if (on) { btn.dataset.label = btn.textContent; btn.textContent = label || T('common.wait'); }
    else if (btn.dataset.label) btn.textContent = btn.dataset.label;
    btn.disabled = on;
  }

  // ------------------------------------------------------------ S1 Home
  /**
   * Splash (index.php, once per visit): the logo builds itself while every sound loads, then "Tap to play".
   * Players never have to wait: a tap at any moment goes straight to the menu. The tap is also the gesture
   * that unlocks audio, so the opening tune plays at once from the preloaded file.
   */
  function initSplash() {
    const sp = document.getElementById('splash');
    const root = document.documentElement;
    if (!sp || !root.classList.contains('show-splash')) { document.body.classList.add('home-in'); return; }
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const bar = sp.querySelector('.sp-bar i');
    const started = performance.now();
    let gone = false;
    const ready = () => sp.classList.add('is-ready');
    Sound.preload(p => { if (bar) bar.style.transform = `scaleX(${Math.max(.04, p)})`; })
      .then(() => setTimeout(ready, Math.max(0, 1300 - (performance.now() - started))));
    setTimeout(ready, 3500);                                       // a slow line never holds the menu back
    sp.focus({ preventScroll: true });
    const go = () => {
      if (gone) return;
      gone = true;
      try { sessionStorage.setItem('kg_splash', '1'); } catch { /* private mode */ }
      Sound.welcome();
      const done = () => { root.classList.remove('show-splash'); document.body.classList.add('home-in'); };
      if (calm.matches || !sp.animate) { done(); return; }
      sp.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(1.08)' }],
        { duration: 280, easing: 'cubic-bezier(.4, 0, 1, 1)' }).finished.then(done, done);
      setTimeout(() => document.body.classList.add('home-in'), 120);   // the menu starts building under the fade
    };
    sp.addEventListener('click', go);
  }

  function initHome() {
    initSplash();
    const form = $('#create-form');
    const nick = $('#nick');
    const err = $('#create-error');
    nick.value = store.get('kg_nick') || '';

    const last = store.get('kg_last_room');
    if (last && /^[A-Z2-9]{6}$/.test(last)) {
      const p = $('#last-room');
      p.append(T('home.last_room') + ' ', el('a', { class: 'btn btn-ghost btn-sm', href: 'room.php?r=' + last, text: T('home.open', { code: last }) }));
      p.hidden = false;
    }

    // Pick a game -> its set-up sheet slides up (options, rules, play buttons).
    const sheet = $('#game-sheet');
    const gameInput = $('#game-input');
    const syncGame = () => {
      const game = gameInput.value;
      form.querySelectorAll('[data-for]').forEach(n => { n.hidden = n.dataset.for !== game; });
    };
    let opener = null;
    function openSheet(tile) {
      opener = tile;
      gameInput.value = tile.dataset.game;
      syncGame();
      showError(err, '');
      $('#gs-title').textContent = tile.querySelector('.gt-name').textContent;
      $('#gs-icon').replaceChildren(tile.querySelector('.gt-icon svg').cloneNode(true));
      sheet.className = 'game-sheet gt-' + tile.dataset.game;
      Sound.play('sheet-open');
      if (sheet.showModal) sheet.showModal(); else sheet.setAttribute('open', '');
      if (!calmHome.matches && sheet.animate) {
        sheet.animate([{ transform: 'translateY(40px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2, .8, .2, 1)' });
      }
      (nick.value.trim() ? sheet.querySelector('button[type=submit]') : nick).focus();
    }
    function closeSheet() {
      if (sheet.close) sheet.close(); else sheet.removeAttribute('open');
    }
    const calmHome = window.matchMedia('(prefers-reduced-motion: reduce)');
    form.querySelectorAll('.game-tile').forEach(t => t.addEventListener('click', () => openSheet(t)));
    sheet.querySelector('[data-close]').addEventListener('click', closeSheet);
    sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); });   // tap on the dimmed backdrop
    sheet.addEventListener('close', () => { Sound.play('sheet-close'); opener?.focus({ preventScroll: true }); });
    syncGame();

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      showError(err, '');
      const name = nick.value.trim();
      if (!name) { showError(err, T('form.need_nick')); nick.focus(); return; }
      const btn = form.querySelector('button[type=submit]');
      busy(btn, true, T('home.creating'));
      try {
        await sayHello(name);
        const fd = new FormData(form);
        const game = fd.get('game');
        const opts = {
          kallan_police: [4, fd.get('kp_rounds')],
          rummy: [fd.get('rm_players'), fd.get('rm_deals')],
          kazhutha: [fd.get('kz_players'), fd.get('kz_rounds')],
          thaayam: [fd.get('th_players'), fd.get('th_games')],
          ludo: [fd.get('ld_players'), fd.get('ld_games')],
        }[game];
        const body = { game, max_players: Number(opts[0]), rounds: Number(opts[1]) };
        if (game === 'ludo') body.pawns = Number(fd.get('ld_pawns'));
        const j = await api('room_create', { body });
        store.set('kg_last_room', j.code);
        location.href = 'room.php?r=' + j.code;
      } catch (ex) {
        showError(err, errText(ex));
        busy(btn, false);
      }
    });

    $('#quick-btn').addEventListener('click', async (e) => {
      showError(err, '');
      const name = nick.value.trim();
      if (!name) { showError(err, T('form.need_nick')); nick.focus(); return; }
      const btn = e.currentTarget;
      busy(btn, true, T('home.finding'));
      try {
        await sayHello(name);
        const j = await api('quick_match', { body: { game: new FormData(form).get('game') } });
        store.set('kg_last_room', j.code);
        location.href = 'room.php?r=' + j.code;
      } catch (ex) {
        showError(err, errText(ex));
        busy(btn, false);
      }
    });
  }

  // ------------------------------------------------------------ S2 Join
  function initJoin() {
    const form = $('#join-form');
    if (!form) return;
    const code = document.body.dataset.code;
    const nick = $('#nick');
    const err = $('#join-error');
    nick.value = store.get('kg_nick') || '';

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      showError(err, '');
      const name = nick.value.trim();
      if (!name) { showError(err, T('form.need_nick')); nick.focus(); return; }
      const btn = form.querySelector('button[type=submit]');
      busy(btn, true, T('join.joining'));
      try {
        await sayHello(name);
        await api('room_join', { body: { code } });
        store.set('kg_last_room', code);
        location.href = 'room.php?r=' + code;
      } catch (ex) {
        showError(err, errText(ex));
        busy(btn, false);
      }
    });
  }

  // ------------------------------------------------------------ cards (shared by chat lines and the rummy table)
  const RANKS = 'A23456789TJQK';
  const SUIT = { S: '♠', H: '♥', D: '♦', C: '♣' };
  const rankNum = c => RANKS.indexOf(c[0]) + 1;
  const rankLabel = r => (r === 'T' ? '10' : r);
  const isJoker = (c, w) => c[0] === 'X' || c[0] === w;
  const cardName = c => (c[0] === 'X' ? T('rm.the_joker') : `${rankLabel(c[0])}${SUIT[c[1]]}`);

  /** System chat lines arrive as {k, p}; render them in this player's language. */
  function systemText(body) {
    let m;
    try { m = JSON.parse(body); } catch { return body; }
    if (!m || typeof m.k !== 'string') return body;
    const p = { ...(m.p || {}) };
    let prefix = '';
    if (m.k === 'sys.rm_deal') { p.cut = cardName(String(p.cut)); p.rank = rankLabel(String(p.rank)); }
    if (m.k === 'sys.rm_wrong') p.reason = T('reason.' + p.reason);
    if (p.auto) prefix = T('sys.kp_auto') + ' ';
    if (p.why) prefix = T('sys.rm_why_' + p.why) + ' ';
    return prefix + T(m.k, p);
  }

  // ------------------------------------------------------------ voice chat / group call
  // Sound goes phone to phone (WebRTC, one connection per pair). The server only passes the short
  // connection messages along through the normal poll, so no extra server or WebSocket is needed.
  // Players are addressed by seat. Rule for who calls whom: someone who joins calls everyone already in;
  // after that, if a connection drops or never comes up, the lower seat calls again.
  function makeVoice({ code, bar, api, toast, nameOf, pollNow }) {
    const V = {
      on: false, busy: false, seat: null, ice: [], stream: null, muted: false,
      members: [], peers: new Map(), firstSeen: new Map(), mutedForMe: new Set(),
      queue: Promise.resolve(), actx: null, meter: null, levels: new Map(), needTap: false, sig: '',
      wantOn: false, rejoins: [], micFixing: false, failTold: new Set(),
    };
    const supported = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.RTCPeerConnection);
    const send = (to, kind, sdp) => api('voice_signal', { body: { code, to, kind, sdp } }).catch(() => {});

    // ---- one connection per other player
    function closePeer(seat) {
      const p = V.peers.get(seat);
      if (!p) return;
      clearTimeout(p.timer);
      try { p.pc.close(); } catch { /* already closed */ }
      p.audio.srcObject = null;
      p.audio.remove();
      if (p.src) try { p.src.disconnect(); } catch { /* ignore */ }
      V.peers.delete(seat);
      V.levels.delete(seat);
    }

    function newPeer(seat) {
      const tries = V.peers.get(seat)?.tries || 0;
      const since = V.peers.get(seat)?.since || Date.now();
      closePeer(seat);
      const pc = new RTCPeerConnection({ iceServers: V.ice });
      const audio = el('audio', { autoplay: true, playsinline: true, hidden: true });
      audio.muted = V.mutedForMe.has(seat);
      document.body.append(audio);
      const p = { pc, audio, seat, state: 'connecting', tries, timer: null, src: null, since };
      V.stream.getTracks().forEach(t => pc.addTrack(t, V.stream));
      pc.ontrack = (e) => {
        const st = e.streams[0] || new MediaStream([e.track]);
        if (audio.srcObject !== st) {
          audio.srcObject = st;
          audio.play().catch(() => { V.needTap = true; paint(); });
          meterAdd(seat, st, p);
        }
      };
      pc.onconnectionstatechange = () => {
        const s = pc.connectionState;
        if (s === 'connected') { p.state = 'connected'; p.tries = 0; p.since = Date.now(); clearTimeout(p.timer); }
        else if (s === 'failed') { p.state = 'failed'; retryLater(seat, 1500); }
        else if (s === 'disconnected') { p.state = 'connecting'; retryLater(seat, 8000); }
        paint();
      };
      V.peers.set(seat, p);
      retryLater(seat, 20000); // never came up: try again
      return p;
    }

    /** Only the lower seat calls again, so the two phones never call each other at the same time. */
    function retryLater(seat, ms) {
      const p = V.peers.get(seat);
      if (!p) return;
      clearTimeout(p.timer);
      p.timer = setTimeout(() => {
        const q = V.peers.get(seat);
        if (!V.on || !q || q.pc.connectionState === 'connected') return;
        if (V.seat < seat) { q.tries++; call(seat); }
        else retryLater(seat, 30000);   // the lower seat calls; keep checking so the chip stays honest
      }, p.tries >= 6 ? Math.max(ms, 30000) : ms);
    }

    /** Wait until the phone has found its network addresses, so one message carries everything. */
    function gathered(pc, ms = 2500) {
      if (pc.iceGatheringState === 'complete') return Promise.resolve();
      return new Promise((res) => {
        const done = () => { clearTimeout(t); pc.removeEventListener('icegatheringstatechange', check); res(); };
        const check = () => { if (pc.iceGatheringState === 'complete') done(); };
        const t = setTimeout(done, ms);
        pc.addEventListener('icegatheringstatechange', check);
      });
    }

    function call(seat) {
      V.queue = V.queue.then(async () => {
        if (!V.on) return;
        const p = newPeer(seat);
        await p.pc.setLocalDescription(await p.pc.createOffer());
        await gathered(p.pc);
        if (V.peers.get(seat) === p) await send(seat, 'offer', p.pc.localDescription.sdp);
      }).catch(() => {});
      pollNow();
    }

    function onSignal(s) {
      V.queue = V.queue.then(async () => {
        if (!V.on) return;
        const old = V.peers.get(s.from);
        if (s.kind === 'bye') { closePeer(s.from); return; }
        if (s.kind === 'answer') {
          if (old && old.pc.signalingState === 'have-local-offer') await old.pc.setRemoteDescription({ type: 'answer', sdp: s.sdp });
          return;
        }
        // an offer. If we both called at once, the lower seat's call wins.
        if (old && old.pc.signalingState === 'have-local-offer' && V.seat < s.from) return;
        const p = newPeer(s.from);
        await p.pc.setRemoteDescription({ type: 'offer', sdp: s.sdp });
        await p.pc.setLocalDescription(await p.pc.createAnswer());
        await gathered(p.pc);
        if (V.peers.get(s.from) === p) await send(s.from, 'answer', p.pc.localDescription.sdp);
      }).catch(() => {});
    }

    // ---- who is talking: a small level meter per voice
    function meterAdd(seat, stream, p) {
      if (!V.actx) return;
      try {
        const src = V.actx.createMediaStreamSource(stream);
        const an = V.actx.createAnalyser();
        an.fftSize = 512;
        src.connect(an);
        if (p) p.src = src;
        V.levels.set(seat, { an, buf: new Uint8Array(an.fftSize), on: false });
      } catch { /* no meter, voice still works */ }
    }
    function meterTick() {
      for (const [seat, m] of V.levels) {
        m.an.getByteTimeDomainData(m.buf);
        let sum = 0;
        for (const x of m.buf) sum += (x - 128) * (x - 128);
        const loud = Math.sqrt(sum / m.buf.length) > 6 && !(seat === V.seat && V.muted);
        if (loud !== m.on) {
          m.on = loud;
          bar.querySelector(`[data-vseat="${seat}"]`)?.classList.toggle('is-speaking', loud);
        }
      }
    }

    // ---- the microphone stops by itself (a phone call took it, a headset was plugged in, the phone put the page to
    // sleep): get it again and swap it into every connection, so the others hear us again without a new call
    const micOpts = { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false };
    function watchMic(stream) {
      stream.getAudioTracks().forEach(t => t.addEventListener('ended', () => { if (V.on && V.stream === stream) fixMic(); }));
    }
    async function fixMic() {
      if (V.micFixing || !V.on) return;
      if (document.hidden) { V.micLost = true; return; }   // phones only give the mic to a page on screen
      V.micFixing = true;
      V.micLost = false;
      try {
        const fresh = await navigator.mediaDevices.getUserMedia(micOpts);
        if (!V.on) { fresh.getTracks().forEach(t => t.stop()); return; }
        const track = fresh.getAudioTracks()[0];
        track.enabled = !V.muted;
        for (const p of V.peers.values()) {
          const sender = p.pc.getSenders().find(x => x.track === null || x.track.kind === 'audio');
          if (sender) await sender.replaceTrack(track).catch(() => {});
        }
        if (V.stream) V.stream.getTracks().forEach(t => t.stop());
        V.stream = fresh;
        watchMic(fresh);
        V.levels.delete(V.seat);
        meterAdd(V.seat, fresh, null);
        toast(T('voice.mic_back'));
      } catch {
        V.micLost = true;
        toast(T('voice.mic_lost'));
      } finally {
        V.micFixing = false;
        paint(true);
      }
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || !V.on) return;
      if (V.micLost || (V.stream && V.stream.getAudioTracks().some(t => t.readyState === 'ended'))) fixMic();
    });

    // ---- join / leave / mute
    async function join(btn, again) {
      if (V.on || V.busy) return;
      if (!supported) { toast(T('voice.unsupported')); return; }
      V.busy = true;
      paint(true);
      try {
        V.stream = await navigator.mediaDevices.getUserMedia(micOpts);
        watchMic(V.stream);
      } catch (ex) {
        V.busy = false;
        if (again) V.wantOn = false;
        paint(true);
        toast(T(ex && ex.name === 'NotFoundError' ? 'voice.no_mic' : 'voice.mic_blocked'));
        return;
      }
      const keepMuted = again ? V.muted : false;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC && !V.actx) V.actx = new AC();
        if (V.actx && V.actx.state === 'suspended') V.actx.resume();
        const j = await api('voice_join', { body: { code, muted: keepMuted } });
        V.on = true;
        V.wantOn = true;
        Sound.duck('call', 0.45);                 // voices come first in a call
        V.seat = j.seat;
        V.ice = j.ice_servers;
        V.muted = keepMuted;
        V.stream.getAudioTracks().forEach(t => { t.enabled = !keepMuted; });
        V.members = j.members;
        meterAdd(V.seat, V.stream, null);
        V.meter = setInterval(meterTick, 150);
        j.members.filter(m => m.seat !== V.seat).forEach(m => call(m.seat));
        toast(T(again ? 'voice.rejoined' : 'voice.joined'));
      } catch (ex) {
        stopLocal();
        toast(errText(ex));
      } finally {
        V.busy = false;
        paint(true);
        if (btn) bar.querySelector('[data-voice-mute]')?.focus();
      }
    }

    function stopLocal() {
      for (const seat of [...V.peers.keys()]) closePeer(seat);
      if (V.stream) V.stream.getTracks().forEach(t => t.stop());
      V.stream = null;
      clearInterval(V.meter);
      V.levels.clear();
      V.on = false;
      Sound.duck('call', 1);
      V.needTap = false;
      V.micLost = false;
    }

    async function leave() {
      V.wantOn = false;
      stopLocal();
      paint(true);
      try { await api('voice_leave', { body: { code } }); } catch { /* the server drops us after a while anyway */ }
      pollNow();
    }

    function setMute(m) {
      V.muted = m;
      if (V.stream) V.stream.getAudioTracks().forEach(t => { t.enabled = !m; });
      api('voice_mute', { body: { code, muted: m } }).catch(() => {});
      const me = V.members.find(x => x.seat === V.seat);
      if (me) me.muted = m;
      paint(true);
    }

    function toggleForMe(seat) {
      if (V.mutedForMe.has(seat)) V.mutedForMe.delete(seat); else V.mutedForMe.add(seat);
      const p = V.peers.get(seat);
      if (p) p.audio.muted = V.mutedForMe.has(seat);
      paint(true);
    }

    function tapToHear() {
      V.needTap = false;
      for (const p of V.peers.values()) p.audio.play().catch(() => {});
      if (V.actx && V.actx.state === 'suspended') V.actx.resume();
      paint(true);
    }

    // ---- every poll
    function onPoll(v) {
      if (!v) { bar.hidden = true; if (V.on) stopLocal(); return; }
      bar.hidden = false;
      V.members = v.members;
      if (V.on && !v.in_call && !V.busy) {
        // the server dropped us (the phone was away too long): hang up cleanly, then come back by ourselves
        stopLocal();
        V.rejoinAt = 0;
      }
      if (!V.on && V.wantOn && !v.in_call && !V.busy && !document.hidden) {
        const now = Date.now();
        V.rejoins = V.rejoins.filter(t => now - t < 300000);
        if (V.rejoins.length < 3) { V.rejoins.push(now); join(null, true); }
        else { V.wantOn = false; toast(T('voice.dropped')); }
      }
      if (V.on) {
        v.signals.forEach(onSignal);
        const here = new Set(v.members.map(m => m.seat));
        for (const seat of [...V.peers.keys()]) if (!here.has(seat)) closePeer(seat);
        const now = Date.now();
        for (const m of v.members) {
          if (m.seat === V.seat) continue;
          if (!V.firstSeen.has(m.seat)) V.firstSeen.set(m.seat, now);
          // someone is in the call but we never connected (their call got lost): the lower seat calls
          if (!V.peers.has(m.seat) && V.seat < m.seat && now - V.firstSeen.get(m.seat) > 6000) call(m.seat);
        }
        for (const seat of [...V.firstSeen.keys()]) if (!here.has(seat)) V.firstSeen.delete(seat);
      }
      paint();
    }

    /** Poll faster while phones are still connecting. */
    function fast() {
      if (V.busy) return true;
      if (!V.on) return false;
      for (const p of V.peers.values()) if (p.pc.connectionState !== 'connected') return true;
      return false;
    }

    // ---- the bar under the top bar
    function paint(force) {
      const others = V.members.filter(m => m.seat !== V.seat);
      const state = s => {
        const p = V.peers.get(s);
        if (p && p.pc.connectionState === 'connected') return 'ok';
        const from = p ? p.since : (V.firstSeen.get(s) ?? Infinity);
        return Date.now() - from > 60000 ? 'fail' : 'wait';
      };
      const sig = JSON.stringify([V.on, V.busy, V.muted, V.needTap, V.micLost, [...V.mutedForMe],
        V.members.map(m => [m.seat, m.muted, nameOf(m.seat), V.on ? state(m.seat) : ''])]);
      if (!force && sig === V.sig) return;
      V.sig = sig;
      const hadFocus = bar.contains(document.activeElement) && document.activeElement.dataset.vkey;
      const chip = (m) => {
        const me = m.seat === V.seat;
        const name = me ? T('voice.you') : nameOf(m.seat);
        const forMe = V.mutedForMe.has(m.seat);
        const st = V.on && !me ? state(m.seat) : 'ok';
        const wait = st === 'wait', failed = st === 'fail';
        const label = me ? name : T(forMe ? 'voice.unmute_for_me' : 'voice.mute_for_me', { name });
        return el(me || !V.on ? 'span' : 'button', {
          class: 'vchip' + (m.muted ? ' is-muted' : '') + (forMe ? ' is-off' : '') + (wait ? ' is-wait' : '') + (failed ? ' is-wait is-fail' : ''),
          'data-vseat': m.seat, 'data-vkey': 'p' + m.seat, type: me || !V.on ? null : 'button',
          title: me || !V.on ? null : label, 'aria-label': me || !V.on ? null : label,
          onclick: me || !V.on ? null : () => (failed ? toast(T('voice.no_route', { name })) : toggleForMe(m.seat)),
        },
        el('span', { class: 'vchip-av', 'aria-hidden': 'true', text: (name || '?').slice(0, 1).toUpperCase() }),
        el('span', { class: 'vchip-name', text: name }),
        m.muted && el('span', { class: 'vchip-ico', title: T('voice.muted') }, icon('mic-off')),
        forMe && el('span', { class: 'vchip-ico' }, icon('ear-off')),
        wait && el('span', { class: 'vchip-ico', title: T('voice.connecting'), text: '…' }),
        failed && el('span', { class: 'vchip-ico vchip-fail', title: T('voice.no_route', { name }) }, icon('info')));
      };
      const kids = [];
      if (!V.on) {
        kids.push(el('button', {
          class: 'btn btn-sm btn-primary vbtn', type: 'button', 'data-vkey': 'join', disabled: V.busy || null,
          onclick: e => join(e.currentTarget),
        }, icon('mic'), T(V.busy ? 'voice.connecting' : 'voice.join')));
        kids.push(others.length
          ? el('span', { class: 'vlist' }, el('span', { class: 'vcount', text: T('voice.in_call', { n: others.length }) }), others.map(chip))
          : el('span', { class: 'vhint muted', text: T('voice.hint') }));
      } else {
        kids.push(el('button', {
          class: 'btn btn-sm vbtn ' + (V.muted ? 'btn-danger vbtn-muted' : 'btn-ghost'), type: 'button',
          'data-voice-mute': '', 'data-vkey': 'mute', 'aria-pressed': String(V.muted),
          'aria-label': T(V.muted ? 'voice.unmute' : 'voice.mute'),
          onclick: () => setMute(!V.muted),
        }, icon(V.muted ? 'mic-off' : 'mic'), T(V.muted ? 'voice.unmute' : 'voice.mute')));
        kids.push(el('span', { class: 'vlist' }, [{ seat: V.seat, muted: V.muted }, ...others].map(chip)));
        if (V.micLost) kids.push(el('button', { class: 'btn btn-sm btn-gold', type: 'button', 'data-vkey': 'mic', onclick: () => fixMic() }, icon('mic'), T('voice.mic_retry')));
        if (V.needTap) kids.push(el('button', { class: 'btn btn-sm btn-gold', type: 'button', 'data-vkey': 'tap', onclick: tapToHear }, icon('headphones'), T('voice.tap_to_hear')));
        kids.push(el('button', {
          class: 'btn btn-sm btn-ghost vbtn-leave', type: 'button', 'data-vkey': 'leave', onclick: leave,
          'aria-label': T('voice.leave'), title: T('voice.leave'),
        }, icon('hang-up'), el('span', { class: 'vleave-text', text: ' ' + T('voice.leave') })));
      }
      bar.replaceChildren(...kids);
      // say once, in words, when a phone can't be reached (a tooltip never shows on a phone)
      for (const m of others) {
        const f = V.on && state(m.seat) === 'fail';
        if (f && !V.failTold.has(m.seat)) { V.failTold.add(m.seat); toast(T('voice.no_route', { name: nameOf(m.seat) })); }
        if (!f) V.failTold.delete(m.seat);
      }
      for (const [seat, m] of V.levels) if (m.on) bar.querySelector(`[data-vseat="${seat}"]`)?.classList.add('is-speaking');
      if (hadFocus) bar.querySelector(`[data-vkey="${hadFocus}"]`)?.focus();
    }

    // leaving the page: hang up so the others don't wait for the timeout
    window.addEventListener('pagehide', () => {
      if (!V.on) return;
      const headers = { 'X-KG': '1', 'Content-Type': 'application/json' };
      const tok = store.get('kg_token');
      if (tok) headers['X-Player-Token'] = tok;
      fetch('api.php?action=voice_leave', { method: 'POST', headers, body: JSON.stringify({ code }), keepalive: true, credentials: 'same-origin' }).catch(() => {});
      stopLocal();
    });

    return { onPoll, fast, paint, leave, get on() { return V.on; } };
  }

  // ------------------------------------------------------------ S3–S7 Room
  const ROLE_PTS = { raja: 1000, manthri: 800, police: 100, kallan: 0 };

  function initRoom() {
    const code = document.body.dataset.code;
    if (!store.get('kg_token')) {
      location.replace('join.php?r=' + code);
      return;
    }
    store.set('kg_last_room', code);

    const S = {
      code, since: 0, v: 0, view: null, away: [],
      deadlineAt: null, inFlight: false, timer: null, failures: 0,
      seenReveals: new Set(), tickedZero: false, lastTick: null, firstLoad: true,
    };
    const stage = $('#stage');
    const msgs = $('#msgs');
    const net = $('#net');

    // ---- chat drawer (phones). On wide screens the chat is a side panel and always open.
    const chat = $('#chat');
    const chatToggle = $('#chat-toggle');
    const chatBadge = $('#chat-badge');
    const chatPreview = $('#chat-preview');
    const wide = window.matchMedia('(min-width: 900px)');
    let unread = 0;
    const chatOpen = () => wide.matches || chat.classList.contains('is-open') || document.body.classList.contains('game-min');
    function setChat(open) {
      chat.classList.toggle('is-open', open);
      chatToggle.setAttribute('aria-expanded', String(open || wide.matches));
      chatToggle.setAttribute('aria-label', T(open ? 'chat.close' : 'chat.open'));
      if (open) {
        unread = 0;
        paintBadge();
        msgs.scrollTop = msgs.scrollHeight;
      }
    }
    function paintBadge() {
      chatBadge.hidden = unread === 0;
      chatBadge.textContent = T('chat.new', { n: unread });
    }
    chatToggle.addEventListener('click', () => {
      if (document.body.classList.contains('game-min')) return;
      if (!wide.matches) setChat(!chat.classList.contains('is-open'));
    });
    wide.addEventListener('change', () => setChat(chat.classList.contains('is-open')));
    setChat(false);

    // ---- polling
    function interval() { return Voice.fast() ? 600 : (document.hidden ? 3000 : 1500); }

    function schedule(ms) {
      clearTimeout(S.timer);
      S.timer = setTimeout(poll, ms);
    }

    function pollNow() { if (!S.inFlight) schedule(0); }

    async function poll() {
      if (S.inFlight) return;
      S.inFlight = true;
      try {
        const j = await api('poll', { query: { code: S.code, since: S.since, v: S.v } });
        S.failures = 0;
        net.hidden = true;
        if (j.messages.length) {
          addMessages(j.messages);
          S.since = j.messages[j.messages.length - 1].id;
        }
        Voice.onPoll(j.voice);
        const awayChanged = JSON.stringify(j.away) !== JSON.stringify(S.away);
        S.away = j.away;
        if (j.view) {
          const prev = S.view;
          S.v = j.version;
          S.view = j.view;
          const ms = j.view.room.status === 'waiting' ? j.view.room.autostart_ms : (j.view.round && j.view.round.deadline_ms);
          setupChat(j.view.room.is_public);
          S.deadlineAt = ms == null ? null : performance.now() + ms;
          S.tickedZero = false;
          render();
          if (!S.firstLoad) cue(prev, j.view);
          // the game window pops up when the game starts
          if (minimized && prev && prev.room.status !== 'playing' && j.view.room.status === 'playing') setMin(false, true);
          paintBubble();
        } else if (awayChanged && S.view) {
          render();
        }
        S.firstLoad = false;
      } catch (ex) {
        if (ex.code === 'not_seated' || ex.code === 'no_player') {
          location.replace('join.php?r=' + S.code);
          return;
        }
        if (ex.code === 'not_found') {
          renderGone(T('room.gone'));
          return;
        }
        S.failures++;
        net.hidden = S.failures < 2;
      } finally {
        S.inFlight = false;
      }
      schedule(S.failures ? Math.min(10000, 1500 * 2 ** S.failures) : interval());
    }

    document.addEventListener('visibilitychange', () => { if (!document.hidden) pollNow(); });

    /** Sounds and buzzes for what just changed. */
    function cue(prev, v) {
      const me = v.me.seat;
      const r = v.round;
      const pr = prev && prev.round;
      if (v.room.status === 'finished' && prev && prev.room.status !== 'finished') {
        const rummy = v.room.game === 'rummy' || v.room.game === 'kazhutha'; // fewest points wins
        const best = [...v.players].filter(p => !p.left)
          .sort((a, b) => (rummy ? a.score - b.score : b.score - a.score))[0];
        Sound.play(best && best.seat === me ? 'win' : 'lose');
        if (best && best.seat === me) confetti();
        return;
      }
      if (prev && prev.room.status === 'waiting' && v.room.status === 'playing') {
        Sound.play('start'); buzz(80);
        callout(T('fx.game_on'), 'game-' + v.room.game, 'start');
        // the first turn of the game: this branch returns early, so cue it here (it used to go silent)
        if (r && r.phase === 'turns' && r.turn_seat === me) {
          setTimeout(() => { Sound.play('turn'); buzz(120); }, 900);
          callout(T('fx.your_turn'), 'game-' + v.room.game, 'turn');
        }
        return;
      }
      if (!r) return;
      const newRound = !pr || pr.no !== r.no || (prev && prev.room.status !== v.room.status);
      if (prev && pr && newRound && v.room.status === 'playing' && v.room.rounds_total > 1) {
        callout(T(UNIT_KEY[v.room.game] || 'room.round_of', { n: v.room.current_round, total: v.room.rounds_total }), 'game-' + v.room.game, 'round');
      }
      if (v.room.game === 'kallan_police') {
        if (newRound && calm.matches) Sound.play('chit');         // with motion, each chit sounds as it lands (dealChits)
        if (r.phase === 'guess' && r.police_seat === me && (newRound || pr.phase !== 'guess')) {
          setTimeout(() => Sound.play('turn'), 300);
          buzz(120);
          callout(T('fx.your_turn'), 'role-police', 'turn');
        }
        if (r.phase === 'scored' && pr && pr.phase === 'guess') Sound.play(r.guess && r.guess.correct ? 'caught' : 'bad');
      } else if (v.room.game === 'kazhutha' || v.room.game === 'thaayam' || v.room.game === 'ludo') {
        const kz = v.room.game === 'kazhutha';
        if (r.phase === 'scored' && (!pr || pr.phase !== 'scored')) {
          const lost = kz ? r.donkey === me : r.winner !== me;
          Sound.play(lost ? 'lose' : 'win');
          if (!lost && !kz) confetti();
          return;
        }
        const myTurn = r.phase === 'turns' && r.turn_seat === me && (kz || r.stage === 'roll');
        const wasMyTurn = pr && !newRound && pr.phase === 'turns' && pr.turn_seat === me && (kz || pr.stage === 'roll');
        const lastChanged = pr && JSON.stringify(pr.last) !== JSON.stringify(r.last);
        // what just happened first (another player's card; your own already sounded on your tap: no echo),
        // then "your turn" a beat later so the two never mask each other
        let moved = false;
        if (kz && lastChanged && r.last && r.last.type === 'cut') { Sound.play('bad'); moved = true; }
        else if (kz && (lastChanged || (pr && !newRound && pr.trick.length !== r.trick.length)) && pr.turn_seat !== me) { Sound.play('play'); moved = true; }
        if (myTurn && !wasMyTurn) {
          setTimeout(() => { Sound.play('turn'); buzz(120); }, moved ? 350 : 0);
          callout(T('fx.your_turn'), 'game-' + v.room.game, 'turn');
        } else if (newRound && calm.matches) Sound.play('deal');   // with motion, the deal or board build-in has its own sounds
      } else {
        if (r.phase === 'scored' && (!pr || pr.phase !== 'scored')) {
          Sound.play(r.result && r.result.winner_seat === me ? 'win' : 'lose');
          if (r.result && r.result.winner_seat === me) confetti();
          return;
        }
        const myTurn = r.phase === 'turns' && r.turn_seat === me && !r.my_out;
        const wasMyTurn = pr && pr.phase === 'turns' && pr.turn_seat === me && !newRound;
        // another player drew or threw (your own moves sounded on your tap: no echo), then "your turn" a beat later
        let moved = false;
        if (pr && !newRound && pr.turn_seat !== me && (pr.discard_count !== r.discard_count || pr.stock_count !== r.stock_count)) {
          Sound.play(r.discard_count > pr.discard_count ? 'play' : 'draw');
          moved = true;
        }
        if (myTurn && !wasMyTurn) {
          setTimeout(() => { Sound.play('turn'); buzz(120); }, moved ? 350 : 0);
          callout(T('fx.your_turn'), 'game-' + v.room.game, 'turn');
        } else if (newRound && calm.matches) Sound.play('deal');   // with motion, the deal sounds card by card (dealFrom)
      }
    }

    // ---- countdown (server sends ms remaining, so phone clocks don't matter)
    function secsLeft() {
      return S.deadlineAt == null ? '' : Math.max(0, Math.ceil((S.deadlineAt - performance.now()) / 1000)) + 's';
    }
    function myClock() {
      const v = S.view;
      const r = v && v.round;
      if (!r || v.room.status !== 'playing') return false;
      if (v.room.game === 'rummy') return r.phase === 'turns' && r.turn_seat === v.me.seat && !r.my_out;
      if (v.room.game === 'ludo') return r.phase === 'turns' && r.turn_seat === v.me.seat;
      return r.phase === 'guess' && r.police_seat === v.me.seat;
    }
    setInterval(() => {
      if (minimized) paintBubble();
      if (S.deadlineAt == null) return;
      const left = secsLeft();
      document.querySelectorAll('[data-countdown]').forEach(n => {
        n.textContent = left;
        n.classList.toggle('is-low', parseInt(left, 10) <= 5);
      });
      const n = parseInt(left, 10);
      if (n <= 5 && n > 0 && left !== S.lastTick && myClock()) Sound.play('tick');
      S.lastTick = left;
      if (left === '0s' && !S.tickedZero) { S.tickedZero = true; pollNow(); }
    }, 250);
    const timer = () => el('b', { class: 'countdown', 'data-countdown': true, text: secsLeft() });

    // ---- minimise the game: the room becomes the group (chat + voice), the game waits in a round button
    // on the left edge that shows the seconds left and lights up when it is your turn. Tap it to open the game.
    const minKey = 'kg_min_' + S.code;
    const minBtn = $('#min-btn');
    const bubble = el('button', { class: 'game-bubble', type: 'button', hidden: true },
      el('span', { class: 'gb-icon', 'aria-hidden': 'true' }),
      el('span', { class: 'gb-secs', 'aria-hidden': 'true' }),
      el('span', { class: 'gb-label', 'aria-hidden': 'true' }));
    document.body.append(bubble);
    let minimized = false;
    try { minimized = sessionStorage.getItem(minKey) === '1'; } catch { /* private mode */ }

    function isMyTurn(v) {
      const r = v && v.round;
      if (!r || v.room.status !== 'playing' || r.phase === 'scored') return false;
      const me = v.me.seat;
      if (v.room.game === 'kallan_police') return r.phase === 'guess' && r.police_seat === me;
      if (v.room.game === 'rummy') return r.phase === 'turns' && r.turn_seat === me && !r.my_out;
      return r.phase === 'turns' && r.turn_seat === me;
    }

    // A phone held sideways: the room is laid out for an upright phone (the board would sit under the chat), so a card
    // asks to turn it. Reads the screen's own orientation, not the window shape: the keyboard opening in portrait
    // makes the window wider than tall and must not trigger it. The game keeps running on the server meanwhile.
    (function turnPhone() {
      const coarse = window.matchMedia('(pointer: coarse)');
      let card = null;
      const check = () => {
        const type = screen.orientation ? screen.orientation.type : (Math.abs(window.orientation || 0) === 90 ? 'landscape' : 'portrait');
        const sideways = coarse.matches && type.startsWith('landscape') && Math.min(screen.width, screen.height) < 520;
        document.body.classList.toggle('is-sideways', sideways);
        if (sideways && !card) {
          card = el('div', { class: 'turn-card', role: 'alertdialog', 'aria-live': 'assertive' },
            icon('phone-turn', 'turn-ico'), el('strong', { text: T('room.turn_phone') }), el('span', { class: 'muted', text: T('room.turn_phone_sub') }));
          document.body.append(card);
        } else if (!sideways && card) { card.remove(); card = null; }
      };
      (screen.orientation || window).addEventListener('change', check);
      window.addEventListener('orientationchange', check);
      check();
    })();

    let chatWasOpen = false;   // phone chat drawer state before minimising, restored when the game opens again
    function setMin(m, quiet) {
      if (m && !minimized) chatWasOpen = chat.classList.contains('is-open');
      const was = minimized;
      minimized = m;
      if (!quiet && was !== m) Sound.play(m ? 'minimize' : 'maximize');
      Sound.duck('min', m ? 0.5 : 1);             // chatting: the game music steps back
      try { sessionStorage.setItem(minKey, m ? '1' : '0'); } catch { /* private mode */ }
      // the game window shrinks into the round button, and grows back out of it
      const animate = !quiet && was !== m && stage.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const toBubble = [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translate(-42%, 6%) scale(.25)', borderRadius: '50%' }];
      const apply = () => {
        document.body.classList.toggle('game-min', minimized);
        bubble.hidden = !minimized;
        if (animate && !minimized) stage.animate([...toBubble].reverse(), { duration: 260, easing: 'cubic-bezier(.2, .8, .2, 1)' });
      };
      if (animate && m) stage.animate(toBubble, { duration: 200, easing: 'ease-in' }).finished.then(apply, apply);
      else apply();
      minBtn.setAttribute('aria-label', T(m ? 'gw.open' : 'gw.minimize'));
      minBtn.title = T(m ? 'gw.open' : 'gw.minimize');
      minBtn.replaceChildren(icon(m ? 'maximize' : 'minimize'));
      setChat(m || chatWasOpen);
      if (m) chatToggle.setAttribute('aria-label', T('chat.title'));   // not a toggle while it fills the screen
      paintBubble();
      if (m && !quiet) {
        if (!store.get('kg_min_seen')) { store.set('kg_min_seen', '1'); toast(T('gw.hint')); }
        $('#chat-input')?.focus({ preventScroll: true });
      }
      if (!m && !quiet) stage.scrollIntoView({ block: 'start' });
    }
    minBtn.addEventListener('click', () => setMin(!minimized));

    function paintBubble() {
      if (!minimized || !S.view) return;
      const v = S.view;
      const mine = isMyTurn(v);
      const left = S.deadlineAt == null ? null : Math.max(0, Math.ceil((S.deadlineAt - performance.now()) / 1000));
      let label = '';
      let secs = '';
      if (v.room.status === 'waiting') {
        const joined = v.players.filter(p => !p.left).length;
        secs = `${joined}/${v.room.max_players}`;
        label = T('gw.waiting');
      } else if (v.room.status === 'playing') {
        secs = left == null ? '' : String(left);
        const r = v.round;
        if (mine) label = T('gw.your_turn');
        else if (!r || r.phase === 'scored') label = T('gw.over');          // results pause between rounds
        else if (r.phase === 'turns' && r.turn_seat != null) label = nameOf(r.turn_seat);
        else if (r.phase === 'guess' && r.police_seat != null) label = nameOf(r.police_seat);
      } else {                                                              // finished, abandoned
        secs = v.room.status === 'finished' ? '★' : '';
        label = T(v.room.status === 'finished' ? 'gw.over' : 'gw.closed');
      }
      const gIcon = bubble.querySelector('.gb-icon');
      if (gIcon.dataset.game !== v.room.game) { gIcon.dataset.game = v.room.game; gIcon.replaceChildren(icon('game-' + v.room.game)); }
      bubble.dataset.game = v.room.game;
      bubble.querySelector('.gb-secs').textContent = secs;
      bubble.querySelector('.gb-label').textContent = label;
      bubble.classList.toggle('is-mine', mine);
      bubble.classList.toggle('is-urgent', mine && left != null && left <= 5);
      bubble.setAttribute('aria-label', T('gw.bubble', {
        game: T('game.' + v.room.game), status: label + (secs && /^\d+$/.test(secs) ? ` ${secs}s` : ''),
      }));
    }

    // drag the button up or down the left edge; a tap (no drag) opens the game
    (() => {
      let startY = 0; let startTop = 0; let dragged = false; let down = false;
      const saved = parseFloat(store.get('kg_bubble_top'));
      if (saved >= 0 && saved <= 100) bubble.style.top = saved + '%';
      bubble.addEventListener('pointerdown', (e) => {
        down = true; dragged = false; startY = e.clientY; startTop = bubble.getBoundingClientRect().top;
        try { bubble.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      });
      bubble.addEventListener('pointermove', (e) => {
        if (!down) return;
        const dy = e.clientY - startY;
        if (!dragged && Math.abs(dy) < 8) return;
        dragged = true;
        const h = bubble.offsetHeight;
        const top = Math.min(window.innerHeight - h - 8, Math.max(8, startTop + dy));
        bubble.style.top = (top / window.innerHeight * 100).toFixed(1) + '%';
      });
      const endDrag = () => {
        if (!down) return;
        down = false;
        if (dragged) store.set('kg_bubble_top', parseFloat(bubble.style.top));
      };
      bubble.addEventListener('pointerup', endDrag);
      bubble.addEventListener('pointercancel', endDrag);       // e.g. a system gesture or context menu
      bubble.addEventListener('lostpointercapture', endDrag);
      bubble.addEventListener('click', (e) => {
        if (dragged) { e.preventDefault(); dragged = false; return; }
        setMin(false);
      });
    })();

    // ---- actions
    async function act(action, body, btn) {
      // the sound answers the press at once, not after the network round trip; a refusal adds 'denied'
      if (action === 'th_roll' || action === 'ld_roll') Sound.play('dice');
      else if (action === 'rummy_draw') Sound.play('draw');
      else if (action === 'rummy_discard' || action === 'kz_play') Sound.play('play');
      busy(btn, true);
      try {
        await api(action, { body: { code: S.code, action_id: actionId(), ...body } });
        pollNow();
      } catch (ex) {
        denied(btn);
        toast(errText(ex));
        busy(btn, false);
      }
    }

    /** A refused action: the denied sound and a small head-shake on the button. */
    function denied(btn) {
      Sound.play('denied');
      if (btn && btn.animate && !calm.matches) {
        btn.animate([{ transform: 'none' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' },
          { transform: 'translateX(-3px)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
      }
    }

    $('#leave-btn').addEventListener('click', async () => {
      const playing = S.view && S.view.room.status === 'playing';
      if (!confirm(T(playing ? 'room.leave_q_playing' : 'room.leave_q'))) return;
      if (Voice.on) await Voice.leave();
      try { await api('room_leave', { body: { code: S.code } }); } catch { /* leave anyway */ }
      location.href = 'index.php';
    });

    // ---- chat
    const chatForm = $('#chat-form');
    const chatInput = $('#chat-input');
    async function sendChat(text) {
      try {
        await api('chat', { body: { code: S.code, body: text, action_id: actionId() } });
        Sound.play('msg-out');
        pollNow();
        return true;
      } catch (ex) {
        toast(errText(ex));
        return false;
      }
    }
    chatForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = chatInput.value.trim();
      if (!text) return;
      chatInput.value = '';
      if (!(await sendChat(text))) chatInput.value = text;
    });
    document.querySelectorAll('[data-emoji]').forEach(b =>
      b.addEventListener('click', () => sendChat(b.dataset.emoji)));

    // Strangers at an open table can only send ready-made phrases (each phone shows them in its own language).
    let chatMode = null;
    function setupChat(isPublic) {
      const mode = isPublic ? 'quick' : 'free';
      if (mode === chatMode) return;
      chatMode = mode;
      chatForm.hidden = isPublic;
      let row = $('#quick-row');
      if (isPublic && !row) {
        row = el('div', { id: 'quick-row', class: 'quick-row', role: 'group', 'aria-label': T('chat.quick_only') },
          el('span', { class: 'quick-note muted', text: T('chat.quick_only') }),
          ['qc.hi', 'qc.gl', 'qc.nice', 'qc.wp', 'qc.hurry', 'qc.oops', 'qc.thanks', 'qc.gg'].map(k =>
            el('button', { class: 'btn btn-sm btn-ghost', type: 'button', onclick: () => sendChat(k) }, T(k))));
        chatForm.before(row);
      }
      if (row) row.hidden = !isPublic;
    }

    function addMessages(list) {
      const nearBottom = msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 80;
      let fromOthers = 0;
      let preview = '';
      for (const m of list) {
        if (m.kind === 'system') {
          const text = systemText(m.body);
          msgs.append(el('li', { class: 'msg msg-sys' + (S.since > 0 ? ' msg-in' : '') }, text));
          preview = text;
        } else {
          const t = new Date(m.at);
          const time = isNaN(t) ? '' : t.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          const who = m.mine ? T('chat.you') : (m.name || T('chat.someone'));
          const body = m.kind === 'emoji' && m.body.startsWith('qc.') ? T(m.body) : m.body;
          msgs.append(el('li', { class: 'msg' + (m.mine ? ' msg-me' : '') + (S.since > 0 ? ' msg-in' : '') },
            el('span', { class: 'msg-who', text: who }),
            el('span', { class: 'msg-body', text: body }),
            el('time', { class: 'msg-time', text: time })));
          preview = `${who}: ${body}`;
          if (!m.mine) fromOthers++;
        }
      }
      while (msgs.children.length > 200) msgs.firstElementChild.remove();
      if (nearBottom || S.since === 0) msgs.scrollTop = msgs.scrollHeight;
      chatPreview.textContent = preview;
      if (S.since > 0 && fromOthers) {
        Sound.play('chat');
        if (!chatOpen()) { unread += fromOthers; paintBadge(); }
      }
    }

    function toast(text) {
      // one toast at a time (the newest wins); it fades out instead of vanishing
      document.querySelectorAll('.toast').forEach(n => n.remove());
      const t = el('div', { class: 'toast', role: 'status', text });
      document.body.append(t);
      setTimeout(() => { t.classList.add('is-out'); setTimeout(() => t.remove(), 200); }, 3500);
    }

    // the voice bar sticks under the top bar; on wide screens the chat panel sits below both
    if (window.ResizeObserver) {
      const rootStyle = document.documentElement.style;
      // set the heights on the next frame: changing layout inside the observer's own callback makes Chrome
      // report a harmless "ResizeObserver loop" error
      let roFrame = 0;
      const ro = new ResizeObserver(() => {
        cancelAnimationFrame(roFrame);
        roFrame = requestAnimationFrame(() => {
          rootStyle.setProperty('--topbar-h', $('.topbar').offsetHeight + 'px');
          rootStyle.setProperty('--voice-h', ($('#voice').hidden ? 0 : $('#voice').offsetHeight) + 'px');
        });
      });
      [document.body, $('.topbar'), $('#voice')].forEach(n => ro.observe(n));
    }
    const Voice = makeVoice({
      code: S.code, bar: $('#voice'), api, toast, pollNow,
      nameOf: seat => (S.view ? nameOf(seat) : ''),
    });

    // ---- rendering
    function nameOf(seat) {
      const p = S.view.players.find(x => x.seat === seat);
      return p ? p.name : T('chat.someone');
    }
    const bold = text => el('b', { text });

    function badges(p) {
      const me = p.seat === S.view.me.seat;
      return el('span', { class: 'badges' },
        me && el('span', { class: 'badge badge-me', text: T('badge.you') }),
        p.is_host && el('span', { class: 'badge', text: T('badge.host') }),
        p.left ? el('span', { class: 'badge badge-warn', text: T('badge.left') })
          : (S.away.includes(p.seat) && el('span', { class: 'badge badge-warn', text: T('badge.away') })));
    }

    function roundsLabel(room) {
      const n = room.rounds_total;
      if (room.game === 'rummy') return n === 1 ? T('deals.one') : T('deals.n', { n });
      if (room.game === 'thaayam' || room.game === 'ludo') return n === 1 ? T('games.one') : T('games.n', { n });
      return T('rounds.n', { n });
    }
    const UNIT_KEY = { rummy: 'room.deal_of', thaayam: 'room.game_of', ludo: 'room.game_of' };
    const RENDER = {};

    // ---- motion: the stage is rebuilt on every update, so animations come from comparing before and after.
    // Elements with data-flip="key" (pawns, cards) fly from where they were to where they are now; new ones pop in.
    // A Ludo pawn hops square by square along its path. Screens fade in when the phase changes.
    // Nothing moves when the phone asks for reduced motion.
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const EASE = 'cubic-bezier(.2, .8, .2, 1)';
    const Motion = {
      before: null, prev: null, screen: '',
      snapshot() {
        const m = new Map();
        if (calm.matches || !stage.animate) return m;
        // the node is kept too, so a piece that leaves the table can fly off instead of vanishing
        stage.querySelectorAll('[data-flip]').forEach(n => { if (!m.has(n.dataset.flip)) m.set(n.dataset.flip, { rect: n.getBoundingClientRect(), node: n }); });
        return m;
      },
      screenKey(v) {
        const r = v.round;
        return [v.room.status, r ? r.no : '', r && (r.phase === 'scored' || v.room.game === 'kallan_police') ? r.phase : ''].join('|');
      },
      after(v, before) {
        const prev = this.prev;
        this.prev = v;
        const key = this.screenKey(v);
        const newScreen = key !== this.screen;
        this.screen = key;
        if (calm.matches || !stage.animate) return;
        if (newScreen) {
          [...stage.children].forEach((n, i) => n.animate(
            [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }],
            { duration: 320, delay: Math.min(i, 6) * 45, easing: EASE, fill: 'backwards' }));
          if (prev && v.round && v.room.status === 'playing' && (!prev.round || prev.round.no !== v.round.no || prev.room.status !== 'playing')) {
            this.dealIn(v);
          }
          this.boardIn(v, prev);
          return;
        }
        const hop = this.ludoHop(prev, v) || this.thaayamHop(prev, v);
        const present = new Set();
        stage.querySelectorAll('[data-flip]').forEach(n => {
          present.add(n.dataset.flip);
          if (hop && n.dataset.flip === hop.key) { this.hopAlong(n, hop.cells); return; }
          const a = before.get(n.dataset.flip)?.rect;
          const b = n.getBoundingClientRect();
          if (!a) { this.enter(n); return; }
          const dx = a.left - b.left;
          const dy = a.top - b.top;
          if (Math.abs(dx) + Math.abs(dy) < 1) return;
          // a pawn sent home waits for the hop that captured it
          const delay = hop && n.dataset.flip.startsWith('p') ? hop.cells.length * 110 : 0;
          n.style.zIndex = 6;
          n.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }],
            { duration: 420, delay, easing: EASE, fill: 'backwards' }).finished.then(() => { n.style.zIndex = ''; }, () => {});
        });
        // pieces that left the table fly to where they went (a game says where in exitTo)
        let swept = 0;
        before.forEach((e, key) => {
          if (present.has(key)) return;
          const to = this.exitTo(key, v, prev);
          if (to) { this.exit(e, to); swept++; }
        });
        if (swept > 1) Sound.play('sweep');                       // a trick leaving the table (one card is a pick-up)
        this.boardFx(prev, v);
        // your turn: the banner pops
        const mine = r => r && r.phase === 'turns' && r.turn_seat === v.me.seat;
        if (v.round && mine(v.round) && !(prev && prev.round && mine(prev.round) && prev.round.stage === v.round.stage)) {
          stage.querySelector('.banner-act')?.animate(
            [{ transform: 'scale(.94)', opacity: .4 }, { transform: 'scale(1.02)', opacity: 1, offset: .6 }, { transform: 'none' }],
            { duration: 380, easing: EASE });
        }
      },
      /** Center of an element (or null). */
      centre(sel) {
        const t = typeof sel === 'string' ? (stage.querySelector(sel) || document.querySelector(sel)) : sel;
        if (!t) return null;
        const r = t.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      },
      /**
       * A piece arrives. With data-from="<selector>" it flies in from there (the deck, an opponent's chip);
       * with data-turn="1" it is face down until halfway, then turns over. Otherwise it pops in.
       */
      enter(n, opts = {}) {
        const from = this.centre(opts.from || n.dataset.from || '');
        if (!from) {
          n.animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: EASE, delay: opts.delay || 0, fill: 'backwards' });
          return;
        }
        const b = n.getBoundingClientRect();
        const dx = from.x - (b.left + b.width / 2);
        const dy = from.y - (b.top + b.height / 2);
        const turn = opts.turn ?? n.dataset.turn === '1';
        const spin = opts.spin ?? (dx > 0 ? 14 : -14);
        const dur = opts.duration || 460;
        const delay = opts.delay || 0;
        const frames = turn
          ? [{ transform: `translate(${dx}px, ${dy}px) scale(.5) rotate(${spin}deg)`, opacity: .3 },
             { transform: `translate(${dx * .4}px, ${dy * .4}px) scale(.05, .85)`, opacity: 1, offset: .45 },
             { transform: 'none', opacity: 1 }]
          : [{ transform: `translate(${dx}px, ${dy}px) scale(.5) rotate(${spin}deg)`, opacity: .3 },
             { transform: 'none', opacity: 1 }];
        if (turn) {
          n.classList.add('is-back');
          setTimeout(() => { n.classList.remove('is-back'); if (!opts.quiet) Sound.play('flip'); }, delay + dur * .45);
        }
        n.style.zIndex = 6;
        n.animate(frames, { duration: dur, delay, easing: EASE, fill: 'backwards' })
          .finished.then(() => { n.style.zIndex = ''; n.classList.remove('is-back'); }, () => n.classList.remove('is-back'));
      },
      /** A piece that left the table: its old node flies from where it was to the target and fades. */
      exit(e, to) {
        const t = this.centre(to);
        if (!t || !e.node) return;
        const r = e.rect;
        const g = e.node;
        g.removeAttribute('data-flip');
        Object.assign(g.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px',
          margin: '0', zIndex: '7', pointerEvents: 'none' });
        g.setAttribute('aria-hidden', 'true');
        document.body.append(g);
        const dx = t.x - (r.left + r.width / 2);
        const dy = t.y - (r.top + r.height / 2);
        g.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) scale(.35) rotate(${dx > 0 ? 20 : -20}deg)`, opacity: 0 }],
          { duration: 480, easing: 'cubic-bezier(.5, 0, .75, 0)' }).finished.then(() => g.remove(), () => g.remove());
      },
      // per-game hooks, filled in by each game's step below
      exitTo() { return null; },
      dealIn() {},
      boardIn() {},
      boardFx() {},
      thaayamHop() { return null; },

      /** The Ludo pawn that just moved along the track: the squares it passed, in order. */
      ludoHop(prev, v) {
        if (v.room.game !== 'ludo' || !prev || !prev.round || !v.round) return null;
        const l = v.round.last;
        if (!l || l.pawn == null || l.from == null || l.from < 0 || JSON.stringify(l) === JSON.stringify(prev.round.last)) return null;
        const side = (v.round.sides.find(s => s.seat === l.seat) || {}).side;
        if (side == null) return null;
        const cells = [];
        for (let pos = l.from + 1; pos <= Math.min(l.to, 55); pos++) {
          const rc = pos <= 50 ? ldCwN(LD_TRACK[pos], side) : ldCwN([7, pos - 50], side);
          const cell = stage.querySelector(`[data-k="${rc.join(',')}"]`);
          if (cell) cells.push(cell);
        }
        return cells.length ? { key: `p${l.seat}-${l.pawn}`, cells } : null;
      },
      hopAlong(n, cells) {
        const end = n.getBoundingClientRect();
        const frames = cells.map((c, i) => {
          const b = c.getBoundingClientRect();
          const dx = b.left + b.width / 2 - (end.left + end.width / 2);
          const dy = b.top + b.height / 2 - (end.top + end.height / 2);
          return [{ transform: `translate(${dx}px, ${dy}px) scale(1)`, offset: i / cells.length },
                  { transform: `translate(${dx}px, ${dy - 6}px) scale(1.25)`, offset: (i + .5) / cells.length }];
        }).flat();
        frames.push({ transform: 'none', offset: 1 });
        n.style.zIndex = 6;
        n.animate(frames, { duration: Math.max(260, cells.length * 110), easing: 'linear' })
          .finished.then(() => { n.style.zIndex = ''; }, () => {});
      },
    };

    // ---- callout banner (step 4): "Game on!", "Game 2 of 3", "Your turn!" sweep across, hold, sweep off.
    // Never blocks a tap (pointer-events: none), queued so two never overlap; the same words are already on the
    // stage for screen readers, so the banner itself is aria-hidden.
    const calloutQ = [];
    let calloutBusy = false;
    function callout(text, iconName, kind) {
      if (calloutQ.length > 1) calloutQ.shift();                  // never fall far behind the game
      calloutQ.push({ text, iconName, kind });
      if (!calloutBusy) nextCallout();
    }
    function nextCallout() {
      const c = calloutQ.shift();
      if (!c) { calloutBusy = false; return; }
      calloutBusy = true;
      const game = ($('.topbar-home') || {}).dataset?.game || '';
      const n = el('div', { class: 'callout callout-' + c.kind + (game ? ' gt-' + game : ''), 'aria-hidden': 'true' },
        el('span', { class: 'co-icon' }, icon(c.iconName)), el('strong', { text: c.text }));
      document.body.append(n);
      const end = () => { n.remove(); nextCallout(); };
      if (calm.matches || !n.animate) {
        n.animate ? n.animate([{ opacity: 0 }, { opacity: 1, offset: .15 }, { opacity: 1, offset: .85 }, { opacity: 0 }], { duration: 1100 }).finished.then(end, end)
          : setTimeout(end, 1100);
        return;
      }
      n.animate([
        { transform: 'translate(-50%, -50%) translateX(-60vw) skewX(-12deg)', opacity: 0 },
        { transform: 'translate(-50%, -50%) translateX(3vw) skewX(4deg)', opacity: 1, offset: .2 },
        { transform: 'translate(-50%, -50%)', opacity: 1, offset: .28 },
        { transform: 'translate(-50%, -50%) scale(1.02)', opacity: 1, offset: .78 },
        { transform: 'translate(-50%, -50%) translateX(60vw) skewX(-12deg)', opacity: 0 },
      ], { duration: 1250, easing: 'cubic-bezier(.3, .7, .4, 1)' }).finished.then(end, end);
    }

    // ---- weight of a move: a plain move ticks along, a capture hits hard (shake, ring, buzz), a pawn home bursts.
    // Sounds play with reduced motion too; only the movement is skipped.
    const Feel = {
      lastKey: null,
      after(v) {
        const r = v.round;
        const g = v.room.game;
        if (!r || (g !== 'ludo' && g !== 'thaayam') || !r.last || r.last.pawn == null) return;
        const key = JSON.stringify([r.id, r.last]);
        const first = this.lastKey === null;
        if (key === this.lastKey) return;
        this.lastKey = key;
        if (first) return;                                      // opening the room: nothing just happened
        const l = r.last;
        const hop = l.from >= 0;                                    // Ludo and Thaayam pawns both hop square by square
        const steps = hop ? Math.max(1, Math.min(l.to, g === 'ludo' ? 55 : 24) - l.from) : 1;
        const dur = calm.matches ? 0 : (hop ? Math.max(260, steps * 110) : 420);
        for (let i = 0; i < steps; i++) setTimeout(() => Sound.play('step'), calm.matches ? 0 : i * 110);
        const home = g === 'ludo' ? l.home : l.to === 24;
        setTimeout(() => {
          const pawn = stage.querySelector(`[data-flip="p${l.seat}-${l.pawn}"]`);
          if (l.captured) {
            Sound.play('capture');
            buzz(l.seat === v.me.seat ? 40 : 90);
            this.shake();
            this.ring(pawn);
          }
          if (home) {
            Sound.play('home');
            this.burst(stage.querySelector('.ld-centre, .th-centre'), l.seat, v);
          }
        }, dur);
      },
      shake() {
        const b = stage.querySelector('.ld-board, .th-board');
        if (!b || calm.matches || !b.animate) return;
        b.animate([{ transform: 'none' }, { transform: 'translate(-5px, 2px)' }, { transform: 'translate(4px, -2px)' },
          { transform: 'translate(-2px, 1px)' }, { transform: 'none' }], { duration: 320, easing: 'ease-out' });
      },
      ring(at) {
        if (!at || calm.matches) return;
        const b = at.getBoundingClientRect();
        const n = el('span', { class: 'fx-ring', 'aria-hidden': 'true', style: `left:${b.left + b.width / 2}px;top:${b.top + b.height / 2}px` });
        document.body.append(n);
        n.animate([{ transform: 'translate(-50%, -50%) scale(.4)', opacity: 1 }, { transform: 'translate(-50%, -50%) scale(2.6)', opacity: 0 }],
          { duration: 480, easing: 'cubic-bezier(.2, .8, .2, 1)' }).finished.then(() => n.remove(), () => n.remove());
      },
      burst(at, seat, v) {
        if (!at || calm.matches) return;
        const sd = (v.round.sides || []).find(x => x.seat === seat);
        const colour = sd ? `var(--p${sd.side})` : 'var(--brand)';
        const b = at.getBoundingClientRect();
        const cx = b.left + b.width / 2;
        const cy = b.top + b.height / 2;
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2;
          const d = 34 + Math.random() * 26;
          const n = el('span', { class: 'fx-spark', 'aria-hidden': 'true', style: `left:${cx}px;top:${cy}px;background:${i % 3 ? colour : 'var(--accent)'}` });
          document.body.append(n);
          n.animate([{ transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
            { transform: `translate(calc(-50% + ${Math.cos(a) * d}px), calc(-50% + ${Math.sin(a) * d}px)) scale(.3)`, opacity: 0 }],
          { duration: 560 + Math.random() * 160, easing: 'cubic-bezier(.2, .8, .2, 1)' }).finished.then(() => n.remove(), () => n.remove());
        }
      },
    };

    /** A die with real pips. Rolls (tumbles through faces) when $roll is new. */
    const PIPS = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
    function dieEl(n) {
      const d = el('div', { class: 'die die-pips', role: 'img', 'aria-label': n ? String(n) : '–' });
      setPips(d, n);
      return d;
    }
    function setPips(d, n) {
      d.replaceChildren(...(n ? [1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => el('span', { class: 'pip' + (PIPS[n].includes(i) ? ' on' : '') }))
        : [el('span', { class: 'die-blank', text: '–' })]));
    }
    let lastRollKey = null;
    function rollIfNew(v) {
      const r = v.round;
      if (!r || r.stage == null) return;                       // games without a die
      const thrown = r.last && r.last.roll != null;
      const key = thrown ? JSON.stringify([r.id, r.last.seat, r.last.roll, r.last.pawn, r.last.from, r.last.to, r.stage, r.turn_seat]) : 'none:' + r.id;
      const fresh = thrown && lastRollKey !== null && key !== lastRollKey;
      lastRollKey = key;
      const d = stage.querySelector('.die-pips');
      if (fresh && d) Sound.play('land', { delay: calm.matches ? 0 : 0.32 });
      if (!fresh || !d || calm.matches || !d.animate) return;
      const final = r.roll ?? r.last.roll;
      let k = 0;
      const t = setInterval(() => {
        setPips(d, k < 5 ? 1 + Math.floor(Math.random() * 6) : final);
        if (++k > 5) clearInterval(t);
      }, 70);
      d.animate([{ transform: 'rotate(0) scale(1)' }, { transform: 'rotate(200deg) scale(1.15)', offset: .5 }, { transform: 'rotate(360deg) scale(1)' }],
        { duration: 480, easing: EASE });
    }

    /** A short burst of confetti for the winner's phone. */
    function confetti() {
      if (calm.matches) return;
      const box = el('div', { class: 'confetti', 'aria-hidden': 'true' });
      const colours = ['var(--brand)', 'var(--accent)', 'var(--siren-red)', 'var(--siren-blue)', 'var(--good)'];
      for (let i = 0; i < 46; i++) {
        box.append(el('i', { style: `left:${Math.random() * 100}%; background:${colours[i % 5]}; `
          + `animation-delay:${(Math.random() * .4).toFixed(2)}s; animation-duration:${(1.6 + Math.random() * 1.2).toFixed(2)}s; `
          + `--drift:${Math.round(Math.random() * 160 - 80)}px; --spin:${Math.round(Math.random() * 720 - 360)}deg` }));
      }
      document.body.append(box);
      setTimeout(() => box.remove(), 3400);
    }

    function render() {
      const before = Motion.snapshot();
      const v = S.view;
      const gameName = T('game.' + v.room.game);
      $('#game-name').textContent = gameName;
      const home = $('.topbar-home');
      if (home && home.dataset.game !== v.room.game) {
        home.dataset.game = v.room.game;
        home.className = 'topbar-home gt-' + v.room.game;
        home.replaceChildren(icon('game-' + v.room.game));
      }
      document.title = gameName + ' · ' + v.room.code;
      $('#round-line').textContent = v.room.current_round > 0 && v.room.status !== 'waiting'
        ? T(UNIT_KEY[v.room.game] || 'room.round_of', { n: v.room.current_round, total: v.room.rounds_total })
        : '';

      stage.replaceChildren();
      if (v.room.status === 'waiting') renderLobby(v);
      else if (v.room.status === 'playing') RENDER[v.room.game](v);
      else if (v.room.status === 'finished') renderFinal(v);
      else renderGone(T('room.closed'));
      Feel.after(v);
      Motion.after(v, before);
      rollIfNew(v);
      // music only while a game is being played: it fades out as the result tune plays
      const track = v.room.game === 'ludo' || v.room.game === 'thaayam' ? 'dice' : 'cards';
      Sound.music(v.room.status === 'playing' ? track : null);
      Sound.ambience(['waiting', 'playing', 'finished'].includes(v.room.status));   // Kerala ambience while in the room
      if (v.room.status === 'waiting') Sound.prepareMusic(track);     // decode it while everyone waits, not at the start
    }

    function renderGone(text) {
      clearTimeout(S.timer);
      Sound.music(null);
      Sound.ambience(false);
      stage.replaceChildren(el('section', { class: 'card stack center' },
        el('h2', { text }), el('a', { class: 'btn btn-primary', href: 'index.php', text: T('room.new_room') })));
    }

    // S3 Lobby
    function shareBlock(v, label) {
      const s = v.share;
      return el('div', { class: 'share' },
        el('a', { class: 'btn btn-wa', href: s.whatsapp_url, target: '_blank', rel: 'noopener' }, icon('whatsapp'), label),
        navigator.share && el('button', {
          class: 'btn btn-ghost', type: 'button',
          onclick: () => navigator.share({ text: s.share_text }).catch(() => {}),
        }, T('share.more')),
        el('button', {
          class: 'btn btn-ghost', type: 'button',
          onclick: async (e) => {
            try { await navigator.clipboard.writeText(s.join_url); e.target.textContent = T('share.copied'); }
            catch { prompt(T('share.copy_prompt'), s.join_url); }
          },
        }, T('share.copy')));
    }

    function renderLobby(v) {
      const joined = v.players.filter(p => !p.left).length;
      const max = v.room.max_players;
      const seats = el('ul', { class: 'seats' });
      for (let i = 0; i < max; i++) {
        const p = v.players.find(x => x.seat === i && !x.left);
        seats.append(p
          ? el('li', { class: 'seat' }, el('span', { class: 'avatar', 'aria-hidden': 'true', text: [...p.name][0].toUpperCase() }),
              el('span', { class: 'seat-name', text: p.name }), badges(p))
          : el('li', { class: 'seat seat-empty' }, el('span', { class: 'avatar', 'aria-hidden': 'true', text: '?' }),
              el('span', { class: 'seat-name', text: T('lobby.waiting') })));
      }
      const canStart = v.me.is_host && joined >= v.room.min_players && v.room.min_players < max;
      const pub = v.room.is_public;
      const hint = pub
        ? (v.room.autostart_ms != null
          ? el('p', { class: 'notice' }, TN('lobby.autostart', { t: timer() }))
          : el('p', { class: 'muted', text: `${T('lobby.finding')} ${T('lobby.need_more', { n: v.room.min_players })}` }))
        : el('p', { class: 'muted', text: v.room.min_players === max ? T('lobby.auto', { max }) : T('lobby.auto_or_host') });
      stage.append(el('section', { class: 'card stack' },
        el('p', { class: 'eyebrow', text: `${pub ? T('lobby.open_table') + ' · ' : ''}${T('game.' + v.room.game)} · ${roundsLabel(v.room)}` }),
        el('h2', { text: T('lobby.joined', { n: joined, max }) }),
        hint,
        seats,
        shareBlock(v, T('lobby.invite')),
        canStart && el('button', {
          class: 'btn btn-primary btn-lg', type: 'button',
          onclick: (e) => act('room_start', {}, e.currentTarget),
        }, T('lobby.start'))));
    }

    // S4 / S5 Kallan-Police table
    function chitFace(role, revealKey) {
      if (!role) {
        return el('div', { class: 'chit chit-back', 'aria-label': T('kp.hidden') }, el('span', { text: '?' }));
      }
      const fresh = !S.seenReveals.has(revealKey);
      S.seenReveals.add(revealKey);
      const label = T('role.' + role);
      return el('div', { class: `chit chit-${role}` + (fresh ? ' flip' : ''), 'aria-label': label },
        el('span', { class: 'chit-icon', 'aria-hidden': 'true' }, icon('role-' + role)),
        el('span', { class: 'chit-label', text: label }));
    }

    function renderKP(v) {
      const r = v.round;
      if (!r) { stage.append(el('section', { class: 'card', text: T('kp.dealing') })); return; }
      const me = v.me.seat;
      const iAmPolice = r.police_seat === me;
      const guessing = r.phase === 'guess';

      let banner;
      if (guessing) {
        banner = iAmPolice
          ? el('div', { class: 'banner banner-act' },
              el('strong', { text: T('kp.you_police') }),
              el('span', {}, TN('kp.tap_kallan', { t: timer() })))
          : el('div', { class: 'banner' },
              el('span', {}, TN('kp.police_looking', { name: bold(nameOf(r.police_seat)), t: timer() })));
      } else {
        const g = r.guess;
        const kallan = r.chits.find(c => c.role === 'kallan');
        const kName = kallan ? nameOf(kallan.seat) : T('role.kallan');
        const last = v.room.current_round >= v.room.rounds_total;
        banner = el('div', { class: 'banner ' + (g && g.correct ? 'banner-good' : 'banner-bad') },
          el('strong', { text: T(g && g.correct ? 'kp.caught' : 'kp.missed', { name: kName }) }),
          el('span', {}, TN(last ? 'kp.final_in' : 'kp.next_round', { t: timer() })));
      }

      const mine = el('section', { class: 'card my-chit' },
        el('p', { class: 'eyebrow', text: T('kp.your_chit') }),
        chitFace(r.my_role, `${r.no}:${me}:${r.my_role}`),
        r.my_role && el('p', { class: 'muted', text: T('kp.worth', { role: T('role.' + r.my_role), pts: ROLE_PTS[r.my_role] }) }));

      const grid = el('ul', { class: 'table-grid' });
      for (const c of r.chits) {
        const p = v.players.find(x => x.seat === c.seat) || { seat: c.seat, name: '?', score: 0 };
        const canArrest = guessing && iAmPolice && !c.role;
        const isGuessed = r.guess && r.guess.seat === c.seat;
        const stamp = isGuessed && !guessing && el('span', { class: 'kp-stamp ' + (r.guess.correct ? 'is-caught' : 'is-miss'), 'aria-hidden': 'true' },
          icon(r.guess.correct ? 'game-kallan_police' : 'close'));
        grid.append(el('li', { 'data-seat': c.seat, class: 'player' + (canArrest ? ' player-suspect' : '') + (isGuessed ? ' player-guessed' : '') }, stamp,
          el('div', { class: 'player-head' }, el('span', { class: 'seat-name', text: p.name }), badges(p)),
          chitFace(c.role, `${r.no}:${c.seat}:${c.role}`),
          el('div', { class: 'player-score' },
            el('span', { class: 'muted', text: T('kp.total') + ' ' }), el('b', { text: String(p.score) }),
            c.points != null && el('span', { class: 'gain', text: ` +${c.points}` })),
          canArrest && el('button', {
            class: 'btn btn-danger', type: 'button',
            onclick: (e) => act('kp_guess', { target_seat: c.seat }, e.currentTarget),
          }, T('kp.arrest'))));
      }

      stage.append(banner, mine, el('section', { class: 'card' }, el('h2', { class: 'sr-only', text: T('kp.table') }), grid));
    }

    // S6 Rummy table ------------------------------------------------
    const OUT_KEY = { first_drop: 'rm.dropped', middle_drop: 'rm.dropped', wrong_show: 'rm.wrong_show', won: 'rm.won', lost: 'rm.lost' };
    const outLabel = k => T(OUT_KEY[k] || k);
    const cardValue = (c, w) => { if (isJoker(c, w)) return 0; const n = rankNum(c); return n === 1 || n >= 10 ? 10 : n; };
    const sumValue = (cards, w) => cards.reduce((a, c) => a + cardValue(c, w), 0);
    const consecutive = nums => { const s = [...nums].sort((a, b) => a - b); return s.every((n, i) => n === s[0] + i); };

    /** Same rules as lib/rummy_rules.php, used only for the labels. The server decides. */
    function meldType(cards, w) {
      const n = cards.length;
      if (n < 3) return null;
      const suit = cards[0][1];
      if (cards.every(c => c[0] !== 'X' && c[1] === suit)) {
        const nums = cards.map(rankNum);
        if (new Set(nums).size === n &&
            (consecutive(nums) || (nums.includes(1) && consecutive(nums.map(x => (x === 1 ? 14 : x)))))) return 'pure';
      }
      const nat = cards.filter(c => !isJoker(c, w));
      if (nat.length && nat.length < n && n <= 13 && nat.every(c => c[1] === nat[0][1])) {
        const nums = nat.map(rankNum);
        if (new Set(nums).size === nums.length) {
          for (const hi of [false, true]) {
            const v = hi ? nums.map(x => (x === 1 ? 14 : x)) : nums;
            if (Math.max(...v) - Math.min(...v) + 1 <= n) return 'impure';
          }
        }
      }
      if (!nat.length) return 'set';
      if (n <= 4 && nat.every(c => c[0] === nat[0][0]) && new Set(nat.map(c => c[1])).size === nat.length) return 'set';
      return null;
    }

    function sortCards(cards, w) {
      const key = c => (isJoker(c, w) ? 500 : 'SHDC'.indexOf(c[1]) * 100) + rankNum(c);
      return [...cards].sort((a, b) => key(a) - key(b));
    }

    /** A small, stable tilt per card (-7..7 deg), so a pile looks tossed, not stacked by a machine. */
    const tiltOf = (c) => { let h = 7; for (const ch of String(c)) h = (h * 31 + ch.charCodeAt(0)) % 997; return (h % 15) - 7; };

    function cardEl(c, w, o = {}) {
      const joker = isJoker(c, w);
      const printed = c[0] === 'X';
      const label = (printed ? T('rm.joker') : T('rm.card_of', { rank: rankLabel(c[0]), suit: T('suit.' + c[1]) }))
        + (joker && !printed ? T('rm.is_joker') : '');
      const red = c[1] === 'H' || c[1] === 'D';
      const cls = 'pc' + (red ? ' pc-red' : '') + (printed ? ' pc-joker' : '') + (o.small ? ' pc-sm' : '')
        + (o.selected ? ' is-sel' : '') + (o.fresh ? ' is-new' : '');
      return el(o.onclick ? 'button' : 'div', {
        class: cls, type: o.onclick ? 'button' : null, title: label, 'aria-label': label, 'data-flip': o.small ? null : 'c' + c,
        'data-sfx': o.onclick ? 'card' : null,             // a card plays its own sound (pick, draw, play), never the tap
        style: o.tilt ? `--tilt: ${tiltOf(c)}deg` : null, 'data-from': o.from || null, 'data-turn': o.turn ? '1' : null,
        'aria-pressed': o.selectable ? String(!!o.selected) : null, onclick: o.onclick,
      },
      el('span', { class: 'pc-rank', 'aria-hidden': 'true', text: printed ? '★' : rankLabel(c[0]) }),
      el('span', { class: 'pc-suit', 'aria-hidden': 'true', text: printed ? 'JKR' : SUIT[c[1]] }),
      joker && !printed && el('span', { class: 'pc-wild', 'aria-hidden': 'true', text: 'J' }));
    }

    // My arrangement lives in this browser only (per deal); the server only needs it on declare.
    const RM = { key: null, groups: [], sel: new Set() };
    function rmSave() { if (RM.key) store.set(RM.key, JSON.stringify(RM.groups)); }
    function rmSync(r) {
      const key = `kg_rm_${S.code}_${r.id}`;
      if (RM.key !== key) {
        RM.key = key;
        RM.sel.clear();
        try { RM.groups = JSON.parse(store.get(key) || '[]'); } catch { RM.groups = []; }
        if (!Array.isArray(RM.groups)) RM.groups = [];
      }
      const hand = new Set(r.my_hand);
      const seen = new Set();
      RM.groups = RM.groups
        .map(g => (Array.isArray(g) ? g : []).filter(c => hand.has(c) && !seen.has(c) && seen.add(c)))
        .filter(g => g.length);
      for (const c of [...RM.sel]) if (!hand.has(c)) RM.sel.delete(c);
      rmSave();
      return r.my_hand.filter(c => !seen.has(c));
    }

    function rmGroup() {
      const w = S.view.round.wild_rank;
      const picked = [...RM.sel];
      RM.groups = RM.groups.map(g => g.filter(c => !RM.sel.has(c))).filter(g => g.length);
      // a pure run keeps rank order even if it contains a wild-rank card in its own place
      RM.groups.push(meldType(picked, w) === 'pure' ? [...picked].sort((a, b) => rankNum(a) - rankNum(b)) : sortCards(picked, w));
      RM.sel.clear();
      rmSave();
      render();
    }
    function rmUngroup() {
      RM.groups = RM.groups.map(g => g.filter(c => !RM.sel.has(c))).filter(g => g.length);
      RM.sel.clear();
      rmSave();
      render();
    }
    function rmSortBySuit() {
      const r = S.view.round;
      const w = r.wild_rank;
      const groups = [];
      for (const s of 'SHDC') {
        const g = r.my_hand.filter(c => !isJoker(c, w) && c[1] === s);
        if (g.length) groups.push(sortCards(g, w));
      }
      const jokers = r.my_hand.filter(c => isJoker(c, w));
      if (jokers.length) groups.push(jokers);
      RM.groups = groups;
      RM.sel.clear();
      rmSave();
      render();
    }
    /** First tap arms the button and says what will happen; a second tap within 4s does it. */
    function twoTap(e, prompt, fn) {
      const b = e.currentTarget;
      if (b.dataset.armed === '1') { fn(b); return; }
      b.dataset.armed = '1';
      const orig = b.textContent;
      b.textContent = prompt;
      b.classList.add('is-armed');
      setTimeout(() => {
        if (b.isConnected && b.dataset.armed === '1') {
          b.dataset.armed = '';
          b.textContent = orig;
          b.classList.remove('is-armed');
        }
      }, 4000);
    }
    function rmDrop(e) {
      twoTap(e, T('rm.drop_confirm'), b => act('rummy_drop', {}, b));
    }
    function rmDeclare(e) {
      const r = S.view.round;
      const finish = [...RM.sel][0];
      const groups = RM.groups.map(g => g.filter(c => c !== finish)).filter(g => g.length);
      const loose = r.my_hand.filter(c => c !== finish && !groups.some(g => g.includes(c)));
      if (loose.length) { toast(T('rm.group_all')); return; }
      twoTap(e, T('rm.declare_confirm'), b => act('rummy_declare', { groups, card: finish }, b));
    }

    function renderRummy(v) {
      const r = v.round;
      if (!r) { stage.append(el('section', { class: 'card', text: T('rm.dealing') })); return; }
      if (r.phase === 'scored') { renderRummyResult(v); return; }
      const w = r.wild_rank;
      const me = v.me.seat;
      const playing = r.in_deal && !r.my_out;
      const myTurn = playing && r.turn_seat === me;
      const canDraw = myTurn && !r.drawn;
      const loose = rmSync(r);

      // banner
      const whose = TN('rm.turn_of', { name: bold(nameOf(r.turn_seat)), t: timer() });
      let msg;
      if (!r.in_deal) msg = el('span', {}, T('rm.next_time') + ' ', whose);
      else if (r.my_out) msg = el('span', {}, el('strong', { text: outLabel(r.my_out) + '. ' }), T('rm.watch') + ' ', whose);
      else if (myTurn) msg = el('strong', {}, TN(r.drawn ? 'rm.throw_now' : 'rm.draw_now', { t: timer() }));
      else msg = el('span', {}, whose);
      stage.append(el('div', { class: 'banner' + (myTurn ? ' banner-act' : '') }, msg));

      // other players
      const opps = el('ul', { class: 'opps', 'aria-label': T('rm.players') });
      for (const s of r.seats) {
        const p = v.players.find(x => x.seat === s.seat) || { seat: s.seat, name: '?', score: 0 };
        opps.append(el('li', { 'data-seat': s.seat, class: 'opp' + (s.seat === r.turn_seat ? ' opp-turn' : '') + (s.out ? ' opp-out' : '') },
          el('div', { class: 'player-head' }, el('span', { class: 'seat-name', text: p.name }), badges(p)),
          el('span', { class: 'muted', text: s.out ? outLabel(s.out) : T('rm.n_cards', { n: s.cards }) }),
          el('span', { class: 'opp-score', text: T('rm.n_pts', { n: p.score }) })));
      }
      stage.append(opps);

      // piles
      const top = r.discard_top;
      const canTakeTop = canDraw && top && !isJoker(top, w);
      stage.append(el('section', { class: 'card piles' },
        el('div', { class: 'pile' }, el('span', { class: 'pile-label', text: T('rm.cut_card') }), cardEl(r.cut_card, w),
          el('span', { class: 'pile-note', text: T('rm.rank_jokers', { rank: rankLabel(w) }) })),
        el('div', { class: 'pile' }, el('span', { class: 'pile-label', text: T('rm.deck') }),
          el(canDraw ? 'button' : 'div', {
            class: 'pc pc-back rm-deck' + (canDraw ? ' is-live' : ''), type: canDraw ? 'button' : null, 'data-sfx': canDraw ? 'draw' : null,
            'aria-label': T('rm.take_deck', { n: r.stock_count }),
            onclick: canDraw ? (e) => act('rummy_draw', { from: 'stock' }, e.currentTarget) : null,
          }), el('span', { class: 'pile-note', text: T('rm.n_left', { n: r.stock_count }) })),
        el('div', { class: 'pile' }, el('span', { class: 'pile-label', text: T('rm.open_pile') }),
          // an opponent's discard flies in from their chip (the one whose turn just ended), tossed at a slight angle
          top ? cardEl(top, w, { tilt: true, from: thrownBy(r), 
            onclick: canTakeTop ? (e) => act('rummy_draw', { from: 'discard' }, e.currentTarget) : null })
            : el('div', { class: 'pc pc-empty', 'aria-label': T('rm.empty') }),
          el('span', { class: 'pile-note', text: canDraw && top && isJoker(top, w) ? T('rm.no_joker_take') : (canTakeTop ? T('rm.tap_take') : '') }))));

      if (!r.in_deal) return;

      // my hand
      const handCard = c => cardEl(c, w, {
        selectable: true, selected: RM.sel.has(c), fresh: c === r.last_drawn,
        from: c === r.last_drawn ? '.rm-deck' : null, turn: c === r.last_drawn,     // a deck card turns over on its way in
        onclick: () => { RM.sel.has(c) ? RM.sel.delete(c) : RM.sel.add(c); Sound.play('pick'); render(); },
      });
      const hand = el('section', { class: 'card hand', 'aria-label': T('rm.your_cards') });
      let pure = 0, seqs = 0, bad = 0;
      for (const g of RM.groups) {
        const t = meldType(g, w);
        if (t === 'pure') { pure++; seqs++; } else if (t === 'impure') seqs++; else if (!t) bad++;
        const label = t ? T('rm.' + t) : T('rm.not_meld', { pts: sumValue(g, w) });
        hand.append(el('div', { class: 'grp ' + (t ? 'grp-ok' : 'grp-bad') },
          el('span', { class: 'grp-label', text: label }), el('div', { class: 'grp-cards' }, g.map(handCard))));
      }
      if (loose.length) {
        hand.append(el('div', { class: 'grp grp-loose' },
          el('span', { class: 'grp-label', text: T('rm.not_grouped', { pts: sumValue(loose, w) }) }),
          el('div', { class: 'grp-cards' }, sortCards(loose, w).map(handCard))));
      }
      const tip = pure < 1 ? T('rm.tip_pure')
        : seqs < 2 ? T('rm.tip_seq')
          : (bad || loose.length > 1) ? T('rm.tip_rest') : T('rm.tip_ready');
      hand.prepend(el('p', { class: 'hand-tip muted', text: T('rm.tip_line', { pure, seqs, tip }) }));

      const n = RM.sel.size;
      const one = n === 1 ? cardName([...RM.sel][0]) : '';
      hand.append(el('div', { class: 'tools' },
        el('button', { class: 'btn btn-sm', type: 'button', disabled: n < 2, onclick: rmGroup }, T('rm.group')),
        el('button', { class: 'btn btn-sm', type: 'button', disabled: n < 1, onclick: rmUngroup }, T('rm.ungroup')),
        el('button', { class: 'btn btn-sm btn-ghost', type: 'button', onclick: rmSortBySuit }, T('rm.sort')),
        n > 0 && el('button', { class: 'btn btn-sm btn-ghost', type: 'button', onclick: () => { RM.sel.clear(); render(); } }, T('rm.clear'))));

      if (myTurn) {
        hand.firstChild.after(el('div', { class: 'tools tools-turn' },
          !r.drawn && el('button', { class: 'btn btn-ghost', type: 'button', onclick: rmDrop }, T('rm.drop')),
          r.drawn && el('button', {
            class: 'btn btn-primary', type: 'button', disabled: n !== 1, 'data-sfx': 'play',
            onclick: (e) => act('rummy_discard', { card: [...RM.sel][0] }, e.currentTarget),
          }, n === 1 ? T('rm.throw', { card: one }) : T('rm.select_throw')),
          r.drawn && el('button', { class: 'btn btn-gold', type: 'button', disabled: n !== 1, onclick: rmDeclare },
            n === 1 ? T('rm.declare_with', { card: one }) : T('rm.declare'))));
      }
      stage.append(hand);
    }

    function renderRummyResult(v) {
      const r = v.round;
      const w = r.wild_rank;
      const res = r.result;
      const last = v.room.current_round >= v.room.rounds_total;
      stage.append(el('div', { class: 'banner banner-good' },
        el('strong', { text: T('rm.wins_deal', { name: nameOf(res.winner_seat), no: r.no }) }),
        el('span', {}, TN(last ? 'kp.final_in' : 'rm.next_deal', { t: timer() }))));
      const list = el('ul', { class: 'results' });
      const ordered = [...res.players].sort((a, b) => a.points - b.points);
      for (const pr of ordered) {
        const p = v.players.find(x => x.seat === pr.seat) || { seat: pr.seat, name: '?', score: 0 };
        list.append(el('li', { class: 'result' + (pr.result === 'won' ? ' result-won' : '') },
          el('div', { class: 'player-head' },
            el('span', { class: 'seat-name', text: p.name }), badges(p),
            el('span', { class: 'badge', text: outLabel(pr.result) }),
            el('span', { class: 'result-pts' }, el('b', { text: `+${pr.points}` }), el('span', { class: 'muted', text: T('rm.total', { n: p.score }) }))),
          el('div', { class: 'result-cards' },
            pr.groups.map(g => el('div', { class: 'mini-grp' }, g.map(c => cardEl(c, w, { small: true })))),
            pr.loose.length > 0 && el('div', { class: 'mini-grp mini-loose' }, pr.loose.map(c => cardEl(c, w, { small: true }))))));
      }
      stage.append(el('section', { class: 'card' }, el('h2', { class: 'sr-only', text: T('rm.results') }), list));
    }

    // Kazhutha table ------------------------------------------------
    function renderKazhutha(v) {
      const r = v.round;
      if (!r) { stage.append(el('section', { class: 'card', text: T('rm.dealing') })); return; }
      const me = v.me.seat;
      const mine = r.seats.find(s => s.seat === me);
      const myTurn = r.phase === 'turns' && r.turn_seat === me;
      const whose = () => TN('rm.turn_of', { name: bold(nameOf(r.turn_seat)), t: timer() });

      let banner;
      if (r.phase === 'scored') {
        const last = v.room.current_round >= v.room.rounds_total;
        banner = el('div', { class: 'banner ' + (r.donkey === me ? 'banner-bad' : 'banner-good') },
          el('strong', { text: T('kz.donkey', { name: nameOf(r.donkey) }) }),
          el('span', {}, TN(last ? 'kp.final_in' : 'kp.next_round', { t: timer() })));
      } else if (myTurn) {
        const key = r.trick.length ? 'kz.your_follow' : (r.first ? 'kz.first_lead' : 'kz.your_lead');
        banner = el('div', { class: 'banner banner-act' }, el('strong', {}, TN(key, { t: timer() })));
      } else if (mine && mine.safe) {
        banner = el('div', { class: 'banner banner-good' }, el('strong', { text: T('kz.you_safe') }), el('span', {}, whose()));
      } else {
        banner = el('div', { class: 'banner' }, el('span', {}, whose()));
      }
      stage.append(banner);

      const opps = el('ul', { class: 'opps', 'aria-label': T('rm.players') });
      for (const s of r.seats) {
        const p = v.players.find(x => x.seat === s.seat) || { seat: s.seat, name: '?', score: 0 };
        const donkey = r.donkey === s.seat;
        opps.append(el('li', { 'data-seat': s.seat, class: 'opp' + (s.seat === r.turn_seat ? ' opp-turn' : '') + (s.safe ? ' opp-safe' : '') + (donkey ? ' opp-donkey' : '') },
          el('div', { class: 'player-head' }, donkey && icon('game-kazhutha', 'kz-donkey'), el('span', { class: 'seat-name', text: p.name }), badges(p)),
          el('span', { class: 'muted', text: s.safe ? T('kz.safe_n', { n: s.safe }) : T('rm.n_cards', { n: s.cards }) }),
          el('span', { class: 'opp-score', text: `${T('kz.donkey_pts')}: ${p.score}` })));
      }
      stage.append(opps);

      const table = el('section', { class: 'card kz-table', 'aria-label': T('kz.table') }, el('p', { class: 'eyebrow', text: T('kz.table') }));
      const shown = r.trick.length ? r.trick : (r.last ? r.last.trick : []);
      if (shown.length) {
        table.append(el('div', { class: 'trick' + (r.trick.length ? '' : ' trick-done') }, shown.map(t =>
          el('div', { class: 'trick-card' }, cardEl(t.card, '', { tilt: true, from: `.opp[data-seat="${t.seat}"]` }),
            el('span', { class: 'trick-name', text: nameOf(t.seat) })))));
      } else {
        table.append(el('p', { class: 'muted', text: T('kz.waiting_lead') }));
      }
      if (!r.trick.length && r.last) {
        table.append(el('p', { class: 'kz-last' + (r.last.type === 'cut' ? ' kz-last-cut' : ''), text: r.last.type === 'cut'
          ? T('kz.last_cut', { cutter: nameOf(r.last.cutter), taker: nameOf(r.last.taker), n: r.last.n })
          : T('kz.last_clear', { name: nameOf(r.turn_seat ?? r.last.winner) }) }));
      }
      table.append(el('p', { class: 'muted kz-gone', text: T('kz.thrown', { n: r.gone }) }));
      stage.append(table);

      if (r.in_round && r.my_hand.length) {
        const legal = new Set(r.legal);
        stage.append(el('section', { class: 'card hand kz-hand', 'aria-label': T('rm.your_cards') },
          el('p', { class: 'hand-tip muted', text: T('kz.your_cards') }),
          el('div', { class: 'grp-cards' }, r.my_hand.map(c => (legal.has(c)
            ? cardEl(c, '', { onclick: (e) => act('kz_play', { card: c }, e.currentTarget) })
            : el('div', { class: 'pc-dim' }, cardEl(c, '')))))));
      }
    }

    // ---- card-game motion (board animations step 2) ----------------
    /** The chip of the player who just threw onto the Rummy open pile (only when the pile grew). */
    function thrownBy(r) {
      const pr = Motion.prev && Motion.prev.round;
      if (!pr || pr.no !== r.no || !(r.discard_count > pr.discard_count)) return null;
      return `.opp[data-seat="${pr.turn_seat}"]`;
    }
    /** Cards fly out from a source one after another, face down, and turn over as they land. */
    function dealFrom(nodes, from, opts = {}) {
      [...nodes].forEach((n, i) => {
        const delay = 120 + Math.min(i, 14) * 45;
        Motion.enter(n, { from, turn: opts.turn ?? true, spin: opts.spin, delay, duration: 420, quiet: true });
        setTimeout(() => Sound.play('flick'), delay);              // one flick per card as it leaves the deck
      });
      if (nodes.length) setTimeout(() => Sound.play('fan'), 120 + Math.min(nodes.length - 1, 14) * 45 + 420);  // the hand fans open
    }
    /** Kallan-Police: the folded chits fly out from the middle of the table, spinning, one per player. */
    function dealChits() {
      const chits = stage.querySelectorAll('.table-grid .chit');
      chits.forEach((n, i) => {
        const delay = 150 + i * 110;
        Motion.enter(n, { from: '.table-grid', turn: false, spin: i % 2 ? 200 : -200, delay, duration: 480 });
        setTimeout(() => Sound.play('whoosh', { vol: 0.7 }), delay);
        setTimeout(() => Sound.play('chit'), delay + 400);        // the paper lands
      });
    }
    /** The Police has guessed: the stamp slams down; caught = the chit shakes; missed = the real Kallan hops away. */
    function kpReveal(v) {
      const g = v.round.guess;
      if (!g) return;
      const li = stage.querySelector(`.table-grid .player[data-seat="${g.seat}"]`);
      const st = li && li.querySelector('.kp-stamp');
      if (st) { st.classList.add('is-fresh'); setTimeout(() => Sound.play('stamp'), 470); }   // the stamp hits at 60% of its slam
      setTimeout(() => {
        if (g.correct) {
          li?.querySelector('.chit')?.animate([{ transform: 'none' }, { transform: 'translateX(-6px) rotate(-3deg)' }, { transform: 'translateX(5px) rotate(2deg)' },
            { transform: 'translateX(-3px)' }, { transform: 'none' }], { duration: 360, easing: 'ease-out' });
          Sound.play('cuffs');
        } else {
          stage.querySelector('.table-grid .chit-kallan')?.animate([{ transform: 'none' }, { transform: 'translateY(-10px) rotate(-6deg)', offset: .25 },
            { transform: 'none', offset: .5 }, { transform: 'translateY(-6px) rotate(5deg)', offset: .75 }, { transform: 'none' }], { duration: 640, easing: 'ease-in-out' });
          Sound.play('whoosh');
          setTimeout(() => Sound.play('whoosh', { vol: 0.6 }), 320);    // two hops, two swishes
        }
      }, 620);
    }
    // ---- dice-board motion (board animations step 4) ----------------
    /** The Thaayam pawn that just moved: the squares it passed (the path comes from the server), in order. */
    Motion.thaayamHop = function (prev, v) {
      if (v.room.game !== 'thaayam' || !prev || !prev.round || !v.round) return null;
      const l = v.round.last;
      if (!l || l.pawn == null || l.from == null || l.from < 0 || JSON.stringify(l) === JSON.stringify(prev.round.last)) return null;
      const sd = v.round.sides.find(x => x.seat === l.seat);
      const mine = v.round.sides.find(x => x.seat === v.me.seat);
      if (!sd || !sd.path) return null;
      const turnBy = mine ? mine.side : 0;
      const cells = [];
      for (let pos = l.from + 1; pos <= Math.min(l.to, 23); pos++) {
        const cell = stage.querySelector(`.th-board [data-k="${thTurn(sd.path[pos], turnBy).join(',')}"]`);
        if (cell) cells.push(cell);
      }
      return cells.length ? { key: `p${l.seat}-${l.pawn}`, cells } : null;
    };
    /** A new game on a dice board: the squares ripple out from the centre, then the pawns drop into place. */
    function boardBuild() {
      const board = stage.querySelector('.ld-board, .th-board');
      if (!board) return;
      const size = board.classList.contains('ld-board') ? 15 : 5;
      const mid = (size - 1) / 2;
      board.querySelectorAll('[data-k]').forEach(n => {
        const [r, c] = n.dataset.k.split(',').map(Number);
        const d = Math.abs(r - mid) + Math.abs(c - mid);
        n.animate([{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'none' }],
          { duration: 300, delay: 80 + d * (size > 5 ? 22 : 60), easing: EASE, fill: 'backwards' });
      });
      const last = 80 + mid * 2 * (size > 5 ? 22 : 60);
      setTimeout(() => Sound.play('board'), 80);
      setTimeout(() => Sound.play('board', { vol: 0.7, rate: 0.9 }), 80 + mid * (size > 5 ? 22 : 60));
      stage.querySelectorAll('[data-flip^="p"]').forEach((n, i) => {
        n.animate(
          [{ opacity: 0, transform: 'translateY(-26px) scale(1.4)' }, { opacity: 1, transform: 'translateY(2px) scale(.95)', offset: .75 }, { transform: 'none' }],
          { duration: 380, delay: last + i * 40, easing: 'ease-out', fill: 'backwards' });
        setTimeout(() => Sound.play('step'), last + i * 40 + 285);      // each pawn clicks down as it lands
      });
    }

    /** Your throw: the die rattles once, with its first wiggle (CSS die-nudge, 76% of 2.4 s). */
    let nudgedFor = null;
    function nudgeSound(v) {
      const r = v.round;
      const g = v.room.game;
      if ((g !== 'ludo' && g !== 'thaayam') || !r || r.phase !== 'turns' || r.turn_seat !== v.me.seat || r.stage !== 'roll') return;
      const key = JSON.stringify([r.id, r.last, r.bonus]);
      if (key === nudgedFor) return;
      nudgedFor = key;
      setTimeout(() => { if (stage.querySelector('.th-dice.is-mine')) Sound.play('nudge'); }, 1820);
    }

    Motion.boardFx = function (prev, v) { nudgeSound(v); };
    Motion.boardIn = function (v, prev) {
      nudgeSound(v);
      const pr = prev && prev.round;
      if (v.room.game === 'kallan_police' && pr && v.round && pr.no === v.round.no && pr.phase === 'guess' && v.round.phase === 'scored') kpReveal(v);
    };
    Motion.dealIn = function (v) {
      const g = v.room.game;
      if (g === 'rummy') dealFrom(stage.querySelectorAll('.hand .pc'), '.rm-deck');
      else if (g === 'kazhutha') dealFrom(stage.querySelectorAll('.kz-hand .pc'), '.kz-table');
      else if (g === 'kallan_police') dealChits(v);
      else if (g === 'ludo' || g === 'thaayam') boardBuild();
    };
    /** Where a card that left the table went: Kazhutha tricks are thrown away, or picked up by whoever was cut. */
    Motion.exitTo = function (key, v, prev) {
      const pr = prev && prev.round;
      // Rummy: someone took the open card; it flies to their chip (if it was me, it is in my hand: a normal move)
      if (v.room.game === 'rummy' && pr && v.round && key === 'c' + pr.discard_top && v.round.discard_count < pr.discard_count) {
        return `.opp[data-seat="${pr.turn_seat}"]`;
      }
      if (v.room.game !== 'kazhutha' || !key.startsWith('c')) return null;
      const last = (v.round && v.round.last) || (prev && prev.round && prev.round.last);
      if (last && last.type === 'cut' && last.taker != null && last.taker !== v.me.seat) return `.opp[data-seat="${last.taker}"]`;
      return '.kz-gone';
    };

    // Thaayam board -------------------------------------------------
    // The server sends board squares as [row, col]; we turn the board so your side is at the bottom.
    const thTurn = (rc, k) => { let [a, b] = rc; for (let i = 0; i < k; i++) [a, b] = [b, 4 - a]; return [a, b]; };
    const TH_SAFE = ['4,2', '2,4', '0,2', '2,0', '2,2'];
    const thPawn = (side, props = {}) => el('span', { class: `th-dot th-p${side}`, ...props }, icon('shape-' + side, 'dot-shape'));

    function renderThaayam(v) {
      const r = v.round;
      if (!r) { stage.append(el('section', { class: 'card', text: T('rm.dealing') })); return; }
      const me = v.me.seat;
      const sideOf = Object.fromEntries(r.sides.map(s => [s.seat, s.side]));
      const turnBy = sideOf[me] ?? 0;
      const vk = rc => thTurn(rc, turnBy).join(',');
      const myTurn = r.phase === 'turns' && r.turn_seat === me;

      let banner;
      if (r.phase === 'scored') {
        const last = v.room.current_round >= v.room.rounds_total;
        banner = el('div', { class: 'banner ' + (r.winner === me ? 'banner-good' : 'banner-bad') },
          el('strong', { text: T('th.win', { name: nameOf(r.winner) }) }),
          el('span', {}, TN(last ? 'kp.final_in' : 'kp.next_round', { t: timer() })));
      } else if (myTurn && r.stage === 'roll') {
        banner = el('div', { class: 'banner banner-act' }, el('strong', {}, TN('th.your_throw', { t: timer() })),
          r.bonus > 0 && el('span', { text: T('th.again') }));
      } else if (myTurn) {
        banner = el('div', { class: 'banner banner-act' }, el('strong', {}, TN('th.pick', { roll: r.roll, t: timer() })));
      } else {
        banner = el('div', { class: 'banner' }, el('span', {}, TN('rm.turn_of', { name: bold(nameOf(r.turn_seat)), t: timer() })),
          r.last && el('span', { class: 'muted', text: T('th.threw', { name: nameOf(r.last.seat), roll: r.last.roll }) }));
      }
      stage.append(banner);

      // players
      const opps = el('ul', { class: 'opps', 'aria-label': T('rm.players') });
      for (const sd of r.sides) {
        const p = v.players.find(x => x.seat === sd.seat) || { seat: sd.seat, name: '?', score: 0 };
        const waiting = r.pawns.filter(pw => pw.seat === sd.seat && pw.pos === -1).length;
        opps.append(el('li', { 'data-seat': sd.seat, class: 'opp' + (sd.seat === r.turn_seat ? ' opp-turn' : '') },
          el('div', { class: 'player-head' }, thPawn(sd.side, { 'aria-hidden': 'true' }),
            el('span', { class: 'seat-name', text: p.name }), badges(p)),
          el('span', { class: 'muted', text: `${T('th.home_n', { n: sd.home })} · ${T('th.waiting_n', { n: waiting })}` }),
          el('span', { class: 'muted' }, icon(sd.captured ? 'unlock' : 'lock'), ' ', T(sd.captured ? 'th.unlocked' : 'th.locked')),
          el('span', { class: 'opp-score' }, icon('trophy'), ' ' + p.score)));
      }
      stage.append(opps);

      // dice
      const shownRoll = r.roll ?? (r.last ? r.last.roll : null);
      const dice = el('section', { class: 'card th-dice' + (myTurn && r.stage === 'roll' ? ' is-mine' : '') },
        dieEl(shownRoll),
        myTurn && r.stage === 'roll' && el('button', {
          class: 'btn btn-primary btn-lg', type: 'button', 'data-sfx': 'dice', onclick: (e) => act('th_roll', {}, e.currentTarget),
        }, icon('dice'), T('th.throw')));

      // board
      const movable = new Map();   // my pawn's current square -> pawn index
      const targets = new Set();
      let bringOut = null;
      for (const m of r.movable) {
        const pw = r.pawns.find(x => x.seat === me && x.i === m.i);
        if (pw.pos === -1) bringOut = m.i;
        else movable.set(vk(pw.rc), m.i);
        targets.add(vk(m.rc));
      }
      const board = el('div', { class: 'th-board', role: 'grid', 'aria-label': T('th.board') });
      for (let row = 0; row < 5; row++) {
        for (let col = 0; col < 5; col++) {
          const key = row + ',' + col;
          const here = r.pawns.filter(pw => pw.rc && pw.pos < 24 && vk(pw.rc) === key);
          const inner = row > 0 && row < 4 && col > 0 && col < 4 && key !== '2,2';
          const cls = 'th-cell' + (TH_SAFE.includes(key) ? ' th-safe' : '') + (inner ? ' th-inner' : '')
            + (key === '2,2' ? ' th-centre' : '') + (targets.has(key) ? ' th-target' : '') + (movable.has(key) ? ' th-can' : '');
          const dots = el('span', { class: 'th-dots' }, here.map(pw =>
            thPawn(sideOf[pw.seat], { 'data-flip': `p${pw.seat}-${pw.i}`, title: T('th.pawn', { name: nameOf(pw.seat) }) })));
          const label = T('th.cell', { r: row + 1, c: col + 1 });
          board.append(movable.has(key)
            ? el('button', { class: cls, 'data-k': key, type: 'button', role: 'gridcell', 'aria-label': `${label}: ${T('th.move_here')}`,
              onclick: (e) => act('th_move', { pawn: movable.get(key) }, e.currentTarget) }, dots)
            : el('div', { class: cls, 'data-k': key, role: 'gridcell', 'aria-label': label }, dots,
              key === '2,2' && el('span', { class: 'th-home-count' }, r.sides.map(sd =>
                sd.home ? el('span', { class: `th-dot th-p${sd.side} th-count`, text: sd.home }) : null))));
        }
      }
      if (bringOut !== null) {
        dice.append(el('button', { class: 'btn btn-primary btn-lg', type: 'button', onclick: (e) => act('th_move', { pawn: bringOut }, e.currentTarget) },
          icon('plus'), T('th.bring_out')));
      }
      stage.append(el('section', { class: 'card th-wrap' }, board,
        el('p', { class: 'muted th-legend', text: T('th.legend') })), dice);
    }

    // Ludo board -------------------------------------------------------
    // The server sends squares as [row, col] on a 15×15 board where side 0's yard is top-left.
    // We turn the board so your own yard is at the bottom-left.
    // Each colour also has a shape, so colour is never the only clue.
    const pawnEl = (side, props = {}) => el('span', { class: `th-dot th-p${side}`, ...props }, icon('shape-' + side, 'dot-shape'));
    const ldCcw = ([r, c]) => [14 - c, r];
    const ldCw = ([r, c]) => [c, 14 - r];
    const ldCwN = (rc, n) => { for (let i = 0; i < n; i++) rc = ldCw(rc); return rc; };
    const LD_TRACK = (() => {
      const t = [];
      for (let c = 1; c <= 5; c++) t.push([6, c]);
      for (let r = 5; r >= 0; r--) t.push([r, 6]);
      t.push([0, 7], [0, 8]);
      for (let r = 1; r <= 5; r++) t.push([r, 8]);
      for (let c = 9; c <= 14; c++) t.push([6, c]);
      t.push([7, 14], [8, 14]);
      for (let c = 13; c >= 9; c--) t.push([8, c]);
      for (let r = 9; r <= 14; r++) t.push([r, 8]);
      t.push([14, 7], [14, 6]);
      for (let r = 13; r >= 9; r--) t.push([r, 6]);
      for (let c = 5; c >= 0; c--) t.push([8, c]);
      t.push([7, 0], [6, 0]);
      return t;
    })();

    function renderLudo(v) {
      const r = v.round;
      if (!r) { stage.append(el('section', { class: 'card', text: T('rm.dealing') })); return; }
      const me = v.me.seat;
      const sideOf = Object.fromEntries(r.sides.map(s => [s.seat, s.side]));
      const seatOfSide = Object.fromEntries(r.sides.map(s => [s.side, s.seat]));
      const turns = ((sideOf[me] ?? 0) + 1) % 4;               // quarter turns to bring my yard bottom-left
      const view = rc => { for (let i = 0; i < turns; i++) rc = ldCcw(rc); return rc; };
      const key = rc => view(rc).join(',');
      const at = rc => { const [a, b] = view(rc); return `grid-area: ${a + 1} / ${b + 1}`; };
      const myTurn = r.phase === 'turns' && r.turn_seat === me;
      const medal = n => ['🥇', '🥈', '🥉', '4'][n - 1] || String(n);

      // banner
      let banner;
      if (r.phase === 'scored') {
        const last = v.room.current_round >= v.room.rounds_total;
        banner = el('div', { class: 'banner ' + (r.winner === me ? 'banner-good' : 'banner-bad') },
          el('strong', { text: T('ld.done', { names: r.places.map((s, i) => `${medal(i + 1)} ${nameOf(s)}`).join('  ') }) }),
          el('span', {}, TN(last ? 'kp.final_in' : 'kp.next_round', { t: timer() })));
      } else if (myTurn && r.stage === 'roll') {
        banner = el('div', { class: 'banner banner-act' }, el('strong', {}, TN('th.your_throw', { t: timer() })),
          r.last && r.last.seat === me && r.last.roll === 6 && !r.last.three && el('span', { text: T('th.again') }));
      } else if (myTurn) {
        banner = el('div', { class: 'banner banner-act' }, el('strong', {}, TN('th.pick', { roll: r.roll, t: timer() })));
      } else {
        banner = el('div', { class: 'banner' }, el('span', {}, TN('rm.turn_of', { name: bold(nameOf(r.turn_seat)), t: timer() })),
          r.last && el('span', { class: 'muted', text: r.last.three ? `${nameOf(r.last.seat)}: ${T('ld.three')}`
            : T('th.threw', { name: nameOf(r.last.seat), roll: r.last.roll }) }));
      }
      if (myTurn && r.last && r.last.three) banner.append(el('span', { text: T('ld.three') }));
      stage.append(banner);

      // players
      const opps = el('ul', { class: 'opps', 'aria-label': T('rm.players') });
      for (const sd of r.sides) {
        const p = v.players.find(x => x.seat === sd.seat) || { seat: sd.seat, name: '?', score: 0 };
        opps.append(el('li', { 'data-seat': sd.seat, class: 'opp' + (sd.seat === r.turn_seat ? ' opp-turn' : '') },
          el('div', { class: 'player-head' },
            pawnEl(sd.side, { 'aria-hidden': 'true' }),
            el('span', { class: 'seat-name', text: p.name }), badges(p)),
          el('span', { class: 'muted', text: sd.place ? `${medal(sd.place)} ${T('ld.place', { n: sd.place })}`
            : `${T('ld.home_n', { n: sd.home, t: r.npawns })} · ${T('ld.yard_n', { n: sd.yard })}` }),
          el('span', { class: 'opp-score' }, icon('trophy'), ' ' + p.score)));
      }

      // dice
      const shownRoll = r.roll ?? (r.last ? r.last.roll : null);
      const dice = (el('section', { class: 'card th-dice ld-dice' + (myTurn && r.stage === 'roll' ? ' is-mine' : '') },
        dieEl(shownRoll),
        myTurn && r.stage === 'roll' && el('button', {
          class: 'btn btn-primary btn-lg', type: 'button', 'data-sfx': 'dice', onclick: (e) => act('ld_roll', {}, e.currentTarget),
        }, icon('dice'), T('th.throw'))));

      // what I can move
      const movable = new Map();   // shown square -> pawn index
      const targets = new Set();
      for (const m of r.movable) {
        const pw = r.pawns.find(x => x.seat === me && x.i === m.i);
        movable.set(key(pw.rc), m.i);
        targets.add(key(m.rc));
      }

      const board = el('div', { class: 'ld-board', role: 'group', 'aria-label': T('ld.board') });
      // yards
      for (let side = 0; side < 4; side++) {
        const a = view(ldCwN([0, 0], side)); const b = view(ldCwN([5, 5], side));
        const seat = seatOfSide[side];
        board.append(el('div', {
          class: `ld-yard ld-c${side}` + (seat == null ? ' ld-empty' : '') + (seat === r.turn_seat ? ' ld-turn' : ''),
          style: `grid-area: ${Math.min(a[0], b[0]) + 1} / ${Math.min(a[1], b[1]) + 1} / span 6 / span 6`,
          'aria-label': seat == null ? null : `${T('ld.yard')}: ${nameOf(seat)}`,
        }, seat == null ? null : el('span', { class: 'ld-yard-mark', 'aria-hidden': 'true' }, icon('pawn'))));
      }
      // centre: each colour's triangle points at its own lane
      const seg = { top: 'var(--th-cell)', right: 'var(--th-cell)', bottom: 'var(--th-cell)', left: 'var(--th-cell)' };
      for (let side = 0; side < 4; side++) {
        const [a, b] = view(ldCwN([7, 5], side));
        const dir = a < 7 ? 'top' : a > 7 ? 'bottom' : b < 7 ? 'left' : 'right';
        if (seatOfSide[side] != null) seg[dir] = `var(--p${side})`;
      }
      const homeHere = r.sides.filter(sd => sd.home > 0);
      board.append(el('div', {
        class: 'ld-centre', style: `grid-area: 7 / 7 / span 3 / span 3; background: conic-gradient(from -45deg, ${seg.top} 0 90deg, ${seg.right} 0 180deg, ${seg.bottom} 0 270deg, ${seg.left} 0 360deg)`,
      }, el('span', { class: 'ld-home' }, homeHere.map(sd => el('span', { class: `th-dot th-p${sd.side} th-count`, text: sd.home })))));

      // squares: the shared track and each colour's lane
      const cells = [];
      LD_TRACK.forEach((rc, i) => {
        const side = [0, 13, 26, 39].indexOf(i);
        const star = [8, 21, 34, 47].includes(i);
        cells.push({ rc, cls: 'ld-sq' + (side >= 0 ? ` ld-start ld-c${side}` : '') + (star ? ' ld-star' : '') });
      });
      for (let side = 0; side < 4; side++) {
        for (let c = 1; c <= 5; c++) cells.push({ rc: ldCwN([7, c], side), cls: `ld-sq ld-lane ld-c${side}` });
      }
      // yard slots, where pawns wait
      for (let side = 0; side < 4; side++) {
        for (const s of [[1, 1], [1, 4], [4, 1], [4, 4]]) cells.push({ rc: ldCwN(s, side), cls: 'ld-slot' });
      }
      const pawnsAt = new Map();
      for (const pw of r.pawns) {
        if (pw.pos === 56) continue;
        const k = key(pw.rc);
        if (!pawnsAt.has(k)) pawnsAt.set(k, []);
        pawnsAt.get(k).push(pw);
      }
      for (const c of cells) {
        const k = key(c.rc);
        const here = pawnsAt.get(k) || [];
        const can = movable.has(k);
        const cls = c.cls + (targets.has(k) ? ' ld-target' : '') + (can ? ' ld-can' : '');
        const dots = here.length ? el('span', { class: 'ld-dots' + (here.length > 1 ? ' ld-many' : '') }, here.map(pw =>
          pawnEl(sideOf[pw.seat], { 'data-flip': `p${pw.seat}-${pw.i}`, title: T('th.pawn', { name: nameOf(pw.seat) }) }))) : null;
        if (c.cls === 'ld-slot' && !here.length) continue;
        board.append(can
          ? el('button', { class: cls, type: 'button', style: at(c.rc), 'data-k': c.rc.join(','),
              'aria-label': here.some(pw => pw.pos === -1) ? T('ld.out') : T('th.move_here'),
              onclick: (e) => act('ld_move', { pawn: movable.get(k) }, e.currentTarget) }, dots)
          : el('div', { class: cls, style: at(c.rc), 'data-k': c.rc.join(',') }, c.cls.includes('ld-star') && icon('star', 'ld-star-ico'), dots));
      }
      // the board first, so it is on screen on a phone; then the die, then the players
      stage.append(opps, el('section', { class: 'card th-wrap ld-wrap' }, board,
        el('p', { class: 'muted th-legend', text: T('ld.legend') })), dice);
    }

    // S7 Final results
    function renderFinal(v) {
      const rummy = v.room.game === 'rummy' || v.room.game === 'kazhutha'; // fewest points wins
      // same rules as the server's "Game over" message: players who left can't win, and equal scores share a place
      const better = (a, b) => (rummy ? a.score - b.score : b.score - a.score);
      const playing = v.players.filter(p => !p.left).sort(better);
      const ranked = [...playing, ...(rummy ? [] : v.players.filter(p => p.left).sort(better))];
      const place = p => (p.left ? null : 1 + playing.filter(q => better(q, p) < 0).length);
      const winners = playing.filter(p => place(p) === 1);
      const medals = ['🥇', '🥈', '🥉'];
      const medalOf = p => (p.left ? '–' : medals[place(p) - 1] || String(place(p)));
      // the big moment plays once per finished game, not again on every redraw of the same result
      const finalKey = v.room.code + ':' + v.room.rounds_total + ':' + ranked.map(p => p.seat + '=' + p.score).join(',');
      const fresh = S.finalKey !== finalKey;
      S.finalKey = finalKey;
      const iWon = winners.some(p => p.seat === v.me.seat);
      const list = el('ol', { class: 'ranking' });
      ranked.forEach((p, i) => list.append(el('li', { class: 'rank' + (place(p) === 1 ? ' rank-top' : ''), style: `--i: ${i}` },
        el('span', { class: 'rank-medal', 'aria-hidden': 'true', text: medalOf(p) }),
        el('span', { class: 'seat-name', text: p.name }), badges(p),
        el('b', { class: 'rank-score', 'data-score': String(p.score), text: String(p.score) }))));

      const lines = ranked.map(p => `${p.left ? '–' : medals[place(p) - 1] || place(p) + '.'} ${p.name} — ${p.score}`);
      const home = location.href.replace(/room\.php.*$/, '');
      const shareText = T('final.share_text', {
        game: T('game.' + v.room.game), rounds: roundsLabel(v.room), lines: lines.join('\n'), url: home,
      });

      stage.append(el('section', { class: 'card stack final-card' + (fresh ? ' is-fresh' : '') },
        el('div', { class: 'result-hero ' + (iWon ? 'is-win' : 'is-lose') },
          el('span', { class: 'rh-rays', 'aria-hidden': 'true' }),
          el('span', { class: 'rh-badge', 'aria-hidden': 'true' }, icon(iWon ? 'trophy' : 'medal')),
          el('strong', { class: 'rh-title', text: T(iWon ? 'fx.you_win' : 'fx.good_game') })),
        el('p', { class: 'eyebrow', text: T(rummy ? 'final.over_rummy' : 'final.over') }),
        winners.length > 0 && el('h2', { text: winners.length === 1 ? T('final.wins', { name: winners[0].name })
          : T('final.tie', { names: winners.map(p => p.name).join(' & ') }) }),
        list,
        v.me.is_host
          ? el('button', { class: 'btn btn-primary btn-lg', type: 'button', onclick: (e) => act('rematch', {}, e.currentTarget) }, T('final.rematch'))
          : el('p', { class: 'muted', text: T('final.waiting_host') }),
        el('div', { class: 'share' },
          el('a', { class: 'btn btn-wa', href: 'https://wa.me/?text=' + encodeURIComponent(shareText), target: '_blank', rel: 'noopener' }, icon('whatsapp'), T('final.share')),
          el('a', { class: 'btn btn-ghost', href: 'index.php', text: T('final.new_room') }))));
      // scores count up from 0 once, after the rows have slid in
      if (fresh && !calm.matches) {
        stage.querySelectorAll('.final-card .rank-score').forEach((b, i) => {
          const to = Number(b.dataset.score) || 0;
          b.textContent = '0';
          const t0 = performance.now() + 500 + i * 90;
          const step = (now) => {
            const k = Math.min(1, Math.max(0, (now - t0) / 700));
            b.textContent = String(Math.round(to * (1 - Math.pow(1 - k, 3))));
            if (k < 1 && b.isConnected) requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        });
      }
    }

    Object.assign(RENDER, { kallan_police: renderKP, rummy: renderRummy, kazhutha: renderKazhutha, thaayam: renderThaayam, ludo: renderLudo });
    setMin(minimized, true);
    poll();
  }

  // ------------------------------------------------------------ icon motion
  // Every own icon has its own short move (style.css, "own icons"). It plays once when its button is pressed, when a
  // mouse moves onto it, and on the home page the game tiles take turns so the screen feels alive.
  const playIcons = (host) => {
    host.querySelectorAll('svg.ico').forEach((s) => {
      s.classList.remove('is-anim');
      void s.getBoundingClientRect();
      s.classList.add('is-anim');
      clearTimeout(s._icoT);
      s._icoT = setTimeout(() => s.classList.remove('is-anim'), 1000);
    });
  };
  const icoHost = (t) => t instanceof Element && t.closest('a, button, summary, label, [role=button], .game-tile');
  document.addEventListener('pointerdown', (e) => { const h = icoHost(e.target); if (h) playIcons(h); }, { passive: true });
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const h = icoHost(e.target);
    if (h && !h.contains(e.relatedTarget)) playIcons(h);
  }, { passive: true });
  if (document.body.dataset.page === 'home') {
    const calmIco = window.matchMedia('(prefers-reduced-motion: reduce)');
    let turn = 0;
    setInterval(() => {
      if (document.hidden || calmIco.matches) return;
      const tiles = [...document.querySelectorAll('.gt-icon')].filter((t) => t.offsetParent);
      if (tiles.length) playIcons(tiles[turn++ % tiles.length]);
    }, 2200);
  }

  // ------------------------------------------------------------ boot
  const page = document.body.dataset.page;
  if (page === 'home') initHome();
  else if (page === 'join') initJoin();
  else if (page === 'room') initRoom();
})();
