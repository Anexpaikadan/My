"""Rummy API test. Needs the dev server on :8080 and XAMPP MariaDB.  python tests/rummy_api_test.py"""
import os, json, subprocess, secrets, urllib.request, urllib.error

BASE = "http://127.0.0.1:8080/api.php?action="
MYSQL = [os.environ.get("MYSQL", "C:/xampp/mysql/bin/mysql.exe"), "-uroot", os.environ.get("DB", "kerala_games_dev"), "-N", "-e"]
PASS = FAIL = 0


def check(cond, label):
    global PASS, FAIL
    PASS += bool(cond)
    FAIL += not cond
    print("  ok   " if cond else "  FAIL ", label)


def sql(q):
    return subprocess.run(MYSQL + [q], capture_output=True, text=True, check=True).stdout.strip()


aid = lambda: secrets.token_hex(8)


class P:
    def __init__(self, name):
        self.name = name
        self.token = self.call("hello", {"nickname": name})["token"]

    def call(self, action, body=None, **query):
        url = BASE + action + "".join(f"&{k}={v}" for k, v in query.items())
        req = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None,
                                     method="POST" if body is not None else "GET")
        req.add_header("X-KG", "1")
        req.add_header("Content-Type", "application/json")
        if getattr(self, "token", None):
            req.add_header("X-Player-Token", self.token)
        try:
            with urllib.request.urlopen(req) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            return json.loads(e.read())

    def view(self, code):
        return self.call("poll", code=code, since=0, v=0)["view"]

    def act(self, code, action, **body):
        return self.call(action, {"code": code, "action_id": aid(), **body})


def round_id(code):
    return sql(f"SELECT r.id FROM rounds r JOIN rooms ro ON ro.id=r.room_id WHERE ro.code='{code}' AND r.round_no=ro.current_round")


def get_state(code):
    return json.loads(sql(f"SELECT state FROM rummy_states WHERE round_id={round_id(code)}"))


def set_state(code, st):
    sql(f"UPDATE rummy_states SET state='{json.dumps(st)}' WHERE round_id={round_id(code)}")


def expire(code):
    sql(f"UPDATE rounds r JOIN rooms ro ON ro.id=r.room_id SET r.turn_deadline=UTC_TIMESTAMP(3) - INTERVAL 1 SECOND "
        f"WHERE ro.code='{code}' AND r.turn_deadline IS NOT NULL")


def scores(code):
    rows = sql(f"SELECT rp.seat, rp.score FROM room_players rp JOIN rooms ro ON ro.id=rp.room_id WHERE ro.code='{code}'")
    return {int(a): int(b) for a, b in (l.split("\t") for l in rows.splitlines())}


def hands(st):
    h = st["hands"]
    return {int(k): v for k, v in h.items()} if isinstance(h, dict) else dict(enumerate(h))


def set_hand(st, seat, cards):
    if isinstance(st["hands"], dict):
        st["hands"][str(seat)] = cards
    else:
        st["hands"][seat] = cards


WIN = [["4H1", "5H1", "6H1"], ["9S1", "TS1", "JS1", "QS1"], ["2C1", "2D1", "2S1"], ["KD1", "KC1", "KH1"]]
WRONG = [["4H1", "5H1", "6H1"], ["9S1", "9C1", "9D1", "9H1"], ["2C1", "2D1", "2S1"], ["KD1", "KC1", "KH1"]]
flat = lambda g: [c for grp in g for c in grp]

print("1. create, start early, deal")
ps = [P(n) for n in ["Anu", "Biju", "Chinnu"]]
by_seat = {}
r = ps[0].call("room_create", {"game": "rummy", "max_players": 4, "rounds": 3})
code = r["code"]
check(r["ok"], f"rummy room {code}")
for p in ps[1:]:
    p.call("room_join", {"code": code})
check(ps[1].call("room_start", {"code": code}).get("error") == "not_host", "only host can start early")
check(ps[0].call("room_start", {"code": code}).get("ok"), "host starts with 3 of 4")
views = {p.name: p.view(code) for p in ps}
for p in ps:
    by_seat[views[p.name]["me"]["seat"]] = p
rd = views["Anu"]["round"]
check(views["Anu"]["room"]["status"] == "playing" and rd["phase"] == "turns", "deal 1 in turns phase")
check(all(len(v["round"]["my_hand"]) == 13 for v in views.values()), "everyone has 13 cards")
st = get_state(code)
check(len(st["stock"]) == 106 - 39 - 2, f"3 players use 2 decks: stock {len(st['stock'])}")
for p in ps:
    v = views[p.name]
    me = v["me"]["seat"]
    raw = json.dumps(v)
    leaks = [c for s, h in hands(st).items() if s != me for c in h if f'"{c}"' in raw]
    check(not leaks, f"{p.name} sees no other hand {leaks}")
check(all(s["cards"] == 13 for s in rd["seats"]), "others shown as card counts only")
check("stock" not in json.dumps(rd).replace("stock_count", ""), "stock contents not sent")

print("2. turns")
turn = rd["turn_seat"]
tp = by_seat[turn]
other = by_seat[(turn + 1) % 3]
check(other.act(code, "rummy_draw", **{"from": "stock"}).get("error") == "not_your_turn", "out of turn draw refused")
check(tp.act(code, "rummy_discard", card=tp.view(code)["round"]["my_hand"][0]).get("error") == "draw_first", "discard before draw refused")
d = tp.act(code, "rummy_draw", **{"from": "stock"})
check(d.get("ok") and len(tp.view(code)["round"]["my_hand"]) == 14, f"drew {d.get('card')} -> 14 cards")
check(tp.act(code, "rummy_draw", **{"from": "stock"}).get("error") == "already_drew", "second draw refused")
check(tp.act(code, "rummy_discard", card="XX2").get("error") in ("not_in_hand",), "discarding a card you lack refused") \
    if "XX2" not in tp.view(code)["round"]["my_hand"] else None
