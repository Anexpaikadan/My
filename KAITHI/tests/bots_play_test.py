"""Bots play every game to the end through the real API, many times, with random legal moves, and check that it holds up:
every move a bot makes is accepted, no hidden card shows on another player's screen, the game finishes after its
rounds, Kallan-Police points add up, the rematch works. Mixes in players leaving mid-game and away players whose
timer plays for them.

    python tests/bots_play_test.py [games] [matches]       dev server on :8080 and the DB
    SEED=21  another random run          IDLE=1.0  the timer makes every move
    NO_SHOW=1  Rummy players never drop or declare (the deck runs out and is reshuffled; deals do not end)"""
import os, sys, json, random, subprocess, secrets, urllib.request, urllib.error, time, traceback

BASE = "http://127.0.0.1:8080/api.php?action="
MYSQL = [os.environ.get("MYSQL", "C:/xampp/mysql/bin/mysql.exe"), "-uroot", os.environ.get("DB", "kerala_games_dev"), "-N", "-e"]
PROBLEMS = []
def problem(msg):
    PROBLEMS.append(msg); print("  PROBLEM", msg)
def sql(q):
    return subprocess.run(MYSQL + [q], capture_output=True, text=True, check=True).stdout.strip()
def norl():
    import shutil, tempfile
    shutil.rmtree(os.path.join(tempfile.gettempdir(), "kg_rl"), ignore_errors=True)   # the per-IP rate limit

class P:
    def __init__(self, name):
        self.token = None
        self.name = name
        self.token = self.call("hello", {"nickname": name})["token"]
    def call(self, action, body=None, **query):
        url = BASE + action + "".join(f"&{k}={v}" for k, v in query.items())
        req = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None,
                                     method="POST" if body is not None else "GET")
        req.add_header("X-KG", "1"); req.add_header("Content-Type", "application/json")
        if self.token: req.add_header("X-Player-Token", self.token)
        try:
            with urllib.request.urlopen(req, timeout=20) as r: raw = r.read()
        except urllib.error.HTTPError as e: raw = e.read()
        try:
            return json.loads(raw)
        except Exception:
            problem(f"{action}: not JSON: {raw[:300]!r}")
            return {"error": "not_json"}
    def poll(self, code):
        j = self.call("poll", code=code, since=0, v=0)
        if "error" in j: problem(f"poll error {j}")
        return j.get("view")
    def act(self, code, action, **body):
        return self.call(action, {"code": code, "action_id": secrets.token_hex(8), **body})

def expire(code):
    sql(f"UPDATE rounds r JOIN rooms ro ON ro.id=r.room_id SET r.turn_deadline=UTC_TIMESTAMP(3) - INTERVAL 1 SECOND "
        f"WHERE ro.code='{code}' AND r.turn_deadline IS NOT NULL")

NO_SHOW = os.environ.get("NO_SHOW") == "1"   # Rummy: nobody drops or declares, so the deck runs out
OK_ERRORS = {"not_your_turn", "slow_down"}

def play(game, n, rounds, rng, leave_at=None, idle=0.0, label=""):
    norl()
    ps = [P(f"{game[:3]}{i}{rng.randint(10,99)}") for i in range(n)]
    r = ps[0].call("room_create", {"game": game, "max_players": n, "rounds": rounds, **({"pawns": rng.choice([2, 4])} if game == "ludo" else {})})
    if "code" not in r:
        problem(f"{label} room_create {r}"); return
    code = r["code"]
    for p in ps[1:]:
        j = p.call("room_join", {"code": code})
        if "error" in j: problem(f"{label} join {j}")
    v = ps[0].poll(code)
    if v["room"]["status"] == "waiting":
        j = ps[0].act(code, "room_start")
        if "error" in j: problem(f"{label} start {j}"); return
    seat = {p.poll(code)["me"]["seat"]: p for p in ps}
    left = set()
    steps = 0; seen_rounds = set(); totals_before = None
    t0 = time.time()
    while True:
        steps += 1
        if steps > 6000 or time.time() - t0 > 600:
            problem(f"{label} did not finish ({steps} steps)"); break
        views = {s: p.poll(code) for s, p in seat.items() if s not in left}
        any_v = next(iter(views.values()))
        if any_v is None: problem(f"{label} no view"); break
        room = any_v["room"]
        if room["status"] in ("finished", "abandoned"):
            break
        rd = any_v["round"]
        if rd is None:
            expire(code); continue
        seen_rounds.add(rd.get("no"))
        check_hidden(game, code, views, label)
        if leave_at is not None and steps == leave_at:
            # a player walks out mid-game
            ls = max(s for s in seat if s not in left)
            j = seat[ls].call("room_leave", {"code": code})
            if "error" in j: problem(f"{label} leave {j}")
            left.add(ls); continue
        if rd["phase"] not in ("turns", "guess"):
            expire(code); continue
        turn = rd.get("police_seat") if game == "kallan_police" else rd.get("turn_seat")
        if turn is None or turn in left or turn not in views:
            expire(code); continue
        if idle and rng.random() < idle:
            expire(code); continue          # the player on turn is away: the timer plays for them
        mv = views[turn]["round"]
        res = move(game, seat[turn], code, mv, rng, views[turn])
        if res and res.get("error") and res["error"] not in OK_ERRORS:
            problem(f"{label} {game} move error {res} (stage {mv.get('stage')}, phase {mv.get('phase')})")
            expire(code)
    final = seat[min(s for s in seat if s not in left)].poll(code)
    check_final(game, final, rounds, seen_rounds, label, left)
    # rematch works
    if final["room"]["status"] == "finished":
        host = next(p for s, p in seat.items() if final["players"][[x["seat"] for x in final["players"]].index(s)]["is_host"])
        j = host.call("rematch", {"code": code})
        if "error" in j and j["error"] not in ("need_players",):
            problem(f"{label} rematch {j}")
    return steps

