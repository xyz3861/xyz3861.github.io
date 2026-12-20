#!/bin/bash
# 一鍵：啟動本機 Emulator（demo 專案）跑整合測試，結束自動關閉。不連正式 Firebase。
# Firestore Emulator (Java) 無法處理中文路徑，故複製到 ASCII 暫存目錄執行。
set -e
cd "$(dirname "$0")/.."
# 自動偵測 Java：PATH → JAVA_HOME → 常見安裝位置（不綁特定電腦路徑）
if ! command -v java >/dev/null 2>&1; then
  for d in "$JAVA_HOME" "$HOME/workspace/tools"/jdk-* /usr/lib/jvm/* /opt/homebrew/opt/openjdk* /usr/local/opt/openjdk*; do
    if [ -n "$d" ] && [ -x "$d/bin/java" ]; then JAVA_HOME="$d"; break; fi
  done
  if [ -n "${JAVA_HOME:-}" ] && [ -x "$JAVA_HOME/bin/java" ]; then
    export JAVA_HOME; export PATH="$JAVA_HOME/bin:$PATH"
  else
    echo "錯誤：找不到 Java。請安裝 Java 17+（Firestore Emulator 需要），或設定 JAVA_HOME。" >&2; exit 1
  fi
fi
export JAVA_TOOL_OPTIONS="-Dfile.encoding=UTF-8"
export NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost
unset http_proxy https_proxy HTTP_PROXY HTTPS_PROXY ALL_PROXY all_proxy NODE_USE_ENV_PROXY
TMP="$(mktemp -d /tmp/yinian-emu-XXXXXX)"
trap 'rm -rf "$TMP"' EXIT
export SITE_ROOT="$(cd .. && pwd)"
cp -r emulator "$TMP/"
ln -s "$PWD/node_modules" "$TMP/node_modules"
cd "$TMP"
set +e
FB="$OLDPWD/node_modules/.bin/firebase"
PW="$OLDPWD/node_modules/.bin/playwright"
# v36：每分片獨立 Emulator 程序/port/專案/設定檔，beforeEach 全清互不干擾；舊新 Rules 分開設定檔隔離。
# Auth/Firestore/WebSocket/Hub/Logging 五種 port 全部明確固定且三組互不重疊，避免平行啟動時
# firebase-tools 以預設 port（hub 4400/logging 4500/websocket 9150）自動找空位造成競態。
gen_config() { # $1=來源 $2=auth $3=firestore $4=hub $5=logging $6=websocket $7=輸出
  sed -e "s/\"port\": 19099/\"port\": $2/" -e "s/\"port\": 18080/\"port\": $3/" \
      -e "s/\"port\": 14400/\"port\": $4/" -e "s/\"port\": 14500/\"port\": $5/" \
      -e "s/\"websocketPort\": 19200/\"websocketPort\": $6/" "$1" > "$7"
}
# 分片非空與覆蓋完整性：空分片或分片總和 != 全部 cross 項數即失敗，不得以空跑冒充成功。
check_shards() { # $1=browser
  list_count() {
    local output status count
    output="$("$PW" test --config emulator/playwright.config.js --project="$1" "${@:2}" --list)"
    status=$?
    if [ "$status" -ne 0 ]; then
      echo "錯誤：Playwright 清單指令失敗（exit $status）：$*" >&2; return 1
    fi
    count="$(printf '%s\n' "$output" | sed -n 's/^Total: \([0-9][0-9]*\) tests\{0,1\} .*/\1/p' | tail -1)"
    case "$count" in
      ''|*[!0-9]*|0*)
        echo "錯誤：分片清單數量不是有效正整數（count='$count'）：$*" >&2; return 1;;
    esac
    printf '%s\n' "$count"
  }
  local browser="$1" total s1 s2 dialogue
  total="$(list_count "$browser" emulator/cross-browser.spec.js)" || return 1
  s1="$(list_count "$browser" --shard=1/2 emulator/cross-browser.spec.js)" || return 1
  s2="$(list_count "$browser" --shard=2/2 emulator/cross-browser.spec.js)" || return 1
  dialogue="$(list_count "$browser" emulator/dialogue-site.spec.js)" || return 1
  echo "分片檢查 $browser: cross total=$total shard1=$s1 shard2=$s2 dialogue-site=$dialogue"
  if [ $((s1 + s2)) -ne "$total" ]; then
    echo "錯誤：分片覆蓋不完整（s1+s2 應等於 total=$total）" >&2; return 1
  fi
}
# 三組 Emulator 設定 port 全數唯一檢查（15 個 port）＋formal 組，衝突即失敗。
check_ports() {
  node -e '
    const fs = require("fs");
    const files = ["emulator/firebase-shard1.json", "emulator/firebase-shard2.json", "emulator/firebase-dialogue-shard.json", "emulator/firebase-formal.json"];
    const seen = new Map();
    for (const f of files) {
      const e = JSON.parse(fs.readFileSync(f, "utf8")).emulators;
      const ports = { auth: e.auth.port, firestore: e.firestore.port, websocket: e.firestore.websocketPort, hub: e.hub.port, logging: e.logging.port };
      for (const [k, v] of Object.entries(ports)) {
        if (!Number.isInteger(v)) { console.error(`錯誤：${f} ${k} port 未明確設定`); process.exit(1); }
        if (seen.has(v)) { console.error(`錯誤：port ${v} 衝突（${seen.get(v)} 與 ${f} ${k}）`); process.exit(1); }
        seen.set(v, `${f} ${k}`);
      }
      console.log(`Emulator ports ${f}: auth=${ports.auth} firestore=${ports.firestore} websocket=${ports.websocket} hub=${ports.hub} logging=${ports.logging}`);
    }
    console.log(`port 隔離檢查通過：${seen.size} 個 port 全數唯一`);
  '
}
if [ "${1:-}" = "cross" ]; then
  BROWSER="${2:-chromium}"
  gen_config emulator/firebase.json 19101 18081 14401 14501 19201 emulator/firebase-shard1.json
  gen_config emulator/firebase.json 19102 18082 14402 14502 19202 emulator/firebase-shard2.json
  gen_config emulator/firebase-dialogue.json 19103 18083 14403 14503 19203 emulator/firebase-dialogue-shard.json
  check_ports || exit 1
  check_shards "$BROWSER" || exit 1
  EMU_PROJECT=demo-yinian-s1 EMU_AUTH_PORT=19101 EMU_FS_PORT=18081 PW_SHARD_SUFFIX=-s1 \
    "$FB" emulators:exec --config emulator/firebase-shard1.json --project demo-yinian-s1 --only firestore,auth \
    "$PW test --config emulator/playwright.config.js --project=$BROWSER --shard=1/2 emulator/cross-browser.spec.js" > /tmp/yinian-cross-s1.log 2>&1 &
  P1=$!
  EMU_PROJECT=demo-yinian-s2 EMU_AUTH_PORT=19102 EMU_FS_PORT=18082 PW_SHARD_SUFFIX=-s2 \
    "$FB" emulators:exec --config emulator/firebase-shard2.json --project demo-yinian-s2 --only firestore,auth \
    "$PW test --config emulator/playwright.config.js --project=$BROWSER --shard=2/2 emulator/cross-browser.spec.js" > /tmp/yinian-cross-s2.log 2>&1 &
  P2=$!
  EMU_PROJECT=demo-yinian-d1 EMU_AUTH_PORT=19103 EMU_FS_PORT=18083 PW_SHARD_SUFFIX=-d1 \
    "$FB" emulators:exec --config emulator/firebase-dialogue-shard.json --project demo-yinian-d1 --only firestore,auth \
    "$PW test --config emulator/playwright.config.js --project=$BROWSER emulator/dialogue-site.spec.js" > /tmp/yinian-dialogue.log 2>&1 &
  P3=$!
  STATUS=0
  for pid in $P1 $P2 $P3; do wait $pid || STATUS=1; done
  cat /tmp/yinian-cross-s1.log /tmp/yinian-cross-s2.log /tmp/yinian-dialogue.log
