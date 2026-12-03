"""API test for the Kallan-Police slice. Runs against http://127.0.0.1:8080."""
import os, json, subprocess, threading, urllib.request, urllib.error, secrets

BASE = "http://127.0.0.1:8080/api.php?action="
MYSQL = [os.environ.get("MYSQL", "C:/xampp/mysql/bin/mysql.exe"), "-uroot", os.environ.get("DB", "kerala_games_dev"), "-N", "-e"]
PASS = FAIL = 0


def check(cond, label):
    global PASS, FAIL
    if cond:
        PASS += 1
        print("  ok   ", label)
    else:
        FAIL += 1
        print("  FAIL ", label)


def sql(q):
    return subprocess.run(MYSQL + [q], capture_output=True, text=True, check=True).stdout.strip()


class P:
    def __init__(self, name):
        self.name, self.token = name, None

    def call(self, action, body=None, **query):
        url = BASE + action + "".join(f"&{k}={v}" for k, v in query.items())
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(url, data=data, method="POST" if body is not None else "GET")
        req.add_header("X-KG", "1")
        if data:
            req.add_header("Content-Type", "application/json")
        if self.token:
            req.add_header("X-Player-Token", self.token)
        try:
            with urllib.request.urlopen(req) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            return json.loads(e.read())

    def hello(self):
        j = self.call("hello", {"nickname": self.name})
        self.token = j["token"]
        return j

    def poll(self, code):
        return self.call("poll", code=code, since=0, v=0)


aid = lambda: secrets.token_hex(8)

print("1. create + join + auto-start")
ps = [P(n) for n in ["Appu", "Kunju", "Meenu", "Raju<script>"]]
for p in ps:
    p.hello()
host = ps[0]
j = host.call("room_create", {"game": "kallan_police", "max_players": 4, "rounds": 5})
code = j["code"]
check(j["ok"] and len(code) == 6, f"room created {code}")
check("wa.me/?text=" in j["whatsapp_url"], "whatsapp link")
info = host.call("room_info", code=code)
check(info["taken"] == 1 and info["max_players"] == 4, "room_info 1/4")
check(host.call("room_join", {"code": code})["seat"] == 0, "host rejoin keeps seat 0")
for p in ps[1:]:
    r = p.call("room_join", {"code": code})
    check(r.get("ok"), f"{p.name} joined seat {r.get('seat')}")
late = P("Late"); late.hello()
check(late.call("room_join", {"code": code}).get("error") == "started", "5th player gets 'started'")
check(late.poll(code).get("error") == "not_seated", "outsider cannot poll")

print("2. no peeking at other chits")
views = {p.name: p.poll(code)["view"] for p in ps}
v0 = views["Appu"]
check(v0["room"]["status"] == "playing" and v0["round"]["phase"] == "guess", "game auto-started, guess phase")
roles = dict(sql(f"SELECT rp.seat, c.role FROM kp_chits c JOIN rounds r ON r.id=c.round_id JOIN rooms ro ON ro.id=r.room_id "
                 f"JOIN room_players rp ON rp.room_id=ro.id AND rp.player_id=c.player_id WHERE ro.code='{code}' AND r.round_no=1").split("\n")[i].split("\t")
             for i in range(4))
roles = {int(k): v for k, v in roles.items()}
for p in ps:
    v = views[p.name]
    me = v["me"]["seat"]
    for c in v["round"]["chits"]:
        expect_visible = c["seat"] == me or roles[c["seat"]] in ("raja", "police")
        if expect_visible:
            check(c["role"] == roles[c["seat"]], f"{p.name} sees seat {c['seat']} correctly")
        else:
            check(c["role"] is None, f"{p.name} cannot see seat {c['seat']}")
    raw = json.dumps(v)
    hidden = [roles[s] for s in roles if s != me and roles[s] in ("manthri", "kallan")]
    for h in hidden:
        check(f'"role": "{h}"' not in raw, f"{p.name}'s response has no {h} chit leak")

print("3. guessing")
by_seat = {views[p.name]["me"]["seat"]: p for p in ps}
seat_of = {v: k for k, v in roles.items()}
police, kallan, manthri, raja = (by_seat[seat_of[r]] for r in ("police", "kallan", "manthri", "raja"))
check(raja.call("kp_guess", {"code": code, "target_seat": seat_of["kallan"], "action_id": aid()}).get("error") == "not_police", "non-police cannot guess")
check(police.call("kp_guess", {"code": code, "target_seat": seat_of["raja"], "action_id": aid()}).get("error") == "bad_target", "cannot accuse the Raja")
a = aid()
check(police.call("kp_guess", {"code": code, "target_seat": seat_of["kallan"], "action_id": a}).get("ok"), "police catches kallan")
check(police.call("kp_guess", {"code": code, "target_seat": seat_of["kallan"], "action_id": a}).get("dup"), "same action id again is a no-op")
check(police.call("kp_guess", {"code": code, "target_seat": seat_of["manthri"], "action_id": aid()}).get("error") == "not_now", "second guess refused")
v = ps[0].poll(code)["view"]
scores = {pl["seat"]: pl["score"] for pl in v["players"]}
check(scores == {seat_of["raja"]: 1000, seat_of["manthri"]: 800, seat_of["police"]: 100, seat_of["kallan"]: 0}, f"correct-guess points {scores}")
check(all(c["role"] for c in v["round"]["chits"]), "all chits revealed after guess")

