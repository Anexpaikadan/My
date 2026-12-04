"""KAITHI's own icons, drawn as code. Writes assets/icons.js (window.KG_ICONS) and lib/icons_data.php.

    python3 tools/draw_icons.py            # writes both files
    python3 tools/draw_icons.py --sheet F  # also writes an HTML contact sheet of every icon to F

Every icon is original artwork on a 64x64 grid, so there is nothing to credit. The look is a chunky game style in
two tones of currentColor: the body at full strength, a second plane at .45 or .55, and details cut out (evenodd),
so an icon reads on any background and takes the colour of the place it sits in.

Colour: every part has a colour slot (class f1-f4 for fills, s1-s4 for strokes). style.css gives each icon a palette
(--i1..--i4, and --io: 1 so second planes are solid); where an icon sits on a coloured button or marks a player's
colour the palette is switched off and the icon is two tones of currentColor again (opacity falls back to --io's
default in each part's style).

Animation: the parts that move are wrapped in <g class="ia">, <g class="ib"> or <g class="ic">. style.css animates
them per icon (.ico-<name> .ia ...) when the icon plays: on a tap (app.js adds .is-anim), on hover with a mouse, and
in a slow idle loop where the page asks for it (.ico-live). With reduced motion nothing moves.
"""
import json
import math
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


# ---------------------------------------------------------------- drawing helpers
def ell(cx, cy, rx, ry=None):
    ry = rx if ry is None else ry
    return f"M{cx - rx} {cy}a{rx} {ry} 0 1 0 {2 * rx} 0a{rx} {ry} 0 1 0 {-2 * rx} 0Z"


def rrect(x, y, w, h, r):
    return (f"M{x + r} {y}H{x + w - r}Q{x + w} {y} {x + w} {y + r}V{y + h - r}Q{x + w} {y + h} {x + w - r} {y + h}"
            f"H{x + r}Q{x} {y + h} {x} {y + h - r}V{y + r}Q{x} {y} {x + r} {y}Z")


def star(cx, cy, R, r, n=5, rot=-90):
    pts = []
    for i in range(2 * n):
        a = math.radians(rot + i * 180 / n)
        rad = R if i % 2 == 0 else r
        pts.append(f"{cx + rad * math.cos(a):.2f} {cy + rad * math.sin(a):.2f}")
    return "M" + "L".join(pts) + "Z"


def P(d, op=None, tf=None, c=None):
    """A filled path; overlapping subpaths cut holes (evenodd). c is the colour slot 1-4 (default: 1, or 2 for a
    part drawn at an opacity), filled from the icon's palette in style.css; without a palette it is currentColor."""
    a = f' style="opacity:var(--io,{op})"' if op else ''
    t = f' transform="{tf}"' if tf else ''
    return f'<path class="f{c or (2 if op else 1)}" fill="currentColor" fill-rule="evenodd"{a}{t} d="{d}"/>'


def S(d, w=6, op=None, tf=None, c=None):
    """A stroked path with round ends (colour slot c, as for P)."""
    a = f' style="opacity:var(--io,{op})"' if op else ''
    t = f' transform="{tf}"' if tf else ''
    return (f'<path class="s{c or (2 if op else 1)}" fill="none" stroke="currentColor" stroke-width="{w}" stroke-linecap="round" '
            f'stroke-linejoin="round"{a}{t} d="{d}"/>')


def G(cls, *kids):
    return f'<g class="{cls}">' + "".join(kids) + '</g>'


SLASH = S("M10 10L54 54", 7, c=3)     # the "off" bar; the icon under it is drawn at .45 (grey in colour)


def off(*kids):
    import re
    kids = [re.sub(r'class="([fs])\d"', r'class="\g<1>4"', k) for k in kids]
    return G("ib", *[k.replace('fill="currentColor"', 'fill="currentColor" style="opacity:var(--io,.45)"', 1)
                     .replace('stroke="currentColor"', 'stroke="currentColor" style="opacity:var(--io,.45)"', 1) for k in kids]) + G("ia", SLASH)


ICONS = {}

