<?php
declare(strict_types=1);
require __DIR__ . '/lib/util.php';
require __DIR__ . '/lib/layout.php';

$code = strtoupper(trim((string)($_GET['r'] ?? '')));
if (!preg_match('/^[A-Z2-9]{6}$/', $code)) {
    header('Location: index.php');
    exit;
}

page_head(t('room.code') . ' ' . $code, 'room', [], ['code' => $code]);
?>
<div class="room-shell">
  <header class="topbar">
    <a class="topbar-home" href="index.php" aria-label="<?= h(t('room.home')) ?>"><?= icon('home') ?></a>
    <div class="topbar-title">
      <strong id="game-name"><?= h(t('room.loading')) ?></strong>
      <span id="round-line" class="muted"></span>
    </div>
    <span class="code-pill" title="<?= h(t('room.code')) ?>"><?= h($code) ?></span>
    <button id="min-btn" class="btn btn-ghost btn-sm icon-btn" type="button" aria-label="<?= h(t('gw.minimize')) ?>" title="<?= h(t('gw.minimize')) ?>"><?= icon('minimize') ?></button>
    <button id="sound-btn" class="btn btn-ghost btn-sm icon-btn" type="button" aria-pressed="true" data-sound-toggle></button>
    <?= lang_button('topbar-lang') ?>
    <button id="leave-btn" class="btn btn-ghost btn-sm" type="button"><?= h(t('room.leave')) ?></button>
  </header>

  <section id="voice" class="voice" aria-label="<?= h(t('voice.bar')) ?>" hidden></section>

  <main id="stage" class="stage" aria-live="polite">
    <div class="card skeleton" aria-hidden="true"></div>
    <div class="card skeleton short" aria-hidden="true"></div>
  </main>

  <aside id="chat" class="chat" aria-label="<?= h(t('chat.title')) ?>">
    <button id="chat-toggle" class="chat-head" type="button" aria-expanded="false" aria-controls="chat-body">
      <strong><?= h(t('chat.title')) ?></strong>
      <span id="chat-preview" class="chat-preview"></span>
      <span id="chat-badge" class="chat-badge" hidden></span>
      <span id="net" class="net" hidden><?= h(t('chat.reconnecting')) ?></span>
      <span class="chat-chevron" aria-hidden="true">▴</span>
    </button>
    <div id="chat-body" class="chat-body">
      <ol id="msgs" class="msgs"></ol>
      <div class="emoji-row" role="group" aria-label="<?= h(t('chat.reactions')) ?>">
        <?php foreach (['👏', '😂', '🔥', '😮', '🙏', '🚓', '😈'] as $e): ?>
          <button type="button" class="emoji" data-emoji="<?= $e ?>" aria-label="<?= h(t('chat.send_emoji', ['e' => $e])) ?>"><?= $e ?></button>
        <?php endforeach; ?>
      </div>
      <form id="chat-form" class="chat-form">
        <label class="sr-only" for="chat-input"><?= h(t('chat.message')) ?></label>
        <input id="chat-input" maxlength="500" autocomplete="off" placeholder="<?= h(t('chat.placeholder')) ?>">
        <button class="btn btn-primary" type="submit"><?= h(t('chat.send')) ?></button>
      </form>
    </div>
  </aside>
</div>
<?php page_foot(false);
