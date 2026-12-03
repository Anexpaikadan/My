"""Kazhutha, Thaayam and quick-match API test. Needs the dev server on :8080.  python tests/new_games_api_test.py"""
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
        self.token = None
        self.token = self.call("hello", {"nickname": name})["token"]

    def call(self, action, body=None, **query):
        url = BASE + action + "".join(f"&{k}={v}" for k, v in query.items())
        req = urllib.request.Request(url, data=json.dumps(body).encode() if body is not None else None,
                                     method="POST" if body is not None else "GET")
        req.add_header("X-KG", "1")
        req.add_header("Content-Type", "application/json")
        if self.token:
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


def expire(code):
    sql(f"UPDATE rounds r JOIN rooms ro ON ro.id=r.room_id SET r.turn_deadline=UTC_TIMESTAMP(3) - INTERVAL 1 SECOND "
        f"WHERE ro.code='{code}' AND r.turn_deadline IS NOT NULL")


def state(code):
    rid = sql(f"SELECT r.id FROM rounds r JOIN rooms ro ON ro.id=r.room_id WHERE ro.code='{code}' AND r.round_no=ro.current_round")
    return rid, json.loads(sql(f"SELECT state FROM game_states WHERE round_id={rid}"))


print("1. Kazhutha: deal, A-spades lead, follow suit, hidden hands")
ps = [P(n) for n in ["Anu", "Biju", "Chinnu"]]
code = ps[0].call("room_create", {"game": "kazhutha", "max_players": 3, "rounds": 1})["code"]
for p in ps[1:]:
    p.call("room_join", {"code": code})
views = [p.view(code) for p in ps]
r = views[0]["round"]
check(views[0]["room"]["status"] == "playing" and r["phase"] == "turns", "auto-started when 3 joined")
check(sum(len(v["round"]["my_hand"]) for v in views) == 52, "52 cards dealt between the three hands")
_, st = state(code)
for v in views:
    me = v["me"]["seat"]
    raw = json.dumps(v)
    hands = st["hands"].items() if isinstance(st["hands"], dict) else enumerate(st["hands"])
    leak = [c for s, h in hands if int(s) != me for c in h if f'"{c}"' in raw]
    check(not leak, f"seat {me} sees no other hand")
by_seat = {v["me"]["seat"]: p for v, p in zip(views, ps)}
lead = by_seat[r["turn_seat"]]
lv = lead.view(code)["round"]
check("AS1" in lv["my_hand"] and lv["legal"] == ["AS1"], "A-spades holder leads and it is their only legal card")
other = next(c for c in lv["my_hand"] if c != "AS1")
check(lead.act(code, "kz_play", card=other).get("error") == "kz_lead_ace", "must open with the A-spades")
nxt = by_seat[(r["turn_seat"] + 1) % 3]
check(nxt.act(code, "kz_play", card=nxt.view(code)["round"]["my_hand"][0]).get("error") == "not_your_turn", "out of turn refused")
a = aid()
r1 = lead.call("kz_play", {"code": code, "card": "AS1", "action_id": a})
r2 = lead.call("kz_play", {"code": code, "card": "AS1", "action_id": a})
check(r1.get("ok") and r2.get("dup"), "double tap plays once")
nv = nxt.view(code)["round"]
check(nv["turn_seat"] == nxt.view(code)["me"]["seat"] and nv["trick"][0]["card"] == "AS1", "turn moved on, A-spades on the table")
spades = [c for c in nv["my_hand"] if c[1] == "S"]
if spades:
    off = next((c for c in nv["my_hand"] if c[1] != "S"), None)
    if off:
        check(nxt.act(code, "kz_play", card=off).get("error") == "kz_follow_suit", "must follow suit when holding spades")
    check(set(nv["legal"]) == set(spades), "legal cards are exactly the spades")

print("2. Kazhutha: timers play the round out, one donkey")
for _ in range(200):
    expire(code)
    v = ps[0].view(code)
    if v["room"]["status"] == "finished" or (v["round"] and v["round"]["phase"] == "scored"):
        break
