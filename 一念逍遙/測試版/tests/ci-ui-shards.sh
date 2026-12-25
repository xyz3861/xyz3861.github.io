#!/bin/bash
# CI 用：在這台機器上跑指定瀏覽器的幾片 UI 測試。用法：bash ci-ui-shards.sh <瀏覽器> "<片> <片> …"（例：webkit "2/16 5/16"）
# 每片都會跑完；任何一片失敗，整體就失敗。片數和分工由 workflow-coverage.test.js 檢查，不漏不重複。
set -u
cd "$(dirname "$0")"
BROWSER="${1:-}"; read -r -a SHARDS <<< "${2:-}"
case "$BROWSER" in chromium|firefox|webkit) ;; *) echo "錯誤：瀏覽器名稱不對：$BROWSER" >&2; exit 1;; esac
[ "${#SHARDS[@]}" -gt 0 ] || { echo "錯誤：沒有指定要跑哪幾片" >&2; exit 1; }
for s in "${SHARDS[@]}"; do [[ "$s" =~ ^[1-9][0-9]*/[1-9][0-9]*$ ]] || { echo "錯誤：分片格式不對：$s" >&2; exit 1; }; done
export BASE_URL="http://127.0.0.1:8765/一念逍遙/測試版/"
python3 -m http.server 8765 --bind 127.0.0.1 --directory "$(cd ../../.. && pwd)" > "/tmp/yinian-server-$BROWSER.log" 2>&1 &
SERVER_PID=$!
trap 'kill "$SERVER_PID" 2>/dev/null || true' EXIT
curl --fail --silent --show-error --output /dev/null --retry 5 --retry-connrefused http://127.0.0.1:8765/ || exit 1
STATUS=0
for s in "${SHARDS[@]}"; do
  echo "=== UI $BROWSER 第 $s 片 ==="
  # PW_BROWSER 只影響輸出目錄名稱，分開才不會蓋掉前一片的失敗紀錄。
  PW_BROWSER="$BROWSER-p${s%/*}" npm run test:ui -- --project="$BROWSER" --shard="$s" || STATUS=1
done
exit $STATUS
