<?php
declare(strict_types=1);
require __DIR__ . '/lib/util.php';
require __DIR__ . '/lib/layout.php';

page_head(t('app.title'), 'home');
?>
<main class="wrap narrow">
  <button class="btn btn-ghost btn-sm icon-btn corner-sound" type="button" aria-pressed="true" data-sound-toggle></button>
  <header class="hero">
    <h1 class="wordmark">
      <span class="wordmark-name"><?= h(t('app.title')) ?></span>
      <span class="wordmark-local" lang="ml" aria-hidden="true"><?= h(t('app.title_local')) ?></span>
    </h1>
    <p class="muted"><?= h(t('app.tagline')) ?></p>
  </header>

  <p id="last-room" class="notice" hidden></p>

  <form id="create-form" class="card stack" novalidate>
    <label class="field">
      <span><?= h(t('home.nickname')) ?></span>
      <input id="nick" name="nickname" maxlength="24" autocomplete="nickname" required placeholder="<?= h(t('home.nick_ph')) ?>">
    </label>

    <fieldset class="field">
      <legend><?= h(t('home.game')) ?></legend>
      <div class="choices">
        <label class="choice">
          <input type="radio" name="game" value="kallan_police" checked>
          <span class="choice-body">
            <strong><span aria-hidden="true">👑</span> <?= h(t('game.kallan_police')) ?></strong>
            <small><?= h(t('home.kp_desc')) ?></small>
          </span>
        </label>
        <label class="choice">
          <input type="radio" name="game" value="rummy">
          <span class="choice-body">
            <strong><span aria-hidden="true">🃏</span> <?= h(t('game.rummy')) ?></strong>
            <small><?= h(t('home.rm_desc')) ?></small>
          </span>
        </label>
        <label class="choice">
          <input type="radio" name="game" value="kazhutha">
          <span class="choice-body">
            <strong><span aria-hidden="true">🫏</span> <?= h(t('game.kazhutha')) ?></strong>
            <small><?= h(t('home.kz_desc')) ?></small>
          </span>
        </label>
        <label class="choice">
          <input type="radio" name="game" value="thaayam">
          <span class="choice-body">
            <strong><span aria-hidden="true">🎲</span> <?= h(t('game.thaayam')) ?></strong>
            <small><?= h(t('home.th_desc')) ?></small>
          </span>
        </label>
        <label class="choice">
          <input type="radio" name="game" value="ludo">
          <span class="choice-body">
            <strong><span aria-hidden="true">🏁</span> <?= h(t('game.ludo')) ?></strong>
            <small><?= h(t('home.ld_desc')) ?></small>
          </span>
        </label>
      </div>
    </fieldset>

    <fieldset class="field" data-for="kallan_police">
      <legend><?= h(t('home.rounds')) ?></legend>
      <div class="seg">
        <label><input type="radio" name="kp_rounds" value="5" checked><span>5</span></label>
        <label><input type="radio" name="kp_rounds" value="10"><span>10</span></label>
      </div>
    </fieldset>

    <div class="stack" data-for="rummy" hidden>
      <fieldset class="field">
        <legend><?= h(t('home.players')) ?></legend>
        <div class="seg">
          <?php foreach ([2, 3, 4, 5, 6] as $n): ?>
            <label><input type="radio" name="rm_players" value="<?= $n ?>" <?= $n === 4 ? 'checked' : '' ?>><span><?= $n ?></span></label>
          <?php endforeach; ?>
        </div>
      </fieldset>
      <fieldset class="field">
        <legend><?= h(t('home.deals')) ?></legend>
        <div class="seg">
          <?php foreach ([1, 3, 5] as $n): ?>
            <label><input type="radio" name="rm_deals" value="<?= $n ?>" <?= $n === 3 ? 'checked' : '' ?>><span><?= $n ?></span></label>
          <?php endforeach; ?>
        </div>
      </fieldset>
    </div>

    <div class="stack" data-for="kazhutha" hidden>
      <fieldset class="field">
        <legend><?= h(t('home.players')) ?></legend>
        <div class="seg seg-wrap">
          <?php foreach ([3, 4, 5, 6, 7, 8] as $n): ?>
            <label><input type="radio" name="kz_players" value="<?= $n ?>" <?= $n === 5 ? 'checked' : '' ?>><span><?= $n ?></span></label>
          <?php endforeach; ?>
        </div>
      </fieldset>
      <fieldset class="field">
        <legend><?= h(t('home.rounds')) ?></legend>
        <div class="seg">
          <?php foreach ([1, 3, 5] as $n): ?>
            <label><input type="radio" name="kz_rounds" value="<?= $n ?>" <?= $n === 3 ? 'checked' : '' ?>><span><?= $n ?></span></label>
          <?php endforeach; ?>
        </div>
      </fieldset>
    </div>

    <div class="stack" data-for="thaayam" hidden>
      <fieldset class="field">
        <legend><?= h(t('home.players')) ?></legend>
        <div class="seg">
          <?php foreach ([2, 3, 4] as $n): ?>
            <label><input type="radio" name="th_players" value="<?= $n ?>" <?= $n === 4 ? 'checked' : '' ?>><span><?= $n ?></span></label>
          <?php endforeach; ?>
        </div>
      </fieldset>
      <fieldset class="field">
        <legend><?= h(t('home.games')) ?></legend>
        <div class="seg">
          <?php foreach ([1, 3] as $n): ?>
            <label><input type="radio" name="th_games" value="<?= $n ?>" <?= $n === 1 ? 'checked' : '' ?>><span><?= $n ?></span></label>
          <?php endforeach; ?>
        </div>
      </fieldset>
    </div>

    <div class="stack" data-for="ludo" hidden>
      <fieldset class="field">
        <legend><?= h(t('home.players')) ?></legend>
        <div class="seg">
          <?php foreach ([2, 3, 4] as $n): ?>
            <label><input type="radio" name="ld_players" value="<?= $n ?>" <?= $n === 4 ? 'checked' : '' ?>><span><?= $n ?></span></label>
          <?php endforeach; ?>
        </div>
      </fieldset>
      <fieldset class="field">
        <legend><?= h(t('home.games')) ?></legend>
        <div class="seg">
          <?php foreach ([1, 3] as $n): ?>
            <label><input type="radio" name="ld_games" value="<?= $n ?>" <?= $n === 1 ? 'checked' : '' ?>><span><?= $n ?></span></label>
          <?php endforeach; ?>
        </div>
      </fieldset>
      <fieldset class="field">
        <legend><?= h(t('home.ld_mode')) ?></legend>
        <div class="seg">
          <label><input type="radio" name="ld_pawns" value="4" checked><span><?= h(t('home.ld_normal')) ?></span></label>
          <label><input type="radio" name="ld_pawns" value="2"><span><?= h(t('home.ld_quick')) ?></span></label>
        </div>
      </fieldset>
    </div>

    <p class="error" id="create-error" role="alert" hidden></p>
    <div class="play-ways">
      <div class="play-way">
        <button class="btn btn-primary btn-lg" type="submit"><span aria-hidden="true">👥</span> <?= h(t('home.play_friends')) ?></button>
        <small class="muted"><?= h(t('home.friends_hint')) ?></small>
      </div>
      <div class="play-way">
        <button id="quick-btn" class="btn btn-siren btn-lg" type="button"><span aria-hidden="true">🌐</span> <?= h(t('home.play_online')) ?></button>
        <small class="muted"><?= h(t('home.online_hint')) ?></small>
      </div>
    </div>
  </form>

  <details class="card rules">
    <summary><?= h(t('home.kp_rules')) ?></summary>
    <ul>
      <?php for ($i = 1; $i <= 5; $i++): ?><li><?= h(t("home.kp_r$i")) ?></li><?php endfor; ?>
    </ul>
  </details>

  <details class="card rules">
    <summary><?= h(t('home.rm_rules')) ?></summary>
    <ul>
      <?php for ($i = 1; $i <= 6; $i++): ?><li><?= h(t("home.rm_r$i")) ?></li><?php endfor; ?>
    </ul>
  </details>

  <details class="card rules">
    <summary><?= h(t('home.kz_rules')) ?></summary>
    <ul>
      <?php for ($i = 1; $i <= 5; $i++): ?><li><?= h(t("home.kz_r$i")) ?></li><?php endfor; ?>
    </ul>
  </details>

  <details class="card rules">
    <summary><?= h(t('home.th_rules')) ?></summary>
    <ul>
      <?php for ($i = 1; $i <= 6; $i++): ?><li><?= h(t("home.th_r$i")) ?></li><?php endfor; ?>
    </ul>
  </details>

  <details class="card rules">
    <summary><?= h(t('home.ld_rules')) ?></summary>
    <ul>
      <?php for ($i = 1; $i <= 6; $i++): ?><li><?= h(t("home.ld_r$i")) ?></li><?php endfor; ?>
    </ul>
  </details>
</main>
<?php page_foot(true, (isset($_GET["go"]) && $_GET["go"] === "online") ? "online" : "play");
