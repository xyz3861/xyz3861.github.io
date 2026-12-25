"""備份程式單元測試：用假的資料庫，不連網路。python3 test_firestore_backup.py"""
import contextlib, gzip, io, json, os, pathlib, sys, tempfile, unittest, urllib.error, urllib.parse
from unittest import mock
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import firestore_backup as fb


class Res(io.BytesIO):
    headers = {"Date": "Fri, 25 Dec 2026 03:00:05 GMT"}


class Cloud:
    """假的 Firestore／Auth／Rules REST；page 很小，逼程式一定要翻頁。"""
    def __init__(self, project, docs, page=2):
        self.root = "projects/%s/databases/(default)/documents" % project
        self.docs, self.page, self.log, self.fail, self.users, self.lie = dict(docs), page, [], [], [], 0

    def http(self, code, text="x"):
        return urllib.error.HTTPError("u", code, "e", {}, io.BytesIO(text.encode()))

    def open(self, req, timeout=None):
        url = urllib.parse.urlsplit(req.full_url)
        path, q = urllib.parse.unquote(url.path), dict(urllib.parse.parse_qsl(url.query))
        body = json.loads(req.data) if req.data else None
        self.log.append((req.get_method(), url.netloc, path, body, q, dict(req.header_items())))
        if self.fail:
            e = self.fail.pop(0)
            if e:
                raise e
        return Res(json.dumps(self.answer(path, q, body)).encode())

    def cut(self, items, token):
        i = int(token or 0)
        return items[i:i + self.page], (str(i + self.page) if i + self.page < len(items) else None)

    def answer(self, path, q, body):
        if path.endswith("accounts:batchGet"):
            got, nxt = self.cut(self.users, q.get("nextPageToken"))
            return dict({"users": got} if got else {}, **({"nextPageToken": nxt} if nxt else {}))
        if path.endswith("releases/cloud.firestore"):
            return {"rulesetName": "projects/p/rulesets/r1", "updateTime": "t"}
        if "/rulesets/" in path:
            return {"source": {"files": [{"name": "firestore.rules", "content": "rules"}]}}
        rel = path.split(self.root, 1)[1]
        if rel == ":commit":
            for w in body["writes"]:
                self.docs[w["update"]["name"][len(self.root) + 1:]] = w["update"]["fields"]
            return {}
        if rel.endswith(":listCollectionIds"):
            base = rel[:-len(":listCollectionIds")].strip("/")
            n = len(base.split("/")) if base else 0
            ids = sorted({p.split("/")[n] for p in self.docs if not base or p.startswith(base + "/")})
            got, nxt = self.cut(ids, body.get("pageToken"))
            return dict({"collectionIds": got} if got else {}, **({"nextPageToken": nxt} if nxt else {}))
        if rel == ":runAggregationQuery":
            c = body["structuredAggregationQuery"]["structuredQuery"]["from"][0]["collectionId"]
            n = sum(1 for p in self.docs if p.count("/") == 1 and p.startswith(c + "/")) + self.lie
            return [{"result": {"aggregateFields": {"n": {"integerValue": str(n)}}}}]
        coll = rel.strip("/")
        n = len(coll.split("/"))
        ids = sorted({p.split("/")[n] for p in self.docs if p.startswith(coll + "/")})
        got, nxt = self.cut(ids, q.get("pageToken"))
        out = []
        for i in got:
            d = {"name": self.root + "/" + coll + "/" + i}
            if coll + "/" + i in self.docs:
                d.update(createTime="c", updateTime="u", fields=self.docs[coll + "/" + i])
            elif q.get("showMissing") != "true":
                continue
            out.append(d)
        return dict({"documents": out} if out else {}, **({"nextPageToken": nxt} if nxt else {}))


S = lambda t: {"stringValue": t}
DOCS = {"users/u%d" % i: {"名": S("玩家%d" % i), "空": {"arrayValue": {}}} for i in range(5)}
DOCS.update({"feedback/f1": {"text": S("回報")}, "feedback/f1/messages/m1": {"n": {"integerValue": "9007199254740993"}},
             "feedback/f1/admin/private": {"adminNote": S("備註")},
             "feedback/gone/messages/m9": {"text": S("主文件已刪")},
             "public/announcement": {"at": {"timestampValue": "2026-12-25T01:02:03.120Z"},
                                     "ref": {"referenceValue": "projects/live/databases/(default)/documents/users/u1"}}})


