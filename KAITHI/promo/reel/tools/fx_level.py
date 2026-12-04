"""Louder, even copies of the game's effect sounds for the Reel.

The game mixes its effects quietly, for an hour of play under its own music. In a 20 s Reel at -14 LUFS they
have to sit over the music. This reads the originals from KAITHI/assets/sfx and writes the Reel's copies to
assets/audio, so the loudest 50 ms of each lands at TARGET dB RMS, with a limiter keeping peaks under -1 dBFS.
The game's own files are never changed. The tunes (start, win) are already loud and are left out.
Run: python3 tools/fx_level.py, then python3 tools/build.py
"""
import os, subprocess, numpy as np
REEL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(REEL, '..', '..', 'assets', 'sfx')
R = 44100
TARGET = {'whoosh-1': -18, 'whoosh-2': -18, 'board-1': -17}   # air under the cuts sits lower
DEFAULT = -14
FX = ['tap-1', 'msg-in', 'msg-out', 'good', 'pawn-step-1', 'pawn-step-2', 'pawn-step-3', 'dice-shake-1',
      'die-land-1', 'flick-1', 'flick-2', 'flick-3', 'fan', 'stamp-1', 'cuffs', 'whoosh-1', 'whoosh-2',
      'board-1', 'chit-1', 'tick']
def loudest(x, w=int(.05 * R)):
    return max(np.mean(x[j:j + w] ** 2) for j in range(0, max(1, len(x) - w), w // 4))
for f in FX:
    src = os.path.join(SRC, f + '.mp3')
    x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', src, '-ac', '1', '-ar', str(R), '-f', 'f32le', '-'],
                                     capture_output=True, check=True).stdout, np.float32)
    now = 10 * np.log10(loudest(x) + 1e-12)
    gain = max(0.0, TARGET.get(f, DEFAULT) - now)   # only ever raise: the loud hits (stamp, good) stay as they are
    out = os.path.join(REEL, 'assets', 'audio', f + '.mp3')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-ac', '1', '-ar', str(R), '-af',
                    f'aresample=176400,volume={gain:.2f}dB,alimiter=limit=0.85:level=disabled:attack=0.5:release=40,aresample={R}',
                    '-c:a', 'libmp3lame', '-b:a', '128k', out], check=True)
    print(f'{f:13s} loudest {now:6.1f} dB  gain {gain:+5.1f} dB')
