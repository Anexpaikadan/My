<?php
// Builds assets/og.png, the 1200x630 picture WhatsApp shows under an invite link.
// Run once on a PC with GD:  php -d extension=gd tools/make_og.php
// Text is English only: GD cannot shape Malayalam script correctly.
declare(strict_types=1);

$fontDir = getenv('FONT_DIR') ?: 'C:/Windows/Fonts';
$F = [
    'title' => "$fontDir/georgiab.ttf",
    'bold'  => "$fontDir/segoeuib.ttf",
    'text'  => "$fontDir/segoeui.ttf",
    'sym'   => "$fontDir/seguisym.ttf",
];
foreach ($F as $f) {
    if (!is_file($f)) {
        exit("Missing font: $f\n");
    }
}

const W = 1200;
const H = 630;
$img = imagecreatetruecolor(W, H);
imagesavealpha($img, true);
imageantialias($img, true);
$rgb = fn($im, string $hex, int $alpha = 0) => imagecolorallocatealpha($im, hexdec(substr($hex, 1, 2)), hexdec(substr($hex, 3, 2)), hexdec(substr($hex, 5, 2)), $alpha);

// background: midnight road. A sodium streetlight glows top-left, a faint siren top-right,
// dashed lane markings run along the bottom, and a red/blue light bar sits on top.
imagefilledrectangle($img, 0, 0, W, H, $rgb($img, '#0a0e18'));
imagealphablending($img, true);
for ($r = 760; $r > 0; $r -= 8) {                     // streetlight spill
    imagefilledellipse($img, 120, -60, $r * 2, (int)($r * 1.3), $rgb($img, '#f2a53a', 126));
}
for ($r = 420; $r > 0; $r -= 8) {                     // distant siren
    imagefilledellipse($img, 1180, -40, $r * 2, $r, $rgb($img, '#3d7bff', 126));
}
$lane = $rgb($img, '#f2a53a', 95);
for ($x = 60; $x < W; $x += 120) {                     // road dashes
    imagefilledrectangle($img, $x, H - 70, $x + 60, H - 64, $lane);
}
imagefilledrectangle($img, 0, 0, intdiv(W, 2), 7, $rgb($img, '#ff4d57'));
imagefilledrectangle($img, intdiv(W, 2), 0, W, 7, $rgb($img, '#3d7bff'));
$gold = $rgb($img, '#f2a53a');

/** A card drawn on its own transparent layer, then rotated and dropped onto the canvas. */
function card(GdImage $dst, int $cx, int $cy, float $angle, callable $paint): void
{
    $w = 170; $h = 238; $pad = 40;
    $layer = imagecreatetruecolor($w + 2 * $pad, $h + 2 * $pad);
    imagesavealpha($layer, true);
    imagealphablending($layer, false);
    imagefill($layer, 0, 0, imagecolorallocatealpha($layer, 0, 0, 0, 127));
    imagealphablending($layer, true);
    // shadow
    rounded($layer, $pad + 8, $pad + 10, $w, $h, 18, imagecolorallocatealpha($layer, 0, 0, 0, 90));
    $paint($layer, $pad, $pad, $w, $h);
    $rot = imagerotate($layer, $angle, imagecolorallocatealpha($layer, 0, 0, 0, 127));
    imagesavealpha($rot, true);
    imagecopy($dst, $rot, $cx - intdiv(imagesx($rot), 2), $cy - intdiv(imagesy($rot), 2), 0, 0, imagesx($rot), imagesy($rot));
}

function rounded(GdImage $im, int $x, int $y, int $w, int $h, int $r, int $col): void
{
    imagefilledrectangle($im, $x + $r, $y, $x + $w - $r, $y + $h, $col);
    imagefilledrectangle($im, $x, $y + $r, $x + $w, $y + $h - $r, $col);
    foreach ([[$x + $r, $y + $r], [$x + $w - $r, $y + $r], [$x + $r, $y + $h - $r], [$x + $w - $r, $y + $h - $r]] as [$cx, $cy]) {
        imagefilledellipse($im, $cx, $cy, 2 * $r, 2 * $r, $col);
    }
}

