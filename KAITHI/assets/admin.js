/* KAITHI developer page. */
(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  function el(tag, props, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat()) if (c != null && c !== false) n.append(c instanceof Node ? c : document.createTextNode(String(c)));
    return n;
  }
  async function api(action, body) {
    const opts = { method: body ? 'POST' : 'GET', headers: { 'X-KG': '1' }, credentials: 'same-origin' };
    if (body) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    const r = await fetch('api.php?action=' + action, opts);
    const j = await r.json();
    if (!j.ok) { const e = new Error(j.message); e.code = j.error; throw e; }
    return j;
  }
  const say = (node, msg) => { node.textContent = msg || ''; node.hidden = !msg; };
  const toast = (m) => (window.KG_SHELL ? window.KG_SHELL.toast(m) : alert(m));
  const when = (s) => (s ? new Date(s.replace(' ', 'T') + 'Z').toLocaleString() : '—');
  const mb = (b) => (b / 1048576).toFixed(1) + ' MB';

  function showLogin() {
    $('#login').hidden = false;
    $('#dash').hidden = true;
    $('#logout').hidden = true;
    $('#who').textContent = '';
    $('#login [name=username]').focus();
  }

  async function load() {
    let d;
    try {
      d = await api('dev_overview');
    } catch (e) {
      if (e.code === 'dev_login') return showLogin();
      say($('#login-error'), e.message);
      return showLogin();
    }
    $('#login').hidden = true;
    $('#dash').hidden = false;
    $('#logout').hidden = false;
    $('#who').textContent = 'Logged in as ' + d.me;

    // stats
    const s = d.stats;
    const stats = [['Version', s.version], ['Players', s.players], ['Active 24h', s.active_24h], ['Games playing', s.rooms_playing],
      ['Rooms waiting', s.rooms_waiting], ['Open tables', s.open_tables], ['Notification users', s.subscribers],
      ['Devices', s.devices], ['Notifications today', s.notifs_today],
      ['Voice relay', s.voice_relay.ok ? s.voice_relay.how + ' ✓' : (s.voice_relay.how === 'none' ? 'Not set' : 'Not working')]];
    $('#stats').replaceChildren(...stats.flatMap(([k, v]) => [el('div', { class: 'stat' }, el('dt', { text: k }), el('dd', { text: String(v) }))]));
    $('#push-warning').hidden = !!s.push_ready;
    $('#relay-warning').hidden = s.voice_relay.ok;
    $('#relay-warning').textContent = s.voice_relay.how === 'none'
      ? 'Voice relay is not set: a few phones on some mobile networks can\'t join each other\'s voice chat. Add Metered in config.php (see SETUP.md).'
      : 'Voice relay is set (' + s.voice_relay.how + ') but no relay came back: check the Metered app name and API key in config.php.';
    $('#cur-version').textContent = s.version;

    // app link + QR
    const link = d.app.app_url;
    $('#app-link').value = link;
    $('#wa-link').href = 'https://wa.me/?text=' + encodeURIComponent('🎲 Play Kerala games with me on KAITHI: ' + link);
    if (window.qrcode) {
      const qr = window.qrcode(0, 'M');
      qr.addData(link);
      qr.make();
      $('#qr').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
      $('#qr-download').href = qr.createDataURL(10, 4);
    } else {
      $('#qr').textContent = 'QR library did not load (offline?).';
    }

    // releases
    $('#releases').replaceChildren(...(d.releases.length ? d.releases.map(r => {
      const current = r.version === s.version && r.published_at;
      const notify = el('input', { type: 'checkbox', checked: true, 'aria-label': 'Also notify everyone' });
      return el('li', { class: 'row' + (current ? ' row-current' : '') },
        el('div', {},
          el('strong', { text: 'v' + r.version }), ' ',
          current ? el('span', { class: 'badge badge-me', text: 'Current' }) : (r.published_at ? el('span', { class: 'badge', text: 'Old' }) : el('span', { class: 'badge badge-warn', text: 'Draft' })),
          el('p', { class: 'muted', text: r.notes || '(no notes)' }),
          el('small', { class: 'muted', text: (Number(r.has_apk) ? 'APK ' + mb(r.file_size) + ' · sha256 ' + r.sha256.slice(0, 12) + '… · ' : 'Web update only · ') + 'created ' + when(r.created_at) })),
        el('div', { class: 'row-actions' },
          !r.published_at && el('label', { class: 'check' }, notify, ' Notify everyone'),
          !r.published_at && el('button', { class: 'btn btn-primary btn-sm', type: 'button', onclick: async () => {
            if (!confirm('Publish v' + r.version + '? Every open KAITHI will offer the update.')) return;
            try { const j = await api('dev_publish', { id: r.id, notify: notify.checked }); toast('Published v' + j.version + (j.notified ? ' · notified ' + j.notified : '')); load(); }
            catch (e) { toast(e.message); }
          } }, 'Publish'),
          !current && el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: async () => {
            if (!confirm('Delete v' + r.version + '? This also deletes its .apk.')) return;
            try { await api('dev_release_delete', { id: r.id }); load(); } catch (e) { toast(e.message); }
          } }, 'Delete')));
    }) : [el('li', { class: 'muted', text: 'No releases yet.' })]));

    // broadcasts
    $('#broadcasts').replaceChildren(...(d.broadcasts.length ? d.broadcasts.map(b => {
      const body = JSON.parse(b.body);
      const title = body.title || ('Update ' + (body.p && body.p.version || ''));
      return el('li', { class: 'row' }, el('div', {}, el('strong', { text: title }), el('p', { class: 'muted', text: body.text || (body.p && body.p.notes) || '' }),
        el('small', { class: 'muted', text: when(b.sent_at) + ' · ' + b.recipients + ' people · ' + b.opened + ' opened' })));
    }) : [el('li', { class: 'muted', text: 'Nothing sent yet.' })]));

    // developers
    $('#devs').replaceChildren(...d.developers.map(v => el('li', { class: 'row' },
      el('div', {}, el('strong', { text: v.username }), el('small', { class: 'muted', text: ' · last login ' + when(v.last_login_at) })),
      v.username !== d.me && el('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: async () => {
        if (!confirm('Remove developer ' + v.username + '?')) return;
        try { await api('dev_remove', { id: v.id }); load(); } catch (e) { toast(e.message); }
      } }, 'Remove'))));
  }

  $('#login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    say($('#login-error'), '');
    try {
      await api('dev_login', { username: f.get('username'), password: f.get('password') });
      e.target.reset();
      load();
    } catch (err) { say($('#login-error'), err.message); }
  });
  $('#logout').addEventListener('click', async () => { await api('dev_logout', {}).catch(() => {}); showLogin(); });
  $('#copy-link').addEventListener('click', async (e) => {
    try { await navigator.clipboard.writeText($('#app-link').value); e.target.textContent = 'Copied!'; }
    catch { $('#app-link').select(); }
  });

  // upload with a progress bar (XHR gives upload progress; fetch does not)
  $('#release-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const form = e.target;
    const bar = $('#upload-progress');
    const btn = form.querySelector('button[type=submit]');
    say($('#release-error'), '');
    const xhr = new XMLHttpRequest();
    xhr.open('POST', 'admin_upload.php');
    xhr.setRequestHeader('X-KG', '1');
    xhr.upload.onprogress = (ev) => { if (ev.lengthComputable) bar.value = Math.round(ev.loaded / ev.total * 100); };
    xhr.onload = () => {
      bar.hidden = true;
      btn.disabled = false;
      let j = {};
      try { j = JSON.parse(xhr.responseText); } catch { j = { message: 'Upload failed (' + xhr.status + ')' }; }
      if (!j.ok) { say($('#release-error'), j.message || 'Upload failed'); return; }
      form.reset();
      toast('Saved. Press Publish when you are ready.');
      load();
    };
    xhr.onerror = () => { bar.hidden = true; btn.disabled = false; say($('#release-error'), 'Network error'); };
    bar.hidden = false;
    bar.value = 0;
    btn.disabled = true;
    xhr.send(new FormData(form));
  });

  $('#broadcast-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    say($('#broadcast-error'), '');
    if (!confirm('Send this notification to everyone?')) return;
    try {
      const j = await api('dev_broadcast', { title: f.get('title'), text: f.get('text'), url: f.get('url') });
      e.target.reset();
      toast('Sent to ' + j.recipients + ' people');
      load();
    } catch (err) { say($('#broadcast-error'), err.message); }
  });

  $('#dev-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    say($('#dev-error'), '');
    try {
      await api('dev_add', { username: f.get('username'), password: f.get('password') });
      e.target.reset();
      toast('Developer added');
      load();
    } catch (err) { say($('#dev-error'), err.message); }
  });

  load();
})();
