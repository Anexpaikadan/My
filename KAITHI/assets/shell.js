/* KAITHI app shell: install / notification / update popups, alerts inbox, app-like touches. Every page loads this. */
(() => {
  'use strict';

  const I18N = window.KG_I18N || { lang: 'en', s: {} };
  const T = (k, p = {}) => (I18N.s[k] ?? k).replace(/\{(\w+)\}/g, (m, x) => (p[x] != null ? String(p[x]) : m));
  const $ = (s) => document.querySelector(s);
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  };
  function el(tag, props, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k === 'html') n.innerHTML = v;            // only ever used with our own static SVG
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) {
      if (c == null || c === false) continue;
      n.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return n;
  }
  async function api(action, { body = null, query = {} } = {}) {
    const headers = { 'X-KG': '1' };
    const tok = store.get('kg_token');
    if (tok) headers['X-Player-Token'] = tok;
    const opts = { method: body ? 'POST' : 'GET', headers, credentials: 'same-origin' };
    if (body) { headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    const res = await fetch('api.php?' + new URLSearchParams({ action, ...query }), opts);
    const j = await res.json();
    if (!j.ok) { const e = new Error(j.message); e.code = j.error; throw e; }
    return j;
  }
  function toast(text) {
    // one toast at a time (the newest wins); it fades out instead of vanishing
    document.querySelectorAll('.toast').forEach(n => n.remove());
    const t = el('div', { class: 'toast', role: 'status', text });
    document.body.append(t);
    setTimeout(() => { t.classList.add('is-out'); setTimeout(() => t.remove(), 200); }, 3500);
  }

  const page = document.body.dataset.page;
  const quietPage = page === 'room' || page === 'admin';    // no install nagging mid-game or on the developer page
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  document.documentElement.classList.toggle('is-app', standalone);
  const snoozed = (k) => Date.now() - (Number(store.get(k)) || 0) < 3 * 864e5;   // asked in the last 3 days
  const ICON = 'assets/icons/icon-192.png';

  // ---------------------------------------------------------------- feel: an app, not a web page
  // Keep the screen on while KAITHI is open. Phones drop the lock whenever the app is hidden, so take it again on return.
  const Awake = { lock: null };
  async function keepAwake() {
    if (!('wakeLock' in navigator) || document.hidden || Awake.lock) return;
    try {
      Awake.lock = await navigator.wakeLock.request('screen');
      Awake.lock.addEventListener('release', () => { Awake.lock = null; });
    } catch { /* low battery mode or not allowed yet: the next tap tries again */ }
  }
  keepAwake();
  document.addEventListener('visibilitychange', keepAwake);
  document.addEventListener('pointerdown', keepAwake, { passive: true });
  window.KG_AWAKE = () => !!Awake.lock;                     // for tests
  // No long-press menu, no dragging pictures or links out: only typing fields and chat keep them.
  const textish = (t) => t.closest && t.closest('input, textarea, select, [contenteditable], .msg-body');
  document.addEventListener('contextmenu', (e) => { if (!textish(e.target)) e.preventDefault(); });
  document.addEventListener('dragstart', (e) => { if (e.target.closest && e.target.closest('img, a, svg')) e.preventDefault(); });
  document.addEventListener('touchstart', () => {}, { passive: true }); // lets iPhones show the pressed look (:active)

  // A tiny buzz on taps (Android).
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.btn, .tab, .choice, button, .pc, .th-cell, .th-target, .ld-can, .game-bubble')) return;
    if (navigator.vibrate && store.get('kg_sound') !== 'off') { try { navigator.vibrate(8); } catch { /* ignore */ } }
  }, { passive: true });

  // ---------------------------------------------------------------- bottom sheet (all popups use it)
  let openSheet = null;
  function sheet({ icon = ICON, title, text, body, actions = [] }) {
    if (openSheet) openSheet.close();
    const id = 'sheet-' + Math.random().toString(36).slice(2);
    const prevFocus = document.activeElement;
    const box = el('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': id },
      el('span', { class: 'sheet-grip', 'aria-hidden': 'true' }),
      icon && el('img', { class: 'sheet-icon', src: icon, alt: '' }),
      el('h2', { id, text: title }),
      text && el('p', { class: 'sheet-text', text }),
      body,
      el('div', { class: 'sheet-actions' }, actions.map(a => el('button', {
        class: 'btn btn-lg btn-block ' + (a.primary ? 'btn-primary' : 'btn-ghost'), type: 'button',
        onclick: async (e) => { if (a.onClick) await a.onClick(e); if (!a.keepOpen) api_close(); },
      }, a.label))));
    const back = el('div', { class: 'sheet-backdrop', onclick: (e) => { if (e.target === back) api_close(); } }, box);
    const onKey = (e) => { if (e.key === 'Escape') api_close(); };
    function api_close() {
      back.classList.add('is-closing');
      document.removeEventListener('keydown', onKey);
      setTimeout(() => back.remove(), 180);
      if (openSheet && openSheet.box === box) openSheet = null;
      if (prevFocus && prevFocus.focus) prevFocus.focus();
    }
    document.addEventListener('keydown', onKey);
    document.body.append(back);
    (box.querySelector('.btn-primary') || box.querySelector('button'))?.focus();
    openSheet = { box, close: api_close };
    return openSheet;
  }

  // ---------------------------------------------------------------- service worker + "Update now"
  let reg = null;
  if ('serviceWorker' in navigator) {
    let reloading = false;
    // Reload only when a new version replaces one that already ran this page ("Update now"). On a first visit
    // the worker claims the page as it installs: that is not an update, and reloading then threw new players
    // back to the start a moment after they arrived.
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloading || !hadController) return;
      reloading = true;
      location.reload();
    });
    window.addEventListener('load', async () => {
      try {
        reg = await navigator.serviceWorker.register('sw.php', { scope: './' });
        const offer = (w) => { if (w && navigator.serviceWorker.controller) offerUpdate(w); };
        offer(reg.waiting);
        reg.addEventListener('updatefound', () => {
          const w = reg.installing;
          if (w) w.addEventListener('statechange', () => { if (w.state === 'installed') offer(w); });
        });
        setInterval(() => reg.update().catch(() => {}), 15 * 60 * 1000);
        document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
      } catch { /* no offline support in this browser; the site still works */ }
    });
  }
  async function offerUpdate(worker) {
    let info = {};
    try { info = await api('app_info'); } catch { /* still offer */ }
    sheet({
      title: T('pwa.update_title'),
      text: T('pwa.update_text', { version: info.version || '' }),
      body: info.notes ? el('p', { class: 'sheet-notes', text: info.notes }) : null,
      actions: [
        { label: T('pwa.update_btn'), primary: true, onClick: () => worker.postMessage('skipWaiting') },
        { label: T('pwa.later') },
      ],
    });
  }

  // ---------------------------------------------------------------- install
  let deferred = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    document.documentElement.classList.add('can-install');
    if (!quietPage && !standalone && !snoozed('kg_install_snooze')) setTimeout(showInstall, 2500);
  });
  function showInstall() {
    if (!deferred) { if (isIOS) iosInstall(); return; }
    sheet({
      title: T('pwa.install_title'), text: T('pwa.install_text'),
      actions: [
        { label: T('pwa.install_btn'), primary: true, onClick: async () => {
          deferred.prompt();
          const choice = await deferred.userChoice;
          deferred = null;
          document.documentElement.classList.remove('can-install');
          if (choice.outcome === 'accepted') afterInstall();
        } },
        { label: T('pwa.later'), onClick: () => store.set('kg_install_snooze', Date.now()) },
      ],
    });
  }
  const SHARE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3M7 8l5-5 5 5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>';
  function iosInstall() {
    sheet({
      title: T('pwa.ios_title'),
      body: el('ol', { class: 'sheet-steps' },
        el('li', {}, el('span', { class: 'step-icon', html: SHARE_SVG }), T('pwa.ios_step1')),
        el('li', {}, el('span', { class: 'step-icon', text: '＋' }), T('pwa.ios_step2')),
        el('li', {}, el('img', { class: 'step-app', src: ICON, alt: '' }), T('pwa.ios_step3'))),
      actions: [{ label: T('pwa.ok'), primary: true, onClick: () => store.set('kg_install_snooze', Date.now()) }],
    });
  }
  if (isIOS && !standalone && !quietPage && !snoozed('kg_install_snooze')) setTimeout(iosInstall, 2500);
  window.addEventListener('appinstalled', () => { deferred = null; afterInstall(); });
  function afterInstall() {
    store.set('kg_installed', '1');
    setTimeout(askNotifications, 700);   // straight after installing: offer notifications
  }
  // first time the installed app is opened
  if (standalone && !quietPage && 'Notification' in window && Notification.permission === 'default' && !snoozed('kg_notif_snooze')) {
    setTimeout(askNotifications, 1500);
  }

  // ---------------------------------------------------------------- notifications
  const pushOK = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  function b64ToBytes(s) {
    const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4));
    return Uint8Array.from(b, c => c.charCodeAt(0));
  }
  async function ensurePlayer() {
    if (store.get('kg_token')) return;
    const j = await api('hello', { body: { nickname: store.get('kg_nick') || 'Player' } });
    store.set('kg_token', j.token);
  }
  function askNotifications() {
    if (!pushOK()) { if (isIOS && !standalone) iosInstall(); return; }
    if (Notification.permission !== 'default') return;
    sheet({
      title: T('pwa.notif_title'), text: T('pwa.notif_text'),
      actions: [
        { label: T('pwa.notif_btn'), primary: true, onClick: enablePush },
        { label: T('pwa.later'), onClick: () => store.set('kg_notif_snooze', Date.now()) },
      ],
    });
  }
  async function enablePush() {
    if (!pushOK()) { toast(T('pwa.notif_unsupported')); return false; }
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { toast(T('pwa.notif_blocked')); return false; }
    try {
      await ensurePlayer();
      const info = await api('app_info');
      if (!info.push_key) throw new Error('push not set up');
      const r = reg || await navigator.serviceWorker.ready;
      let sub = await r.pushManager.getSubscription();
      if (!sub) sub = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(info.push_key) });
      await api('push_subscribe', { body: { endpoint: sub.endpoint } });
      toast(T('pwa.notif_on'));
      return true;
    } catch {
      toast(T('pwa.notif_unsupported'));
      return false;
    }
  }
  async function disablePush() {
    try {
      const r = reg || await navigator.serviceWorker.ready;
      const sub = await r.pushManager.getSubscription();
      if (sub) {
        await api('push_unsubscribe', { body: { endpoint: sub.endpoint } }).catch(() => {});
        await sub.unsubscribe();
      }
    } catch { /* already off */ }
    toast(T('pwa.notif_off'));
  }

  // ---------------------------------------------------------------- alerts inbox (bell tab)
  async function refreshBadge() {
    const b = $('#alerts-badge');
    if (!b || !store.get('kg_token')) return;
    try {
      const d = await api('notif_list');
      b.hidden = !d.unread;
      b.textContent = d.unread > 9 ? '9+' : String(d.unread);
    } catch (e) {
      // a saved login the server no longer knows (old players are cleaned up): forget it, a fresh one is made when needed
      if (e.code === 'no_player') { try { localStorage.removeItem('kg_token'); } catch { /* ignore */ } }
    }
  }
  async function openAlerts() {
    let d = { items: [], unread: 0, subscribed: false };
    if (store.get('kg_token')) { try { d = await api('notif_list'); } catch { /* offline */ } }
    const on = d.subscribed && 'Notification' in window && Notification.permission === 'granted';
    const list = d.items.length
      ? el('ul', { class: 'alerts' }, d.items.map(n => el('li', { class: 'alert' + (n.read ? '' : ' alert-new') },
        el('a', { href: n.url || 'index.php', class: 'alert-link' },
          el('strong', { text: n.title }), el('span', { text: n.text }),
          el('time', { text: new Date(n.at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) })))))
      : el('p', { class: 'muted', text: T('notif.empty') });
    sheet({
      icon: null, title: T('notif.panel'), body: list,
      actions: [
        { label: on ? T('notif.disable') : T('notif.enable'), primary: !on, onClick: on ? disablePush : enablePush },
        { label: T('pwa.close') },
      ],
    });
    if (d.unread) api('notif_read', { body: {} }).then(refreshBadge).catch(() => {});
  }
  document.addEventListener('click', (e) => { if (e.target.closest('[data-open-alerts]')) openAlerts(); });
  if ($('#alerts-badge')) { refreshBadge(); setInterval(refreshBadge, 60000); }

  // ---------------------------------------------------------------- tab bar shortcut: "Online" highlights the button
  if (page === 'home' && new URLSearchParams(location.search).get('go') === 'online') {
    const q = $('#quick-btn');
    const hint = $('#online-hint');
    if (hint) hint.hidden = false;           // pick a game first; its sheet then shows Play online, pulsing
    if (q) q.classList.add('pulse');
  }

  // ---------------------------------------------------------------- Get-the-app page
  if (page === 'app') {
    const btn = $('#install-btn');
    if (standalone) {
      $('#installed-note').hidden = false;
      if (btn) btn.hidden = true;
    } else if (btn) {
      btn.addEventListener('click', () => (deferred ? showInstall() : (isIOS ? iosInstall() : toast(T('app.ios_hint')))));
    }
    $('#notif-btn')?.addEventListener('click', () => (Notification.permission === 'default' ? askNotifications() : enablePush()));
    const qrBox = $('#qr');
    if (qrBox && window.qrcode) {
      const qr = window.qrcode(0, 'M');
      qr.addData(qrBox.dataset.url);
      qr.make();
      qrBox.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
      qrBox.querySelector('svg')?.setAttribute('role', 'img');
      qrBox.querySelector('svg')?.setAttribute('aria-label', T('app.scan'));
    } else if (qrBox) {
      // the QR library comes from a CDN: offline (or with the CDN down) show the link in words, not a blank square
      qrBox.classList.add('qr-off');
      qrBox.textContent = qrBox.dataset.url.replace(/^https?:\/\//, '').replace(/\/$/, '');
    }
  }

  window.KG_SHELL = { showInstall, askNotifications, enablePush, sheet, toast };
})();
