#!/usr/bin/env python3
"""一念逍遙：Firestore 完整備份與還原演練（只用 Python 內建功能，不需安裝）。

  python3 firestore_backup.py count   --project yinian-765f5            先看有多少筆，不下載內容
  python3 firestore_backup.py backup  --project yinian-765f5            備份成一個檔案
  python3 firestore_backup.py rules   --project yinian-765f5            把線上 Rules 原文存成文字檔
  python3 firestore_backup.py check   檔案.json.gz                      檢查備份檔有沒有壞
  python3 firestore_backup.py restore 檔案.json.gz --emulator 127.0.0.1:18080 --project demo-restore
                                                                        還原到模擬器並逐筆比對

安全限制（寫死在程式裡）：
- 連線上資料庫時只准「讀」；任何會寫入的網址都直接拒絕。
- restore 只接受這台電腦上的模擬器，不能還原到線上。
- 備份檔含玩家信箱與私人備註，請只放自己的電腦，不要上傳 GitHub 或貼到對話。
"""
import argparse, concurrent.futures as cf, datetime as dt, email.utils, gzip, hashlib, json, os, re, subprocess, sys, time
import urllib.error, urllib.parse, urllib.request

FORMAT = 1
READ_ONLY_POST = (":listCollectionIds", ":runAggregationQuery")
LOCAL = re.compile(r"^(127\.0\.0\.1|localhost|\[::1\]):\d{2,5}$")


class Stop(Exception):
    """給人看的錯誤：訊息直接顯示，不印程式細節。"""


class Api:
    def __init__(self, project, emulator=None, sleep=time.sleep):
        if emulator and not LOCAL.match(emulator):
            raise Stop("模擬器只能是這台電腦（127.0.0.1 或 localhost）。")
        self.project, self.emulator, self.sleep = project, emulator, sleep
        self.base = ("http://%s" % emulator if emulator else "https://firestore.googleapis.com") + "/v1/"
        self.root = "projects/%s/databases/(default)/documents" % project
        self.read_time, self._token = None, "owner" if emulator else None

    def token(self, renew=False):
        if self.emulator:
            return "owner"
        if renew or not self._token:
            try:
                self._token = subprocess.run(["gcloud", "auth", "print-access-token"], check=True,
                                             capture_output=True, text=True).stdout.strip()
            except (OSError, subprocess.CalledProcessError):
                raise Stop("拿不到登入授權。請在 Google Cloud Shell 執行，跳出授權視窗時按「授權」。")
        return self._token

    def call(self, url, body=None, write=False):
        """回傳 (JSON, 回應標頭)。body 有值就是 POST。"""
        path = urllib.parse.urlsplit(url).path
        if body is not None and not path.endswith(READ_ONLY_POST):
            if not (write and self.emulator and url.startswith("http://%s/" % self.emulator)):
                raise Stop("安全限制：這支程式不能寫入線上資料。")
        data = None if body is None else json.dumps(body).encode()
        for attempt in range(6):
            req = urllib.request.Request(url, data=data, method="GET" if data is None else "POST")
            req.add_header("Authorization", "Bearer " + self.token())
            if data is not None:
                req.add_header("Content-Type", "application/json")
            if not self.emulator:
                req.add_header("X-Goog-User-Project", self.project)
            try:
                with urllib.request.urlopen(req, timeout=60) as res:
                    return json.loads(res.read() or b"{}"), res.headers
            except urllib.error.HTTPError as e:
                detail = e.read().decode("utf8", "replace")[:300]
                if e.code == 401 and attempt == 0:
                    self.token(renew=True)
                    continue
                if e.code == 403:
                    raise Stop("沒有權限（403）。請確認登入的是專案擁有者帳號、專案代號是 %s。\n%s" % (self.project, detail))
                if e.code == 429 and "Quota exceeded" in detail:
                    raise Stop("今天的免費讀取額度用完了，備份沒有完成。請明天再試。")
                if e.code not in (429, 500, 502, 503, 504) or attempt == 5:
                    raise Stop("讀取失敗（%s）：%s" % (e.code, detail))
            except (urllib.error.URLError, TimeoutError, ConnectionError, json.JSONDecodeError) as e:
                if attempt == 5:
                    raise Stop("連線一直失敗：%s" % e)
            self.sleep(min(20, 2 ** attempt))

    def doc_url(self, rel=""):
        return self.base + urllib.parse.quote(self.root + ("/" + rel if rel else ""), safe="/()")

    def pin_time(self):
        """固定在同一個時間點讀，備份途中有人存檔也不會前後不一致。用伺服器時間，不靠電腦時鐘。"""
        if self.emulator:
            return
        _, headers = self.call(self.doc_url() + ":listCollectionIds", {"pageSize": 1})
        now = email.utils.parsedate_to_datetime(headers["Date"])
        self.read_time = (now - dt.timedelta(seconds=2)).strftime("%Y-%m-%dT%H:%M:%SZ")

    def _timed(self, body):
        return dict(body, readTime=self.read_time) if self.read_time else body

    def collections(self, rel=""):
        out, page = [], None
        while True:
            body = {"pageSize": 100}
            if page:
                body["pageToken"] = page
            r, _ = self.call(self.doc_url(rel) + ":listCollectionIds", self._timed(body))
            out += r.get("collectionIds", [])
            page = r.get("nextPageToken")
            if not page:
                return sorted(out)

    def count(self, coll):
        q = {"structuredAggregationQuery": {"structuredQuery": {"from": [{"collectionId": coll}]},
                                            "aggregations": [{"alias": "n", "count": {}}]}}
        r, _ = self.call(self.doc_url() + ":runAggregationQuery", self._timed(q))
        for part in r if isinstance(r, list) else [r]:
            if "result" in part:
                return int(part["result"]["aggregateFields"]["n"]["integerValue"])
        raise Stop("讀不到「%s」的筆數。" % coll)

    def documents(self, coll):
        """showMissing：主文件已刪但底下還有資料的，也要列出來。"""
        page = None
        while True:
            q = {"pageSize": 300, "showMissing": "true"}
            if page:
                q["pageToken"] = page
            if self.read_time:
                q["readTime"] = self.read_time
            r, _ = self.call(self.doc_url(coll) + "?" + urllib.parse.urlencode(q))
            for d in r.get("documents", []):
                yield d
            page = r.get("nextPageToken")
            if not page:
                return


