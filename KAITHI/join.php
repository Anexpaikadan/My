<?php
declare(strict_types=1);
require __DIR__ . '/lib/bootstrap.php';
require __DIR__ . '/lib/layout.php';

$info = null;
$code = '';
try {
    $code = clean_code($_GET['r'] ?? '');
    $info = room_info($code);
} catch (ApiError $e) {
    $info = null;
}

// Already seated (same browser)? Go straight in.
if ($info) {
    $me = current_player();
    if ($me) {
        $r = find_room($code);
        $rp = seat_of((int)$r['id'], (int)$me['id']);
        if ($rp && $rp['status'] !== 'left') {
            header('Location: room.php?r=' . $code);
            exit;
        }
    }
}

$og = [];
if ($info) {
    $gameName = t('game.' . $info['game']);
    $rounds = rounds_label($info['game'], (int)$info['rounds']);
    $title = t('join.invited', ['host' => $info['host']]) . ' · ' . $gameName;
    $og = [
        'og:type'        => 'website',
        'og:site_name'   => t('app.title'),
        'og:title'       => t('join.og_title', ['game' => $gameName, 'host' => $info['host'],
                                                'n' => $info['taken'], 'max' => $info['max_players']]),
        'og:description' => t('join.og_desc', ['rounds' => $rounds]),
        'og:url'         => base_url() . '/join.php?r=' . $code,
    ];
    if (is_file(__DIR__ . '/assets/og.png')) {
        $og['og:image'] = base_url() . '/assets/og.png';
        $og['og:image:width'] = '1200';
        $og['og:image:height'] = '630';
        $og['og:image:alt'] = t('app.title');
    }
} else {
    $title = t('join.not_found');
}

page_head($title, 'join', $og, ['code' => $code]);
?>
<main class="wrap narrow">
<?php if (!$info): ?>
  <section class="card stack center">
    <div class="hero-mark" aria-hidden="true">🤷</div>
    <h1><?= h(t('join.not_found')) ?></h1>
    <p class="muted"><?= h(t('join.not_found_body')) ?></p>
    <a class="btn btn-primary" href="index.php"><?= h(t('home.create')) ?></a>
  </section>
<?php else:
    $full = $info['taken'] >= $info['max_players'];
    $closed = $info['status'] !== 'waiting';
?>
  <section class="card stack">
    <p class="eyebrow"><?= h($gameName) ?> · <?= h($rounds) ?></p>
    <h1><?= h(t('join.invited', ['host' => $info['host']])) ?></h1>
    <p class="seats-line"><strong><?= (int)$info['taken'] ?>/<?= (int)$info['max_players'] ?></strong> <?= h(t('join.joined')) ?></p>
    <ul class="chips">
      <?php foreach ($info['players'] as $name): ?>
        <li class="chip"><?= h($name) ?></li>
      <?php endforeach; ?>
      <?php for ($i = $info['taken']; $i < $info['max_players']; $i++): ?>
        <li class="chip chip-empty"><?= h(t('join.open_seat')) ?></li>
      <?php endfor; ?>
    </ul>

    <?php if ($closed || $full): ?>
      <p class="notice">
        <?= h($info['status'] === 'playing' ? t('join.started') : ($full ? t('join.full') : t('join.over'))) ?>
        <?= h(t('join.rejoin_hint')) ?>
      </p>
    <?php endif; ?>

    <form id="join-form" class="stack" novalidate>
      <label class="field">
        <span><?= h(t('home.nickname')) ?></span>
        <input id="nick" name="nickname" maxlength="24" autocomplete="nickname" required placeholder="<?= h(t('home.nick_ph')) ?>">
      </label>
      <p class="error" id="join-error" role="alert" hidden></p>
      <button class="btn btn-primary btn-lg" type="submit"><?= h(($closed || $full) ? t('join.try_rejoin') : t('join.join')) ?></button>
    </form>
  </section>
  <a class="btn btn-ghost btn-lg btn-block" href="index.php"><?= h(t('join.own_room')) ?></a>
<?php endif; ?>
</main>
<?php page_foot(true, "play");
