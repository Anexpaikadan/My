"""Writes the Reel's scene files and index.html from one place (timings, framings, sound cues).
The output is plain HyperFrames HTML: edit it in Studio, or change this file and run it again.
python3 promo/reel/tools/build.py"""
import json, os, subprocess
HERE = os.path.dirname(os.path.abspath(__file__)); REEL = os.path.dirname(HERE); KAITHI = os.path.dirname(os.path.dirname(REEL))
icons = json.loads(subprocess.run(['node', '-e', "global.window={};require(process.argv[1]);console.log(JSON.stringify(window.KG_ICONS))", os.path.join(KAITHI, 'assets/icons.js')], capture_output=True, text=True, check=True).stdout)
def svg(name, cls='', style=''):
    vb, body = icons[name]
    return f'<svg class="{cls}" style="{style}" viewBox="{vb}" aria-hidden="true">{body}</svg>'
HAND = '<svg viewBox="0 0 24 24" style="width:100%;height:100%"><g fill="#fff" stroke="#1a1206" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"><path d="M8 13V4.5a1.5 1.5 0 0 1 3 0V12m0-.5v-2a1.5 1.5 0 1 1 3 0V12m0-1.5a1.5 1.5 0 0 1 3 0V12"/><path d="M17 11.5a1.5 1.5 0 0 1 3 0V16a6 6 0 0 1-6 6h-2h.208a6 6 0 0 1-5.012-2.7L7 19q-.468-.718-3.286-5.728a1.5 1.5 0 0 1 .536-2.022a1.87 1.87 0 0 1 2.28.28L8 13"/></g></svg>'

PW, PH = 748, 724          # inner size of the phone panel (768 x 760 with a 10 px bezel)
def cam(x0, y0, w):        # the camera that shows the phone's CSS rect starting at (x0, y0), w px wide
    return {'x': round(-x0 * PW / w, 1), 'y': round(-y0 * PW / w, 1), 'scale': round(PW / (3 * w), 4)}

FONT = "@font-face{font-family:'Noto Sans Malayalam';src:url('assets/fonts/NotoSansMalayalam.ttf');font-weight:100 900}"
BASE = """
#root{position:absolute;inset:0;overflow:hidden;font-family:Poppins,sans-serif;color:#1a1206}
.gr{position:absolute;inset:0}
.deco{position:absolute;width:1300px;height:1300px;color:rgba(26,18,6,.10)}
.deco svg{width:100%;height:100%;fill:currentColor}
.panel{position:absolute;left:120px;top:496px;width:768px;height:744px;box-sizing:border-box;border:10px solid #05070c;border-radius:44px;overflow:hidden;background:#0a0e18;box-shadow:0 30px 60px rgba(0,0,0,.35)}
.cam{position:absolute;left:0;top:0;width:1170px;height:2532px}
.cam video{position:absolute;left:0;top:0;width:1170px;height:2532px}
.title{position:absolute;left:132px;top:322px;width:768px;font-weight:800;font-size:84px;line-height:1.02;letter-spacing:-.02em}
.title .w{display:inline-block}
.ml{display:block;font-family:'Noto Sans Malayalam',sans-serif;font-weight:700;font-size:52px;line-height:1.2;letter-spacing:0;margin-top:4px}
"""
def words(text, cls='w'):
    return ' '.join(f'<span class="{cls}">{w}</span>' for w in text.split(' '))

def scene(sid, dur, css, body, js):
    return f"""<template>
  <style>{FONT}{BASE.replace('#root', '#'+sid+'-root') if False else BASE}{css}</style>
  <div id="root" data-composition-id="{sid}" data-width="1080" data-height="1920">
{body}
  </div>
  <script>
    const tl = gsap.timeline({{ paused: true }});
{js}
    window.__timelines["{sid}"] = tl;
  </script>
</template>
"""
def video(sid, src, start, dur, rate=1):
    r = f' data-playback-rate="{rate}"' if rate != 1 else ''
    return f'<video id="{sid}-vid" class="clip" src="assets/rec/{src}.mp4" data-start="0" data-duration="{dur}" data-media-start="{start}"{r} muted playsinline style="width:1170px !important;height:2532px !important;max-width:none !important;object-fit:fill !important;inset:auto !important;left:0;top:0"></video>'