else
  echo "=== Emulator Rules 測試（demo-yinian-test）==="
  "$FB" emulators:exec --config emulator/firebase.json --project demo-yinian-test --only firestore,auth "node emulator/emulator.test.js && node emulator/dialogue-rules.test.js"
  STATUS=$?
  # 第二輪 item 1/7：中介維護 Rules 凍結行為（獨立設定/port/專案，R3 執行）
  if [ "$STATUS" -eq 0 ]; then
    echo "=== 中介維護 Rules 測試（demo-yinian-maintenance）==="
    "$FB" emulators:exec --config emulator/firebase-maintenance.json --project demo-yinian-maintenance --only firestore,auth "node emulator/maintenance-rules.test.js"
    STATUS=$?
  fi
  # R3 閘門補正：live.js 交易/修復整合測試正式串入（獨立設定/port/
  # demo 專案、虛構資料、無真實憑證）。既有 Workflow cross chromium
  # Job 每輪經 npm run test:emulator 執行一次（R3 三輪共三次），
  # 不跨三瀏覽器重複純 Node 測試；失敗 STATUS 非零使 Job 失敗，不吞錯。
  if [ "$STATUS" -eq 0 ]; then
    echo "=== live.js Emulator 整合測試（demo-yinian-live-migration）==="
    "$FB" emulators:exec --config emulator/firebase-live.json --project demo-yinian-live-migration --only firestore "node emulator/live-migration.integration.test.js"
    STATUS=$?
  fi
  # 正式 feedback Rules Emulator 驗證（R3）：先 preflight 路徑/雜湊/斷言數
  # 檢查，再以 demo 專案實跑 125 項斷言；失敗 STATUS 非零使 Job 失敗。
  if [ "$STATUS" -eq 0 ]; then
    echo "=== 正式 feedback Rules 測試（demo-formal-feedback）==="
    FB="$FB" node emulator/formal-feedback-watchdog.js bash -c 'node emulator/formal-feedback-preflight.js && "$FB" emulators:exec --config emulator/firebase-formal.json --project demo-formal-feedback --only firestore,auth "node emulator/formal-feedback-rules.test.js"' 
    STATUS=$?
  fi
  # 正式候選 Emulator 隔離 14 項（v38 R4）：users 同步、UID 隔離、正式/測試環境隔離、
  # feedback/shares；候選 Rules 雜湊鎖定，watchdog 保護，失敗 STATUS 非零使 Job 失敗。
  if [ "$STATUS" -eq 0 ]; then
    echo "=== 正式候選 Emulator 隔離測試（demo-formal-candidate）==="
    FB="$FB" node emulator/formal-feedback-watchdog.js bash -c '"$FB" emulators:exec --config emulator/firebase-formal.json --project demo-formal-candidate --only firestore,auth "node emulator/formal-env-isolation.test.js"'
    STATUS=$?
  fi
  # 正式候選回歸（v38 R4）：靜態 62 項＋功能 15 項實際操作正式候選樹（repo 根 一念逍遙/），
  # 本機靜態伺服器、封鎖外部網路；失敗 STATUS 非零使 Job 失敗。log 驗證 JSON kind=static/functional。
  if [ "$STATUS" -eq 0 ]; then
    echo "=== 正式候選回歸測試（static+functional）==="
    ( cd "$OLDPWD" && node formal-candidate-static.test.js && (STATIC_ROOT="$(cd ../../.. && pwd)" node static-server.js >/tmp/formal-static-server.log 2>&1 & echo $! > /tmp/formal-static-server.pid; sleep 1; BASE="http://127.0.0.1:8931" node formal-candidate-functional.spec.js; S=$?; kill "$(cat /tmp/formal-static-server.pid)" 2>/dev/null; exit $S) )
    STATUS=$?
  fi
fi
set -e
# 失敗紀錄保存：Trace/截圖/HTML 報告帶回 tests/，供本機查看與 CI Artifacts 上傳
for d in test-results-* playwright-report-* emulator/test-results-* emulator/playwright-report-*; do
  if [ -d "$d" ]; then mkdir -p "$OLDPWD/$(dirname "$d")"; cp -r "$d" "$OLDPWD/$d" 2>/dev/null || true; fi
done
exit $STATUS