# ---------------------------------------------------------------- one per game
# Kallan-Police: a pair of handcuffs tilted apart, joined by a bold chain (the cuffs snap, the chain swings)
ICONS["game-kallan_police"] = (
    G("ia", P(ell(17, 45, 13) + ell(17, 45, 7.5), tf="rotate(-12 17 45)"),
      P(rrect(13, 24, 11, 12, 3), tf="rotate(-12 17 45)"),
      P("M8 41a10 10 0 0 1 7-6l1 3a7 7 0 0 0-5 4Z", op=".45", tf="rotate(-12 17 45)"))
    + G("ib", P(ell(47, 45, 13) + ell(47, 45, 7.5), tf="rotate(12 47 45)"),
        P(rrect(40, 24, 11, 12, 3), tf="rotate(12 47 45)"))
    + G("ic", P(ell(26, 21, 6, 4.2) + ell(26, 21, 3, 1.6), tf="rotate(-25 26 21)"),
        P(ell(32, 18, 6, 4.2) + ell(32, 18, 3, 1.6), op=".6"),
        P(ell(38, 21, 6, 4.2) + ell(38, 21, 3, 1.6), tf="rotate(25 38 21)"))
)

# Rummy: a fanned hand of three cards with a heart on the front one (the fan spreads)
CARD = rrect(19, 10, 26, 38, 5)
ICONS["game-rummy"] = (
    G("ia", P(CARD, op=".45", tf="rotate(-24 32 56)"))
    + G("ib", P(CARD, op=".7", tf="rotate(-8 32 56)", c=4))
    + G("ic", P(CARD + rrect(22, 14, 4, 6, 1), tf="rotate(10 32 56)"),
        P("M32 25c-2.4-4-9-2.6-8 2.4c.8 4 8 8.6 8 8.6s7.2-4.6 8-8.6c1-5-5.6-6.4-8-2.4Z", tf="rotate(10 32 56)", c=3))
)

# Kazhutha: a donkey's head with long ears, a forelock and a pale muzzle (the ears flop)
ICONS["game-kazhutha"] = (
    G("ia", P(ell(20, 16, 6.5, 13), tf="rotate(-28 20 16)"), P(ell(20, 17, 2.8, 8), op=".45", tf="rotate(-28 20 17)", c=3))
    + G("ib", P(ell(44, 16, 6.5, 13), tf="rotate(28 44 16)"), P(ell(44, 17, 2.8, 8), op=".45", tf="rotate(28 44 17)", c=3))
    + G("ic", P("M21 32c0-9 5-14 11-14s11 5 11 14v10H21Z" + ell(26.5, 32, 2.6) + ell(37.5, 32, 2.6)),
        P("M25 21l2-8 3 5 2-7 2 7 3-5 2 8Z", c=2),
        P("M18 47c0-8 6-11 14-11s14 3 14 11c0 6-6 11-14 11s-14-5-14-11Z" + ell(26, 48, 2.4, 3.2) + ell(38, 48, 2.4, 3.2)
          + "M26 54h12v1.6H26Z", op=".7", c=4))
)

# Thaayam: two dice tumbling (both roll)
ICONS["game-thaayam"] = (
    G("ib", P(rrect(30, 6, 26, 26, 6) + ell(37, 13, 2.8) + ell(49, 25, 2.8) + ell(43, 19, 2.8), op=".5", tf="rotate(14 43 19)"))
    + G("ia", P(rrect(8, 26, 30, 30, 7) + ell(16, 34, 3.2) + ell(30, 34, 3.2) + ell(16, 48, 3.2) + ell(30, 48, 3.2)
              + ell(23, 41, 3.2), tf="rotate(-10 23 41)"))
)

# Ludo and the board pawn: a chunky pawn with a shine (it hops)
PAWN = (P(ell(32, 15, 9)) + P("M24 27h16l-2 4h-12Z") + P("M26 31h12c1 8 4 13 9 17H17c5-4 8-9 9-17Z")
        + P(rrect(12, 48, 40, 9, 4.5)) + P("M28 33c0 6-2 10-5 13h4c2-3 3-7 3-13Z" + ell(29, 12, 2.5), op=".45"))
ICONS["game-ludo"] = G("ia", PAWN)
ICONS["pawn"] = G("ia", PAWN)