def panel(sid, src, start, dur, c0, rate=1, extra_style=''):
    c = cam(*c0)
    return f"""    <div id="{sid}-panel" class="panel" style="{extra_style}"><div id="{sid}-cam" class="cam">{video(sid, src, start, dur, rate)}</div></div>""", f"    tl.set('#{sid}-cam', {{ transformOrigin: '0 0', x: {c['x']}, y: {c['y']}, scale: {c['scale']} }}, 0);"
def move(sid, at, c, d=0.45, ease='power2.inOut'):
    c = cam(*c)
    return f"    tl.to('#{sid}-cam', {{ x: {c['x']}, y: {c['y']}, scale: {c['scale']}, duration: {d}, ease: '{ease}' }}, {at});"
def title_in(sel, at, ml=None):
    s = f"    tl.fromTo('{sel} .w', {{ opacity: 0, filter: 'blur(6px)' }}, {{ opacity: 1, filter: 'blur(0px)', duration: 0.13, stagger: 0.067, ease: 'power2.out' }}, {at});"
    if ml: s += f"\n    tl.fromTo('{ml}', {{ opacity: 0, filter: 'blur(6px)' }}, {{ opacity: 1, filter: 'blur(0px)', duration: 0.2, ease: 'power2.out' }}, {at + 0.15});"
    return s
def deco(sid, name, left, top, at_rot=0, dur=3):
    return f'    <div id="{sid}-deco" class="deco" data-layout-ignore style="left:{left}px;top:{top}px">{svg(name)}</div>', f"    tl.fromTo('#{sid}-deco', {{ rotation: {at_rot} }}, {{ rotation: {at_rot + 4 * dur}, duration: {dur}, ease: 'none' }}, 0);"

scenes = {}
# ---------------------------------------------------------------- 1. hook (0 - 2.0)
scenes['hook'] = (0, 2.0, scene('hook', 2.0, """
.gr{background:#f2a53a}
.bub{position:absolute;border-radius:40px;padding:22px 40px 30px;font-weight:800;font-size:84px;line-height:1.05;letter-spacing:-.02em}
.bub small{display:block;font-size:34px;font-weight:700;letter-spacing:0;margin-bottom:4px}
#hook-b1{left:120px;top:330px;background:#fff;border-bottom-left-radius:10px}
#hook-b1 small{color:#2a5bd7}
#hook-b2{right:192px;top:600px;background:#1a1206;color:#fff;border-bottom-right-radius:10px}
#hook-b2 small{color:#f2a53a}
#hook-btn{position:absolute;left:184px;top:900px;width:640px;height:auto}
#hook-hand{position:absolute;left:560px;top:960px;width:130px;height:130px}
#hook-fill{position:absolute;inset:0;background:#187a42;opacity:0}
""", f"""    <div class="gr"></div>
{deco('hook', 'chat', 380, 980)[0]}
    <div id="hook-b1" class="bub"><small>Biju</small>{words('Ludo tonight?')}</div>
    <div id="hook-b2" class="bub"><small>Devu</small>{words('Room link?')}</div>
    <img id="hook-btn" src="assets/rec/share-button.png" alt="Invite on WhatsApp">
    <div id="hook-hand">{HAND}</div>
    <div id="hook-fill"></div>""", f"""{deco('hook', 'chat', 380, 980)[1]}
    tl.fromTo('#hook-b2', {{ opacity: 0, y: 40, scale: 0.9 }}, {{ opacity: 1, y: 0, scale: 1, duration: 0.35, ease: 'expo.out' }}, 0.5);
    tl.fromTo('#hook-btn', {{ opacity: 0, y: 90, scale: 0.85 }}, {{ opacity: 1, y: 0, scale: 1, duration: 0.4, ease: 'back.out(1.6)' }}, 0.95);
    tl.fromTo('#hook-hand', {{ x: 520, y: 760, rotation: -20 }}, {{ x: 0, y: 0, rotation: 0, duration: 0.42, ease: 'power3.out' }}, 1.05);
    tl.to('#hook-hand', {{ scale: 0.84, duration: 0.07, ease: 'power2.in', yoyo: true, repeat: 1 }}, 1.47);
    tl.to('#hook-btn', {{ scale: 0.95, duration: 0.07, ease: 'power2.in', yoyo: true, repeat: 1 }}, 1.48);
    tl.to(['#hook-b1', '#hook-b2', '#hook-hand'], {{ opacity: 0, filter: 'blur(10px)', duration: 0.2, ease: 'power2.in' }}, 1.6);
    tl.to('#hook-btn', {{ scale: 16, transformOrigin: '6% 50%', duration: 0.36, ease: 'power3.in' }}, 1.63);
    tl.to('#hook-fill', {{ opacity: 1, duration: 0.14, ease: 'power1.in' }}, 1.82);"""))