class T(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.addCleanup(self.dir.cleanup)
        self.out = os.path.join(self.dir.name, "b.json.gz")
        p = mock.patch.object(fb.subprocess, "run", return_value=mock.Mock(stdout="tok\n"))
        self.gcloud = p.start()
        self.addCleanup(p.stop)
        p = mock.patch.object(fb.time, "sleep")
        p.start()
        self.addCleanup(p.stop)

    def run_cli(self, cloud, *argv):
        lines, err = [], io.StringIO()
        with mock.patch.object(fb.urllib.request, "urlopen", cloud.open), contextlib.redirect_stderr(err), \
             mock.patch.object(fb.Api.__init__, "__defaults__", (None, lambda s: None)):
            code = fb.main(list(argv), say=lines.append)
        return code, "\n".join(lines), err.getvalue()

    def live(self, **k):
        c = Cloud("live", DOCS, **k)
        c.users = [{"localId": "u%d" % i, "email": "e%d" % i, "createdAt": str(1766600000000 + i), "passwordHash": "x", "salt": "y"} for i in range(5)]
        return c

    def backup(self, cloud=None, *extra):
        return self.run_cli(cloud or self.live(), "backup", "--project", "live", "--out", self.out, *extra)

    def test_full_backup_only_reads(self):
        c = self.live()
        code, text, err = self.backup(c)
        self.assertEqual((code, err), (0, ""))
        data = fb.load(self.out)
        self.assertEqual({d["path"]: d["fields"] for d in data["documents"]}, DOCS)
        self.assertEqual(data["counts"], {"feedback": 1, "feedback/*/admin": 1, "feedback/*/messages": 2, "public": 1, "users": 5})
        self.assertEqual(len(data["authUsers"]), 5)
        self.assertNotIn("passwordHash", json.dumps(data))
        self.assertEqual(data["rules"]["files"][0]["content"], "rules")
        for method, host, path, body, q, head in c.log:
            self.assertTrue(method == "GET" or path.endswith(fb.READ_ONLY_POST), path)
            self.assertTrue(host.endswith(".googleapis.com"))
            self.assertEqual(head["Authorization"], "Bearer tok")
        reads = [x for x in c.log[1:] if x[1].startswith("firestore")]
        self.assertTrue(all((x[3] or x[4]).get("readTime") == "2026-12-25T03:00:03Z" for x in reads))
        self.assertEqual(os.stat(self.out).st_mode & 0o077, 0)
        self.assertNotIn("tok", text)

    def test_restore_drill(self):
        self.backup()
        emu = Cloud("demo-r", {})
        code, text, err = self.run_cli(emu, "restore", self.out, "--project", "demo-r", "--emulator", "127.0.0.1:18080")
        self.assertEqual((code, err), (0, ""))
        self.assertIn("10 筆逐筆比對，全部一致", text)
        self.assertTrue(emu.docs["public/announcement"]["ref"]["referenceValue"].startswith("projects/demo-r/"))
        self.assertEqual({x[1] for x in emu.log}, {"127.0.0.1:18080"})
        code, _, err = self.run_cli(emu, "restore", self.out, "--project", "demo-r", "--emulator", "127.0.0.1:18080")
        self.assertEqual(code, 1)
        self.assertIn("已經有資料", err)

    def test_restore_mismatch_detected(self):
        self.backup()
        emu = Cloud("demo-r", {})
        real = emu.answer
        def lossy(path, q, body):
            r = real(path, q, body)
            if path.endswith(":commit"):
                emu.docs["users/u1"] = {"名": S("被改掉")}
                del emu.docs["users/u2"]
            return r
        emu.answer = lossy
        code, _, err = self.run_cli(emu, "restore", self.out, "--project", "demo-r", "--emulator", "localhost:18080")
        self.assertEqual(code, 1)
        self.assertIn("少 1 筆、多 0 筆、內容不同 1 筆", err)

    def test_never_writes_online(self):
        self.backup()
        for extra in ([], ["--emulator", "firestore.googleapis.com:443"], ["--emulator", "127.0.0.1.evil.com:80"], ["--emulator", "10.0.0.5:8080"]):
            c = Cloud("live", {})
            code, _, err = self.run_cli(c, "restore", self.out, "--project", "live", *extra)
            self.assertEqual((code, c.log), (1, []), extra)
        api = fb.Api("live")
        with mock.patch.object(fb.urllib.request, "urlopen", side_effect=AssertionError("不該連線")):
            for write in (False, True):
                with self.assertRaises(fb.Stop):
                    api.call(api.doc_url() + ":commit", {"writes": []}, write=write)

    def test_damaged_file(self):
        self.backup()
        good = pathlib.Path(self.out).read_bytes()
        data = json.loads(gzip.decompress(good))
        data["documents"][0]["fields"] = {}
        for bad in (good[:-20], b"", b"hello", gzip.compress(json.dumps(data).encode()), gzip.compress(b"[]")):
            pathlib.Path(self.out).write_bytes(bad)
            code, _, err = self.run_cli(Cloud("x", {}), "check", self.out)
            self.assertEqual(code, 1)
            self.assertIn("不能用", err)

    def test_retry_then_ok_and_token_refresh(self):
        c = self.live()
        c.fail = [None, c.http(503), urllib.error.URLError("斷線"), c.http(429, "slow down")]
        self.assertEqual(self.backup(c)[0], 0)
        os.remove(self.out)
        c = self.live()
        c.fail = [c.http(401)]
        self.gcloud.reset_mock()
        self.assertEqual(self.backup(c)[0], 0)
        self.assertEqual(self.gcloud.call_count, 2)

    def test_failures_leave_no_file(self):
        def c(**k):
            x = self.live()
            for a, b in k.items():
                setattr(x, a, b)
            return x
        h = self.live().http
        cases = [(c(fail=[h(403, "denied")]), [], "沒有權限"), (c(fail=[None, h(429, "Quota exceeded.")]), [], "額度用完"),
                 (c(fail=[h(503)] * 9), [], "讀取失敗"), (c(lie=1), [], "只讀到"), (c(docs={}), [], "一筆資料都沒讀到"),
                 (self.live(), ["--max-reads", "5"], "超過上限")]
        for cloud, extra, words in cases:
            code, _, err = self.backup(cloud, *extra)
            self.assertEqual(code, 1, words)
            self.assertIn(words, err)
            self.assertEqual(os.listdir(self.dir.name), [], words)
        self.gcloud.side_effect = OSError()
        self.assertIn("授權", self.backup()[2])

    def test_does_not_overwrite(self):
        pathlib.Path(self.out).write_text("舊備份", encoding="utf8")
        self.assertEqual(self.backup()[0], 1)
        self.assertEqual(pathlib.Path(self.out).read_text(encoding="utf8"), "舊備份")

    def test_count(self):
        code, text, _ = self.run_cli(self.live(), "count", "--project", "live")
        self.assertEqual(code, 0)
        self.assertIn("users：5 筆", text)
        self.assertIn("登入過的帳號：5 個（統計到 2026-12-25T03:00:03Z", text)
        late = self.live()
        late.users[0]["createdAt"] = "1798167604000"  # 統計時間之後才建立：不算進起點，之後由網站記
        self.assertIn("登入過的帳號：4 個", self.run_cli(late, "count", "--project", "live")[1])

    def test_rules_only_reads(self):
        c = self.live()
        code, text, err = self.run_cli(c, "rules", "--project", "live", "--out", self.out)
        self.assertEqual((code, err), (0, ""))
        self.assertEqual(pathlib.Path(self.out).read_text(encoding="utf8"), "rules")
        self.assertTrue(all(x[0] == "GET" for x in c.log))
        self.assertEqual(self.run_cli(c, "rules", "--project", "live", "--out", self.out)[0], 1)

    def test_canon(self):
        t = lambda x: {"timestampValue": x}
        self.assertEqual(fb.canon(t("2026-01-01T00:00:00Z")), fb.canon(t("2026-01-01T00:00:00.000Z")))
        self.assertNotEqual(fb.canon(t("2026-01-01T00:00:00.100Z")), fb.canon(t("2026-01-01T00:00:00.010Z")))
        self.assertEqual(fb.canon({"mapValue": {}}), fb.canon({"mapValue": {"fields": {}}}))
        self.assertNotEqual(fb.canon({"nullValue": None}), fb.canon({"mapValue": {}}))


if __name__ == "__main__":
    unittest.main()