# ---------------------------------------------------------------- Kallan-Police chits
# Raja: a crown with gems (it bounces, the gems twinkle)
ICONS["role-raja"] = G("ia",
    P("M8 22l12 10 12-18 12 18 12-10-5 26H13Z" + ell(32, 38, 3.5) + ell(20, 40, 2.6) + ell(44, 40, 2.6)),
    G("ib", P(ell(8, 20, 4) + ell(32, 11, 4.5) + ell(56, 20, 4), c=3), P(ell(32, 38, 3.5), c=3)),
    P(rrect(12, 50, 40, 7, 3), op=".6"))

# Manthri: a scroll with writing (it unrolls)
ICONS["role-manthri"] = (
    G("ia", P(rrect(14, 12, 36, 40, 4) + rrect(20, 22, 24, 3, 1.5) + rrect(20, 30, 24, 3, 1.5) + rrect(20, 38, 16, 3, 1.5)))
    + G("ib", P(rrect(9, 8, 46, 9, 4.5), op=".55"))
    + G("ic", P(rrect(9, 47, 46, 9, 4.5), op=".55"))
)

# Police: a shield badge with a star cut out (the badge flashes, the star turns)
ICONS["role-police"] = G("ia",
    P("M32 5l22 8v15c0 14-9 25-22 31C19 53 10 42 10 28V13Z" + star(32, 30, 13, 5.5)),
    P("M32 11l16 6v11c0 10-6 18-16 23Z", op=".35"), P(star(32, 30, 13, 5.5), c=3))

# Kallan: a robber's cap and eye mask (the eyes dart)
ICONS["role-kallan"] = (
    G("ib", P("M12 26c0-11 9-18 20-18s20 7 20 18Z"), P(rrect(8, 24, 48, 6, 3), op=".55"))
    + G("ia", P("M6 38c4-6 12-8 18-6 4 1 6 1 8 1s4 0 8-1c6-2 14 0 18 6-3 8-11 12-18 10-4-1-6-4-8-4s-4 3-8 4c-7 2-15-2-18-10Z"
              + ell(21, 39, 5, 3.5) + ell(43, 39, 5, 3.5), c=3))
)

# ---------------------------------------------------------------- boards
ICONS["star"] = G("ia", P(star(32, 34, 28, 12) + star(32, 34, 15, 6.5)), P(star(32, 34, 15, 6.5), op=".45"))
ICONS["shape-0"] = G("ia", P(ell(32, 32, 24) + ell(32, 32, 13)), P(ell(32, 32, 13), op=".45"))
ICONS["shape-1"] = G("ia", P("M32 6L60 56H4Z" + "M32 28L44 49H20Z"), P("M32 28L44 49H20Z", op=".45"))
ICONS["shape-2"] = G("ia", P(rrect(8, 8, 48, 48, 9) + rrect(20, 20, 24, 24, 4)), P(rrect(20, 20, 24, 24, 4), op=".45"))
ICONS["shape-3"] = G("ia", P("M32 3L61 32 32 61 3 32Z" + "M32 19L45 32 32 45 19 32Z"), P("M32 19L45 32 32 45 19 32Z", op=".45"))

# a die showing five, with a darker side for depth (it rolls)
ICONS["dice"] = G("ia",
    P(rrect(8, 13, 48, 46, 11), op=".45"),
    P(rrect(8, 7, 48, 46, 11) + ell(20, 19, 4.2) + ell(44, 19, 4.2) + ell(32, 30, 4.2) + ell(20, 41, 4.2) + ell(44, 41, 4.2)))

KEYHOLE = "M32 36a4.5 4.5 0 0 1 2.2 8.4V50h-4.4v-5.6A4.5 4.5 0 0 1 32 36Z"
ICONS["lock"] = (G("ia", P("M19 30v-9a13 13 0 0 1 26 0v9h-7v-9a6 6 0 0 0-12 0v9Z", op=".7"))
                 + G("ib", P(rrect(11, 28, 42, 30, 8) + KEYHOLE)))
ICONS["unlock"] = (G("ia", P("M19 30V14a13 13 0 0 1 26 0v4h-7v-4a6 6 0 0 0-12 0v16Z", op=".7"))
                   + G("ib", P(rrect(11, 28, 42, 30, 8) + KEYHOLE)))