# ---------------------------------------------------------------- 2. lobby (2.0 - 5.2): media 0.8 at 1.5x
p, s = panel('lobby', 'lobby', 0.8, 3.2, (10, 145, 300), rate=1.5)
scenes['lobby'] = (2.0, 3.2, scene('lobby', 3.2, """
#lobby-g1{background:#187a42}
#lobby-g2{background:#ff5fa2;opacity:0}
#lobby-t1{color:#fff}
#lobby-deco2{opacity:0}
""", f"""    <div id="lobby-g1" class="gr"></div>
    <div id="lobby-g2" class="gr"></div>
{deco('lobby', 'users', 300, 1000)[0]}
    <div id="lobby-deco2" class="deco" data-layout-ignore style="left:300px;top:1000px">{svg('game-ludo')}</div>
    <div id="lobby-t1" class="title">{words('Friends join')}<br>{words('from the link')}</div>
    <div id="lobby-t2" class="title">{words('Ludo')}<span id="lobby-ml" class="ml">ലൂഡോ</span></div>
{p}""", f"""{s}
{deco('lobby', 'users', 300, 1000, 0, 3.2)[1]}
    tl.fromTo('#lobby-panel', {{ opacity: 0, scale: 0.72 }}, {{ opacity: 1, scale: 1, duration: 0.42, ease: 'expo.out' }}, 0);
{title_in('#lobby-t1', 0.12)}
    tl.set('#lobby-t2 .w, #lobby-ml', {{ opacity: 0 }}, 0);
    tl.to('#lobby-t1 .w', {{ opacity: 0, filter: 'blur(8px)', duration: 0.18, stagger: 0.03, ease: 'power2.in' }}, 2.1);
    tl.to('#lobby-g2', {{ opacity: 1, duration: 0.4, ease: 'power2.inOut' }}, 2.25);
    tl.to('#lobby-deco', {{ opacity: 0, duration: 0.4 }}, 2.25);
    tl.to('#lobby-deco2', {{ opacity: 1, duration: 0.4 }}, 2.25);
{move('lobby', 2.2, (-12, 238, 424), 0.5)}
{title_in('#lobby-t2', 2.45, '#lobby-ml')}"""))

# ---------------------------------------------------------------- 3. Ludo (5.2 - 8.0)
p, s = panel('ludo', 'ludo', 0.5, 2.8, (-12, 238, 424))
scenes['ludo'] = (5.2, 2.8, scene('ludo', 2.8, ".gr{background:#ff5fa2}", f"""    <div class="gr"></div>
{deco('ludo', 'game-ludo', 300, 1000)[0]}
    <div id="ludo-t" class="title">{words('Ludo')}<span class="ml">ലൂഡോ</span></div>
{p}""", f"""{s}
{deco('ludo', 'game-ludo', 300, 1000, 12.8, 2.8)[1]}
{move('ludo', 0.0, (0, 470, 390), 0.35)}
{move('ludo', 0.78, (-12, 238, 424), 0.42)}
    tl.to(['#ludo-panel', '#ludo-t'], {{ x: -1150, filter: 'blur(20px)', duration: 0.26, stagger: 0.04, ease: 'power3.in' }}, 2.5);"""))