def check_hidden(game, code, views, label):
    if game not in ("rummy", "kazhutha"): return
    for s, v in views.items():
        raw = json.dumps(v)
        for s2, v2 in views.items():
            if s2 == s: continue
            for c in (v2["round"] or {}).get("my_hand", []) or []:
                if f'"{c}"' in raw and c != (v["round"] or {}).get("discard_top") and c != (v["round"] or {}).get("cut_card"):
                    # the open card on the table is public; anything else from another hand is a leak
                    if game == "rummy" and c in json.dumps((v["round"] or {}).get("result")): continue
                    if game == "kazhutha":
                        rv = v["round"] or {}
                        # cards seen on the table: the trick now, the last trick (picked up when someone could not
                        # follow, so they really are in a hand now) and the cards thrown away
                        public = json.dumps([rv.get("trick"), rv.get("last"), rv.get("gone")])
                        if f'"{c}"' in public: continue
                        if f'"{c}"' not in json.dumps({k: x for k, x in rv.items() if k not in ("trick", "last", "gone")}): continue
                    problem(f"{label} seat {s} can see card {c} from seat {s2}"); return

def move(game, p, code, r, rng, v):
    if game == "kallan_police":
        hidden = [c["seat"] for c in r.get("chits", []) if c.get("role") is None and c["seat"] != v["me"]["seat"]]
        if not hidden: problem(f"KP police sees no hidden chit: {r.get('chits')}"); return None
        return p.act(code, "kp_guess", target_seat=rng.choice(hidden))
    if game == "kazhutha":
        legal = r.get("legal") or []
        if not legal: problem(f"kazhutha: my turn with no legal card, hand {r.get('my_hand')}"); return None
        return p.act(code, "kz_play", card=rng.choice(legal))
    if game in ("thaayam", "ludo"):
        pre = "th" if game == "thaayam" else "ld"
        if r["stage"] == "roll":
            return p.act(code, pre + "_roll")
        mv = r.get("movable") or []
        if not mv: problem(f"{game}: move stage with nothing movable, roll {r.get('roll')}"); return None
        return p.act(code, pre + "_move", pawn=rng.choice(mv)["i"])
    if game == "rummy":
        if r.get("my_out") is not None: return None
        if not r.get("drawn"):
            if not NO_SHOW and rng.random() < 0.02: return p.act(code, "rummy_drop")
            src = "discard" if r.get("discard_top") and rng.random() < (0.05 if NO_SHOW else 0.3) else "stock"
            j = p.act(code, "rummy_draw", **{"from": src})
            if j.get("error") in ("no_joker", "empty"):
                return p.act(code, "rummy_draw", **{"from": "stock"})
            return j
        hand = r["my_hand"]
        if not NO_SHOW and rng.random() < 0.03:
            # a hopeful (usually wrong) declare: it costs points but must never break the deal
            card = rng.choice(hand); rest = [c for c in hand if c != card]
            groups = [rest[i:i + 3] for i in range(0, len(rest), 3)]
            if len(groups[-1]) < 3 and len(groups) > 1:
                tail = groups.pop(); groups[-1] = groups[-1] + tail
            return p.act(code, "rummy_declare", groups=groups, card=card)
        return p.act(code, "rummy_discard", card=rng.choice(hand))

def check_final(game, v, rounds, seen, label, left):
    if v["room"]["status"] != "finished":
        problem(f"{label} ended as {v['room']['status']}"); return
    if v["room"]["current_round"] != v["room"]["rounds_total"] and not left:
        problem(f"{label} finished after round {v['room']['current_round']} of {v['room']['rounds_total']}")
    scores = [x["score"] for x in v["players"]]
    if game == "kallan_police":
        # each round hands out 1000 + 800 + 100 + 0 (a wrong guess swaps police and kallan)
        if sum(scores) != 1900 * v["room"]["current_round"] and not left:
            problem(f"{label} KP points {scores} don't add up to 1900 x {v['room']['current_round']}")
    if any(s < 0 for s in scores) and game not in ("rummy",):
        problem(f"{label} negative score {scores}")

if __name__ == "__main__":
    games = sys.argv[1].split(",") if len(sys.argv) > 1 else ["kallan_police", "kazhutha", "thaayam", "ludo", "rummy"]
    matches = int(sys.argv[2]) if len(sys.argv) > 2 else 4
    rng = random.Random(int(os.environ.get("SEED", "7")))
    sizes = {"kallan_police": [4], "kazhutha": [3, 4, 6, 8], "thaayam": [2, 3, 4], "ludo": [2, 3, 4], "rummy": [2, 3, 4, 6]}
    for g in games:
        for m in range(matches):
            n = rng.choice(sizes[g])
            rounds = rng.choice([1, 2, 3]) if g != "kallan_police" else rng.choice([1, 3, 5])
            leave = rng.choice([None, None, 40]) if n > (4 if g == "kallan_police" else 2) else None
            idle = float(os.environ["IDLE"]) if os.environ.get("IDLE") else rng.choice([0.0, 0.0, 0.15])
            label = f"[{g} #{m} n={n} rounds={rounds} leave={leave} idle={idle}]"
            t = time.time()
            try:
                st = play(g, n, rounds, rng, leave, idle, label)
                print(f"{label} done in {st} steps, {time.time() - t:.0f}s")
            except Exception:
                problem(f"{label} crashed: {traceback.format_exc()[-600:]}")
    print(f"\n{len(PROBLEMS)} problems")
    sys.exit(1 if PROBLEMS else 0)