ICONS["plus"] = G("ia", P("M26 8h12v18h18v12H38v18H26V38H8V26h18Z"))

# trophy: a cup with a star, handles and a stand (it bounces, the star shines)
ICONS["trophy"] = G("ia",
    P("M18 8h28v14c0 9-6 15-14 15s-14-6-14-15Z" + star(32, 19, 7, 3)),
    P("M18 12H8v4c0 7 5 11 11 11v-5c-4 0-6-3-6-6h5Z M46 12h10v4c0 7-5 11-11 11v-5c4 0 6-3 6-6h-5Z", op=".55"),
    P("M28 37h8v8h-8Z"),
    P(rrect(18, 45, 28, 11, 4), op=".7", c=3))

# medal: a star medal on a ribbon (it swings)
ICONS["medal"] = G("ia",
    P("M17 3h11l9 22H26Z", op=".55"), P("M47 3H36l-9 22h11Z", op=".8", c=4),
    P(ell(32, 42, 17) + star(32, 42, 9, 4)), P(star(32, 42, 9, 4), op=".45", c=3))

# ---------------------------------------------------------------- voice and sound
MIC = (P(rrect(22, 5, 20, 33, 10) + rrect(27, 13, 10, 3, 1.5) + rrect(27, 20, 10, 3, 1.5) + rrect(27, 27, 10, 3, 1.5)),
       P("M13 28h6a13 13 0 0 0 26 0h6a19 19 0 0 1-16 18.8V53h8v6H21v-6h8v-6.2A19 19 0 0 1 13 28Z", op=".6"))
ICONS["mic"] = G("ia", MIC[0]) + G("ib", MIC[1])
ICONS["mic-off"] = off(*MIC)

SPEAKER = P("M6 23h11l15-13v44L17 41H6Z", c=3)
ICONS["volume"] = (G("ic", SPEAKER) + G("ia", S("M40 24a11 11 0 0 1 0 16", 6))
                   + G("ib", S("M47 16a22 22 0 0 1 0 32", 6, op=".55")))
ICONS["volume-off"] = G("ic", SPEAKER) + G("ia", S("M42 24l14 16M56 24L42 40", 6))

NOTES = (P(ell(16, 49, 9, 7) + "", tf="rotate(-18 16 49)"), P(ell(46, 42, 9, 7), tf="rotate(-18 46 42)", c=3),
         P("M21 47V15l34-8v34h-5V14l-24 6v27Z"), P("M21 15l34-8v9l-34 8Z", op=".55"))
ICONS["music"] = G("ia", NOTES[0], NOTES[2], NOTES[3]) + G("ib", NOTES[1])
ICONS["music-off"] = off(*NOTES)

ICONS["headphones"] = (G("ic", S("M12 40v-7a20 20 0 0 1 40 0v7", 6, op=".6"))
                       + G("ia", P(rrect(7, 34, 15, 24, 6) + rrect(12, 39, 5, 14, 2.5)))
                       + G("ib", P(rrect(42, 34, 15, 24, 6) + rrect(47, 39, 5, 14, 2.5))))

EAR = (P("M34 6c-12 0-21 9-21 21 0 6 3 10 5 13s3 7 4 11c2 6 6 8 10 8 7 0 10-5 10-9h-6c0 2-2 4-4 4s-4-2-5-5c-1-4-2-9-5-13"
         "-2-3-3-5-3-9 0-8 7-15 15-15s15 7 15 15h6C55 15 46 6 34 6Z"),
       P("M34 16c-6 0-10 5-10 11h6c0-3 2-5 4-5s4 2 4 5c0 3-3 4-3 8h6c0-3 3-4 3-8 0-6-4-11-10-11Z", op=".55"))
ICONS["ear-off"] = off(*EAR)

HANDSET = "M6 34c0-7 11-13 26-13s26 6 26 13v6c0 2-2 4-4 3l-9-2c-2 0-3-2-3-4v-5c-7-2-13-2-20 0v5c0 2-1 4-3 4l-9 2c-2 1-4-1-4-3Z"
ICONS["hang-up"] = G("ia", P(HANDSET))