rv = v["round"]
check(rv["phase"] == "scored" or v["room"]["status"] == "finished", "round reached the end")
total = int(sql(f"SELECT SUM(score) FROM room_players rp JOIN rooms ro ON ro.id=rp.room_id WHERE ro.code='{code}'"))
check(total == 1, "exactly one donkey point given")
expire(code)
v = ps[0].view(code)
check(v["room"]["status"] == "finished", "1-round game finishes")

print("3. Thaayam: roll, move, win")
tp = [P("Devu"), P("Eby")]
tcode = tp[0].call("room_create", {"game": "thaayam", "max_players": 2, "rounds": 1})["code"]
tp[1].call("room_join", {"code": tcode})
tv = [p.view(tcode) for p in tp]
check(tv[0]["room"]["status"] == "playing" and tv[0]["round"]["stage"] == "roll", "thaayam started, waiting for a throw")
check(len(tv[0]["round"]["pawns"]) == 8 and all(pw["pos"] == -1 for pw in tv[0]["round"]["pawns"]), "8 pawns, all waiting to come out")
tby = {v["me"]["seat"]: p for v, p in zip(tv, tp)}
cur = tby[tv[0]["round"]["turn_seat"]]
check(cur.act(tcode, "th_move", pawn=0).get("error") == "th_roll_first", "cannot move before throwing")
rr = cur.act(tcode, "th_roll")
check(rr.get("ok") and 1 <= rr.get("roll", 0) <= 6, f"threw a {rr.get('roll')}")
after = cur.view(tcode)["round"]
if rr["roll"] == 1:
    check(any(pw["pos"] == 0 for pw in after["pawns"]), "a 1 brought a pawn out (only move, made automatically)")
else:
    check(all(pw["pos"] == -1 for pw in after["pawns"]), "no 1: no pawn could come out")
rid, st = state(tcode)
for s in st["order"]:
    key = str(s) if isinstance(st["pawns"], dict) else s
    st["pawns"][key] = [24, 24, 24, 18]
    (st["captured"].__setitem__(key, True))
sql(f"UPDATE game_states SET state='{json.dumps(st)}' WHERE round_id={rid}")
for _ in range(400):
    expire(tcode)
    v = tp[0].view(tcode)
    if v["room"]["status"] == "finished":
        break
check(v["room"]["status"] == "finished", "someone brought all 4 pawns home and the game finished")
check(sorted(p["score"] for p in v["players"]) == [0, 1], "winner got 1 point")

print("4. Quick match: open tables, auto-start, quick chat only")
qs = [P("Q1"), P("Q2"), P("Q3")]
q1 = qs[0].call("quick_match", {"game": "kazhutha"})
check(q1.get("joined") == "new", "first player opens a new table")
q2 = qs[1].call("quick_match", {"game": "kazhutha"})
q3 = qs[2].call("quick_match", {"game": "kazhutha"})
check(q2.get("code") == q1["code"] == q3.get("code") and q2.get("joined") == "table", "next players sit at the same table")
check(qs[0].call("quick_match", {"game": "kazhutha"}).get("joined") == "already", "asking again returns your table")
qcode = q1["code"]
lv = qs[0].view(qcode)
check(lv["room"]["is_public"] and lv["room"]["status"] == "waiting", "open table waits for more (max 5)")
check(lv["room"]["autostart_ms"] is not None and lv["room"]["autostart_ms"] > 0, "auto-start countdown running with 3 of 5")
check(qs[0].act(qcode, "chat", body="hello strangers").get("error") == "quick_only", "free text refused on an open table")
check(qs[0].act(qcode, "chat", body="qc.gl").get("ok"), "quick phrase allowed")
msgs = qs[1].call("poll", code=qcode, since=0, v=0)["messages"]
check(any(m["kind"] == "emoji" and m["body"] == "qc.gl" for m in msgs), "quick phrase stored as a phrase key")
sql(f"UPDATE rooms SET updated_at = UTC_TIMESTAMP(3) - INTERVAL 31 SECOND WHERE code='{qcode}'")
v = qs[1].view(qcode)
check(v["room"]["status"] == "playing", "table started by itself after the wait")
rq = qs[0].call("quick_match", {"game": "rummy"})
check(rq.get("joined") in ("new", "table") and rq.get("code") != qcode, "other games have their own tables")

print(f"\n{PASS} passed, {FAIL} failed")
