<?php
// Draws the KAITHI app icons (original artwork): php -d extension=gd tools/make_icons.php
// A gold handcuff ring around a glowing amber "K", a short chain and a second cuff, on midnight blue.
declare(strict_types=1);

$fontDir = getenv('FONT_DIR') ?: 'C:/Windows/Fonts';
$font = "$fontDir/georgiab.ttf";
if (!is_file($font)) {
    exit("Missing font $font\n");
}
$out = __DIR__ . '/../assets/icons';
if (!is_dir($out)) {
    mkdir($out, 0775, true);
}

function rgba($im, string $hex, int $a = 0): int
{
    return imagecolorallocatealpha($im, hexdec(substr($hex, 1, 2)), hexdec(substr($hex, 3, 2)), hexdec(substr($hex, 5, 2)), $a);
}

/** A ring (thick circle outline) drawn on its own transparent layer, then merged. */
function ring(GdImage $im, int $cx, int $cy, int $outer, int $thick, string $hex): void
{
    $s = $outer + 8;
    $l = imagecreatetruecolor($s, $s);
    imagesavealpha($l, true);
    imagealphablending($l, false);
    imagefill($l, 0, 0, rgba($l, '#000000', 127));
    imagefilledellipse($l, intdiv($s, 2), intdiv($s, 2), $outer, $outer, rgba($l, $hex));
    imagefilledellipse($l, intdiv($s, 2), intdiv($s, 2), $outer - 2 * $thick, $outer - 2 * $thick, rgba($l, '#000000', 127));
    imagealphablending($im, true);
    imagecopy($im, $l, $cx - intdiv($s, 2), $cy - intdiv($s, 2), 0, 0, $s, $s);
}

/**
 * Draw the artwork on a $S×$S canvas. $pad shrinks the artwork toward the centre
 * (maskable icons keep everything inside the middle 80%).
 */
function art(int $S, float $pad, bool $rounded): GdImage
{
    global $font;
    $im = imagecreatetruecolor($S, $S);
    imagesavealpha($im, true);
    imagealphablending($im, false);
    imagefill($im, 0, 0, rgba($im, '#000000', 127));
    imagealphablending($im, true);

    // background: midnight with a streetlight glow
    $bg = imagecreatetruecolor($S, $S);
    imagefill($bg, 0, 0, rgba($bg, '#0a0e18'));
    imagealphablending($bg, true);
    for ($r = (int)($S * 1.2); $r > 0; $r -= max(2, intdiv($S, 40))) {   // ~48 soft layers
        imagefilledellipse($bg, (int)($S * .25), (int)($S * .15), $r, $r, rgba($bg, '#f2a53a', 124));
    }
    if ($rounded) {
        $mask = imagecreatetruecolor($S, $S);
        imagesavealpha($mask, true);
        imagealphablending($mask, false);
        imagefill($mask, 0, 0, rgba($mask, '#000000', 127));
        $rad = (int)($S * .22);
        $c = rgba($mask, '#ffffff');
        imagefilledrectangle($mask, $rad, 0, $S - $rad, $S, $c);
        imagefilledrectangle($mask, 0, $rad, $S, $S - $rad, $c);
        foreach ([[$rad, $rad], [$S - $rad, $rad], [$rad, $S - $rad], [$S - $rad, $S - $rad]] as [$x, $y]) {
            imagefilledellipse($mask, $x, $y, 2 * $rad, 2 * $rad, $c);
        }
        for ($y = 0; $y < $S; $y++) {
            for ($x = 0; $x < $S; $x++) {
                if ((imagecolorat($mask, $x, $y) >> 24) & 0x7F) {
                    continue;
                }
                imagesetpixel($im, $x, $y, imagecolorat($bg, $x, $y));
            }
        }
    } else {
        imagecopy($im, $bg, 0, 0, 0, 0, $S, $S);
    }

    $k = 1 - 2 * $pad;                         // artwork scale
    $o = (int)($S * $pad);                     // artwork offset
    $P = fn(float $f) => (int)($o + $f * $S * $k);
    $L = fn(float $f) => (int)($f * $S * $k);

    // second cuff and chain, bottom-right
    ring($im, $P(.82), $P(.82), $L(.24), $L(.05), '#b9861f');
    foreach ([.665, .715, .765] as $i => $t) {       // chain links between the cuffs
        ring($im, $P($t), $P($t), $L(.085), $L(.022), $i % 2 ? '#b9861f' : '#d9a42b');
    }
    // main cuff ring with a soft glow
    for ($g = 6; $g > 0; $g--) {
        ring($im, $P(.43), $P(.43), $L(.70 + $g * .012), $L(.02), '#f2a53a');
        imagecolortransparent($im, -1);
    }
    ring($im, $P(.43), $P(.43), $L(.70), $L(.075), '#d9a42b');
    ring($im, $P(.43), $P(.43), $L(.70) - $L(.03), $L(.012), '#f6d27a');

    // the K, with a glow
    $size = $S * $k * .36;
    $box = imagettfbbox($size, 0, $font, 'K');
    $w = $box[2] - $box[0];
    $h = $box[1] - $box[7];
    $x = $P(.43) - intdiv($w, 2) - $box[0];
    $y = $P(.43) + intdiv($h, 2);
    for ($g = 8; $g > 0; $g -= 2) {
        foreach ([[-$g, 0], [$g, 0], [0, -$g], [0, $g]] as [$dx, $dy]) {
            imagettftext($im, $size, 0, $x + $dx, $y + $dy, rgba($im, '#f2a53a', 118), $font, 'K');
        }
    }
    imagettftext($im, $size, 0, $x, $y, rgba($im, '#f2a53a'), $font, 'K');
    return $im;
}

function save(GdImage $big, int $size, string $file, bool $opaque = false): void
{
    global $out;
    $im = imagecreatetruecolor($size, $size);
    imagesavealpha($im, !$opaque);
    imagealphablending($im, false);
    imagefill($im, 0, 0, $opaque ? rgba($im, '#0a0e18') : rgba($im, '#000000', 127));
    imagealphablending($im, $opaque);
    imagecopyresampled($im, $big, 0, 0, 0, 0, $size, $size, imagesx($big), imagesy($big));
    imagepng($im, "$out/$file", 9);
    echo "wrote assets/icons/$file\n";
}

$any = art(1024, .06, true);        // rounded, for browsers and the install popup
$maskable = art(1024, .14, false);  // full-bleed, artwork inside the safe zone, for Android
save($any, 512, 'icon-512.png');
save($any, 192, 'icon-192.png');
save($any, 32, 'favicon-32.png');
save($maskable, 512, 'maskable-512.png', true);
save($maskable, 192, 'maskable-192.png', true);
save($maskable, 180, 'apple-touch-icon.png', true); // iOS: no transparency