PHONE = P(rrect(16, 4, 32, 56, 8) + rrect(21, 11, 22, 37, 3) + ell(32, 54, 2.8))
SCREEN = P(rrect(21, 11, 22, 37, 3), op=".4")
ICONS["phone"] = G("ia", PHONE, SCREEN)
ICONS["phone-turn"] = (G("ia", P(rrect(4, 24, 56, 32, 8) + rrect(11, 29, 37, 22, 3) + ell(54, 40, 2.8)),
                           P(rrect(11, 29, 37, 22, 3), op=".4"))
                       + G("ib", S("M14 16a22 22 0 0 1 30-6", 5, c=3), P("M41 3l10 8-11 4Z", c=3)))      # a phone on its side, a turn arrow

# ---------------------------------------------------------------- window controls
ICONS["minimize"] = (G("ia", S("M24 8v16H8", 6)) + G("ib", S("M40 8v16h16", 6))
                     + G("ic", S("M24 56V40H8", 6, op=".6"), S("M40 56V40h16", 6, op=".6")))
ICONS["maximize"] = (G("ia", S("M8 24V8h16", 6)) + G("ib", S("M56 24V8H40", 6))
                     + G("ic", S("M8 40v16h16", 6, op=".6"), S("M56 40v16H40", 6, op=".6")))
ICONS["close"] = G("ia", S("M16 16l32 32", 9), S("M48 16L16 48", 9))

# ---------------------------------------------------------------- navigation
ICONS["home"] = (G("ib", P("M14 31h36v26H14Z" + rrect(27, 40, 10, 17, 2)), P(rrect(42, 10, 7, 14, 2), op=".55"))
                 + G("ia", P("M32 5L3 31l5 5L32 15l24 21 5-5Z", c=3)))
ICONS["leave"] = (G("ib", P(rrect(8, 6, 30, 52, 4) + rrect(14, 12, 18, 40, 2)), P("M14 12l14 4v40l-14-4Z", op=".55"))
                  + G("ia", S("M30 32h24", 6, c=3), S("M45 23l9 9-9 9", 6, c=3)))
ICONS["logout"] = (G("ib", S("M30 9H14c-3 0-5 2-5 5v36c0 3 2 5 5 5h16", 6, op=".55"))
                   + G("ia", S("M26 32h28", 6, c=3), S("M44 22l10 10-10 10", 6, c=3)))
ICONS["play"] = G("ia", P("M20 10c0-4 4-6 7-4l28 22c3 2 3 6 0 8L27 58c-3 2-7 0-7-4Z"))
ICONS["world"] = G("ia", P(ell(32, 32, 27), op=".3"), S(ell(32, 32, 25), 5), S("M8 32h48", 4.5),
                   G("ib", S(ell(32, 32, 11, 25), 4.5)), S("M14 18h36M14 46h36", 3.5, op=".7", c=1))

# ---------------------------------------------------------------- chat and sharing
ICONS["chat"] = G("ia", P("M8 15c0-5 4-8 8-8h32c4 0 8 3 8 8v22c0 5-4 8-8 8H27L14 56V45c-3 0-6-3-6-8Z"
                          + ell(22, 26, 3.6) + ell(32, 26, 3.6) + ell(42, 26, 3.6)))
ICONS["users"] = (G("ib", P(ell(43, 19, 9), op=".55"), P("M29 51c0-10 6-16 14-16s14 6 14 16Z", op=".55"))
                  + G("ia", P(ell(23, 22, 10)), P("M5 57c0-12 8-19 18-19s18 7 18 19Z")))
ICONS["whatsapp"] = G("ia", P(ell(33, 30, 25) + "M24 18c-2 1-4 4-3 8 2 7 8 13 15 15 4 1 7-1 8-3l1-3-7-4-3 4c-4-2-7-5-9-9"
                              "l4-3-4-7Z"), P("M14 44L8 59l15-6Z"))
ICONS["share"] = (G("ib", S("M20 29L44 17M20 35l24 12", 5, op=".55"))
                  + G("ia", P(ell(46, 14, 9)), P(ell(18, 32, 9), c=3), P(ell(46, 50, 9), c=4)))
