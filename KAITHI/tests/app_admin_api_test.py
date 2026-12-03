"""Notifications, updates and developer page API test.  python tests/app_admin_api_test.py
Needs the dev server on :8080, config.php with keys (tools/make_keys.php) and a developer in .dev-admin.txt."""
import os, re, json, subprocess, secrets, io, uuid, http.cookiejar, urllib.request, urllib.error

ROOT = "http://127.0.0.1:8080/"
BASE = ROOT + "api.php?action="
MYSQL = [os.environ.get("MYSQL", "C:/xampp/mysql/bin/mysql.exe"), "-uroot", os.environ.get("DB", "kerala_games_dev"), "-N", "-e"]
HERE = os.path.dirname(os.path.abspath(__file__))
PASS = FAIL = 0


def check(cond, label):
    global PASS, FAIL
    PASS += bool(cond)
    FAIL += not cond
    print("  ok   " if cond else "  FAIL ", label)


def sql(q):
    return subprocess.run(MYSQL + [q], capture_output=True, text=True, check=True).stdout.strip()


class Client:
    """A browser: keeps cookies (the developer login is a cookie)."""
    def __init__(self, nickname=None):
        self.jar = http.cookiejar.CookieJar()
        self.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))
        self.token = None
        if nickname:
            self.token = self.call("hello", {"nickname": nickname})["token"]

    def raw(self, url, data=None, headers=None, method=None):
        req = urllib.request.Request(url, data=data, method=method or ("POST" if data is not None else "GET"))
        for k, v in (headers or {}).items():
            req.add_header(k, v)
        try:
            with self.op.open(req) as r:
                return r.status, r.read(), dict(r.headers)
        except urllib.error.HTTPError as e:
            return e.code, e.read(), dict(e.headers)

    def call(self, action, body=None, **q):
        h = {"X-KG": "1", "Content-Type": "application/json"}
        if self.token:
            h["X-Player-Token"] = self.token
        url = BASE + action + "".join(f"&{k}={v}" for k, v in q.items())
        _, b, _ = self.raw(url, json.dumps(body).encode() if body is not None else None, h)
        return json.loads(b)

    def upload(self, fields, file=None):
        b = "----kg" + uuid.uuid4().hex
        out = io.BytesIO()
        for k, v in fields.items():
            out.write(f'--{b}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode())
        if file:
            name, data = file
            out.write(f'--{b}\r\nContent-Disposition: form-data; name="apk"; filename="{name}"\r\n'
                      f'Content-Type: application/octet-stream\r\n\r\n'.encode() + data + b"\r\n")
        out.write(f"--{b}--\r\n".encode())
        _, body, _ = self.raw(ROOT + "admin_upload.php", out.getvalue(),
                              {"X-KG": "1", "Content-Type": f"multipart/form-data; boundary={b}"})
        return json.loads(body)


def next_version(v):
    a, b, c = (int(x) for x in v.split("."))
    return f"{a}.{b}.{c + 1}"


print("1. app info and push subscriptions")
pl = Client("Notify Me")
info = pl.call("app_info")
check(info["ok"] and re.match(r"^\d+\.\d+\.\d+$", info["version"]), f"app_info gives version {info.get('version')}")
check(isinstance(info.get("push_key"), str) and len(info["push_key"]) == 87, "push public key is published")
check(pl.call("push_subscribe", {"endpoint": "https://evil.example/steal"}).get("error") == "bad_endpoint", "non-push address refused")
ep = "https://fcm.googleapis.com/fcm/send/test-" + secrets.token_hex(6)
check(pl.call("push_subscribe", {"endpoint": ep}).get("ok"), "real push address accepted")
check(pl.call("notif_list")["subscribed"], "inbox says notifications are on")
check(pl.call("push_unsubscribe", {"endpoint": ep}).get("ok") and not pl.call("notif_list")["subscribed"], "turning off removes the device")
check(Client().call("push_subscribe", {"endpoint": ep}).get("error") == "no_player", "needs a player")

print("2. turn notifications for away players")
a, b = Client("Away Anu"), Client("Here Biju")
code = a.call("room_create", {"game": "thaayam", "max_players": 2, "rounds": 1})["code"]
sql("UPDATE players SET last_seen_at = UTC_TIMESTAMP(3) - INTERVAL 5 MINUTE WHERE nickname = 'Away Anu'")
b.call("room_join", {"code": code})
lst = a.call("notif_list")
kinds = [n["kind"] for n in lst["items"]]
check("start" in kinds, "away player told the game started")
start = next(n for n in lst["items"] if n["kind"] == "start")
check("Thaayam" in start["text"] and start["url"] == f"room.php?r={code}", f"text and link right: {start['text']}")
check(lst["unread"] >= 1, "counted as unread")
latest = a.call("notif_latest")
check(latest["title"] == "KAITHI" and "Thaayam" in latest["text"], "service worker gets the newest text")
check(a.call("notif_read", {}).get("ok") and a.call("notif_list")["unread"] == 0, "opening the inbox marks all read")
check(not any(n["kind"] == "start" for n in b.call("notif_list")["items"]), "player who is looking at the app is not nagged")
check(Client().call("notif_latest")["text"] != "", "service worker without a player still gets a generic text")

print("3. developer login")
creds = open(os.path.join(HERE, "..", ".dev-admin.txt"), encoding="utf-8").read()
user = re.search(r"username: (\S+)", creds).group(1)
pw = re.search(r"password: (\S+)", creds).group(1)
dev = Client()
check(dev.call("dev_overview").get("error") == "dev_login", "developer page needs a login")
check(dev.call("dev_login", {"username": user, "password": pw + "x"}).get("error") == "dev_bad_login", "wrong password refused")
check(dev.call("dev_login", {"username": "nobody", "password": pw}).get("error") == "dev_bad_login", "unknown user refused, same message")
check(dev.call("dev_login", {"username": user, "password": pw}).get("ok"), "right password logs in")
cookie = next((c for c in dev.jar if c.name == "kg_dev"), None)
check(cookie is not None and cookie.has_nonstandard_attr("HttpOnly"), "login cookie is HttpOnly")
ov = dev.call("dev_overview")
check(ov.get("ok") and ov["me"] == user and "stats" in ov, "overview loads")
forged = Client()
forged.jar.set_cookie(http.cookiejar.Cookie(0, "kg_dev", cookie.value[:-4] + "0000", None, False, "127.0.0.1", False, False,
                                            "/", True, False, None, False, None, None, {}))
check(forged.call("dev_overview").get("error") == "dev_login", "tampered cookie refused")
check(pl.call("dev_broadcast", {"title": "x", "text": "y"}).get("error") == "dev_login", "players cannot use developer actions")

print("4. releases: upload, publish, download")
cur = ov["stats"]["version"]
nv = next_version(cur)
check(dev.upload({"version": nv, "notes": "test"}, ("evil.php", b"<?php echo 1;")).get("error") == "rel_not_apk", "non-.apk file refused")
check(dev.upload({"version": nv, "notes": "test"}, ("fake.apk", b"MZ not a zip")).get("error") == "rel_not_apk", "renamed non-zip refused")
check(dev.upload({"version": cur, "notes": "same"}).get("error") == "rel_old_version", "same version refused")
check(dev.upload({"version": "1.x", "notes": ""}).get("error") == "rel_bad_version", "bad version refused")
apk = b"PK\x03\x04" + secrets.token_bytes(5000)
up = dev.upload({"version": nv, "notes": "New: Thaayam board.\nFaster Rummy."}, ("kaithi.apk", apk))
check(up.get("ok") and up.get("id"), f"apk {len(apk)} bytes uploaded as v{nv}")
check(Client().upload({"version": next_version(nv), "notes": ""}).get("error") == "dev_login", "upload needs a login")
fname = sql(f"SELECT file_name FROM app_releases WHERE id = {up['id']}")
check(re.match(r"^kaithi-[\d.]+-[0-9a-f]{12}\.apk$", fname), "stored under a random name")
st, _, _ = Client().raw(ROOT + f"download.php?r={up['id']}")
check(st == 404, "draft release cannot be downloaded")
sw_before = Client().raw(ROOT + "sw.php")[1].decode()
pub = dev.call("dev_publish", {"id": up["id"], "notify": True})
check(pub.get("ok") and pub["version"] == nv and pub["notified"] >= 1, f"published, {pub.get('notified')} people notified")
info2 = pl.call("app_info")
check(info2["version"] == nv and "Thaayam" in info2["notes"], "app_info now gives the new version and notes")
check(info2["apk"] and info2["apk"]["size"] == len(apk), "apk offered for download")
st, body, hdr = Client().raw(ROOT + info2["apk"]["url"])
check(st == 200 and body == apk, "download.php serves the exact file")
check(hdr.get("Content-Type") == "application/vnd.android.package-archive" and "attachment" in hdr.get("Content-Disposition", ""), "served as an Android app download")
sw_after = Client().raw(ROOT + "sw.php")[1].decode()
check(sw_before != sw_after and nv in sw_after, "service worker changed, so phones will offer the update")
check(any(n["kind"] == "update" and nv in n["text"] for n in pl.call("notif_list")["items"]), "players got an update notification")
check(dev.call("dev_release_delete", {"id": up["id"]}).get("error") == "rel_current", "current version cannot be deleted")

print("5. broadcast and developers")
bc = dev.call("dev_broadcast", {"title": "Rummy night", "text": "Open tables are busy tonight!", "url": "https://evil.example"})
check(bc.get("ok") and bc["recipients"] >= 1, f"broadcast reached {bc.get('recipients')} inboxes")
item = next(n for n in pl.call("notif_list")["items"] if n["kind"] == "broadcast")
check(item["title"] == "Rummy night" and item["url"] == "index.php", "outside links replaced with the home page")
check(dev.call("dev_add", {"username": "x", "password": "longenough1"}).get("error") == "dev_bad_name", "short username refused")
check(dev.call("dev_add", {"username": "helper" + secrets.token_hex(2), "password": "short"}).get("error") == "dev_weak_password", "short password refused")
newname = "helper" + secrets.token_hex(2)
added = dev.call("dev_add", {"username": newname, "password": "a-long-pass-" + secrets.token_hex(4)})
check(added.get("ok"), "developer added")
me_id = next(d["id"] for d in dev.call("dev_overview")["developers"] if d["username"] == user)
check(dev.call("dev_remove", {"id": me_id}).get("error") == "dev_self", "cannot remove yourself")
check(dev.call("dev_remove", {"id": added["id"]}).get("ok"), "other developer removed")
check(dev.call("dev_logout", {}).get("ok") and dev.call("dev_overview").get("error") == "dev_login", "log out ends the session")

print("6. app files")
st, body, hdr = Client().raw(ROOT + "manifest.webmanifest")
man = json.loads(body)
check(st == 200 and man["display"] == "standalone" and len(man["icons"]) == 4, "manifest: standalone, 4 icons")
for ic in man["icons"]:
    s, b, _ = Client().raw(ROOT + ic["src"])
    check(s == 200 and b[:8] == b"\x89PNG\r\n\x1a\n", f"icon {ic['src']} is a PNG")
s, b, h = Client().raw(ROOT + "sw.php")
check(s == 200 and "javascript" in h.get("Content-Type", "") and "skipWaiting" in b.decode(), "service worker served as JavaScript")
s, b, _ = Client().raw(ROOT + "app.php")
check(s == 200 and b"install-btn" in b and b"qrcode" in b, "Get-the-app page has install button and QR")
s, b, _ = Client().raw(ROOT + "offline.html")
check(s == 200 and b"offline" in b, "offline page")

print(f"\n{PASS} passed, {FAIL} failed")