function centered(GdImage $im, float $size, string $font, string $text, int $cx, int $baseline, int $col): void
{
    $b = imagettfbbox($size, 0, $font, $text);
    imagettftext($im, $size, 0, $cx - intdiv($b[2] - $b[0], 2), $baseline, $col, $font, $text);
}

$face = function (string $rank, string $suit, string $color) use ($F, $rgb) {
    return function (GdImage $l, int $x, int $y, int $w, int $h) use ($rank, $suit, $color, $F, $rgb) {
        rounded($l, $x, $y, $w, $h, 18, $rgb($l, '#fffdf6'));
        $c = $rgb($l, $color);
        imagettftext($l, 30, 0, $x + 16, $y + 48, $c, $F['bold'], $rank);
        imagettftext($l, 22, 0, $x + 18, $y + 82, $c, $F['sym'], $suit);
        centered($l, 78, $F['sym'], $suit, $x + intdiv($w, 2), $y + 175, $c);
    };
};
$chit = function (GdImage $l, int $x, int $y, int $w, int $h) use ($F, $rgb) {
    rounded($l, $x, $y, $w, $h, 18, $rgb($l, '#d9a42b'));
    rounded($l, $x + 8, $y + 8, $w - 16, $h - 16, 12, $rgb($l, '#3a1414'));
    $s = $rgb($l, '#4b1b1b');
    for ($i = -$h; $i < $w; $i += 22) {
        imageline($l, $x + 8 + max(0, $i), $y + 8 + max(0, -$i), $x + 8 + min($w - 16, $i + $h - 16), $y + 8 + min($h - 16, $h - 16 - $i + $i), $s);
    }
    centered($l, 22, $F['bold'], 'KALLAN?', $x + intdiv($w, 2) - 8, $y + 60, $rgb($l, '#f6e6bf'));
    centered($l, 64, $F['bold'], '?', $x + intdiv($w, 2) - 12, $y + 170, $rgb($l, '#d9a42b'));
};

card($img, 865, 345, 16, $chit);
card($img, 985, 330, -2, $face('K', '♥', '#c0261c'));
card($img, 1060, 365, -16, $face('A', '♠', '#1b1b1b'));

// words
$white = $rgb($img, '#ffffff');
$cream = $rgb($img, '#ece6d6');
// KAITHI with wide letter spacing, then the gold kasavu double stripe under it
$x = 80;
foreach (str_split('KAITHI') as $ch) {
    $b = imagettftext($img, 82, 0, $x, 215, $gold, $F['title'], $ch);
    $x = $b[2] + 14;
}
imagefilledrectangle($img, 82, 236, $x - 14, 240, $rgb($img, '#d9a42b'));
imagefilledrectangle($img, 82, 248, $x - 14, 252, $rgb($img, '#d9a42b'));
imagettftext($img, 22, 0, 84, 292, $cream, $F['text'], 'Kerala games for your WhatsApp gang');
imagettftext($img, 30, 0, 82, 355, $gold, $F['bold'], 'Kallan-Police  ·  Rummy');
imagettftext($img, 22, 0, 82, 410, $cream, $F['text'], 'Make a room, share the link on WhatsApp,');
imagettftext($img, 22, 0, 82, 446, $cream, $F['text'], 'and play together while you chat.');
rounded($img, 80, 492, 330, 56, 28, $gold);
centered($img, 21, $F['bold'], 'Tap to join the room', 245, 530, $rgb($img, '#1a1206'));
imagettftext($img, 16, 0, 440, 528, $cream, $F['text'], 'Points only. No money.');

$out = __DIR__ . '/../assets/og.png';
imagepng($img, $out, 9);
printf("wrote %s (%d KB)\n", realpath($out), filesize($out) / 1024);