# ---------------------------------------------------------------- 4. Rummy (8.0 - 10.4)
p, s = panel('rummy', 'rummy', 0.95, 2.4, (0, 250, 390))
scenes['rummy'] = (8.0, 2.4, scene('rummy', 2.4, ".gr{background:#ff4d57}", f"""    <div class="gr"></div>
{deco('rummy', 'game-rummy', 260, 980)[0]}
    <div id="rummy-t" class="title">{words('Rummy')}<span id="rummy-ml" class="ml">റമ്മി</span></div>
{p}""", f"""{s}
{deco('rummy', 'game-rummy', 260, 980, 0, 2.4)[1]}
    tl.fromTo('#rummy-panel', {{ x: 1150, filter: 'blur(20px)' }}, {{ x: 0, filter: 'blur(0px)', duration: 0.32, ease: 'expo.out' }}, 0);
{title_in('#rummy-t', 0.2, '#rummy-ml')}
{move('rummy', 1.3, (10, 480, 340), 0.5)}
    tl.to(['#rummy-panel', '#rummy-t'], {{ y: -1500, filter: 'blur(20px)', duration: 0.26, stagger: 0.03, ease: 'power3.in' }}, 2.12);"""))

# ---------------------------------------------------------------- 5. Kallan-Police (10.4 - 12.8)
p, s = panel('kp', 'kp', 0.45, 2.4, (0, 105, 390))
scenes['kp'] = (10.4, 2.4, scene('kp', 2.4, ".gr{background:#3d7bff}\n#kp-dip{position:absolute;inset:0;background:#000;opacity:0}", f"""    <div class="gr"></div>
{deco('kp', 'game-kallan_police', 280, 990)[0]}
    <div id="kp-t" class="title">{words('Kallan-Police')}<span id="kp-ml" class="ml">കള്ളൻ പോലീസ്</span></div>
{p}
    <div id="kp-dip"></div>""", f"""{s}
{deco('kp', 'game-kallan_police', 280, 990, 0, 2.4)[1]}
    tl.fromTo('#kp-panel', {{ y: 1300, filter: 'blur(16px)' }}, {{ y: 0, filter: 'blur(0px)', duration: 0.36, ease: 'expo.out' }}, 0);
{title_in('#kp-t', 0.15, '#kp-ml')}
{move('kp', 0.72, (180, 285, 210), 0.4, 'power3.out')}
    tl.to('#kp-dip', {{ opacity: 0.4, duration: 0.1, ease: 'none' }}, 2.29);"""))

# ---------------------------------------------------------------- 6. the win (12.8 - 15.6)
p, s = panel('win', 'result', 1.55, 2.8, (30, 110, 330), extra_style='top:520px;height:520px')
scenes['win'] = (12.8, 2.8, scene('win', 2.8, ".gr{background:#d9a42b}\n#win-flood{position:absolute;inset:0;background:#f2a53a;opacity:0}", f"""    <div class="gr"></div>
{deco('win', 'trophy', 250, 960)[0]}
{p}
    <div id="win-flood"></div>""", f"""{s.replace("y: ", "y: ", 1)}
{deco('win', 'trophy', 250, 960, 0, 2.8)[1]}
    tl.fromTo('#win-panel', {{ opacity: 0, scale: 1.06 }}, {{ opacity: 1, scale: 1, duration: 0.2, ease: 'power2.out' }}, 0);
{move('win', 0.6, (75, 130, 240), 0.7)}
    tl.to('#win-panel', {{ scale: 0.5, y: -120, opacity: 0, filter: 'blur(8px)', duration: 0.32, ease: 'power3.in' }}, 2.45);
    tl.to('#win-flood', {{ opacity: 1, duration: 0.35, ease: 'power2.inOut' }}, 2.42);"""))

# ---------------------------------------------------------------- 7. the claim (15.6 - 17.6)
scenes['claim'] = (15.6, 1.6, scene('claim', 1.6, """
.gr{background:#f2a53a}
.line{position:absolute;left:120px;width:768px;font-weight:800;font-size:108px;line-height:1;letter-spacing:-.03em}
#claim-l1{top:470px}#claim-l2{top:620px}
#claim-l3{top:790px}
#claim-l3 .w{background:#0a0e18;color:#f2a53a;border-radius:24px;padding:6px 34px 16px}
""", f"""    <div class="gr"></div>
{deco('claim', 'users', 330, 1000)[0]}
    <div id="claim-l1" class="line">{words('Make a room.')}</div>
    <div id="claim-l2" class="line">{words('Share the link.')}</div>
    <div id="claim-l3" class="line">{words('Play.')}</div>""", f"""{deco('claim', 'users', 330, 1000, 0, 1.6)[1]}
{title_in('#claim-l1', 0.0)}
{title_in('#claim-l2', 0.4)}
    tl.fromTo('#claim-l3 .w', {{ opacity: 0, scale: 1.25, filter: 'blur(6px)' }}, {{ opacity: 1, scale: 1, filter: 'blur(0px)', duration: 0.22, ease: 'expo.out' }}, 0.8);"""))

