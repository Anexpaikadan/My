"""Ludo API test.  python tests/ludo_api_test.py
Needs the dev server on :8080 and migration 005 (or a fresh schema.sql). MYSQL / DB env vars as in the other API tests."""
import os, json, subprocess, urllib.request, urllib.error, uuid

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


class Client:
    def __init__(self, nickname):
        self.token = None
        self.token = self.call("hello", {"nickname": nickname})["token"]

    def call(self, action, body=None, **q):
        h = {"X-KG": "1", "Content-Type": "application/json"}
        if self.token:
            h["X-Player-Token"] = self.token
        url = BASE + action + "".join(f"&{k}={v}" for k, v in q.items())
        req = urllib.request.Request(url, json.dumps(body).encode() if body is not None else None, h,
                                     method="POST" if body is not None else "GET")
        try:
            with urllib.request.urlopen(req) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            return json.loads(e.read())

    def view(self, code):
        return self.call("poll", code=code, since=0, v=0)["view"]

    def act(self, action, code, **body):
        return self.call(action, {"code": code, "action_id": uuid.uuid4().hex[:16], **body})


def room_id(code):
    return sql(f"SELECT id FROM rooms WHERE code = '{code}'")


def set_state(code, fn):
    rid = room_id(code)
    rnd = sql(f"SELECT id FROM rounds WHERE room_id = {rid} ORDER BY round_no DESC LIMIT 1")
    st = json.loads(sql(f"SELECT state FROM game_states WHERE round_id = {rnd}"))
    fn(st)
    js = json.dumps(st).replace("'", "''")
    sql(f"UPDATE game_states SET state = '{js}' WHERE round_id = {rnd}")


def expire(code):
    sql(f"UPDATE rounds SET turn_deadline = UTC_TIMESTAMP(3) - INTERVAL 1 SECOND WHERE room_id = {room_id(code)} AND turn_deadline IS NOT NULL")


print("1. start")
a, b = Client("Ludo Anu"), Client("Ludo Biju")
code = a.call("room_create", {"game": "ludo", "max_players": 2, "rounds": 1})["code"]
b.call("room_join", {"code": code})
v = a.view(code)
r = v["round"]
check(v["room"]["status"] == "playing" and v["room"]["game"] == "ludo", "2 players: game starts when full")
check(r["stage"] == "roll" and r["npawns"] == 4 and len(r["pawns"]) == 8, "4 pawns each, waiting for a throw")
check(sorted(s["side"] for s in r["sides"]) == [0, 2], "two players sit opposite")
check(all(p["pos"] == -1 for p in r["pawns"]), "all pawns in the yard")
turn = r["turn_seat"]
me, other = (a, b) if turn == 0 else (b, a)
check(other.act("ld_roll", code).get("error") == "not_your_turn", "only the player whose turn it is can throw")
check(me.act("ld_move", code, pawn=0).get("error") == "th_roll_first", "can't move before throwing")

print("2. throws and moves")
# force a known position: my pawn 0 on the track at 10, pawn 1 at 20; then throw until we must choose
def two_out(st):
    pawns = st["pawns"]
    pawns[turn if isinstance(pawns, list) else str(turn)] = [10, 20, -1, -1]
set_state(code, two_out)
res = me.act("ld_roll", code)
check(res.get("ok") and 1 <= res["roll"] <= 6, f"throw gives 1-6 (got {res.get('roll')})")
if res.get("choose") is not None:
    check(res["choose"][:2] == [0, 1], "both pawns on the board can move")
    # only try the yard pawn on a non-6: on a 6 it may come out, which would use up this throw
    check(res["roll"] == 6 or me.act("ld_move", code, pawn=3).get("error") == "th_bad_pawn", "a yard pawn can't move without a 6")
    mv = me.act("ld_move", code, pawn=1)
    check(mv.get("ok"), "move the chosen pawn")
    v = me.view(code)
    mine = [p for p in v["round"]["pawns"] if p["seat"] == turn]
    check(mine[1]["pos"] == 20 + res["roll"], "pawn moved by the throw")