a = aid()
card = d["card"]
r1 = tp.call("rummy_discard", {"code": code, "card": card, "action_id": a})
r2 = tp.call("rummy_discard", {"code": code, "card": card, "action_id": a})
v = tp.view(code)["round"]
check(r1.get("ok") and r2.get("dup") and len(v["my_hand"]) == 13, "double-tap discard: one card leaves")
check(v["discard_top"] == card and v["turn_seat"] == (turn + 1) % 3, "card on open pile, turn passed on")

print("3. joker cannot be taken from the open pile")
st = get_state(code)
st["discard"].append("XX1")
set_state(code, st)
check(other.act(code, "rummy_draw", **{"from": "discard"}).get("error") == "no_joker", "joker pick refused")
check(other.act(code, "rummy_draw", **{"from": "discard_pile"}).get("error") == "bad_request", "bad pile name refused")

print("4. valid declare ends the deal")
seat = other.view(code)["me"]["seat"]
st = get_state(code)
set_hand(st, seat, flat(WIN) + ["3C1"])
st["drawn"] = True
st["last_drawn"] = "3C1"
set_state(code, st)
check(other.act(code, "rummy_declare", groups=WIN[:3], card="3C1").get("error") == "bad_groups", "groups missing cards refused")
r = other.act(code, "rummy_declare", groups=WIN, card="3C1")
check(r.get("valid") is True, "valid show accepted")
v = other.view(code)
res = v["round"]["result"]
check(v["round"]["phase"] == "scored" and res["winner_seat"] == seat, "deal scored, declarer won")
sc = scores(code)
check(sc[seat] == 0 and all(0 < sc[s] <= 80 for s in sc if s != seat), f"winner 0, losers 1..80: {sc}")
db_rows = sql(f"SELECT COUNT(*) FROM rummy_scores WHERE round_id={round_id(code)}")
check(db_rows == "3", "3 score rows written")
for pr in res["players"]:
    if pr["result"] == "lost":
        check(pr["points"] == sc[pr["seat"]], f"seat {pr['seat']} penalty {pr['points']} matches total")

print("5. next deal; wrong show; drop; last player wins")
before = scores(code)
expire(code)
v = ps[0].view(code)
check(v["round"]["no"] == 2 and v["round"]["phase"] == "turns", "deal 2 dealt after result timer")
turn = v["round"]["turn_seat"]
tp = by_seat[turn]
st = get_state(code)
set_hand(st, turn, flat(WRONG) + ["3C1"])
st["drawn"] = True
set_state(code, st)
r = tp.act(code, "rummy_declare", groups=WRONG, card="3C1")
check(r.get("valid") is False and r.get("reason") == "no_two_seq", f"wrong show: {r.get('reason')}")
check(scores(code)[turn] == before[turn] + 80, "wrong show costs 80")
v = tp.view(code)["round"]
check(v["my_out"] == "wrong_show" and v["turn_seat"] != turn, "wrong-show player is out, turn moved")
np_ = by_seat[v["turn_seat"]]
check(np_.act(code, "rummy_drop").get("ok"), "next player drops before drawing")
dropped_seat = v["turn_seat"]
check(scores(code)[dropped_seat] == before[dropped_seat] + 20, "first drop = 20")
v = ps[0].view(code)["round"]
remaining = [s for s in (0, 1, 2) if s not in (turn, dropped_seat)][0]
check(v["phase"] == "scored" and v["result"]["winner_seat"] == remaining, "last player in wins the deal")

print("6. timeouts: auto-play, then drop after 2 misses")
expire(code)
v = ps[0].view(code)["round"]
check(v["no"] == 3, "deal 3")
first = v["turn_seat"]
hand_before = len(hands(get_state(code))[first])
expire(code)
v = ps[0].view(code)["round"]
h = hands(get_state(code))[first]
check(v["turn_seat"] != first and len(h) == 13 == hand_before, "timeout: card drawn + discarded for them, turn moved")
expire(code); ps[0].view(code)
expire(code); ps[0].view(code)       # everyone has 1 miss now
expire(code)
v = ps[0].view(code)["round"]
check(next(s for s in v["seats"] if s["seat"] == first)["out"] == "middle_drop", "second miss -> middle drop (40)")

print("7. leaving mid-deal counts as a drop; game finishes, lowest wins")
leaver = by_seat[v["turn_seat"]]
leaver.call("room_leave", {"code": code})
v = ps[0].view(code) if ps[0] is not leaver else ps[1].view(code)
check(v["round"]["phase"] == "scored", "deal over after leave (one player left)")
watcher = ps[0] if ps[0] is not leaver else ps[1]
expire(code)
v = watcher.view(code)
check(v["room"]["status"] == "finished", "finished after 3 deals")
msgs = watcher.call("poll", code=code, since=0, v=0)["messages"]
sc = scores(code)
leaver_seat = next(k for k, p in by_seat.items() if p is leaver)
active = [s for s in sc if s != leaver_seat]
low = min(sc[s] for s in active)
sysm = [json.loads(m["body"]) for m in msgs if m["kind"] == "system" and m["body"].startswith("{")]
check(any(x["k"] == "sys.game_over" and x["p"]["score"] == low for x in sysm), f"lowest score {low} announced as winner")

print(f"\n{PASS} passed, {FAIL} failed")
