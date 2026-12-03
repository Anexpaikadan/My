<?php
// "Get the app": install on this phone, Android .apk download, QR code, share on WhatsApp.
declare(strict_types=1);
require __DIR__ . '/lib/bootstrap.php';
require __DIR__ . '/lib/layout.php';

$info = app_info();
$url = base_url() . '/app.php';
$share = 'https://wa.me/?text=' . rawurlencode(t('app.share_text', ['url' => $url]));
$og = ['og:type' => 'website', 'og:site_name' => 'KAITHI', 'og:title' => 'KAITHI · ' . t('app.get'),
       'og:description' => t('app.lead'), 'og:url' => $url];
if (is_file(__DIR__ . '/assets/og.png')) {
    $og['og:image'] = base_url() . '/assets/og.png';
}
page_head('KAITHI · ' . t('app.get'), 'app', $og, [], [QR_LIB]);
?>
<main class="wrap narrow app-page">
  <header class="hero">
    <img class="app-icon" src="assets/icons/icon-512.png?v=<?= ASSET_VERSION ?>" alt="KAITHI" width="112" height="112">
    <h1 class="wordmark"><span class="wordmark-name">KAITHI</span></h1>
    <p class="muted"><?= h(t('app.lead')) ?></p>
    <p class="chip"><?= h(t('app.version', ['v' => $info['version']])) ?></p>
  </header>

  <section class="card stack">
    <p id="installed-note" class="notice" hidden><?= h(t('app.installed')) ?></p>
    <button id="install-btn" class="btn btn-primary btn-lg btn-block" type="button"><?= icon('download') ?> <?= h(t('app.install')) ?></button>
    <?php if ($info['apk']): ?>
      <a class="btn btn-ghost btn-lg btn-block" href="<?= h($info['apk']['url']) ?>" download>
        <?= icon('android') ?> <?= h(t('app.apk')) ?>
      </a>
      <p class="muted small center"><?= h(t('app.apk_note', ['v' => $info['apk']['version'], 'mb' => number_format(max(0.1, $info['apk']['size'] / 1048576), 1)])) ?></p>
    <?php endif; ?>
    <button id="notif-btn" class="btn btn-ghost btn-lg btn-block" type="button"><?= icon('bell') ?> <?= h(t('notif.enable')) ?></button>
    <p class="muted small center"><?= h(t('app.ios_hint')) ?></p>
  </section>

  <section class="card qr-row">
    <div id="qr" class="qr" data-url="<?= h($url) ?>"></div>
    <div class="stack">
      <p class="muted small"><?= h(t('app.scan')) ?></p>
      <a class="btn btn-wa btn-block" href="<?= h($share) ?>" target="_blank" rel="noopener"><?= icon('whatsapp') ?> <?= h(t('app.share')) ?></a>
    </div>
  </section>
  <p class="app-credits"><?= h(t('app.credits')) ?></p>
</main>
<?php page_foot(true, 'app');