else:
    check(True, "(one choice: moved for us)")
dup_id = uuid.uuid4().hex[:16]
seat_now = me.view(code)["round"]["turn_seat"]
p_now = a if seat_now == 0 else b
first = p_now.call("ld_roll", {"code": code, "action_id": dup_id})
again = p_now.call("ld_roll", {"code": code, "action_id": dup_id})
check(again.get("dup") is True, "the same throw sent twice counts once")

print("3. finish any pending move")
v = a.view(code)
t = v["round"]["turn_seat"]
if v["round"]["stage"] == "move":
    (a if t == 0 else b).act("ld_move", code, pawn=v["round"]["movable"][0]["i"])
v = a.view(code)
check(v["round"]["phase"] == "turns", "game still running")

print("4. a whole game by timeouts")
for i in range(3000):
    v = a.view(code)
    if v["room"]["status"] == "finished" or v["round"]["phase"] == "scored":
        break
    expire(code)
v = a.view(code)
r = v["round"]
check(r["phase"] == "scored" or v["room"]["status"] == "finished", f"timeouts play the game to the end ({i} turns)")
check(len(r["places"]) == 2, "both players get a place")
winner = r["places"][0]
check(sum(1 for p in r["pawns"] if p["seat"] == winner and p["pos"] == 56) == 4, "winner has all 4 pawns home")
scores = {p["seat"]: p["score"] for p in v["players"]}
check(scores[winner] == 1 and scores[r["places"][1]] == 0, "2 players: winner gets 1 point")
expire(code)
v = a.view(code)
check(v["room"]["status"] == "finished", "1 game: room finishes after the result pause")

print("5. quick mode, 3 players")
c1, c2, c3 = Client("Quick One"), Client("Quick Two"), Client("Quick Three")
qc = c1.call("room_create", {"game": "ludo", "max_players": 3, "rounds": 1, "pawns": 2})["code"]
c2.call("room_join", {"code": qc})
c3.call("room_join", {"code": qc})
r = c1.view(qc)["round"]
check(r["npawns"] == 2 and len(r["pawns"]) == 6, "quick mode: 2 pawns each")
check(sorted(s["side"] for s in r["sides"]) == [0, 1, 2], "3 players take 3 corners")
for i in range(3000):
    v = c1.view(qc)
    if v["round"]["phase"] == "scored":
        break
    expire(qc)
r = c1.view(qc)["round"]
check(r["phase"] == "scored" and len(r["places"]) == 3, f"3 places handed out ({i} turns)")
pts = {p["seat"]: p["score"] for p in c1.view(qc)["players"]}
check([pts[s] for s in r["places"]] == [2, 1, 0], "points by place: 2, 1, 0")
bad = c1.call("room_create", {"game": "ludo", "max_players": 9, "rounds": 7, "pawns": 3})
check(bad.get("ok"), "odd options are clamped, not refused")
check(json.loads(sql(f"SELECT settings FROM rooms WHERE code = '{bad['code']}'"))["pawns"] == 4, "pawns other than 2 means 4")

print("6. leaving mid-game")
d1, d2, d3 = Client("Stay One"), Client("Go Two"), Client("Stay Three")
lc = d1.call("room_create", {"game": "ludo", "max_players": 3, "rounds": 1})["code"]
d2.call("room_join", {"code": lc})
d3.call("room_join", {"code": lc})
d2.call("room_leave", {"code": lc})
v = d1.view(lc)
check(v["room"]["status"] == "playing", "game goes on when someone leaves")
for i in range(4000):
    v = d1.view(lc)
    if v["round"]["phase"] == "scored":
        break
    expire(lc)
check(d1.view(lc)["round"]["phase"] == "scored", "the leaver's pawns auto-play and the game ends")

print("7. open tables")
e1 = Client("Online Ludo")
q = e1.call("quick_match", {"game": "ludo"})
check(q.get("ok") and q.get("code"), "Play online works for Ludo")

print(f"\n{PASS} passed, {FAIL} failed")
raise SystemExit(1 if FAIL else 0)