# ---------------------------------------------------------------- 8. the end card (17.6 - 20.0)
scenes['endcard'] = (17.2, 2.8, scene('endcard', 2.8, """
.gr{background:#0a0e18}
#endcard-icon{position:absolute;left:334px;top:300px;width:340px;height:340px;border-radius:76px}
#endcard-name{position:absolute;left:120px;top:664px;width:768px;text-align:center;font-weight:800;font-size:150px;line-height:1;letter-spacing:.02em;color:#f2a53a}
#endcard-ml{position:absolute;left:120px;top:830px;width:768px;text-align:center;font-family:'Noto Sans Malayalam',sans-serif;font-weight:700;font-size:64px;color:#d9a42b}
#endcard-games{position:absolute;left:120px;top:950px;width:768px;text-align:center;font-weight:600;font-size:36px;line-height:1.35;color:#ece6d6}
#endcard-cta{position:absolute;left:174px;top:1080px;width:660px;height:120px;border-radius:24px;background:#f2a53a;color:#1a1206;font-weight:700;font-size:48px;display:flex;align-items:center;justify-content:center;box-shadow:0 8px 0 #a86a12}
""", """    <div class="gr"></div>
    <img id="endcard-icon" src="assets/img/icon-512.png" alt="KAITHI">
    <div id="endcard-name">KAITHI</div>
    <div id="endcard-ml">കൈതി</div>
    <div id="endcard-games">Rummy · Ludo · Kazhutha<br>Thaayam · Kallan-Police</div>
    <div id="endcard-cta">kaithi.daybill.online</div>""", """    tl.fromTo('#endcard-icon', { opacity: 0, scale: 2.3, rotation: -14 }, { opacity: 1, scale: 1, rotation: 0, duration: 0.28, ease: 'power4.in' }, 0);
    tl.to('#endcard-icon', { scale: 1.05, duration: 0.07, ease: 'power2.out', yoyo: true, repeat: 1 }, 0.28);
    tl.fromTo('#endcard-name', { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: 0.3, ease: 'power3.out' }, 0.32);
    tl.fromTo('#endcard-ml', { opacity: 0, filter: 'blur(6px)' }, { opacity: 1, filter: 'blur(0px)', duration: 0.18, ease: 'power2.out' }, 0.45);
    tl.fromTo('#endcard-games', { opacity: 0, filter: 'blur(6px)' }, { opacity: 1, filter: 'blur(0px)', duration: 0.18, ease: 'power2.out' }, 0.55);
    tl.fromTo('#endcard-cta', { opacity: 0, y: 60 }, { opacity: 1, y: 0, duration: 0.4, ease: 'expo.out' }, 0.62);"""))