ICONS["copy"] = G("ib", P(rrect(22, 5, 35, 40, 7), op=".45")) + G("ia", P(rrect(7, 19, 35, 40, 7)))
ICONS["send"] = G("ia", P("M5 29L58 6 46 57 32 38Z"), P("M32 38L58 6 25 43Z", op=".5"))

# ---------------------------------------------------------------- status
ICONS["check"] = G("ia", S("M11 34l14 14 28-29", 10))
ICONS["info"] = G("ia", P(ell(32, 32, 27) + ell(32, 18, 4.5) + rrect(27.5, 27, 9, 22, 3.5)))
ICONS["clock"] = (P(ell(32, 32, 27) + ell(32, 32, 21)) + P(ell(32, 32, 21), op=".3")
                  + G("ia", S("M32 32V17", 5, c=3)) + G("ib", S("M32 32h10", 5, c=3)) + P(ell(32, 32, 3.5), c=3))
ICONS["download"] = (G("ia", P("M26 5h12v22h10L32 44 16 27h10Z"))
                     + G("ib", P("M6 40h8v10h36V40h8v18H6Z", op=".7")))
ICONS["android"] = (G("ib", PHONE, SCREEN) + G("ia", P("M29 15h6v14h6l-9 11-9-11h6Z", c=3)))     # get the app: a phone with a download arrow
ICONS["bell"] = (G("ia", P("M32 5c2.5 0 4 2 4 4v1.5c8 2 13 9 13 17V38l5 7v3H10v-3l5-7V27.5c0-8 5-15 13-17V9c0-2 1.5-4 4-4Z"),
                       P("M22 28c0-5 3-9 7-10v4c-2 1-3 3-3 6v10h-4Z", op=".45"))
                 + G("ib", P("M25 52h14a7 7 0 0 1-14 0Z", op=".7", c=3)))


def write(root):
    out = {k: ["0 0 64 64", v] for k, v in ICONS.items()}
    head = "Generated by tools/draw_icons.py: KAITHI's own icons (original artwork, nothing to credit). Do not edit."
    js = f"/* {head} */\nwindow.KG_ICONS = " + json.dumps(out, separators=(",", ":"), ensure_ascii=False) + ";\n"
    with open(os.path.join(root, "assets", "icons.js"), "w", encoding="utf-8") as f:
        f.write(js)
    php = ["<?php", f"// {head}", "return ["]
    for name, (vb, body) in out.items():
        php.append(f"    {json.dumps(name)} => [{json.dumps(vb)}, '" + body.replace("\\", "\\\\").replace("'", "\\'") + "'],")
    php.append("];")
    with open(os.path.join(root, "lib", "icons_data.php"), "w", encoding="utf-8") as f:
        f.write("\n".join(php) + "\n")
    return out


def sheet(out, path):
    cells = "".join(
        f'<figure><button type="button" class="b"><svg class="ico ico-{k}" viewBox="{v[0]}">{v[1]}</svg></button>'
        f'<span class="btn-primary sm-wrap" style="display:grid;place-items:center;width:34px;height:34px;border-radius:10px">'
        f'<svg class="ico ico-{k} sm" viewBox="{v[0]}">{v[1]}</svg></span><figcaption>{k}</figcaption></figure>'
        for k, v in out.items())
    html = ('<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="../assets/style.css">'
            '<style>body{margin:0;padding:16px;background:#0a0e18;color:#ece6d6;font:12px system-ui}'
            '.grid{display:grid;grid-template-columns:repeat(6,1fr);gap:10px}'
            'figure{margin:0;display:grid;justify-items:center;gap:6px;padding:10px 4px;background:#121a2a;border-radius:12px}'
            '.b{all:unset;display:grid;place-items:center;width:64px;height:64px;border-radius:16px;background:#1a2438;color:#ece6d6}'
            '.b .ico{width:48px;height:48px}.sm{width:24px;height:24px}</style>'
            f'<div class="grid">{cells}</div><script src="../assets/app.js"></script>')
    with open(path, "w", encoding="utf-8") as f:
        f.write(html)


if __name__ == "__main__":
    o = write(ROOT)
    if "--sheet" in sys.argv:
        sheet(o, sys.argv[sys.argv.index("--sheet") + 1])
    print(f"{len(o)} icons written")
