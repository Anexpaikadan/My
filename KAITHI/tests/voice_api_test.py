"""Voice chat API test.  python tests/voice_api_test.py
Needs the dev server on :8080 and migration 004 (or a fresh schema.sql).
MYSQL / DB env vars as in the other API tests."""
import os, json, subprocess, urllib.request, urllib.error

BASE = "http://127.0.0.1:8080/api.php?action="
MYSQL = [os.environ.get("MYSQL", "C:/xampp/mysql/bin/mysql.exe"), "-uroot", os.environ.get("DB", "kerala_games_dev"), "-N", "-e"]
PASS = FAIL = 0
SDP = "v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n"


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

    def poll(self, code):
        return self.call("poll", code=code, since=0, v=0)


print("1. joining the call")
a, b, c, out = Client("Voice Anu"), Client("Voice Biju"), Client("Voice Chinnu"), Client("Outsider")
code = a.call("room_create", {"game": "rummy", "max_players": 4, "rounds": 1})["code"]
b.call("room_join", {"code": code})
c.call("room_join", {"code": code})

p = a.poll(code)
check(p["voice"] == {"members": [], "in_call": False, "signals": []}, "poll shows an empty call")
ja = a.call("voice_join", {"code": code})
check(ja["ok"] and ja["seat"] == 0 and ja["members"] == [{"seat": 0, "muted": False}], "first player joins the call")
check(isinstance(ja["ice_servers"], list) and ja["ice_servers"], "phone gets STUN/TURN servers")
jb = b.call("voice_join", {"code": code})
check([m["seat"] for m in jb["members"]] == [0, 1], "second player sees who is already in")
check(c.poll(code)["voice"]["members"] == [{"seat": 0, "muted": False}, {"seat": 1, "muted": False}],
      "player not in the call still sees who is talking")
check(out.call("voice_join", {"code": code}).get("error") == "not_seated", "someone outside the room can't join")
check(out.poll(code).get("error") == "not_seated", "outsider gets no call info")

print("2. passing connection messages")
check(b.call("voice_signal", {"code": code, "to": 0, "kind": "offer", "sdp": SDP})["ok"], "offer sent to seat 0")
check(b.call("voice_signal", {"code": code, "to": 2, "kind": "offer", "sdp": SDP}).get("error") == "voice_gone",
      "can't send to a player who is not in the call")
check(c.call("voice_signal", {"code": code, "to": 0, "kind": "offer", "sdp": SDP}).get("error") == "voice_not_in",
      "can't send without joining")
check(b.call("voice_signal", {"code": code, "to": 1, "kind": "offer", "sdp": SDP}).get("error") == "voice_gone", "can't send to yourself")
check(b.call("voice_signal", {"code": code, "to": 0, "kind": "hack", "sdp": SDP}).get("error") == "bad_signal", "unknown kind refused")
check(b.call("voice_signal", {"code": code, "to": 0, "kind": "offer", "sdp": "<script>"}).get("error") == "bad_signal", "non-SDP refused")
check(b.call("voice_signal", {"code": code, "to": 0, "kind": "offer", "sdp": "v=0" + "a" * 13000}).get("error") == "bad_signal",
      "oversized message refused")
pa = a.poll(code)["voice"]
check(pa["in_call"] and pa["signals"] == [{"from": 1, "kind": "offer", "sdp": SDP}], "seat 0 gets the offer from seat 1, by seat")
check(a.poll(code)["voice"]["signals"] == [], "a message is delivered once, then deleted")
check(a.call("voice_signal", {"code": code, "to": 1, "kind": "answer", "sdp": SDP})["ok"], "answer sent back")
check(b.poll(code)["voice"]["signals"][0]["kind"] == "answer", "seat 1 gets the answer")
b.call("voice_signal", {"code": code, "to": 0, "kind": "offer", "sdp": SDP + "a=old\r\n"})
b.call("voice_signal", {"code": code, "to": 0, "kind": "offer", "sdp": SDP + "a=new\r\n"})
sigs = a.poll(code)["voice"]["signals"]
check(len(sigs) == 1 and sigs[0]["sdp"].endswith("a=new\r\n"), "a newer offer replaces one that was never picked up")
check("player_id" not in json.dumps(pa) and "pid" not in json.dumps(pa), "player ids never sent to phones")

print("3. mute, leave, timeouts")
check(b.call("voice_mute", {"code": code, "muted": True})["ok"], "mute")
check({"seat": 1, "muted": True} in a.poll(code)["voice"]["members"], "others see you muted")
b.call("voice_leave", {"code": code})
pa = a.poll(code)["voice"]
check([m["seat"] for m in pa["members"]] == [0], "leaving removes you from the call")
check(pa["signals"] == [{"from": 1, "kind": "bye", "sdp": ""}], "the others' phones are told to hang up")
check(not b.poll(code)["voice"]["in_call"], "left player's poll says not in call")
b.call("voice_join", {"code": code})
check(b.call("voice_signal", {"code": code, "to": 0, "kind": "offer", "sdp": SDP})["ok"], "rejoin works")
sql("UPDATE voice_members SET last_ping = UTC_TIMESTAMP(3) - INTERVAL 5 MINUTE WHERE player_id = "
    "(SELECT id FROM players WHERE nickname = 'Voice Biju' ORDER BY id DESC LIMIT 1)")
pa = a.poll(code)["voice"]
check([m["seat"] for m in pa["members"]] == [0], "a phone that stopped polling is dropped")
check(any(s["kind"] == "bye" for s in pa["signals"]), "and the others are told")
b.call("voice_join", {"code": code})
b.call("room_leave", {"code": code})
check([m["seat"] for m in a.poll(code)["voice"]["members"]] == [0], "leaving the room leaves the call")

print("4. open tables")
d, e = Client("Stranger One"), Client("Stranger Two")
qc = d.call("quick_match", {"game": "rummy"})["code"]
check(d.call("voice_join", {"code": qc}).get("error") == "voice_private", "no voice with strangers on open tables")
check("voice" not in d.poll(qc), "open table polls carry no voice block")

print(f"\n{PASS} passed, {FAIL} failed")
raise SystemExit(1 if FAIL else 0)