# ---------------------------------------------------------------- sound (absolute seconds)
SFX = [  # (id, file, start, volume)
    ('s-msg1', 'msg-in', 0.04, 1.0), ('s-msg2', 'msg-out', 0.52, 1.0), ('s-btn', 'good', 0.98, 0.5),
    ('s-tap1', 'tap-1', 1.5, 0.45), ('s-zoom', 'whoosh-1', 1.6, 0.8),
    ('s-join1', 'msg-in', 3.0, 1.0), ('s-join2', 'msg-in', 4.08, 1.0),
    ('s-start', 'start', 4.4, 0.8), ('s-board', 'board-1', 4.45, 0.7),
    ('s-dice', 'dice-shake-1', 5.6, 0.9), ('s-land', 'die-land-1', 6.0, 1.0), ('s-tap2', 'tap-1', 6.4, 1.0),
    ('s-step1', 'pawn-step-1', 6.86, 1.0), ('s-step2', 'pawn-step-2', 6.97, 1.0), ('s-step3', 'pawn-step-3', 7.08, 1.0),
    ('s-whip1', 'whoosh-2', 7.72, 0.8),
    ] + [(f's-flick{i}', f'flick-{i % 3 + 1}', round(8.2 + i * 0.1, 2), 0.8) for i in range(8)] + [
    ('s-fan', 'fan', 9.5, 1.0), ('s-whip2', 'whoosh-1', 10.12, 0.8),
    ('s-tap4', 'tap-1', 10.96, 1.0), ('s-stamp', 'stamp-1', 11.16, 1.0), ('s-cuffs', 'cuffs', 11.45, 1.0),
    ('s-win', 'win', 13.0, 0.9),
    ('s-tick1', 'tick', 15.6, 0.6), ('s-tick2', 'tick', 16.0, 0.6), ('s-tick3', 'tick', 16.4, 0.6),
    ('s-mark', 'stamp-1', 17.51, 1.0)]
def dur(f):      # the decoded length (an MP3's container length counts its padding)
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(REEL, 'assets/audio', f + '.mp3'), '-ac', '1', '-ar', '44100', '-f', 's16le', '-'], capture_output=True).stdout
    return max(0.05, len(raw) / 2 / 44100 - 0.03)
lanes = []      # end time per lane, so overlapping effects take the next lane
audio = []
for sid, f, t, vol in SFX:
    d = round(dur(f), 2)
    lane = next((i for i, end in enumerate(lanes) if end <= t), None)
    if lane is None: lanes.append(0); lane = len(lanes) - 1
    lanes[lane] = t + d
    audio.append(f'      <audio id="{sid}" class="clip" src="assets/audio/{f}.mp3" data-start="{t}" data-duration="{d}" data-volume="{vol}" data-track-index="{10 + lane}"></audio>')

hosts = '\n'.join(f'      <div id="{sid}" data-composition-id="{sid}" data-composition-src="compositions/{sid}.html" data-start="{st}" data-duration="{d}" data-track-index="1" data-track-kind="graphics" data-width="1080" data-height="1920"></div>'
                  for sid, (st, d, _) in scenes.items())
for sid, (_, _, html) in scenes.items():
    open(os.path.join(REEL, 'compositions', sid + '.html'), 'w').write(html)
# Dip the music about 5 dB under the busy moments, so the quieter effects stay on top of it: the Ludo dice
# and hop, the Rummy deal and the three ticks (absolute seconds; the lane counts from the music's start at 1.6).
DUCKS = [(5.5, 7.25), (8.12, 9.05), (15.5, 16.6)]
def duck_lane(start=1.6, low=0.55, ramp=0.08):
    pts = [{'t': 0, 'v': 1}]
    for a, b in DUCKS:
        pts += [{'t': round(a - start - ramp, 3), 'v': 1}, {'t': round(a - start, 3), 'v': low},
                {'t': round(b - start, 3), 'v': low}, {'t': round(b - start + ramp, 3), 'v': 1}]
    return json.dumps({'version': 1, 'lanes': [{'target': 'volume', 'points': pts}]}, separators=(',', ':'))
DUCK = duck_lane()
index = f"""<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1080, height=1920" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      * {{ margin: 0; padding: 0; box-sizing: border-box; }}
      html, body {{ margin: 0; width: 1080px; height: 1920px; overflow: hidden; background: #0a0e18; }}
      #root {{ position: relative; width: 100%; height: 100%; }}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="20" data-width="1080" data-height="1920">
{hosts}
      <audio id="music" class="clip" src="assets/audio/bgm-dice.mp3" data-start="1.6" data-duration="18.4" data-volume="0.7" data-automation='{DUCK}' data-fade-in="0.15" data-fade-out="1.2" data-track-index="9"></audio>
{chr(10).join(audio)}
    </div>
    <script>
      const tl = gsap.timeline({{ paused: true }});
      window.__timelines["main"] = tl;
    </script>
  </body>
</html>
"""
open(os.path.join(REEL, 'index.html'), 'w').write(index)
print('wrote', len(scenes), 'scenes and', len(audio), 'effects on', len(lanes), 'lanes')
