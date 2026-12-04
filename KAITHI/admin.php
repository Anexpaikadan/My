<?php
// Developer page: app link + QR, releases and updates, notifications, developers. English only.
declare(strict_types=1);
require __DIR__ . '/lib/bootstrap.php';
require __DIR__ . '/lib/layout.php';

header('X-Robots-Tag: noindex, nofollow');
header('Cache-Control: no-store');
page_head('KAITHI · Developer', 'admin', [], [], [QR_LIB, 'assets/admin.js?v=' . ASSET_VERSION]);
$maxUpload = ini_get('upload_max_filesize');
?>
<main class="wrap admin">
  <header class="admin-head">
    <img src="assets/icons/icon-192.png" alt="" width="44" height="44">
    <div><strong>KAITHI developer</strong><br><span class="muted" id="who"></span></div>
    <button id="logout" class="btn btn-ghost btn-sm" type="button" hidden>Log out</button>
  </header>

  <!-- login -->
  <form id="login" class="card stack narrow" hidden>
    <h1>Developer login</h1>
    <label class="field"><span>Username</span><input name="username" autocomplete="username" required></label>
    <label class="field"><span>Password</span><input name="password" type="password" autocomplete="current-password" required></label>
    <p class="error" id="login-error" role="alert" hidden></p>
    <button class="btn btn-primary btn-lg btn-block" type="submit">Log in</button>
    <p class="muted small">No account yet? On the server run <code>php tools/create_developer.php yourname</code>.</p>
  </form>

  <div id="dash" hidden>
    <section class="card">
      <h2>Today</h2>
      <dl id="stats" class="stats"></dl>
      <p id="relay-warning" class="notice" hidden></p>
      <p id="push-warning" class="notice" hidden>Push is not set up: run <code>php tools/make_keys.php</code> and paste the lines into config.php.</p>
    </section>

    <section class="card admin-grid">
      <div class="stack">
        <h2>App link</h2>
        <p class="muted">Share this so people can install KAITHI. The QR code opens the same page.</p>
        <label class="field"><span>Link</span><input id="app-link" readonly></label>
        <div class="share">
          <button id="copy-link" class="btn btn-ghost" type="button">Copy link</button>
          <a id="wa-link" class="btn btn-wa" target="_blank" rel="noopener">🟢 WhatsApp</a>
          <a id="qr-download" class="btn btn-ghost" download="kaithi-qr.gif">Download QR</a>
        </div>
      </div>
      <div id="qr" class="qr" aria-label="QR code for the app link" role="img"></div>
    </section>

    <section class="card stack">
      <h2>New update</h2>
      <p class="muted">Upload a release: a version number, what’s new, and (optional) the Android <code>.apk</code>.
        Publishing it makes every open KAITHI show “New version ready → Update now”.
        Website code itself is uploaded with Hostinger’s File Manager or Git, not here.</p>
      <form id="release-form" class="stack">
        <label class="field"><span>Version (newer than <b id="cur-version"></b>)</span><input name="version" placeholder="1.1.0" pattern="\d{1,3}\.\d{1,3}\.\d{1,4}" required></label>
        <label class="field"><span>What’s new (shown to players)</span><textarea name="notes" maxlength="1000" rows="3" placeholder="New game: Thaayam! Faster Rummy."></textarea></label>
        <label class="field"><span>Android app file (.apk, optional, max <?= h($maxUpload) ?> on this server)</span><input name="apk" type="file" accept=".apk,application/vnd.android.package-archive"></label>
        <progress id="upload-progress" max="100" value="0" hidden></progress>
        <p class="error" id="release-error" role="alert" hidden></p>
        <button class="btn btn-primary btn-lg" type="submit">Save update</button>
      </form>
      <h3>Releases</h3>
      <ul id="releases" class="rows"></ul>
    </section>

    <section class="card stack">
      <h2>Send a notification</h2>
      <p class="muted">Goes to the Alerts inbox of everyone seen in the last 30 days, and pops up on phones that turned notifications on.</p>
      <form id="broadcast-form" class="stack">
        <label class="field"><span>Title</span><input name="title" maxlength="60" required placeholder="Weekend Rummy night!"></label>
        <label class="field"><span>Message</span><textarea name="text" maxlength="240" rows="2" required placeholder="Open tables are busy tonight. Jump in."></textarea></label>
        <label class="field"><span>When tapped, open</span>
          <select name="url"><option value="index.php">Home</option><option value="index.php?go=online">Play online</option><option value="app.php">Get the app</option></select>
        </label>
        <p class="error" id="broadcast-error" role="alert" hidden></p>
        <button class="btn btn-primary btn-lg" type="submit">Send to everyone</button>
      </form>
      <h3>Sent</h3>
      <ul id="broadcasts" class="rows"></ul>
    </section>

    <section class="card stack">
      <h2>Developers</h2>
      <p class="muted">People who can open this page.</p>
      <ul id="devs" class="rows"></ul>
      <form id="dev-form" class="stack">
        <div class="admin-grid">
          <label class="field"><span>Username</span><input name="username" autocomplete="off" required pattern="[A-Za-z0-9_.\-]{3,40}"></label>
          <label class="field"><span>Password (10+ characters)</span><input name="password" type="password" autocomplete="new-password" minlength="10" required></label>
        </div>
        <p class="error" id="dev-error" role="alert" hidden></p>
        <button class="btn btn-ghost btn-lg" type="submit">Add developer</button>
      </form>
    </section>
  </div>
</main>
</body>
</html>
