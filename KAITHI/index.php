<?php
declare(strict_types=1);
require __DIR__ . '/lib/util.php';
require __DIR__ . '/lib/layout.php';

$GAMES = [
    'kallan_police' => ['desc' => 'home.kp_desc', 'rules' => 'home.kp_rules', 'r' => 'home.kp_r', 'n' => 5],
    'rummy'         => ['desc' => 'home.rm_desc', 'rules' => 'home.rm_rules', 'r' => 'home.rm_r', 'n' => 6],
    'kazhutha'      => ['desc' => 'home.kz_desc', 'rules' => 'home.kz_rules', 'r' => 'home.kz_r', 'n' => 5],
    'thaayam'       => ['desc' => 'home.th_desc', 'rules' => 'home.th_rules', 'r' => 'home.th_r', 'n' => 6],
    'ludo'          => ['desc' => 'home.ld_desc', 'rules' => 'home.ld_rules', 'r' => 'home.ld_r', 'n' => 6],
];

page_head(t('app.title'), 'home');
?>
<script>/* splash once per visit, decided before the first paint so the menu never flashes */
try { if (!sessionStorage.getItem('kg_splash') && !/[?&]go=/.test(location.search)) document.documentElement.classList.add('show-splash'); } catch (e) { /* private mode: no splash */ }
/* the menu builds itself in (step 2); if app.js never starts, show it anyway */
document.documentElement.classList.add('home-anim');
setTimeout(function () { document.body.classList.add('home-in'); }, 2500);</script>
<button id="splash" class="splash" type="button" data-sfx="none" aria-label="<?= h(t('splash.tap')) ?>">
  <span class="sp-icons" aria-hidden="true">
    <?php $i = 0; foreach (array_keys($GAMES) as $g): ?>
      <span class="sp-icon gt-<?= h($g) ?>" style="--i: <?= $i++ ?>"><?= icon('game-' . $g) ?></span>
    <?php endforeach; ?>
  </span>
  <span class="wordmark sp-word" aria-hidden="true">
    <span class="wordmark-name"><?php foreach (str_split(t('app.title')) as $k => $ch): ?><span class="sp-ch" style="--i: <?= $k ?>"><?= h($ch) ?></span><?php endforeach; ?></span>
    <span class="wordmark-local" lang="ml"><?= h(t('app.title_local')) ?></span>
  </span>
  <span class="sp-load" aria-hidden="true"><span class="sp-bar"><i></i></span><small><?= h(t('splash.loading')) ?></small></span>
  <span class="sp-tap"><?= icon('play') ?> <?= h(t('splash.tap')) ?></span>
</button>
<main class="wrap narrow home">
  <button class="btn btn-ghost btn-sm icon-btn corner-sound" type="button" aria-pressed="true" data-sound-toggle></button>
  <header class="hero">
    <h1 class="wordmark">
      <span class="wordmark-name"><?= h(t('app.title')) ?></span>
      <span class="wordmark-local" lang="ml" aria-hidden="true"><?= h(t('app.title_local')) ?></span>
    </h1>
    <p class="muted"><?= h(t('app.tagline')) ?></p>
  </header>

  <p id="last-room" class="notice" hidden></p>

  <form id="create-form" class="home-form" novalidate>
    <input type="hidden" name="game" id="game-input" value="kallan_police">
    <h2 class="home-pick" id="pick-title"><?= h(t('home.pick')) ?></h2>
    <p id="online-hint" class="notice" hidden><?= icon('world') ?> <?= h(t('home.pick_online')) ?></p>
    <div class="game-grid" role="group" aria-labelledby="pick-title">
      <?php $n = 0; foreach ($GAMES as $g => $info): ?>
        <button class="game-tile gt-<?= h($g) ?>" type="button" data-game="<?= h($g) ?>" aria-haspopup="dialog" style="--i: <?= $n++ ?>">
          <span class="gt-icon"><?= icon('game-' . $g) ?></span>
          <span class="gt-text">
            <strong class="gt-name"><?= h(t('game.' . $g)) ?></strong>
            <small class="gt-desc"><?= h(t($info['desc'])) ?></small>
          </span>
        </button>
      <?php endforeach; ?>
    </div>

    <dialog id="game-sheet" class="game-sheet" aria-labelledby="gs-title">
      <div class="gs-head">
        <span class="gs-icon" id="gs-icon"></span>
        <div class="gs-titles">
          <p class="eyebrow"><?= h(t('home.setup')) ?></p>
          <h2 id="gs-title"></h2>
        </div>
        <button class="btn btn-ghost icon-btn gs-close" type="button" data-close aria-label="<?= h(t('common.close')) ?>"><?= icon('close') ?></button>
      </div>
      <div class="gs-body">
        <label class="field">
          <span><?= h(t('home.nickname')) ?></span>
          <input id="nick" name="nickname" maxlength="24" autocomplete="nickname" required placeholder="<?= h(t('home.nick_ph')) ?>">
        </label>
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


        <?php foreach ($GAMES as $g => $info): ?>
          <details class="rules" data-for="<?= h($g) ?>" hidden>
            <summary><?= icon('info') ?> <?= h(t($info['rules'])) ?></summary>
            <ul>
              <?php for ($i = 1; $i <= $info['n']; $i++): ?><li><?= h(t($info['r'] . $i)) ?></li><?php endfor; ?>
            </ul>
          </details>
        <?php endforeach; ?>
      </div>
      <p class="error" id="create-error" role="alert" hidden></p>
      <div class="play-ways">
        <div class="play-way">
          <button class="btn btn-primary btn-lg" type="submit"><?= icon('users') ?> <?= h(t('home.play_friends')) ?></button>
          <small class="muted"><?= h(t('home.friends_hint')) ?></small>
        </div>
        <div class="play-way">
          <button id="quick-btn" class="btn btn-siren btn-lg" type="button"><?= icon('world') ?> <?= h(t('home.play_online')) ?></button>
          <small class="muted"><?= h(t('home.online_hint')) ?></small>
        </div>
      </div>
    </dialog>
  </form>
</main>
<?php page_foot(true, (isset($_GET["go"]) && $_GET["go"] === "online") ? "online" : "play");