def rel_path(api, name):
    if not name.startswith(api.root + "/"):
        raise Stop("資料路徑不如預期：%s" % name)
    return name[len(api.root) + 1:]


def walk(api, max_reads, say):
    docs, reads = [], [0]
    def spend(n):
        reads[0] += n
        if reads[0] > max_reads:
            raise Stop("讀取超過上限 %d 次，先停下來，避免把玩家今天的免費額度用完。沒有產生備份檔。" % max_reads)
    level = [("", c) for c in api.collections()]
    with cf.ThreadPoolExecutor(8) as pool:
        while level:
            parents = []
            for parent, coll in level:
                here, n = (parent + "/" + coll) if parent else coll, 0
                for d in api.documents(here):
                    spend(2)  # 讀一筆＋查它底下有沒有資料
                    rel = rel_path(api, d["name"])
                    parents.append(rel)
                    if "createTime" in d:  # 沒有 createTime＝只是空殼，底下另有資料
                        docs.append({"path": rel, "fields": d.get("fields", {}),
                                     "createTime": d["createTime"], "updateTime": d.get("updateTime")})
                        n += 1
                if not parent:
                    say("  %s：%d 筆" % (coll, n))
            subs = pool.map(api.collections, parents)
            level = [(p, c) for p, cs in zip(parents, list(subs)) for c in cs]
    docs.sort(key=lambda d: d["path"])
    return docs, reads[0]


def auth_users(api):
    """登入過的帳號清單（不含任何密碼欄位）。"""
    out, page = [], None
    keep = ("localId", "email", "emailVerified", "displayName", "disabled", "createdAt", "lastLoginAt", "providerUserInfo")
    while True:
        q = {"maxResults": 1000}
        if page:
            q["nextPageToken"] = page
        r, _ = api.call("https://identitytoolkit.googleapis.com/v1/projects/%s/accounts:batchGet?%s"
                        % (api.project, urllib.parse.urlencode(q)))
        out += [{k: u[k] for k in keep if k in u} for u in r.get("users", [])]
        page = r.get("nextPageToken")
        if not page or not r.get("users"):
            return sorted(out, key=lambda u: u["localId"])


