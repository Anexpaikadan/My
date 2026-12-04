"""Play online with computer players, through the real API.

An open table looks for real players for 20 seconds; then computer players take the empty seats and the game starts.
For every game this checks: the lobby counts down from 20 s, nobody is added before that, the empty seats fill with
computer players (marked "bot" in the view, never "away"), the computer players make their own moves (no timeout
penalties, no "the timer chose" lines), the game finishes, a computer player says "good game", and a table where only
computer players are left closes. In Rummy the real player drops every deal, so the computer players must finish the
deal on their own with a correct show.

    python tests/bots_online_test.py          dev server on :8080 and the DB (MYSQL, DB as in the other tests)
    WAIT=1  wait the real 20 seconds once instead of moving the clock"""
import os, sys, time, random
sys.dont_write_bytecode = True   # no __pycache__ in tests/
sys.path.insert(0, os.path.dirname(__file__))
import bots_play_test as B
from bots_play_test import P, sql, expire, norl

ok = fail = 0
def check(name, cond, extra=""):
    global ok, fail
    if cond: ok += 1; print("  ok   ", name)
    else: fail += 1; print("  FAIL ", name, extra)

def skip_search(code):
    sql(f"UPDATE rooms SET created_at = created_at - INTERVAL 30 SECOND, search_from = search_from - INTERVAL 30 SECOND WHERE code='{code}'")

def messages(code):
    return sql(f"SELECT m.kind, m.body FROM messages m JOIN rooms r ON r.id=m.room_id WHERE r.code='{code}' ORDER BY m.id")

def run(game, humans=1, real_wait=False, rng=None):
    print(f"== {game} ({humans} real player{'s' if humans > 1 else ''})")
    norl()
    sql("UPDATE rooms SET status='abandoned' WHERE is_public=1 AND status IN ('waiting','playing')")  # a clean lobby
    ps = [P(f"on{game[:3]}{i}{rng.randint(10, 99)}") for i in range(humans)]
    codes = [p.call("quick_match", {"game": game}).get("code") for p in ps]
    code = codes[0]
    check(f"{game}: real players share one table", len(set(codes)) == 1, codes)
    v = ps[0].poll(code)
    ms = v["room"]["autostart_ms"]
    check(f"{game}: lobby counts down from 20 s ({ms} ms)", ms is not None and 15000 < ms <= 20000, ms)
    check(f"{game}: no computer players during the search", not any(p.get("bot") for p in v["players"]) and v["room"]["status"] == "waiting")
    if real_wait:
        time.sleep(20.5)
    else:
        skip_search(code)
    v = ps[0].poll(code)
    bots = [p for p in v["players"] if p.get("bot")]
    check(f"{game}: started after the search", v["room"]["status"] == "playing", v["room"]["status"])
    check(f"{game}: {len(bots)} computer players fill the empty seats",
          len(v["players"]) == v["room"]["max_players"] and len(bots) == v["room"]["max_players"] - humans)
    check(f"{game}: computer players have names and are never away", all(b["name"] and not b["away"] for b in bots))
    seat = {p.poll(code)["me"]["seat"]: p for p in ps}
    bot_seats = {b["seat"] for b in bots}

    t0 = time.time(); steps = 0; dropped_this = set(); deals_by_show = 0
    while True:
        steps += 1
        if time.time() - t0 > 400 or steps > 8000:
            check(f"{game}: finished in time", False, f"{steps} steps"); return code
        views = {s: p.poll(code) for s, p in seat.items()}
        v = next(iter(views.values()))
        if v["room"]["status"] == "finished":
            break
        r = v.get("round")
        if not r or r.get("phase") != ("guess" if game == "kallan_police" else "turns"):
            expire(code); continue
        turn = r.get("police_seat") if game == "kallan_police" else r.get("turn_seat")
        if turn in bot_seats:
            expire(code)   # a computer player's 2 s; the same code path as waiting it out
            continue
        p = seat.get(turn)
        if p is None:
            expire(code); continue
        mine = views[turn]["round"]
        if game == "rummy":   # the real player drops at once, so the computer players play the deal out
            key = (mine["no"],)
            if key not in dropped_this and not mine.get("drawn"):
                dropped_this.add(key); p.act(code, "rummy_drop"); continue
        j = B.move(game, p, code, mine, rng, views[turn])
        if j and j.get("error") and j["error"] not in B.OK_ERRORS:
            check(f"{game}: real player's move accepted", False, j)
    msgs = messages(code)
    check(f"{game}: finished ({steps} polls, {time.time() - t0:.0f} s)", True)
    check(f"{game}: a computer player said good game", "emoji\tqc.gg" in msgs)
    names = {b["name"] for b in bots}
    timeouts = [l for l in msgs.splitlines() if "rm_timeout" in l or ('"auto":1' in l) or ('"why":"timeout"' in l)]
    bad = [l for l in timeouts if any(n in l for n in names)]
    check(f"{game}: computer players never time out", not bad, bad[:3])
    if game == "rummy":
        shows = msgs.count("sys.rm_win_show")
        wrong = msgs.count("sys.rm_wrong")
        check(f"rummy: computer players finish deals with a correct show ({shows} shows, {wrong} wrong)", shows >= 1 and wrong == 0)
    return code

def leave_closes(rng):
    print("== only computer players left")
    norl()
    sql("UPDATE rooms SET status='abandoned' WHERE is_public=1 AND status IN ('waiting','playing')")
    p = P(f"lone{rng.randint(10, 99)}")
    code = p.call("quick_match", {"game": "ludo"})["code"]
    skip_search(code); p.poll(code)
    p.act(code, "room_leave")
    st = sql(f"SELECT status FROM rooms WHERE code='{code}'")
    check("the table closes when the last real player leaves", st == "abandoned", st)
    busy = sql(f"SELECT COUNT(*) FROM room_players rp JOIN players pl ON pl.id=rp.player_id JOIN rooms r ON r.id=rp.room_id "
               f"WHERE pl.is_bot=1 AND r.status IN ('waiting','playing')")
    check("its computer players are free for the next table", busy == "0", busy)

if __name__ == "__main__":
    rng = random.Random(int(os.environ.get("SEED", "5")))
    run("ludo", 1, real_wait=os.environ.get("WAIT") == "1", rng=rng)
    run("kallan_police", 3, rng=rng)
    run("kazhutha", 2, rng=rng)
    run("thaayam", 1, rng=rng)
    run("rummy", 1, rng=rng)
    leave_closes(rng)
    print(f"\n{ok} passed, {fail} failed")
    sys.exit(1 if fail or B.PROBLEMS else 0)
