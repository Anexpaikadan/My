KAITHI sound slots
==================

The app plays its own original sounds, made in the browser. You can replace any of these moments
with a sound file, as long as you own it or have a licence for it (film songs and BGMs are owned by
their composers and music labels, even short clips).

Slots:
  open    - first tap after opening the app
  start   - a game starts
  win     - you win a game or a deal
  lose    - you lose a game or a deal
  caught  - the Police catches the Kallan

How:
  1. Put the file in this folder, e.g. my-win.mp3  (mp3, m4a or ogg; keep it small, under 200 KB).
  2. List it in sounds.json:   {"win": "my-win.mp3", "open": "my-open.mp3"}
  3. Upload both files. Only the first 4 seconds are played.