def live_rules(api):
    base = "https://firebaserules.googleapis.com/v1/"
    rel, _ = api.call(base + "projects/%s/releases/cloud.firestore" % api.project)
    rs, _ = api.call(base + rel["rulesetName"])
    return {"updateTime": rel.get("updateTime"), "files": rs.get("source", {}).get("files", [])}


def digest(data):
    core = {k: data[k] for k in ("documents", "authUsers", "rules")}
    return hashlib.sha256(json.dumps(core, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def tally(docs):
    out = {}
    for d in docs:
        parts = d["path"].split("/")
        key = "/*/".join(parts[::2])
        out[key] = out.get(key, 0) + 1
    return dict(sorted(out.items()))


def load(path):
    try:
        with gzip.open(path, "rt", encoding="utf8") as f:
            data = json.load(f)
        ok = data["format"] == FORMAT and data["sha256"] == digest(data) and data["counts"] == tally(data["documents"])
    except (OSError, EOFError, ValueError, KeyError, TypeError, AttributeError):
        ok = False
    if not ok:
        raise Stop("備份檔讀不出來或內容不完整，不能用：%s" % path)
    return data


def cmd_count(api, args, say):
    api.pin_time()
    total = 0
    for c in api.collections():
        n = api.count(c)
        total += n
        say("  %s：%d 筆" % (c, n))
    say("最外層合計 %d 筆，備份大約要讀 %d 次以上（免費額度每天 5 萬次）。" % (total, total * 2))
    if not api.emulator:
        cut = dt.datetime.strptime(api.read_time, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=dt.timezone.utc).timestamp() * 1000
        users = [u for u in auth_users(api) if int(u.get("createdAt", 0)) < cut]
        say("登入過的帳號：%d 個（統計到 %s，管理員頁的起點用這兩個數字）" % (len(users), api.read_time))


def cmd_rules(api, args, say):
    if api.emulator:
        raise Stop("rules 只用來讀線上的 Rules。")
    files = live_rules(api)["files"]
    if len(files) != 1:
        raise Stop("線上 Rules 應該只有一個檔案，實際 %d 個。" % len(files))
    out = args.out or "yinian-rules-%s.txt" % api.project
    if os.path.exists(out):
        raise Stop("已經有同名的檔案，不覆蓋：%s" % out)
    text = files[0]["content"]
    with open(out, "w", encoding="utf8", newline="") as f:
        f.write(text)
    say("線上 Rules 已存成 %s（%d 行，SHA-256 %s）" % (out, len(text.splitlines()), hashlib.sha256(text.encode()).hexdigest()))


def cmd_backup(api, args, say):
    api.pin_time()
    say("讀取資料（時間點 %s）：" % (api.read_time or "模擬器"))
    docs, reads = walk(api, args.max_reads, say)
    if not docs:
        raise Stop("一筆資料都沒讀到，不產生備份檔。請確認專案代號。")
    for c in api.collections():
        got = sum(1 for d in docs if d["path"].count("/") == 1 and d["path"].startswith(c + "/"))
        want = api.count(c)
        if got != want:
            raise Stop("「%s」應有 %d 筆，只讀到 %d 筆，不產生備份檔。" % (c, want, got))
    data = {"format": FORMAT, "project": api.project, "readTime": api.read_time,
            "madeAt": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "documents": docs, "authUsers": [] if api.emulator else auth_users(api),
            "rules": None if api.emulator else live_rules(api), "counts": tally(docs)}
    data["sha256"] = digest(data)
    out = args.out or "yinian-backup-%s-%s.json.gz" % (api.project, time.strftime("%Y%m%d-%H%M%S"))
    if os.path.exists(out):
        raise Stop("已經有同名的檔案，不覆蓋：%s" % out)
    fd = os.open(out + ".part", os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "wb") as raw, gzip.open(raw, "wt", encoding="utf8") as f:
        json.dump(data, f, ensure_ascii=False, sort_keys=True)
    load(out + ".part")  # 寫完重讀一次，確定檔案是好的才改成正式檔名
    os.rename(out + ".part", out)
    say("備份完成：%s" % out)
    summary(data, say)
    say("大約用掉 %d 次讀取。" % reads)


def summary(data, say):
    for k, n in data["counts"].items():
        say("  %s：%d 筆" % (k, n))
    say("資料合計 %d 筆，登入過的帳號 %d 個，Rules %s。" %
        (len(data["documents"]), len(data["authUsers"]), "已備份" if data["rules"] else "沒有"))
    say("檢查碼 SHA-256：%s" % data["sha256"])


def cmd_check(api, args, say):
    data = load(args.file)
    say("備份檔完整。專案 %s，資料時間 %s" % (data["project"], data["readTime"]))
    summary(data, say)


def swap_project(v, old, new):
    """資料裡如果有指向其他文件的連結，還原到別的專案時要跟著換。"""
    if isinstance(v, dict):
        return {k: (x.replace("projects/%s/" % old, "projects/%s/" % new, 1) if k == "referenceValue" and isinstance(x, str)
                    else swap_project(x, old, new)) for k, x in v.items()}
    return [swap_project(x, old, new) for x in v] if isinstance(v, list) else v


def canon(v):
    """同一個值線上與模擬器的寫法可能不同（時間尾端的 0、空清單），比對前先統一寫法。"""
    if isinstance(v, list):
        return [canon(x) for x in v]
    if not isinstance(v, dict):
        return v
    out = {}
    for k, x in v.items():
        if k == "timestampValue" and isinstance(x, str):
            m = re.match(r"^(.*?)(?:\.(\d+))?Z$", x)
            out[k] = (m.group(1) + "." + (m.group(2) or "").rstrip("0") + "Z") if m else x
        elif k == "arrayValue":
            out[k] = {"values": canon(x.get("values", []))}
        elif k == "mapValue":
            out[k] = {"fields": canon(x.get("fields", {}))}
        else:
            out[k] = canon(x)
    return out


def cmd_restore(api, args, say):
    if not api.emulator:
        raise Stop("安全限制：只能還原到模擬器，請加 --emulator 127.0.0.1:埠號。")
    data = load(args.file)
    if api.collections():
        raise Stop("模擬器裡已經有資料。請用全新的模擬器，才比對得準。")
    want = {d["path"]: swap_project(d["fields"], data["project"], api.project) for d in data["documents"]}
    todo, size = [], 0
    def flush():
        if todo:
            api.call(api.base + "projects/%s/databases/(default)/documents:commit" % api.project, {"writes": todo}, write=True)
            del todo[:]
    for path, fields in want.items():
        w = {"update": {"name": api.root + "/" + path, "fields": fields}}
        n = len(json.dumps(w))
        if len(todo) >= 200 or size + n > 4000000:
            flush()
            size = 0
        todo.append(w)
        size += n
    flush()
    got = {d["path"]: d["fields"] for d in walk(api, 10 ** 9, lambda m: None)[0]}
    lost, extra = sorted(set(want) - set(got)), sorted(set(got) - set(want))
    diff = sorted(p for p in want if p in got and canon(want[p]) != canon(got[p]))
    if lost or extra or diff:
        raise Stop("還原後比對不一致：少 %d 筆、多 %d 筆、內容不同 %d 筆。例：%s"
                   % (len(lost), len(extra), len(diff), (lost + extra + diff)[0]))
    say("還原演練成功：%d 筆逐筆比對，全部一致。" % len(want))


def main(argv=None, say=print):
    p = argparse.ArgumentParser(description="一念逍遙 Firestore 備份（只讀）與還原演練")
    s = p.add_subparsers(dest="cmd", required=True)
    for name in ("count", "backup", "rules", "restore", "check"):
        q = s.add_parser(name)
        if name in ("restore", "check"):
            q.add_argument("file")
        if name != "check":
            q.add_argument("--project", required=True)
            q.add_argument("--emulator")
        if name in ("backup", "rules"):
            q.add_argument("--out")
        if name == "backup":
            q.add_argument("--max-reads", type=int, default=20000)
    args = p.parse_args(argv)
    try:
        api = None if args.cmd == "check" else Api(args.project, args.emulator)
        {"count": cmd_count, "backup": cmd_backup, "rules": cmd_rules, "restore": cmd_restore, "check": cmd_check}[args.cmd](api, args, say)
    except Stop as e:
        print("停止：%s" % e, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
