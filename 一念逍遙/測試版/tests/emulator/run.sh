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
if [ "${1:-}" = "cross" ]; then
  # 舊 Rules 跨裝置（降級行為）+ 新 Rules 草案真實網站對話，依序執行、任一失敗整體失敗
  "$OLDPWD/node_modules/.bin/firebase" emulators:exec --config emulator/firebase.json --project demo-yinian-test --only firestore,auth "$OLDPWD/node_modules/.bin/playwright test --config emulator/playwright.config.js --project=${2:-chromium} emulator/cross-browser.spec.js"
  STATUS=$?
  if [ $STATUS -eq 0 ]; then
    "$OLDPWD/node_modules/.bin/firebase" emulators:exec --config emulator/firebase-dialogue.json --project demo-yinian-test --only firestore,auth "$OLDPWD/node_modules/.bin/playwright test --config emulator/playwright.config.js --project=${2:-chromium} emulator/dialogue-site.spec.js"
    STATUS=$?
  fi
else
  "$OLDPWD/node_modules/.bin/firebase" emulators:exec --config emulator/firebase.json --project demo-yinian-test --only firestore,auth "node emulator/emulator.test.js && node emulator/dialogue-rules.test.js"
  STATUS=$?
fi
set -e
# 失敗紀錄保存：Trace/截圖/HTML 報告帶回 tests/，供本機查看與 CI Artifacts 上傳
for d in test-results-* playwright-report-* emulator/test-results-* emulator/playwright-report-*; do
  if [ -d "$d" ]; then mkdir -p "$OLDPWD/$(dirname "$d")"; cp -r "$d" "$OLDPWD/$d" 2>/dev/null || true; fi
done
exit $STATUS
