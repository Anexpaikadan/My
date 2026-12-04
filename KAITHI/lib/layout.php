<?php
declare(strict_types=1);
require_once __DIR__ . '/i18n.php';

const ASSET_VERSION = '44';

/** Shared page head. $og is optional Open Graph tags for WhatsApp previews. */
const QR_LIB = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js';

function page_head(string $title, string $page, array $og = [], array $data = [], array $scripts = []): void
{
    $attrs = ' data-page="' . h($page) . '"';
    foreach ($data as $k => $val) {
        $attrs .= ' data-' . h($k) . '="' . h((string)$val) . '"';
    }
    $i18n = json_encode(['lang' => lang(), 's' => strings()],
        JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT);
    $v = ASSET_VERSION;
    ?><!doctype html>
<html lang="<?= h(lang()) ?>">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0a0e18">
<meta name="color-scheme" content="dark">
<meta name="referrer" content="same-origin">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="KAITHI">
<title><?= h($title) ?></title>
<?php foreach ($og as $prop => $content): ?>
<meta property="<?= h($prop) ?>" content="<?= h($content) ?>">
<?php endforeach; ?>
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" type="image/png" sizes="32x32" href="assets/icons/favicon-32.png?v=<?= $v ?>">
<link rel="apple-touch-icon" href="assets/icons/apple-touch-icon.png?v=<?= $v ?>">
<link rel="stylesheet" href="assets/style.css?v=<?= $v ?>">
<script>window.KG_I18N = <?= $i18n ?>; window.KG_ASSET_V = <?= json_encode(ASSET_VERSION) ?>;</script>
<script>/* page transitions: going back to the menu slides the other way (browsers with view transition types) */
addEventListener('pagereveal', function (e) {
  try {
    var from = window.navigation && navigation.activation && navigation.activation.from;
    if (e.viewTransition && from && /room\.php/.test(from.url) && !/room\.php/.test(location.href)) e.viewTransition.types.add('back');
  } catch (x) { /* older browsers: the plain transition */ }
});</script>
<?php foreach ($scripts as $src): ?>
<script src="<?= h($src) ?>" defer></script>
<?php endforeach; ?>
<script src="assets/icons.js?v=<?= $v ?>" defer></script>
<script src="assets/app.js?v=<?= $v ?>" defer></script>
<script src="assets/shell.js?v=<?= $v ?>" defer></script>
</head>
<body<?= $attrs ?>>
<?php
}

/**
 * Inline SVG icon from lib/icons_data.php (built by tools/build_icons.py from Iconify: game-icons.net CC BY 3.0, Tabler MIT).
 * Decorative by default (aria-hidden); pass $label for an icon that stands alone.
 */
function icon(string $name, string $class = '', ?string $label = null): string
{
    static $icons = null;
    $icons ??= require __DIR__ . '/icons_data.php';
    if (!isset($icons[$name])) {
        return '';
    }
    [$vb, $body] = $icons[$name];
    $a11y = $label === null ? 'aria-hidden="true"' : 'role="img" aria-label="' . h($label) . '"';
    return '<svg class="ico' . ($class !== '' ? ' ' . h($class) : '') . '" viewBox="' . $vb . '" ' . $a11y . ' focusable="false">' . $body . '</svg>';
}

function lang_button(string $extraClass = ''): string
{
    $other = lang() === 'ml' ? 'en' : 'ml';
    $short = $other === 'ml' ? 'മല' : 'EN';
    return '<button type="button" class="btn btn-ghost btn-sm lang-btn ' . h($extraClass) . '" data-set-lang="' . $other
        . '" lang="' . $other . '" aria-label="' . h(t('lang.switch_label')) . '">'
        . '<span class="lang-full" aria-hidden="true">' . h(t('lang.switch')) . '</span>'
        . '<span class="lang-short" aria-hidden="true">' . $short . '</span></button>';
}

/** Small inline icons for the tab bar (drawn here, no icon font). */
function tab_icon(string $name): string
{
    $paths = [
        'play'   => '<path d="M7 4.5v15l13-7.5z" fill="currentColor"/>',
        'online' => '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.8 3 2.8 15 0 18M12 3c-2.8 3-2.8 15 0 18"/>',
        'alerts' => '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
        'app'    => '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10.5 18.5h3"/>',
    ];
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'
        . $paths[$name] . '</svg>';
}

/** Game-style bottom tab bar for the menu pages (not shown inside a game). */
function tab_bar(string $active): void
{
    $tabs = [
        ['play', 'index.php', 'tab.play'],
        ['online', 'index.php?go=online', 'tab.online'],
        ['alerts', null, 'tab.alerts'],
        ['app', 'app.php', 'tab.app'],
    ];
    echo '<nav class="tabbar" aria-label="' . h(t('tab.nav')) . '">';
    foreach ($tabs as [$id, $href, $label]) {
        $cur = $id === $active ? ' aria-current="page"' : '';
        $inner = tab_icon($id) . '<span>' . h(t($label)) . '</span>';
        if ($id === 'alerts') {
            echo '<button type="button" class="tab" data-open-alerts' . $cur . '>' . $inner
                . '<b class="tab-badge" id="alerts-badge" hidden></b></button>';
        } else {
            echo '<a class="tab" href="' . h($href) . '"' . $cur . '>' . $inner . '</a>';
        }
    }
    echo '</nav>';
}

function page_foot(bool $withLang = true, ?string $tab = null): void
{
    echo "\n<footer class=\"foot\">";
    if ($withLang) {
        echo lang_button() . '<br>';
    }
    echo h(t('foot')) . "</footer>\n";
    if ($tab !== null) {
        tab_bar($tab);
    }
    echo "</body>\n</html>\n";
}