print("4. lazy timers: result -> next round, police timeout -> random guess")
sql(f"UPDATE rounds r JOIN rooms ro ON ro.id=r.room_id SET r.turn_deadline = UTC_TIMESTAMP(3) - INTERVAL 1 SECOND WHERE ro.code='{code}' AND r.round_no=1")
v = ps[1].poll(code)["view"]
check(v["room"]["current_round"] == 2 and v["round"]["phase"] == "guess", "round 2 dealt by poll")
sql(f"UPDATE rounds r JOIN rooms ro ON ro.id=r.room_id SET r.turn_deadline = UTC_TIMESTAMP(3) - INTERVAL 1 SECOND WHERE ro.code='{code}' AND r.round_no=2")
results = []
ts = [threading.Thread(target=lambda p=p: results.append(p.poll(code))) for p in ps]
[t.start() for t in ts]; [t.join() for t in ts]
check(all(r.get("ok") for r in results), "4 simultaneous polls after deadline all ok")
check(sql(f"SELECT COUNT(*) FROM kp_guesses g JOIN rounds r ON r.id=g.round_id JOIN rooms ro ON ro.id=r.room_id WHERE ro.code='{code}' AND r.round_no=2") == "1",
      "exactly one auto-guess recorded")
total = int(sql(f"SELECT SUM(score) FROM room_players rp JOIN rooms ro ON ro.id=rp.room_id WHERE ro.code='{code}'"))
check(total == 3800, f"score total after 2 rounds is 3800 (got {total})")

print("5. play to the end, then rematch")
for _ in range(20):
    sql(f"UPDATE rounds r JOIN rooms ro ON ro.id=r.room_id SET r.turn_deadline = UTC_TIMESTAMP(3) - INTERVAL 1 SECOND WHERE ro.code='{code}' AND r.turn_deadline IS NOT NULL")
    v = ps[2].poll(code)["view"]
    if v["room"]["status"] == "finished":
        break
check(v["room"]["status"] == "finished" and v["room"]["current_round"] == 5, "finished after 5 rounds")
check(int(sql(f"SELECT SUM(score) FROM room_players rp JOIN rooms ro ON ro.id=rp.room_id WHERE ro.code='{code}'")) == 5 * 1900, "total points = 5 x 1900")
check(ps[1].call("rematch", {"code": code}).get("error") == "not_host", "only host can rematch")
check(host.call("rematch", {"code": code}).get("ok"), "host rematch")
v = host.poll(code)["view"]
check(v["room"]["status"] == "playing" and v["room"]["current_round"] == 1 and all(p["score"] == 0 for p in v["players"]), "rematch: round 1, scores 0")

print("6. chat")
check(ps[3].call("chat", {"code": code, "body": "<b>hi</b>", "action_id": aid()}).get("ok"), "chat sent")
check(ps[3].call("chat", {"code": code, "body": "again", "action_id": aid()}).get("error") == "slow_down", "1 msg/sec limit")
m = host.poll(code)["messages"]
check(any(x["body"] == "<b>hi</b>" and x["kind"] == "chat" for x in m), "chat stored as plain text (escaped by client)")
check(any("Raju<script>" in x["body"] for x in m if x["kind"] == "system"), "nickname kept as text in system lines")

print("7. race for the last seat")
racers = [P(f"R{i}") for i in range(5)]
for r in racers: r.hello()
code2 = racers[0].call("room_create", {"game": "kallan_police", "max_players": 4, "rounds": 5})["code"]
racers[1].call("room_join", {"code": code2}); racers[2].call("room_join", {"code": code2})
out = []
ts = [threading.Thread(target=lambda p=p: out.append(p.call("room_join", {"code": code2}))) for p in racers[3:]]
[t.start() for t in ts]; [t.join() for t in ts]
check(sorted(bool(o.get("ok")) for o in out) == [False, True], f"exactly one wins the last seat {[o.get('error') for o in out]}")
check(sql(f"SELECT COUNT(*) FROM room_players rp JOIN rooms ro ON ro.id=rp.room_id WHERE ro.code='{code2}'") == "4", "room has 4 players")

print("8. leave in lobby passes host on")
lob = [P("L1"), P("L2")]
for p in lob: p.hello()
code3 = lob[0].call("room_create", {"game": "kallan_police", "max_players": 4, "rounds": 5})["code"]
lob[1].call("room_join", {"code": code3})
lob[0].call("room_leave", {"code": code3})
v = lob[1].poll(code3)["view"]
check(v["me"]["is_host"] and len(v["players"]) == 1, "L2 is host after L1 leaves")
check(lob[0].call("room_create", {"game": "rummy", "max_players": 9, "rounds": 7}).get("ok"), "rummy room with out-of-range options is clamped, not refused")

print("9. request hygiene")
req = urllib.request.Request(BASE + "room_info&code=" + code)
try:
    urllib.request.urlopen(req); ok = False
except urllib.error.HTTPError as e:
    ok = e.code == 400
check(ok, "missing X-KG header is refused")
check(P("x").call("room_info", code="ZZZZZZ").get("error") == "not_found", "unknown room 404")

print(f"\n{PASS} passed, {FAIL} failed")
